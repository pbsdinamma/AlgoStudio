import type { Id } from '@/core';
import type { MstPlainResult } from '../prim/plain';
import { compareIds, type GraphRunInput } from '../types';

/** Independent Kruskal reference solver using Union-Find. */
export function kruskalPlain(input: GraphRunInput): MstPlainResult {
  if (input.graph.directed) {
    throw new Error('Kruskal requires an undirected graph.');
  }
  const parent = new Map<Id, Id>();
  const rank = new Map<Id, number>();
  for (const n of input.graph.nodes) {
    parent.set(n.id, n.id);
    rank.set(n.id, 0);
  }
  const find = (x: Id): Id => {
    let cur = x;
    while (parent.get(cur) !== cur) {
      cur = parent.get(cur)!;
    }
    let walk = x;
    while (walk !== cur) {
      const nxt = parent.get(walk)!;
      parent.set(walk, cur);
      walk = nxt;
    }
    return cur;
  };

  const edges = [...input.graph.edges].sort((a, b) => {
    const a1 = a.from <= a.to ? a.from : a.to;
    const a2 = a.from <= a.to ? a.to : a.from;
    const b1 = b.from <= b.to ? b.from : b.to;
    const b2 = b.from <= b.to ? b.to : b.from;
    return (
      a.weight - b.weight ||
      compareIds(a1, b1) ||
      compareIds(a2, b2) ||
      compareIds(a.id, b.id)
    );
  });

  const mstEdgeIds: Id[] = [];
  let totalWeight = 0;

  for (const e of edges) {
    const ru = find(e.from);
    const rv = find(e.to);
    if (ru !== rv) {
      const rku = rank.get(ru) ?? 0;
      const rkv = rank.get(rv) ?? 0;
      if (rku < rkv) parent.set(ru, rv);
      else if (rku > rkv) parent.set(rv, ru);
      else {
        parent.set(rv, ru);
        rank.set(ru, rku + 1);
      }
      mstEdgeIds.push(e.id);
      totalWeight = Number((totalWeight + e.weight).toFixed(6));
    }
  }

  const roots = new Set<Id>();
  for (const n of input.graph.nodes) roots.add(find(n.id));
  return { mstEdgeIds, totalWeight, componentCount: roots.size };
}
