import { MAX_DP_CELLS, type ExecEvent, type Op, type WorldSnapshot } from '@/core';
import { DpOpRecorder, createDpWorld } from '../traceHelper';
import type { DpInput } from '../types';

export function validateKnapsackInput(input: DpInput): string | null {
  const wt = input.weights ?? [];
  const val = input.values ?? [];
  const cap = input.capacity ?? 0;
  if (wt.length !== val.length) {
    return 'Weights and values arrays must have the same length.';
  }
  if (!Number.isInteger(cap) || cap < 0) {
    return 'Capacity must be a non-negative integer.';
  }
  for (let i = 0; i < wt.length; i++) {
    if (!Number.isInteger(wt[i]) || wt[i]! < 0) {
      return `Weight at index ${i} must be a non-negative integer.`;
    }
    if (!Number.isFinite(val[i]) || val[i]! < 0) {
      return `Value at index ${i} must be a non-negative number.`;
    }
  }
  const cells = (wt.length + 1) * (cap + 1);
  if (cells > MAX_DP_CELLS) {
    return `Table size ${cells.toLocaleString()} cells exceeds the ${MAX_DP_CELLS.toLocaleString()}-cell limit.`;
  }
  return null;
}

export function createKnapsackInitialWorld(input: DpInput): WorldSnapshot {
  const wt = input.weights ?? [];
  const val = input.values ?? [];
  const cap = input.capacity ?? 0;
  const rowLabels = ['0 (none)', ...wt.map((w, i) => `i${i} (${w},${val[i]})`)];
  const colLabels = Array.from({ length: cap + 1 }, (_, w) => String(w));
  return createDpWorld('0/1 Knapsack dp[i][w]', rowLabels, colLabels, null, {
    items: wt.length,
    capacity: cap,
  });
}

export function* runKnapsack(input: DpInput): Generator<ExecEvent, void, void> {
  const err = validateKnapsackInput(input);
  if (err) throw new Error(err);

  const wt = input.weights ?? [];
  const val = input.values ?? [];
  const W = input.capacity ?? 0;
  const n = wt.length;

  const r = new DpOpRecorder(createKnapsackInitialWorld(input));
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(W + 1).fill(0));
  let step = 0;

  for (let i = 0; i <= n; i++) {
    for (let w = 0; w <= W; w++) {
      step += 1;
      const ops: Op[] = [];
      r.clearTransientMarks(ops);

      if (i === 0 || w === 0) {
        dp[i]![w] = 0;
        r.setCell(ops, i, w, 0, []);
        r.setCellMark(ops, i, w, 'write', true);
        r.setVar(ops, 'fillStep', step);
        yield r.emit('base', 'base', { i, w }, ops);
        continue;
      }

      const itemWt = wt[i - 1]!;
      const itemVal = val[i - 1]!;
      const skip = dp[i - 1]![w]!;

      if (itemWt <= w) {
        const rem = dp[i - 1]![w - itemWt]!;
        const take = itemVal + rem;
        const best = Math.max(skip, take);
        dp[i]![w] = best;
        r.setCell(ops, i, w, best, [
          [i - 1, w],
          [i - 1, w - itemWt],
        ]);
        r.setCellMark(ops, i - 1, w, 'compare', true);
        r.setCellMark(ops, i - 1, w - itemWt, 'compare', true);
        r.setCellMark(ops, i, w, 'write', true);
        r.setVar(ops, 'fillStep', step);
        yield r.emit('takeOrSkip', 'takeOrSkip', { i, w, skip, val: itemVal, rem, take, best }, ops);
      } else {
        dp[i]![w] = skip;
        r.setCell(ops, i, w, skip, [[i - 1, w]]);
        r.setCellMark(ops, i - 1, w, 'compare', true);
        r.setCellMark(ops, i, w, 'write', true);
        r.setVar(ops, 'fillStep', step);
        yield r.emit('skipOnly', 'skipOnly', { i, w, item: i - 1, wt: itemWt, best: skip }, ops);
      }
    }
  }

  // Traceback
  const picked: number[] = [];
  let cw = W;
  for (let i = n; i >= 1; i--) {
    const curVal = dp[i]![cw]!;
    const aboveVal = dp[i - 1]![cw]!;
    const ops: Op[] = [];
    r.clearTransientMarks(ops);
    r.setCellMark(ops, i, cw, 'path', true);
    if (curVal !== aboveVal) {
      picked.push(i - 1);
      const nextW = cw - wt[i - 1]!;
      yield r.emit(
        'traceback',
        'traceback',
        { item: i - 1, wt: wt[i - 1]!, val: val[i - 1]!, nextW },
        ops,
      );
      cw = nextW;
    }
  }
  picked.reverse();

  const endOps: Op[] = [];
  r.clearTransientMarks(endOps);
  r.setCellMark(endOps, n, W, 'done', true);
  r.setVar(endOps, 'optimal', dp[n]![W]!);
  yield r.emit('traceback', 'done', { best: dp[n]![W]!, picked: picked.join(', ') }, endOps);
}
