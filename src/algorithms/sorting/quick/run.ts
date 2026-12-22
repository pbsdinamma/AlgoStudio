import {
  createWorld,
  randomInt,
  snapshotWorld,
  type ExecEvent,
  type Op,
  type Rng,
  type WorldSnapshot,
} from '@/core';
import { SortingTraceBuilder } from '../traceBuilder';
import type { PivotStrategy, SortingRunOptions } from '../types';

const ARR_ID = 'main';

export function createQuickSortInitialWorld(input: readonly number[]): WorldSnapshot {
  return snapshotWorld(
    createWorld({
      arrays: [
        {
          id: ARR_ID,
          label: 'arr',
          role: 'main',
          items: input.map((value, idx) => ({ id: `i${idx}`, value })),
        },
      ],
    }),
  );
}

function choosePivotIndex(
  arr: readonly number[],
  lo: number,
  hi: number,
  strategy: PivotStrategy,
  rng: Rng,
): number {
  if (strategy === 'random') {
    return randomInt(rng, lo, hi);
  }
  if (strategy === 'median-of-three' && hi - lo >= 2) {
    const mid = (lo + hi) >> 1;
    const a = arr[lo] ?? 0;
    const b = arr[mid] ?? 0;
    const c = arr[hi] ?? 0;
    if ((a <= b && b <= c) || (c <= b && b <= a)) return mid;
    if ((b <= a && a <= c) || (c <= a && a <= b)) return lo;
    return hi;
  }
  return hi;
}

/**
 * Iterative Lomuto Quick Sort (prevents JS call-stack overflow on n = 2,000
 * worst-case sorted input with last-element pivot while emitting frames).
 */
export function* runQuickSort(
  input: readonly number[],
  rng: Rng,
  options?: SortingRunOptions,
): Generator<ExecEvent, void, void> {
  const arr = [...input];
  const n = arr.length;
  const strategy: PivotStrategy = options?.pivotStrategy ?? 'random';
  const b = new SortingTraceBuilder();

  if (n === 0) {
    yield { line: 'done', note: { key: 'empty', args: {} }, ops: [] };
    return;
  }
  if (n === 1) {
    const ops: Op[] = [];
    b.setMark(ops, ARR_ID, 0, 'sorted', true);
    b.setMark(ops, ARR_ID, 0, 'done', true);
    yield { line: 'done', note: { key: 'single', args: { v: arr[0] ?? 0 } }, ops };
    return;
  }

  let frameSeq = 0;
  const stack: Array<{ lo: number; hi: number; frame: { id: string; label: string; args: Record<string, number> } }> = [
    { lo: 0, hi: n - 1, frame: { id: `q:${frameSeq++}`, label: 'quickSort', args: { lo: 0, hi: n - 1 } } },
  ];

  while (stack.length > 0) {
    const task = stack.pop();
    if (!task) continue;
    const { lo, hi, frame } = task;

    if (lo > hi) continue;
    if (lo === hi) {
      const ops: Op[] = [];
      b.clearAllMarksForFlag(ops, ARR_ID, 'compare');
      b.clearAllMarksForFlag(ops, ARR_ID, 'swap');
      b.clearAllMarksForFlag(ops, ARR_ID, 'pivot');
      b.setMark(ops, ARR_ID, lo, 'sorted', true);
      b.setMark(ops, ARR_ID, lo, 'done', true);
      yield { line: 'base', note: { key: 'base', args: { lo, hi } }, ops };
      continue;
    }

    const pIdx = choosePivotIndex(arr, lo, hi, strategy, rng);
    const pivotVal = arr[pIdx] ?? 0;

    {
      const ops: Op[] = [{ t: 'frame.push', frame }];
      b.clearAllMarksForFlag(ops, ARR_ID, 'compare');
      b.clearAllMarksForFlag(ops, ARR_ID, 'swap');
      b.clearAllMarksForFlag(ops, ARR_ID, 'pivot');
      b.setVar(ops, 'strategy', strategy);
      b.setVar(ops, 'lo', lo);
      b.setVar(ops, 'hi', hi);
      b.setVar(ops, 'pivot', pivotVal);
      b.setMark(ops, ARR_ID, pIdx, 'pivot', true);
      yield {
        line: 'choosePivot',
        note: { key: 'choosePivot', args: { lo, hi, p: pIdx, pivot: pivotVal, strategy } },
        ops,
      };
    }

    if (pIdx !== hi) {
      const hiVal = arr[hi] ?? 0;
      arr[pIdx] = hiVal;
      arr[hi] = pivotVal;
      const ops: Op[] = [{ t: 'arr.swap', arr: ARR_ID, i: pIdx, j: hi }];
      b.setMark(ops, ARR_ID, pIdx, 'pivot', false);
      b.setMark(ops, ARR_ID, hi, 'pivot', true);
      yield {
        line: 'movePivot',
        note: { key: 'movePivot', args: { p: pIdx, hi, pivot: pivotVal } },
        ops,
      };
    }

    let i = lo - 1;
    for (let j = lo; j < hi; j++) {
      const val = arr[j] ?? 0;
      const result: -1 | 0 | 1 = val < pivotVal ? -1 : val > pivotVal ? 1 : 0;
      const le = result <= 0;

      const cmpOps: Op[] = [];
      b.clearAllMarksForFlag(cmpOps, ARR_ID, 'compare');
      b.clearAllMarksForFlag(cmpOps, ARR_ID, 'swap');
      b.setVar(cmpOps, 'i', i);
      b.setVar(cmpOps, 'j', j);
      b.setMark(cmpOps, ARR_ID, j, 'compare', true);
      b.setMark(cmpOps, ARR_ID, hi, 'compare', true);
      cmpOps.push({ t: 'compare', a: { arr: ARR_ID, i: j }, b: { arr: ARR_ID, i: hi }, result });
      yield {
        line: 'compare',
        note: { key: 'compare', args: { j, val, pivot: pivotVal, le, nextI: le ? i + 1 : i } },
        ops: cmpOps,
      };

      if (le) {
        i += 1;
        if (i !== j) {
          const left = arr[i] ?? 0;
          arr[i] = val;
          arr[j] = left;
          const swapOps: Op[] = [];
          b.clearAllMarksForFlag(swapOps, ARR_ID, 'compare');
          b.setVar(swapOps, 'i', i);
          swapOps.push({ t: 'arr.swap', arr: ARR_ID, i, j });
          b.setMark(swapOps, ARR_ID, i, 'swap', true);
          b.setMark(swapOps, ARR_ID, j, 'swap', true);
          yield {
            line: 'swap',
            note: { key: 'swap', args: { i, j, left, right: val } },
            ops: swapOps,
          };
        }
      }
    }

    const pos = i + 1;
    const placeOps: Op[] = [];
    b.clearAllMarksForFlag(placeOps, ARR_ID, 'compare');
    b.clearAllMarksForFlag(placeOps, ARR_ID, 'swap');
    b.setMark(placeOps, ARR_ID, hi, 'pivot', false);
    if (pos !== hi) {
      const displaced = arr[pos] ?? 0;
      arr[pos] = pivotVal;
      arr[hi] = displaced;
      placeOps.push({ t: 'arr.swap', arr: ARR_ID, i: pos, j: hi });
      b.setMark(placeOps, ARR_ID, pos, 'swap', true);
      b.setMark(placeOps, ARR_ID, hi, 'swap', true);
    }
    b.setMark(placeOps, ARR_ID, pos, 'sorted', true);
    b.setMark(placeOps, ARR_ID, pos, 'done', true);
    b.setVar(placeOps, 'i', i);
    placeOps.push({ t: 'frame.pop', frame });
    yield {
      line: 'placePivot',
      note: { key: 'placePivot', args: { pos, pivot: pivotVal } },
      ops: placeOps,
    };

    // Push larger partition first to keep explicit stack depth logarithmic on average.
    const leftSize = pos - 1 - lo;
    const rightSize = hi - (pos + 1);
    const pushLeft = () => {
      if (lo <= pos - 1) {
        stack.push({
          lo,
          hi: pos - 1,
          frame: { id: `q:${frameSeq++}`, label: 'quickSort', args: { lo, hi: pos - 1 } },
        });
      }
    };
    const pushRight = () => {
      if (pos + 1 <= hi) {
        stack.push({
          lo: pos + 1,
          hi,
          frame: { id: `q:${frameSeq++}`, label: 'quickSort', args: { lo: pos + 1, hi } },
        });
      }
    };
    if (leftSize > rightSize) {
      pushLeft();
      pushRight();
    } else {
      pushRight();
      pushLeft();
    }
  }

  const finalOps: Op[] = [];
  b.clearAllMarksForFlag(finalOps, ARR_ID, 'compare');
  b.clearAllMarksForFlag(finalOps, ARR_ID, 'swap');
  b.clearAllMarksForFlag(finalOps, ARR_ID, 'pivot');
  for (let i = 0; i < n; i++) {
    b.setMark(finalOps, ARR_ID, i, 'sorted', true);
    b.setMark(finalOps, ARR_ID, i, 'done', true);
  }
  yield { line: 'done', note: { key: 'done', args: { n } }, ops: finalOps };
}
