import type { EventNote } from '@/core';
import type { AlgorithmMeta } from '../types';

function formatValue(val: unknown): string {
  if (val === null || val === undefined) return '—';
  return String(val);
}

export function formatBubbleSortNote(note: EventNote): string {
  const a = note.args;
  switch (note.key) {
    case 'empty':
      return 'Array is empty — nothing to sort.';
    case 'single':
      return `Single element arr[0] = ${formatValue(a['v'])} is already sorted.`;
    case 'init':
      return `Starting Bubble Sort on ${formatValue(a['n'])} elements.`;
    case 'pass.start':
      return `Pass ${formatValue(a['pass'])}: scanning unsorted range [0..${formatValue(a['end'])}].`;
    case 'compare': {
      const relation =
        a['result'] === 1 ? '>' : a['result'] === -1 ? '<' : '=';
      const action =
        a['result'] === 1 ? 'will swap.' : 'already in order.';
      return `Compare arr[${formatValue(a['j'])}] = ${formatValue(a['left'])} ${relation} arr[${formatValue(a['j1'])}] = ${formatValue(a['right'])}; ${action}`;
    }
    case 'swap':
      return `Swap arr[${formatValue(a['j'])}] = ${formatValue(a['left'])} and arr[${formatValue(a['j1'])}] = ${formatValue(a['right'])}.`;
    case 'markSorted':
      return `Index ${formatValue(a['idx'])} (value ${formatValue(a['v'])}) is now in its final sorted position.`;
    case 'earlyExit':
      return `No swaps occurred on pass ${formatValue(a['pass'])} — marking remaining prefix sorted and exiting early.`;
    case 'done':
      return `Sorted ${formatValue(a['n'])} elements cleanly.`;
    default:
      return note.key;
  }
}

export const BUBBLE_SORT_META: AlgorithmMeta = {
  id: 'bubble-sort',
  name: 'Bubble Sort',
  fileName: 'bubbleSort.ts',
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
  maxElementsUi: 100, // Phase 2 DOM/SVG cap; lifted to 400 in Phase 3 with Canvas renderer.
  description:
    'Repeatedly steps through the unsorted prefix, swapping adjacent out-of-order elements, with early exit if a pass makes zero swaps.',
  formatNote: formatBubbleSortNote,
};
