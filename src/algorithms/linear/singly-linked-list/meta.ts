import type { EventNote } from '@/core';
import { fmtVal } from '../traceHelper';
import type { LinearMeta } from '../types';

export const SLL_META: LinearMeta = {
  id: 'singly-linked-list',
  name: 'Singly Linked List',
  slug: 'singly-linked-list',
  fileName: 'singlyLinkedList.ts',
  category: 'linear',
  hasCapacity: false,
  defaultCapacity: 0,
  maxCapacity: 0,
  isLinkedList: true,
  isDoubly: false,
  complexity: {
    bestTime: 'O(1) head/tail',
    averageTime: 'O(n)',
    worstTime: 'O(n)',
    space: 'O(n)',
  },
  operations: [
    { kind: 'insertHead', label: 'Insert Head', needsValue: true },
    { kind: 'insertTail', label: 'Insert Tail', needsValue: true },
    { kind: 'insertAt', label: 'Insert At', needsIndex: true, needsValue: true },
    { kind: 'deleteAt', label: 'Delete Index', needsIndex: true, danger: true },
    { kind: 'search', label: 'Search', needsValue: true },
    { kind: 'traverse', label: 'Traverse' },
    { kind: 'reverse', label: 'Reverse' },
  ],
  description:
    'Dynamic singly linked list with head and tail anchors, supporting insert, delete, search, traverse, and in-place reversal with zero orphaned nodes.',
  formatNote: (note: EventNote): string => {
    const a = note.args;
    switch (note.key) {
      case 'underflow':
        return 'List underflow: list is empty (size = 0); cannot delete.';
      case 'invalidIndex':
        return `Invalid index ${fmtVal(a['index'])}: expected ${fmtVal(a['min'])}..${fmtVal(a['max'])}.`;
      case 'insertHead':
        return `Insert ${fmtVal(a['val'])} at head (size = ${fmtVal(a['size'])}).`;
      case 'insertTail':
        return `Insert ${fmtVal(a['val'])} at tail (size = ${fmtVal(a['size'])}).`;
      case 'walk':
        return `Visit index ${fmtVal(a['idx'])} (value ${fmtVal(a['val'])}).`;
      case 'insertLink':
        return `Insert ${fmtVal(a['val'])} at index ${fmtVal(a['index'])} and relink predecessor.`;
      case 'unlink':
        return `Unlink node at index ${fmtVal(a['index'])} (value ${fmtVal(a['val'])}) before removal.`;
      case 'remove':
        return `Removed node with value ${fmtVal(a['val'])} (size = ${fmtVal(a['size'])}).`;
      case 'searchStep':
        return `Compare node[${fmtVal(a['idx'])}] = ${fmtVal(a['val'])} against target ${fmtVal(a['target'])}.`;
      case 'found':
        return `Found target ${fmtVal(a['target'])} at index ${fmtVal(a['idx'])}.`;
      case 'notFound':
        return `Target ${fmtVal(a['target'])} not found after scanning ${fmtVal(a['size'])} node(s).`;
      case 'traverseDone':
        return `Traversed all ${fmtVal(a['size'])} node(s) from head to null.`;
      case 'reverseInit':
        return 'Begin in-place reversal: prev = null, cur = head.';
      case 'reverseStep':
        return `Flip next pointer of node value ${fmtVal(a['val'])} backward.`;
      case 'reverseDone':
        return `Reversal complete: swapped head and tail across ${fmtVal(a['size'])} node(s).`;
      default:
        return note.key;
    }
  },
};
