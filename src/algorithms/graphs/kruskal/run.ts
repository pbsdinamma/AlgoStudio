import type { ExecEvent, Id, Item, NodeData, Op, WorldSnapshot } from '@/core';
import { buildGraphInitialWorld, GraphOpRecorder } from '../traceHelper';
import { compareIds, MAX_GRAPH_NODES, type GraphEdgeInput, type GraphRunInput } from '../types';

function ufId(nodeId: Id): Id {
  return `uf:${nodeId}`;
}

function sortEdgesForKruskal(edges: readonly GraphEdgeInput[]): GraphEdgeInput[] {
  return [...edges].sort((a, b) => {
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
}

export function validateKruskalInput(input: GraphRunInput): string | null {
  if (input.graph.directed) {
    return "Kruskal's algorithm requires an undirected graph. Toggle to Undirected to run.";
  }
  if (input.graph.nodes.length === 0) {
    return "Add at least one node before running Kruskal's algorithm.";
  }
  if (input.graph.nodes.length > MAX_GRAPH_NODES) {
    return `Kruskal supports at most ${MAX_GRAPH_NODES} nodes.`;
  }
  for (const e of input.graph.edges) {
    if (!Number.isFinite(e.weight)) {
      return `Edge ${e.id} has an invalid non-finite weight.`;
    }
  }
  return null;
}

export function createKruskalInitialWorld(input: GraphRunInput): WorldSnapshot {
  const labelMap = new Map(input.graph.nodes.map((n) => [n.id, n.label]));
  const sortedEdges = sortEdgesForKruskal(input.graph.edges);
  const edgeItems: Item[] = sortedEdges.map((e) => ({
    id: `ed:${e.id}`,
    value: e.id,
    label: `${labelMap.get(e.from) ?? e.from}–${labelMap.get(e.to) ?? e.to}`,
    priority: e.weight,
  }));

  const ufNodes: NodeData[] = [...input.graph.nodes]
    .sort((a, b) => compareIds(a.id, b.id))
    .map((n) => ({
      id: ufId(n.id),
      structure: 'uf',
      fields: {
        label: n.label,
        parent: ufId(n.id),
        rank: 0,
        size: 1,
      },
    }));

  return buildGraphInitialWorld(
    input.graph,
    [
      { id: 'edges', kind: 'queue', label: 'Sorted Edges', items: edgeItems },
      { id: 'mstEdges', kind: 'list', label: 'MST / Forest Edges', items: [] },
    ],
    {
      totalWeight: 0,
      edgeCount: 0,
      componentCount: input.graph.nodes.length,
      isForest: input.graph.nodes.length > 1,
    },
    { extraNodes: ufNodes },
  );
}

export function* runKruskal(input: GraphRunInput): Generator<ExecEvent, void, void> {
  const err = validateKruskalInput(input);
  if (err) throw new Error(err);

  const r = new GraphOpRecorder(createKruskalInitialWorld(input));
  const sortedEdges = sortEdgesForKruskal(input.graph.edges);

  const parent = new Map<Id, Id>();
  const rank = new Map<Id, number>();
  const size = new Map<Id, number>();
  for (const n of input.graph.nodes) {
    parent.set(n.id, n.id);
    rank.set(n.id, 0);
    size.set(n.id, 1);
  }

  const findWithCompression = (ops: Op[], x: Id): Id => {
    let root = x;
    while (parent.get(root) !== root) {
      root = parent.get(root)!;
    }
    let cur = x;
    while (cur !== root) {
      const nxt = parent.get(cur)!;
      if (nxt !== root) {
        parent.set(cur, root);
        r.patchUf(ops, ufId(cur), 'parent', ufId(root));
      }
      cur = nxt;
    }
    return root;
  };

  let totalWeight = 0;
  let edgeCount = 0;
  let lastEdge: Id | null = null;
  let components = input.graph.nodes.length;

  const clearTransient = (ops: Op[]): void => {
    if (lastEdge) {
      r.setEdgeMark(ops, lastEdge, 'relaxing', false);
      r.setEdgeMark(ops, lastEdge, 'compare', false);
      lastEdge = null;
    }
  };

  yield r.emit(
    'init',
    'init',
    { nodes: input.graph.nodes.length, edges: sortedEdges.length },
    [],
  );

  for (const edge of sortedEdges) {
    const findOps: Op[] = [];
    clearTransient(findOps);
    r.frontierRemove(findOps, 'edges', 0);
    r.setEdgeMark(findOps, edge.id, 'relaxing', true);
    lastEdge = edge.id;

    const ru = findWithCompression(findOps, edge.from);
    const rv = findWithCompression(findOps, edge.to);
    findOps.push({
      t: 'compare',
      a: { literal: ru },
      b: { literal: rv },
      result: ru === rv ? 0 : ru < rv ? -1 : 1,
    });

    yield r.emit(
      'findRoots',
      'findRoots',
      {
        u: r.getNodeLabel(edge.from),
        v: r.getNodeLabel(edge.to),
        edgeId: edge.id,
        w: edge.weight,
        ru: r.getNodeLabel(ru),
        rv: r.getNodeLabel(rv),
      },
      findOps,
    );

    if (ru !== rv) {
      const rku = rank.get(ru) ?? 0;
      const rkv = rank.get(rv) ?? 0;
      const szu = size.get(ru) ?? 1;
      const szv = size.get(rv) ?? 1;

      const accOps: Op[] = [];
      clearTransient(accOps);

      let winner = ru;
      let loser = rv;
      if (rku < rkv || (rku === rkv && compareIds(rv, ru) < 0)) {
        winner = rv;
        loser = ru;
      }
      parent.set(loser, winner);
      const nextSize = szu + szv;
      size.set(winner, nextSize);
      r.patchUf(accOps, ufId(loser), 'parent', ufId(winner));
      r.patchUf(accOps, ufId(winner), 'size', nextSize);
      if (rku === rkv) {
        const nextRank = rku + 1;
        rank.set(winner, nextRank);
        r.patchUf(accOps, ufId(winner), 'rank', nextRank);
      }

      edgeCount += 1;
      components -= 1;
      totalWeight = Number((totalWeight + edge.weight).toFixed(6));

      r.setEdgeMark(accOps, edge.id, 'mst', true);
      r.setNodeMark(accOps, edge.from, 'done', true);
      r.setNodeMark(accOps, edge.to, 'done', true);
      r.frontierInsert(accOps, 'mstEdges', r.frontierItems('mstEdges').length, {
        id: `mst:${edge.id}`,
        value: edge.id,
        label: `${r.getNodeLabel(edge.from)}–${r.getNodeLabel(edge.to)}`,
        priority: edge.weight,
      });
      r.setVar(accOps, 'edgeCount', edgeCount);
      r.setVar(accOps, 'totalWeight', totalWeight);
      r.setVar(accOps, 'componentCount', components);
      r.setVar(accOps, 'isForest', components > 1);

      yield r.emit(
        'acceptEdge',
        'acceptEdge',
        {
          u: r.getNodeLabel(edge.from),
          v: r.getNodeLabel(edge.to),
          ru: r.getNodeLabel(ru),
          rv: r.getNodeLabel(rv),
          w: edge.weight,
          totalWeight,
        },
        accOps,
      );
    } else {
      const skipOps: Op[] = [];
      clearTransient(skipOps);
      r.setEdgeMark(skipOps, edge.id, 'compare', true);
      lastEdge = edge.id;
      yield r.emit(
        'skipCycle',
        'skipCycle',
        {
          u: r.getNodeLabel(edge.from),
          v: r.getNodeLabel(edge.to),
          edgeId: edge.id,
          ru: r.getNodeLabel(ru),
        },
        skipOps,
      );
    }
  }

  // Assign deterministic 1-based component labels onto graph nodes
  const rootToComp = new Map<Id, number>();
  let nextComp = 1;
  const doneOps: Op[] = [];
  clearTransient(doneOps);
  for (const n of [...input.graph.nodes].sort((a, b) => compareIds(a.id, b.id))) {
    const root = findWithCompression(doneOps, n.id);
    let compId = rootToComp.get(root);
    if (compId === undefined) {
      compId = nextComp++;
      rootToComp.set(root, compId);
    }
    r.patchGraph(doneOps, n.id, 'component', compId);
  }
  const compCount = rootToComp.size;
  const isForest = compCount > 1;
  r.setVar(doneOps, 'componentCount', compCount);
  r.setVar(doneOps, 'isForest', isForest);

  yield r.emit(
    'done',
    isForest ? 'doneForest' : 'doneMst',
    { components: compCount, edges: edgeCount, totalWeight },
    doneOps,
  );
}
