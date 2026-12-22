export const BELLMAN_FORD_SOURCE = `export function bellmanFord(graph, start) {
  const dist = new Map(graph.nodes.map((n) => [n.id, Infinity]));
  const pred = new Map();
  dist.set(start, 0); //@init

  for (let pass = 1; pass <= graph.nodes.length - 1; pass++) {
    let changed = false; //@passStart
    for (const e of directedEdges(graph)) {
      const cand = dist.get(e.from) + e.weight;
      if (dist.get(e.from) < Infinity && cand < dist.get(e.to)) {
        dist.set(e.to, cand); //@relax
        pred.set(e.to, e.from);
        changed = true;
      } else {
        continue; //@noImprove
      }
    }
    if (!changed) break; //@earlyExit
  }

  for (const e of directedEdges(graph)) {
    if (dist.get(e.from) < Infinity && dist.get(e.from) + e.weight < dist.get(e.to)) {
      const cycle = extractCycle(pred, e.to, graph.nodes.length); //@negCycle
      return { dist, pred, hasNegativeCycle: true, cycle };
    }
  }
  return { dist, pred, hasNegativeCycle: false }; //@done
}
`;
