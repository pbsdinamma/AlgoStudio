export const PRIM_SOURCE = `export function prim(graph, start) {
  const visited = new Set();
  const mst = [];
  const pq = [];

  for (const seed of orderFrom(graph.nodes, start)) {
    if (visited.has(seed)) continue;
    visited.add(seed); //@startComp
    pushIncidentEdges(pq, seed, visited);

    while (pq.length > 0) {
      const e = popMinWeight(pq); //@popEdge
      if (visited.has(e.to)) continue; //@skipCycle
      visited.add(e.to); //@acceptEdge
      mst.push(e);
      pushIncidentEdges(pq, e.to, visited);
    }
  }
  return mst; //@done
}
`;
