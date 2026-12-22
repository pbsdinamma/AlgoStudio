import type { EventNote } from '@/core';
import { fmtVal } from '../traceHelper';
import type { LinearMeta } from '../types';

export const CIRCULAR_QUEUE_META: LinearMeta = {
  id: 'circular-queue',
  name: 'Circular Queue',
  slug: 'circular-queue',
  fileName: 'circularQueue.ts',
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
    { kind: 'enqueue', label: 'Enqueue', needsValue: true },
    { kind: 'dequeue', label: 'Dequeue', danger: true },
    { kind: 'front', label: 'Front' },
  ],
  description:
    'O(1) ring buffer using modulo wrap-around for head and tail. Explicit size distinguishes FULL from EMPTY when head === tail (including capacity 1).',
  formatNote: (note: EventNote): string => {
    const a = note.args;
    switch (note.key) {
      case 'overflow':
        return `Ring FULL overflow: size (${fmtVal(a['size'])}) == capacity (${fmtVal(a['cap'])}) even though head = ${fmtVal(a['head'])} and tail = ${fmtVal(a['tail'])}; cannot enqueue ${fmtVal(a['val'])}.`;
      case 'underflow':
        return `Ring EMPTY underflow: size = 0 (head = ${fmtVal(a['head'])}, tail = ${fmtVal(a['tail'])}); cannot ${fmtVal(a['op'])}.`;
      case 'enqueue':
        return `Enqueue ${fmtVal(a['val'])} at tail slot ${fmtVal(a['slot'])}; tail advances modulo ${fmtVal(a['cap'])} to ${fmtVal(a['nextTail'])} (size ${fmtVal(a['size'])}/${fmtVal(a['cap'])}).`;
      case 'dequeueRead':
        return `Read front value ${fmtVal(a['val'])} at head slot ${fmtVal(a['head'])}.`;
      case 'dequeueDone':
        return `Dequeue complete: cleared slot ${fmtVal(a['cleared'])}; head advances modulo ${fmtVal(a['cap'])} to ${fmtVal(a['nextHead'])} (size ${fmtVal(a['size'])}/${fmtVal(a['cap'])}).`;
      case 'front':
        return `Front element at head slot ${fmtVal(a['head'])}: ${fmtVal(a['val'])}.`;
      default:
        return note.key;
    }
  },
};
