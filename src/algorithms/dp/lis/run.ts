import { MAX_DP_CELLS, type ExecEvent, type Op, type WorldSnapshot } from '@/core';
import { DpOpRecorder, createDpWorld } from '../traceHelper';
import type { DpInput } from '../types';

export function validateLisInput(input: DpInput): string | null {
  const nums = input.sequence ?? [];
  for (let i = 0; i < nums.length; i++) {
    if (!Number.isFinite(nums[i])) {
      return `Sequence value at index ${i} must be a finite number.`;
    }
  }
  const cells = Math.max(1, nums.length) * 2;
  if (cells > MAX_DP_CELLS) {
    return `Table size ${cells.toLocaleString()} cells exceeds the ${MAX_DP_CELLS.toLocaleString()}-cell limit.`;
  }
  return null;
}

export function createLisInitialWorld(input: DpInput): WorldSnapshot {
  const nums = input.sequence ?? [];
  if (nums.length === 0) {
    return createDpWorld('LIS (empty)', ['dp', 'prev'], ['∅'], 0, { n: 0 });
  }
  return createDpWorld(
    'LIS dp[i] & prev[i]',
    ['dp[i]', 'prev[i]'],
    nums.map((v, i) => `${i}:${v}`),
    null,
    { n: nums.length },
  );
}

export function* runLis(input: DpInput): Generator<ExecEvent, void, void> {
  const err = validateLisInput(input);
  if (err) throw new Error(err);

  const nums = input.sequence ?? [];
  const r = new DpOpRecorder(createLisInitialWorld(input));
  if (nums.length === 0) {
    yield r.emit('traceback', 'empty', {}, []);
    return;
  }

  const dp = new Array<number>(nums.length).fill(1);
  const prev = new Array<number>(nums.length).fill(-1);
  let step = 0;

  for (let i = 0; i < nums.length; i++) {
    step += 1;
    const baseOps: Op[] = [];
    r.clearTransientMarks(baseOps);
    r.setCell(baseOps, 0, i, 1, []);
    r.setCell(baseOps, 1, i, -1, []);
    r.setCellMark(baseOps, 0, i, 'write', true);
    r.setVar(baseOps, 'fillStep', step);
    yield r.emit('base', 'base', { i, val: nums[i]! }, baseOps);

    for (let j = 0; j < i; j++) {
      if (nums[j]! < nums[i]! && dp[j]! + 1 > dp[i]!) {
        const next = dp[j]! + 1;
        dp[i] = next;
        prev[i] = j;
        step += 1;
        const ops: Op[] = [];
        r.clearTransientMarks(ops);
        r.setCell(ops, 0, i, next, [[0, j]]);
        r.setCell(ops, 1, i, j, []);
        r.setCellMark(ops, 0, j, 'compare', true);
        r.setCellMark(ops, 0, i, 'write', true);
        r.setVar(ops, 'fillStep', step);
        yield r.emit(
          'relax',
          'relax',
          { i, j, vi: nums[i]!, vj: nums[j]!, next },
          ops,
        );
      }
    }
  }

  let bestIdx = 0;
  for (let i = 1; i < nums.length; i++) {
    if (dp[i]! > dp[bestIdx]!) bestIdx = i;
  }

  const seq: number[] = [];
  let cur = bestIdx;
  while (cur >= 0) {
    seq.push(nums[cur]!);
    const ops: Op[] = [];
    r.clearTransientMarks(ops);
    r.setCellMark(ops, 0, cur, 'path', true);
    r.setCellMark(ops, 1, cur, 'path', true);
    yield r.emit('traceback', 'traceback', { idx: cur, val: nums[cur]! }, ops);
    cur = prev[cur]!;
  }
  seq.reverse();

  const endOps: Op[] = [];
  r.clearTransientMarks(endOps);
  r.setCellMark(endOps, 0, bestIdx, 'done', true);
  r.setVar(endOps, 'lisLength', dp[bestIdx]!);
  yield r.emit('traceback', 'done', { len: dp[bestIdx]!, seq: seq.join(', ') }, endOps);
}
