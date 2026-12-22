import { buildSortedAdjacency, compareIds, type GraphTopology } from '../types';

export interface DijkstraReferenceResult {
  readonly dist: ReadonlyMap<string, number | null>;
  readonly pred: ReadonlyMap<string, string | null>;
  readonly predEdge: ReadonlyMap<string, string | null>;
}

/**
 * Independent reference Dijkstra (standard scan-min extraction, O(V^2 + E))
 * for random-graph differential testing against the animated decrease-key run.
 */
export function dijkstraPlain(
  graph: GraphTopology,
  startId: string,
): DijkstraReferenceResult {
  const dist = new Map<string, number | null>();
  const pred = new Map<string, string | null>();
  const predEdge = new Map<string, string | null>();
  const remaining = new Set<string>();

  for (const n of graph.nodes) {
    dist.set(n.id, null);
    pred.set(n.id, null);
    predEdge.set(n.id, null);
    remaining.add(n.id);
  }
  if (!dist.has(startId)) {
    throw new Error(`Start node "${startId}" does not exist.`);
  }
  for (const e of graph.edges) {
    if (!Number.isFinite(e.weight)) {
      throw new Error(`Edge ${e.id} has non-finite weight.`);
    }
    if (e.weight < 0) {
      throw new Error(`Negative weight ${e.weight} on edge ${e.id}.`);
    }
  }

  const adj = buildSortedAdjacency(graph);
  dist.set(startId, 0);

  while (remaining.size > 0) {
    let bestId: string | null = null;
    let bestDist = Infinity;
    for (const id of remaining) {
      const d = dist.get(id);
      if (d === null || d === undefined) continue;
      if (d < bestDist || (d === bestDist && bestId !== null && compareIds(id, bestId) < 0)) {
        bestDist = d;
        bestId = id;
      }
    }
    if (bestId === null) break;
    remaining.delete(bestId);

    for (const edge of adj.get(bestId) ?? []) {
      const cand = bestDist + edge.weight;
      const cur = dist.get(edge.to);
      if (cur === null || cur === undefined || cand < cur) {
        dist.set(edge.to, cand);
        pred.set(edge.to, bestId);
        predEdge.set(edge.to, edge.edgeId);
      }
    }
  }

  return { dist, pred, predEdge };
}
