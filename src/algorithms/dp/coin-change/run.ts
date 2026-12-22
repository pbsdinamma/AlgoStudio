import { MAX_DP_CELLS, type ExecEvent, type Op, type WorldSnapshot } from '@/core';
import { DpOpRecorder, createDpWorld } from '../traceHelper';
import type { CoinChangeMode, DpInput } from '../types';

export function validateCoinChangeInput(input: DpInput): string | null {
  const coins = input.coins ?? [];
  const amount = input.amount ?? 0;
  if (!Number.isInteger(amount) || amount < 0) {
    return 'Target amount must be a non-negative integer.';
  }
  for (let i = 0; i < coins.length; i++) {
    if (!Number.isInteger(coins[i]) || coins[i]! <= 0) {
      return `Coin denomination at index ${i} must be a positive integer.`;
    }
  }
  const cells = (coins.length + 1) * (amount + 1);
  if (cells > MAX_DP_CELLS) {
    return `Table size ${cells.toLocaleString()} cells exceeds the ${MAX_DP_CELLS.toLocaleString()}-cell limit.`;
  }
  return null;
}

export function createCoinChangeInitialWorld(input: DpInput): WorldSnapshot {
  const coins = input.coins ?? [];
  const amount = input.amount ?? 0;
  const mode: CoinChangeMode = input.coinMode === 'ways' ? 'ways' : 'min';
  return createDpWorld(
    mode === 'min' ? 'Coin Change (min coins)' : 'Coin Change (combinations)',
    ['0 (none)', ...coins.map((c) => `c=${c}`)],
    Array.from({ length: amount + 1 }, (_, a) => String(a)),
    null,
    { coins: coins.length, amount, mode },
  );
}

export function* runCoinChange(input: DpInput): Generator<ExecEvent, void, void> {
  const err = validateCoinChangeInput(input);
  if (err) throw new Error(err);

  const coins = input.coins ?? [];
  const amount = input.amount ?? 0;
  const mode: CoinChangeMode = input.coinMode === 'ways' ? 'ways' : 'min';
  const cCount = coins.length;

  const r = new DpOpRecorder(createCoinChangeInitialWorld(input));
  const dp: number[][] = Array.from({ length: cCount + 1 }, () =>
    new Array<number>(amount + 1).fill(mode === 'min' ? Infinity : 0),
  );
  let step = 0;

  for (let i = 0; i <= cCount; i++) {
    for (let a = 0; a <= amount; a++) {
      step += 1;
      const ops: Op[] = [];
      r.clearTransientMarks(ops);

      if (a === 0) {
        const v = mode === 'min' ? 0 : 1;
        dp[i]![a] = v;
        r.setCell(ops, i, a, v, []);
        r.setCellMark(ops, i, a, 'write', true);
        r.setVar(ops, 'fillStep', step);
        yield r.emit('base', 'base', { i, val: v }, ops);
        continue;
      }

      if (i === 0) {
        const v = mode === 'min' ? Infinity : 0;
        const cellVal = mode === 'min' ? null : 0;
        dp[i]![a] = v;
        r.setCell(ops, i, a, cellVal, []);
        r.setCellMark(ops, i, a, 'write', true);
        r.setVar(ops, 'fillStep', step);
        yield r.emit('baseEmpty', 'baseEmpty', { a, val: cellVal }, ops);
        continue;
      }

      const coin = coins[i - 1]!;
      const skip = dp[i - 1]![a]!;
      const skipDisp = Number.isFinite(skip) ? skip : null;

      if (coin <= a) {
        const rem = dp[i]![a - coin]!;
        const remDisp = Number.isFinite(rem) ? rem : null;
        if (mode === 'min') {
          const take = Number.isFinite(rem) ? 1 + rem : Infinity;
          const best = Math.min(skip, take);
          const bestDisp = Number.isFinite(best) ? best : null;
          dp[i]![a] = best;
          r.setCell(ops, i, a, bestDisp, [
            [i - 1, a],
            [i, a - coin],
          ]);
          r.setCellMark(ops, i - 1, a, 'compare', true);
          r.setCellMark(ops, i, a - coin, 'compare', true);
          r.setCellMark(ops, i, a, 'write', true);
          r.setVar(ops, 'fillStep', step);
          yield r.emit(
            'combine',
            'combineMin',
            { i, a, skip: skipDisp, rem: remDisp, take: Number.isFinite(take) ? take : null, best: bestDisp },
            ops,
          );
        } else {
          const ways = skip + rem;
          dp[i]![a] = ways;
          r.setCell(ops, i, a, ways, [
            [i - 1, a],
            [i, a - coin],
          ]);
          r.setCellMark(ops, i - 1, a, 'compare', true);
          r.setCellMark(ops, i, a - coin, 'compare', true);
          r.setCellMark(ops, i, a, 'write', true);
          r.setVar(ops, 'fillStep', step);
          yield r.emit('combine', 'combineWays', { i, a, skip, rem, best: ways }, ops);
        }
      } else {
        dp[i]![a] = skip;
        r.setCell(ops, i, a, skipDisp, [[i - 1, a]]);
        r.setCellMark(ops, i - 1, a, 'compare', true);
        r.setCellMark(ops, i, a, 'write', true);
        r.setVar(ops, 'fillStep', step);
        yield r.emit('skipOnly', 'skipOnly', { i, a, coin, best: skipDisp }, ops);
      }
    }
  }

  const ans = dp[cCount]![amount]!;
  if (mode === 'ways') {
    const endOps: Op[] = [];
    r.clearTransientMarks(endOps);
    r.setCellMark(endOps, cCount, amount, ans === 0 ? 'warning' : 'done', true);
    r.setVar(endOps, 'answer', ans);
    yield r.emit('traceback', 'doneWays', { ways: ans, amount }, endOps);
    return;
  }

  if (!Number.isFinite(ans)) {
    const impOps: Op[] = [];
    r.clearTransientMarks(impOps);
    r.setCellMark(impOps, cCount, amount, 'error', true);
    r.setVar(impOps, 'answer', null);
    yield r.emit('traceback', 'impossible', { coins: coins.join(', '), amount }, impOps);
    return;
  }

  // Min-coins traceback
  const picked: number[] = [];
  let ci = cCount;
  let ca = amount;
  while (ci > 0 && ca > 0) {
    const coin = coins[ci - 1]!;
    if (coin <= ca && dp[ci]![ca - coin]! + 1 === dp[ci]![ca]!) {
      const ops: Op[] = [];
      r.clearTransientMarks(ops);
      r.setCellMark(ops, ci, ca, 'path', true);
      picked.push(coin);
      ca -= coin;
      yield r.emit('traceback', 'traceback', { coin, nextA: ca }, ops);
    } else {
      ci -= 1;
    }
  }

  const doneOps: Op[] = [];
  r.clearTransientMarks(doneOps);
  r.setCellMark(doneOps, cCount, amount, 'done', true);
  r.setVar(doneOps, 'answer', ans);
  yield r.emit('traceback', 'doneMin', { best: ans, picked: picked.join(', ') }, doneOps);
}
