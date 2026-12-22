import type { EventNote } from '@/core';
import type { DpMeta } from '../types';

export const LIS_META: DpMeta = {
  id: 'lis',
  name: 'Longest Increasing Subsequence',
  slug: 'lis',
  fileName: 'lis.ts',
  category: 'dp',
  recurrenceFormula: 'dp[i] = max(1, 1 + dp[j]) for all j < i with nums[j] < nums[i]',
  fillOrderLabel: 'Left-to-right: i = 0..n-1, checking j = 0..i-1',
  complexity: {
    bestTime: 'O(n²)',
    averageTime: 'O(n²)',
    worstTime: 'O(n²)',
    space: 'O(n)',
  },
  description:
    'Strictly increasing subsequence O(n²) DP displaying both dp[i] length and prev[i] traceback pointer rows (up to 1,250 elements / 2,500 cells).',
  formatNote: (note: EventNote): string => {
    const a = note.args;
    switch (note.key) {
      case 'empty':
        return 'Empty sequence: LIS length = 0, subsequence = [].';
      case 'base':
        return `Initialize dp[${String(a['i'])}] = 1 (single element ${String(a['val'])}), prev[${String(a['i'])}] = -1.`;
      case 'relax':
        return `Extend nums[${String(a['j'])}]=${String(a['vj'])} < nums[${String(a['i'])}]=${String(a['vi'])}: dp[${String(a['i'])}] = dp[${String(a['j'])}]+1 = ${String(a['next'])} (prev = ${String(a['j'])}).`;
      case 'traceback':
        return `Traceback includes nums[${String(a['idx'])}] = ${String(a['val'])}.`;
      case 'done':
        return `LIS length = ${String(a['len'])}; subsequence = [${String(a['seq'])}].`;
      default:
        return note.key;
    }
  },
};
