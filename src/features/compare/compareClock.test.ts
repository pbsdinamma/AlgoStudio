import { describe, expect, it } from 'vitest';
import {
  appendEvents,
  createSeededRng,
  createTrace,
  createWorld,
  restoreWorldFromSnapshot,
  seekTo,
  type ExecEvent,
} from '@/core';
import { listSortingAlgorithms } from '@/algorithms/registry';
import { MERGE_SORT } from '@/algorithms/sorting/merge';
import { BUBBLE_SORT } from '@/algorithms/sorting/bubble';
import { COUNTING_SORT } from '@/algorithms/sorting/counting';
import {
  computeFinishRanks,
  computeStrictestLimits,
  resolveComparePosition,
} from './compareClock';
import {
  computeArrayChecksum,
  computeSpreadStats,
  formatDurationMs,
} from '@/workers/benchmarkStats';

describe('compare mode clock, isolation, limits, and ranking', () => {
  it('completes a 2-tick swap strictly on its second tick and handles 1-tick compare/write', () => {
    const initial = createWorld({
      arrays: [
        {
          id: 'main',
          label: 'arr',
          role: 'main',
          items: [
            { id: 'a', value: 5 },
            { id: 'b', value: 2 },
          ],
        },
      ],
    });
    const events: ExecEvent[] = [
      {
        line: 'cmp',
        note: { key: 'c', args: {} },
        ops: [{ t: 'compare', a: { arr: 'main', i: 0 }, b: { arr: 'main', i: 1 }, result: 1 }],
      },
      {
        line: 'swap',
        note: { key: 's', args: {} },
        ops: [{ t: 'arr.swap', arr: 'main', i: 0, j: 1 }],
      },
      {
        line: 'write',
        note: { key: 'w', args: {} },
        ops: [{ t: 'arr.write', arr: 'main', i: 0, prev: 2, next: 1 }],
      },
    ];

    const trace = createTrace(initial, events.length);
    appendEvents(trace, events);
    expect(trace.tickPrefix).toEqual([0, 1, 3, 4]);

    const live = createWorld();
    restoreWorldFromSnapshot(live, initial);

    // Tick 0: initial
    const p0 = resolveComparePosition(trace, 0, 'complete');
    expect(p0).toEqual({ cursor: 0, swapInProgress: false, panelTicks: 0, totalTicks: 4, finished: false });

    // Tick 1: compare (1 tick) completed
    const p1 = resolveComparePosition(trace, 1, 'complete');
    expect(p1).toEqual({ cursor: 1, swapInProgress: false, panelTicks: 1, totalTicks: 4, finished: false });
    seekTo(live, trace, p1.cursor);
    expect(live.counters).toEqual({ comparisons: 1, swaps: 0, writes: 0, ticks: 1 });
    expect(live.arrays.get('main')?.items[0]?.value).toBe(5);

    // Tick 2: 1st tick of 2-tick swap -> NOT completed yet!
    const p2 = resolveComparePosition(trace, 2, 'complete');
    expect(p2).toEqual({ cursor: 1, swapInProgress: true, panelTicks: 2, totalTicks: 4, finished: false });
    seekTo(live, trace, p2.cursor);
    expect(live.counters.swaps).toBe(0);
    expect(live.arrays.get('main')?.items[0]?.value).toBe(5);

    // Tick 3: 2nd tick of swap -> swap COMPLETED!
    const p3 = resolveComparePosition(trace, 3, 'complete');
    expect(p3).toEqual({ cursor: 2, swapInProgress: false, panelTicks: 3, totalTicks: 4, finished: false });
    seekTo(live, trace, p3.cursor);
    expect(live.counters).toEqual({ comparisons: 1, swaps: 1, writes: 0, ticks: 3 });
    expect(live.arrays.get('main')?.items[0]?.value).toBe(2);

    // Tick 4: write completed -> finished
    const p4 = resolveComparePosition(trace, 4, 'complete');
    expect(p4).toEqual({ cursor: 3, swapInProgress: false, panelTicks: 4, totalTicks: 4, finished: true });
    seekTo(live, trace, p4.cursor);
    expect(live.arrays.get('main')?.items[0]?.value).toBe(1);

    // Tick 10 (past end): finished panel holds final state!
    const p10 = resolveComparePosition(trace, 10, 'complete');
    expect(p10.cursor).toBe(3);
    expect(p10.panelTicks).toBe(4);
    expect(p10.finished).toBe(true);

    // Seeking backward from tick 10 -> tick 2 reverts cleanly!
    const pBack = resolveComparePosition(trace, 2, 'complete');
    seekTo(live, trace, pBack.cursor);
    expect(pBack.swapInProgress).toBe(true);
    expect(live.counters.swaps).toBe(0);
    expect(live.arrays.get('main')?.items[0]?.value).toBe(5);
  });

  it('computes strictest size limits and propagates Counting Sort rules', () => {
    expect(computeStrictestLimits([MERGE_SORT, BUBBLE_SORT])).toEqual({
      maxSize: 400,
      limitingName: 'Bubble Sort',
      requireIntegers: false,
      maxRange: undefined,
    });
    expect(computeStrictestLimits([MERGE_SORT, COUNTING_SORT])).toEqual({
      maxSize: 2000,
      limitingName: 'default',
      requireIntegers: true,
      maxRange: 1000,
    });
  });

  it('excludes truncated, generating, and errored panels from finish ranks and handles ties', () => {
    const ranks = computeFinishRanks([
      { id: 'quick', totalTicks: 120, recordingStatus: 'truncated' },
      { id: 'merge', totalTicks: 200, recordingStatus: 'complete' },
      { id: 'heap', totalTicks: 200, recordingStatus: 'complete' },
      { id: 'bubble', totalTicks: 900, recordingStatus: 'complete' },
      { id: 'ins', totalTicks: 50, recordingStatus: 'generating' },
      { id: 'cnt', totalTicks: 10, recordingStatus: 'error' },
    ]);

    expect(ranks.has('quick')).toBe(false);
    expect(ranks.has('ins')).toBe(false);
    expect(ranks.has('cnt')).toBe(false);
    expect(ranks.get('merge')).toBe(1);
    expect(ranks.get('heap')).toBe(1);
    expect(ranks.get('bubble')).toBe(3);
  });

  it('preserves strict input isolation across all 7 registered algorithms on a frozen array', () => {
    const frozen = Object.freeze([42, -5, 19, 0, 19, 7, -12, 3]);
    const snapshot = [...frozen];

    for (const algo of listSortingAlgorithms()) {
      const opts = algo.meta.hasPivotSelect ? { pivotStrategy: 'random' as const } : undefined;
      expect(() => algo.plain(frozen, opts)).not.toThrow();
      const out = algo.plain(frozen, opts);
      expect(out).toEqual([...snapshot].sort((a, b) => a - b));
      expect(frozen).toEqual(snapshot);

      const gen = algo.run(frozen, createSeededRng(7), opts);
      for (const _ev of gen) {
        void _ev;
      }
      expect(frozen).toEqual(snapshot);
    }
  });

  it('computes benchmark spread stats, deterministic checksum, and readable durations', () => {
    const stats = computeSpreadStats([10, 2, 4, 8, 6]);
    expect(stats).toEqual({ min: 2, p25: 4, median: 6, p75: 8, max: 10, iqr: 4 });
    expect(computeArrayChecksum([1, 2, 3])).toBe(computeArrayChecksum([1, 2, 3]));
    expect(computeArrayChecksum([1, 2, 3])).not.toBe(computeArrayChecksum([1, 2, 4]));
    expect(formatDurationMs(0.0004)).toMatch(/ns$/);
    expect(formatDurationMs(0.25)).toMatch(/µs$/);
    expect(formatDurationMs(4.2)).toBe('4.20 ms');
  });
});
