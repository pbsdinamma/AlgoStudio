import type { Id } from '@/core';
import { buildSortedAdjacency, compareIds, type GraphRunInput } from '../types';

export interface TopoSortPlainResult {
  readonly order: readonly Id[];
  readonly hasCycle: boolean;
}

/** Independent Kahn's topological sort reference solver. */
export function topologicalSortPlain(input: GraphRunInput): TopoSortPlainResult {
  if (!input.graph.directed) {
    throw new Error('Topological Sort requires a directed graph.');
  }
  const adj = buildSortedAdjacency(input.graph);
  const inDeg = new Map<Id, number>();
  for (const n of input.graph.nodes) inDeg.set(n.id, 0);
  for (const e of input.graph.edges) {
    inDeg.set(e.to, (inDeg.get(e.to) ?? 0) + 1);
  }

  const ready = [...input.graph.nodes]
    .map((n) => n.id)
    .filter((id) => (inDeg.get(id) ?? 0) === 0)
    .sort(compareIds);
  const order: Id[] = [];

  while (ready.length > 0) {
    const u = ready.shift()!;
    order.push(u);
    for (const e of adj.get(u) ?? []) {
      const next = (inDeg.get(e.to) ?? 0) - 1;
      inDeg.set(e.to, next);
      if (next === 0) {
        ready.push(e.to);
        ready.sort(compareIds);
      }
    }
  }

  return {
    order,
    hasCycle: order.length < input.graph.nodes.length,
  };
}
