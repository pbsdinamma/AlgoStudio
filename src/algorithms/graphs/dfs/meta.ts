import type { EventNote } from '@/core';
import type { GraphMeta } from '../types';

export const DFS_META: GraphMeta = {
  id: 'dfs',
  name: 'DFS',
  slug: 'dfs',
  fileName: 'dfs.ts',
  category: 'graphs',
  weighted: false,
  supportsTarget: false,
  rejectNegativeWeights: false,
  maxNodes: 150,
  complexity: {
    bestTime: 'O(V + E)',
    averageTime: 'O(V + E)',
    worstTime: 'O(V + E)',
    space: 'O(V)',
  },
  description:
    'Iterative depth-first traversal mirroring recursive call frames and discovery/finish timestamps, breaking ties by stable node id.',
  formatNote: (note: EventNote): string => {
    const a = note.args;
    switch (note.key) {
      case 'enter':
        return `Enter dfs(${String(a['u'])}) at depth ${String(a['depth'])}: discovered = ${String(a['disc'])}, order #${String(a['order'])}.`;
      case 'selfLoop':
        return `Inspect self-loop ${String(a['u'])} → ${String(a['u'])}; ignored (already active on call stack).`;
      case 'treeEdge':
        return `Follow tree edge ${String(a['u'])} → ${String(a['v'])} (pred[${String(a['v'])}] = ${String(a['u'])}).`;
      case 'skipVisited':
        return `Edge ${String(a['u'])} → ${String(a['v'])}: ${String(a['v'])} already discovered (skip non-tree edge).`;
      case 'finish':
        return `Finish dfs(${String(a['u'])}): finished = ${String(a['fin'])}; pop call frame.`;
      case 'done':
        return `DFS complete: visited ${String(a['visited'])} of ${String(a['total'])} node(s)${Number(a['unreachable']) > 0 ? ` (${String(a['unreachable'])} unreachable)` : ''}.`;
      default:
        return note.key;
    }
  },
};
