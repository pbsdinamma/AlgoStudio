import type { EventNote } from '@/core';
import { fmtGraphVal, type GraphMeta } from '../types';

export const BELLMAN_FORD_META: GraphMeta = {
  id: 'bellman-ford',
  name: 'Bellman-Ford',
  slug: 'bellman-ford',
  fileName: 'bellmanFord.ts',
  category: 'graphs',
  weighted: true,
  supportsTarget: true,
  rejectNegativeWeights: false,
  requiresStart: true,
  subLabelMode: 'dist',
  maxNodes: 150,
  complexity: {
    bestTime: 'O(E)',
    averageTime: 'O(V · E)',
    worstTime: 'O(V · E)',
    space: 'O(V)',
  },
  description:
    'Single-source shortest paths supporting negative edge weights with early exit and reachable negative-cycle detection and highlighting.',
  formatNote: (note: EventNote): string => {
    const a = note.args;
    switch (note.key) {
      case 'init':
        return `Initialize Bellman-Ford at ${String(a['start'])}: dist[${String(a['start'])}] = 0; up to ${String(a['maxPasses'])} relaxation pass(es).`;
      case 'passStart':
        return `Pass ${String(a['pass'])} / ${String(a['maxPasses'])}: scanning ${String(a['edgeCount'])} directed edge(s).`;
      case 'relaxImprove':
        return `Pass ${String(a['pass'])} — relax ${String(a['u'])} → ${String(a['v'])} (${String(a['edgeId'])}): ${fmtGraphVal(a['du'])} + ${String(a['w'])} = ${String(a['cand'])} < ${fmtGraphVal(a['prevDv'])}; update dist[${String(a['v'])}].`;
      case 'noImprove':
        return `Pass ${String(a['pass'])} — edge ${String(a['u'])} → ${String(a['v'])} (${String(a['edgeId'])}): ${fmtGraphVal(a['du'])} + ${String(a['w'])} = ${String(a['cand'])} ≥ ${fmtGraphVal(a['prevDv'])}; no improvement.`;
      case 'earlyExit':
        return `Pass ${String(a['pass'])} made zero relaxations — converged early.`;
      case 'negCycle':
        return `Reachable negative cycle detected! ${String(a['cycle'])} (edge ${String(a['edgeId'])} still relaxes on pass V).`;
      case 'pathFound':
        return `Shortest path ${String(a['path'])} with total distance ${fmtGraphVal(a['dist'])}.`;
      case 'targetUnreachable':
        return `Target ${String(a['target'])} is unreachable from ${String(a['start'])} (dist = ∞).`;
      case 'done':
        return `Bellman-Ford complete in ${String(a['passes'])} pass(es): ${String(a['reachable'])} of ${String(a['total'])} node(s) reachable, no reachable negative cycle.`;
      default:
        return note.key;
    }
  },
};
