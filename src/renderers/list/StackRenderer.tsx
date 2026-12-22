'use client';

import { useSyncExternalStore } from 'react';
import { markTargetKey, type EngineController } from '@/core';
import { Badge } from '@/components/ui/Badge';
import { resolveMarkVisual } from './markStyle';

export interface StackRendererProps {
  engine: EngineController;
}

export function StackRenderer({ engine }: StackRendererProps) {
  useSyncExternalStore(engine.subscribe, engine.getSnapshot, engine.getSnapshot);

  const arr = engine.world.arrays.get('main');
  const cap = Number(engine.world.vars.get('cap') ?? arr?.items.length ?? 0);
  const size = Number(engine.world.vars.get('size') ?? 0);
  const top = Number(engine.world.vars.get('top') ?? -1);
  const isEmpty = size === 0;
  const isFull = cap > 0 && size >= cap;

  const items = arr?.items ?? [];
  // Render top-of-stack at the top visually (highest index first).
  const indices = Array.from({ length: items.length }, (_, k) => items.length - 1 - k);

  return (
    <div
      data-testid="stack-renderer"
      className="canvas-grid flex flex-1 flex-col items-center justify-center gap-4 overflow-y-auto px-4 py-6"
    >
      <div className="flex flex-wrap items-center justify-center gap-2">
        <Badge tone={isFull ? 'swap' : isEmpty ? 'neutral' : 'visited'}>
          <span data-testid="linear-state-badge">
            {isFull ? 'FULL' : isEmpty ? 'EMPTY' : 'ACTIVE'}
          </span>
        </Badge>
        <span className="font-mono text-[12px] tabular-nums text-text-muted">
          size {size} / {cap} · top = {top}
        </span>
      </div>

      <div className="flex w-full max-w-[300px] flex-col gap-1.5 rounded-[6px] border border-border-strong bg-panel p-3">
        <div className="flex items-center justify-between border-b border-border pb-1.5 font-mono text-[10px] uppercase tracking-wider text-text-muted">
          <span>Top end (LIFO)</span>
          <span>push / pop</span>
        </div>

        <div className="flex flex-col gap-1.5" role="list" aria-label="Stack slots">
          {indices.map((i) => {
            const item = items[i];
            const occupied = item !== undefined && item.value !== null;
            const flags = engine.world.marks.get(markTargetKey({ kind: 'slot', arr: 'main', i }));
            const vis = resolveMarkVisual(flags, occupied);
            const isTop = i === top;

            return (
              <div
                key={item?.id ?? i}
                role="listitem"
                data-slot={i}
                data-occupied={occupied ? 'true' : 'false'}
                className="flex items-center gap-2"
              >
                <span className="w-7 text-right font-mono text-[11px] tabular-nums text-text-muted">
                  [{i}]
                </span>
                <div
                  className={`relative flex h-9 flex-1 items-center justify-between rounded-[4px] border px-3 font-mono text-[13px] tabular-nums transition-colors ${vis.boxClass} ${vis.patternClass}`}
                >
                  <span className={`font-medium ${vis.textClass}`}>
                    {occupied ? String(item.value) : '—'}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {vis.tag && (
                      <span className={`rounded-[3px] border border-current px-1 text-[9px] font-semibold ${vis.textClass}`}>
                        {vis.tag}
                      </span>
                    )}
                    {isTop && (
                      <span className="rounded-[3px] bg-primary px-1.5 py-0.5 text-[9px] font-semibold uppercase text-primary-fg">
                        TOP
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="border-t border-border-strong pt-1 text-center font-mono text-[10px] uppercase tracking-wider text-text-muted">
          Stack base (index 0)
        </div>
      </div>
    </div>
  );
}
