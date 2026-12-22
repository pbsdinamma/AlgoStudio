import type { Id } from '@/core';
import { buildSortedAdjacency, compareIds, type GraphRunInput } from '../types';

export interface MstPlainResult {
  readonly mstEdgeIds: readonly Id[];
  readonly totalWeight: number;
  readonly componentCount: number;
}

/** Independent Prim reference solver for differential testing. */
export function primPlain(input: GraphRunInput): MstPlainResult {
  if (input.graph.directed) {
    throw new Error('Prim requires an undirected graph.');
  }
  const adj = buildSortedAdjacency(input.graph);
  const visited = new Set<Id>();
  const mstEdgeIds: Id[] = [];
  let totalWeight = 0;
  let componentCount = 0;

  const nodeIds = [...input.graph.nodes].map((n) => n.id).sort(compareIds);
  const order = input.graph.nodes.some((n) => n.id === input.startId)
    ? [input.startId, ...nodeIds.filter((id) => id !== input.startId)]
    : nodeIds;

  for (const seed of order) {
    if (visited.has(seed)) continue;
    componentCount += 1;
    visited.add(seed);
    const pq: { edgeId: Id; from: Id; to: Id; weight: number }[] = [];
    for (const e of adj.get(seed) ?? []) {
      if (e.to !== seed) pq.push({ edgeId: e.edgeId, from: seed, to: e.to, weight: e.weight });
    }

    while (pq.length > 0) {
      pq.sort(
        (a, b) =>
          a.weight - b.weight ||
          compareIds(a.to, b.to) ||
          compareIds(a.edgeId, b.edgeId),
      );
      const best = pq.shift()!;
      if (visited.has(best.to)) continue;
      visited.add(best.to);
      mstEdgeIds.push(best.edgeId);
      totalWeight = Number((totalWeight + best.weight).toFixed(6));
      for (const e of adj.get(best.to) ?? []) {
        if (!visited.has(e.to)) {
          pq.push({ edgeId: e.edgeId, from: best.to, to: e.to, weight: e.weight });
        }
      }
    }
  }

  return { mstEdgeIds, totalWeight, componentCount };
}
