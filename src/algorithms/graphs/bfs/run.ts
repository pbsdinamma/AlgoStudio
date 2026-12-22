import type { ExecEvent, Op, WorldSnapshot } from '@/core';
import { buildGraphInitialWorld, GraphOpRecorder } from '../traceHelper';
import { buildSortedAdjacency, type GraphRunInput } from '../types';

export function validateBfsInput(input: GraphRunInput): string | null {
  if (input.graph.nodes.length === 0) return 'Add at least one node before running BFS.';
  if (!input.graph.nodes.some((n) => n.id === input.startId)) {
    return `Start node "${input.startId}" does not exist in the graph.`;
  }
  return null;
}

export function createBfsInitialWorld(input: GraphRunInput): WorldSnapshot {
  return buildGraphInitialWorld(
    input.graph,
    [
      { id: 'queue', kind: 'queue', label: 'Queue', items: [] },
      { id: 'order', kind: 'list', label: 'Visit Order', items: [] },
    ],
    { visitedCount: 0, start: input.startId },
  );
}

export function* runBfs(input: GraphRunInput): Generator<ExecEvent, void, void> {
  const err = validateBfsInput(input);
  if (err) throw new Error(err);

  const r = new GraphOpRecorder(createBfsInitialWorld(input));
  const adj = buildSortedAdjacency(input.graph);
  const discovered = new Set<string>([input.startId]);
  const dist = new Map<string, number>([[input.startId, 0]]);
  const queue: string[] = [input.startId];
  let visitCount = 0;
  let lastTransientEdge: string | null = null;

  const initOps: Op[] = [];
  r.patchGraph(initOps, input.startId, 'dist', 0);
  r.frontierInsert(initOps, 'queue', 0, {
    id: `q:${input.startId}`,
    value: input.startId,
    label: r.getNodeLabel(input.startId),
  });
  r.setNodeMark(initOps, input.startId, 'frontier', true);
  yield r.emit('init', 'init', { start: r.getNodeLabel(input.startId) }, initOps);

  while (queue.length > 0) {
    const u = queue.shift()!;
    const uLabel = r.getNodeLabel(u);
    const du = dist.get(u) ?? 0;
    visitCount += 1;

    const deqOps: Op[] = [];
    if (lastTransientEdge) {
      r.setEdgeMark(deqOps, lastTransientEdge, 'compare', false);
      lastTransientEdge = null;
    }
    r.frontierRemove(deqOps, 'queue', 0);
    r.frontierInsert(deqOps, 'order', visitCount - 1, {
      id: `ord:${u}`,
      value: u,
      label: uLabel,
    });
    r.setNodeMark(deqOps, u, 'frontier', false);
    r.setNodeMark(deqOps, u, 'current', true);
    r.patchGraph(deqOps, u, 'discovered', visitCount);
    r.setVar(deqOps, 'visitedCount', visitCount);
    yield r.emit('dequeue', 'dequeue', { u: uLabel, dist: du, order: visitCount }, deqOps);

    for (const edge of adj.get(u) ?? []) {
      const clearOps: Op[] = [];
      if (lastTransientEdge) {
        r.setEdgeMark(clearOps, lastTransientEdge, 'compare', false);
        lastTransientEdge = null;
      }

      if (edge.to === u) {
        r.setEdgeMark(clearOps, edge.edgeId, 'compare', true);
        lastTransientEdge = edge.edgeId;
        yield r.emit('selfLoop', 'selfLoop', { u: uLabel, edgeId: edge.edgeId }, clearOps);
        continue;
      }

      const vLabel = r.getNodeLabel(edge.to);
      if (!discovered.has(edge.to)) {
        discovered.add(edge.to);
        const dv = du + 1;
        dist.set(edge.to, dv);
        queue.push(edge.to);
        r.patchGraph(clearOps, edge.to, 'dist', dv);
        r.patchGraph(clearOps, edge.to, 'pred', u);
        r.setEdgeMark(clearOps, edge.edgeId, 'mst', true);
        r.setNodeMark(clearOps, edge.to, 'frontier', true);
        r.frontierInsert(clearOps, 'queue', r.frontierItems('queue').length, {
          id: `q:${edge.to}`,
          value: edge.to,
          label: vLabel,
        });
        yield r.emit('discover', 'discover', { u: uLabel, v: vLabel, dist: dv }, clearOps);
      } else {
        r.setEdgeMark(clearOps, edge.edgeId, 'compare', true);
        lastTransientEdge = edge.edgeId;
        yield r.emit('skipVisited', 'skipVisited', { u: uLabel, v: vLabel }, clearOps);
      }
    }

    const settleOps: Op[] = [];
    if (lastTransientEdge) {
      r.setEdgeMark(settleOps, lastTransientEdge, 'compare', false);
      lastTransientEdge = null;
    }
    r.setNodeMark(settleOps, u, 'current', false);
    r.setNodeMark(settleOps, u, 'done', true);
    yield r.emit('settle', 'settle', { u: uLabel }, settleOps);
  }

  const total = input.graph.nodes.length;
  yield r.emit(
    'done',
    'done',
    { visited: visitCount, total, unreachable: total - visitCount },
    [],
  );
}
