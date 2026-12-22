import { createWorld, snapshotWorld, type ExecEvent, type Op, type Rng, type Value, type WorldSnapshot } from '@/core';
import { SortingTraceBuilder } from '../traceBuilder';

const MAIN_ID = 'main';
const AUX_ID = 'aux';

export function createMergeSortInitialWorld(input: readonly number[]): WorldSnapshot {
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
          id: AUX_ID,
          label: 'aux',
          role: 'aux',
          items: input.map((_, idx) => ({ id: `a${idx}`, value: null })),
        },
      ],
    }),
  );
}

export function* runMergeSort(
  input: readonly number[],
  _rng: Rng,
): Generator<ExecEvent, void, void> {
  void _rng;
  const arr = [...input];
  const n = arr.length;
  const aux: Value[] = new Array<Value>(n).fill(null);
  const b = new SortingTraceBuilder();

  if (n === 0) {
    yield { line: 'done', note: { key: 'empty', args: {} }, ops: [] };
    return;
  }
  if (n === 1) {
    const ops: Op[] = [];
    b.setMark(ops, MAIN_ID, 0, 'sorted', true);
    b.setMark(ops, MAIN_ID, 0, 'done', true);
    yield { line: 'done', note: { key: 'single', args: { v: arr[0] ?? 0 } }, ops };
    return;
  }

  {
    const ops: Op[] = [];
    b.setVar(ops, 'n', n);
    yield { line: 'init', note: { key: 'init', args: { n } }, ops };
  }

  let frameSeq = 0;

  function* sort(lo: number, hi: number): Generator<ExecEvent, void, void> {
    if (lo >= hi) {
      return;
    }
    const mid = (lo + hi) >> 1;
    const frame = { id: `m:${frameSeq++}`, label: 'sort', args: { lo, mid, hi } };

    {
      const ops: Op[] = [{ t: 'frame.push', frame }];
      b.clearAllMarksForFlag(ops, MAIN_ID, 'compare');
      b.clearAllMarksForFlag(ops, MAIN_ID, 'write');
      b.clearAllMarksForFlag(ops, AUX_ID, 'write');
      b.setVar(ops, 'lo', lo);
      b.setVar(ops, 'mid', mid);
      b.setVar(ops, 'hi', hi);
      yield { line: 'split', note: { key: 'split', args: { lo, mid, hi } }, ops };
    }

    yield* sort(lo, mid);
    yield* sort(mid + 1, hi);

    let i = lo;
    let j = mid + 1;
    let k = lo;

    while (i <= mid && j <= hi) {
      const left = arr[i] ?? 0;
      const right = arr[j] ?? 0;
      const result: -1 | 0 | 1 = left < right ? -1 : left > right ? 1 : 0;

      const cmpOps: Op[] = [];
      b.clearAllMarksForFlag(cmpOps, MAIN_ID, 'compare');
      b.clearAllMarksForFlag(cmpOps, MAIN_ID, 'write');
      b.clearAllMarksForFlag(cmpOps, AUX_ID, 'write');
      b.setVar(cmpOps, 'lo', lo);
      b.setVar(cmpOps, 'mid', mid);
      b.setVar(cmpOps, 'hi', hi);
      b.setVar(cmpOps, 'i', i);
      b.setVar(cmpOps, 'j', j);
      b.setVar(cmpOps, 'k', k);
      b.setMark(cmpOps, MAIN_ID, i, 'compare', true);
      b.setMark(cmpOps, MAIN_ID, j, 'compare', true);
      cmpOps.push({
        t: 'compare',
        a: { arr: MAIN_ID, i },
        b: { arr: MAIN_ID, i: j },
        result,
      });
      yield { line: 'compare', note: { key: 'compare', args: { i, j, left, right } }, ops: cmpOps };

      const takeLeft = left <= right;
      const chosen = takeLeft ? left : right;
      const prevAux = aux[k] ?? null;
      aux[k] = chosen;

      const writeOps: Op[] = [];
      b.clearAllMarksForFlag(writeOps, MAIN_ID, 'compare');
      b.clearAllMarksForFlag(writeOps, AUX_ID, 'write');
      writeOps.push({ t: 'arr.write', arr: AUX_ID, i: k, prev: prevAux, next: chosen });
      b.setMark(writeOps, AUX_ID, k, 'write', true);
      yield {
        line: takeLeft ? 'writeAuxLeft' : 'writeAuxRight',
        note: { key: 'writeAux', args: { side: takeLeft ? 'left' : 'right', val: chosen, k } },
        ops: writeOps,
      };

      if (takeLeft) {
        i += 1;
      } else {
        j += 1;
      }
      k += 1;
    }

    while (i <= mid) {
      const val = arr[i] ?? 0;
      const prevAux = aux[k] ?? null;
      aux[k] = val;
      const ops: Op[] = [];
      b.clearAllMarksForFlag(ops, MAIN_ID, 'compare');
      b.clearAllMarksForFlag(ops, AUX_ID, 'write');
      ops.push({ t: 'arr.write', arr: AUX_ID, i: k, prev: prevAux, next: val });
      b.setMark(ops, AUX_ID, k, 'write', true);
      yield { line: 'drainLeft', note: { key: 'drain', args: { side: 'left', val, k } }, ops };
      i += 1;
      k += 1;
    }

    while (j <= hi) {
      const val = arr[j] ?? 0;
      const prevAux = aux[k] ?? null;
      aux[k] = val;
      const ops: Op[] = [];
      b.clearAllMarksForFlag(ops, MAIN_ID, 'compare');
      b.clearAllMarksForFlag(ops, AUX_ID, 'write');
      ops.push({ t: 'arr.write', arr: AUX_ID, i: k, prev: prevAux, next: val });
      b.setMark(ops, AUX_ID, k, 'write', true);
      yield { line: 'drainRight', note: { key: 'drain', args: { side: 'right', val, k } }, ops };
      j += 1;
      k += 1;
    }

    const isFinalMerge = lo === 0 && hi === n - 1;
    for (let p = lo; p <= hi; p++) {
      const prevMain = arr[p] ?? 0;
      const val = Number(aux[p] ?? 0);
      arr[p] = val;
      const ops: Op[] = [];
      b.clearAllMarksForFlag(ops, MAIN_ID, 'write');
      b.clearAllMarksForFlag(ops, AUX_ID, 'write');
      ops.push({ t: 'arr.write', arr: MAIN_ID, i: p, prev: prevMain, next: val });
      b.setMark(ops, MAIN_ID, p, 'write', true);
      if (isFinalMerge) {
        b.setMark(ops, MAIN_ID, p, 'sorted', true);
        b.setMark(ops, MAIN_ID, p, 'done', true);
      }
      if (p === hi) {
        ops.push({ t: 'frame.pop', frame });
      }
      yield { line: 'copyBack', note: { key: 'copyBack', args: { p, val } }, ops };
    }
  }

  yield* sort(0, n - 1);

  const finalOps: Op[] = [];
  b.clearAllMarksForFlag(finalOps, MAIN_ID, 'compare');
  b.clearAllMarksForFlag(finalOps, MAIN_ID, 'write');
  b.clearAllMarksForFlag(finalOps, AUX_ID, 'write');
  for (let i = 0; i < n; i++) {
    b.setMark(finalOps, MAIN_ID, i, 'sorted', true);
    b.setMark(finalOps, MAIN_ID, i, 'done', true);
  }
  yield { line: 'done', note: { key: 'done', args: { n } }, ops: finalOps };
}
