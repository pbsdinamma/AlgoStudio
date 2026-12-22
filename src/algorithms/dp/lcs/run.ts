import { MAX_DP_CELLS, type ExecEvent, type Op, type WorldSnapshot } from '@/core';
import { DpOpRecorder, createDpWorld } from '../traceHelper';
import type { DpInput } from '../types';

export function validateLcsInput(input: DpInput): string | null {
  const a = input.textA ?? '';
  const b = input.textB ?? '';
  const cells = (a.length + 1) * (b.length + 1);
  if (cells > MAX_DP_CELLS) {
    return `Table size ${cells.toLocaleString()} cells exceeds the ${MAX_DP_CELLS.toLocaleString()}-cell limit.`;
  }
  return null;
}

export function createLcsInitialWorld(input: DpInput): WorldSnapshot {
  const a = input.textA ?? '';
  const b = input.textB ?? '';
  return createDpWorld(
    'LCS dp[i][j]',
    ['∅', ...a.split('')],
    ['∅', ...b.split('')],
    null,
    { m: a.length, n: b.length },
  );
}

export function* runLcs(input: DpInput): Generator<ExecEvent, void, void> {
  const err = validateLcsInput(input);
  if (err) throw new Error(err);

  const a = input.textA ?? '';
  const b = input.textB ?? '';
  const m = a.length;
  const n = b.length;

  const r = new DpOpRecorder(createLcsInitialWorld(input));
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  let step = 0;

  for (let i = 0; i <= m; i++) {
    for (let j = 0; j <= n; j++) {
      step += 1;
      const ops: Op[] = [];
      r.clearTransientMarks(ops);

      if (i === 0 || j === 0) {
        dp[i]![j] = 0;
        r.setCell(ops, i, j, 0, []);
        r.setCellMark(ops, i, j, 'write', true);
        r.setVar(ops, 'fillStep', step);
        yield r.emit('base', 'base', { i, j }, ops);
        continue;
      }

      const ca = a[i - 1]!;
      const cb = b[j - 1]!;
      if (ca === cb) {
        const diag = dp[i - 1]![j - 1]!;
        const val = 1 + diag;
        dp[i]![j] = val;
        r.setCell(ops, i, j, val, [[i - 1, j - 1]]);
        r.setCellMark(ops, i - 1, j - 1, 'compare', true);
        r.setCellMark(ops, i, j, 'write', true);
        r.setVar(ops, 'fillStep', step);
        yield r.emit('match', 'match', { i, j, ch: ca, diag, val }, ops);
      } else {
        const up = dp[i - 1]![j]!;
        const left = dp[i]![j - 1]!;
        const val = Math.max(up, left);
        dp[i]![j] = val;
        r.setCell(ops, i, j, val, [
          [i - 1, j],
          [i, j - 1],
        ]);
        r.setCellMark(ops, i - 1, j, 'compare', true);
        r.setCellMark(ops, i, j - 1, 'compare', true);
        r.setCellMark(ops, i, j, 'write', true);
        r.setVar(ops, 'fillStep', step);
        yield r.emit('mismatch', 'mismatch', { i, j, ca, cb, up, left, val }, ops);
      }
    }
  }

  // Traceback
  let i = m;
  let j = n;
  const chars: string[] = [];
  while (i > 0 && j > 0) {
    if (a[i - 1] === b[j - 1]) {
      const ops: Op[] = [];
      r.clearTransientMarks(ops);
      r.setCellMark(ops, i, j, 'path', true);
      chars.push(a[i - 1]!);
      yield r.emit('traceback', 'traceback', { i, j, ch: a[i - 1]! }, ops);
      i -= 1;
      j -= 1;
    } else if (dp[i - 1]![j]! >= dp[i]![j - 1]!) {
      i -= 1;
    } else {
      j -= 1;
    }
  }
  chars.reverse();

  const endOps: Op[] = [];
  r.clearTransientMarks(endOps);
  r.setCellMark(endOps, m, n, 'done', true);
  r.setVar(endOps, 'lcsLength', dp[m]![n]!);
  yield r.emit('traceback', 'done', { len: dp[m]![n]!, seq: chars.join('') }, endOps);
}
