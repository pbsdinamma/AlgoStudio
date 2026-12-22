import { MAX_DP_CELLS, type EventNote } from '@/core';
import { fmtDpVal, type DpMeta } from '../types';

export const COIN_CHANGE_META: DpMeta = {
  id: 'coin-change',
  name: 'Coin Change',
  slug: 'coin-change',
  fileName: 'coinChange.ts',
  category: 'dp',
  recurrenceFormula:
    'min: min(dp[i-1][a], 1+dp[i][a-c]) | ways: dp[i-1][a] + dp[i][a-c]',
  fillOrderLabel: 'Row-major (coin outer loop prevents duplicate permutations)',
  complexity: {
    bestTime: 'O(c · A)',
    averageTime: 'O(c · A)',
    worstTime: 'O(c · A)',
    space: 'O(c · A)',
  },
  description:
    `Supports both minimum coins (with traceback) and number of unordered combinations across a (c+1)×(A+1) table (cap ${MAX_DP_CELLS.toLocaleString()} cells).`,
  formatNote: (note: EventNote): string => {
    const a = note.args;
    switch (note.key) {
      case 'base':
        return `Base case dp[${String(a['i'])}][0] = ${String(a['val'])} (amount 0).`;
      case 'baseEmpty':
        return `Base case dp[0][${String(a['a'])}] = ${fmtDpVal(a['val'])} (no coins available).`;
      case 'combineMin':
        return `dp[${String(a['i'])}][${String(a['a'])}] = min(skip=${fmtDpVal(a['skip'])}, use=${a['rem'] === null ? '∞' : `1+${String(a['rem'])}=${String(a['take'])}`}) = ${fmtDpVal(a['best'])}.`;
      case 'combineWays':
        return `dp[${String(a['i'])}][${String(a['a'])}] = skip(${String(a['skip'])}) + use(${String(a['rem'])}) = ${String(a['best'])} combination(s).`;
      case 'skipOnly':
        return `Coin ${String(a['coin'])} > amount ${String(a['a'])}: copy dp[${Number(a['i']) - 1}][${String(a['a'])}] = ${fmtDpVal(a['best'])}.`;
      case 'traceback':
        return `Traceback: use coin ${String(a['coin'])} (remaining amount ${String(a['nextA'])}).`;
      case 'impossible':
        return `Impossible: no combination of coins [${String(a['coins'])}] sums to ${String(a['amount'])}.`;
      case 'doneMin':
        return `Minimum coins = ${String(a['best'])}; chosen coins: [${String(a['picked'])}].`;
      case 'doneWays':
        return a['ways'] === 0
          ? `0 combinations sum to ${String(a['amount'])} (impossible).`
          : `${String(a['ways'])} unordered combination(s) sum to ${String(a['amount'])}.`;
      default:
        return note.key;
    }
  },
};
