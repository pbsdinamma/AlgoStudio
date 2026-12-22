'use client';

import { useSyncExternalStore } from 'react';
import { ArrowRight } from 'lucide-react';
import { markTargetKey, type EngineController, type Id, type MarkFlag } from '@/core';
import { Badge } from '@/components/ui/Badge';

export interface HashTableRendererProps {
  readonly engine: EngineController;
  readonly mode: 'separate-chaining' | 'linear-probing';
}

const ANCHOR_ID = 'anchor:hash';

function nodeClasses(flags: ReadonlySet<MarkFlag> | undefined, status?: string): {
  box: string;
  text: string;
  tag: string;
  pattern: string;
} {
  if (flags?.has('compare')) {
    return {
      box: 'border-compare bg-compare-bg',
      text: 'text-compare',
      tag: 'PROBE',
      pattern: 'state-pattern-compare',
    };
  }
  if (flags?.has('write') || flags?.has('swap')) {
    return {
      box: 'border-swap bg-swap-bg',
      text: 'text-swap',
      tag: 'WRT',
      pattern: 'state-pattern-swap',
    };
  }
  if (flags?.has('done')) {
    return {
      box: 'border-done bg-done-bg',
      text: 'text-done',
      tag: 'HIT',
      pattern: 'state-pattern-done',
    };
  }
  if (flags?.has('warning')) {
    return {
      box: 'border-compare bg-compare-bg border-dashed',
      text: 'text-compare',
      tag: 'PASS',
      pattern: 'state-pattern-compare',
    };
  }
  if (status === 'tombstone' || flags?.has('tombstone')) {
    return {
      box: 'border-error border-dashed bg-error-bg',
      text: 'text-error',
      tag: 'TOMB',
      pattern: '',
    };
  }
  if (flags?.has('visited')) {
    return {
      box: 'border-visited bg-visited-bg',
      text: 'text-visited',
      tag: 'HOME',
      pattern: 'state-pattern-visited',
    };
  }
  if (status === 'empty') {
    return {
      box: 'border-border border-dashed bg-bg',
      text: 'text-text-muted',
      tag: '',
      pattern: '',
    };
  }
  return {
    box: 'border-border-strong bg-panel',
    text: 'text-text',
    tag: '',
    pattern: '',
  };
}

export function HashTableRenderer({ engine, mode }: HashTableRendererProps) {
  useSyncExternalStore(engine.subscribe, engine.getSnapshot, engine.getSnapshot);

  const world = engine.world;
  const capacity = Number(world.vars.get('capacity') ?? 7);
  const size = Number(world.vars.get('size') ?? 0);
  const tombstones = Number(world.vars.get('tombstones') ?? 0);
  const collisions = Number(world.vars.get('collisions') ?? 0);
  const rehashes = Number(world.vars.get('rehashes') ?? 0);
  const threshold = Number(world.vars.get('threshold') ?? 0.75);
  const loadFactor = size / Math.max(1, capacity);

  return (
    <div
      data-testid="hash-renderer"
      className="canvas-grid flex flex-1 flex-col gap-3 overflow-y-auto px-3 py-4 sm:px-5"
    >
      {/* Metrics strip */}
      <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums">
        <Badge tone={loadFactor > threshold ? 'swap' : 'visited'}>
          α = {loadFactor.toFixed(2)} / {threshold.toFixed(2)}
        </Badge>
        <Badge tone="neutral">cap {capacity}</Badge>
        <Badge tone="neutral">items {size}</Badge>
        {mode === 'linear-probing' && (
          <Badge tone={tombstones > 0 ? 'compare' : 'neutral'}>
            tombstones {tombstones}
          </Badge>
        )}
        <Badge tone={collisions > 0 ? 'compare' : 'neutral'}>
          collisions {collisions}
        </Badge>
        <Badge tone={rehashes > 0 ? 'done' : 'neutral'}>rehashes {rehashes}</Badge>
      </div>

      {mode === 'separate-chaining' ? (
        <div className="flex flex-col gap-1.5" role="list" aria-label="Hash buckets">
          {Array.from({ length: capacity }, (_, b) => {
            const slotFlags = world.marks.get(
              markTargetKey({ kind: 'slot', arr: 'buckets', i: b }),
            );
            const bucketVis = nodeClasses(slotFlags);
            const chain: Id[] = [];
            let cur = world.links.get(ANCHOR_ID)?.get(`b${b}`) ?? null;
            let guard = 0;
            while (cur && guard < 100) {
              chain.push(cur);
              cur = world.links.get(cur)?.get('next') ?? null;
              guard += 1;
            }

            return (
              <div key={b} role="listitem" data-bucket={b} className="flex items-center gap-2">
                <div
                  className={`flex h-9 w-12 shrink-0 items-center justify-center rounded-[4px] border font-mono text-[12px] font-semibold tabular-nums ${bucketVis.box} ${bucketVis.text} ${bucketVis.pattern}`}
                >
                  [{b}]
                </div>

                <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto pb-0.5">
                  {chain.length === 0 ? (
                    <span className="font-mono text-[11px] text-text-muted">→ null</span>
                  ) : (
                    chain.map((id) => {
                      const node = world.nodes.get(id);
                      const f = node?.structure === 'hash' ? node.fields : null;
                      const flags = world.marks.get(markTargetKey({ kind: 'node', id }));
                      const vis = nodeClasses(flags, f?.status);
                      return (
                        <div key={id} className="flex shrink-0 items-center gap-1">
                          <ArrowRight className="h-3 w-3 text-text-muted" aria-hidden="true" />
                          <div
                            data-hash-node={f?.key ?? ''}
                            className={`flex items-center gap-1.5 rounded-[4px] border px-2 py-1 font-mono text-[11px] tabular-nums ${vis.box} ${vis.pattern}`}
                          >
                            <span className={`font-semibold ${vis.text}`}>{f?.key ?? '—'}</span>
                            <span className="text-text-muted">→</span>
                            <span className={vis.text}>{String(f?.value ?? '')}</span>
                            {vis.tag && (
                              <span className={`rounded-[2px] border border-current px-1 text-[8px] font-bold ${vis.text}`}>
                                {vis.tag}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div
          className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-7"
          role="list"
          aria-label="Hash table slots"
        >
          {Array.from({ length: capacity }, (_, i) => {
            const id = world.links.get(ANCHOR_ID)?.get(`s${i}`) ?? '';
            const node = id ? world.nodes.get(id) : undefined;
            const f = node?.structure === 'hash' ? node.fields : null;
            const flags = id ? world.marks.get(markTargetKey({ kind: 'node', id })) : undefined;
            const vis = nodeClasses(flags, f?.status ?? 'empty');

            return (
              <div
                key={i}
                role="listitem"
                data-probe-slot={i}
                data-status={f?.status ?? 'empty'}
                className={`flex min-h-[76px] flex-col justify-between rounded-[6px] border p-2 font-mono tabular-nums ${vis.box} ${vis.pattern}`}
              >
                <div className="flex items-center justify-between gap-1 text-[10px]">
                  <span className="font-semibold text-text-muted">[{i}]</span>
                  {vis.tag ? (
                    <span className={`rounded-[2px] border border-current px-1 text-[8px] font-bold ${vis.text}`}>
                      {vis.tag}
                    </span>
                  ) : f?.status === 'occupied' && f.hash !== null ? (
                    <span className="text-[9px] text-text-muted">h={f.hash}</span>
                  ) : null}
                </div>

                {f?.status === 'occupied' ? (
                  <div className="mt-1 min-w-0">
                    <div className={`truncate text-[13px] font-semibold ${vis.text}`}>
                      {f.key}
                    </div>
                    <div className="truncate text-[10px] text-text-muted">
                      = {String(f.value ?? '')}
                    </div>
                  </div>
                ) : f?.status === 'tombstone' ? (
                  <div className="mt-1 text-[11px] font-semibold text-error">
                    DELETED
                  </div>
                ) : (
                  <div className="mt-1 text-[11px] text-text-muted">empty</div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
