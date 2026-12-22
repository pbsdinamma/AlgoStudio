import type { ExecEvent, Id, Item, Op, WorldSnapshot } from '@/core';
import { buildGraphInitialWorld, GraphOpRecorder } from '../traceHelper';
import { buildSortedAdjacency, compareIds, type GraphRunInput } from '../types';

export function validateDijkstraInput(input: GraphRunInput): string | null {
  if (input.graph.nodes.length === 0) {
    return 'Add at least one node before running Dijkstra.';
  }
  const labelMap = new Map(input.graph.nodes.map((n) => [n.id, n.label]));
  if (!labelMap.has(input.startId)) {
    return `Start node "${input.startId}" does not exist in the graph.`;
  }
  for (const edge of input.graph.edges) {
    if (!Number.isFinite(edge.weight)) {
      return `Edge ${edge.id} has an invalid non-finite weight.`;
    }
    if (edge.weight < 0) {
      const u = labelMap.get(edge.from) ?? edge.from;
      const v = labelMap.get(edge.to) ?? edge.to;
      return `Dijkstra rejects negative weights: edge ${edge.id} (${u} → ${v}) has weight ${edge.weight}.`;
    }
  }
  return null;
}

export function createDijkstraInitialWorld(input: GraphRunInput): WorldSnapshot {
  return buildGraphInitialWorld(
    input.graph,
    [
      { id: 'pq', kind: 'pq', label: 'Priority Queue', items: [] },
      { id: 'settled', kind: 'set', label: 'Settled', items: [] },
    ],
    {
      relaxations: 0,
      settledCount: 0,
      start: input.startId,
      target: input.targetId ?? null,
    },
  );
}

function findSortedInsertIndex(items: readonly Item[], priority: number, nodeId: Id): number {
  for (let i = 0; i < items.length; i++) {
    const it = items[i]!;
    const ip = it.priority ?? Infinity;
    const iv = String(it.value);
    if (priority < ip || (priority === ip && compareIds(nodeId, iv) < 0)) {
      return i;
    }
  }
  return items.length;
}

export function* runDijkstra(input: GraphRunInput): Generator<ExecEvent, void, void> {
  const err = validateDijkstraInput(input);
  if (err) throw new Error(err);

  const r = new GraphOpRecorder(createDijkstraInitialWorld(input));
  const adj = buildSortedAdjacency(input.graph);
  const dist = new Map<Id, number>();
  const pred = new Map<Id, Id>();
  const predEdge = new Map<Id, Id>();
  const settled = new Set<Id>();

  for (const n of input.graph.nodes) {
    dist.set(n.id, Infinity);
  }
  dist.set(input.startId, 0);

  let relaxations = 0;
  let lastTransientEdge: Id | null = null;
  let pqSeq = 0;

  const initOps: Op[] = [];
  r.patchGraph(initOps, input.startId, 'dist', 0);
  r.frontierInsert(initOps, 'pq', 0, {
    id: `pq:${pqSeq++}:${input.startId}`,
    value: input.startId,
    label: r.getNodeLabel(input.startId),
    priority: 0,
  });
  r.setNodeMark(initOps, input.startId, 'frontier', true);
  yield r.emit('init', 'init', { start: r.getNodeLabel(input.startId) }, initOps);

  while (r.frontierItems('pq').length > 0) {
    const minItem = r.frontierItems('pq')[0]!;
    const u = String(minItem.value);
    const uLabel = r.getNodeLabel(u);
    const du = dist.get(u) ?? Infinity;

    const popOps: Op[] = [];
    if (lastTransientEdge) {
      r.setEdgeMark(popOps, lastTransientEdge, 'relaxing', false);
      r.setEdgeMark(popOps, lastTransientEdge, 'compare', false);
      lastTransientEdge = null;
    }
    r.frontierRemove(popOps, 'pq', 0);
    r.setNodeMark(popOps, u, 'frontier', false);
    r.setNodeMark(popOps, u, 'current', true);
    const chosenEdge = predEdge.get(u);
    if (chosenEdge) {
      r.setEdgeMark(popOps, chosenEdge, 'mst', true);
    }
    yield r.emit('pop', 'pop', { u: uLabel, du }, popOps);

    for (const edge of adj.get(u) ?? []) {
      const relaxOps: Op[] = [];
      if (lastTransientEdge) {
        r.setEdgeMark(relaxOps, lastTransientEdge, 'relaxing', false);
        r.setEdgeMark(relaxOps, lastTransientEdge, 'compare', false);
        lastTransientEdge = null;
      }

      const cand = Number((du + edge.weight).toFixed(6));
      const vLabel = r.getNodeLabel(edge.to);

      if (edge.to === u) {
        r.setEdgeMark(relaxOps, edge.edgeId, 'compare', true);
        lastTransientEdge = edge.edgeId;
        yield r.emit(
          'selfLoop',
          'selfLoop',
          { u: uLabel, w: edge.weight, du, cand, edgeId: edge.edgeId },
          relaxOps,
        );
        continue;
      }

      const prevDv = dist.get(edge.to) ?? Infinity;
      const prevDvNote = Number.isFinite(prevDv) ? prevDv : null;

      if (cand < prevDv && !settled.has(edge.to)) {
        const oldWinningEdge = predEdge.get(edge.to);
        dist.set(edge.to, cand);
        pred.set(edge.to, u);
        predEdge.set(edge.to, edge.edgeId);
        relaxations += 1;

        r.setEdgeMark(relaxOps, edge.edgeId, 'relaxing', true);
        lastTransientEdge = edge.edgeId;
        relaxOps.push({
          t: 'compare',
          a: { literal: cand },
          b: { literal: prevDvNote },
          result: -1,
        });
        r.patchGraph(relaxOps, edge.to, 'dist', cand);
        r.patchGraph(relaxOps, edge.to, 'pred', u);
        if (oldWinningEdge && oldWinningEdge !== edge.edgeId) {
          r.setEdgeMark(relaxOps, oldWinningEdge, 'mst', false);
        }

        // Decrease-key inside sorted pq frontier
        const curItems = r.frontierItems('pq');
        const existingIdx = curItems.findIndex((it) => String(it.value) === edge.to);
        if (existingIdx >= 0) {
          r.frontierRemove(relaxOps, 'pq', existingIdx);
        }
        const remaining =
          existingIdx >= 0
            ? curItems.filter((_, idx) => idx !== existingIdx)
            : curItems;
        const insertIdx = findSortedInsertIndex(remaining, cand, edge.to);
        r.frontierInsert(relaxOps, 'pq', insertIdx, {
          id: `pq:${pqSeq++}:${edge.to}`,
          value: edge.to,
          label: vLabel,
          priority: cand,
        });
        r.setNodeMark(relaxOps, edge.to, 'frontier', true);
        r.setVar(relaxOps, 'relaxations', relaxations);

        yield r.emit(
          'relax',
          'relaxImprove',
          { u: uLabel, v: vLabel, du, w: edge.weight, cand, prevDv: prevDvNote, edgeId: edge.edgeId },
          relaxOps,
        );
      } else {
        r.setEdgeMark(relaxOps, edge.edgeId, 'compare', true);
        lastTransientEdge = edge.edgeId;
        relaxOps.push({
          t: 'compare',
          a: { literal: cand },
          b: { literal: prevDvNote },
          result: cand === prevDv ? 0 : 1,
        });
        yield r.emit(
          'noImprove',
          'noImprove',
          { u: uLabel, v: vLabel, du, w: edge.weight, cand, prevDv: prevDvNote, edgeId: edge.edgeId },
          relaxOps,
        );
      }
    }

    settled.add(u);
    const settleOps: Op[] = [];
    if (lastTransientEdge) {
      r.setEdgeMark(settleOps, lastTransientEdge, 'relaxing', false);
      r.setEdgeMark(settleOps, lastTransientEdge, 'compare', false);
      lastTransientEdge = null;
    }
    r.setNodeMark(settleOps, u, 'current', false);
    r.setNodeMark(settleOps, u, 'done', true);
    r.frontierInsert(settleOps, 'settled', r.frontierItems('settled').length, {
      id: `set:${u}`,
      value: u,
      label: uLabel,
      priority: du,
    });
    r.setVar(settleOps, 'settledCount', settled.size);
    yield r.emit('settle', 'settle', { u: uLabel, du }, settleOps);
  }

  const targetId = input.targetId ?? null;
  if (targetId && input.graph.nodes.some((n) => n.id === targetId)) {
    const td = dist.get(targetId) ?? Infinity;
    if (!Number.isFinite(td)) {
      yield r.emit(
        'done',
        'targetUnreachable',
        {
          start: r.getNodeLabel(input.startId),
          target: r.getNodeLabel(targetId),
        },
        [],
      );
      return;
    }

    const pathNodes: Id[] = [];
    const pathEdges: Id[] = [];
    let cur: Id | undefined = targetId;
    let guard = 0;
    while (cur && guard <= input.graph.nodes.length) {
      pathNodes.push(cur);
      if (cur === input.startId) break;
      const eId = predEdge.get(cur);
      if (eId) pathEdges.push(eId);
      cur = pred.get(cur);
      guard += 1;
    }
    pathNodes.reverse();
    pathEdges.reverse();

    const pathOps: Op[] = [];
    for (const nid of pathNodes) {
      r.setNodeMark(pathOps, nid, 'path', true);
    }
    for (const eid of pathEdges) {
      r.setEdgeMark(pathOps, eid, 'path', true);
    }
    yield r.emit(
      'done',
      'pathFound',
      {
        path: pathNodes.map((id) => r.getNodeLabel(id)).join(' → '),
        dist: td,
      },
      pathOps,
    );
    return;
  }

  const total = input.graph.nodes.length;
  yield r.emit(
    'done',
    'done',
    { settled: settled.size, total, unreachable: total - settled.size },
    [],
  );
}
