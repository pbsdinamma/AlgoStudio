import type { EventNote } from '@/core';
import type { GraphMeta } from '../types';

export const BFS_META: GraphMeta = {
  id: 'bfs',
  name: 'BFS',
  slug: 'bfs',
  fileName: 'bfs.ts',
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
    'Breadth-first traversal exploring vertices in FIFO layer order from the start node, breaking neighbor ties by stable node id.',
  formatNote: (note: EventNote): string => {
    const a = note.args;
    switch (note.key) {
      case 'init':
        return `Initialize BFS at ${String(a['start'])}: set dist = 0 and enqueue ${String(a['start'])}.`;
      case 'dequeue':
        return `Dequeue ${String(a['u'])} (layer dist = ${String(a['dist'])}) and append to visit order (#${String(a['order'])}).`;
      case 'selfLoop':
        return `Inspect self-loop ${String(a['u'])} → ${String(a['u'])}; ignored because ${String(a['u'])} is already discovered.`;
      case 'discover':
        return `Discover ${String(a['v'])} from ${String(a['u'])}: dist[${String(a['v'])}] = ${String(a['dist'])}, pred[${String(a['v'])}] = ${String(a['u'])}; enqueue ${String(a['v'])}.`;
      case 'skipVisited':
        return `Edge ${String(a['u'])} → ${String(a['v'])}: ${String(a['v'])} was already discovered (skip).`;
      case 'settle':
        return `Finished scanning all outgoing edges of ${String(a['u'])}.`;
      case 'done':
        return `BFS complete: visited ${String(a['visited'])} of ${String(a['total'])} node(s)${Number(a['unreachable']) > 0 ? ` (${String(a['unreachable'])} unreachable)` : ''}.`;
      default:
        return note.key;
    }
  },
};
