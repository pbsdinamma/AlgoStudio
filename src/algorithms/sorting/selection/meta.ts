import type { EventNote } from '@/core';
import { formatMaybe } from '../traceBuilder';
import type { AlgorithmMeta } from '../types';

export function formatSelectionSortNote(note: EventNote): string {
  const a = note.args;
  switch (note.key) {
    case 'empty':
      return 'Array is empty — nothing to sort.';
    case 'single':
      return `Single element arr[0] = ${formatMaybe(a['v'])} is already sorted.`;
    case 'init':
      return `Starting Selection Sort on ${formatMaybe(a['n'])} elements.`;
    case 'setMin':
      return `Pass ${formatMaybe(a['i'])}: assume minimum is arr[${formatMaybe(a['i'])}] = ${formatMaybe(a['v'])}.`;
    case 'compare':
      return a['result'] === -1
        ? `arr[${formatMaybe(a['j'])}] = ${formatMaybe(a['val'])} < current min arr[${formatMaybe(a['minIdx'])}] = ${formatMaybe(a['minVal'])}; updating minIdx to ${formatMaybe(a['j'])}.`
        : `Compare arr[${formatMaybe(a['j'])}] = ${formatMaybe(a['val'])} with min arr[${formatMaybe(a['minIdx'])}] = ${formatMaybe(a['minVal'])}; keep minIdx = ${formatMaybe(a['minIdx'])}.`;
    case 'swap':
      return `Swap arr[${formatMaybe(a['i'])}] = ${formatMaybe(a['left'])} with minimum arr[${formatMaybe(a['minIdx'])}] = ${formatMaybe(a['right'])}.`;
    case 'markSorted':
      return `Index ${formatMaybe(a['i'])} (value ${formatMaybe(a['v'])}) is now fixed in sorted order.`;
    case 'done':
      return `Sorted ${formatMaybe(a['n'])} elements.`;
    default:
      return note.key;
  }
}

export const SELECTION_SORT_META: AlgorithmMeta = {
  id: 'selection-sort',
  name: 'Selection Sort',
  slug: 'selection',
  fileName: 'selectionSort.ts',
  category: 'sorting',
  complexity: {
    bestTime: 'O(n²)',
    averageTime: 'O(n²)',
    worstTime: 'O(n²)',
    space: 'O(1)',
  },
  stable: false,
  inPlace: true,
  maxElementsEngine: 400,
  maxElementsUi: 400,
  pointerNames: ['i', 'minIdx', 'j'],
  description:
    'Scans the unsorted suffix on each pass to locate its minimum element and swaps it into the front of the suffix.',
  formatNote: formatSelectionSortNote,
};
