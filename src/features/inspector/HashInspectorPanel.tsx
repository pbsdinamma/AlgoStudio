'use client';

import { useSyncExternalStore } from 'react';
import { Layers } from 'lucide-react';
import type { HashMeta } from '@/algorithms/hashing/types';
import type { EngineController, PlayerController } from '@/core';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { CodePanel } from '@/features/code-panel/CodePanel';

export interface HashInspectorPanelProps {
  readonly engine: EngineController;
  readonly player: PlayerController;
  readonly meta: HashMeta;
  readonly source: string;
  readonly onCompactOldest: () => void;
}

export function HashInspectorPanel({
  engine,
  player,
  meta,
  source,
  onCompactOldest,
}: HashInspectorPanelProps) {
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
            data-testid="btn-compact-oldest"
            className="h-6 px-2 text-[11px]"
          >
            <Layers className="h-3 w-3 stroke-[1.5]" aria-hidden="true" />
            <span>Compact</span>
          </Button>
        </div>

        <div className="max-h-[160px] overflow-y-auto rounded-[6px] border border-border bg-bg">
          {segments.length === 0 ? (
            <div className="px-3 py-2 font-mono text-[11px] text-text-muted">
              No operations yet.
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {segments.map((seg, idx) => (
                <li key={seg.id}>
                  <button
                    type="button"
                    onClick={() => player.seek(seg.end)}
                    className={`flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left font-mono text-[11px] tabular-nums cursor-pointer hover:bg-surface-elevated ${
                      cursor > seg.start && cursor <= seg.end
                        ? 'bg-visited-bg text-visited'
                        : cursor <= seg.start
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
              ))}
            </ul>
          )}
        </div>
        {compacted > 0 && (
          <p className="mt-1.5 font-mono text-[10px] text-compare">
            Compacted: {compacted} older step(s) folded into base state.
          </p>
        )}
      </section>

      <section className="border-b border-border p-3" aria-label="Hash metrics">
        <h2 className="mb-2 text-[12px] font-semibold text-text">Table Metrics</h2>
        <div className="overflow-hidden rounded-[6px] border border-border bg-bg">
          <table className="w-full border-collapse font-mono text-[11.5px] tabular-nums">
            <tbody className="divide-y divide-border">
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
        </div>
      </section>

      <section className="p-3" aria-label="Complexity">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-[12px] font-semibold text-text">Complexity</h2>
          <Badge tone="neutral">Upsert policy</Badge>
        </div>
        <div className="overflow-hidden rounded-[6px] border border-border bg-bg">
          <table className="w-full border-collapse text-[12px]">
            <tbody className="divide-y divide-border">
              <tr>
                <td className="px-3 py-1.5 text-text-muted">Average</td>
                <td className="px-3 py-1.5 text-right font-mono text-done">
                  {meta.complexity.averageTime}
                </td>
              </tr>
              <tr>
                <td className="px-3 py-1.5 text-text-muted">Worst</td>
                <td className="px-3 py-1.5 text-right font-mono text-swap">
                  {meta.complexity.worstTime}
                </td>
              </tr>
              <tr>
                <td className="px-3 py-1.5 text-text-muted">Space</td>
                <td className="px-3 py-1.5 text-right font-mono text-text">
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
