export const DFS_SOURCE = `export function dfs(graph: Graph, start: Id) {
  let time = 0;
  function visit(u: Id, depth: number) { //@enter
    discovered[u] = ++time;
    visitOrder.push(u);
    for (const { to: v, edgeId } of adjSorted(u)) {
      if (v === u) continue; //@selfLoop
      if (!visited.has(v)) { //@treeEdge
        pred[v] = u;
        visit(v, depth + 1);
      } else {
        skipAlreadySeen(edgeId, v); //@skipVisited
      }
    }
    finished[u] = ++time; //@finish
  }
  visit(start, 0);
  return { visitOrder, discovered, finished, pred }; //@done
}`;
