import type { EventNote } from '@/core';
import { MAX_TREE_NODES, type TreeMeta } from '../types';

export const AVL_META: TreeMeta = {
  id: 'avl',
  name: 'AVL Tree',
  slug: 'avl',
  fileName: 'avl.ts',
  category: 'trees',
  maxNodes: MAX_TREE_NODES,
  duplicatePolicy: 'Duplicate keys are rejected. Balance factor bf = height(right) - height(left).',
  complexity: {
    bestTime: 'O(log n)',
    averageTime: 'O(log n)',
    worstTime: 'O(log n)',
    space: 'O(log n)',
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
    'Self-balancing BST maintaining |bf| ≤ 1 (bf = h(right) - h(left)) with LL, RR, LR, and RL rotations shown as distinct steps.',
  formatNote: (note: EventNote): string => {
    const a = note.args;
    switch (note.key) {
      case 'limit':
        return `Tree limit reached: maximum ${String(a['max'])} nodes allowed.`;
      case 'insertRoot':
        return `Insert ${String(a['key'])} as AVL root (h = 1, bf = 0).`;
      case 'step':
        return `Compare ${String(a['key'])} with ${String(a['curKey'])} → go ${String(a['dir'])}.`;
      case 'duplicate':
        return `Duplicate key rejected: ${String(a['key'])} already exists in the AVL tree.`;
      case 'insertLeaf':
        return `Attach ${String(a['key'])} as ${String(a['dir'])} child of ${String(a['parentKey'])} (size = ${String(a['size'])}).`;
      case 'updateBf':
        return `Update ${String(a['key'])}: height = ${String(a['h'])}, bf = ${String(a['bf'])}.`;
      case 'rotateLL':
        return `LL imbalance at ${String(a['pivot'])} (bf = -2, left bf ≤ 0): right-rotate ${String(a['pivot'])}, promote ${String(a['promoted'])}.`;
      case 'rotateRR':
        return `RR imbalance at ${String(a['pivot'])} (bf = +2, right bf ≥ 0): left-rotate ${String(a['pivot'])}, promote ${String(a['promoted'])}.`;
      case 'detectLR':
        return `LR imbalance detected at ${String(a['pivot'])} (bf = -2, left bf = +1): performing left rotation on ${String(a['child'])}, then right rotation on ${String(a['pivot'])}.`;
      case 'rotateLR1':
        return `LR step 1/2: left-rotate ${String(a['pivot'])} to promote ${String(a['promoted'])}.`;
      case 'rotateLR2':
        return `LR step 2/2: right-rotate ${String(a['pivot'])} to promote ${String(a['promoted'])}.`;
      case 'detectRL':
        return `RL imbalance detected at ${String(a['pivot'])} (bf = +2, right bf = -1): performing right rotation on ${String(a['child'])}, then left rotation on ${String(a['pivot'])}.`;
      case 'rotateRL1':
        return `RL step 1/2: right-rotate ${String(a['pivot'])} to promote ${String(a['promoted'])}.`;
      case 'rotateRL2':
        return `RL step 2/2: left-rotate ${String(a['pivot'])} to promote ${String(a['promoted'])}.`;
      case 'searchStep':
        return `Search ${String(a['key'])}: compare against ${String(a['curKey'])}, move ${String(a['dir'])}.`;
      case 'found':
        return `Found key ${String(a['key'])} (h = ${String(a['h'])}, bf = ${String(a['bf'])}).`;
      case 'notFound':
        return `Key ${String(a['key'])} was not found in the AVL tree.`;
      case 'deleteNode':
        return `Removed ${String(a['key'])} (${String(a['case'])}); size = ${String(a['size'])}.`;
      case 'replaceKey':
        return `Replace ${String(a['oldKey'])} with inorder successor ${String(a['succKey'])}.`;
      case 'visit':
        return `${String(a['order'])} visit: ${String(a['key'])} (#${String(a['step'])}).`;
      case 'traverseDone':
        return `${String(a['order'])} traversal complete: [${String(a['seq'])}].`;
      default:
        return note.key;
    }
  },
};
