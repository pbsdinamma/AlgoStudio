# AlgoStudio — Technical Architecture

> Source: `AlgoStudio Technical Architecture.pdf` (22 December 2026), updated to reflect the approved overrides in [DECISIONS.md](./DECISIONS.md) and the completed Phase 10 implementation (`32 / 32` modules).

## Summary

AlgoStudio is a client-only interactive DSA visualizer in which every algorithm records a trace of invertible events once, and playback moves a cursor through that trace. Algorithms know nothing about the UI, and the execution engine knows nothing about any particular algorithm.

- **Backend:** None. Pure Next.js static export (`output: 'export'`, `trailingSlash: true`).
- **Persistence:** User preferences (theme, inspector state) live in `localStorage` (`algostudio:preferences:v1`), and dashboard recent sessions live in `localStorage` (`algostudio:recent:v1`, max 8 entries). Both are Zod-validated with safe fallback on corrupt/private storage.
- **Sharing:** Sorting runs encode algorithm, preset, size, seed, pivot strategy, and short custom arrays (`≤ 2,048` chars) in the URL hash (`#s=...`).
- **Non-goals for v1:** user-written code execution, accounts, cloud sync, video/GIF export, quiz mode, collaboration, i18n.

## System Design

```mermaid
flowchart LR
  A["Validated input (Zod)"] --> B["Algorithm run() in Web Worker"]
  B -->|"event chunks"| C["Trace + Checkpoints"]
  C --> D["PlayerController cursor"]
  D --> E["Mutable World (versioned)"]
  E --> F["Renderer (DOM / SVG / Canvas)"]
  E --> G["Inspector, Frontiers & CodePanel"]
```

### Layer Boundaries (Enforced by ESLint)

| Layer | Owns | May import |
|---|---|---|
| `src/core/` | Event types, `World`, `apply`/`revert`, `Trace`, checkpoints, `EngineController`, `PlayerController`, seeded RNG, source anchor parser | Nothing (no React, DOM, Next, clocks, or `Math.random`) |
| `src/algorithms/` | `sorting/`, `linear/`, `trees/`, `hashing/`, `graphs/`, `dp/`, `registry.ts` (`run`, `plain`, `meta`, `source`) | `src/core/` and sibling algorithm files (no React, DOM, clocks, or `Math.random`) |
| `src/renderers/` | `bars/`, `list/`, `tree/`, `hash/`, `graph/`, `table/` | `src/core/`, React, UI utilities (forbids `algorithms`, `workers`, `features`, `app`) |
| `src/workers/` | `trace.worker.ts`, `benchmark.worker.ts`, message protocols, benchmark stats | `src/core/`, `src/algorithms/` (forbids `features`, React, DOM, UI) |
| `src/features/` | Workspaces, compare clock, linear session trace, graph history, playback controls, tape, Shiki code panel, inspector, inputs, catalog | `src/renderers/`, `src/algorithms/`, `src/core/`, `src/stores/`, `src/components/` (forbids `app`) |
| `src/app/` | Next.js App Router static pages, tokens (`globals.css`), layout + pre-paint theme script | `src/features/`, `src/stores/`, `src/components/`, `src/algorithms/` |

`@typescript-eslint/no-explicit-any` is set to `error` repository-wide, and `consistent-type-imports` is enforced.

## Event Model

Each `ExecEvent` represents one user-visible step containing a list of invertible operations (`Op`):

```ts
type Id = string; // stable identity, never an array index
type Value = number | string | boolean | null;
type Slot = { readonly present: false } | { readonly present: true; readonly value: Value };
type Ref =
  | { readonly arr: Id; readonly i: number }
  | { readonly node: Id }
  | { readonly cell: Id; readonly r: number; readonly c: number }
  | { readonly literal: Value };

type MarkTarget =
  | { readonly kind: 'node'; readonly id: Id }
  | { readonly kind: 'edge'; readonly id: Id }
  | { readonly kind: 'slot'; readonly arr: Id; readonly i: number }
  | { readonly kind: 'cell'; readonly table: Id; readonly r: number; readonly c: number };

interface ExecEvent {
  readonly line: string; // //@anchor name in source.ts, never a line number
  readonly note: { readonly key: string; readonly args: Record<string, Value> };
  readonly ops: readonly Op[];
}
```

### Supported Operations (18 `Op` Variants)

- **Comparison:** `compare`
- **Arrays:** `arr.create` / `arr.destroy` (with `label`, `role`), `arr.insert` / `arr.remove`, `arr.swap`, `arr.write`
- **Nodes & Links:** `node.insert` / `node.remove`, `node.patch` (keys typed per structure via `StructureFieldMap`), `link`
- **Marks:** `mark` (independent boolean flags: `{ target, flag, prev: boolean, next: boolean }`)
- **Variables & Call Stack:** `var`, `frame.push` / `frame.pop`
- **Frontiers (declared in initial `World`):** `frontier.insert` / `frontier.remove` (must name `frontier: Id`)
- **DP Tables (declared in initial `World`):** `cell` (with `deps: [number, number][]`)

No `edge.insert`/`edge.remove`, `table.create`/`destroy`, or `frontier.create`/`destroy` ops exist.

### Invariants

- `applyEvent` runs ops forward; `revertEvent` runs inverses in strict reverse order.
- A node must have zero outgoing links, zero incoming links (`World.incomingLinks`), and zero active marks before `node.remove`.
- `arr.remove` requires zero active marks on the removed slot and shifts higher slot marks down by `1` (`arr.insert` shifts up by `1`).
- `arr.destroy` requires zero active slot marks.
- Priority changes are emitted as `frontier.remove` followed by `frontier.insert`.
- `World.links` deletes slots set to `null` and `World.marks` deletes empty `Set`s, keeping `revert` structurally identical.
- Counters (`comparisons`, `swaps`, `writes`, `ticks`) update strictly inside `applyEvent` and `revertEvent`:
  - `compare` → `comparisons += 1`, `ticks += 1`
  - `arr.write` → `writes += 1`, `ticks += 1`
  - `arr.swap` → `swaps += 1`, `ticks += 2` (two writes)
  - All other ops cost `0` ticks.
- Transient overlays (`line`, `note`, `compareRefs`, `cellDeps`) derive exclusively from `events[cursor - 1]`, never from `World`.
- `graph.dist`, `discovered`, and `finished` use `null` to represent `+Infinity` / unset so all state remains JSON/structured-clone safe.
- `restoreWorldFromSnapshot` preserves and monotonically increments `world.versions` so `useSyncExternalStore` subscribers never miss checkpoint seeks.

## Execution Engine & Playback

- **Recording:** Sorting, graph, and DP generators run inside `src/workers/trace.worker.ts` (`start`, `start-graph`, `start-dp`), streaming event chunks (`500–2,500` events/chunk) and discarding chunk references immediately so heap usage is never doubled.
- **Separate statuses:** `recordingStatus` (`idle | generating | complete | truncated | error`) is tracked independently from `playerStatus` (`idle | playing | paused | ended`).
- **World state:** One mutable `World` per `EngineController`, paired with per-entity version numbers subscribed via React `useSyncExternalStore`.
- **Checkpoints & Seeking:** `seekTo(target)` starts from the current cursor or nearest checkpoint, whichever is strictly closer. Checkpoint interval is `max(500, ceil(eventCount / 50))` (~50 snapshots retained). During chunked recording, interval widens and unaligned intermediate snapshots are pruned.
- **Player loop:** `PlayerController` owns a single `requestAnimationFrame` loop converting speed (`1–2,000 steps/s`) into discrete event steps per frame (clamping `dt <= 100 ms`). Cursor is the sole source of truth; CSS/SVG transitions never advance state.
- **Determinism:** All randomness comes from `createSeededRng(seed)`. Algorithms never call `Math.random` or clock APIs. Ties break by stable `Id`.
- **Interactive linear sessions:** One persistent `Trace` per structure (`src/features/linear/sessionTrace.ts`). Each operation appends a segment (`{ id, label, start, end }`). Issuing an operation while paused/rewound asks for confirmation before discarding future segments. Compaction folds oldest complete segments into `trace.baseWorld` via `compactPrefix` and strips residual highlight marks whose matching clear op sits at the start of the retained trace (so step `0` renders clean while keeping `seek(k) === replaySequential(k)`). `Reset` returns to step `0` of retained history; separate `Clear` empties the structure.
- **Graph editor isolation:** Graph layout coordinates (`positions`) live outside `GraphTopology`. `topologySignature()` omits coordinates so moving nodes (mouse/touch/keyboard) records undo/redo without invalidating the active trace; topology, weight, or direction edits invalidate the trace immediately. Self-loops and parallel edges are allowed; adjacency lists sort by `(to.id, edge.id)` deterministically.

## State & Rendering

| State | Owner |
|---|---|
| `World`, `Trace`, checkpoints, `tapeKinds` | `EngineController` (one per workspace/compare panel) |
| `playerStatus`, `cursor`, `speed`, `waitingForStream` | `PlayerController` (via `useSyncExternalStore`) |
| Theme, inspector open, recent sessions | Global Zustand stores (`src/stores/preferences.ts`, `src/stores/recentSessions.ts`) |
| Graph node positions, pan/zoom, editor undo/redo | Feature view state (`src/features/graphs/graphHistory.ts`) |

- **Sorting bars:** DOM/SVG up to `100` bars; DPR-scaled Canvas above `100` bars (up to `2,000`) with cached hatch/cross-hatch/dot/stripe `CanvasPattern` fills (`>= 4px`) and height/shape top-cap ticks when sub-pixel.
- **Auxiliary arrays:** Cells up to `40` items; compact DPR Canvas strip above `40`.
- **Trees:** Shared O(n) contour-merging Reingold–Tilford tidy layout (`src/renderers/tree/tidyLayout.ts`) with pan/zoom (`TreeCanvas.tsx`); layout recomputes only on cursor/trace change, never during pan/zoom.
- **Hashing:** Bucket chains and open-addressing probe cards (`src/renderers/hash/HashTableRenderer.tsx`), using two-event `arr.create`/`destroy` rehash splits and prime capacity growth (capped at `97`).
- **Dynamic programming & Floyd-Warshall matrices:** `w-fit max-w-full`, `border-separate border-spacing-0`, and inset colored rings paired with state patterns and tags (`DEP`/`SET`/`TB`/`ANS`/`IMP`/`CYC`) so collapsed borders never obscure active states.
- **Graph rendering:** `GraphCanvas` curves parallel/bidirectional edges and self-loops, shows `CYC` dashed cycle styling, and adapts node sub-labels (`dist`, `timestamps`, `inDegree`, `component`, `none`). `FloydWarshallMatrix` renders paired `dist[i][j]` and `next[i][j]` tabs alongside the graph.
- **Execution tape:** Full-width DPR Canvas scrubber backed by `Uint8Array` (`1 B/event`) classification; draws discrete spaced event ticks when `total < bucketCount` (including a crisp centered single marker when `total === 1`) and bucketed stride-sampled bars for long traces.
- **Code panel:** `shiki/core` + JavaScript regex engine (`createJavaScriptRegexEngine`) with only TypeScript grammar and dark/light themes (zero WASM).

## Limits & Performance Targets

| Case | Limit |
|---|---|
| Bubble, Selection, Insertion Sort | `400` elements |
| Merge, Quick, Heap Sort | `2,000` elements |
| Counting Sort | `2,000` elements, integers, value range `≤ 1,000` |
| Linear bounded structures | Capacity `1–16` (`cap = 1` supported) |
| Linear session compaction cap | `2,000` retained events (auto-compacts oldest segment; manual `Compact` button available) |
| Trees | `500` nodes |
| Graphs | `150` nodes (`25` for animated Floyd-Warshall) |
| DP tables | Hard cap `2,500` cells (no virtualization) |
| Any trace | `200,000` events (`truncated` status beyond cap) |

Targets on a mid-range laptop: `60 fps` with `2,000` bars; seek `< 50 ms` on a full `200,000`-event trace. See [README.md](../README.md#measured-benchmarks) for measured results.

## Compare & Device Benchmarking

- Compare mode (`src/features/compare/`) runs `2–4` sorting algorithms on one `Object.freeze`d input with fresh cloned copies per worker.
- Shared operation clock: `compare = 1`, `write = 1`, `swap = 2` (2-tick swaps remain unapplied with `SWAP 1/2` until tick 2). Strictest input limit wins. Truncated/generating/error runs are never ranked.
- Real-time benchmarking (`src/workers/benchmark.worker.ts`) runs uninstrumented `plain` functions after warm-up, pre-cloning inputs outside `performance.now()`, calibrating batches `≥ 12 ms`, collecting `9` batches, reporting median + IQR + min–max, consuming an output checksum, supporting cancellation, and blocking during playback.

## Departures from the Original Design PDF

| Original PDF | Implemented Design | Reason |
|---|---|---|
| `edge.insert` / `edge.remove` ops | Removed; frozen edges live in initial `World` | Override 1: graphs are frozen during runs |
| `table.create/destroy` & `frontier.create/destroy` ops | Removed; declared in initial `World`; `frontier.*` takes `frontier: Id` | Override 2: simpler invariants, `arr.create/destroy` kept for hashing |
| `mark: { target: Id; prev: Mark; next: Mark }` | Independent boolean flag `{ target: MarkTarget; flag: MarkFlag; prev: boolean; next: boolean }` | Override 3: avoids precedence loss when flags overlap |
| `Value = number \| string \| null`; no `node.patch` | Adds `boolean` to `Value`; adds per-structure typed `node.patch` and `{ cell }` in `Ref` | Override 4: supports AVL/Trie/graph/hash/UF mutations cleanly |
| Compare ticks: `compare`, `swap`, `write` each = `1` | `compare = 1`, `write = 1`, `swap = 2` | Override 5: swap is two writes; completes on 2nd tick |
| Single player status enum | Separate `recordingStatus` and `playerStatus` | Override 6: streaming playback requires independent states |
| Zustand store per player | Pure `PlayerController` class read via `useSyncExternalStore` | Same reactivity with zero per-workspace store boilerplate |
| Compaction only at `200,000` events | `LINEAR_SESSION_MAX_EVENTS = 2,000` + manual `Compact` button + residual-mark stripping at step `0` | Keeps interactive sessions bounded and makes compaction inspectable |
| Standard Next.js static export output | Adds `scripts/postbuild-static-rsc.mjs` | Next.js `16.5.3` writes nested RSC segment paths while `<Link>` requests flat dot-joined names |
| Node version unspecified | Pinned to Active LTS Node `26` (`.nvmrc`, `.node-version`, `engines`) | Deterministic local & CI installs |
