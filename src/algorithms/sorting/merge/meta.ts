import type { EventNote } from '@/core';
import { formatMaybe } from '../traceBuilder';
import type { AlgorithmMeta } from '../types';

export function formatMergeSortNote(note: EventNote): string {
  const a = note.args;
  switch (note.key) {
    case 'empty':
      return 'Array is empty — nothing to sort.';
    case 'single':
      return `Single element arr[0] = ${formatMaybe(a['v'])} is already sorted.`;
    case 'init':
      return `Starting Merge Sort on ${formatMaybe(a['n'])} elements with an auxiliary buffer of size ${formatMaybe(a['n'])}.`;
    case 'split':
      return `Split range [${formatMaybe(a['lo'])}..${formatMaybe(a['hi'])}] at mid = ${formatMaybe(a['mid'])}.`;
    case 'compare':
      return `Compare left arr[${formatMaybe(a['i'])}] = ${formatMaybe(a['left'])} and right arr[${formatMaybe(a['j'])}] = ${formatMaybe(a['right'])}.`;
    case 'writeAux':
      return `Write ${formatMaybe(a['val'])} from ${formatMaybe(a['side'])} run into aux[${formatMaybe(a['k'])}].`;
    case 'drain':
      return `Copy remaining ${formatMaybe(a['side'])} element ${formatMaybe(a['val'])} into aux[${formatMaybe(a['k'])}].`;
    case 'copyBack':
      return `Copy aux[${formatMaybe(a['p'])}] = ${formatMaybe(a['val'])} back into arr[${formatMaybe(a['p'])}].`;
    case 'done':
      return `Sorted ${formatMaybe(a['n'])} elements.`;
    default:
      return note.key;
  }
}

export const MERGE_SORT_META: AlgorithmMeta = {
  id: 'merge-sort',
  name: 'Merge Sort',
  slug: 'merge',
  fileName: 'mergeSort.ts',
  category: 'sorting',
  complexity: {
    bestTime: 'O(n log n)',
    averageTime: 'O(n log n)',
    worstTime: 'O(n log n)',
    space: 'O(n)',
  },
  stable: true,
  inPlace: false,
  maxElementsEngine: 2000,
  maxElementsUi: 2000,
  extraArrays: [{ id: 'aux', label: 'aux (auxiliary buffer)' }],
  pointerNames: ['lo', 'mid', 'hi'],
  description:
    'Divide-and-conquer stable sort that splits the array recursively and merges sorted halves through an auxiliary buffer.',
  formatNote: formatMergeSortNote,
};
