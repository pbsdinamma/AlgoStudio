import { createWorld, snapshotWorld, type ExecEvent, type Op, type Rng, type WorldSnapshot } from '@/core';
import { SortingTraceBuilder } from '../traceBuilder';

const ARR_ID = 'main';

export function createInsertionSortInitialWorld(input: readonly number[]): WorldSnapshot {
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

export function* runInsertionSort(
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
    b.setMark(ops, ARR_ID, 0, 'sorted', true);
    yield { line: 'init', note: { key: 'init', args: { n } }, ops };
  }

  for (let i = 1; i < n; i++) {
    const key = arr[i] ?? 0;
    let j = i - 1;

    {
      const ops: Op[] = [];
      b.clearAllMarksForFlag(ops, ARR_ID, 'compare');
      b.clearAllMarksForFlag(ops, ARR_ID, 'write');
      b.clearAllMarksForFlag(ops, ARR_ID, 'active');
      b.setVar(ops, 'i', i);
      b.setVar(ops, 'key', key);
      b.setVar(ops, 'j', j);
      b.setMark(ops, ARR_ID, i, 'active', true);
      yield {
        line: 'pickKey',
        note: { key: 'pickKey', args: { i, key, prefixEnd: i - 1 } },
        ops,
      };
    }

    while (j >= 0) {
      const val = arr[j] ?? 0;
      const result: -1 | 0 | 1 = val > key ? 1 : val < key ? -1 : 0;

      const cmpOps: Op[] = [];
      b.clearAllMarksForFlag(cmpOps, ARR_ID, 'compare');
      b.clearAllMarksForFlag(cmpOps, ARR_ID, 'write');
      b.setVar(cmpOps, 'j', j);
      b.setMark(cmpOps, ARR_ID, j, 'compare', true);
      cmpOps.push({ t: 'compare', a: { arr: ARR_ID, i: j }, b: { literal: key }, result });

      yield {
        line: 'compare',
        note: { key: 'compare', args: { j, val, key, result } },
        ops: cmpOps,
      };

      if (result !== 1) {
        break;
      }

      const prevDest = arr[j + 1] ?? 0;
      arr[j + 1] = val;
      const shiftOps: Op[] = [];
      b.clearAllMarksForFlag(shiftOps, ARR_ID, 'compare');
      shiftOps.push({ t: 'arr.write', arr: ARR_ID, i: j + 1, prev: prevDest, next: val });
      b.setMark(shiftOps, ARR_ID, j + 1, 'write', true);
      yield {
        line: 'shift',
        note: { key: 'shift', args: { j, to: j + 1, val } },
        ops: shiftOps,
      };

      j -= 1;
    }

    const insertIdx = j + 1;
    const prevAtInsert = arr[insertIdx] ?? 0;
    arr[insertIdx] = key;
    const insOps: Op[] = [];
    b.clearAllMarksForFlag(insOps, ARR_ID, 'compare');
    b.clearAllMarksForFlag(insOps, ARR_ID, 'write');
    b.clearAllMarksForFlag(insOps, ARR_ID, 'active');
    if (prevAtInsert !== key || insertIdx !== i) {
      insOps.push({ t: 'arr.write', arr: ARR_ID, i: insertIdx, prev: prevAtInsert, next: key });
      b.setMark(insOps, ARR_ID, insertIdx, 'write', true);
    }
    b.setMark(insOps, ARR_ID, i, 'sorted', true);
    b.setVar(insOps, 'j', j);
    yield {
      line: 'insertKey',
      note: { key: 'insertKey', args: { idx: insertIdx, key } },
      ops: insOps,
    };
  }

  const finalOps: Op[] = [];
  b.clearAllMarksForFlag(finalOps, ARR_ID, 'compare');
  b.clearAllMarksForFlag(finalOps, ARR_ID, 'write');
  b.clearAllMarksForFlag(finalOps, ARR_ID, 'active');
  for (let i = 0; i < n; i++) {
    b.setMark(finalOps, ARR_ID, i, 'done', true);
    b.setMark(finalOps, ARR_ID, i, 'sorted', true);
  }
  yield { line: 'done', note: { key: 'done', args: { n } }, ops: finalOps };
}
