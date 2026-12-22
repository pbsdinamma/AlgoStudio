import type { EventNote } from '@/core';
import { type GraphMeta } from '../types';

export const PRIM_META: GraphMeta = {
  id: 'prim',
  name: 'Prim',
  slug: 'prim',
  fileName: 'prim.ts',
  category: 'graphs',
  weighted: true,
  supportsTarget: false,
  rejectNegativeWeights: false,
  requireUndirected: true,
  requiresStart: true,
  subLabelMode: 'component',
  maxNodes: 150,
  complexity: {
    bestTime: 'O(E log V)',
    averageTime: 'O(E log V)',
    worstTime: 'O(E log V)',
    space: 'O(V + E)',
  },
  description:
    'Minimum spanning tree / forest growing from a start vertex over undirected weighted graphs using a priority queue of frontier edges.',
  formatNote: (note: EventNote): string => {
    const a = note.args;
    switch (note.key) {
      case 'startComp':
        return `Start component ${String(a['comp'])} at node ${String(a['node'])}; push incident frontier edges.`;
      case 'popEdge':
        return `Pop minimum frontier edge ${String(a['u'])} – ${String(a['v'])} (${String(a['edgeId'])}, w = ${String(a['w'])}).`;
      case 'skipCycle':
        return `Skip ${String(a['u'])} – ${String(a['v'])} (${String(a['edgeId'])}): ${String(a['v'])} is already in the tree.`;
      case 'acceptEdge':
        return `Accept ${String(a['u'])} – ${String(a['v'])} (${String(a['edgeId'])}, w = ${String(a['w'])}); total weight = ${String(a['totalWeight'])}.`;
      case 'doneMst':
        return `MST complete: ${String(a['edges'])} edge(s), total weight = ${String(a['totalWeight'])}.`;
      case 'doneForest':
        return `Graph is disconnected — spanning forest built: ${String(a['components'])} components, ${String(a['edges'])} edge(s), total weight = ${String(a['totalWeight'])}.`;
      default:
        return note.key;
    }
  },
};
