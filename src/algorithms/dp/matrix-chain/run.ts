import { MAX_DP_CELLS, type ExecEvent, type Op, type WorldSnapshot } from '@/core';
import { DpOpRecorder, createDpWorld } from '../traceHelper';
import type { DpInput } from '../types';

export function validateMatrixChainInput(input: DpInput): string | null {
  const dims = input.dims ?? [];
  if (dims.length < 2) {
    return 'Enter at least 2 positive dimensions (e.g. 10, 30, 5, 60).';
  }
  for (let i = 0; i < dims.length; i++) {
    if (!Number.isInteger(dims[i]) || dims[i]! <= 0) {
      return `Dimension at index ${i} must be a positive integer.`;
    }
  }
  const n = dims.length - 1;
  const cells = n * n;
  if (cells > MAX_DP_CELLS) {
    return `Table size ${cells.toLocaleString()} cells exceeds the ${MAX_DP_CELLS.toLocaleString()}-cell limit.`;
  }
  return null;
}

export function createMatrixChainInitialWorld(input: DpInput): WorldSnapshot {
  const dims = input.dims ?? [];
  const n = Math.max(1, dims.length - 1);
  const labels = Array.from({ length: n }, (_, i) => `M${i}`);
  return createDpWorld('Matrix Chain dp[i][j]', labels, labels, null, { matrices: n });
}

export function* runMatrixChain(input: DpInput): Generator<ExecEvent, void, void> {
  const err = validateMatrixChainInput(input);
  if (err) throw new Error(err);

  const dims = input.dims ?? [];
  const n = dims.length - 1;
  const r = new DpOpRecorder(createMatrixChainInitialWorld(input));

  const dp: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(Infinity));
  const split: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(-1));
  let step = 0;

  for (let i = 0; i < n; i++) {
    dp[i]![i] = 0;
    step += 1;
    const ops: Op[] = [];
    r.clearTransientMarks(ops);
    r.setCell(ops, i, i, 0, []);
    r.setCellMark(ops, i, i, 'write', true);
    r.setVar(ops, 'fillStep', step);
    yield r.emit('base', 'base', { i }, ops);
  }

  for (let len = 2; len <= n; len++) {
    for (let i = 0; i <= n - len; i++) {
      const j = i + len - 1;
      for (let k = i; k < j; k++) {
        const left = dp[i]![k]!;
        const right = dp[k + 1]![j]!;
        const mult = dims[i]! * dims[k + 1]! * dims[j + 1]!;
        const cost = left + right + mult;

        const tryOps: Op[] = [];
        r.clearTransientMarks(tryOps);
        r.setCellMark(tryOps, i, k, 'compare', true);
        r.setCellMark(tryOps, k + 1, j, 'compare', true);
        yield r.emit(
          'trySplit',
          'trySplit',
          { i, j, k, left, right, d0: dims[i]!, d1: dims[k + 1]!, d2: dims[j + 1]!, cost },
          tryOps,
        );

        if (cost < dp[i]![j]!) {
          dp[i]![j] = cost;
          split[i]![j] = k;
          step += 1;
          const updOps: Op[] = [];
          r.clearTransientMarks(updOps);
          r.setCell(updOps, i, j, cost, [
            [i, k],
            [k + 1, j],
          ]);
          r.setCellMark(updOps, i, k, 'compare', true);
          r.setCellMark(updOps, k + 1, j, 'compare', true);
          r.setCellMark(updOps, i, j, 'write', true);
          r.setVar(updOps, 'fillStep', step);
          yield r.emit('updateBest', 'updateBest', { i, j, k, cost }, updOps);
        }
      }
    }
  }

  // Reconstruct parenthesization & mark split intervals on traceback
  const buildParens = (i: number, j: number): string => {
    if (i === j) return `M${i}`;
    const k = split[i]![j]!;
    return `(${buildParens(i, k)} × ${buildParens(k + 1, j)})`;
  };

  function* markInterval(i: number, j: number): Generator<ExecEvent, void, void> {
    if (i >= j) {
      const ops: Op[] = [];
      r.clearTransientMarks(ops);
      r.setCellMark(ops, i, j, 'path', true);
      yield r.emit('traceback', 'traceback', { i, j, k: i }, ops);
      return;
    }
    const k = split[i]![j]!;
    const ops: Op[] = [];
    r.clearTransientMarks(ops);
    r.setCellMark(ops, i, j, 'path', true);
    yield r.emit('traceback', 'traceback', { i, j, k }, ops);
    yield* markInterval(i, k);
    yield* markInterval(k + 1, j);
  }

  yield* markInterval(0, n - 1);

  const endOps: Op[] = [];
  r.clearTransientMarks(endOps);
  r.setCellMark(endOps, 0, n - 1, 'done', true);
  r.setVar(endOps, 'minOps', dp[0]![n - 1]!);
  yield r.emit(
    'traceback',
    'done',
    { cost: dp[0]![n - 1]!, parens: buildParens(0, n - 1) },
    endOps,
  );
}
