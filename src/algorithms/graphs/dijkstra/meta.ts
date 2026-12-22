import type { EventNote } from '@/core';
import { fmtGraphVal, type GraphMeta } from '../types';

export const DIJKSTRA_META: GraphMeta = {
  id: 'dijkstra',
  name: 'Dijkstra',
  slug: 'dijkstra',
  fileName: 'dijkstra.ts',
  category: 'graphs',
  weighted: true,
  supportsTarget: true,
  rejectNegativeWeights: true,
  maxNodes: 150,
  complexity: {
    bestTime: 'O((V + E) log V)',
    averageTime: 'O((V + E) log V)',
    worstTime: 'O((V + E) log V)',
    space: 'O(V)',
  },
  description:
    'Single-source shortest paths for non-negative weights using decrease-key priority queue relaxations and parallel-edge-safe path tracking.',
  formatNote: (note: EventNote): string => {
    const a = note.args;
    switch (note.key) {
      case 'init':
        return `Initialize Dijkstra at ${String(a['start'])}: dist[${String(a['start'])}] = 0; enqueue (${String(a['start'])}, 0).`;
      case 'pop':
        return `Pop minimum frontier node ${String(a['u'])} with tentative dist = ${fmtGraphVal(a['du'])}.`;
      case 'selfLoop':
        return `Self-loop ${String(a['u'])} → ${String(a['u'])} (w = ${String(a['w'])}): ${String(a['du'])} + ${String(a['w'])} = ${String(a['cand'])} ≥ ${String(a['du'])}; no improvement.`;
      case 'relaxImprove':
        return `Relax ${String(a['u'])} → ${String(a['v'])} (${String(a['edgeId'])}): ${String(a['du'])} + ${String(a['w'])} = ${String(a['cand'])} < ${fmtGraphVal(a['prevDv'])}; set dist[${String(a['v'])}] = ${String(a['cand'])}, pred[${String(a['v'])}] = ${String(a['u'])}.`;
      case 'noImprove':
        return `Relax ${String(a['u'])} → ${String(a['v'])} (${String(a['edgeId'])}): ${String(a['du'])} + ${String(a['w'])} = ${String(a['cand'])} ≥ ${fmtGraphVal(a['prevDv'])}; keep dist[${String(a['v'])}] = ${fmtGraphVal(a['prevDv'])}.`;
      case 'settle':
        return `Settle ${String(a['u'])} with final shortest distance ${fmtGraphVal(a['du'])}.`;
      case 'pathFound':
        return `Shortest path ${String(a['path'])} with total distance ${fmtGraphVal(a['dist'])}.`;
      case 'targetUnreachable':
        return `Target ${String(a['target'])} is unreachable from ${String(a['start'])} (dist = ∞).`;
      case 'done':
        return `Dijkstra complete: settled ${String(a['settled'])} of ${String(a['total'])} node(s)${Number(a['unreachable']) > 0 ? ` (${String(a['unreachable'])} unreachable)` : ''}.`;
      default:
        return note.key;
    }
  },
};
