'use client';

import { useSyncExternalStore } from 'react';
import { markTargetKey, type EngineController } from '@/core';
import { Badge } from '@/components/ui/Badge';
import { resolveMarkVisual } from './markStyle';

export interface QueueRendererProps {
  engine: EngineController;
}

export function QueueRenderer({ engine }: QueueRendererProps) {
  useSyncExternalStore(engine.subscribe, engine.getSnapshot, engine.getSnapshot);

  const arr = engine.world.arrays.get('main');
  const cap = Number(engine.world.vars.get('cap') ?? arr?.items.length ?? 0);
  const size = Number(engine.world.vars.get('size') ?? 0);
  const head = Number(engine.world.vars.get('head') ?? 0);
  const tail = Number(engine.world.vars.get('tail') ?? -1);
  const isEmpty = size === 0;
  const isFull = cap > 0 && size >= cap;
  const items = arr?.items ?? [];

  return (
    <div
      data-testid="queue-renderer"
      className="canvas-grid flex flex-1 flex-col items-center justify-center gap-4 px-4 py-6"
    >
      <div className="flex flex-wrap items-center justify-center gap-2">
        <Badge tone={isFull ? 'swap' : isEmpty ? 'neutral' : 'visited'}>
          <span data-testid="linear-state-badge">
            {isFull ? 'FULL' : isEmpty ? 'EMPTY' : 'ACTIVE'}
          </span>
        </Badge>
        <span className="font-mono text-[12px] tabular-nums text-text-muted">
          size {size} / {cap} · head = {head} · tail = {tail}
        </span>
      </div>

      <div className="w-full max-w-[820px] overflow-x-auto pb-2">
        <div className="mx-auto flex w-max min-w-full flex-col gap-2 px-1">
          <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-text-muted">
            <span>← Dequeue front (head)</span>
            <span>Enqueue rear (tail) ←</span>
          </div>

          <div
            className="flex flex-nowrap items-stretch gap-1.5 rounded-[6px] border border-border-strong bg-panel p-2.5"
            role="list"
            aria-label="Queue slots"
          >
            {items.map((item, i) => {
              const occupied = item.value !== null;
              const flags = engine.world.marks.get(markTargetKey({ kind: 'slot', arr: 'main', i }));
              const vis = resolveMarkVisual(flags, occupied);
              const isHead = size > 0 && i === head;
              const isTail = size > 0 && i === tail;

              return (
                <div
                  key={item.id}
                  role="listitem"
                  data-slot={i}
                  data-occupied={occupied ? 'true' : 'false'}
                  className="flex w-[64px] shrink-0 flex-col items-center gap-1"
                >
                  <div className="flex min-h-[16px] items-center justify-center gap-0.5">
                    {isHead && (
                      <span className="rounded-[3px] bg-visited px-1 text-[9px] font-semibold uppercase text-visited-fg">
                        H
                      </span>
                    )}
                    {isTail && (
                      <span className="rounded-[3px] bg-primary px-1 text-[9px] font-semibold uppercase text-primary-fg">
                        T
                      </span>
                    )}
                  </div>

                  <div
                    className={`relative flex h-12 w-full flex-col items-center justify-center rounded-[4px] border font-mono tabular-nums transition-colors ${vis.boxClass} ${vis.patternClass}`}
                  >
                    <span className={`text-[14px] font-medium ${vis.textClass}`}>
                      {occupied ? String(item.value) : '—'}
                    </span>
                    {vis.tag && (
                      <span className={`text-[9px] font-semibold leading-none ${vis.textClass}`}>
                        {vis.tag}
                      </span>
                    )}
                  </div>

                  <span className="font-mono text-[10px] tabular-nums text-text-muted">
                    [{i}]
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
