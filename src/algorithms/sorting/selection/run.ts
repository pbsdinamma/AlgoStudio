import { createWorld, snapshotWorld, type ExecEvent, type Op, type Rng, type WorldSnapshot } from '@/core';
import { SortingTraceBuilder } from '../traceBuilder';

const ARR_ID = 'main';

export function createSelectionSortInitialWorld(input: readonly number[]): WorldSnapshot {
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

export function* runSelectionSort(
  input: readonly number[],
  _rng: Rng,
): Generator<ExecEvent, void, void> {
  void _rng;
  const arr = [...input];
  const n = arr.length;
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

  {
    const ops: Op[] = [];
    b.setVar(ops, 'n', n);
    yield { line: 'init', note: { key: 'init', args: { n } }, ops };
  }

  for (let i = 0; i < n - 1; i++) {
    let minIdx = i;
    {
      const ops: Op[] = [];
      b.clearAllMarksForFlag(ops, ARR_ID, 'compare');
      b.clearAllMarksForFlag(ops, ARR_ID, 'swap');
      b.clearAllMarksForFlag(ops, ARR_ID, 'min');
      b.setVar(ops, 'i', i);
      b.setVar(ops, 'minIdx', minIdx);
      b.setMark(ops, ARR_ID, minIdx, 'min', true);
      yield {
        line: 'setMin',
        note: { key: 'setMin', args: { i, v: arr[i] ?? 0 } },
        ops,
      };
    }

    for (let j = i + 1; j < n; j++) {
      const val = arr[j] ?? 0;
      const minVal = arr[minIdx] ?? 0;
      const result: -1 | 0 | 1 = val < minVal ? -1 : val > minVal ? 1 : 0;

      const ops: Op[] = [];
      b.clearAllMarksForFlag(ops, ARR_ID, 'compare');
      b.setVar(ops, 'j', j);
      b.setMark(ops, ARR_ID, j, 'compare', true);
      b.setMark(ops, ARR_ID, minIdx, 'compare', true);
      ops.push({ t: 'compare', a: { arr: ARR_ID, i: j }, b: { arr: ARR_ID, i: minIdx }, result });

      const prevMin = minIdx;
      if (result === -1) {
        b.setMark(ops, ARR_ID, prevMin, 'min', false);
        minIdx = j;
        b.setMark(ops, ARR_ID, minIdx, 'min', true);
        b.setVar(ops, 'minIdx', minIdx);
      }

      yield {
        line: result === -1 ? 'updateMin' : 'compare',
        note: { key: 'compare', args: { j, val, minIdx: prevMin, minVal, result } },
        ops,
      };
    }

    if (minIdx !== i) {
      const left = arr[i] ?? 0;
      const right = arr[minIdx] ?? 0;
      arr[i] = right;
      arr[minIdx] = left;
      const ops: Op[] = [];
      b.clearAllMarksForFlag(ops, ARR_ID, 'compare');
      ops.push({ t: 'arr.swap', arr: ARR_ID, i, j: minIdx });
      b.setMark(ops, ARR_ID, minIdx, 'min', false);
      b.setMark(ops, ARR_ID, i, 'swap', true);
      b.setMark(ops, ARR_ID, minIdx, 'swap', true);
      yield {
        line: 'swap',
        note: { key: 'swap', args: { i, minIdx, left, right } },
        ops,
      };
    }

    {
      const ops: Op[] = [];
      b.clearAllMarksForFlag(ops, ARR_ID, 'compare');
      b.clearAllMarksForFlag(ops, ARR_ID, 'swap');
      b.clearAllMarksForFlag(ops, ARR_ID, 'min');
      b.setMark(ops, ARR_ID, i, 'sorted', true);
      b.setMark(ops, ARR_ID, i, 'done', true);
      yield {
        line: 'markSorted',
        note: { key: 'markSorted', args: { i, v: arr[i] ?? 0 } },
        ops,
      };
    }
  }

  const finalOps: Op[] = [];
  b.clearAllMarksForFlag(finalOps, ARR_ID, 'compare');
  b.clearAllMarksForFlag(finalOps, ARR_ID, 'swap');
  b.clearAllMarksForFlag(finalOps, ARR_ID, 'min');
  b.setMark(finalOps, ARR_ID, n - 1, 'sorted', true);
  b.setMark(finalOps, ARR_ID, n - 1, 'done', true);
  yield { line: 'done', note: { key: 'done', args: { n } }, ops: finalOps };
}
