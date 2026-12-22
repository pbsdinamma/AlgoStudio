import type { ExecEvent, Id, Item, Op, WorldSnapshot } from '@/core';
import { buildGraphInitialWorld, GraphOpRecorder } from '../traceHelper';
import {
  buildSortedAdjacency,
  compareIds,
  MAX_GRAPH_NODES,
  type GraphRunInput,
} from '../types';

export function validatePrimInput(input: GraphRunInput): string | null {
  if (input.graph.directed) {
    return "Prim's algorithm requires an undirected graph. Toggle to Undirected to run.";
  }
  if (input.graph.nodes.length === 0) {
    return "Add at least one node before running Prim's algorithm.";
  }
  if (input.graph.nodes.length > MAX_GRAPH_NODES) {
    return `Prim supports at most ${MAX_GRAPH_NODES} nodes.`;
  }
  if (!input.graph.nodes.some((n) => n.id === input.startId)) {
    return `Start node "${input.startId}" does not exist in the graph.`;
  }
  for (const e of input.graph.edges) {
    if (!Number.isFinite(e.weight)) {
      return `Edge ${e.id} has an invalid non-finite weight.`;
    }
  }
  return null;
}

export function createPrimInitialWorld(input: GraphRunInput): WorldSnapshot {
  return buildGraphInitialWorld(
    input.graph,
    [
      { id: 'pq', kind: 'pq', label: 'Candidate Edges', items: [] },
      { id: 'mstEdges', kind: 'list', label: 'MST / Forest Edges', items: [] },
    ],
    {
      totalWeight: 0,
      edgeCount: 0,
      componentCount: 0,
      isForest: false,
      start: input.startId,
    },
  );
}

interface Candidate {
  readonly edgeId: Id;
  readonly from: Id;
  readonly to: Id;
  readonly weight: number;
}

function findInsertIdx(items: readonly Item[], weight: number, to: Id, edgeId: Id): number {
  for (let i = 0; i < items.length; i++) {
    const it = items[i]!;
    const iw = it.priority ?? Infinity;
    const parts = String(it.value).split('|');
    const itTo = parts[0] ?? '';
    const itEid = parts[1] ?? '';
    if (
      weight < iw ||
      (weight === iw &&
        (compareIds(to, itTo) < 0 || (to === itTo && compareIds(edgeId, itEid) < 0)))
    ) {
      return i;
    }
  }
  return items.length;
}

export function* runPrim(input: GraphRunInput): Generator<ExecEvent, void, void> {
  const err = validatePrimInput(input);
  if (err) throw new Error(err);

  const r = new GraphOpRecorder(createPrimInitialWorld(input));
  const adj = buildSortedAdjacency(input.graph);
  const visited = new Set<Id>();
  const sortedIds = [...input.graph.nodes].map((n) => n.id).sort(compareIds);
  const order = [input.startId, ...sortedIds.filter((id) => id !== input.startId)];

  let comp = 0;
  let totalWeight = 0;
  let edgeCount = 0;
  let pqSeq = 0;
  let lastEdge: Id | null = null;
  const candidateMeta = new Map<Id, Candidate>();

  const clearTransient = (ops: Op[]): void => {
    if (lastEdge) {
      r.setEdgeMark(ops, lastEdge, 'relaxing', false);
      r.setEdgeMark(ops, lastEdge, 'compare', false);
      lastEdge = null;
    }
  };

  const pushNeighbors = (ops: Op[], nodeId: Id): void => {
    const pqWork: Item[] = [...r.frontierItems('pq')];
    for (const e of adj.get(nodeId) ?? []) {
      if (e.to === nodeId || visited.has(e.to)) continue;
      const itemId = `pq:${pqSeq++}`;
      candidateMeta.set(itemId, {
        edgeId: e.edgeId,
        from: nodeId,
        to: e.to,
        weight: e.weight,
      });
      const item: Item = {
        id: itemId,
        value: `${e.to}|${e.edgeId}`,
        label: `${r.getNodeLabel(nodeId)}–${r.getNodeLabel(e.to)}`,
        priority: e.weight,
      };
      const idx = findInsertIdx(pqWork, e.weight, e.to, e.edgeId);
      pqWork.splice(idx, 0, item);
      r.frontierInsert(ops, 'pq', idx, item);
    }
  };

  for (const seed of order) {
    if (visited.has(seed)) continue;
    comp += 1;
    visited.add(seed);

    const startOps: Op[] = [];
    clearTransient(startOps);
    r.setNodeMark(startOps, seed, 'done', true);
    r.patchGraph(startOps, seed, 'component', comp);
    r.setVar(startOps, 'componentCount', comp);
    pushNeighbors(startOps, seed);
    yield r.emit(
      'startComp',
      'startComp',
      { comp, node: r.getNodeLabel(seed) },
      startOps,
    );

    while (r.frontierItems('pq').length > 0) {
      const top = r.frontierItems('pq')[0]!;
      const meta = candidateMeta.get(top.id)!;

      const popOps: Op[] = [];
      clearTransient(popOps);
      r.frontierRemove(popOps, 'pq', 0);
      r.setEdgeMark(popOps, meta.edgeId, 'relaxing', true);
      lastEdge = meta.edgeId;
      yield r.emit(
        'popEdge',
        'popEdge',
        {
          u: r.getNodeLabel(meta.from),
          v: r.getNodeLabel(meta.to),
          edgeId: meta.edgeId,
          w: meta.weight,
        },
        popOps,
      );

      if (visited.has(meta.to)) {
        const skipOps: Op[] = [];
        clearTransient(skipOps);
        r.setEdgeMark(skipOps, meta.edgeId, 'compare', true);
        lastEdge = meta.edgeId;
        yield r.emit(
          'skipCycle',
          'skipCycle',
          {
            u: r.getNodeLabel(meta.from),
            v: r.getNodeLabel(meta.to),
            edgeId: meta.edgeId,
          },
          skipOps,
        );
        continue;
      }

      visited.add(meta.to);
      edgeCount += 1;
      totalWeight = Number((totalWeight + meta.weight).toFixed(6));

      const accOps: Op[] = [];
      clearTransient(accOps);
      r.setEdgeMark(accOps, meta.edgeId, 'mst', true);
      r.setNodeMark(accOps, meta.to, 'done', true);
      r.patchGraph(accOps, meta.to, 'component', comp);
      r.patchGraph(accOps, meta.to, 'pred', meta.from);
      r.patchGraph(accOps, meta.to, 'dist', meta.weight);
      r.frontierInsert(accOps, 'mstEdges', r.frontierItems('mstEdges').length, {
        id: `mst:${meta.edgeId}`,
        value: meta.edgeId,
        label: `${r.getNodeLabel(meta.from)}–${r.getNodeLabel(meta.to)}`,
        priority: meta.weight,
      });
      r.setVar(accOps, 'edgeCount', edgeCount);
      r.setVar(accOps, 'totalWeight', totalWeight);
      pushNeighbors(accOps, meta.to);

      yield r.emit(
        'acceptEdge',
        'acceptEdge',
        {
          u: r.getNodeLabel(meta.from),
          v: r.getNodeLabel(meta.to),
          edgeId: meta.edgeId,
          w: meta.weight,
          totalWeight,
        },
        accOps,
      );
    }
  }

  const isForest = comp > 1;
  const doneOps: Op[] = [];
  clearTransient(doneOps);
  r.setVar(doneOps, 'isForest', isForest);
  yield r.emit(
    'done',
    isForest ? 'doneForest' : 'doneMst',
    { components: comp, edges: edgeCount, totalWeight },
    doneOps,
  );
}
