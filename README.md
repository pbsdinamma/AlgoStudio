# AlgoStudio

An interactive, client-only **DSA visualization workbench** built like an oscilloscope for algorithms. Every algorithm records a deterministic trace of invertible events once inside a Web Worker; playback, rewind, scrubbing, and side-by-side comparisons move a single cursor through that trace without ever re-running the algorithm.

- **No backend, database, or accounts.** Everything runs in the browser as a Next.js static export.
- **MVP complete (Phases 1–6):** `16 / 32` modules live (`7` sorting, `Compare & Benchmark`, `6` linear structures, `3` graph algorithms + interactive editor).
- **Zero `src/core/` edits** across Phases 3–6 (only the StrictMode-safe `PlayerController.attach()` helper added during stabilization).

## Screenshots

| Catalog Dashboard (Dark) | Sorting — Merge Sort + Auxiliary Buffer |
|---|---|
| ![Catalog Dashboard](docs/screenshots/dashboard.png) | ![Merge Sort](docs/screenshots/sorting-merge.png) |

| Compare Mode (Shared Operation Clock) | Circular Queue Ring (Light Theme) |
|---|---|
| ![Compare Mode](docs/screenshots/compare.png) | ![Circular Queue](docs/screenshots/linear-ring.png) |

| Graph Editor & Dijkstra Shortest Path | Single-Event Execution Tape |
|---|---|
| ![Dijkstra](docs/screenshots/graph-dijkstra.png) | ![Single Event Tape](docs/screenshots/linear-stack-single-tape.png) |

---

## Quick Setup

Requires **Node.js `26` (Active LTS, pinned in `.nvmrc` and `.node-version`)** and **`pnpm 10+`**.

```bash
pnpm install --frozen-lockfile
pnpm dev
```

Open `http://localhost:3000`.

### Scripts

| Command | Purpose |
|---|---|
| `pnpm dev` | Local Next.js dev server |
| `pnpm typecheck` | `next typegen && tsc --noEmit` |
| `pnpm lint` | ESLint with strict layer-boundary & purity rules |
| `pnpm test` | Vitest unit, property (`fast-check`), and component tests (`maxWorkers: 2`) |
| `pnpm build` | Static export to `out/` + `scripts/postbuild-static-rsc.mjs` |
| `pnpm test:e2e` | Playwright Chromium E2E tests against the built `out/` directory |
| `pnpm check` | Runs `typecheck`, `lint`, `test`, and `build` |

---

## Architecture

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/DECISIONS.md](docs/DECISIONS.md) for the complete specification, invariants, and departures from the original design PDF.

```mermaid
flowchart LR
  A["Validated input (Zod)"] --> B["Algorithm run() in Web Worker"]
  B -->|"event chunks"| C["Trace + Checkpoints"]
  C --> D["PlayerController cursor"]
  D --> E["Mutable World (versioned)"]
  E --> F["Renderer (DOM / SVG / Canvas)"]
  E --> G["Inspector, Frontiers & CodePanel"]
```

**ESLint-enforced layer boundaries:**

- `src/core/` → imports nothing (no React, DOM, clocks, or `Math.random`).
- `src/algorithms/` → imports only `src/core/` (and sibling algorithm files); pure and deterministic.
- `src/renderers/` → imports `src/core/` and UI primitives (no `algorithms`, `workers`, `features`, or `app`).
- `src/workers/` → imports `src/core/` and `src/algorithms/` (never `features`).
- `src/features/` → orchestrates workspaces, compare clock, session traces, editor history, and playback controls.
- `src/app/` → static App Router pages and design tokens.

---

## How Rewind Works

1. **Record once:** An algorithm generator yields `ExecEvent` records (`{ line, note, ops }`) in a Web Worker. Each `Op` carries everything needed to reverse itself (`prev` and `next` values for `var`, `arr.write`, `node.patch`, `link`, `mark`, and `cell`; full `item`/`node` payloads for insert/remove; symmetric indices for `arr.swap`).
2. **Apply & revert:** `applyEvent` runs `ops` forward; `revertEvent` runs exact inverses in reverse order. Counters (`comparisons`, `swaps`, `writes`, `ticks`) update strictly inside `apply` and `revert`.
3. **Adaptive checkpoints:** `seekTo(target)` starts from whichever is strictly closer — the current cursor or the nearest retained checkpoint (spaced at `max(500, ceil(eventCount / 50))`, capped around ~50 world copies).
4. **Single source of truth:** `PlayerController` runs one `requestAnimationFrame` loop (`1–2,000 steps/s`) that only moves `trace.cursor`. Active code anchors (`//@anchor`), explanations, and `compare` refs derive strictly from `events[cursor - 1]`.
5. **Interactive compaction (linear structures):** Each operation appends a segment to one session trace. Rewinding and issuing a new op asks for confirmation before discarding future segments. Compacting folds the oldest complete segment into `trace.baseWorld` and strips residual highlight marks whose matching clear op sits at the start of the retained trace, keeping step `0` clean while maintaining `seek(k) === replaySequential(k)`.

---

## How to Add an Algorithm (No Engine Edits)

For a **sorting algorithm** (same pattern applies to linear structures and graph algorithms):

1. Create `src/algorithms/sorting/<slug>/` with:
   - `source.ts` — readable TypeScript with unique `//@anchor` comments (stripped from display, mapped to 1-based line numbers).
   - `meta.ts` — `AlgorithmMeta` (id, name, complexity profile, input cap, `formatNote(note)` templates).
   - `plain.ts` — uninstrumented reference function used for differential tests and device benchmarking.
   - `run.ts` — generator yielding strictly invertible `ExecEvent`s referencing anchors from `source.ts`.
   - `index.ts` — exports the `SortingAlgorithmDefinition`.
2. Register the definition in [src/algorithms/registry.ts](src/algorithms/registry.ts).
3. Flip its entry in [src/features/workspace/catalog.ts](src/features/workspace/catalog.ts) from `planned` to `ready` with its `href`.
4. Add a thin static page under `src/app/sorting/<slug>/page.tsx` rendering `<SortingWorkspace algorithmId="..." />`.
5. Add unit/property tests verifying: `run` matches `plain` and reference output, every emitted `event.line` exists in `source.ts` with unique anchors, and full rewind restores `baseWorld`.

---

## Measured Benchmarks

*Hardware: ASUS TUF Gaming F17 (FX706HF), Intel Core i5-11400H (6C/12T), 16 GB RAM, Windows 11, Chromium `161.0.8219.4`.*

| Benchmark | Measured Result |
|---|---|
| 200k-event sorting synthetic trace (worker) | `194.6 ms` record · `535.6 ms` transfer (`10.8 ms` max chunk) · `54.59 MB` trace (`286 B/ev`) + `4.42 MB` checkpoints · seek **`0.8 ms`** med / **`0.9 ms`** worst |
| 200k-event mixed synthetic trace (worker) | `181.0 ms` record · `523.0 ms` transfer (`7.6 ms` max chunk) · `55.16 MB` trace (`289 B/ev`) + `5.11 MB` checkpoints · seek **`1.4 ms`** med / **`1.3 ms`** worst |
| Merge Sort `n = 2,000` bars (Canvas, `2,000 steps/s`) | **`89.2 fps`** (avg `11.21 ms`, p95 `12.2 ms`, max `30.3 ms`) |
| Bubble Sort reversed `n = 400` (`159,766` events) | Seek **`0.9 ms`** med / **`7.9 ms`** max |
| Quick Sort `last` pivot `n = 2,000` (`200,000`, `TRUNCATED`) | Seek **`3.3 ms`** med / **`4.5 ms`** max |
| Compare 4 panels (`1440×900`, `n = 32`, ~`299 t/s`) | **`69.6 fps`** (avg `14.38 ms`, p95 `18.3 ms`, max `24.3 ms`) |
| Dense graph `150` nodes / `900` directed edges — playing Dijkstra (`120 steps/s`) | **`62.1 fps`** (avg `16.11 ms`, p95 `30.3 ms`, max `36.2 ms`) |
| Dense graph `150` nodes / `900` directed edges — dragging node `A` | **`118.5 fps`** (avg `8.44 ms`, p95 `18.2 ms`, max `30.3 ms`) |

*(Note: the 150-node graph benchmark runs `GraphCanvas` directly via [tests/bench/phase6-graph-bench.mjs](tests/bench/phase6-graph-bench.mjs) with a production React bundle.)*

---

## Limitations & Roadmap

- **Current module coverage (`16 / 32`):** Phases 7–10 remain planned (Trees: BST, AVL, Binary Heap, Trie; Hashing: Separate Chaining, Linear Probing; DP: 0/1 Knapsack, LCS, LIS, Coin Change, Matrix Chain; Graphs: Bellman-Ford, Floyd-Warshall, Prim, Kruskal, Topological Sort; final accessibility/dashboard pass).
- **Dense graphs (`> 45` nodes):** Edge weight pills and node status sub-labels hide automatically to avoid clutter; the inspector table displays the first `60` nodes.
- **Graph undo after topology edit:** Undoing a topology/weight/direction edit restores the prior graph, while keeping the cleared trace invalidated until you click `Run`.
- **URL sharing:** Supports sorting workspaces only (up to `2 KB` hash payload).
- **Memory encoding:** Uses plain typed event objects (~`286 B/event`, ~`55 MB` at `200,000` events). A compact columnar `ArrayBuffer` encoding (~`10–12 MB`) is deferred unless multi-panel mobile memory profiling requires it.
- **No virtualization for DP tables:** Hard cap of `2,500` cells per approved decision.

---

## Static Deployment (Not Yet Published)

Configs are pre-wired for static export (`out/`). Do **not** publish until you are ready.

- **Vercel:** Import the GitHub repo — `vercel.json` sets `pnpm install --frozen-lockfile`, `pnpm build`, output `out`, `trailingSlash: true`, `cleanUrls: true`. Ensure Node `26` is selected in project settings.
- **Netlify:** Import the GitHub repo — `netlify.toml` sets `command = "pnpm build"`, `publish = "out"`, `NODE_VERSION = "26"`, `PNPM_VERSION = "10.33.4"`.
- **GitHub Pages (manual):** `.github/workflows/deploy-pages.yml` uses `workflow_dispatch` only (never deploys automatically on push). Enable **Settings → Pages → Source: GitHub Actions**, then run the workflow manually from the **Actions** tab. *(Note: project subpaths like `/AlgoStudio/` require setting `basePath` in `next.config.ts`; root custom domains work as-is.)*
- **Cloudflare Pages / any static host:** Build command `pnpm build`, output directory `out`, Node `26`, `pnpm install --frozen-lockfile`.
