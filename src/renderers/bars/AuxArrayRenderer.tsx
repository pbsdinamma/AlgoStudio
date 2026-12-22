'use client';

import { useEffect, useRef, useSyncExternalStore } from 'react';
import { markTargetKey, type EngineController } from '@/core';
import { usePreferencesStore } from '@/stores/preferences';

export interface AuxArrayRendererProps {
  engine: EngineController;
  arrayId: string;
  label: string;
  indexOffsetVar?: string;
}

const COMPACT_DOM_LIMIT = 40;

/**
 * Renders auxiliary buffers (`aux` for Merge Sort, `count` and `output` for Counting Sort).
 * Uses labeled cells up to 40 entries and a compact DPR canvas bar strip above that.
 */
export function AuxArrayRenderer({
  engine,
  arrayId,
  label,
  indexOffsetVar,
}: AuxArrayRendererProps) {
  const theme = usePreferencesStore((state) => state.theme);
  const version = useSyncExternalStore(
    (onStoreChange) => engine.subscribeEntity(`arr:${arrayId}`, onStoreChange),
    () => engine.getEntityVersion(`arr:${arrayId}`),
    () => 0,
  );
  useSyncExternalStore(
    (onStoreChange) => engine.subscribeEntity('vars', onStoreChange),
    () => engine.getEntityVersion('vars'),
    () => 0,
  );

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const arr = engine.world.arrays.get(arrayId);
  const itemsLength = arr?.items.length ?? 0;
  const offsetRaw = indexOffsetVar ? engine.world.vars.get(indexOffsetVar) : undefined;
  const offset = typeof offsetRaw === 'number' ? offsetRaw : 0;
  const useCanvas = itemsLength > COMPACT_DOM_LIMIT;

  useEffect(() => {
    if (!useCanvas) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const liveItems = engine.world.arrays.get(arrayId)?.items ?? [];
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(100, Math.floor(rect.width));
    const height = 44;
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const s = getComputedStyle(document.documentElement);
    const swap = s.getPropertyValue('--state-swap').trim() || '#ff6b57';
    const idle = s.getPropertyValue('--state-idle').trim() || '#4a505a';
    const border = s.getPropertyValue('--border').trim() || '#262a30';

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const n = liveItems.length;
    if (n === 0) return;

    let maxAbs = 1;
    for (const item of liveItems) {
      if (typeof item.value === 'number' && Math.abs(item.value) > maxAbs) {
        maxAbs = Math.abs(item.value);
      }
    }

    const slotW = width / n;
    for (let i = 0; i < n; i++) {
      const val = liveItems[i]?.value;
      const flags = engine.world.marks.get(markTargetKey({ kind: 'slot', arr: arrayId, i }));
      const isWrite = flags?.has('write') ?? false;
      if (val === null || val === undefined) {
        ctx.fillStyle = border;
        ctx.fillRect(i * slotW, height - 2, Math.max(1, slotW - 0.5), 2);
      } else {
        const num = typeof val === 'number' ? Math.abs(val) : 0;
        const h = Math.max(2, (num / maxAbs) * (height - 4));
        ctx.fillStyle = isWrite ? swap : idle;
        ctx.fillRect(i * slotW, height - h, Math.max(1, slotW - 0.5), h);
      }
    }
  }, [useCanvas, engine, arrayId, version, theme]);

  const items = arr?.items ?? [];
  if (items.length === 0) {
    return null;
  }

  return (
    <section
      aria-label={label}
      data-testid={`aux-array-${arrayId}`}
      className="border-t border-border bg-panel px-4 py-2"
    >
      <div className="mb-1.5 flex items-center justify-between gap-2 font-mono text-[11px] text-text-muted">
        <span className="uppercase tracking-wider">{label}</span>
        <span className="tabular-nums">
          len = {items.length}
          {indexOffsetVar && typeof offsetRaw === 'number' ? ` · value = idx + (${offset})` : ''}
        </span>
      </div>

      {useCanvas ? (
        <canvas
          ref={canvasRef}
          className="block h-11 w-full rounded-[4px] border border-border bg-bg"
          aria-label={`${label} compact bar view`}
        />
      ) : (
        <div className="flex gap-1 overflow-x-auto pb-0.5">
          {items.map((item, idx) => {
            const flags = engine.world.marks.get(
              markTargetKey({ kind: 'slot', arr: arrayId, i: idx }),
            );
            const isWrite = flags?.has('write') ?? false;
            return (
              <div
                key={item.id}
                className={`flex min-w-[34px] shrink-0 flex-col items-center rounded-[4px] border px-1 py-0.5 font-mono text-[11px] tabular-nums ${
                  isWrite
                    ? 'border-swap bg-swap-bg text-swap'
                    : 'border-border bg-bg text-text'
                }`}
              >
                <span className="text-[9px] text-text-muted">
                  {indexOffsetVar && typeof offsetRaw === 'number' ? idx + offset : idx}
                </span>
                <span>{item.value === null ? '·' : String(item.value)}</span>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
