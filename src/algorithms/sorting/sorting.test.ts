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
import { listSortingAlgorithms } from '@/algorithms/registry';
import { generateSortingInput } from './generators';
import { QUICK_SORT } from './quick';
import { COUNTING_SORT } from './counting';
import { MERGE_SORT } from './merge';
import { HEAP_SORT } from './heap';
import { SELECTION_SORT } from './selection';
import { INSERTION_SORT } from './insertion';
import type { PivotStrategy, SortingAlgorithmDefinition } from './types';

function runAndVerify(
  algo: SortingAlgorithmDefinition,
  input: readonly number[],
  seed: number,
  options?: { pivotStrategy?: PivotStrategy },
): { events: ExecEvent[]; finalValues: number[] } {
  const inputCopy = [...input];
  const initial = algo.createInitialWorld(inputCopy, options);
  const world = createWorld();
  restoreWorldFromSnapshot(world, initial);

  const rng = createSeededRng(seed);
  const events: ExecEvent[] = [];
  for (const event of algo.run(inputCopy, rng, options)) {
    applyEvent(world, event);
    events.push(event);
  }

  expect(inputCopy).toEqual([...input]); // input never mutated
  const finalValues = (world.arrays.get('main')?.items ?? []).map((it) => Number(it.value));

  // Verify every emitted anchor exists in source.ts and note formats cleanly
  const parsed = parseSourceAnchors(algo.source);
  for (const ev of events) {
    expect(parsed.anchors[ev.line], `${algo.meta.id}: missing anchor "${ev.line}"`).toBeDefined();
    expect(algo.meta.formatNote(ev.note).length).toBeGreaterThan(0);
  }

  // Verify exact full rewind back to initial World
  const live = createWorld();
  restoreWorldFromSnapshot(live, initial);
  const trace = createTrace(initial, events.length);
  appendEvents(trace, events);
  seekTo(live, trace, events.length);
  seekTo(live, trace, 0);
  expect(worldEquals(initial, live), `${algo.meta.id}: rewind mismatch`).toBe(true);

  return { events, finalValues };
}

describe('sorting suite (all 7 registered algorithms)', () => {
  const all = listSortingAlgorithms();

  it('registers all 7 sorting modules with exact limits and unique source anchors', () => {
    expect(all.map((a) => a.meta.id)).toEqual([
      'bubble-sort',
      'selection-sort',
      'insertion-sort',
      'merge-sort',
      'quick-sort',
      'heap-sort',
      'counting-sort',
    ]);
    for (const algo of all) {
      const parsed = parseSourceAnchors(algo.source);
      expect(Object.keys(parsed.anchors).length).toBeGreaterThan(3);
      expect(parsed.code).not.toContain('//@');
    }
  });

  it('matches reference sort on edge inputs, negatives, duplicates, and checks determinism', () => {
    const edgeInputs: number[][] = [
      [],
      [42],
      [1, 2, 3, 4, 5, 6],
      [6, 5, 4, 3, 2, 1],
      [-10, 5, -10, 0, 3, 5, -2, 0],
      [7, 7, 7, 7, 7],
    ];

    for (const algo of all) {
      const optionsList = algo.meta.hasPivotSelect
        ? ([{ pivotStrategy: 'random' }, { pivotStrategy: 'last' }, { pivotStrategy: 'median-of-three' }] as const)
        : ([undefined] as const);

      for (const options of optionsList) {
        for (const input of edgeInputs) {
          const expected = [...input].sort((a, b) => a - b);
          expect(algo.plain(input, options)).toEqual(expected);

          const runA = runAndVerify(algo, input, 1337, options);
          const runB = runAndVerify(algo, input, 1337, options);
          expect(runA.finalValues).toEqual(expected);
          expect(runA.events).toEqual(runB.events);
        }
      }
    }
  });

  it('property test: run and plain match reference sort across random integer arrays', async () => {
    for (const algo of all) {
      await fc.assert(
        fc.property(
          fc.array(fc.integer({ min: -250, max: 250 }), { minLength: 0, maxLength: 30 }),
          (arr) => {
            const expected = [...arr].sort((a, b) => a - b);
            const opts = algo.meta.hasPivotSelect ? { pivotStrategy: 'median-of-three' as const } : undefined;
            expect(algo.plain(arr, opts)).toEqual(expected);
            const { finalValues } = runAndVerify(algo, arr, 42, opts);
            expect(finalValues).toEqual(expected);
          },
        ),
        { numRuns: 25 },
      );
    }
  });

  it('enforces Counting Sort integer and range ≤ 1,000 rules', () => {
    expect(() => COUNTING_SORT.createInitialWorld([1, 2.5, 3])).toThrow(/integer/i);
    expect(() => COUNTING_SORT.createInitialWorld([0, 1001])).toThrow(/range/i);
    const valid = COUNTING_SORT.plain([-500, 500, 0, -500]);
    expect(valid).toEqual([-500, -500, 0, 500]);
  });

  it('respects max input size caps under the 200,000-event ceiling (and truncates Quick last-pivot sorted)', () => {
    // Selection & Insertion n = 400 reversed
    const rev400 = generateSortingInput('reversed', 400, 1);
    const selCount = countEvents(SELECTION_SORT, rev400, 1);
    const insCount = countEvents(INSERTION_SORT, rev400, 1);
    expect(selCount.count).toBeLessThan(MAX_TRACE_EVENTS);
    expect(insCount.count).toBeLessThan(MAX_TRACE_EVENTS);
    expect(selCount.sorted).toEqual([...rev400].sort((a, b) => a - b));
    expect(insCount.sorted).toEqual([...rev400].sort((a, b) => a - b));

    // Merge, Heap, Counting, Quick (median-of-three / random) at n = 2,000
    const rand2000 = generateSortingInput('random', 2000, 99);
    const expected2000 = [...rand2000].sort((a, b) => a - b);

    const mergeRes = countEvents(MERGE_SORT, rand2000, 99);
    expect(mergeRes.count).toBeLessThan(MAX_TRACE_EVENTS);
    expect(mergeRes.sorted).toEqual(expected2000);

    const heapRes = countEvents(HEAP_SORT, rand2000, 99);
    expect(heapRes.count).toBeLessThan(MAX_TRACE_EVENTS);
    expect(heapRes.sorted).toEqual(expected2000);

    const quickMed = countEvents(QUICK_SORT, rand2000, 99, { pivotStrategy: 'median-of-three' });
    expect(quickMed.count).toBeLessThan(MAX_TRACE_EVENTS);
    expect(quickMed.sorted).toEqual(expected2000);

    const quickRand = countEvents(QUICK_SORT, rand2000, 99, { pivotStrategy: 'random' });
    expect(quickRand.count).toBeLessThan(MAX_TRACE_EVENTS);
    expect(quickRand.sorted).toEqual(expected2000);

    const countingRes = countEvents(COUNTING_SORT, rand2000, 99);
    expect(countingRes.count).toBeLessThan(MAX_TRACE_EVENTS);
    expect(countingRes.sorted).toEqual(expected2000);

    // Quick Sort last-element pivot on sorted n = 2,000 must hit the 200,000-event cap.
    const sorted2000 = Array.from({ length: 2000 }, (_, i) => i + 1);
    const gen = QUICK_SORT.run(sorted2000, createSeededRng(1), { pivotStrategy: 'last' });
    let seen = 0;
    let truncated = false;
    for (const _ev of gen) {
      void _ev;
      seen += 1;
      if (seen >= MAX_TRACE_EVENTS) {
        truncated = true;
        break;
      }
    }
    expect(truncated).toBe(true);
  }, 60_000);
});

function countEvents(
  algo: SortingAlgorithmDefinition,
  input: readonly number[],
  seed: number,
  options?: { pivotStrategy?: PivotStrategy },
): { count: number; sorted: number[] } {
  const initial = algo.createInitialWorld(input, options);
  const world = createWorld();
  restoreWorldFromSnapshot(world, initial);
  const rng = createSeededRng(seed);
  let count = 0;
  for (const ev of algo.run(input, rng, options)) {
    applyEvent(world, ev);
    count += 1;
    if (count > MAX_TRACE_EVENTS) break;
  }
  const sorted = (world.arrays.get('main')?.items ?? []).map((it) => Number(it.value));
  return { count, sorted };
}
