import type { EventNote } from '@/core';
import { MAX_TREE_NODES, type TreeMeta } from '../types';

export const BST_META: TreeMeta = {
  id: 'bst',
  name: 'Binary Search Tree',
  slug: 'bst',
  fileName: 'bst.ts',
  category: 'trees',
  maxNodes: MAX_TREE_NODES,
  duplicatePolicy: 'Duplicate keys are rejected (strictly unique keys: left < key < right).',
  complexity: {
    bestTime: 'O(log n)',
    averageTime: 'O(log n)',
    worstTime: 'O(n)',
    space: 'O(h)',
  },
  operations: [
    { kind: 'insert', label: 'Insert', needsKey: true },
    { kind: 'delete', label: 'Delete', needsKey: true, danger: true },
    { kind: 'search', label: 'Search', needsKey: true },
    { kind: 'inorder', label: 'In-order' },
    { kind: 'preorder', label: 'Pre-order' },
    { kind: 'postorder', label: 'Post-order' },
    { kind: 'levelorder', label: 'Level-order' },
  ],
  description:
    'Unbalanced binary search tree supporting insert, all delete cases (leaf, 1-child, 2-child successor, root), search, and 4 traversals. Duplicate keys are rejected.',
  formatNote: (note: EventNote): string => {
    const a = note.args;
    switch (note.key) {
      case 'limit':
        return `Tree limit reached: maximum ${String(a['max'])} nodes allowed.`;
      case 'insertRoot':
        return `Insert ${String(a['key'])} as the new root node (size = ${String(a['size'])}).`;
      case 'step':
        return `Compare ${String(a['key'])} with ${String(a['curKey'])} → go ${String(a['dir'])}.`;
      case 'insertLeaf':
        return `Attach ${String(a['key'])} as ${String(a['dir'])} child of ${String(a['parentKey'])} (size = ${String(a['size'])}).`;
      case 'duplicate':
        return `Duplicate key rejected: ${String(a['key'])} already exists in the BST.`;
      case 'found':
        return `Found key ${String(a['key'])} at depth ${String(a['depth'])}.`;
      case 'searchStep':
        return `Search ${String(a['key'])}: compare against ${String(a['curKey'])}, move ${String(a['dir'])}.`;
      case 'notFound':
        return `Key ${String(a['key'])} was not found in the BST.`;
      case 'deleteSimple':
        return `Remove ${String(a['key'])} (${String(a['case'])}); re-link parent to ${String(a['replacement'])} (size = ${String(a['size'])}).`;
      case 'findSuccessor':
        return `Inorder successor step: descend left to ${String(a['curKey'])}.`;
      case 'replaceKey':
        return `Replace ${String(a['oldKey'])} with inorder successor ${String(a['succKey'])}, then remove successor node.`;
      case 'visit':
        return `${String(a['order'])} visit: ${String(a['key'])} (#${String(a['step'])}).`;
      case 'traverseDone':
        return `${String(a['order'])} traversal complete: [${String(a['seq'])}].`;
      default:
        return note.key;
    }
  },
};
