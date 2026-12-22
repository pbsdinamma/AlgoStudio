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
