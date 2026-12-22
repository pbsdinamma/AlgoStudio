import type { EventNote } from '@/core';
import { fmtGraphVal, MAX_FLOYD_WARSHALL_NODES, type GraphMeta } from '../types';

export const FLOYD_WARSHALL_META: GraphMeta = {
  id: 'floyd-warshall',
  name: 'Floyd-Warshall',
  slug: 'floyd-warshall',
  fileName: 'floydWarshall.ts',
  category: 'graphs',
  weighted: true,
  supportsTarget: true,
  rejectNegativeWeights: false,
  requiresStart: true,
  subLabelMode: 'none',
  maxNodes: MAX_FLOYD_WARSHALL_NODES,
  complexity: {
    bestTime: 'O(V³)',
    averageTime: 'O(V³)',
    worstTime: 'O(V³)',
    space: 'O(V²)',
  },
  description:
    'All-pairs shortest paths matrix DP with next-hop path reconstruction and diagonal negative-cycle detection (up to 25 nodes).',
  formatNote: (note: EventNote): string => {
    const a = note.args;
    switch (note.key) {
      case 'init':
        return `Initialized ${String(a['n'])}×${String(a['n'])} dist and next matrices from direct edges (parallel edges keep minimum weight).`;
      case 'phaseK':
        return `Intermediate vertex k = ${String(a['k'])} (${String(a['idx'])}/${String(a['n'])}): testing paths i → ${String(a['k'])} → j.`;
      case 'relaxImprove':
        return `Update dist[${String(a['i'])}, ${String(a['j'])}] via ${String(a['k'])}: ${fmtGraphVal(a['dik'])} + ${fmtGraphVal(a['dkj'])} = ${String(a['cand'])} < ${fmtGraphVal(a['prev'])}; next[${String(a['i'])}, ${String(a['j'])}] = ${String(a['nextLabel'])}.`;
      case 'noImprove':
        return `Keep dist[${String(a['i'])}, ${String(a['j'])}] = ${fmtGraphVal(a['prev'])}: via ${String(a['k'])} gives ${fmtGraphVal(a['dik'])} + ${fmtGraphVal(a['dkj'])} = ${String(a['cand'])}.`;
      case 'negCycle':
        return `Negative cycle detected on diagonal: ${String(a['nodes'])} have dist[i][i] < 0.`;
      case 'pathFound':
        return `Reconstructed path ${String(a['path'])} with total distance ${fmtGraphVal(a['dist'])}.`;
      case 'targetUnreachable':
        return `No path from ${String(a['start'])} to ${String(a['target'])} (dist = ∞).`;
      case 'done':
        return `Floyd-Warshall complete for ${String(a['n'])} nodes (${String(a['relaxations'])} matrix update(s), no negative cycle).`;
      default:
        return note.key;
    }
  },
};
