import type { SortingAlgorithmDefinition } from '@/algorithms/sorting/types';
import { getEventTickCost, type Trace } from '@/core';

export interface CompareTickPosition {
  /** Event cursor guaranteed to satisfy tickPrefix[cursor] <= targetTick. */
  readonly cursor: number;
  /** True when the next event is a 2-tick swap whose 1st tick has elapsed but 2nd tick has not. */
  readonly swapInProgress: boolean;
  /** Completed ticks reflected by this panel at targetTick (clamped to totalTicks). */
  readonly panelTicks: number;
  /** Total ticks in the panel's recorded trace. */
  readonly totalTicks: number;
  /** True when targetTick >= totalTicks and recording is finished cleanly (not truncated). */
  readonly finished: boolean;
}

/**
 * Maps a shared compare-clock tick to the exact event cursor such that:
 * - compare (1 tick) completes at its 1st tick
 * - write (1 tick) completes at its 1st tick
 * - swap (2 ticks) completes strictly at its 2nd tick (`tickPrefix[e + 1] <= targetTick`)
 *
 * Uses binary search (upper-bound - 1) over the trace's cumulative `tickPrefix`.
 */
export function resolveComparePosition(
  trace: Trace,
  targetTick: number,
  recordingStatus: string,
): CompareTickPosition {
  const prefix = trace.tickPrefix;
  const maxCursor = trace.events.length;
  const totalTicks = prefix[maxCursor] ?? 0;
  const clampedTick = Math.max(0, Math.min(totalTicks, Math.trunc(targetTick)));

  // Upper bound: find smallest index `lo` with prefix[lo] > clampedTick, then cursor = lo - 1.
  let lo = 0;
  let hi = prefix.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    const val = prefix[mid] ?? 0;
    if (val <= clampedTick) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  const cursor = Math.max(0, Math.min(maxCursor, lo - 1));

  // Check if event[cursor] is a multi-tick swap currently mid-flight (1st tick elapsed).
  let swapInProgress = false;
  if (cursor < maxCursor && clampedTick < totalTicks) {
    const nextEvent = trace.events[cursor];
    const startTick = prefix[cursor] ?? 0;
    if (nextEvent && getEventTickCost(nextEvent) >= 2 && clampedTick > startTick) {
      swapInProgress = true;
    }
  }

  const finished =
    clampedTick >= totalTicks &&
    totalTicks >= 0 &&
    recordingStatus === 'complete' &&
    cursor >= maxCursor;

  return {
    cursor,
    swapInProgress,
    panelTicks: clampedTick,
    totalTicks,
    finished,
  };
}

export interface StrictestLimits {
  readonly maxSize: number;
  readonly limitingName: string;
  readonly requireIntegers: boolean;
  readonly maxRange: number | undefined;
}

export function computeStrictestLimits(
  algos: readonly SortingAlgorithmDefinition[],
): StrictestLimits {
  let maxSize = 2_000;
  let limitingName = 'default';
  let requireIntegers = false;
  let maxRange: number | undefined;

  for (const algo of algos) {
    if (algo.meta.maxElementsUi < maxSize) {
      maxSize = algo.meta.maxElementsUi;
      limitingName = algo.meta.name;
    }
    if (algo.meta.requireIntegers) {
      requireIntegers = true;
    }
    if (algo.meta.maxRange !== undefined) {
      maxRange =
        maxRange === undefined ? algo.meta.maxRange : Math.min(maxRange, algo.meta.maxRange);
    }
  }

  return { maxSize, limitingName, requireIntegers, maxRange };
}

export interface PanelRankInput {
  readonly id: string;
  readonly totalTicks: number;
  readonly recordingStatus: string;
}

/**
 * Ranks finished (complete, non-truncated) panels by ascending total ticks (ties share rank).
 * Truncated, generating, idle, or errored panels are never ranked.
 */
export function computeFinishRanks(panels: readonly PanelRankInput[]): Map<string, number> {
  const ranks = new Map<string, number>();
  const completed = panels
    .filter((p) => p.recordingStatus === 'complete')
    .sort((a, b) => a.totalTicks - b.totalTicks);

  let lastTicks: number | null = null;
  let lastRank = 0;
  for (let i = 0; i < completed.length; i++) {
    const item = completed[i];
    if (!item) continue;
    const rank = lastTicks !== null && item.totalTicks === lastTicks ? lastRank : i + 1;
    ranks.set(item.id, rank);
    lastTicks = item.totalTicks;
    lastRank = rank;
  }
  return ranks;
}
