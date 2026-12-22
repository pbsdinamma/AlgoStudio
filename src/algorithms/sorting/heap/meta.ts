import type { EventNote } from '@/core';
import { formatMaybe } from '../traceBuilder';
import type { AlgorithmMeta } from '../types';

export function formatHeapSortNote(note: EventNote): string {
  const a = note.args;
  switch (note.key) {
    case 'empty':
      return 'Array is empty — nothing to sort.';
    case 'single':
      return `Single element arr[0] = ${formatMaybe(a['v'])} is already sorted.`;
    case 'init':
      return `Starting Heap Sort on ${formatMaybe(a['n'])} elements (building max-heap).`;
    case 'buildHeap':
      return `Heapify subtree rooted at index ${formatMaybe(a['i'])} (value ${formatMaybe(a['v'])}).`;
    case 'cmpChild':
      return `Compare ${formatMaybe(a['side'])} child arr[${formatMaybe(a['child'])}] = ${formatMaybe(a['childVal'])} with arr[${formatMaybe(a['largest'])}] = ${formatMaybe(a['largestVal'])}.`;
    case 'siftSwap':
      return `Sift down: swap arr[${formatMaybe(a['root'])}] = ${formatMaybe(a['rootVal'])} with larger child arr[${formatMaybe(a['largest'])}] = ${formatMaybe(a['childVal'])}.`;
    case 'extractSwap':
      return `Extract max arr[0] = ${formatMaybe(a['maxVal'])} by swapping with arr[${formatMaybe(a['end'])}] = ${formatMaybe(a['endVal'])}.`;
    case 'markSorted':
      return `Index ${formatMaybe(a['end'])} (value ${formatMaybe(a['v'])}) is fixed at the end of the sorted suffix.`;
    case 'settled':
      return `Subtree at index ${formatMaybe(a['root'])} satisfies the max-heap invariant.`;
    case 'done':
      return `Sorted ${formatMaybe(a['n'])} elements.`;
    default:
      return note.key;
  }
}

export const HEAP_SORT_META: AlgorithmMeta = {
  id: 'heap-sort',
  name: 'Heap Sort',
  slug: 'heap',
  fileName: 'heapSort.ts',
  category: 'sorting',
  complexity: {
    bestTime: 'O(n log n)',
    averageTime: 'O(n log n)',
    worstTime: 'O(n log n)',
    space: 'O(1)',
  },
  stable: false,
  inPlace: true,
  maxElementsEngine: 2000,
  maxElementsUi: 2000,
  hasTreeView: true,
  pointerNames: ['root', 'largest', 'heapSize'],
  description:
    'Builds a binary max-heap in place and repeatedly extracts the maximum element into the sorted suffix. Array and tree views reflect the same underlying array.',
  formatNote: formatHeapSortNote,
};
