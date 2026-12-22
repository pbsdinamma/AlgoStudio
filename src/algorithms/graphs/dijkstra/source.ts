export const DIJKSTRA_SOURCE = `export function dijkstra(graph: Graph, start: Id, target?: Id) {
  dist[start] = 0; pq.push([0, start]); //@init
  while (pq.length > 0) {
    const [du, u] = pq.popMin(); //@pop
    for (const { to: v, weight: w } of adjSorted(u)) {
      if (v === u) continue; //@selfLoop
      const next = du + w;
      if (next < dist[v]) { //@relax
        dist[v] = next; pred[v] = u;
        pq.decreaseKey(v, next);
      } else {
        keepCurrent(v, dist[v], next); //@noImprove
      }
    }
    settled.add(u); //@settle
  }
  return tracePath(start, target, pred); //@done
}`;
