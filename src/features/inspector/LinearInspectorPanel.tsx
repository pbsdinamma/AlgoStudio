'use client';

import { useSyncExternalStore } from 'react';
import { Layers } from 'lucide-react';
import type { LinearMeta } from '@/algorithms/linear/types';
import type { EngineController, PlayerController } from '@/core';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { CodePanel } from '@/features/code-panel/CodePanel';

export interface LinearInspectorPanelProps {
  engine: EngineController;
  player: PlayerController;
  meta: LinearMeta;
  source: string;
  onCompactOldest: () => void;
}

export function LinearInspectorPanel({
  engine,
  player,
  meta,
  source,
  onCompactOldest,
}: LinearInspectorPanelProps) {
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

  const varEntries = Array.from(engine.world.vars.entries());
  const segments = engine.trace.segments;
  const compacted = engine.trace.compactedEventCount;
  const cursor = engineSnap.cursor;

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto" data-testid="inspector-panel">
      <CodePanel
        source={source}
        fileName={meta.fileName}
        activeAnchor={engineSnap.overlay?.line ?? null}
      />

      {/* Operation segments & compaction controls */}
      <section className="border-b border-border p-3" aria-label="Session history">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <h2 className="text-[12px] font-semibold text-text">Operations</h2>
            <span className="font-mono text-[11px] tabular-nums text-text-muted">
              ({segments.length})
            </span>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={onCompactOldest}
            disabled={segments.length <= 1}
            title="Fold oldest operation into retained baseWorld"
            data-testid="btn-compact-oldest"
            className="h-6 px-2 text-[11px]"
          >
            <Layers className="h-3 w-3 stroke-[1.5]" aria-hidden="true" />
            <span>Compact</span>
          </Button>
        </div>

        {compacted > 0 && (
          <div
            data-testid="inspector-compacted-indicator"
            className="mb-2 rounded-[4px] border border-compare-border bg-compare-bg px-2.5 py-1.5 font-mono text-[11px] text-compare"
          >
            Compacted: {compacted.toLocaleString()} older step{compacted === 1 ? '' : 's'} folded into base state. Reset returns to step 0 of retained history.
          </div>
        )}

        <div className="max-h-[180px] overflow-y-auto rounded-[6px] border border-border bg-bg">
          {segments.length === 0 ? (
            <div className="px-3 py-2 font-mono text-[11px] text-text-muted">
              No operations recorded yet.
            </div>
          ) : (
            <ul className="divide-y divide-border" data-testid="segment-list">
              {segments.map((seg, idx) => {
                const isActive = cursor > seg.start && cursor <= seg.end;
                const isFuture = cursor <= seg.start;
                return (
                  <li key={seg.id}>
                    <button
                      type="button"
                      onClick={() => player.seek(seg.end)}
                      className={`flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left font-mono text-[11px] tabular-nums transition-colors cursor-pointer hover:bg-surface-elevated ${
                        isActive
                          ? 'bg-visited-bg text-visited'
                          : isFuture
                            ? 'text-text-muted opacity-65'
                            : 'text-text'
                      }`}
                    >
                      <span className="truncate">
                        {idx + 1}. {seg.label}
                      </span>
                      <span className="shrink-0 text-[10px] text-text-muted">
                        {seg.start}→{seg.end}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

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
              No variables initialized.
            </div>
          ) : (
            <table className="w-full border-collapse text-left">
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

      {/* Complexity */}
      <section className="p-3" aria-label="Complexity">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-[12px] font-semibold text-text">Complexity</h2>
          <Badge tone="neutral">{meta.hasCapacity ? 'Bounded' : 'Dynamic'}</Badge>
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
