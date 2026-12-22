import type { ExecEvent, Id, Item, Op, WorldSnapshot } from '@/core';
import { buildGraphInitialWorld, GraphOpRecorder } from '../traceHelper';
import { buildSortedAdjacency, compareIds, MAX_GRAPH_NODES, type GraphRunInput } from '../types';

function computeInitialInDegrees(input: GraphRunInput): Record<Id, number> {
  const out: Record<Id, number> = {};
  for (const n of input.graph.nodes) out[n.id] = 0;
  for (const e of input.graph.edges) {
    out[e.to] = (out[e.to] ?? 0) + 1;
  }
  return out;
}

function findInsertSortedIdx(items: readonly Item[], id: Id): number {
  for (let i = 0; i < items.length; i++) {
    if (compareIds(id, String(items[i]!.value)) < 0) return i;
  }
  return items.length;
}

/** Extracts one concrete directed cycle inside the remaining nodes (inDegree > 0). */
function findDirectedCycle(
  remaining: ReadonlySet<Id>,
  adj: Map<Id, { edgeId: Id; to: Id }[]>,
): { nodes: Id[]; edges: Id[] } {
  const state = new Map<Id, 0 | 1 | 2>(); // 0 unvisited, 1 visiting, 2 done
  const stackNodes: Id[] = [];
  const stackEdges: Id[] = [];

  const dfs = (u: Id): { nodes: Id[]; edges: Id[] } | null => {
    state.set(u, 1);
    stackNodes.push(u);
    for (const e of adj.get(u) ?? []) {
      if (!remaining.has(e.to)) continue;
      if (e.to === u) {
        return { nodes: [u, u], edges: [e.edgeId] };
      }
      const st = state.get(e.to) ?? 0;
      if (st === 1) {
        const startIdx = stackNodes.indexOf(e.to);
        return {
          nodes: [...stackNodes.slice(startIdx), e.to],
          edges: [...stackEdges.slice(startIdx), e.edgeId],
        };
      }
      if (st === 0) {
        stackEdges.push(e.edgeId);
        const found = dfs(e.to);
        if (found) return found;
        stackEdges.pop();
      }
    }
    stackNodes.pop();
    state.set(u, 2);
    return null;
  };

  for (const id of [...remaining].sort(compareIds)) {
    if ((state.get(id) ?? 0) === 0) {
      const found = dfs(id);
      if (found) return found;
    }
  }
  return { nodes: [...remaining], edges: [] };
}

export function validateTopoSortInput(input: GraphRunInput): string | null {
  if (!input.graph.directed) {
    return 'Topological Sort requires a directed graph. Toggle to Directed to run.';
  }
  if (input.graph.nodes.length === 0) {
    return 'Add at least one node before running Topological Sort.';
  }
  if (input.graph.nodes.length > MAX_GRAPH_NODES) {
    return `Topological Sort supports at most ${MAX_GRAPH_NODES} nodes.`;
  }
  return null;
}

export function createTopoSortInitialWorld(input: GraphRunInput): WorldSnapshot {
  const deg = computeInitialInDegrees(input);
  return buildGraphInitialWorld(
    input.graph,
    [
      { id: 'queue', kind: 'queue', label: 'Ready Queue (in=0)', items: [] },
      { id: 'order', kind: 'list', label: 'Topological Order', items: [] },
    ],
    {
      hasCycle: false,
      orderedCount: 0,
      remainingCount: input.graph.nodes.length,
    },
    { initialInDegree: deg },
  );
}

export function* runTopoSort(input: GraphRunInput): Generator<ExecEvent, void, void> {
  const err = validateTopoSortInput(input);
  if (err) throw new Error(err);

  const r = new GraphOpRecorder(createTopoSortInitialWorld(input));
  const adj = buildSortedAdjacency(input.graph);
  const inDeg = new Map<Id, number>();
  const initialDeg = computeInitialInDegrees(input);
  for (const n of input.graph.nodes) inDeg.set(n.id, initialDeg[n.id] ?? 0);

  const initOps: Op[] = [];
  const readyIds = [...input.graph.nodes]
    .map((n) => n.id)
    .filter((id) => (inDeg.get(id) ?? 0) === 0)
    .sort(compareIds);
  for (let i = 0; i < readyIds.length; i++) {
    const id = readyIds[i]!;
    r.frontierInsert(initOps, 'queue', i, {
      id: `q:${id}`,
      value: id,
      label: r.getNodeLabel(id),
    });
    r.setNodeMark(initOps, id, 'frontier', true);
  }
  yield r.emit(
    'init',
    'init',
    {
      readyCount: readyIds.length,
      ready: readyIds.map((id) => r.getNodeLabel(id)).join(', ') || 'none',
    },
    initOps,
  );

  const order: Id[] = [];
  const processed = new Set<Id>();
  let lastEdge: Id | null = null;
  let lastNode: Id | null = null;

  const clearTransient = (ops: Op[]): void => {
    if (lastEdge) {
      r.setEdgeMark(ops, lastEdge, 'relaxing', false);
      lastEdge = null;
    }
    if (lastNode) {
      r.setNodeMark(ops, lastNode, 'current', false);
      r.setNodeMark(ops, lastNode, 'done', true);
      lastNode = null;
    }
  };

  while (r.frontierItems('queue').length > 0) {
    const front = r.frontierItems('queue')[0]!;
    const u = String(front.value);
    const uLabel = r.getNodeLabel(u);
    processed.add(u);
    order.push(u);

    const deqOps: Op[] = [];
    clearTransient(deqOps);
    r.frontierRemove(deqOps, 'queue', 0);
    r.setNodeMark(deqOps, u, 'frontier', false);
    r.setNodeMark(deqOps, u, 'current', true);
    lastNode = u;
    r.frontierInsert(deqOps, 'order', r.frontierItems('order').length, {
      id: `ord:${u}`,
      value: u,
      label: uLabel,
    });
    r.setVar(deqOps, 'orderedCount', order.length);
    r.setVar(deqOps, 'remainingCount', input.graph.nodes.length - order.length);

    yield r.emit('dequeue', 'dequeue', { u: uLabel, pos: order.length }, deqOps);

    for (const e of adj.get(u) ?? []) {
      const nextDeg = (inDeg.get(e.to) ?? 0) - 1;
      inDeg.set(e.to, nextDeg);

      const decOps: Op[] = [];
      if (lastEdge) {
        r.setEdgeMark(decOps, lastEdge, 'relaxing', false);
        lastEdge = null;
      }
      r.setEdgeMark(decOps, e.edgeId, 'relaxing', true);
      r.setEdgeMark(decOps, e.edgeId, 'mst', true);
      lastEdge = e.edgeId;
      r.patchGraph(decOps, e.to, 'inDegree', nextDeg);
      if (nextDeg === 0) {
        const insertIdx = findInsertSortedIdx(r.frontierItems('queue'), e.to);
        r.frontierInsert(decOps, 'queue', insertIdx, {
          id: `q:${e.to}`,
          value: e.to,
          label: r.getNodeLabel(e.to),
        });
        r.setNodeMark(decOps, e.to, 'frontier', true);
      }

      yield r.emit(
        'decInDegree',
        'decInDegree',
        { u: uLabel, v: r.getNodeLabel(e.to), deg: nextDeg },
        decOps,
      );
    }
  }

  if (order.length < input.graph.nodes.length) {
    const remaining = new Set<Id>(
      input.graph.nodes.map((n) => n.id).filter((id) => !processed.has(id)),
    );
    const cyc = findDirectedCycle(remaining, adj);
    const cycOps: Op[] = [];
    clearTransient(cycOps);
    for (const nid of new Set(cyc.nodes)) r.setNodeMark(cycOps, nid, 'cycle', true);
    for (const eid of new Set(cyc.edges)) {
      r.setEdgeMark(cycOps, eid, 'mst', false);
      r.setEdgeMark(cycOps, eid, 'cycle', true);
    }
    const cycleLabel = cyc.nodes.map((id) => r.getNodeLabel(id)).join(' → ');
    r.setVar(cycOps, 'hasCycle', true);
    r.setVar(cycOps, 'cycle', cycleLabel);

    yield r.emit(
      'cycle',
      'cycle',
      { remaining: remaining.size, cycle: cycleLabel },
      cycOps,
    );
    return;
  }

  const doneOps: Op[] = [];
  clearTransient(doneOps);
  yield r.emit(
    'done',
    'done',
    { order: order.map((id) => r.getNodeLabel(id)).join(' → ') },
    doneOps,
  );
}
