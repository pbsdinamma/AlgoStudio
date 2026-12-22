'use client';

import { useSyncExternalStore } from 'react';
import type { AlgorithmMeta } from '@/algorithms/sorting/types';
import type { EngineController } from '@/core';
import { BarRenderer } from '@/renderers/bars/BarRenderer';
import { Badge } from '@/components/ui/Badge';

export interface ComparePanelProps {
  meta: AlgorithmMeta;
  engine: EngineController;
  sharedTick: number;
  swapInProgress: boolean;
  finished: boolean;
  rank: number | null;
  totalTicks: number;
}

export function ComparePanel({
  meta,
  engine,
  sharedTick,
  swapInProgress,
  finished,
  rank,
  totalTicks,
}: ComparePanelProps) {
  const engineSnap = useSyncExternalStore(
    engine.subscribe,
    engine.getSnapshot,
    engine.getSnapshot,
  );
  useSyncExternalStore(
    (onChange) => engine.subscribeEntity('counters', onChange),
    () => engine.getEntityVersion('counters'),
    () => 0,
  );

  const counters = engine.world.counters;
  const displayTicks = Math.min(sharedTick, totalTicks);
  const progressPct = totalTicks > 0 ? Math.min(100, (displayTicks / totalTicks) * 100) : 100;

  return (
    <article
      data-testid={`compare-panel-${meta.id}`}
      data-recording-status={engineSnap.recordingStatus}
      data-finished={finished ? 'true' : 'false'}
      className="flex min-w-0 flex-col overflow-hidden rounded-[6px] border border-border bg-panel"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-bg px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <h2 className="truncate text-[13px] font-semibold text-text">{meta.name}</h2>
          <Badge tone="neutral">Space {meta.complexity.space}</Badge>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {engineSnap.recordingStatus === 'generating' && (
            <Badge tone="visited">
              <span data-testid={`compare-status-${meta.id}`}>GENERATING</span>
            </Badge>
          )}
          {engineSnap.recordingStatus === 'truncated' && (
            <Badge tone="compare">
              <span data-testid={`compare-status-${meta.id}`}>TRUNCATED</span>
            </Badge>
          )}
          {engineSnap.recordingStatus === 'error' && (
            <Badge tone="swap">
              <span data-testid={`compare-status-${meta.id}`}>ERROR</span>
            </Badge>
          )}
          {engineSnap.recordingStatus === 'complete' && finished && (
            <Badge tone="done">
              <span data-testid={`compare-status-${meta.id}`}>
                {rank !== null ? `DONE #${rank}` : 'DONE'}
              </span>
            </Badge>
          )}
          {engineSnap.recordingStatus === 'complete' && !finished && swapInProgress && (
            <Badge tone="swap">
              <span data-testid={`compare-status-${meta.id}`}>SWAP 1/2</span>
            </Badge>
          )}
          {engineSnap.recordingStatus === 'complete' && !finished && !swapInProgress && (
            <Badge tone="neutral">
              <span data-testid={`compare-status-${meta.id}`}>READY</span>
            </Badge>
          )}
        </div>
      </div>

      {/* Visualization area */}
      <div className="flex min-h-[220px] flex-1 flex-col bg-bg">
        {engineSnap.recordingStatus === 'error' ? (
          <div className="flex flex-1 items-center justify-center p-4 text-center font-mono text-[12px] text-error">
            {engineSnap.errorMessage ?? 'Unable to record trace.'}
          </div>
        ) : (
          <BarRenderer engine={engine} pointerNames={[]} />
        )}
      </div>

      {/* Thin progress rail */}
      <div className="h-1 w-full bg-border" aria-hidden="true">
        <div
          className={`h-full transition-none ${
            engineSnap.recordingStatus === 'truncated'
              ? 'bg-compare'
              : finished
                ? 'bg-done'
                : 'bg-visited'
          }`}
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Metrics row */}
      <div className="grid grid-cols-4 divide-x divide-border border-t border-border bg-panel font-mono text-[11px] tabular-nums">
        <div className="px-2 py-1.5">
          <div className="text-[10px] uppercase text-text-muted">Cmp</div>
          <div className="text-compare" data-testid={`compare-cmp-${meta.id}`}>
            {counters.comparisons.toLocaleString()}
          </div>
        </div>
        <div className="px-2 py-1.5">
          <div className="text-[10px] uppercase text-text-muted">Swap</div>
          <div className="text-swap" data-testid={`compare-swap-${meta.id}`}>
            {counters.swaps.toLocaleString()}
          </div>
        </div>
        <div className="px-2 py-1.5">
          <div className="text-[10px] uppercase text-text-muted">Write</div>
          <div className="text-text" data-testid={`compare-write-${meta.id}`}>
            {counters.writes.toLocaleString()}
          </div>
        </div>
        <div className="px-2 py-1.5">
          <div className="text-[10px] uppercase text-text-muted">Ticks</div>
          <div className="truncate text-visited" data-testid={`compare-ticks-${meta.id}`}>
            {displayTicks.toLocaleString()}
            <span className="text-text-muted">/{totalTicks.toLocaleString()}</span>
          </div>
        </div>
      </div>

      {engineSnap.recordingStatus === 'truncated' && (
        <div className="border-t border-compare-border bg-compare-bg px-3 py-1 font-mono text-[10px] text-compare">
          Hit 200,000-event cap — excluded from finish ranking.
        </div>
      )}
    </article>
  );
}
