'use client';

import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { markTargetKey, type EngineController, type MarkFlag } from '@/core';
import { usePreferencesStore } from '@/stores/preferences';

export interface CanvasBarRendererProps {
  engine: EngineController;
  arrayId?: string;
}

interface Palette {
  compare: string;
  swap: string;
  visited: string;
  done: string;
  idle: string;
  borderStrong: string;
  patternInk: string;
  text: string;
}

function readPalette(): Palette {
  if (typeof document === 'undefined') {
    return {
      compare: '#f5b83d',
      swap: '#ff6b57',
      visited: '#5b9dff',
      done: '#4fd1a1',
      idle: '#4a505a',
      borderStrong: '#343942',
      patternInk: 'rgba(14,15,17,0.35)',
      text: '#e8e6e1',
    };
  }
  const s = getComputedStyle(document.documentElement);
  const pick = (name: string, fb: string) => s.getPropertyValue(name).trim() || fb;
  return {
    compare: pick('--state-compare', '#f5b83d'),
    swap: pick('--state-swap', '#ff6b57'),
    visited: pick('--state-visited', '#5b9dff'),
    done: pick('--state-done', '#4fd1a1'),
    idle: pick('--state-idle', '#4a505a'),
    borderStrong: pick('--border-strong', '#343942'),
    patternInk: pick('--pattern-ink', 'rgba(14,15,17,0.35)'),
    text: pick('--text', '#e8e6e1'),
  };
}

function makePattern(
  ctx: CanvasRenderingContext2D,
  baseColor: string,
  inkColor: string,
  kind: 'compare' | 'swap' | 'visited' | 'done',
): CanvasPattern | string {
  if (typeof document === 'undefined') return baseColor;
  const tile = document.createElement('canvas');
  tile.width = 8;
  tile.height = 8;
  const tctx = tile.getContext('2d');
  if (!tctx) return baseColor;

  tctx.fillStyle = baseColor;
  tctx.fillRect(0, 0, 8, 8);
  tctx.strokeStyle = inkColor;
  tctx.fillStyle = inkColor;
  tctx.lineWidth = 1.2;

  if (kind === 'compare') {
    tctx.beginPath();
    tctx.moveTo(0, 8);
    tctx.lineTo(8, 0);
    tctx.moveTo(-4, 4);
    tctx.lineTo(4, -4);
    tctx.moveTo(4, 12);
    tctx.lineTo(12, 4);
    tctx.stroke();
  } else if (kind === 'swap') {
    tctx.beginPath();
    tctx.moveTo(0, 8);
    tctx.lineTo(8, 0);
    tctx.moveTo(0, 0);
    tctx.lineTo(8, 8);
    tctx.stroke();
  } else if (kind === 'visited') {
    tctx.beginPath();
    tctx.arc(2, 2, 1.1, 0, Math.PI * 2);
    tctx.arc(6, 6, 1.1, 0, Math.PI * 2);
    tctx.fill();
  } else {
    tctx.fillRect(0, 3, 8, 1.2);
  }

  return ctx.createPattern(tile, 'repeat') ?? baseColor;
}

function classifyFlags(flags: ReadonlySet<MarkFlag> | undefined): {
  kind: 'idle' | 'compare' | 'swap' | 'visited' | 'done';
  isPivot: boolean;
} {
  const isPivot = flags?.has('pivot') ?? false;
  if (!flags) return { kind: 'idle', isPivot: false };
  if (flags.has('swap') || flags.has('write')) return { kind: 'swap', isPivot };
  if (flags.has('compare')) return { kind: 'compare', isPivot };
  if (flags.has('min') || flags.has('active')) return { kind: 'visited', isPivot };
  if (flags.has('done') || flags.has('sorted')) return { kind: 'done', isPivot };
  return { kind: 'idle', isPivot };
}

/**
 * DPR-scaled Canvas renderer for arrays > 100 elements (up to 2,000+ bars at 60 fps).
 * Preserves non-color readability using cached hatch/dot/stripe `createPattern` fills
 * when bars are wide enough, and distinct top-cap marker ticks when bars are sub-pixel.
 */
export function CanvasBarRenderer({ engine, arrayId = 'main' }: CanvasBarRendererProps) {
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
  const patternsRef = useRef<{
    theme: string;
    compare: CanvasPattern | string;
    swap: CanvasPattern | string;
    visited: CanvasPattern | string;
    done: CanvasPattern | string;
    palette: Palette;
  } | null>(null);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(100, Math.floor(rect.width));
    const height = Math.max(160, Math.floor(rect.height));
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;

    if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (!patternsRef.current || patternsRef.current.theme !== theme) {
      const palette = readPalette();
      patternsRef.current = {
        theme,
        palette,
        compare: makePattern(ctx, palette.compare, palette.patternInk, 'compare'),
        swap: makePattern(ctx, palette.swap, palette.patternInk, 'swap'),
        visited: makePattern(ctx, palette.visited, palette.patternInk, 'visited'),
        done: makePattern(ctx, palette.done, palette.patternInk, 'done'),
      };
    }

    const { palette, compare, swap, visited, done } = patternsRef.current;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const arr = engine.world.arrays.get(arrayId);
    const items = arr?.items ?? [];
    const count = items.length;
    if (count === 0) return;

    let minVal = 0;
    let maxVal = 0;
    for (let i = 0; i < count; i++) {
      const v = typeof items[i]?.value === 'number' ? (items[i]!.value as number) : 0;
      if (v < minVal) minVal = v;
      if (v > maxVal) maxVal = v;
    }

    const hasNeg = minVal < 0;
    const span = Math.max(1, maxVal - minVal);
    const padTop = 10;
    const padBottom = 6;
    const plotH = Math.max(40, height - padTop - padBottom);
    const zeroY = padTop + (hasNeg ? (maxVal / span) * plotH : plotH);

    // Zero baseline
    ctx.fillStyle = palette.borderStrong;
    ctx.fillRect(0, Math.round(zeroY), width, 1);

    const slotW = width / count;
    const usePattern = slotW >= 4;
    const barGap = slotW >= 3 ? 1 : 0;

    for (let i = 0; i < count; i++) {
      const value = typeof items[i]?.value === 'number' ? (items[i]!.value as number) : 0;
      const flags = engine.world.marks.get(markTargetKey({ kind: 'slot', arr: arrayId, i }));
      const { kind, isPivot } = classifyFlags(flags);

      const x = i * slotW;
      const barW = Math.max(1, slotW - barGap);
      const mag = (Math.abs(value) / span) * plotH;
      const barH = Math.max(1, mag);
      const y = value >= 0 ? zeroY - barH : zeroY;

      if (kind === 'swap') {
        ctx.fillStyle = usePattern ? swap : palette.swap;
      } else if (kind === 'compare') {
        ctx.fillStyle = usePattern ? compare : palette.compare;
      } else if (kind === 'visited') {
        ctx.fillStyle = usePattern ? visited : palette.visited;
      } else if (kind === 'done') {
        ctx.fillStyle = usePattern ? done : palette.done;
      } else {
        ctx.fillStyle = palette.idle;
      }

      ctx.fillRect(x, y, barW, barH);

      // Non-color top markers when bars are too narrow for hatch patterns (< 4px).
      if (isPivot || kind === 'compare' || kind === 'swap' || kind === 'visited') {
        const markerW = Math.max(2, barW);
        const markerX = x - (markerW - barW) * 0.5;
        if (isPivot) {
          ctx.fillStyle = palette.text;
          ctx.fillRect(markerX, 1, markerW, 5);
        } else if (kind === 'swap') {
          ctx.fillStyle = palette.swap;
          ctx.fillRect(markerX, 2, markerW, 4);
        } else if (kind === 'compare') {
          ctx.fillStyle = palette.compare;
          ctx.fillRect(markerX, 4, markerW, 2);
        } else {
          ctx.fillStyle = palette.visited;
          ctx.fillRect(markerX, 2, markerW, 3);
        }
      }
    }
  }, [engine, arrayId, theme]);

  useEffect(() => {
    draw();
  }, [draw, version]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => draw());
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [draw]);

  const arr = engine.world.arrays.get(arrayId);
  const count = arr?.items.length ?? 0;
  let minVal = 0;
  let maxVal = 0;
  for (const item of arr?.items ?? []) {
    const v = typeof item.value === 'number' ? item.value : 0;
    if (v < minVal) minVal = v;
    if (v > maxVal) maxVal = v;
  }
  const hasNeg = minVal < 0;
  const span = Math.max(1, maxVal - minVal);
  const zeroPct = hasNeg ? (maxVal / span) * 100 : 100;

  return (
    <div
      className="canvas-grid relative flex min-h-[260px] flex-1 flex-col justify-between p-4 sm:p-5"
      data-testid="canvas-bar-renderer"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] tabular-nums text-text-muted">
          <span>n = {count.toLocaleString()}</span>
          <span className="rounded-[4px] border border-border bg-panel px-1.5 py-0.5 text-[10px] uppercase">
            Canvas
          </span>
        </div>

        <ul
          aria-label="Bar state legend"
          className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-text-muted"
        >
          <li className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-[2px] border border-border-strong bg-compare state-pattern-compare" aria-hidden="true" />
            <span>compare</span>
          </li>
          <li className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-[2px] border border-border-strong bg-swap state-pattern-swap" aria-hidden="true" />
            <span>swap / write</span>
          </li>
          <li className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-[2px] border border-border-strong bg-visited state-pattern-visited" aria-hidden="true" />
            <span>active / min</span>
          </li>
          <li className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-[2px] border border-border-strong bg-done state-pattern-done" aria-hidden="true" />
            <span>sorted</span>
          </li>
        </ul>
      </div>

      <div className="flex min-h-[200px] flex-1 items-stretch gap-2 pt-3">
        <div
          aria-hidden="true"
          className="relative flex min-w-8 shrink-0 flex-col border-r border-border pr-2 text-right font-mono text-[11px] tabular-nums text-text-muted select-none"
        >
          <div className="relative flex-1 py-[10px]">
            <span className="absolute right-0 top-[10px] -translate-y-1/2 leading-none">{maxVal}</span>
            <span
              className="absolute right-0 -translate-y-1/2 leading-none"
              style={{ top: `calc(10px + (100% - 16px) * ${hasNeg ? zeroPct / 100 : 0.5})` }}
            >
              {hasNeg ? 0 : Math.round(maxVal * 0.5)}
            </span>
            <span className="absolute right-0 bottom-[6px] translate-y-1/2 leading-none">
              {hasNeg ? minVal : 0}
            </span>
          </div>
        </div>

        <div className="flex min-w-0 flex-1 flex-col">
          <canvas
            ref={canvasRef}
            role="img"
            aria-label={`Canvas visualization of ${count} array values`}
            className="block min-h-[190px] w-full flex-1"
          />
          <div className="mt-1 flex justify-between font-mono text-[10px] tabular-nums text-text-muted" aria-hidden="true">
            <span>0</span>
            <span>{Math.floor(count / 2)}</span>
            <span>{count - 1}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
