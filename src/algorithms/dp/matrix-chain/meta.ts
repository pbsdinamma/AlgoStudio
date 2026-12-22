import { MAX_DP_CELLS, type EventNote } from '@/core';
import type { DpMeta } from '../types';

export const MATRIX_CHAIN_META: DpMeta = {
  id: 'matrix-chain',
  name: 'Matrix Chain Multiplication',
  slug: 'matrix-chain',
  fileName: 'matrixChain.ts',
  category: 'dp',
  recurrenceFormula: 'dp[i][j] = min(dp[i][k] + dp[k+1][j] + d[i]·d[k+1]·d[j+1])',
  fillOrderLabel: 'Diagonal by chain length: len = 2..n',
  complexity: {
    bestTime: 'O(n³)',
    averageTime: 'O(n³)',
    worstTime: 'O(n³)',
    space: 'O(n²)',
  },
  description:
    `Diagonal interval DP minimizing scalar multiplications across n matrices (dims length n+1; cap ${MAX_DP_CELLS.toLocaleString()} cells) with optimal parenthesization traceback.`,
  formatNote: (note: EventNote): string => {
    const a = note.args;
    switch (note.key) {
      case 'base':
        return `Base case dp[${String(a['i'])}][${String(a['i'])}] = 0 (single matrix M${String(a['i'])}).`;
      case 'trySplit':
        return `Try split k=${String(a['k'])} on [${String(a['i'])}..${String(a['j'])}]: ${String(a['left'])} + ${String(a['right'])} + (${String(a['d0'])}×${String(a['d1'])}×${String(a['d2'])}) = ${String(a['cost'])}.`;
      case 'updateBest':
        return `New best dp[${String(a['i'])}][${String(a['j'])}] = ${String(a['cost'])} at split k = ${String(a['k'])}.`;
      case 'traceback':
        return `Traceback includes optimal interval [${String(a['i'])}..${String(a['j'])}] (split k=${String(a['k'])}).`;
      case 'done':
        return `Minimum scalar multiplications = ${String(a['cost'])}; parenthesization: ${String(a['parens'])}.`;
      default:
        return note.key;
    }
  },
};
