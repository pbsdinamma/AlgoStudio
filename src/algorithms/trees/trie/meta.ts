import type { EventNote } from '@/core';
import { MAX_TREE_NODES, type TreeMeta } from '../types';

export const TRIE_META: TreeMeta = {
  id: 'trie',
  name: 'Trie',
  slug: 'trie',
  fileName: 'trie.ts',
  category: 'trees',
  maxNodes: MAX_TREE_NODES,
  duplicatePolicy: 'Duplicate words are rejected; node wordCount tracks distinct words in each subtree.',
  complexity: {
    bestTime: 'O(L)',
    averageTime: 'O(L)',
    worstTime: 'O(L)',
    space: 'O(Σ · N)',
  },
  operations: [
    { kind: 'insert', label: 'Insert', needsWord: true },
    { kind: 'search', label: 'Search', needsWord: true },
    { kind: 'prefix', label: 'Prefix', needsWord: true },
    { kind: 'delete', label: 'Delete', needsWord: true, danger: true },
  ],
  description:
    'Prefix tree for lowercase words (a–z) supporting insert, exact search, prefix query, and delete with bottom-up branch pruning.',
  formatNote: (note: EventNote): string => {
    const a = note.args;
    switch (note.key) {
      case 'invalidWord':
        return `Invalid word "${String(a['word'])}": use 1–24 lowercase ASCII letters (a–z).`;
      case 'limit':
        return `Trie limit reached: maximum ${String(a['max'])} nodes allowed.`;
      case 'duplicate':
        return `Duplicate word rejected: "${String(a['word'])}" is already stored in the Trie.`;
      case 'step':
        return `Traverse edge '${String(a['ch'])}' (${String(a['word'])}).`;
      case 'createNode':
        return `Create new Trie node for '${String(a['ch'])}' (${String(a['nodes'])} nodes total).`;
      case 'markEnd':
        return `Inserted "${String(a['word'])}" and marked terminal node (EOW).`;
      case 'found':
        return `Found exact word "${String(a['word'])}".`;
      case 'notFound':
        return `Word "${String(a['word'])}" not found (${String(a['reason'])}).`;
      case 'prefixResult':
        return `Prefix "${String(a['prefix'])}" matches ${String(a['count'])} word(s): [${String(a['matches'])}].`;
      case 'prefixNone':
        return `No stored words start with prefix "${String(a['prefix'])}".`;
      case 'unmarkEnd':
        return `Unmarked end-of-word flag on "${String(a['word'])}" and decremented subtree counts.`;
      case 'prune':
        return `Pruned unused node '${String(a['ch'])}' (not EOW and has 0 children).`;
      case 'deleteDone':
        return `Deleted "${String(a['word'])}" (pruned ${String(a['pruned'])} node(s)).`;
      default:
        return note.key;
    }
  },
};
