# AlgoStudio — Final Engineering Report

- **Date:** 2026-12-22
- **Repository:** `https://github.com/pbsdinamma/AlgoStudio` (`main`)
- **Final commit:** `6ee9f02` (13 commits across Phases 1–10 + stabilization pass)
- **Status:** Complete (`32 / 32` catalog modules live, `0 planned`; `31` catalog modules + `/compare` added after Phase 2 with zero algorithm-driven engine edits; `1` post-Phase 2 `src/core/` commit: `3452d00`, `src/core/player.ts`, `+13 / -2` lines)
- **CI status (`6ee9f02`):** **Passed** (`completed` / `success`, [run `51105273508`](https://github.com/pbsdinamma/AlgoStudio/actions/runs/51105273508))
- **Deployment status:** Static export and host configs prepared (Node `26.x` confirmed supported and default on Vercel); **not yet published** (awaiting approval)

---

## 1. Executive Summary

AlgoStudio is a client-only interactive DSA visualization workbench built as an "oscilloscope for algorithms." Every algorithm executes inside a Web Worker once and yields a deterministic trace of invertible `ExecEvent` records. Playback, rewind, scrubbing, stepping, and side-by-side comparisons move a single cursor through that trace without ever re-running the algorithm.

- **Zero backend, database, or auth:** Next.js `16.5.3` static export (`output: 'export'`, `trailingSlash: true`, `37` prerendered static pages covering `34` app routes plus `/_not-found` and `/icon.svg`).
- **Source size:** `30,427` lines of TypeScript/TSX across `src/`.
- **Strict isolation:** ESLint enforces one-way layer boundaries, determinism, and zero `any` across the entire repo.
- **Engine stability (`src/core/`):** Phase 2 shipped `1` catalog module (`Bubble Sort`). All **`31`** catalog modules added after Phase 2 (`6` sorting in Phase 3 + `6` linear in Phase 5 + `3` graphs in Phase 6 + `4` trees in Phase 7 + `2` hashing in Phase 8A + `5` DP in Phase 8B + `5` graphs in Phase 9 = `31`), plus the `/compare` route with device benchmarking (Phase 4, outside the 32-entry catalog), required **zero** edits to `src/core/`. Across Phases 3–10, `src/core/` changed in exactly **one** commit: stabilization commit `3452d00` (`src/core/player.ts`, `+13 / -2` lines), which made `unsubscribeEngine` nullable (`(() => void) | null = null`), extracted idempotent `PlayerController.attach()` (called from the constructor and workspace mount effects), and guarded `dispose()` for React StrictMode dev mount → cleanup → remount cycles.

---

## 2. Technology Stack & Environment

| Component | Version / Detail |
|---|---|
| Framework | Next.js `16.5.3` (App Router, Turbopack, static export + `scripts/postbuild-static-rsc.mjs`) |
| UI & State | React `19.3.1`, TypeScript `5.9.3` (`strict`, `noUncheckedIndexedAccess`, zero `any`), Tailwind CSS v4, Zustand `5.1.1`, Motion `15.0.3`, Lucide |
| Code Highlighting | Shiki `4.7.0` (`shiki/core` + `createJavaScriptRegexEngine`, TypeScript grammar only, zero WASM) |
| Validation | Zod `4.6.7` |
| Fonts | Locally bundled `geist` and `@fontsource/jetbrains-mono` (`tabular-nums`) |
| Testing | Vitest `5.1.2` (`pool: 'threads'`, `maxWorkers: 2`, `testTimeout: 15_000`), `fast-check` `5.0.1`, Testing Library, Playwright `1.66.1` (`workers: 1`, `channel: 'chromium'`) |
| Runtime & PM | Node.js **`26` Active LTS** (`v26.8.1` locally, pinned in `.nvmrc`, `.node-version`, `package.json`), `pnpm 10.33.4` |
| Benchmark Machine | ASUS TUF Gaming F17 (`FX706HF`), Intel Core i5-11400H (6C/12T), 16 GB RAM, Windows 11, Chromium `161.0.8219.4` |

---

## 3. Architecture Overview

```mermaid
flowchart LR
  A["Validated input (Zod)"] --> B["Algorithm run() in Web Worker"]
  B -->|"event chunks"| C["Trace + Checkpoints"]
  C --> D["PlayerController cursor"]
  D --> E["Mutable World (versioned)"]
  E --> F["Renderer (DOM / SVG / Canvas)"]
  E --> G["Inspector, Frontiers & CodePanel"]
```

### Layer Boundaries (ESLint-Enforced)

| Layer | Responsibility | Restrictions |
|---|---|---|
| `src/core/` | 18 invertible `Op` types, `World`, `apply`/`revert`, `Trace`, adaptive checkpoints, `EngineController`, `PlayerController`, seeded RNG, `//@anchor` parser | Zero React, DOM, Next, clocks, or `Math.random` |
| `src/algorithms/` | `sorting/`, `linear/`, `trees/`, `hashing/`, `graphs/`, `dp/`, `registry.ts` | Pure TS; imports only `src/core/` and sibling algorithm files |
| `src/renderers/` | `bars/`, `list/`, `tree/`, `hash/`, `graph/`, `table/` | Forbids `algorithms`, `workers`, `features`, `app` |
| `src/workers/` | `trace.worker.ts` (`start`, `start-graph`, `start-dp`), `benchmark.worker.ts`, protocols, stats | Forbids `features`, React, DOM, UI |
| `src/features/` | Workspaces, compare clock, persistent session traces, graph undo/redo, playback bar, execution tape, Shiki code panel, inspector, inputs, catalog | Forbids `app` |
| `src/app/` | Static App Router pages, semantic tokens (`globals.css`), pre-paint theme guard | Imports features, stores, components, algorithms |

### Key Engine Decisions & Overrides (`docs/DECISIONS.md`)

1. Frozen graph edges live in initial `World` (no `edge.insert`/`edge.remove`).
2. Tables and frontiers are declared in initial `World`; `frontier.insert`/`remove` name `frontier: Id`; `arr.create`/`destroy` remain for hash rehashing.
3. Marks are independent boolean flags (`{ t: 'mark', target, flag, prev, next }`) rather than a single enum with precedence.
4. `Value` includes `boolean`; `node.patch` keys are typed per structure via `StructureFieldMap`.
5. Compare clock tick weights: `compare = 1`, `arr.write = 1`, `arr.swap = 2`; other ops cost `0`.
6. `recordingStatus` (`idle | generating | complete | truncated | error`) is separate from `playerStatus` (`idle | playing | paused | ended`).
7. Transient overlays (`line`, `note`, `compareRefs`, `cellDeps`) derive strictly from `events[cursor - 1]`.
8. Interactive compaction (`LINEAR_SESSION_MAX_EVENTS = 2,000` + manual `Compact`) folds oldest segments into `baseWorld` and strips residual highlight marks at step `0`. `Reset` returns to retained history start; `Clear` empties the structure.
9. `graph.dist`, `discovered`, and `finished` use `null` for `+Infinity`/unset so all state stays structured-clone safe.
10. `restoreWorldFromSnapshot` bumps `world.versions` monotonically so `useSyncExternalStore` subscribers never miss checkpoint seeks.

---

## 4. Commit History & Phase Delivery

| Commit | Phase | Summary |
|---|---|---|
| `41c498b` | Phase 1 | Tooling, ESLint layer boundaries, dark/light semantic tokens, responsive shell, command palette, 32-module catalog |
| `099566f` | Phase 2A | Pure `src/core/` (18 ops), checkpoints, `fast-check` property tests, AVL/Dijkstra paper traces, 200k-event worker benchmark |
| `1fdc105` | Phase 2B | Worker chunk streaming, `PlayerController` (`1–2,000 steps/s`), Canvas `ExecutionTape`, Shiki `CodePanel`, URL hash sharing, Bubble Sort |
| `0109fd9` | Phase 3 | All 7 sorting algorithms, `CanvasBarRenderer` (`>100` up to `2,000` bars), aux buffers, synced Heap tree view |
| `6e341ab` | Phase 4 | Compare mode (`2–4` panels, shared tick clock, 2nd-tick swap completion) & calibrated plain-function benchmark worker |
| `01ce3a7` | Phase 5 | 6 linear structures, Circular Queue SVG ring (`cap 1–16`), persistent session segments, branch-discard dialog, compaction |
| `a3f18c4` | Phase 6 | Interactive graph editor (mouse/touch/keyboard, undo/redo, `≤150` nodes, move preserves trace), BFS, DFS, Dijkstra |
| `3452d00` | Stabilization | `docs/ARCHITECTURE.md`, residual-mark compaction fix, single-event tape fix, React hydration `#418` fix, leak audit, Node `26` pin, CI, deploy configs, `README.md` |
| `2f98dc6` | Phase 7 | BST, AVL (`bf = h(R) - h(L)`, distinct LL/RR/LR/RL steps), Binary Heap (min/max + synced array), Trie (pruning delete), O(n) tidy layout, pan/zoom (`≤500` nodes) |
| `41d854e` | Phase 8A | Separate Chaining & Linear Probing hash tables (negative-safe int / `poly31` string hash, bounded probing, tombstones, prime resizing, 2-event rehash split) |
| `32e00a5` | Phase 8B | 0/1 Knapsack, LCS, LIS (`O(n²)`), Coin Change (`min` & unordered `ways`), Matrix Chain Multiplication (`2,500`-cell cap, recurrence, deps, traceback) |
| `1b2f669` | Phase 9 | Bellman-Ford (negative cycles), Floyd-Warshall (`dist`/`next` matrices, `≤25` nodes), Prim & Kruskal (undirected, spanning forest, Union-Find), Topological Sort (directed, cycle detection) |
| `6ee9f02` | Phase 10 | Dashboard search/filters/recent sessions, light-theme WCAG AA contrast fix, 272-check responsive/theme matrix, bundle/runtime profiling, final docs & screenshots |

---

## 5. Module Coverage (`32 / 32` Live)

| Category | Count | Modules | Key Limits & Features |
|---|---|---|---|
| **Sorting** | 7 (+ `/compare`) | Bubble, Selection, Insertion, Merge, Quick, Heap, Counting | `400` quadratic / `2,000` others; Counting integer range `≤ 1,000`; Canvas `> 100` bars; URL hash sharing (`≤ 2 KB`); 2–4 panel Compare + device benchmark |
| **Linear** | 6 | Stack, Queue, Circular Queue, Deque, Singly Linked List, Doubly Linked List | Bounded `cap 1–16` (`cap 1` works); SVG ring view; persistent multi-op session traces; branch-discard confirmation; compaction (`Reset` vs `Clear`) |
| **Trees** | 4 | BST, AVL, Binary Heap, Trie | Up to `500` nodes; contour-merging Reingold–Tilford tidy layout; pan/zoom; duplicate rejection (BST/AVL/Trie); synced heap array; pruning Trie delete |
| **Hashing** | 2 | Separate Chaining, Linear Probing | Upsert matching JS `Map`; tombstones passed explicitly on search; bounded probe loop; configurable load-factor threshold; prime resizing capped at `97` |
| **Graphs** | 8 | BFS, DFS, Dijkstra, Bellman-Ford, Floyd-Warshall, Prim, Kruskal, Topological Sort | Interactive editor (`≤ 150` nodes; `≤ 25` Floyd-Warshall); mouse/touch/keyboard; self-loops & parallel edges; drag preserves trace; cycle, negative-cycle, forest, and Union-Find views |
| **Dynamic Programming** | 5 | 0/1 Knapsack, LCS, LIS (`O(n²)`), Coin Change (`min`/`ways`), Matrix Chain Multiplication | Hard cap `2,500` cells; real substituted recurrence; amber `DEP` / coral `SET` / mint `TB`/`ANS` / coral `IMP` inset rings; differential brute-force tests |

---

## 6. Notable Bugs Found & Fixed During Development

- **Phase 8A (`performRehash`):** Unlinking and relinking inside one event caused `InvariantError: Link mismatch` and dropped key `0` under `fast-check` because `scratch` had not applied the unlink yet. Fixed by splitting rehash into two discrete events (`unlink/destroy/create` then `relink/insert/patch`).
- **Phase 8B (`DPTableRenderer`):** Full-width table wrapper hid the oscilloscope grid behind an empty box and `border-collapse` swallowed colored `DEP`/`SET`/`TB`/`ANS`/`IMP` cell borders. Fixed with `w-fit max-w-full`, `border-separate border-spacing-0`, and inset colored rings.
- **Phase 9 (Graph algorithms):**
  - `bellman-ford/run.ts`: `while (r.frontierItems('relaxed').length > 0)` looped against pre-emit scratch state (4 GB OOM). Fixed with a bounded reverse `for` loop.
  - `prim/run.ts` & `topological-sort/run.ts`: Multi-insert events read pre-emit frontier state; switched to local working arrays/indices.
  - `bellman-ford/run.ts`, `topological-sort/run.ts`, `floyd-warshall/run.ts`, `kruskal/run.ts`: Deduplicated repeated cycle/compare marks and skipped redundant path-compression patches (`nxt !== root`) inside single events.
  - `floyd-warshall/run.ts`: Moved `dist[i][k]` read inside the `j` loop so `j === k` updates on negative-cycle graphs match the textbook reference identically.
- **Stabilization (`3452d00`):** Fixed React hydration mismatch `#418` in `SortingWorkspace` (via `useSyncExternalStore` on `hashchange`), residual highlight marks after compaction (`stripResidualMarksFromCompactedBase()`), and single-event/sparse tape tick rendering in `ExecutionTape.tsx`.
- **Phase 10 (Accessibility):** Darkened light-theme `--state-compare` from `#9a6500` (`4.44:1` — below WCAG AA) to **`#855500`** (`5.71:1` on `compare-bg`, `5.84:1` on `bg`).

---

## 7. Measured Performance, Bundle & Quality Audit

*All browser benchmarks measured on i5-11400H / 16 GB RAM / Windows 11 / Chromium `161.0.8219.4` / Node `v26.8.1`.*

### Runtime Benchmarks

| Scenario | Measured Result |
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
| DP `50 × 50` Knapsack (`2,500` cells, record + DOM render) | **`304 ms`** end-to-end |
| Shell DOM stability during 600 ms Bubble Sort playback | **`0`** `<header>` mutations · **`0`** sidebar `<aside>` mutations |

### Static Export Bundle Footprint (`out/_next/static`)

- **Total JS (all routes combined):** `1,768.0 KB` raw / **`498.8 KB` gzip** across `40` chunks (zero WASM).
- **Total CSS:** `42.1 KB` raw / **`8.6 KB` gzip**.
- **Largest JS chunks (gzip):** `70.6 KB`, `58.3 KB`, `48.5 KB`, `47.9 KB`, `38.9 KB`, `38.7 KB`, `23.3 KB`, `21.1 KB`.
- **Initial route JS payload (gzip):**

| Route | Chunks | Raw | Gzip |
|---|---|---|---|
| `/` | 9 | `822.3 KB` | `258.2 KB` |
| `/dp/knapsack-01` | 11 | `1,046.8 KB` | `314.5 KB` |
| `/hashing/linear-probing` | 12 | `1,053.1 KB` | `316.5 KB` |
| `/linear/circular-queue` | 12 | `1,069.8 KB` | `319.8 KB` |
| `/trees/avl` | 12 | `1,064.2 KB` | `320.9 KB` |
| `/compare` | 12 | `1,071.8 KB` | `321.6 KB` |
| `/sorting/bubble` | 12 | `1,073.1 KB` | `322.8 KB` |
| `/graphs/floyd-warshall` | 12 | `1,085.1 KB` | `325.0 KB` |

### Accessibility & Responsive Verification

- **Responsive & theme matrix:** `34` routes × `4` viewports (`360×740`, `768×1024`, `1024×768`, `1440×900`) × `2` themes (`dark`, `light`) = **`272 / 272` passed**, `0` horizontal overflows, `0` console/page errors.
- **WCAG AA contrast (≥ `4.5:1`):**
  - Dark theme: `12 / 12` pairs PASS (`5.09:1` to `15.38:1`).
  - Light theme: `12 / 12` pairs PASS (`4.97:1` to `16.43:1`; `--state-compare` `#855500` on `#fbf2da` = `5.71:1`, on `#f6f5f1` = `5.84:1`).
- **Landmarks & labels:** `<main>`, skip-to-content link, and **`0`** unlabeled visible controls across all `8` sampled workspace routes.
- **Reduced motion:** `prefers-reduced-motion: reduce` clamps transitions to `0.01ms` (`1e-05s` computed).

---

## 8. Final Verification Results (`6ee9f02`)

| Check | Result |
|---|---|
| `src/core/` diff (`3452d00..HEAD` & working tree) | Empty (untouched after `3452d00`; `3452d00` modified only `src/core/player.ts`, `+13 / -2` lines) |
| `pnpm install --frozen-lockfile` | Exit `0` (`1.1s`) |
| `pnpm typecheck` | Exit `0` |
| `pnpm lint` | Exit `0` (`0` errors, `0` warnings) |
| `pnpm test` | **`21 / 21` files, `83 / 83` tests passed** (`34.28s`) |
| `pnpm build` | **`37 / 37` static pages generated** |
| `pnpm test:e2e` | **`30 / 30` Playwright tests passed** across `12` spec files (`52.2s`) |
| GitHub Actions CI (`.github/workflows/ci.yml`) | **Passed** (`completed` / `success` on `6ee9f02`, `2026-12-22T16:09:01Z` → `16:11:16Z`, `2m 15s`, [run `51105273508`](https://github.com/pbsdinamma/AlgoStudio/actions/runs/51105273508)). Previous 4 pushes (`3452d00`, `2f98dc6`, `32e00a5`, `1b2f669`) also passed. |

---

## 9. Known Limitations & Deferred Work

- **High-density visual cutoffs:**
  - Dense graphs (`> 45` nodes) hide edge weight pills and node status sub-labels; inspector tables display the first `60` nodes.
  - DP tables (`> 140` cells) and Floyd-Warshall matrices (`> 10` nodes) switch to compact mode without per-cell text tags while retaining colored inset rings and state patterns.
  - Floyd-Warshall (`> 8` nodes) suppresses non-improving `(k, i, j)` steps so `25`-node traces remain fast and under the `200,000`-event cap.
  - Hashing capacity growth is capped at `97` slots for visualization readability.
- **0/1 Knapsack label convention:** Row labels use 0-based item indices (`i0`, `i1`, …) matching `selected items`, while recurrence narration references 1-based DP row index `dp[i]`.
- **Graph undo after topology edit:** Undoing a topology, weight, or direction edit restores the prior graph while keeping the trace invalidated until `Run` is clicked.
- **URL sharing scope:** Implemented for sorting workspaces only (up to `2 KB` hash payload).
- **Trace memory encoding:** Plain typed JS objects (~`286 B/event`, ~`55 MB` at `200,000` events). A compact columnar `ArrayBuffer` encoding (~`10–12 MB`) is deferred unless multi-panel mobile memory profiling requires it.
- **No DP virtualization:** Hard cap of `2,500` cells per approved decision.
- **Deferred v1 non-goals:** User-written code execution, accounts, cloud sync, video/GIF export, quiz mode, additional algorithms, and i18n.

---

## 10. Static Deployment (Prepared, Not Yet Published)

No site has been published. Host configurations are ready in the repository:

- **Vercel (`vercel.json`):** Import the GitHub repo; runs `pnpm install --frozen-lockfile` and `pnpm build`, serves `out/`, `trailingSlash: true`, `cleanUrls: true`. Select Node **`26.x`** (generally available and default for new projects on Vercel).
- **Netlify (`netlify.toml`):** Import the GitHub repo; `command = "pnpm build"`, `publish = "out"`, `NODE_VERSION = "26"`, `PNPM_VERSION = "10.33.4"`.
- **GitHub Pages (`.github/workflows/deploy-pages.yml`):** Manual `workflow_dispatch` only (never auto-deploys on push). Enable **Settings → Pages → Source: GitHub Actions**, then run the workflow from the **Actions** tab. *(For project subpaths like `/AlgoStudio/`, configure `basePath` in `next.config.ts`; root custom domains work as-is.)*
- **Cloudflare Pages / generic static host:** Build command `pnpm build`, output directory `out`, Node `26`, `pnpm install --frozen-lockfile`.
