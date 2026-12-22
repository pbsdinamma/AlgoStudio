import type { EventNote } from '@/core';
import { formatMaybe } from '../traceBuilder';
import type { AlgorithmMeta } from '../types';

export function formatInsertionSortNote(note: EventNote): string {
  const a = note.args;
  switch (note.key) {
    case 'empty':
      return 'Array is empty — nothing to sort.';
    case 'single':
      return `Single element arr[0] = ${formatMaybe(a['v'])} is already sorted.`;
    case 'init':
      return `Starting Insertion Sort on ${formatMaybe(a['n'])} elements.`;
    case 'pickKey':
      return `Pick key = arr[${formatMaybe(a['i'])}] = ${formatMaybe(a['key'])} to insert into sorted prefix [0..${formatMaybe(a['prefixEnd'])}].`;
    case 'compare':
      return a['result'] === 1
        ? `Compare arr[${formatMaybe(a['j'])}] = ${formatMaybe(a['val'])} > key ${formatMaybe(a['key'])}; shift right.`
        : `Compare arr[${formatMaybe(a['j'])}] = ${formatMaybe(a['val'])} ≤ key ${formatMaybe(a['key'])}; stop scanning.`;
    case 'shift':
      return `Shift arr[${formatMaybe(a['j'])}] = ${formatMaybe(a['val'])} right into arr[${formatMaybe(a['to'])}].`;
    case 'insertKey':
      return `Insert key = ${formatMaybe(a['key'])} at index ${formatMaybe(a['idx'])}.`;
    case 'done':
      return `Sorted ${formatMaybe(a['n'])} elements.`;
    default:
      return note.key;
  }
}

export const INSERTION_SORT_META: AlgorithmMeta = {
  id: 'insertion-sort',
  name: 'Insertion Sort',
  slug: 'insertion',
  fileName: 'insertionSort.ts',
  category: 'sorting',
  complexity: {
    bestTime: 'O(n)',
    averageTime: 'O(n²)',
    worstTime: 'O(n²)',
    space: 'O(1)',
  },
  stable: true,
  inPlace: true,
  maxElementsEngine: 400,
  maxElementsUi: 400,
  pointerNames: ['i', 'j'],
  description:
    'Builds a sorted prefix one element at a time by shifting larger elements right and inserting the key into place.',
  formatNote: formatInsertionSortNote,
};
