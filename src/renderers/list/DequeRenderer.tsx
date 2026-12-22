'use client';

import { useSyncExternalStore } from 'react';
import { markTargetKey, type EngineController } from '@/core';
import { Badge } from '@/components/ui/Badge';
import { resolveMarkVisual } from './markStyle';

export interface DequeRendererProps {
  engine: EngineController;
}

export function DequeRenderer({ engine }: DequeRendererProps) {
  useSyncExternalStore(engine.subscribe, engine.getSnapshot, engine.getSnapshot);

  const arr = engine.world.arrays.get('main');
  const cap = Math.max(1, Number(engine.world.vars.get('cap') ?? arr?.items.length ?? 1));
  const size = Number(engine.world.vars.get('size') ?? 0);
  const head = Number(engine.world.vars.get('head') ?? 0);
  const tail = Number(engine.world.vars.get('tail') ?? 0);
  const backIdx = (tail - 1 + cap) % cap;
  const isEmpty = size === 0;
  const isFull = size >= cap;
  const items = arr?.items ?? [];

  return (
    <div
      data-testid="deque-renderer"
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
            <span>⇄ push/pop front (circular head)</span>
            <span>push/pop back (circular tail) ⇄</span>
          </div>

          <div
            className="flex flex-nowrap items-stretch gap-1.5 rounded-[6px] border border-border-strong bg-panel p-2.5"
            role="list"
            aria-label="Deque circular buffer slots"
          >
            {items.map((item, i) => {
              const occupied = item.value !== null;
              const flags = engine.world.marks.get(markTargetKey({ kind: 'slot', arr: 'main', i }));
              const vis = resolveMarkVisual(flags, occupied);
              const isFront = size > 0 && i === head;
              const isBack = size > 0 && i === backIdx;
              const isNextTail = i === tail;

              return (
                <div
                  key={item.id}
                  role="listitem"
                  data-slot={i}
                  data-occupied={occupied ? 'true' : 'false'}
                  className="flex w-[64px] shrink-0 flex-col items-center gap-1"
                >
                  <div className="flex min-h-[16px] items-center justify-center gap-0.5">
                    {isFront && (
                      <span className="rounded-[3px] bg-visited px-1 text-[9px] font-semibold uppercase text-visited-fg">
                        F
                      </span>
                    )}
                    {isBack && (
                      <span className="rounded-[3px] bg-done px-1 text-[9px] font-semibold uppercase text-done-fg">
                        B
                      </span>
                    )}
                    {!isFront && !isBack && isNextTail && (
                      <span className="rounded-[3px] border border-border-strong bg-bg px-1 text-[9px] font-semibold uppercase text-text-muted">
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

      <div className="flex flex-wrap items-center justify-center gap-3 font-mono text-[11px] text-text-muted">
        <span>F = front element (head)</span>
        <span>B = back element ((tail - 1 + cap) % cap)</span>
        <span>T = next pushBack write index (tail)</span>
      </div>
    </div>
  );
}
