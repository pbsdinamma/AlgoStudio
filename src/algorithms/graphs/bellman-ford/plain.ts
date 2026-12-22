import type { Id } from '@/core';
import { compareIds, type GraphRunInput } from '../types';

export interface BellmanFordPlainResult {
  readonly dist: Map<Id, number>;
  readonly pred: Map<Id, Id | null>;
  readonly hasNegativeCycle: boolean;
}

interface DirEdge {
  readonly edgeId: Id;
  readonly from: Id;
  readonly to: Id;
  readonly weight: number;
}

function expandEdges(input: GraphRunInput): DirEdge[] {
  const out: DirEdge[] = [];
  for (const e of input.graph.edges) {
    out.push({ edgeId: e.id, from: e.from, to: e.to, weight: e.weight });
    if (!input.graph.directed && e.from !== e.to) {
      out.push({ edgeId: e.id, from: e.to, to: e.from, weight: e.weight });
    }
  }
  out.sort(
    (a, b) =>
      compareIds(a.from, b.from) ||
      compareIds(a.to, b.to) ||
      compareIds(a.edgeId, b.edgeId),
  );
  return out;
}

/** Independent Bellman-Ford reference implementation for differential testing. */
export function bellmanFordPlain(input: GraphRunInput): BellmanFordPlainResult {
  const dist = new Map<Id, number>();
  const pred = new Map<Id, Id | null>();
  for (const n of input.graph.nodes) {
    dist.set(n.id, Infinity);
    pred.set(n.id, null);
  }
  dist.set(input.startId, 0);

  const edges = expandEdges(input);
  const v = input.graph.nodes.length;

  for (let pass = 1; pass < v; pass++) {
    let changed = false;
    for (const e of edges) {
      const du = dist.get(e.from) ?? Infinity;
      const dv = dist.get(e.to) ?? Infinity;
      if (du < Infinity) {
        const cand = Number((du + e.weight).toFixed(6));
        if (cand < dv) {
          dist.set(e.to, cand);
          pred.set(e.to, e.from);
          changed = true;
        }
      }
    }
    if (!changed) break;
  }

  let hasNegativeCycle = false;
  for (const e of edges) {
    const du = dist.get(e.from) ?? Infinity;
    const dv = dist.get(e.to) ?? Infinity;
    if (du < Infinity && Number((du + e.weight).toFixed(6)) < dv) {
      hasNegativeCycle = true;
      break;
    }
  }

  return { dist, pred, hasNegativeCycle };
}
