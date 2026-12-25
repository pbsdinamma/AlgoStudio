# AlgoStudio

**Live demo:** https://algo-studio-three.vercel.app/

An interactive, client-only **DSA visualization workbench** built like an oscilloscope for algorithms. Every algorithm records a deterministic trace of invertible events once inside a Web Worker; playback, rewind, scrubbing, and side-by-side comparisons move a single cursor through that trace without ever re-running the algorithm.

- **No backend, database, or accounts.** Everything runs in the browser as a Next.js static export (`output: 'export'`, `37` prerendered static routes).
- **All `32 / 32` modules live (`0 planned`):**
  - **Sorting (7) + Compare & Benchmark:** Bubble, Selection, Insertion, Merge, Quick, Heap, Counting
  - **Linear (6):** Stack, Queue, Circular Queue, Deque, Singly Linked List, Doubly Linked List
  - **Trees (4):** BST, AVL, Binary Heap, Trie
  - **Hashing (2):** Separate Chaining, Linear Probing
  - **Graphs (8) + Interactive Editor:** BFS, DFS, Dijkstra, Bellman-Ford, Floyd-Warshall, Prim, Kruskal, Topological Sort
  - **Dynamic Programming (5):** 0/1 Knapsack, LCS, LIS (`O(n²)`), Coin Change (`min` & `ways`), Matrix Chain Multiplication
- **Engine stability:** All `31` catalog modules added after Phase 2 (plus `/compare`) required zero engine edits. `src/core/` had only **one** post-Phase 2 commit (`3452d00`: `src/core/player.ts`, `+13 / -2` lines), adding idempotent `PlayerController.attach()` and guarding `dispose()` for React StrictMode remounts.

## Screenshots

| Catalog Dashboard (Search, Filters & Recent Sessions) | Sorting — Merge Sort + Auxiliary Buffer |
|---|---|
| ![Catalog Dashboard](docs/screenshots/dashboard.png) | ![Merge Sort](docs/screenshots/sorting-merge.png) |

| Compare Mode (Shared Operation Clock) | Circular Queue Ring (Light Theme) |
|---|---|
| ![Compare Mode](docs/screenshots/compare.png) | ![Circular Queue](docs/screenshots/linear-ring.png) |

| AVL Tree (Heights, Balance Factors & Rotations) | Linear Probing (Tombstones & Probes) |
|---|---|
| ![AVL Tree](docs/screenshots/trees-avl.png) | ![Linear Probing](docs/screenshots/hashing-linear-probing.png) |

| 0/1 Knapsack DP (Dependencies & Recurrence) | Kruskal Spanning Forest + Union-Find |
|---|---|
| ![0/1 Knapsack](docs/screenshots/dp-knapsack.png) | ![Kruskal](docs/screenshots/graph-kruskal.png) |

---

## Quick Setup

Requires **Node.js `26` (Active LTS, pinned in `.nvmrc` and `.node-version`)** and **`pnpm 10.33.4`**.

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
- `src/features/` → orchestrates workspaces, compare clock, session traces, graph history, and playback controls.
- `src/app/` → static App Router pages and semantic CSS tokens.

---

## How Rewind Works

1. **Record once:** An algorithm generator yields `ExecEvent` records (`{ line, note, ops }`) in a Web Worker. Each `Op` carries everything needed to reverse itself (`prev`/`next` values for `var`, `arr.write`, `node.patch`, `link`, `mark`, and `cell`; full `item`/`node` payloads for insert/remove; symmetric indices for `arr.swap`).
2. **Apply & revert:** `applyEvent` runs `ops` forward; `revertEvent` runs exact inverses in reverse order. Counters (`comparisons`, `swaps`, `writes`, `ticks`) update strictly inside `apply` and `revert`.
3. **Adaptive checkpoints:** `seekTo(target)` starts from whichever is strictly closer — the current cursor or the nearest retained checkpoint (spaced at `max(500, ceil(eventCount / 50))`).
4. **Single source of truth:** `PlayerController` runs one `requestAnimationFrame` loop (`1–2,000 steps/s`) that only moves `trace.cursor`. Active code anchors (`//@anchor`), explanations, and `compare` refs derive strictly from `events[cursor - 1]`.
5. **Interactive compaction (linear, trees, hashing):** Each operation appends a segment to one persistent session trace. Rewinding and issuing a new op asks for confirmation before discarding future segments. Compacting folds the oldest complete segment into `trace.baseWorld` and strips residual highlight marks whose matching clear op sits at the start of the retained trace, keeping step `0` clean while maintaining `seek(k) === replaySequential(k)`.

---

## How to Add an Algorithm (No Engine Edits)

1. Create `src/algorithms/<category>/<slug>/` with:
   - `source.ts` — readable TypeScript with unique `//@anchor` comments (stripped from display, mapped to 1-based line numbers).
   - `meta.ts` — metadata (id, name, complexity profile, input cap, `formatNote(note)` templates).
   - `plain.ts` — uninstrumented reference function used for differential tests (and benchmarking for sorting).
   - `run.ts` — generator yielding strictly invertible `ExecEvent`s referencing anchors from `source.ts`.
   - `index.ts` — exports the module definition.
2. Register the definition in [src/algorithms/registry.ts](src/algorithms/registry.ts).
3. Add or update its entry in [src/features/workspace/catalog.ts](src/features/workspace/catalog.ts).
4. Add a thin static page under `src/app/<category>/<slug>/page.tsx` mounting the category workspace.
5. Add unit/property tests verifying: `run` matches reference output, every emitted `event.line` exists in `source.ts` with unique anchors, and full rewind restores `baseWorld`.

---

## Measured Benchmarks & Quality Audit

*Hardware: ASUS TUF Gaming F17 (FX706HF), Intel Core i5-11400H (6C/12T), 16 GB RAM, Windows 11, Chromium `161.0.8219.4`, Node `v26.8.1`.*

### Runtime Performance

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
| 500-node Binary Heap `buildHeap` (`TreeCanvas`, `338` events) | **`162.5 fps`** (avg `6.16 ms`, p95 `6.2 ms`, max `18.4 ms`) · seek **`0.0 ms`** min / **`0.3 ms`** med / **`1.3 ms`** max |
| DP `50 × 50` Knapsack (`2,500` cells, worker record + DOM render) | **`304 ms`** end-to-end |
| Shell DOM stability during 600 ms Bubble Sort playback | **`0`** `<header>` mutations · **`0`** sidebar `<aside>` mutations |

### Static Export Bundle Footprint (`out/_next/static`)

- **All static JS combined:** `1,768.0 KB` raw / **`498.8 KB` gzip** across `40` chunks (zero WASM).
- **All CSS combined:** `42.1 KB` raw / **`8.6 KB` gzip**.
- **Initial route JS payload (gzip):** `/` `258.2 KB` · `/dp/knapsack-01` `314.5 KB` · `/hashing/linear-probing` `316.5 KB` · `/linear/circular-queue` `319.8 KB` · `/trees/avl` `320.9 KB` · `/compare` `321.6 KB` · `/sorting/bubble` `322.8 KB` · `/graphs/floyd-warshall` `325.0 KB`.

### Accessibility & Responsive Matrix

- **Responsive & theme matrix:** `34` routes × `4` viewports (`360`, `768`, `1024`, `1440px`) × `2` themes (`dark`, `light`) = **`272 / 272` passed**, zero horizontal overflow, zero console/page errors.
- **ARIA & landmarks:** `<main>`, skip-to-content link, and `0` unlabeled visible controls across all audited workspace types.
- **Reduced motion:** `prefers-reduced-motion: reduce` clamps transitions to `0.01ms`.
- **Contrast (WCAG AA ≥ 4.5:1):** Every dark and light foreground/background pair verified; Phase 10 darkened light-theme `--state-compare` from `#9a6500` (`4.44:1`) to **`#855500`** (`> 5.1:1`).

---

## Known Limitations

- **Compact high-density thresholds:**
  - Dense graphs (`> 45` nodes) hide edge weight pills and node status sub-labels; inspector tables show the first `60` nodes.
  - DP tables (`> 140` cells) and Floyd-Warshall matrices (`> 10` nodes) hide per-cell text tags while keeping colored inset rings and state patterns.
  - Floyd-Warshall (`> 8` nodes) suppresses non-improving `(k, i, j)` steps so `25`-node traces remain compact.
  - Hashing capacity growth caps at `97` slots for visualization readability.
- **0/1 Knapsack row label indexing:** Row labels display 0-based item indices (`i0`, `i1`, …) matching `selected items: [1, 2]`, while recurrence narration references 1-based DP row index `dp[i]`.
- **Graph undo after topology edit:** Undoing a topology/weight/direction edit restores the prior graph while keeping the cleared trace invalidated until you press `Run`.
- **URL sharing:** Implemented for sorting workspaces only (up to `2 KB` hash payload).
- **Memory encoding:** Uses plain typed event objects (~`286 B/event`, ~`55 MB` at `200,000` events). A compact columnar `ArrayBuffer` encoding (~`10–12 MB`) is deferred for future optimization.
- **No DP virtualization:** Hard cap of `2,500` cells per approved design decision.

---

## Deployment

**Live on Vercel:** https://algo-studio-three.vercel.app/

Configs are also ready for other static hosts (`out/`):

- **Vercel (Live):** `vercel.json` sets `"framework": null`, `pnpm install --frozen-lockfile`, `pnpm build`, output `out`, `trailingSlash: true`, `cleanUrls: true` (Node `26.x`).
- **Netlify:** Import the GitHub repo — `netlify.toml` sets `command = "pnpm build"`, `publish = "out"`, `NODE_VERSION = "26"`, `PNPM_VERSION = "10.33.4"`.
- **GitHub Pages (manual):** `.github/workflows/deploy-pages.yml` uses `workflow_dispatch` only (never auto-deploys on push). Enable **Settings → Pages → Source: GitHub Actions**, then trigger it manually from **Actions**. *(Project subpaths like `/AlgoStudio/` require setting `basePath` in `next.config.ts`; root custom domains work as-is.)*
- **Cloudflare Pages / any static host:** Build command `pnpm build`, output directory `out`, Node `26`, `pnpm install --frozen-lockfile`.
