import { buildSortedAdjacency, type GraphTopology } from '../types';

export interface DfsReferenceResult {
  readonly order: readonly string[];
  readonly discovered: ReadonlyMap<string, number | null>;
  readonly finished: ReadonlyMap<string, number | null>;
  readonly pred: ReadonlyMap<string, string | null>;
}

/** Independent recursive reference DFS for verification tests. */
export function dfsPlain(graph: GraphTopology, startId: string): DfsReferenceResult {
  const discovered = new Map<string, number | null>();
  const finished = new Map<string, number | null>();
  const pred = new Map<string, string | null>();
  for (const n of graph.nodes) {
    discovered.set(n.id, null);
    finished.set(n.id, null);
    pred.set(n.id, null);
  }
  if (!discovered.has(startId)) {
    throw new Error(`Start node "${startId}" does not exist.`);
  }

  const adj = buildSortedAdjacency(graph);
  const visited = new Set<string>();
  const order: string[] = [];
  let timer = 0;

  function visit(u: string): void {
    visited.add(u);
    timer += 1;
    discovered.set(u, timer);
    order.push(u);
    for (const edge of adj.get(u) ?? []) {
      if (edge.to === u || visited.has(edge.to)) continue;
      pred.set(edge.to, u);
      visit(edge.to);
    }
    timer += 1;
    finished.set(u, timer);
  }

  visit(startId);
  return { order, discovered, finished, pred };
}
