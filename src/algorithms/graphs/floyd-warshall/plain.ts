import type { Id } from '@/core';
import { compareIds, type GraphRunInput } from '../types';

export interface FloydWarshallPlainResult {
  readonly nodeIds: readonly Id[];
  readonly dist: number[][];
  readonly next: (number | null)[][];
  readonly hasNegativeCycle: boolean;
  readonly negativeCycleNodes: readonly Id[];
  readonly path: readonly Id[] | null;
}

/** Independent Floyd-Warshall reference solver for differential testing. */
export function floydWarshallPlain(input: GraphRunInput): FloydWarshallPlainResult {
  const sorted = [...input.graph.nodes].sort((a, b) => compareIds(a.id, b.id));
  const nodeIds = sorted.map((n) => n.id);
  const idxMap = new Map(nodeIds.map((id, idx) => [id, idx]));
  const n = nodeIds.length;

  const dist: number[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (i === j ? 0 : Infinity)),
  );
  const next: (number | null)[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (i === j ? i : null)),
  );

  for (const e of input.graph.edges) {
    const u = idxMap.get(e.from);
    const v = idxMap.get(e.to);
    if (u === undefined || v === undefined) continue;
    if (e.weight < dist[u]![v]!) {
      dist[u]![v] = e.weight;
      next[u]![v] = v;
    }
    if (!input.graph.directed && u !== v && e.weight < dist[v]![u]!) {
      dist[v]![u] = e.weight;
      next[v]![u] = u;
    }
  }

  for (let k = 0; k < n; k++) {
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const dik = dist[i]![k]!;
        const dkj = dist[k]![j]!;
        if (dik < Infinity && dkj < Infinity) {
          const cand = Number((dik + dkj).toFixed(6));
          if (cand < dist[i]![j]!) {
            dist[i]![j] = cand;
            next[i]![j] = next[i]![k]!;
          }
        }
      }
    }
  }

  const negativeCycleNodes: Id[] = [];
  for (let i = 0; i < n; i++) {
    if (dist[i]![i]! < 0) negativeCycleNodes.push(nodeIds[i]!);
  }
  const hasNegativeCycle = negativeCycleNodes.length > 0;

  let path: Id[] | null = null;
  if (!hasNegativeCycle && input.targetId && idxMap.has(input.startId) && idxMap.has(input.targetId)) {
    const s = idxMap.get(input.startId)!;
    const t = idxMap.get(input.targetId)!;
    if (dist[s]![t]! < Infinity && next[s]![t] !== null) {
      const p: Id[] = [nodeIds[s]!];
      let cur = s;
      let guard = 0;
      while (cur !== t && guard <= n) {
        const nxt = next[cur]![t];
        if (nxt === null || nxt === undefined) break;
        p.push(nodeIds[nxt]!);
        cur = nxt;
        guard += 1;
      }
      path = p;
    }
  }

  return { nodeIds, dist, next, hasNegativeCycle, negativeCycleNodes, path };
}
