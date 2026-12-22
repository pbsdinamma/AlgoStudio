import type { EventNote } from '@/core';
import { type GraphMeta } from '../types';

export const KRUSKAL_META: GraphMeta = {
  id: 'kruskal',
  name: 'Kruskal',
  slug: 'kruskal',
  fileName: 'kruskal.ts',
  category: 'graphs',
  weighted: true,
  supportsTarget: false,
  rejectNegativeWeights: false,
  requireUndirected: true,
  requiresStart: false,
  subLabelMode: 'component',
  maxNodes: 150,
  complexity: {
    bestTime: 'O(E log E)',
    averageTime: 'O(E log E)',
    worstTime: 'O(E log E)',
    space: 'O(V + E)',
  },
  description:
    'Minimum spanning tree / forest sorting all undirected edges by weight and merging components with path-compressed Union-Find.',
  formatNote: (note: EventNote): string => {
    const a = note.args;
    switch (note.key) {
      case 'init':
        return `Initialized ${String(a['nodes'])} disjoint singleton sets and sorted ${String(a['edges'])} edge(s) by weight.`;
      case 'findRoots':
        return `Edge ${String(a['u'])} – ${String(a['v'])} (${String(a['edgeId'])}, w = ${String(a['w'])}): find(${String(a['u'])}) = ${String(a['ru'])}, find(${String(a['v'])}) = ${String(a['rv'])}.`;
      case 'acceptEdge':
        return `Union(${String(a['ru'])}, ${String(a['rv'])}) — accept ${String(a['u'])} – ${String(a['v'])} (w = ${String(a['w'])}); total weight = ${String(a['totalWeight'])}.`;
      case 'skipCycle':
        return `Skip ${String(a['u'])} – ${String(a['v'])} (${String(a['edgeId'])}): same root ${String(a['ru'])} — would form a cycle.`;
      case 'doneMst':
        return `MST complete: ${String(a['edges'])} edge(s), total weight = ${String(a['totalWeight'])}.`;
      case 'doneForest':
        return `Graph is disconnected — spanning forest built: ${String(a['components'])} components, ${String(a['edges'])} edge(s), total weight = ${String(a['totalWeight'])}.`;
      default:
        return note.key;
    }
  },
};
