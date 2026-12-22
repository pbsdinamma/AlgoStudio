export const TOPO_SORT_SOURCE = `export function topologicalSort(graph) {
  const inDeg = computeInDegrees(graph); //@init
  const queue = graph.nodes.filter((n) => inDeg.get(n.id) === 0);
  const order = [];

  while (queue.length > 0) {
    const u = queue.shift(); //@dequeue
    order.push(u);
    for (const e of outgoing(graph, u)) {
      inDeg.set(e.to, inDeg.get(e.to) - 1); //@decInDegree
      if (inDeg.get(e.to) === 0) queue.push(e.to);
    }
  }

  if (order.length < graph.nodes.length) {
    return { order, hasCycle: true, cycle: findCycle(graph, inDeg) }; //@cycle
  }
  return { order, hasCycle: false }; //@done
}
`;
