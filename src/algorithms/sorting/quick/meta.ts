import type { EventNote } from '@/core';
import { formatMaybe } from '../traceBuilder';
import type { AlgorithmMeta } from '../types';

export function formatQuickSortNote(note: EventNote): string {
  const a = note.args;
  switch (note.key) {
    case 'empty':
      return 'Array is empty — nothing to sort.';
    case 'single':
      return `Single element arr[0] = ${formatMaybe(a['v'])} is already sorted.`;
    case 'choosePivot':
      return `Partition [${formatMaybe(a['lo'])}..${formatMaybe(a['hi'])}]: selected pivot arr[${formatMaybe(a['p'])}] = ${formatMaybe(a['pivot'])} (${formatMaybe(a['strategy'])}).`;
    case 'movePivot':
      return `Move pivot ${formatMaybe(a['pivot'])} from index ${formatMaybe(a['p'])} to high index ${formatMaybe(a['hi'])}.`;
    case 'compare':
      return a['le']
        ? `arr[${formatMaybe(a['j'])}] = ${formatMaybe(a['val'])} ≤ pivot ${formatMaybe(a['pivot'])}; advance partition boundary i to ${formatMaybe(a['nextI'])}.`
        : `arr[${formatMaybe(a['j'])}] = ${formatMaybe(a['val'])} > pivot ${formatMaybe(a['pivot'])}; keep in right partition.`;
    case 'swap':
      return `Swap arr[${formatMaybe(a['i'])}] = ${formatMaybe(a['left'])} and arr[${formatMaybe(a['j'])}] = ${formatMaybe(a['right'])}.`;
    case 'placePivot':
      return `Place pivot ${formatMaybe(a['pivot'])} at its final sorted index ${formatMaybe(a['pos'])}.`;
    case 'base':
      return `Single-element range [${formatMaybe(a['lo'])}..${formatMaybe(a['hi'])}] is already sorted.`;
    case 'done':
      return `Sorted ${formatMaybe(a['n'])} elements.`;
    default:
      return note.key;
  }
}

export const QUICK_SORT_META: AlgorithmMeta = {
  id: 'quick-sort',
  name: 'Quick Sort',
  slug: 'quick',
  fileName: 'quickSort.ts',
  category: 'sorting',
  complexity: {
    bestTime: 'O(n log n)',
    averageTime: 'O(n log n)',
    worstTime: 'O(n²)',
    space: 'O(log n)',
  },
  stable: false,
  inPlace: true,
  maxElementsEngine: 2000,
  maxElementsUi: 2000,
  hasPivotSelect: true,
  pointerNames: ['lo', 'i', 'j', 'hi'],
  description:
    'Lomuto partition Quick Sort with selectable random, last, or median-of-three pivot. Last pivot on sorted input degrades to O(n²) and may truncate at 200,000 events.',
  formatNote: formatQuickSortNote,
};
