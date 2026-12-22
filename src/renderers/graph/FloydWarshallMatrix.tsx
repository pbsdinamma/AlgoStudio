'use client';

import { useState, useSyncExternalStore } from 'react';
import { markTargetKey, type EngineController, type MarkFlag, type TableData } from '@/core';

export interface FloydWarshallMatrixProps {
  readonly engine: EngineController;
}

function cellVisual(
  flags: ReadonlySet<MarkFlag> | undefined,
  isDep: boolean,
): { cls: string; tag: string } {
  if (flags?.has('error') || flags?.has('cycle')) {
    return {
      cls: 'border-error-border bg-error-bg text-error state-pattern-swap font-semibold shadow-[inset_0_0_0_1.5px_var(--state-error)]',
      tag: 'CYC',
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
  return { cls: 'border-border bg-panel text-text', tag: '' };
}

function MatrixTable({
  table,
  engine,
  depSet,
  emptySymbol,
}: {
  table: TableData;
  engine: EngineController;
  depSet: ReadonlySet<string>;
  emptySymbol: string;
}) {
  const compact = table.rows > 10;
  const kIdx = Number(engine.world.vars.get('k') ?? -1);

  return (
    <div className="w-fit max-w-full overflow-auto rounded-[6px] border border-border-strong bg-bg">
      <table
        data-testid={`fw-matrix-${table.id}`}
        className="border-separate border-spacing-0 font-mono tabular-nums"
      >
        <thead>
          <tr>
            <th className="sticky top-0 left-0 z-20 border-b border-r border-border bg-panel px-1.5 py-1 text-[9.5px] text-text-muted">
              i \ j
            </th>
            {table.colLabels.map((lbl, c) => (
              <th
                key={c}
                className={`sticky top-0 z-10 border-b border-r border-border font-medium ${
                  c === kIdx ? 'bg-compare-bg text-compare' : 'bg-panel text-text-muted'
                } ${compact ? 'min-w-[26px] px-1 py-0.5 text-[9px]' : 'min-w-[38px] px-1.5 py-1 text-[10px]'}`}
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
                className={`sticky left-0 z-10 border-b border-r border-border text-left font-medium whitespace-nowrap ${
                  r === kIdx ? 'bg-compare-bg text-compare' : 'bg-panel text-text-muted'
                } ${compact ? 'px-1 py-0.5 text-[9px]' : 'px-1.5 py-1 text-[10px]'}`}
              >
                {table.rowLabels[r] ?? r}
              </th>
              {row.map((val, c) => {
                const flags = engine.world.marks.get(
                  markTargetKey({ kind: 'cell', table: table.id, r, c }),
                );
                const isDep = depSet.has(`${table.id}:${r}:${c}`);
                const vis = cellVisual(flags, isDep);
                return (
                  <td
                    key={c}
                    data-fw-cell={`${table.id}:${r}:${c}`}
                    className={`border-b border-r text-center transition-colors ${vis.cls} ${
                      compact ? 'px-1 py-0.5 text-[9px]' : 'min-w-[38px] px-1.5 py-1 text-[11px]'
                    }`}
                  >
                    <div className="flex flex-col items-center leading-tight">
                      <span>{val === null ? emptySymbol : String(val)}</span>
                      {!compact && vis.tag && (
                        <span className="text-[7px] font-bold tracking-wider opacity-85">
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
  );
}

export function FloydWarshallMatrix({ engine }: FloydWarshallMatrixProps) {
  const snap = useSyncExternalStore(
    engine.subscribe,
    engine.getSnapshot,
    engine.getSnapshot,
  );
  const [tab, setTab] = useState<'dist' | 'next'>('dist');

  const distTable = engine.world.tables.get('dist');
  const nextTable = engine.world.tables.get('next');
  if (!distTable && !nextTable) {
    return null;
  }

  const depSet = new Set<string>();
  for (const d of snap.overlay?.cellDeps ?? []) {
    for (const [r, c] of d.deps) {
      depSet.add(`${d.table}:${r}:${c}`);
    }
  }

  const activeTable = tab === 'dist' ? distTable : nextTable;
  const kIdx = Number(engine.world.vars.get('k') ?? -1);
  const kLabel = kIdx >= 0 ? (distTable?.rowLabels[kIdx] ?? String(kIdx)) : '—';

  return (
    <div
      data-testid="fw-matrix-panel"
      className="flex shrink-0 flex-col gap-2 border-t border-border bg-bg/95 p-2.5 sm:p-3 lg:min-w-[250px] lg:max-w-[50%] lg:border-t-0 lg:border-l"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1" role="tablist" aria-label="Floyd-Warshall matrix view">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'dist'}
            onClick={() => setTab('dist')}
            data-testid="fw-tab-dist"
            className={`rounded-[4px] border px-2 py-0.5 font-mono text-[10.5px] font-medium transition-colors ${
              tab === 'dist'
                ? 'border-primary bg-primary text-primary-fg'
                : 'border-border bg-panel text-text-muted hover:text-text'
            }`}
          >
            dist[i][j]
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'next'}
            onClick={() => setTab('next')}
            data-testid="fw-tab-next"
            className={`rounded-[4px] border px-2 py-0.5 font-mono text-[10.5px] font-medium transition-colors ${
              tab === 'next'
                ? 'border-primary bg-primary text-primary-fg'
                : 'border-border bg-panel text-text-muted hover:text-text'
            }`}
          >
            next[i][j]
          </button>
        </div>
        <span className="font-mono text-[10px] tabular-nums text-text-muted">
          k={kLabel} · {distTable?.rows ?? 0}×{distTable?.cols ?? 0}
        </span>
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        {activeTable && (
          <MatrixTable
            table={activeTable}
            engine={engine}
            depSet={depSet}
            emptySymbol={tab === 'dist' ? '∞' : '—'}
          />
        )}
      </div>

      <p className="font-mono text-[9.5px] text-text-muted">
        DEP amber · SET coral · TB/ANS mint · CYC negative diagonal
      </p>
    </div>
  );
}
