export const FLOYD_WARSHALL_SOURCE = `export function floydWarshall(graph) {
  const n = graph.nodes.length;
  const dist = initDistMatrix(graph); //@init
  const next = initNextMatrix(graph);

  for (let k = 0; k < n; k++) {
    for (let i = 0; i < n; i++) { //@phaseK
      for (let j = 0; j < n; j++) {
        if (dist[i][k] === Infinity || dist[k][j] === Infinity) continue;
        const cand = dist[i][k] + dist[k][j];
        if (cand < dist[i][j]) {
          dist[i][j] = cand; //@relax
          next[i][j] = next[i][k];
        } else {
          continue; //@noImprove
        }
      }
    }
  }

  for (let i = 0; i < n; i++) {
    if (dist[i][i] < 0) return { dist, next, hasNegativeCycle: true }; //@negCycle
  }
  return { dist, next, hasNegativeCycle: false }; //@done
}
`;
