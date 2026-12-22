import { createWorld, snapshotWorld, type ExecEvent, type Op, type Rng, type Value, type WorldSnapshot } from '@/core';
import { SortingTraceBuilder } from '../traceBuilder';
import { validateCountingInput } from './plain';

const MAIN_ID = 'main';
const COUNT_ID = 'count';
const OUTPUT_ID = 'output';

export function createCountingSortInitialWorld(input: readonly number[]): WorldSnapshot {
  const { range } = input.length > 0 ? validateCountingInput(input) : { range: 0 };
  const bucketCount = input.length > 0 ? range + 1 : 0;

  return snapshotWorld(
    createWorld({
      arrays: [
        {
          id: MAIN_ID,
          label: 'arr',
          role: 'main',
          items: input.map((value, idx) => ({ id: `i${idx}`, value })),
        },
        {
          id: COUNT_ID,
          label: 'count',
          role: 'count',
          items: Array.from({ length: bucketCount }, (_, idx) => ({ id: `c${idx}`, value: 0 })),
        },
        {
          id: OUTPUT_ID,
          label: 'output',
          role: 'output',
          items: input.map((_, idx) => ({ id: `o${idx}`, value: null })),
        },
      ],
    }),
  );
}

export function* runCountingSort(
  input: readonly number[],
  _rng: Rng,
): Generator<ExecEvent, void, void> {
  void _rng;
  const arr = [...input];
  const n = arr.length;
  const b = new SortingTraceBuilder();

  if (n === 0) {
    yield { line: 'base', note: { key: 'empty', args: {} }, ops: [] };
    return;
  }

  const { min, max, range } = validateCountingInput(arr);

  if (n === 1) {
    const ops: Op[] = [];
    b.setVar(ops, 'min', min);
    b.setVar(ops, 'max', max);
    b.setMark(ops, MAIN_ID, 0, 'sorted', true);
    b.setMark(ops, MAIN_ID, 0, 'done', true);
    yield { line: 'base', note: { key: 'single', args: { v: arr[0] ?? 0 } }, ops };
    return;
  }

  const k = range + 1;
  const count = new Array<number>(k).fill(0);
  const output: Value[] = new Array<Value>(n).fill(null);

  {
    const ops: Op[] = [];
    b.setVar(ops, 'n', n);
    b.setVar(ops, 'min', min);
    b.setVar(ops, 'max', max);
    b.setVar(ops, 'range', range);
    b.setVar(ops, 'phase', 'count');
    yield {
      line: 'bounds',
      note: { key: 'bounds', args: { min, max, range, buckets: k } },
      ops,
    };
  }

  // Frequency count pass
  for (let i = 0; i < n; i++) {
    const val = arr[i] ?? 0;
    const bucket = val - min;
    const prev = count[bucket] ?? 0;
    const next = prev + 1;
    count[bucket] = next;

    const ops: Op[] = [];
    b.clearAllMarksForFlag(ops, MAIN_ID, 'active');
    b.clearAllMarksForFlag(ops, COUNT_ID, 'write');
    b.setVar(ops, 'i', i);
    b.setMark(ops, MAIN_ID, i, 'active', true);
    ops.push({ t: 'arr.write', arr: COUNT_ID, i: bucket, prev, next });
    b.setMark(ops, COUNT_ID, bucket, 'write', true);
    yield {
      line: 'count',
      note: { key: 'count', args: { i, val, bucket, next } },
      ops,
    };
  }

  // Prefix sum pass
  if (k > 1) {
    for (let idx = 1; idx < k; idx++) {
      const prev = count[idx] ?? 0;
      const prevBucket = count[idx - 1] ?? 0;
      const next = prev + prevBucket;
      count[idx] = next;
      const pOps: Op[] = [];
      if (idx === 1) {
        b.clearAllMarksForFlag(pOps, MAIN_ID, 'active');
        b.clearAllMarksForFlag(pOps, COUNT_ID, 'write');
        b.setVar(pOps, 'phase', 'prefix');
      }
      b.clearAllMarksForFlag(pOps, COUNT_ID, 'write');
      b.setVar(pOps, 'k', idx);
      pOps.push({ t: 'arr.write', arr: COUNT_ID, i: idx, prev, next });
      b.setMark(pOps, COUNT_ID, idx, 'write', true);
      yield {
        line: 'prefix',
        note: { key: 'prefix', args: { k: idx, prev, prevBucket, next } },
        ops: pOps,
      };
    }
  }

  // Right-to-left stable placement into output
  {
    const setupOps: Op[] = [];
    b.clearAllMarksForFlag(setupOps, COUNT_ID, 'write');
    b.setVar(setupOps, 'phase', 'place');
    for (let i = n - 1; i >= 0; i--) {
      const val = arr[i] ?? 0;
      const bucket = val - min;
      const prevCount = count[bucket] ?? 0;
      const pos = prevCount - 1;
      count[bucket] = pos;
      const prevOut = output[pos] ?? null;
      output[pos] = val;

      const ops: Op[] = i === n - 1 ? [...setupOps] : [];
      b.clearAllMarksForFlag(ops, MAIN_ID, 'active');
      b.clearAllMarksForFlag(ops, COUNT_ID, 'write');
      b.clearAllMarksForFlag(ops, OUTPUT_ID, 'write');
      b.setVar(ops, 'i', i);
      b.setMark(ops, MAIN_ID, i, 'active', true);
      ops.push({ t: 'arr.write', arr: COUNT_ID, i: bucket, prev: prevCount, next: pos });
      b.setMark(ops, COUNT_ID, bucket, 'write', true);
      ops.push({ t: 'arr.write', arr: OUTPUT_ID, i: pos, prev: prevOut, next: val });
      b.setMark(ops, OUTPUT_ID, pos, 'write', true);
      yield {
        line: 'place',
        note: { key: 'place', args: { i, val, bucket, pos } },
        ops,
      };
    }
  }

  // Copy output back into main array
  for (let i = 0; i < n; i++) {
    const prevMain = arr[i] ?? 0;
    const val = Number(output[i] ?? 0);
    arr[i] = val;

    const ops: Op[] = [];
    if (i === 0) {
      b.clearAllMarksForFlag(ops, MAIN_ID, 'active');
      b.clearAllMarksForFlag(ops, COUNT_ID, 'write');
      b.setVar(ops, 'phase', 'copy-back');
    }
    b.clearAllMarksForFlag(ops, OUTPUT_ID, 'write');
    b.clearAllMarksForFlag(ops, MAIN_ID, 'write');
    b.setVar(ops, 'i', i);
    ops.push({ t: 'arr.write', arr: MAIN_ID, i, prev: prevMain, next: val });
    b.setMark(ops, MAIN_ID, i, 'write', true);
    b.setMark(ops, MAIN_ID, i, 'sorted', true);
    b.setMark(ops, MAIN_ID, i, 'done', true);
    yield {
      line: 'copyBack',
      note: { key: 'copyBack', args: { i, val } },
      ops,
    };
  }

  const finalOps: Op[] = [];
  b.clearAllMarksForFlag(finalOps, MAIN_ID, 'write');
  b.clearAllMarksForFlag(finalOps, OUTPUT_ID, 'write');
  yield { line: 'done', note: { key: 'done', args: { n } }, ops: finalOps };
}
