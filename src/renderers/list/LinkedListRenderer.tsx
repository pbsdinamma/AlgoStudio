'use client';

import { useSyncExternalStore } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { markTargetKey, type EngineController, type Id } from '@/core';
import { Badge } from '@/components/ui/Badge';
import { resolveMarkVisual } from './markStyle';

export interface LinkedListRendererProps {
  engine: EngineController;
  doubly?: boolean;
}

const ANCHOR_ID = 'anchor:list';

export function LinkedListRenderer({ engine, doubly = false }: LinkedListRendererProps) {
  useSyncExternalStore(engine.subscribe, engine.getSnapshot, engine.getSnapshot);

  const world = engine.world;
  const size = Number(world.vars.get('size') ?? 0);
  const headId = world.links.get(ANCHOR_ID)?.get('head') ?? null;
  const tailId = world.links.get(ANCHOR_ID)?.get('tail') ?? null;

  const chain: Id[] = [];
  const seen = new Set<Id>();
  let cur: Id | null = headId;
  while (cur && !seen.has(cur) && chain.length < 256) {
    seen.add(cur);
    chain.push(cur);
    cur = world.links.get(cur)?.get('next') ?? null;
  }

  return (
    <div
      data-testid={doubly ? 'dll-renderer' : 'sll-renderer'}
      className="canvas-grid flex flex-1 flex-col items-center justify-center gap-4 px-4 py-6"
    >
      <div className="flex flex-wrap items-center justify-center gap-2">
        <Badge tone={chain.length === 0 ? 'neutral' : 'visited'}>
          <span data-testid="linear-state-badge">
            {chain.length === 0 ? 'EMPTY' : `${chain.length} NODE${chain.length === 1 ? '' : 'S'}`}
          </span>
        </Badge>
        <span className="font-mono text-[12px] tabular-nums text-text-muted">
          size = {size} · head = {headId ?? 'null'} · tail = {tailId ?? 'null'}
        </span>
      </div>

      {chain.length === 0 ? (
        <div
          className="flex flex-col items-center gap-2 rounded-[6px] border border-dashed border-border-strong bg-panel px-8 py-6 font-mono text-[12px] text-text-muted"
          data-testid="list-empty-state"
        >
          <span>head → null</span>
          {doubly && <span>tail → null</span>}
          <span className="text-[11px]">Use Insert Head or Insert Tail to add nodes.</span>
        </div>
      ) : (
        <div className="w-full overflow-x-auto pb-2">
          <div
            className="mx-auto flex w-max min-w-full flex-nowrap items-center justify-center gap-1 px-2"
            role="list"
            aria-label={doubly ? 'Doubly linked list nodes' : 'Singly linked list nodes'}
          >
            {doubly && (
              <span className="mr-1 rounded-[4px] border border-border bg-bg px-1.5 py-0.5 font-mono text-[10px] text-text-muted">
                null ←
              </span>
            )}

            {chain.map((id, idx) => {
              const node = world.nodes.get(id);
              const val = node?.structure === 'list' ? node.fields.value : null;
              const flags = world.marks.get(markTargetKey({ kind: 'node', id }));
              const vis = resolveMarkVisual(flags, true);
              const isHead = id === headId;
              const isTail = id === tailId;
              const prevLink = world.links.get(id)?.get('prev') ?? null;
              const nextLink = world.links.get(id)?.get('next') ?? null;

              return (
                <div key={id} role="listitem" className="flex shrink-0 items-center gap-1">
                  <div className="flex flex-col items-center gap-1">
                    <div className="flex min-h-[16px] items-center justify-center gap-1">
                      {isHead && (
                        <span className="rounded-[3px] bg-visited px-1 text-[9px] font-semibold uppercase text-visited-fg">
                          HEAD
                        </span>
                      )}
                      {isTail && (
                        <span className="rounded-[3px] bg-primary px-1 text-[9px] font-semibold uppercase text-primary-fg">
                          TAIL
                        </span>
                      )}
                    </div>

                    <div
                      data-node-id={id}
                      data-index={idx}
                      className={`flex overflow-hidden rounded-[6px] border font-mono tabular-nums transition-colors ${vis.boxClass} ${vis.patternClass}`}
                    >
                      {doubly && (
                        <div
                          title={`prev: ${prevLink ?? 'null'}`}
                          className="flex items-center border-r border-border px-1.5 py-2 text-[9px] text-text-muted"
                        >
                          {prevLink ? '◀' : '∅'}
                        </div>
                      )}
                      <div className="flex min-w-[44px] flex-col items-center justify-center px-2.5 py-1.5">
                        <span className={`text-[14px] font-semibold leading-tight ${vis.textClass}`}>
                          {val === null ? '—' : String(val)}
                        </span>
                        {vis.tag && (
                          <span className={`text-[8px] font-bold leading-none ${vis.textClass}`}>
                            {vis.tag}
                          </span>
                        )}
                      </div>
                      <div
                        title={`next: ${nextLink ?? 'null'}`}
                        className="flex items-center border-l border-border px-1.5 py-2 text-[9px] text-text-muted"
                      >
                        {nextLink ? '▶' : '∅'}
                      </div>
                    </div>

                    <span className="font-mono text-[10px] tabular-nums text-text-muted">
                      [{idx}]
                    </span>
                  </div>

                  {idx < chain.length - 1 && (
                    <div
                      aria-hidden="true"
                      className="flex flex-col items-center justify-center gap-0.5 px-0.5 text-text-muted"
                    >
                      <ArrowRight className="h-3.5 w-3.5 stroke-[1.75]" />
                      {doubly && <ArrowLeft className="h-3.5 w-3.5 stroke-[1.5] opacity-75" />}
                    </div>
                  )}
                </div>
              );
            })}

            <span className="ml-1 rounded-[4px] border border-border bg-bg px-1.5 py-0.5 font-mono text-[10px] text-text-muted">
              → null
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
