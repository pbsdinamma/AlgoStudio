import type { EventNote } from '@/core';
import { fmtVal } from '../traceHelper';
import type { LinearMeta } from '../types';

export const QUEUE_META: LinearMeta = {
  id: 'queue',
  name: 'Queue',
  slug: 'queue',
  fileName: 'queue.ts',
  category: 'linear',
  hasCapacity: true,
  defaultCapacity: 8,
  maxCapacity: 16,
  isLinkedList: false,
  complexity: {
    bestTime: 'O(1)',
    averageTime: 'O(1) enq / O(n) deq',
    worstTime: 'O(n)',
    space: 'O(n)',
  },
  operations: [
    { kind: 'enqueue', label: 'Enqueue', needsValue: true },
    { kind: 'dequeue', label: 'Dequeue', danger: true },
    { kind: 'front', label: 'Front' },
  ],
  description:
    'FIFO array-backed queue (shifts left on dequeue; see Circular Queue for O(1) wrap-around). Supports capacity 1.',
  formatNote: (note: EventNote): string => {
    const a = note.args;
    switch (note.key) {
      case 'overflow':
        return `Queue overflow: size (${fmtVal(a['size'])}) equals capacity (${fmtVal(a['cap'])}); cannot enqueue ${fmtVal(a['val'])}.`;
      case 'underflow':
        return `Queue underflow: queue is empty (size = 0); cannot ${fmtVal(a['op'])}.`;
      case 'enqueue':
        return `Enqueue ${fmtVal(a['val'])} at rear index ${fmtVal(a['idx'])} (size ${fmtVal(a['size'])}/${fmtVal(a['cap'])}).`;
      case 'dequeueRead':
        return `Read front value ${fmtVal(a['val'])} at index 0.`;
      case 'shift':
        return `Shift arr[${fmtVal(a['from'])}] = ${fmtVal(a['val'])} left to index ${fmtVal(a['to'])}.`;
      case 'clearRear':
        return `Dequeue complete: cleared rear slot ${fmtVal(a['cleared'])} (size = ${fmtVal(a['size'])}).`;
      case 'front':
        return `Front element: arr[0] = ${fmtVal(a['val'])}.`;
      default:
        return note.key;
    }
  },
};
