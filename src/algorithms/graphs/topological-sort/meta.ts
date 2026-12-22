import type { EventNote } from '@/core';
import { type GraphMeta } from '../types';

export const TOPO_SORT_META: GraphMeta = {
  id: 'topological-sort',
  name: 'Topological Sort',
  slug: 'topological-sort',
  fileName: 'topologicalSort.ts',
  category: 'graphs',
  weighted: false,
  supportsTarget: false,
  rejectNegativeWeights: false,
  requireDirected: true,
  requiresStart: false,
  subLabelMode: 'inDegree',
  maxNodes: 150,
  complexity: {
    bestTime: 'O(V + E)',
    averageTime: 'O(V + E)',
    worstTime: 'O(V + E)',
    space: 'O(V)',
  },
  description:
    "Kahn's algorithm for directed acyclic graphs (DAGs) tracking live in-degrees, zero in-degree queue, and directed cycle detection.",
  formatNote: (note: EventNote): string => {
    const a = note.args;
    switch (note.key) {
      case 'init':
        return `Computed in-degrees; enqueued ${String(a['readyCount'])} zero in-degree node(s): [${String(a['ready'])}].`;
      case 'dequeue':
        return `Dequeue ${String(a['u'])} and append to topological order (position ${String(a['pos'])}).`;
      case 'decInDegree':
        return `Remove edge ${String(a['u'])} → ${String(a['v'])}: inDegree[${String(a['v'])}] = ${String(a['deg'])}${Number(a['deg']) === 0 ? ' — enqueue!' : '.'}`;
      case 'cycle':
        return `Cycle detected! ${String(a['remaining'])} node(s) still have inDegree > 0. Cycle: ${String(a['cycle'])}.`;
      case 'done':
        return `Topological order complete: ${String(a['order'])}.`;
      default:
        return note.key;
    }
  },
};
