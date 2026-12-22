'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { TapeEventKind, type EngineController, type PlayerController } from '@/core';
import { usePreferencesStore } from '@/stores/preferences';

export interface ExecutionTapeProps {
  engine: EngineController;
  player: PlayerController;
}

interface TapeColors {
  compare: string;
  swap: string;
  write: string;
  visited: string;
  done: string;
  other: string;
  future: string;
}

function readTapeColors(): TapeColors {
  if (typeof document === 'undefined') {
    return {
      compare: '#f5b83d',
      swap: '#ff6b57',
      write: '#ff6b57',
      visited: '#5b9dff',
      done: '#4fd1a1',
      other: '#4a505a',
      future: '#262a30',
    };
  }
  const styles = getComputedStyle(document.documentElement);
  const pick = (name: string, fallback: string) => styles.getPropertyValue(name).trim() || fallback;
  return {
    compare: pick('--state-compare', '#f5b83d'),
    swap: pick('--state-swap', '#ff6b57'),
    write: pick('--state-swap', '#ff6b57'),
    visited: pick('--state-visited', '#5b9dff'),
    done: pick('--state-done', '#4fd1a1'),
    other: pick('--state-idle', '#4a505a'),
    future: pick('--border', '#262a30'),
  };
}

/**
 * Full-width canvas execution tape showing bucketed event types as colored,
 * height-coded ticks with a draggable playhead and edge-aware step pill.
 */
export function ExecutionTape({ engine, player }: ExecutionTapeProps) {
  const theme = usePreferencesStore((state) => state.theme);
  const engineSnap = useSyncExternalStore(
    engine.subscribe,
    engine.getSnapshot,
    engine.getSnapshot,
  );
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);

  const eventCount = engineSnap.eventCount;
  const cursor = engineSnap.cursor;
  const progress = eventCount > 0 ? cursor / eventCount : 0;
  const pct = Math.max(0, Math.min(100, progress * 100));
  const flipPillLeft = pct > 78;

  const drawTape = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(120, Math.floor(rect.width));
    const height = 28;
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;

    if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const colors = readTapeColors();
    const kinds = engine.tapeKinds;
    const total = engine.trace.events.length;
    if (total === 0) {
      ctx.fillStyle = colors.future;
      ctx.fillRect(0, height - 2, width, 2);
      return;
    }

    const bucketWidth = 2;
    const bucketCount = Math.max(1, Math.floor(width / bucketWidth));

    const styleForKind = (dominant: TapeEventKind): { barHeight: number; color: string } => {
      switch (dominant) {
        case TapeEventKind.Swap:
          return { barHeight: 24, color: colors.swap };
        case TapeEventKind.Write:
          return { barHeight: 20, color: colors.write };
        case TapeEventKind.Compare:
          return { barHeight: 14, color: colors.compare };
        case TapeEventKind.Done:
          return { barHeight: 22, color: colors.done };
        case TapeEventKind.Visited:
          return { barHeight: 16, color: colors.visited };
        default:
          return { barHeight: 7, color: colors.other };
      }
    };

    // Baseline rail makes sparse/single-event traces visually legible without stretching.
    ctx.fillStyle = colors.future;
    ctx.fillRect(0, height - 2, width, 2);

    // Sparse traces (fewer events than tape buckets): draw exactly 1 discrete tick per event.
    if (total < bucketCount) {
      const slotW = width / total;
      const tickW = total === 1 ? 10 : Math.max(2, Math.min(10, slotW - 2));
      for (let i = 0; i < total; i++) {
        const k = (kinds[i] ?? TapeEventKind.Other) as TapeEventKind;
        const { barHeight, color } = styleForKind(k);
        const x =
          total === 1
            ? Math.round((width - tickW) / 2)
            : i * slotW + (slotW - tickW) / 2;
        ctx.globalAlpha = i < cursor || (total === 1 && cursor >= 1) ? 1 : 0.35;
        ctx.fillStyle = color;
        ctx.fillRect(x, height - barHeight, tickW, barHeight);
      }
      ctx.globalAlpha = 1;
      return;
    }

    const playedBucket = Math.floor((cursor / total) * bucketCount);

    for (let b = 0; b < bucketCount; b++) {
      const start = Math.floor((b * total) / bucketCount);
      const end = Math.max(start + 1, Math.floor(((b + 1) * total) / bucketCount));

      // Priority within bucket: swap > write > compare > done > visited > other
      let dominant: TapeEventKind = TapeEventKind.Other;
      let swapHit = false;
      let writeHit = false;
      let compareHit = false;
      let doneHit = false;
      let visitedHit = false;

      // Stride sampling if a single bucket holds > 128 events (keeps drawing sub-millisecond).
      const stride = end - start > 128 ? Math.floor((end - start) / 128) : 1;
      for (let idx = start; idx < end; idx += stride) {
        const k = kinds[idx] as TapeEventKind;
        if (k === TapeEventKind.Swap) {
          swapHit = true;
          break;
        }
        if (k === TapeEventKind.Write) writeHit = true;
        else if (k === TapeEventKind.Compare) compareHit = true;
        else if (k === TapeEventKind.Done) doneHit = true;
        else if (k === TapeEventKind.Visited) visitedHit = true;
      }

      if (swapHit) dominant = TapeEventKind.Swap;
      else if (writeHit) dominant = TapeEventKind.Write;
      else if (compareHit) dominant = TapeEventKind.Compare;
      else if (doneHit) dominant = TapeEventKind.Done;
      else if (visitedHit) dominant = TapeEventKind.Visited;

      // Encode event type via both color and tick height for non-color readability.
      const { barHeight, color } = styleForKind(dominant);

      ctx.globalAlpha = b <= playedBucket ? 1 : 0.32;
      ctx.fillStyle = color;
      ctx.fillRect(b * bucketWidth, height - barHeight, 1.5, barHeight);
    }
    ctx.globalAlpha = 1;
  }, [engine, cursor]);

  useEffect(() => {
    drawTape();
  }, [drawTape, engineSnap.tapeVersion, engineSnap.eventCount, engineSnap.cursor, theme]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => drawTape());
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [drawTape]);

  const seekFromClientX = useCallback(
    (clientX: number) => {
      const track = trackRef.current;
      if (!track || eventCount === 0) return;
      const rect = track.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
      const target = Math.round(ratio * eventCount);
      player.seek(target);
    },
    [eventCount, player],
  );

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>): void => {
    if (eventCount === 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
    seekFromClientX(event.clientX);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>): void => {
    if (!dragging) return;
    seekFromClientX(event.clientX);
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLDivElement>): void => {
    if (!dragging) return;
    setDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>): void => {
    if (eventCount === 0) return;
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      player.stepForward(event.shiftKey ? 10 : 1);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      player.stepBack(event.shiftKey ? 10 : 1);
    } else if (event.key === 'Home') {
      event.preventDefault();
      player.seek(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      player.seek(eventCount);
    }
  };

  return (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={0}
      aria-label="Execution tape scrubber"
      aria-valuemin={0}
      aria-valuemax={eventCount}
      aria-valuenow={cursor}
      aria-valuetext={`Step ${cursor.toLocaleString()} of ${eventCount.toLocaleString()}`}
      data-testid="execution-tape"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onKeyDown={handleKeyDown}
      className="relative h-10 w-full cursor-pointer border-b border-border bg-bg px-2 py-1.5 select-none touch-none focus-visible:outline focus-visible:outline-1 focus-visible:outline-focus-ring focus-visible:-outline-offset-2"
    >
      <canvas ref={canvasRef} className="block h-7 w-full" aria-hidden="true" />

      {/* Playhead line & edge-aware step pill */}
      <div
        className="pointer-events-none absolute top-0 bottom-0"
        style={{ left: `calc(8px + (100% - 16px) * ${progress})` }}
      >
        <div className="h-full w-px bg-primary" />
        <div
          data-testid="tape-step-pill"
          className={`absolute top-1 rounded-[4px] border border-border-strong bg-panel px-1.5 py-0.5 font-mono text-[11px] leading-[13px] whitespace-nowrap tabular-nums text-text ${
            flipPillLeft ? 'right-2' : 'left-2'
          }`}
        >
          STEP {cursor.toLocaleString()} / {eventCount.toLocaleString()}
          {engineSnap.recordingStatus === 'generating' ? '+' : ''}
        </div>
      </div>
    </div>
  );
}
