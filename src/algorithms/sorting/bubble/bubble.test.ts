import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  MAX_TRACE_EVENTS,
  appendEvents,
  applyEvent,
  createSeededRng,
  createTrace,
  createWorld,
  parseSourceAnchors,
  restoreWorldFromSnapshot,
  seekTo,
  worldEquals,
  type ExecEvent,
} from '@/core';
import {
  BUBBLE_SORT_META,
  BUBBLE_SORT_SOURCE,
  bubbleSortPlain,
  createBubbleSortInitialWorld,
  runBubbleSort,
} from './index';
import { generateSortingInput } from '../generators';

function executeAndCollect(input: readonly number[], seed = 42): {
  events: ExecEvent[];
  finalValues: number[];
  initial: ReturnType<typeof createBubbleSortInitialWorld>;
  endWorld: ReturnType<typeof createWorld>;
} {
  const copy = [...input];
  const initial = createBubbleSortInitialWorld(copy);
  const world = createWorld();
  restoreWorldFromSnapshot(world, initial);

  const rng = createSeededRng(seed);
  const events: ExecEvent[] = [];
  for (const event of runBubbleSort(copy, rng)) {
    applyEvent(world, event);
    events.push(event);
  }

  // Verify input was never mutated.
  expect(copy).toEqual([...input]);

  const finalValues = (world.arrays.get('main')?.items ?? []).map((item) => Number(item.value));
  return { events, finalValues, initial, endWorld: world };
}

describe('Bubble Sort algorithm module', () => {
  it('handles empty, single, duplicates, negatives, sorted, and reversed arrays accurately', () => {
    const cases: number[][] = [
      [],
      [7],
      [-5, 3, -5, 0, 2, -10, 2],
      [1, 2, 3, 4, 5],
      [5, 4, 3, 2, 1],
      [4, 4, 4, 4],
    ];

    const parsed = parseSourceAnchors(BUBBLE_SORT_SOURCE);

    for (const input of cases) {
      const expected = [...input].sort((a, b) => a - b);
      expect(bubbleSortPlain(input)).toEqual(expected);

      const { events, finalValues, initial } = executeAndCollect(input);
      expect(finalValues).toEqual(expected);

      // Every emitted anchor must exist in source.ts
      for (const ev of events) {
        expect(parsed.anchors[ev.line], `missing anchor "${ev.line}"`).toBeDefined();
        // Formatter must return a non-empty explanation string.
        expect(BUBBLE_SORT_META.formatNote(ev.note).length).toBeGreaterThan(0);
      }

      // Full rewind restores exact initial World.
      const live = createWorld();
      restoreWorldFromSnapshot(live, initial);
      const trace = createTrace(initial, events.length);
      appendEvents(trace, events);
      seekTo(live, trace, events.length);
      seekTo(live, trace, 0);
      expect(worldEquals(initial, live)).toBe(true);
    }
  });

  it('uses early exit on already-sorted input', () => {
    const input = generateSortingInput('random', 20, 99).sort((a, b) => a - b);
    const { events } = executeAndCollect(input);
    const hasEarlyExit = events.some((ev) => ev.line === 'earlyExit');
    expect(hasEarlyExit).toBe(true);
    // 1 init + 1 pass + 19 compares + 1 earlyExit + 1 done = 23 events
    expect(events.length).toBe(23);
  });

  it('completes worst-case n = 400 reversed strictly under the 200,000-event cap', () => {
    const input = generateSortingInput('reversed', 400, 1);
    const { events, finalValues } = executeAndCollect(input);
    expect(finalValues).toEqual([...input].sort((a, b) => a - b));
    expect(events.length).toBeLessThan(MAX_TRACE_EVENTS);
    // Reversed 400 has 79,800 compares + 79,800 swaps + outer pass bookkeeping (~160,400 events).
    expect(events.length).toBeGreaterThan(159_600);
    expect(events.length).toBeLessThan(162_000);
  });

  it('produces identical deterministic traces for identical input and seed', () => {
    const input = generateSortingInput('random', 30, 12345);
    const a = executeAndCollect(input, 777);
    const b = executeAndCollect(input, 777);
    expect(a.events).toEqual(b.events);
  });

  it('property test: run and plain match reference sort across random integer arrays', async () => {
    await fc.assert(
      fc.property(
        fc.array(fc.integer({ min: -500, max: 500 }), { minLength: 0, maxLength: 35 }),
        (arr) => {
          const ref = [...arr].sort((a, b) => a - b);
          expect(bubbleSortPlain(arr)).toEqual(ref);
          const { finalValues } = executeAndCollect(arr);
          expect(finalValues).toEqual(ref);
        },
      ),
      { numRuns: 50 },
    );
  });
});
