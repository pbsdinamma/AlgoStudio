import type { EventNote } from '@/core';
import { MAX_TREE_NODES, type TreeMeta } from '../types';

export const BINARY_HEAP_META: TreeMeta = {
  id: 'binary-heap',
  name: 'Binary Heap',
  slug: 'binary-heap',
  fileName: 'binaryHeap.ts',
  category: 'trees',
  maxNodes: MAX_TREE_NODES,
  duplicatePolicy: 'Duplicate values are allowed in a binary heap.',
  complexity: {
    bestTime: 'O(1) peek / O(n) build',
    averageTime: 'O(log n)',
    worstTime: 'O(log n)',
    space: 'O(1) aux',
  },
  operations: [
    { kind: 'insert', label: 'Insert', needsKey: true },
    { kind: 'extract', label: 'Extract', danger: true },
    { kind: 'buildHeap', label: 'Build Heap', needsList: true },
  ],
  description:
    'Min/Max binary heap backed by a single synced array with insert, extract, and Floyd O(n) bottom-up build-heap.',
  formatNote: (note: EventNote): string => {
    const a = note.args;
    switch (note.key) {
      case 'limit':
        return `Heap limit reached: maximum ${String(a['max'])} nodes allowed.`;
      case 'underflow':
        return 'Heap underflow: heap is empty (size = 0); cannot extract.';
      case 'insert':
        return `Append ${String(a['val'])} at index ${String(a['idx'])} (mode = ${String(a['mode'])}).`;
      case 'siftUpSwap':
        return `Sift up: swap index ${String(a['i'])} (${String(a['a'])}) with parent ${String(a['p'])} (${String(a['b'])}).`;
      case 'siftUpDone':
        return `Heap property satisfied at index ${String(a['i'])}.`;
      case 'extractSwap':
        return `Swap root (${String(a['rootVal'])}) with last element (${String(a['lastVal'])}) at index ${String(a['last'])}.`;
      case 'extractPop':
        return `Extracted ${String(a['val'])} (${String(a['mode'])}); new size = ${String(a['size'])}.`;
      case 'siftDownSwap':
        return `Sift down: swap index ${String(a['i'])} (${String(a['a'])}) with child ${String(a['c'])} (${String(a['b'])}).`;
      case 'buildInit':
        return `Loaded ${String(a['count'])} value(s); starting bottom-up Floyd heapify (${String(a['mode'])}).`;
      case 'modeSwitch':
        return `Switched heap mode to ${String(a['mode'])}; re-heapifying ${String(a['count'])} element(s).`;
      default:
        return note.key;
    }
  },
};
