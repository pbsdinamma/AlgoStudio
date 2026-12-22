'use client';

import { useSyncExternalStore } from 'react';
import { markTargetKey, type EngineController, type MarkFlag } from '@/core';

export interface DPTableRendererProps {
  readonly engine: EngineController;
  readonly tableId?: string;
}

function cellVisual(
  flags: ReadonlySet<MarkFlag> | undefined,
  isDep: boolean,
): { cls: string; tag: string } {
  if (flags?.has('error')) {
    return {
      cls: 'border-error-border bg-error-bg text-error font-semibold shadow-[inset_0_0_0_1.5px_var(--state-error)]',
      tag: 'IMP',
    };
  }
  if (flags?.has('done')) {
    return {
      cls: 'border-done-border bg-done-bg text-done state-pattern-done font-semibold shadow-[inset_0_0_0_1.5px_var(--state-done)]',
      tag: 'ANS',
    };
  }
  if (flags?.has('path')) {
    return {
      cls: 'border-done-border bg-done-bg text-done state-pattern-done font-semibold shadow-[inset_0_0_0_1px_var(--state-done)]',
      tag: 'TB',
    };
  }
  if (flags?.has('write')) {
    return {
      cls: 'border-swap-border bg-swap-bg text-swap state-pattern-swap font-semibold shadow-[inset_0_0_0_1.5px_var(--state-swap)]',
      tag: 'SET',
    };
  }
  if (isDep || flags?.has('compare')) {
    return {
      cls: 'border-compare-border bg-compare-bg text-compare state-pattern-compare font-semibold shadow-[inset_0_0_0_1.5px_var(--state-compare)]',
      tag: 'DEP',
    };
  }
  if (flags?.has('warning')) {
    return {
      cls: 'border-compare-border bg-compare-bg text-compare font-semibold shadow-[inset_0_0_0_1px_var(--state-compare)]',
      tag: '0',
    };
  }
  return { cls: 'border-border bg-panel text-text', tag: '' };
}

export function DPTableRenderer({ engine, tableId = 'dp' }: DPTableRendererProps) {
  const snap = useSyncExternalStore(
    engine.subscribe,
    engine.getSnapshot,
    engine.getSnapshot,
  );

  const table = engine.world.tables.get(tableId);
  if (!table) {
    return (
      <div className="canvas-grid flex flex-1 items-center justify-center p-6 font-mono text-[12px] text-text-muted">
        No DP table initialized.
      </div>
    );
  }

  const depSet = new Set<string>();
  for (const d of snap.overlay?.cellDeps ?? []) {
    if (d.table === tableId) {
      for (const [r, c] of d.deps) {
        depSet.add(`${r}:${c}`);
      }
    }
  }

  const compact = table.rows * table.cols > 140;
  const fillStep = Number(engine.world.vars.get('fillStep') ?? 0);

  return (
    <div
      data-testid="dp-table-renderer"
      className="canvas-grid flex flex-1 flex-col gap-3 overflow-auto p-3 sm:p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] tabular-nums text-text-muted">
        <span>
          {table.label} · {table.rows}×{table.cols} = {(table.rows * table.cols).toLocaleString()} cells (max 2,500)
        </span>
        <span>fill step {fillStep.toLocaleString()}</span>
      </div>

      <div className="w-fit max-w-full overflow-auto rounded-[6px] border border-border-strong bg-bg">
        <table className="border-separate border-spacing-0 font-mono tabular-nums">
          <thead>
            <tr>
              <th className="sticky top-0 left-0 z-20 border-b border-r border-border bg-panel px-2 py-1 text-[10px] text-text-muted">
                i \ j
              </th>
              {table.colLabels.map((lbl, c) => (
                <th
                  key={c}
                  className={`sticky top-0 z-10 border-b border-r border-border bg-panel font-medium text-text-muted ${
                    compact ? 'px-1 py-0.5 text-[9px]' : 'min-w-[44px] px-2 py-1 text-[10.5px]'
                  }`}
                >
                  {lbl}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.cells.map((row, r) => (
              <tr key={r}>
                <th
                  scope="row"
                  className={`sticky left-0 z-10 border-b border-r border-border bg-panel text-left font-medium text-text-muted whitespace-nowrap ${
                    compact ? 'px-1.5 py-0.5 text-[9px]' : 'px-2 py-1 text-[10.5px]'
                  }`}
                >
                  {table.rowLabels[r] ?? r}
                </th>
                {row.map((val, c) => {
                  const flags = engine.world.marks.get(
                    markTargetKey({ kind: 'cell', table: tableId, r, c }),
                  );
                  const isDep = depSet.has(`${r}:${c}`);
                  const vis = cellVisual(flags, isDep);

                  return (
                    <td
                      key={c}
                      data-cell={`${r}:${c}`}
                      className={`border-b border-r text-center transition-colors ${vis.cls} ${
                        compact ? 'px-1 py-0.5 text-[9px]' : 'min-w-[44px] px-2 py-1.5 text-[12px]'
                      }`}
                    >
                      <div className="flex flex-col items-center leading-tight">
                        <span>{val === null ? '·' : String(val)}</span>
                        {!compact && vis.tag && (
                          <span className="text-[7.5px] font-bold tracking-wider opacity-85">
                            {vis.tag}
                          </span>
                        )}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
