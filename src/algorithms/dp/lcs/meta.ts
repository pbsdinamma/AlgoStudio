import { MAX_DP_CELLS, type EventNote } from '@/core';
import type { DpMeta } from '../types';

export const LCS_META: DpMeta = {
  id: 'lcs',
  name: 'Longest Common Subsequence',
  slug: 'lcs',
  fileName: 'lcs.ts',
  category: 'dp',
  recurrenceFormula: 'match: 1 + dp[i-1][j-1] | mismatch: max(dp[i-1][j], dp[i][j-1])',
  fillOrderLabel: 'Row-major: i = 0..m, j = 0..n',
  complexity: {
    bestTime: 'O(m · n)',
    averageTime: 'O(m · n)',
    worstTime: 'O(m · n)',
    space: 'O(m · n)',
  },
  description:
    `Computes LCS length and reconstructed subsequence across an (m+1)×(n+1) table (cap ${MAX_DP_CELLS.toLocaleString()} cells).`,
  formatNote: (note: EventNote): string => {
    const a = note.args;
    switch (note.key) {
      case 'base':
        return `Base case dp[${String(a['i'])}][${String(a['j'])}] = 0.`;
      case 'match':
        return `Match '${String(a['ch'])}': dp[${String(a['i'])}][${String(a['j'])}] = 1 + dp[${Number(a['i']) - 1}][${Number(a['j']) - 1}] (1+${String(a['diag'])}) = ${String(a['val'])}.`;
      case 'mismatch':
        return `Mismatch '${String(a['ca'])}' ≠ '${String(a['cb'])}': dp[${String(a['i'])}][${String(a['j'])}] = max(up=${String(a['up'])}, left=${String(a['left'])}) = ${String(a['val'])}.`;
      case 'traceback':
        return `Traceback match '${String(a['ch'])}' at (${String(a['i'])}, ${String(a['j'])}).`;
      case 'done':
        return `LCS length = ${String(a['len'])}; subsequence = "${String(a['seq'])}".`;
      default:
        return note.key;
    }
  },
};
