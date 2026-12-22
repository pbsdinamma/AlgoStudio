import { MAX_DP_CELLS } from '@/core';
import type { EventNote } from '@/core';
import type { DpMeta } from '../types';

export const KNAPSACK_META: DpMeta = {
  id: 'knapsack-01',
  name: '0/1 Knapsack',
  slug: 'knapsack-01',
  fileName: 'knapsack01.ts',
  category: 'dp',
  recurrenceFormula: 'dp[i][w] = max(dp[i-1][w], val[i-1] + dp[i-1][w - wt[i-1]])',
  fillOrderLabel: 'Row-major: i = 0..n, w = 0..W',
  complexity: {
    bestTime: 'O(n · W)',
    averageTime: 'O(n · W)',
    worstTime: 'O(n · W)',
    space: 'O(n · W)',
  },
  description:
    `Fills an (n+1)×(W+1) table (cap ${MAX_DP_CELLS.toLocaleString()} cells) choosing whether to take or skip each item, then traces back the selected items.`,
  formatNote: (note: EventNote): string => {
    const a = note.args;
    switch (note.key) {
      case 'base':
        return `Base case dp[${String(a['i'])}][${String(a['w'])}] = 0.`;
      case 'takeOrSkip':
        return `dp[${String(a['i'])}][${String(a['w'])}] = max(skip=${String(a['skip'])}, take=${String(a['val'])}+${String(a['rem'])}=${String(a['take'])}) = ${String(a['best'])}.`;
      case 'skipOnly':
        return `Item ${String(a['item'])} (wt=${String(a['wt'])} > w=${String(a['w'])}): copy dp[${Number(a['i']) - 1}][${String(a['w'])}] = ${String(a['best'])}.`;
      case 'traceback':
        return `Traceback: pick item ${String(a['item'])} (wt=${String(a['wt'])}, val=${String(a['val'])}) → remaining capacity ${String(a['nextW'])}.`;
      case 'done':
        return `Optimal value = ${String(a['best'])}; selected items: [${String(a['picked'])}].`;
      default:
        return note.key;
    }
  },
};
