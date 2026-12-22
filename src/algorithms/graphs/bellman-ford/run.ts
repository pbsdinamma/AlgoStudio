import type { ExecEvent, Id, Op, WorldSnapshot } from '@/core';
import { buildGraphInitialWorld, GraphOpRecorder } from '../traceHelper';
import { compareIds, MAX_GRAPH_NODES, type GraphRunInput } from '../types';

interface DirEdge {
  readonly edgeId: Id;
  readonly from: Id;
  readonly to: Id;
  readonly weight: number;
}

function sortedDirectedEdges(input: GraphRunInput): DirEdge[] {
  const out: DirEdge[] = [];
  for (const e of input.graph.edges) {
    out.push({ edgeId: e.id, from: e.from, to: e.to, weight: e.weight });
    if (!input.graph.directed && e.from !== e.to) {
      out.push({ edgeId: e.id, from: e.to, to: e.from, weight: e.weight });
    }
  }
  out.sort(
    (a, b) =>
      compareIds(a.from, b.from) ||
      compareIds(a.to, b.to) ||
      compareIds(a.edgeId, b.edgeId),
  );
  return out;
}

export function validateBellmanFordInput(input: GraphRunInput): string | null {
  if (input.graph.nodes.length === 0) {
    return 'Add at least one node before running Bellman-Ford.';
  }
  if (input.graph.nodes.length > MAX_GRAPH_NODES) {
    return `Bellman-Ford supports at most ${MAX_GRAPH_NODES} nodes.`;
  }
  const hasStart = input.graph.nodes.some((n) => n.id === input.startId);
  if (!hasStart) {
    return `Start node "${input.startId}" does not exist in the graph.`;
  }
  for (const edge of input.graph.edges) {
    if (!Number.isFinite(edge.weight)) {
      return `Edge ${edge.id} has an invalid non-finite weight.`;
    }
  }
  return null;
}

export function createBellmanFordInitialWorld(input: GraphRunInput): WorldSnapshot {
  return buildGraphInitialWorld(
    input.graph,
    [{ id: 'relaxed', kind: 'list', label: 'Last Pass Updates', items: [] }],
    {
      pass: 0,
      relaxations: 0,
      hasNegativeCycle: false,
      start: input.startId,
      target: input.targetId ?? null,
    },
  );
}

export function* runBellmanFord(input: GraphRunInput): Generator<ExecEvent, void, void> {
  const err = validateBellmanFordInput(input);
  if (err) throw new Error(err);

  const r = new GraphOpRecorder(createBellmanFordInitialWorld(input));
  const edges = sortedDirectedEdges(input);
  const n = input.graph.nodes.length;
  const maxPasses = Math.max(0, n - 1);

  const dist = new Map<Id, number>();
  const pred = new Map<Id, Id>();
  const predEdge = new Map<Id, Id>();
  for (const node of input.graph.nodes) {
    dist.set(node.id, Infinity);
  }
  dist.set(input.startId, 0);

  let relaxations = 0;
  let lastTransientEdge: Id | null = null;
  let passesExecuted = 0;
  let seq = 0;

  const clearTransient = (ops: Op[]): void => {
    if (lastTransientEdge) {
      r.setEdgeMark(ops, lastTransientEdge, 'relaxing', false);
      r.setEdgeMark(ops, lastTransientEdge, 'compare', false);
      lastTransientEdge = null;
    }
  };

  const initOps: Op[] = [];
  r.patchGraph(initOps, input.startId, 'dist', 0);
  r.setNodeMark(initOps, input.startId, 'frontier', true);
  yield r.emit(
    'init',
    'init',
    { start: r.getNodeLabel(input.startId), maxPasses },
    initOps,
  );

  for (let pass = 1; pass <= maxPasses; pass++) {
    passesExecuted = pass;
    let changed = false;

    const passOps: Op[] = [];
    clearTransient(passOps);
    const relaxedLen = r.frontierItems('relaxed').length;
    for (let i = relaxedLen - 1; i >= 0; i--) {
      r.frontierRemove(passOps, 'relaxed', i);
    }
    r.setVar(passOps, 'pass', pass);
    yield r.emit('passStart', 'passStart', { pass, maxPasses, edgeCount: edges.length }, passOps);

    for (const edge of edges) {
      const du = dist.get(edge.from) ?? Infinity;
      if (!Number.isFinite(du)) continue;

      const cand = Number((du + edge.weight).toFixed(6));
      const dv = dist.get(edge.to) ?? Infinity;
      const prevDvNote = Number.isFinite(dv) ? dv : null;
      const ops: Op[] = [];
      clearTransient(ops);

      if (cand < dv) {
        const oldEdge = predEdge.get(edge.to);
        dist.set(edge.to, cand);
        pred.set(edge.to, edge.from);
        predEdge.set(edge.to, edge.edgeId);
        changed = true;
        relaxations += 1;

        ops.push({ t: 'compare', a: { literal: cand }, b: { literal: prevDvNote }, result: -1 });
        r.setEdgeMark(ops, edge.edgeId, 'relaxing', true);
        if (oldEdge && oldEdge !== edge.edgeId) {
          r.setEdgeMark(ops, oldEdge, 'mst', false);
        }
        r.setEdgeMark(ops, edge.edgeId, 'mst', true);
        r.patchGraph(ops, edge.to, 'dist', cand);
        r.patchGraph(ops, edge.to, 'pred', edge.from);
        r.setNodeMark(ops, edge.to, 'frontier', true);
        r.frontierInsert(ops, 'relaxed', r.frontierItems('relaxed').length, {
          id: `rel:${seq++}`,
          value: edge.to,
          label: `${r.getNodeLabel(edge.from)}→${r.getNodeLabel(edge.to)}`,
          priority: cand,
        });
        r.setVar(ops, 'relaxations', relaxations);
        lastTransientEdge = edge.edgeId;

        yield r.emit(
          'relax',
          'relaxImprove',
          {
            pass,
            u: r.getNodeLabel(edge.from),
            v: r.getNodeLabel(edge.to),
            du,
            w: edge.weight,
            cand,
            prevDv: prevDvNote,
            edgeId: edge.edgeId,
          },
          ops,
        );
      } else if (edges.length <= 80) {
        ops.push({
          t: 'compare',
          a: { literal: cand },
          b: { literal: prevDvNote },
          result: cand === dv ? 0 : 1,
        });
        r.setEdgeMark(ops, edge.edgeId, 'compare', true);
        lastTransientEdge = edge.edgeId;
        yield r.emit(
          'noImprove',
          'noImprove',
          {
            pass,
            u: r.getNodeLabel(edge.from),
            v: r.getNodeLabel(edge.to),
            du,
            w: edge.weight,
            cand,
            prevDv: prevDvNote,
            edgeId: edge.edgeId,
          },
          ops,
        );
      }
    }

    if (!changed) {
      const earlyOps: Op[] = [];
      clearTransient(earlyOps);
      yield r.emit('earlyExit', 'earlyExit', { pass }, earlyOps);
      break;
    }
  }

  // Pass V: detect any reachable negative cycle.
  for (const edge of edges) {
    const du = dist.get(edge.from) ?? Infinity;
    if (!Number.isFinite(du)) continue;
    const cand = Number((du + edge.weight).toFixed(6));
    const dv = dist.get(edge.to) ?? Infinity;
    if (cand < dv) {
      // Update pred to trigger edge so undirected 2-cycles & direct negative self-loops trace cleanly.
      pred.set(edge.to, edge.from);
      predEdge.set(edge.to, edge.edgeId);

      // Step back n times to guarantee landing inside the cycle.
      let entry: Id = edge.to;
      for (let i = 0; i < n; i++) {
        entry = pred.get(entry) ?? entry;
      }

      const cycleNodes: Id[] = [];
      const cycleEdges: Id[] = [];
      const seen = new Set<Id>();
      let cur: Id = entry;
      for (let i = 0; i <= n; i++) {
        cycleNodes.push(cur);
        if (seen.has(cur)) break;
        seen.add(cur);
        const eId = predEdge.get(cur);
        if (eId) cycleEdges.push(eId);
        const p = pred.get(cur);
        if (!p) break;
        cur = p;
      }
      cycleNodes.reverse();

      const cycOps: Op[] = [];
      clearTransient(cycOps);
      for (const node of input.graph.nodes) {
        r.setNodeMark(cycOps, node.id, 'frontier', false);
      }
      for (const nid of new Set(cycleNodes)) {
        r.setNodeMark(cycOps, nid, 'cycle', true);
      }
      for (const eid of new Set([...cycleEdges, edge.edgeId])) {
        r.setEdgeMark(cycOps, eid, 'mst', false);
        r.setEdgeMark(cycOps, eid, 'cycle', true);
      }
      const cycleLabel = cycleNodes.map((id) => r.getNodeLabel(id)).join(' → ');
      r.setVar(cycOps, 'hasNegativeCycle', true);
      r.setVar(cycOps, 'cycle', cycleLabel);

      yield r.emit(
        'negCycle',
        'negCycle',
        { cycle: cycleLabel, edgeId: edge.edgeId },
        cycOps,
      );
      return;
    }
  }

  // No reachable negative cycle: finalize nodes and optional target path.
  const finalOps: Op[] = [];
  clearTransient(finalOps);
  let reachable = 0;
  for (const node of input.graph.nodes) {
    r.setNodeMark(finalOps, node.id, 'frontier', false);
    if (Number.isFinite(dist.get(node.id) ?? Infinity)) {
      r.setNodeMark(finalOps, node.id, 'done', true);
      reachable += 1;
    }
  }

  const targetId = input.targetId ?? null;
  if (targetId && input.graph.nodes.some((node) => node.id === targetId)) {
    const td = dist.get(targetId) ?? Infinity;
    if (!Number.isFinite(td)) {
      yield r.emit(
        'done',
        'targetUnreachable',
        {
          start: r.getNodeLabel(input.startId),
          target: r.getNodeLabel(targetId),
        },
        finalOps,
      );
      return;
    }

    const pathNodes: Id[] = [];
    const pathEdges: Id[] = [];
    let cur: Id | undefined = targetId;
    let guard = 0;
    while (cur && guard <= n) {
      pathNodes.push(cur);
      if (cur === input.startId) break;
      const eId = predEdge.get(cur);
      if (eId) pathEdges.push(eId);
      cur = pred.get(cur);
      guard += 1;
    }
    pathNodes.reverse();
    pathEdges.reverse();

    for (const nid of pathNodes) r.setNodeMark(finalOps, nid, 'path', true);
    for (const eid of pathEdges) r.setEdgeMark(finalOps, eid, 'path', true);

    yield r.emit(
      'done',
      'pathFound',
      { path: pathNodes.map((id) => r.getNodeLabel(id)).join(' → '), dist: td },
      finalOps,
    );
    return;
  }

  yield r.emit(
    'done',
    'done',
    { passes: passesExecuted, reachable, total: n },
    finalOps,
  );
}
