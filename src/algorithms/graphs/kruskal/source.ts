export const KRUSKAL_SOURCE = `export function kruskal(graph) {
  const uf = makeUnionFind(graph.nodes); //@init
  const sorted = [...graph.edges].sort((a, b) => a.weight - b.weight);
  const mst = [];

  for (const e of sorted) {
    const ru = find(uf, e.from); //@findRoots
    const rv = find(uf, e.to);
    if (ru !== rv) {
      union(uf, ru, rv); //@acceptEdge
      mst.push(e);
    } else {
      continue; //@skipCycle
    }
  }
  return mst; //@done
}
`;
