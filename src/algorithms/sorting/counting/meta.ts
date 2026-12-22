import type { EventNote } from '@/core';
import { formatMaybe } from '../traceBuilder';
import type { AlgorithmMeta } from '../types';
import { COUNTING_MAX_RANGE } from './plain';

export function formatCountingSortNote(note: EventNote): string {
  const a = note.args;
  switch (note.key) {
    case 'empty':
      return 'Array is empty — nothing to sort.';
    case 'single':
      return `Single integer arr[0] = ${formatMaybe(a['v'])} is already sorted.`;
    case 'bounds':
      return `Computed bounds min = ${formatMaybe(a['min'])}, max = ${formatMaybe(a['max'])} (range ${formatMaybe(a['range'])}, ${formatMaybe(a['buckets'])} buckets).`;
    case 'count':
      return `Increment count[${formatMaybe(a['bucket'])}] for value ${formatMaybe(a['val'])} (new count ${formatMaybe(a['next'])}).`;
    case 'prefix':
      return `Prefix sum: count[${formatMaybe(a['k'])}] = ${formatMaybe(a['prev'])} + ${formatMaybe(a['prevBucket'])} = ${formatMaybe(a['next'])}.`;
    case 'place':
      return `Place arr[${formatMaybe(a['i'])}] = ${formatMaybe(a['val'])} at output[${formatMaybe(a['pos'])}] (bucket ${formatMaybe(a['bucket'])} decremented to ${formatMaybe(a['pos'])}).`;
    case 'copyBack':
      return `Copy output[${formatMaybe(a['i'])}] = ${formatMaybe(a['val'])} back to arr[${formatMaybe(a['i'])}].`;
    case 'done':
      return `Sorted ${formatMaybe(a['n'])} integers in O(n + k) time.`;
    default:
      return note.key;
  }
}

export const COUNTING_SORT_META: AlgorithmMeta = {
  id: 'counting-sort',
  name: 'Counting Sort',
  slug: 'counting',
  fileName: 'countingSort.ts',
  category: 'sorting',
  complexity: {
    bestTime: 'O(n + k)',
    averageTime: 'O(n + k)',
    worstTime: 'O(n + k)',
    space: 'O(n + k)',
  },
  stable: true,
  inPlace: false,
  maxElementsEngine: 2000,
  maxElementsUi: 2000,
  requireIntegers: true,
  maxRange: COUNTING_MAX_RANGE,
  extraArrays: [
    { id: 'count', label: 'count (frequency / prefix)', indexOffsetVar: 'min' },
    { id: 'output', label: 'output (stable placement)' },
  ],
  pointerNames: ['i'],
  description:
    'Non-comparison stable integer sort using frequency counts shifted by min, prefix sums, and right-to-left placement into an output array. Requires integers with range ≤ 1,000.',
  formatNote: formatCountingSortNote,
};
