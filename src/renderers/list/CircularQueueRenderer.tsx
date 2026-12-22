'use client';

import { useSyncExternalStore } from 'react';
import { markTargetKey, type EngineController } from '@/core';
import { Badge } from '@/components/ui/Badge';
import { resolveMarkVisual } from './markStyle';

export interface CircularQueueRendererProps {
  engine: EngineController;
}

const CX = 180;
const CY = 180;
const RING_R = 112;

export function CircularQueueRenderer({ engine }: CircularQueueRendererProps) {
  useSyncExternalStore(engine.subscribe, engine.getSnapshot, engine.getSnapshot);

  const arr = engine.world.arrays.get('main');
  const cap = Math.max(1, Number(engine.world.vars.get('cap') ?? arr?.items.length ?? 1));
  const size = Number(engine.world.vars.get('size') ?? 0);
  const head = Number(engine.world.vars.get('head') ?? 0);
  const tail = Number(engine.world.vars.get('tail') ?? 0);
  const isEmpty = size === 0;
  const isFull = size >= cap;
  const items = arr?.items ?? [];

  const slotW = cap === 1 ? 68 : cap <= 6 ? 52 : cap <= 10 ? 44 : cap <= 12 ? 38 : 34;
  const slotH = cap === 1 ? 52 : cap <= 6 ? 44 : cap <= 10 ? 38 : cap <= 12 ? 34 : 30;
  const pointerR = cap === 1 ? RING_R + 46 : cap <= 10 ? RING_R + 42 : RING_R + 36;

  return (
    <div
      data-testid="circular-queue-renderer"
      className="canvas-grid flex flex-1 flex-col items-center justify-center gap-3 px-3 py-5"
    >
      <div className="flex flex-wrap items-center justify-center gap-2">
        <Badge tone={isFull ? 'swap' : isEmpty ? 'neutral' : 'visited'}>
          <span data-testid="linear-state-badge">
            {isFull ? 'FULL' : isEmpty ? 'EMPTY' : 'PARTIAL'}
          </span>
        </Badge>
        <span className="font-mono text-[12px] tabular-nums text-text-muted">
          size {size} / {cap} · head = {head} · tail = {tail}
          {head === tail ? (isFull ? ' (head == tail, FULL)' : ' (head == tail, EMPTY)') : ''}
        </span>
      </div>

      <svg
        viewBox="0 0 360 360"
        className="w-full max-w-[360px] select-none"
        role="img"
        aria-label={`Circular queue ring of capacity ${cap}, size ${size}, ${isFull ? 'full' : isEmpty ? 'empty' : 'partially filled'}, head ${head}, tail ${tail}`}
      >
        <defs>
          <pattern id="pat-compare" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
            <line x1="0" y1="0" x2="0" y2="6" stroke="var(--pattern-ink)" strokeWidth="1.5" />
          </pattern>
          <pattern id="pat-swap" width="6" height="6" patternUnits="userSpaceOnUse">
            <path d="M0 0 L6 6 M6 0 L0 6" stroke="var(--pattern-ink)" strokeWidth="1.2" />
          </pattern>
          <pattern id="pat-visited" width="6" height="6" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="1" fill="var(--pattern-ink)" />
          </pattern>
          <pattern id="pat-done" width="6" height="6" patternUnits="userSpaceOnUse">
            <line x1="0" y1="3" x2="6" y2="3" stroke="var(--pattern-ink)" strokeWidth="1.2" />
          </pattern>
          <marker
            id="ring-arrow"
            viewBox="0 0 8 8"
            refX="6"
            refY="4"
            markerWidth="5"
            markerHeight="5"
            orient="auto-start-reverse"
          >
            <path d="M0 1 L7 4 L0 7 z" fill="var(--border-strong)" />
          </marker>
        </defs>

        {/* Backing ring track */}
        <circle
          cx={CX}
          cy={CY}
          r={RING_R}
          fill="none"
          stroke={isFull ? 'var(--state-swap-border)' : 'var(--border-strong)'}
          strokeWidth={cap === 1 ? 3 : 2}
          strokeDasharray={isEmpty ? '5 5' : undefined}
        />

        {/* Clockwise direction cue on ring */}
        {cap > 1 && (
          <path
            d={`M ${CX + 18} ${CY - RING_R + 2} A ${RING_R} ${RING_R} 0 0 1 ${CX + 26} ${CY - RING_R + 4}`}
            fill="none"
            stroke="var(--border-strong)"
            strokeWidth="1.5"
            markerEnd="url(#ring-arrow)"
          />
        )}

        {/* Center state readout (unambiguous FULL vs EMPTY even when head === tail) */}
        <circle
          cx={CX}
          cy={CY}
          r={58}
          fill="var(--panel)"
          stroke={isFull ? 'var(--state-swap)' : isEmpty ? 'var(--border-strong)' : 'var(--state-visited-border)'}
          strokeWidth="1.5"
        />
        <text
          x={CX}
          y={CY - 12}
          textAnchor="middle"
          fontFamily="var(--font-mono)"
          fontSize="11"
          fontWeight="700"
          fill={isFull ? 'var(--state-swap)' : isEmpty ? 'var(--text-muted)' : 'var(--state-visited)'}
        >
          {isFull ? 'FULL' : isEmpty ? 'EMPTY' : 'PARTIAL'}
        </text>
        <text
          x={CX}
          y={CY + 10}
          textAnchor="middle"
          fontFamily="var(--font-mono)"
          fontSize="18"
          fontWeight="600"
          fill="var(--text)"
        >
          {size} / {cap}
        </text>
        <text
          x={CX}
          y={CY + 28}
          textAnchor="middle"
          fontFamily="var(--font-mono)"
          fontSize="10"
          fill="var(--text-muted)"
        >
          H:{head} · T:{tail}
        </text>

        {/* Slots */}
        {items.map((item, i) => {
          const angle = -Math.PI / 2 + (2 * Math.PI * i) / cap;
          const x = CX + RING_R * Math.cos(angle);
          const y = CY + RING_R * Math.sin(angle);
          const px = CX + pointerR * Math.cos(angle);
          const py = CY + pointerR * Math.sin(angle);

          const occupied = item.value !== null;
          const flags = engine.world.marks.get(markTargetKey({ kind: 'slot', arr: 'main', i }));
          const vis = resolveMarkVisual(flags, occupied);
          const isHead = i === head;
          const isTail = i === tail;
          const pointerLabel = isHead && isTail ? 'H·T' : isHead ? 'H' : isTail ? 'T' : '';

          return (
            <g key={item.id} data-slot={i} data-occupied={occupied ? 'true' : 'false'}>
              <rect
                x={x - slotW / 2}
                y={y - slotH / 2}
                width={slotW}
                height={slotH}
                rx={5}
                fill={vis.svgFill}
                stroke={vis.svgStroke}
                strokeWidth={vis.tag ? 2 : 1.25}
                strokeDasharray={!occupied && !vis.tag ? '3 2' : undefined}
              />
              {vis.svgPatternId && (
                <rect
                  x={x - slotW / 2}
                  y={y - slotH / 2}
                  width={slotW}
                  height={slotH}
                  rx={5}
                  fill={`url(#${vis.svgPatternId})`}
                  pointerEvents="none"
                />
              )}

              <text
                x={x}
                y={y + (vis.tag ? 1 : 4)}
                textAnchor="middle"
                fontFamily="var(--font-mono)"
                fontSize={cap > 12 ? 10 : 12}
                fontWeight="600"
                fill={vis.svgText}
              >
                {occupied ? String(item.value) : '—'}
              </text>

              {vis.tag ? (
                <text
                  x={x}
                  y={y + (slotH / 2) - 4}
                  textAnchor="middle"
                  fontFamily="var(--font-mono)"
                  fontSize="7"
                  fontWeight="700"
                  fill={vis.svgText}
                >
                  {vis.tag}
                </text>
              ) : (
                <text
                  x={x}
                  y={y - (slotH / 2) + 9}
                  textAnchor="middle"
                  fontFamily="var(--font-mono)"
                  fontSize="7"
                  fill="var(--text-muted)"
                >
                  {i}
                </text>
              )}

              {pointerLabel && (
                <g>
                  <rect
                    x={px - (pointerLabel.length > 1 ? 16 : 10)}
                    y={py - 9}
                    width={pointerLabel.length > 1 ? 32 : 20}
                    height={18}
                    rx={4}
                    fill={
                      isHead && isTail
                        ? isFull
                          ? 'var(--state-swap)'
                          : 'var(--primary)'
                        : isHead
                          ? 'var(--state-visited)'
                          : 'var(--primary)'
                    }
                  />
                  <text
                    x={px}
                    y={py + 4}
                    textAnchor="middle"
                    fontFamily="var(--font-mono)"
                    fontSize="10"
                    fontWeight="700"
                    fill={
                      isHead && isTail
                        ? isFull
                          ? 'var(--state-swap-fg)'
                          : 'var(--primary-fg)'
                        : isHead
                          ? 'var(--state-visited-fg)'
                          : 'var(--primary-fg)'
                    }
                  >
                    {pointerLabel}
                  </text>
                </g>
              )}
            </g>
          );
        })}
      </svg>

      <div className="flex flex-wrap items-center justify-center gap-3 font-mono text-[11px] text-text-muted">
        <span className="inline-flex items-center gap-1">
          <span className="rounded-[3px] bg-visited px-1 text-[9px] font-semibold text-visited-fg">H</span>
          head (dequeue)
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="rounded-[3px] bg-primary px-1 text-[9px] font-semibold text-primary-fg">T</span>
          tail (next enqueue)
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="rounded-[3px] border border-border-strong bg-panel px-1 text-[9px] font-semibold text-text">H·T</span>
          same index (size disambiguates)
        </span>
      </div>
    </div>
  );
}
