export const BFS_SOURCE = `export function bfs(graph: Graph, start: Id) {
  const queue: Id[] = [start]; //@init
  dist[start] = 0;
  while (queue.length > 0) {
    const u = queue.shift()!; //@dequeue
    visitOrder.push(u);
    for (const { to: v, edgeId } of adjSorted(u)) {
      if (v === u) continue; //@selfLoop
      if (!visited.has(v)) { //@discover
        visited.add(v);
        dist[v] = dist[u] + 1;
        pred[v] = u;
        queue.push(v);
      } else {
        skipAlreadySeen(edgeId, v); //@skipVisited
      }
    }
    markSettled(u); //@settle
  }
  return { visitOrder, dist, pred }; //@done
}`;
