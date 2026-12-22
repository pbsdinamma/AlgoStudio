import type { EventNote } from '@/core';
import { fmtVal } from '../traceHelper';
import type { LinearMeta } from '../types';

export const STACK_META: LinearMeta = {
  id: 'stack',
  name: 'Stack',
  slug: 'stack',
  fileName: 'stack.ts',
  category: 'linear',
  hasCapacity: true,
  defaultCapacity: 8,
  maxCapacity: 16,
  isLinkedList: false,
  complexity: {
    bestTime: 'O(1)',
    averageTime: 'O(1)',
    worstTime: 'O(1)',
    space: 'O(n)',
  },
  operations: [
    { kind: 'push', label: 'Push', needsValue: true },
    { kind: 'pop', label: 'Pop', danger: true },
    { kind: 'peek', label: 'Peek' },
  ],
  description:
    'LIFO fixed-capacity stack supporting push, pop, and peek at top. Supports capacity 1 and explains overflow and underflow explicitly.',
  formatNote: (note: EventNote): string => {
    const a = note.args;
    switch (note.key) {
      case 'overflow':
        return `Stack overflow: size (${fmtVal(a['size'])}) equals capacity (${fmtVal(a['cap'])}); cannot push ${fmtVal(a['val'])}.`;
      case 'underflow':
        return `Stack underflow: stack is empty (size = 0); cannot ${fmtVal(a['op'])}.`;
      case 'push':
        return `Push ${fmtVal(a['val'])} at top index ${fmtVal(a['top'])} (size ${fmtVal(a['size'])}/${fmtVal(a['cap'])}).`;
      case 'popRead':
        return `Read top value ${fmtVal(a['val'])} from index ${fmtVal(a['top'])}.`;
      case 'popClear':
        return `Pop complete: cleared slot ${fmtVal(a['cleared'])} (new top = ${fmtVal(a['top'])}, size = ${fmtVal(a['size'])}).`;
      case 'peek':
        return `Peek top: arr[${fmtVal(a['top'])}] = ${fmtVal(a['val'])}.`;
      default:
        return note.key;
    }
  },
};
