# AlgoStudio — Design & Architecture Decisions

Log of approved decisions, overrides, and engineering tradeoffs made during implementation.

## 2026-12-22 — Pre-Phase 1 Review & Approved Overrides

### Missing `docs/ARCHITECTURE.md`
- At Phase 1 start, `docs/ARCHITECTURE.md` was not present in the workspace (only `AlgoStudio Technical Architecture.pdf` existed).
- Per user instruction ("Don't transcribe the PDF"), the PDF was not transcribed into `docs/ARCHITECTURE.md`. Once `docs/ARCHITECTURE.md` is added to the repo, the approved amendments and overrides below will be applied to it directly.

### Approved Engine & Event Model Amendments / Overrides
1. **Graph edges live in initial `World`:** No `edge.insert` / `edge.remove` ops. A graph is frozen during a run, so edges (with stable `Id`s, `from`, `to`, `weight`, `directed`) are declared in the initial `World`. Only their marks change during execution. Graph editor mutations live outside the trace and invalidate it; dragging node positions lives in renderer view state and does not invalidate the trace.
2. **Tables & frontiers declared in initial `World`; arrays keep create/destroy:** No `table.create`/`table.destroy` or `frontier.create`/`frontier.destroy` ops. Tables and frontiers are declared with `id`, `kind`, and `label` in the initial `World`. `frontier.insert` and `frontier.remove` must specify `frontier: Id`. Keep `arr.create` and `arr.destroy` (hash table rehashing requires them), with `label` and `role` metadata.
3. **Independent boolean mark flags:** Marks are independent flags rather than a single enum with precedence:
   `{ t: 'mark'; target: MarkTarget; flag: MarkFlag; prev: boolean; next: boolean }`
   where `target` can reference a node, edge, array slot, or DP cell.
4. **Node mutation & `Value`:** Add `boolean` to `Value` (`number | string | boolean | null`). Add `node.patch` with keys typed per structure (e.g., `dist`/`pred` for graphs, `height`/`bf` for AVL, `isEndOfWord` for Trie, slot `status` for hashing, `parent`/`rank` for Union-Find).
5. **Compare clock tick weights:** `compare = 1` tick, `arr.write = 1` tick, `arr.swap = 2` ticks (a swap performs two writes). Other operations cost `0` ticks. Maintain cumulative tick indexing in `Trace` for exact Compare seeks. Truncated runs are labeled `truncated` and never ranked as completed.
6. **Recording status vs. player status:** Track `recordingStatus` (`idle | generating | complete | truncated | error`) separately from `playerStatus` (`idle | playing | paused | ended`).
7. **Transient overlays:** Active `compare` refs, DP `deps`, active code `line` anchor, and `note` are derived exclusively from the last applied event (`events[cursor - 1]`), never stored in `World`.
8. **Interactive compaction & Reset vs. Clear:** After history compaction (when an interactive session hits the 200,000-event cap and oldest segments fold into the base `World`), `Reset` returns to the start of the retained history. A separate `Clear` action empties the data structure.
9. **Note templates & custom counters:** Note templates live in each algorithm's `meta.ts` (never in `core`), so adding an algorithm never requires engine edits. Core tracks `comparisons`, `swaps`, `writes`, and `ticks`; algorithm-specific counters (collisions, probes, rehashes, rotations, relaxations, passes) live in `var`.
10. **Container anchors & node-unlink invariant:** Root/head/tail pointers use `link` from container anchor IDs so rotations and head updates revert cleanly. Property tests verify no incoming/outgoing link remains before `node.remove`.
11. **Source anchors:** `//@anchor` comments in `source.ts` are stripped from displayed code while mapping anchor names to 1-based display lines. Tests verify every emitted `event.line` exists in `source.ts` and anchor names are unique.
12. **URL sharing:** Store algorithm, seed, generator settings (and short custom inputs up to ~2 KB encoded) in the URL hash (`#...`) for static-export compatibility. Show an explicit notice if custom input exceeds the cap.

### Approved Scope & Gate Decisions
- **DP table limit:** Hard cap of **2,500 cells**, no virtualization.
- **Phase 2 Bubble Sort UI cap:** Cap DOM/SVG rendering at **100 bars** in Phase 2 (tests still cover `n = 400`); raise the UI cap to **400 bars** when the Canvas renderer ships in Phase 3.
- **Phase 2 200,000-event gate:** Because reversed Bubble Sort at `n = 400` produces ~160,000 events, benchmark the 200,000-event memory, worker transfer, checkpoint, and seek costs using a **synthetic trace with a realistic mix of ops**.
- **Git:** Initialize a local repository and commit cleanly at the end of each phase.

## 2026-12-22 — Phase 1 Tooling & Design Decisions
- **Package manager:** `pnpm` (v10.33.4 installed; Node v26.8.1).
- **Fonts:** Bundle `geist` (sans UI) and `@fontsource/jetbrains-mono` (mono code/data with `tabular-nums`) locally so static export builds are deterministic and never depend on build-time Google Fonts network requests.
- **Styling:** Tailwind CSS v4 with semantic CSS custom properties in `src/app/globals.css` and `@theme inline`. Because `design/` is empty, tokens follow the prompt (`#0E0F11`, `#15171A`, `#E8E6E1`, compare amber, swap coral, visited blue, done mint) aligned with the Stitch reference project (`10920590559218143138`) for exact hex values (`#1C1F24`, `#262A30`, `#343942`, `#8A8F98`, `#F5B83D`, `#FF6B57`, `#5B9DFF`, `#4FD1A1`, `#4A505A` and container tints). A hand-tuned light theme uses the same semantic token names (Stitch's light surface table duplicated dark values and was overridden).
- **Non-color state signaling:** Define subtle repeating SVG/CSS pattern classes and textual/symbol labels alongside state colors for accessibility.
- **Shiki timing:** Defer installing `shiki` to Phase 2 when the code panel lands, avoiding unused dependencies in Phase 1.
- **ESLint layer boundaries:** Enforce dependency direction via ESLint flat config (`no-restricted-imports` + `no-restricted-globals` + `no-restricted-properties`):
  - `src/core/**`: imports nothing from React/DOM/Next/UI packages or other `src/` layers; forbids browser globals, `Math.random`, `Date.now`, `performance`.
  - `src/algorithms/**`: imports only `src/core/**` (and sibling algorithm files); same purity/determinism bans.
  - `src/renderers/**`: imports `src/core/**` (and UI/react/motion/lucide); forbids `algorithms`, `workers`, `features`, `app`.
  - `src/workers/**`: imports `src/core/**`, `src/algorithms/**`; forbids React/DOM/UI layers.
  - `src/features/**`: imports `src/renderers/**`, `src/algorithms/**`, `src/core/**`, `src/stores/**`, `src/components/**`; forbids `app`.
  - `src/app/**`: imports `src/features/**`, `src/stores/**`, `src/components/**`, `src/algorithms/**`.
  - Repo-wide: `@typescript-eslint/no-explicit-any` set to `error`.
- **Module catalog in Phase 1:** `src/features/workspace/catalog.ts` declares the exact 32 modules from prompt §6 (`Sorting`: 7, `Linear`: 6, `Trees`: 4, `Hashing`: 2, `Graphs`: 8, `Dynamic Programming`: 5), all marked `planned` and rendered as plain non-interactive items (`data-status="planned"`, no links/buttons/ARIA link roles). Stitch-only extra algorithms (`Binary Search`, `Sliding Window`, `A* Search`, `Edit Distance`) are excluded from v1 scope.
- **No fake state or dead playback footer:** Omit fake version badges, fake `"paused"` indicators, fake recent sessions, and unattached playback bars on the Dashboard. The playback bar and Execution Tape mount only in active workspace routes (Phase 2+).
- **Theme persistence & FOUC guard:** Persist preferences in `localStorage` under versioned key `algostudio:preferences:v1`, validated with Zod; fall back to defaults on corrupt or outdated payloads. Inject a tiny pre-paint inline script in `src/app/layout.tsx` to apply `data-theme` before first paint.
- **Shell layout lock:** Lock desktop shell to `h-dvh overflow-hidden` so sidebar and main content scroll independently while leaving space for the docked bottom Execution Tape in Phase 2+.
- **Keyboard shortcuts:** Wire `⌘/Ctrl+K` in Phase 1 via a reusable shortcut guard that ignores editable elements (`input`, `textarea`, `select`, `contentEditable`). Reserve `Space`, `←/→`, `Shift+←/→`, `R`, and `[`/`]` for Phase 2 player wiring.

## 2026-12-22 — Phase 2 Part A (Core Engine & Gate)
- **Counters semantics (with Override 5):** `compare` adds `comparisons += 1, ticks += 1`; `arr.write` adds `writes += 1, ticks += 1`; `arr.swap` adds `swaps += 1, ticks += 2` (leaving `writes` strictly as `arr.write` count so sorting inspectors report clear `comparisons`, `swaps`, `writes`, and `ticks = comparisons + writes + 2 * swaps`).
- **Infinity representation:** `graph.dist`, `discovered`, `finished` use `null` for `+Infinity` / unset so all `World` state remains plain JSON/structured-clone safe.
- **Unlink / unmark invariants:** `node.remove` checks exact field match, zero outgoing links, zero incoming links (tracked via `World.incomingLinks`), and zero active node marks. `arr.destroy` requires zero active slot marks. `arr.remove` requires zero active marks on the removed slot and shifts marks above `i` down by 1 (`arr.insert` shifts marks `>= i` up by 1).
- **Monotonic versions on checkpoint restore:** `restoreWorldFromSnapshot` preserves and bumps `world.versions` monotonically so React `useSyncExternalStore` subscribers never miss updates after seeking back to a checkpoint.
- **Links omission for `null`:** `World.links` deletes slot entries set to `null` (and deletes empty `Map`s), guaranteeing exact structural equality after `revert`. Same rule for empty `Set`s in `World.marks`.
- **Fast-check v5:** `fc.assert(...)` returns a `Promise` in `fast-check@5.0.1`; always `await fc.assert(...)` in tests.
- **200k-event gate benchmark:** Measured in real Chromium `161.0.8219.4` Web Worker on i5-11400H / 16 GB RAM:
  - Sorting mix: `194.6 ms` record, `535.6 ms` transfer wall (`10.8 ms` max chunk ingest), `54.59 MB` trace (`286 B/event`) + `4.42 MB` checkpoints (51 snapshots, `90.6 KB` each), typical seek `0.8 ms` median (`1.5 ms` p95), worst-case seek `0.9 ms`.
  - Mixed op mix (2,000 bars + 150 graph nodes / 300 edges + 40×40 DP table + PQ + frames): `181.0 ms` record, `523.0 ms` transfer wall (`7.6 ms` max chunk ingest), `55.16 MB` trace (`289 B/event`) + `5.11 MB` checkpoints (`104.7 KB` each), typical seek `1.4 ms` median (`2.4 ms` p95), worst-case seek `1.3 ms`.
  - Decision: Keep typed object events for Phase 2 Part B / MVP (seek is 20–55× faster than the 50 ms target). Revisit the documented compact columnar `ArrayBuffer` encoding (~10–12 MB / 50–60 B/event, < 15 ms zero-copy transfer) if Compare mode (4 × 200k traces) or mobile RAM profiling shows pressure.

## 2026-12-22 — Phase 2 Part B (Player, Tape, Code Panel, Bubble Sort)
- **Next.js 16.5.3 static-export RSC path workaround:** `output: 'export'` writes nested segment payloads (e.g., `out/sorting/bubble/__next.sorting/bubble/__PAGE__.txt`) while `<Link>` requests the flat dot-joined path (`__next.sorting.bubble.__PAGE__.txt`). Added `scripts/postbuild-static-rsc.mjs` to `pnpm build` so every static host serves both paths with zero 404s.
- **Shiki highlighter bundling:** Used `shiki/core` + `shiki/engine/javascript` (`createJavaScriptRegexEngine`) with only `typescript` grammar and `github-dark-default` / `github-light-default` themes — zero WASM assets required in static export; tokens rendered directly as React spans without `dangerouslySetInnerHTML`.
- **Execution tape scaling:** Maintain a compact `Uint8Array` (`1 B/event`) classification alongside `Trace` so the `<canvas>` scrubber buckets up to 200,000 events in O(width) with stride sampling and distinct height + color encoding per event type.
- **`TapeEventKind`:** Implemented as an `as const` object rather than `const enum` for clean compatibility across `isolatedModules`, Turbopack, SWC, and Vitest.
- **Worker streaming:** `src/workers/trace.worker.ts` emits chunks of events and immediately discards chunk references so peak heap is not doubled.
- **Phase 2 UI bar cap:** `BarRenderer` (DOM/SVG) caps UI input at 100 bars (`BUBBLE_SORT_META.maxElementsUi = 100`), while `bubble.test.ts` proves `n = 400` worst-case reversed completes under the 200,000-event cap (~160,400 events).

## 2026-12-22 — Phase 3 (Complete Sorting Module & Canvas Renderer)
- **Zero `src/core/` edits:** All 6 new sorting algorithms (Selection, Insertion, Merge, Quick, Heap, Counting) run cleanly on the frozen Phase 2 engine without modifying a single line in `src/core/`.
- **Canvas bar renderer (`> 100` bars):** `BarRenderer` promotes automatically to `CanvasBarRenderer` above 100 bars, caching `createPattern` hatch/cross-hatch/dot/stripe fills for widths `>= 4px` and drawing height/shape-coded top-cap markers (`pivot`, `swap`, `compare`, `active`) for sub-pixel bar widths (`2,000` bars).
- **Auxiliary arrays & Heap tree view:** Merge `aux` and Counting `count`/`output` render as labeled cells up to `40` items and compact DPR Canvas strips above that. Heap Sort derives its SVG tree view (`≤ 63` visible nodes) directly from `main` with zero duplicate tree ops.
- **Quick Sort iterative stack:** `runQuickSort` uses an explicit stack (pushing larger partition first) while emitting `frame.push`/`frame.pop`, avoiding JS call-stack overflow on `n = 2,000` sorted/reversed input with `last` pivot.
- **Counting Sort negatives:** Shifts bucket indices by `minVal` (`bucket = value - minVal`), enforcing integers and `maxVal - minVal ≤ 1,000` both in `SortingInputBar` and inside `validateCountingInput`.
- **Phase 3 real browser benchmarks (Chromium `161.0.8219.4`, i5-11400H / 16 GB RAM, static `out/` build):**
  - Merge Sort `n = 2,000` Canvas playback at `2,000 steps/s`: **`89.2 fps`** (`179` frames / `2,005.8 ms`, avg `11.21 ms`, p95 `12.2 ms`, max `30.3 ms`).
  - Bubble Sort reversed `n = 400` (`159,766` events): seek min `0.7 ms`, median **`0.9 ms`**, max **`7.9 ms`**.
  - Quick Sort `last`-pivot reversed `n = 2,000` (`200,000` events, `TRUNCATED`): seek min `0.9 ms`, median **`3.3 ms`**, max **`4.5 ms`**.

## 2026-12-22 — Phase 4 (Compare Mode & Device-Specific Benchmarking)
- **Zero `src/core/` edits:** Shared operation-clock logic (`resolveComparePosition`, `computeStrictestLimits`, `computeFinishRanks`) lives in `src/features/compare/compareClock.ts`; benchmark stats/checksum helpers live in `src/workers/benchmarkStats.ts` (respecting ESLint layer boundaries so `src/workers/` never imports from `src/features/`).
- **2nd-tick swap completion:** `resolveComparePosition` uses upper-bound minus 1 on `trace.tickPrefix` so a 2-tick `arr.swap` stays unapplied with `swapInProgress = true` (`SWAP 1/2` badge) at its 1st tick and completes strictly on its 2nd tick.
- **Input isolation:** Shared input is `Object.freeze`d; each panel and worker receives a cloned copy (`frozenInput.slice()`).
- **Benchmarking worker:** Pre-allocates all cloned batch inputs strictly outside `performance.now()`, runs warm-up passes first, calibrates `batchSize` until each batch exceeds `12 ms` (beating coarsened browser timers), runs `9` batches, consumes a deterministic output checksum so V8 cannot dead-code-eliminate the sort, labels results `Specific to this device`, supports cancellation, and blocks execution while Compare playback is running.
- **4-panel browser FPS benchmark (Chromium `161.0.8219.4`, i5-11400H, `1440×900`, `n = 32` Bubble/Selection/Merge/Quick playing at ~`299 t/s`):** **`69.6 fps`** (`137` frames in `1,969.4 ms`, avg `14.38 ms`, p95 `18.3 ms`, max `24.3 ms`).

## 2026-12-22 — Phase 5 (Linear Structures, Session Segments & Compaction)
- **Zero `src/core/` edits:** All 6 linear structures (Stack, Queue, Circular Queue, Deque, Singly Linked List, Doubly Linked List) register through `src/algorithms/registry.ts` using invertible ops on the frozen Phase 2 engine. Session segment management, branch discard, and compaction live in `src/features/linear/sessionTrace.ts`.
- **Unique node IDs across rewind/branch/compaction:** SLL and DLL store `nextSeq` in `World.vars` rather than module-level mutable state, so node IDs (`ln:0`, `dn:0`) remain deterministic and collision-free across rewind, branch discard, and compaction.
- **Circular Queue & Deque disambiguation:** Both track explicit `size` alongside modulo-wrapped `head`/`tail` so `FULL` and `EMPTY` remain unambiguous whenever `head === tail` (including capacity `1`). `CircularQueueRenderer` renders an SVG ring with radial `H`, `T`, and combined `H·T` markers plus a centered state readout (`EMPTY` / `PARTIAL` / `FULL`).
- **Branch discard on rewind:** Issuing a new operation while paused/rewound (`cursor < events.length`) opens an accessible confirmation dialog reporting the exact count of discarded steps and segments (`Discard & run` / `Cancel`, `Escape` cancels). Clicking a new op while the previous op is actively playing finishes the playing op smoothly and appends the next segment.
- **History compaction (`Override 8`):** Auto-compacts oldest complete segments above `LINEAR_SESSION_MAX_EVENTS` (`2,000`) and exposes an interactive `Compact` button in the inspector when `segments.length > 1`. If `cursor < foldCount`, `compactOldestSegment` advances via `engine.seek(foldCount)` first so entity listeners stay synchronized before `compactPrefix` shifts `cursor` to `0`. `Reset` returns to step `0` of retained history; separate `Clear` empties the structure and resets `compactedEventCount`.

## 2026-12-22 — Phase 6 (Graph Editor, BFS, DFS, Dijkstra)
- **Zero `src/core/` edits:** All three graph algorithms (BFS, DFS, Dijkstra) register through `src/algorithms/registry.ts` and stream traces via the existing `src/workers/trace.worker.ts` using a backwards-compatible `'start-graph'` message variant. Frozen nodes/edges (`Override 1`) and declared frontiers (`Override 2`) live strictly in the initial `World`.
- **Node position isolation:** Editor layout positions live in `GraphEditorSnapshot.positions` separate from `GraphTopology` (`directed`, `nodes`, `edges`). `topologySignature()` omits coordinates, so dragging nodes (mouse/touch) or nudging with Arrow keys records undo/redo without invalidating an active trace.
- **Self-loops, parallel edges & tie-breaking policy:** Both self-loops and parallel edges are allowed in the editor (self-loops render as staggered loop arcs; parallel/bidirectional pairs render as symmetric quadratic Bézier curves). Adjacency lists sort strictly by `(to.id, edge.id)` so traversal order and shortest-path tie-breaking are deterministic across runs. Dijkstra relaxes every parallel edge and records `predEdge` so the exact minimum-weight parallel edge receives the `mst`/`path` highlight.
- **Touch & keyboard accessibility:** Every SVG node and edge is focusable (`role="button"`, `tabIndex={0}`), supports `Arrow` key movement (`Shift` × 2.8), `Enter`/`Space` select/connect, and `Delete`/`Backspace` removal; the toolbar also provides form-based add-node, add-edge, weight/label editing, direction toggle, and undo/redo (`Ctrl+Z` / `Ctrl+Shift+Z` / `Ctrl+Y`).
- **Validation & edge cases:** Editor enforces `MAX_GRAPH_NODES = 150` and Zod-validated labels and finite weights (`-9999..9999`). Dijkstra explicitly rejects negative weights (including negative self-loops), naming the offending edge and weight; all three algorithms validate missing start nodes and report unreachable targets/nodes (`∞`).
- **Differential & E2E verification:** `graphs.test.ts` compares animated runs against independent `bfsPlain`, `dfsPlain`, and `dijkstraPlain` references across 30 random directed/undirected multigraphs plus a 150-node graph.

## 2026-12-22 — Stabilization & Deployment-Prep Pass
- **Node.js LTS pin:** Pinned Active LTS Node **`26`** (Lithium, promoted Oct 2026; local runtime `v26.8.1`) in `.nvmrc`, `.node-version`, and `package.json` (`engines` + `packageManager: pnpm@10.33.4`).
- **Vitest stability:** Configured `maxWorkers: 2` and `testTimeout: 15_000` in `vitest.config.ts` so `pnpm test` passes reliably on Node 26 / Windows with no extra CLI flags.
- **React hydration mismatch `#418` fix (caught by fresh-browser shared-URL E2E):** `SortingWorkspace` previously read `window.location.hash` inside `useState` initializer, causing server HTML vs. first client render mismatch on shared URLs (`#s=...`). Switched to `useSyncExternalStore` on `hashchange` (`getServerSnapshot = () => ''`) combined with memoized `overrideInput ?? hashInput ?? DEFAULT_INPUT`.
- **Post-compaction residual mark fix:** Added `stripResidualMarksFromCompactedBase()` in `src/features/linear/sessionTrace.ts`. After `compactPrefix`, any mark on `trace.baseWorld` whose first touch in retained events is a matching clear op (`prev: true, next: false`) is removed from both `baseWorld` and that event (and from `world` when `cursor === 0`), keeping step `0` visually clean and preserving exact `seek(k) === replaySequential(k)`.
- **Single-event & sparse tape rendering:** Updated `ExecutionTape.tsx` to render a baseline rail plus exactly 1 discrete tick per event when `total < bucketCount` (10 px centered marker when `total === 1`) instead of repeating the event across every pixel bucket.
- **Teardown & StrictMode leak audit:** Added idempotent `PlayerController.attach()` (called in workspace mount effects alongside `dispose()`), cleared `worker.onmessage`/`onerror` and bumped `runIdRef` on unmount in `SortingWorkspace`, `GraphWorkspace`, and `CompareWorkspace`, and cleared share-badge `setTimeout` timers on unmount in `SortingInputBar`.
- **Dense graph FPS benchmark (Chromium `161.0.8219.4`, i5-11400H, `1440×900`, `150` nodes, `900` directed edges, `1,202` Dijkstra events):** playing at `120 steps/s` **`62.1 fps`** (avg `16.11 ms`, p95 `30.3 ms`, max `36.2 ms`); dragging node `A` continuously **`118.5 fps`** (avg `8.44 ms`, p95 `18.2 ms`, max `30.3 ms`).
- **CI & static deploy prep:** Added `.github/workflows/ci.yml` (`push` / `pull_request` on `main`), `vercel.json`, `netlify.toml`, and manual-only `.github/workflows/deploy-pages.yml` (`workflow_dispatch`). Updated `docs/ARCHITECTURE.md` from the PDF with a full departures table and wrote `README.md`.

## 2026-12-22 — Phase 7 (Trees: BST, AVL, Binary Heap, Trie)
- **Zero `src/core/` edits:** All 4 tree structures register in `src/algorithms/registry.ts` using existing `bst`, `avl`, `trie`, `anchor`, and `arr (role: 'heap')` primitives. `src/features/linear/sessionTrace.ts` gained `appendCustomSegment()` so trees reuse the exact persistent segment history, branch discard dialog, compaction, residual-mark stripping, `Reset`, and `Clear` logic without duplication.
- **Duplicate key/word policy:** BST, AVL, and Trie reject duplicate keys/words with explicit messages and unchanged structure; Binary Heap permits duplicates.
- **AVL balance factor convention:** Uses `bf = height(right) - height(left)` matching `src/core/paper-traces.test.ts`, displaying `h` and `bf` on every node and emitting LL, RR, LR (`rotateLR1` + `rotateLR2`), and RL (`rotateRL1` + `rotateRL2`) as distinct trace steps.
- **Binary Heap synced view:** Stores elements strictly in `arrays.get('main')`; `TreeCanvas` derives the tidy binary tree directly from `main` while reusing `AuxArrayRenderer` below it (auto-promoting to DPR Canvas above `40` elements), eliminating tree/array desync. Switching Min/Max re-heapifies live in place.
- **Shared tidy layout (`src/renderers/tree/tidyLayout.ts`):** Contour-merging Reingold–Tilford layout supporting binary trees (left/right single-child lean) and arbitrary-branching tries with guaranteed zero same-depth overlap up to `500` nodes. Layout runs only when `engine` cursor/trace version changes, never during pan/zoom.
- **500-node browser benchmark (Chromium `161.0.8219.4`, i5-11400H, `1440×900`, `500`-node Binary Heap `buildHeap` with `338` events):** **`162.5 fps`** (avg `6.16 ms`, p95 `6.2 ms`, max `18.4 ms`); seek min **`0.0 ms`**, median **`0.3 ms`**, max **`1.3 ms`**.

## 2026-12-22 — Phase 8 (Hashing & Dynamic Programming)
- **Zero `src/core/` edits:** Both Phase 8A (Hashing) and Phase 8B (Dynamic Programming) run cleanly on the frozen Phase 2 engine (`git diff --name-only 3452d00..HEAD -- src/core` empty).
- **Phase 8A — Hashing (Commit `41d854e`):**
  - **Algorithms:** Separate Chaining and Linear Probing registered in `src/algorithms/registry.ts`, reusing persistent session segments, compaction, `Reset`, and `Clear` from `src/features/linear/sessionTrace.ts`.
  - **Hash function & upsert policy:** Negative-safe modulo `((n % m) + m) % m` for integers, rolling `poly31` mod `m` for strings. Duplicate-key insert updates in place (matching JS `Map` 1:1).
  - **Probing & tombstone invariants:** Linear Probing bounds every loop to `step = 0..cap-1` (never loops forever on full tables), emits explicit `passTombstone` steps during searches/inserts, and reuses the first encountered tombstone only after confirming the key does not appear further down the probe sequence.
  - **Two-event rehash split & prime capacity growth:** Resizes to `nextPrime(cap * 2)` (capped at `97`) when load factor exceeds the configurable threshold. Splitting `performRehash` into two discrete events (`unlink/destroy/create` followed by `relink/insert/patch`) ensures `applyEvent` updates `scratch` state cleanly before re-linking nodes, preventing `InvariantError` link mismatches and dropped keys caught by `fast-check`.
- **Phase 8B — Dynamic Programming:**
  - **Algorithms & hard cell cap:** 0/1 Knapsack, LCS, LIS (`O(n²)` using a `2 × n` table for `dp[i]` and `prev[i]`), Coin Change (`min` coins and unordered `ways` combinations), and Matrix Chain Multiplication (diagonal `len = 2..n` fill order + parenthesization traceback). All 5 enforce the approved `MAX_DP_CELLS = 2,500` hard cap inside `validate()`.
  - **Combination order & explicit impossible states:** Coin Change `ways` iterates coins in the outer loop and amounts in the inner loop to count unordered combinations without permutation double-counting. Unreachable `min` states remain `null` (`·`) and terminate with explicit `impossible` (`IMP`) narration/highlighting; `ways` reports `0 combinations`.
  - **DP table visual encoding:** `DPTableRenderer` uses `w-fit max-w-full`, `border-separate border-spacing-0`, and inset colored rings (`shadow-[inset_0_0_0_1.5px_...]`) paired with non-color state patterns and tags (`DEP`, `SET`, `TB`, `ANS`, `IMP`) so collapsed table borders never hide active state highlights. Above `140` cells, cells tighten into compact mode without per-cell text tags.
  - **Worker integration:** Added backwards-compatible `'start-dp'` request variant to `src/workers/traceProtocol.ts` and `src/workers/trace.worker.ts`.
  - **Verification:** Differential tests validate all 5 DP solvers against brute-force reference implementations on random small inputs plus empty/impossible edge cases, and hashing property tests validate both tables against JS `Map`. Catalog now stands at `27/32 ready` (`5 planned` — Phase 9 graphs only).
