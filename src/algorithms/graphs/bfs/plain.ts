import { buildSortedAdjacency, type GraphTopology } from '../types';

export interface BfsReferenceResult {
  readonly order: readonly string[];
  readonly dist: ReadonlyMap<string, number | null>;
  readonly pred: ReadonlyMap<string, string | null>;
}

/** Independent reference BFS for verification tests. */
export function bfsPlain(graph: GraphTopology, startId: string): BfsReferenceResult {
  const dist = new Map<string, number | null>();
  const pred = new Map<string, string | null>();
  for (const n of graph.nodes) {
    dist.set(n.id, null);
    pred.set(n.id, null);
  }
  if (!dist.has(startId)) {
    throw new Error(`Start node "${startId}" does not exist.`);
  }

  const adj = buildSortedAdjacency(graph);
  const visited = new Set<string>([startId]);
  const order: string[] = [];
  const queue: string[] = [startId];
  dist.set(startId, 0);

  let head = 0;
  while (head < queue.length) {
    const u = queue[head++]!;
    order.push(u);
    const du = dist.get(u) ?? 0;
    for (const edge of adj.get(u) ?? []) {
      if (edge.to === u || visited.has(edge.to)) continue;
      visited.add(edge.to);
      dist.set(edge.to, du + 1);
      pred.set(edge.to, u);
      queue.push(edge.to);
    }
  }

  return { order, dist, pred };
}
