import type { EventNote } from '@/core';
import { fmtVal } from '../traceHelper';
import type { LinearMeta } from '../types';

export const DEQUE_META: LinearMeta = {
  id: 'deque',
  name: 'Deque',
  slug: 'deque',
  fileName: 'deque.ts',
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
    { kind: 'pushFront', label: 'Push Front', needsValue: true },
    { kind: 'pushBack', label: 'Push Back', needsValue: true },
    { kind: 'popFront', label: 'Pop Front', danger: true },
    { kind: 'popBack', label: 'Pop Back', danger: true },
    { kind: 'peekFront', label: 'Peek Front' },
    { kind: 'peekBack', label: 'Peek Back' },
  ],
  description:
    'Double-ended circular queue supporting O(1) push, pop, and peek at both front and back. Supports capacity 1.',
  formatNote: (note: EventNote): string => {
    const a = note.args;
    switch (note.key) {
      case 'overflow':
        return `Deque overflow: size (${fmtVal(a['size'])}) == capacity (${fmtVal(a['cap'])}); cannot ${fmtVal(a['op'])}(${fmtVal(a['val'])}).`;
      case 'underflow':
        return `Deque underflow: deque is empty (size = 0); cannot ${fmtVal(a['op'])}.`;
      case 'pushFront':
        return `Push ${fmtVal(a['val'])} at front slot ${fmtVal(a['slot'])} (size ${fmtVal(a['size'])}/${fmtVal(a['cap'])}).`;
      case 'pushBack':
        return `Push ${fmtVal(a['val'])} at back slot ${fmtVal(a['slot'])} (size ${fmtVal(a['size'])}/${fmtVal(a['cap'])}).`;
      case 'popFront':
        return `Pop front value ${fmtVal(a['val'])} from slot ${fmtVal(a['slot'])} (new head = ${fmtVal(a['head'])}, size = ${fmtVal(a['size'])}).`;
      case 'popBack':
        return `Pop back value ${fmtVal(a['val'])} from slot ${fmtVal(a['slot'])} (new tail = ${fmtVal(a['tail'])}, size = ${fmtVal(a['size'])}).`;
      case 'peekFront':
        return `Peek front: slot ${fmtVal(a['slot'])} = ${fmtVal(a['val'])}.`;
      case 'peekBack':
        return `Peek back: slot ${fmtVal(a['slot'])} = ${fmtVal(a['val'])}.`;
      default:
        return note.key;
    }
  },
};
