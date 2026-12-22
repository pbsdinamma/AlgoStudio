'use client';

import { useSyncExternalStore } from 'react';
import type { AlgorithmMeta } from '@/algorithms/sorting/types';
import type { EngineController } from '@/core';
import { Badge } from '@/components/ui/Badge';
import { CodePanel } from '@/features/code-panel/CodePanel';

export interface InspectorPanelProps {
  engine: EngineController;
  meta: AlgorithmMeta;
  source: string;
}

export function InspectorPanel({ engine, meta, source }: InspectorPanelProps) {
  const engineSnap = useSyncExternalStore(
    engine.subscribe,
    engine.getSnapshot,
    engine.getSnapshot,
  );
  useSyncExternalStore(
    (onChange) => engine.subscribeEntity('vars', onChange),
    () => engine.getEntityVersion('vars'),
    () => 0,
  );
  useSyncExternalStore(
    (onChange) => engine.subscribeEntity('counters', onChange),
    () => engine.getEntityVersion('counters'),
    () => 0,
  );

  const varEntries = Array.from(engine.world.vars.entries());
  const counters = engine.world.counters;

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto" data-testid="inspector-panel">
      <CodePanel
        source={source}
        fileName={meta.fileName}
        activeAnchor={engineSnap.overlay?.line ?? null}
      />

      {/* Variables */}
      <section className="border-b border-border p-3" aria-label="Variables">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-[12px] font-semibold text-text">Variables</h2>
          <span className="font-mono text-[11px] tabular-nums text-text-muted">
            {varEntries.length} active
          </span>
        </div>

        <div className="overflow-hidden rounded-[6px] border border-border bg-bg">
          {varEntries.length === 0 ? (
            <div className="px-3 py-2 font-mono text-[11px] text-text-muted">
              No active variables yet.
            </div>
          ) : (
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-border bg-panel">
                  <th
                    scope="col"
                    className="px-3 py-1 font-mono text-[10px] uppercase tracking-wider text-text-muted"
                  >
                    Name
                  </th>
                  <th
                    scope="col"
                    className="px-3 py-1 text-right font-mono text-[10px] uppercase tracking-wider text-text-muted"
                  >
                    Value
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border font-mono text-[12px] tabular-nums">
                {varEntries.map(([name, val]) => (
                  <tr key={name}>
                    <td className="px-3 py-1 text-text">{name}</td>
                    <td className="px-3 py-1 text-right text-text-muted">
                      {val === null ? 'null' : String(val)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {/* Counters */}
      <section className="border-b border-border p-3" aria-label="Counters">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-[12px] font-semibold text-text">Counters</h2>
          <span className="font-mono text-[10px] text-text-muted">
            tick = cmp + write + 2·swap
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="flex items-center justify-between rounded-[6px] border border-border bg-bg px-2.5 py-1.5">
            <span className="text-[11px] text-text-muted">Comparisons</span>
            <span
              data-testid="counter-comparisons"
              className="font-mono text-[13px] font-medium tabular-nums text-compare"
            >
              {counters.comparisons.toLocaleString()}
            </span>
          </div>
          <div className="flex items-center justify-between rounded-[6px] border border-border bg-bg px-2.5 py-1.5">
            <span className="text-[11px] text-text-muted">Swaps</span>
            <span
              data-testid="counter-swaps"
              className="font-mono text-[13px] font-medium tabular-nums text-swap"
            >
              {counters.swaps.toLocaleString()}
            </span>
          </div>
          <div className="flex items-center justify-between rounded-[6px] border border-border bg-bg px-2.5 py-1.5">
            <span className="text-[11px] text-text-muted">Writes</span>
            <span className="font-mono text-[13px] font-medium tabular-nums text-text">
              {counters.writes.toLocaleString()}
            </span>
          </div>
          <div className="flex items-center justify-between rounded-[6px] border border-border bg-bg px-2.5 py-1.5">
            <span className="text-[11px] text-text-muted">Ticks</span>
            <span
              data-testid="counter-ticks"
              className="font-mono text-[13px] font-medium tabular-nums text-visited"
            >
              {counters.ticks.toLocaleString()}
            </span>
          </div>
        </div>
      </section>

      {/* Complexity */}
      <section className="p-3" aria-label="Complexity">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-[12px] font-semibold text-text">Complexity</h2>
          <div className="flex items-center gap-1">
            {meta.stable && <Badge tone="done">Stable</Badge>}
            {meta.inPlace && <Badge tone="neutral">In-place</Badge>}
          </div>
        </div>

        <div className="overflow-hidden rounded-[6px] border border-border bg-bg">
          <table className="w-full border-collapse text-left">
            <tbody className="divide-y divide-border text-[12px]">
              <tr>
                <td className="px-3 py-1.5 text-text-muted">Best time</td>
                <td className="px-3 py-1.5 text-right font-mono tabular-nums text-done">
                  {meta.complexity.bestTime}
                </td>
              </tr>
              <tr>
                <td className="px-3 py-1.5 text-text-muted">Average time</td>
                <td className="px-3 py-1.5 text-right font-mono tabular-nums text-text">
                  {meta.complexity.averageTime}
                </td>
              </tr>
              <tr>
                <td className="px-3 py-1.5 text-text-muted">Worst time</td>
                <td className="px-3 py-1.5 text-right font-mono tabular-nums text-swap">
                  {meta.complexity.worstTime}
                </td>
              </tr>
              <tr>
                <td className="px-3 py-1.5 text-text-muted">Space</td>
                <td className="px-3 py-1.5 text-right font-mono tabular-nums text-text">
                  {meta.complexity.space}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
