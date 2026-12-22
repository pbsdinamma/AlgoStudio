'use client';

import { useSyncExternalStore } from 'react';
import { markTargetKey, type EngineController, type MarkFlag } from '@/core';
import { CanvasBarRenderer } from './CanvasBarRenderer';

export interface BarRendererProps {
  engine: EngineController;
  arrayId?: string;
  pointerNames?: readonly string[];
}

export const CANVAS_BAR_THRESHOLD = 100;

const STATE_LEGEND = [
  { flag: 'compare', label: 'compare', swatch: 'bg-compare state-pattern-compare' },
  { flag: 'swap', label: 'swap / write', swatch: 'bg-swap state-pattern-swap' },
  { flag: 'visited', label: 'active / min', swatch: 'bg-visited state-pattern-visited' },
  { flag: 'done', label: 'sorted', swatch: 'bg-done state-pattern-done' },
  { flag: 'idle', label: 'idle', swatch: 'bg-idle' },
] as const;

function resolveBarVisual(flags: ReadonlySet<MarkFlag> | undefined): {
  barClass: string;
  labelClass: string;
  statusText: string;
  isPivot: boolean;
} {
  const isPivot = flags?.has('pivot') ?? false;
  const pivotRing = isPivot ? ' ring-1 ring-text' : '';

  if (flags?.has('swap') || flags?.has('write')) {
    return {
      barClass: `bg-swap state-pattern-swap border border-swap${pivotRing}`,
      labelClass: 'text-swap font-medium',
      statusText: 'swap',
      isPivot,
    };
  }
  if (flags?.has('compare')) {
    return {
      barClass: `bg-compare state-pattern-compare border border-compare${pivotRing}`,
      labelClass: 'text-compare font-medium',
      statusText: 'compare',
      isPivot,
    };
  }
  if (flags?.has('min') || flags?.has('active')) {
    return {
      barClass: `bg-visited state-pattern-visited border border-visited${pivotRing}`,
      labelClass: 'text-visited font-medium',
      statusText: 'active',
      isPivot,
    };
  }
  if (flags?.has('done') || flags?.has('sorted')) {
    return {
      barClass: `bg-done state-pattern-done border border-done${pivotRing}`,
      labelClass: 'text-done',
      statusText: 'sorted',
      isPivot,
    };
  }
  return {
    barClass: `bg-idle border border-transparent${pivotRing}`,
    labelClass: isPivot ? 'text-text font-medium' : 'text-text-muted',
    statusText: isPivot ? 'pivot' : 'idle',
    isPivot,
  };
}

function pointerStyle(name: string): string {
  switch (name) {
    case 'j':
    case 'lo':
    case 'mid':
      return 'text-compare border-compare-border';
    case 'j+1':
    case 'i':
      return 'text-swap border-swap-border';
    case 'minIdx':
    case 'largest':
    case 'root':
      return 'text-visited border-visited-border';
    default:
      return 'text-text border-border-strong';
  }
}

export function BarRenderer({
  engine,
  arrayId = 'main',
  pointerNames = ['j', 'end'],
}: BarRendererProps) {
  useSyncExternalStore(
    (onStoreChange) => engine.subscribeEntity(`arr:${arrayId}`, onStoreChange),
    () => engine.getEntityVersion(`arr:${arrayId}`),
    () => 0,
  );
  useSyncExternalStore(
    (onStoreChange) => engine.subscribeEntity('vars', onStoreChange),
    () => engine.getEntityVersion('vars'),
    () => 0,
  );

  const arr = engine.world.arrays.get(arrayId);
  const items = arr?.items ?? [];
  const count = items.length;

  // Automatically promote to Canvas renderer above 100 bars.
  if (count > CANVAS_BAR_THRESHOLD) {
    return <CanvasBarRenderer engine={engine} arrayId={arrayId} />;
  }

  const pass = engine.world.vars.get('pass');
  const endVar = engine.world.vars.get('end');
  const jVar = engine.world.vars.get('j');
  const pivotVar = engine.world.vars.get('pivot');
  const phaseVar = engine.world.vars.get('phase');

  if (count === 0) {
    return (
      <div className="canvas-grid flex min-h-[260px] flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
        <p className="font-mono text-[13px] text-text">Array is empty (n = 0)</p>
        <p className="max-w-sm text-[12px] text-text-muted">
          The algorithm completes immediately on an empty array. Choose a preset or enter custom
          comma-separated numbers to visualize steps.
        </p>
      </div>
    );
  }

  let minVal = 0;
  let maxVal = 0;
  for (const item of items) {
    const v = typeof item.value === 'number' ? item.value : 0;
    if (v < minVal) minVal = v;
    if (v > maxVal) maxVal = v;
  }

  const hasNegatives = minVal < 0;
  const span = Math.max(1, maxVal - minVal);
  const zeroRatio = hasNegatives ? maxVal / span : 1;
  const positivePercent = zeroRatio * 100;
  const negativePercent = 100 - positivePercent;

  const showValues = count <= 28;
  const showIndices = count <= 32;
  const gapClass = count <= 48 ? 'gap-[2px]' : 'gap-px';

  // Deduplicate overlapping pointers neatly.
  const pointers: Array<{ idx: number; label: string; className: string }> = [];
  for (const name of pointerNames) {
    const raw = engine.world.vars.get(name);
    if (typeof raw === 'number' && raw >= 0 && raw < count) {
      pointers.push({ idx: raw, label: name, className: pointerStyle(name) });
      if (name === 'j' && pointerNames.includes('end') && raw + 1 < count) {
        pointers.push({ idx: raw + 1, label: 'j+1', className: pointerStyle('j+1') });
      }
    }
  }

  return (
    <div
      className="canvas-grid relative flex min-h-[250px] flex-1 flex-col justify-between p-4 sm:p-5"
      data-testid="bar-renderer"
    >
      {/* Top oscilloscope readout + legend */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] tabular-nums text-text-muted">
          <span>n = {count}</span>
          {typeof phaseVar === 'string' && (
            <span className="uppercase text-visited">{phaseVar}</span>
          )}
          {typeof pass === 'number' && <span>PASS {pass}</span>}
          {typeof endVar === 'number' && (
            <span className="text-text">UNSORTED [0..{endVar}]</span>
          )}
          {typeof pivotVar === 'number' && (
            <span className="text-compare">PIVOT {pivotVar}</span>
          )}
          {typeof jVar === 'number' && (
            <span className="text-compare">j = {jVar}</span>
          )}
        </div>

        <ul
          aria-label="Bar state legend"
          className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-text-muted"
        >
          {STATE_LEGEND.map((item) => (
            <li key={item.flag} className="inline-flex items-center gap-1.5">
              <span
                className={`inline-block h-2.5 w-2.5 rounded-[2px] border border-border-strong ${item.swatch}`}
                aria-hidden="true"
              />
              <span>{item.label}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Main plot stage */}
      <div className="flex min-h-[190px] flex-1 items-stretch gap-2 pt-4">
        <div
          aria-hidden="true"
          className="relative flex min-w-8 shrink-0 flex-col border-r border-border pr-2 text-right font-mono text-[11px] tabular-nums text-text-muted select-none"
        >
          <div className="relative min-h-[150px] flex-1">
            <span className="absolute right-0 top-0 -translate-y-1/2 leading-none">{maxVal}</span>
            <span
              className="absolute right-0 -translate-y-1/2 leading-none"
              style={{ top: `${hasNegatives ? positivePercent : 50}%` }}
            >
              {hasNegatives ? 0 : Math.round(maxVal * 0.5)}
            </span>
            <span className="absolute right-0 bottom-0 translate-y-1/2 leading-none">
              {hasNegatives ? minVal : 0}
            </span>
          </div>
          <div className="mt-1.5 h-3.5" />
          <div className="mt-1 h-6" />
        </div>

        <div className="flex min-w-0 flex-1 flex-col">
          <div
            className="relative flex min-h-[150px] flex-1 flex-col"
            role="img"
            aria-label={`Array of ${count} values visualized as bars`}
          >
            <div
              className="pointer-events-none absolute right-0 left-0 border-b border-border-strong"
              style={{ top: `${positivePercent}%` }}
              aria-hidden="true"
            />

            <div className={`relative flex flex-1 ${gapClass}`}>
              {items.map((item, idx) => {
                const value = typeof item.value === 'number' ? item.value : 0;
                const flags = engine.world.marks.get(
                  markTargetKey({ kind: 'slot', arr: arrayId, i: idx }),
                );
                const visual = resolveBarVisual(flags);
                const isNeg = value < 0;
                const heightPct =
                  value === 0 ? 1 : Math.max(2, (Math.abs(value) / span) * 100);
                const titleText = `arr[${idx}] = ${value} (${visual.statusText})`;

                return (
                  <div
                    key={item.id}
                    className="relative h-full min-w-0 flex-1"
                    title={titleText}
                    data-bar-index={idx}
                    data-bar-state={visual.statusText}
                  >
                    {!isNeg ? (
                      <div
                        className="absolute right-0 left-0 flex flex-col justify-end"
                        style={{ top: 0, height: `${positivePercent}%` }}
                      >
                        {showValues && (
                          <span
                            className={`mb-0.5 truncate text-center font-mono text-[10px] leading-none tabular-nums ${visual.labelClass}`}
                          >
                            {visual.isPivot ? `P:${value}` : value}
                          </span>
                        )}
                        <div
                          className={`w-full rounded-t-[2px] ${visual.barClass}`}
                          style={{
                            height: `${Math.min(100, hasNegatives ? (heightPct / Math.max(1, positivePercent)) * 100 : heightPct)}%`,
                          }}
                        />
                      </div>
                    ) : (
                      <div
                        className="absolute right-0 left-0 flex flex-col justify-start"
                        style={{ top: `${positivePercent}%`, height: `${negativePercent}%` }}
                      >
                        <div
                          className={`w-full rounded-b-[2px] ${visual.barClass}`}
                          style={{
                            height: `${Math.min(100, (heightPct / Math.max(1, negativePercent)) * 100)}%`,
                          }}
                        />
                        {showValues && (
                          <span
                            className={`mt-0.5 truncate text-center font-mono text-[10px] leading-none tabular-nums ${visual.labelClass}`}
                          >
                            {value}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className={`mt-1.5 flex h-3.5 items-center text-center ${gapClass}`} aria-hidden="true">
            {showIndices
              ? items.map((item, idx) => {
                  const flags = engine.world.marks.get(
                    markTargetKey({ kind: 'slot', arr: arrayId, i: idx }),
                  );
                  const visual = resolveBarVisual(flags);
                  return (
                    <span
                      key={item.id}
                      className={`min-w-0 flex-1 truncate font-mono text-[10px] leading-none tabular-nums ${visual.labelClass}`}
                    >
                      {idx}
                    </span>
                  );
                })
              : (
                  <div className="flex w-full justify-between font-mono text-[10px] tabular-nums text-text-muted">
                    <span>0</span>
                    <span>{Math.floor(count / 2)}</span>
                    <span>{count - 1}</span>
                  </div>
                )}
          </div>

          <div className="relative mt-1 h-6" aria-hidden="true">
            {pointers.map((ptr) => {
              const pct = ((ptr.idx + 0.5) / count) * 100;
              return (
                <div
                  key={`${ptr.label}-${ptr.idx}`}
                  className={`pointer-events-none absolute top-0 flex -translate-x-1/2 flex-col items-center ${ptr.className}`}
                  style={{ left: `${pct}%` }}
                >
                  <span className="h-1.5 w-px bg-current" />
                  <span className="rounded-[2px] border border-current bg-panel px-1 py-0.5 font-mono text-[10px] leading-none whitespace-nowrap">
                    {ptr.label}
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
