import type { ExecEvent, Id, Op, WorldSnapshot } from '@/core';
import { buildGraphInitialWorld, GraphOpRecorder } from '../traceHelper';
import { compareIds, MAX_FLOYD_WARSHALL_NODES, type GraphRunInput } from '../types';

export const FW_DIST_TABLE = 'dist';
export const FW_NEXT_TABLE = 'next';

function buildInitialMatrices(input: GraphRunInput): {
  nodeIds: Id[];
  labels: string[];
  dist: (number | null)[][];
  nextIdx: (number | null)[][];
  nextEdge: (Id | null)[][];
} {
  const sorted = [...input.graph.nodes].sort((a, b) => compareIds(a.id, b.id));
  const nodeIds = sorted.map((n) => n.id);
  const labels = sorted.map((n) => n.label);
  const idxMap = new Map(nodeIds.map((id, i) => [id, i]));
  const n = nodeIds.length;

  const dist: (number | null)[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (i === j ? 0 : null)),
  );
  const nextIdx: (number | null)[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (i === j ? i : null)),
  );
  const nextEdge: (Id | null)[][] = Array.from({ length: n }, () =>
    Array.from({ length: n }, () => null),
  );

  // Sort edges by id so equal-weight parallel edge tie-breaking is deterministic.
  const edges = [...input.graph.edges].sort((a, b) => compareIds(a.id, b.id));
  for (const e of edges) {
    const u = idxMap.get(e.from);
    const v = idxMap.get(e.to);
    if (u === undefined || v === undefined) continue;
    if (dist[u]![v] === null || e.weight < dist[u]![v]!) {
      dist[u]![v] = e.weight;
      nextIdx[u]![v] = v;
      nextEdge[u]![v] = e.id;
    }
    if (!input.graph.directed && u !== v && (dist[v]![u] === null || e.weight < dist[v]![u]!)) {
      dist[v]![u] = e.weight;
      nextIdx[v]![u] = u;
      nextEdge[v]![u] = e.id;
    }
  }

  return { nodeIds, labels, dist, nextIdx, nextEdge };
}

export function validateFloydWarshallInput(input: GraphRunInput): string | null {
  if (input.graph.nodes.length === 0) {
    return 'Add at least one node before running Floyd-Warshall.';
  }
  if (input.graph.nodes.length > MAX_FLOYD_WARSHALL_NODES) {
    return `Floyd-Warshall animated matrix view is limited to ${MAX_FLOYD_WARSHALL_NODES} nodes (graph has ${input.graph.nodes.length}).`;
  }
  for (const edge of input.graph.edges) {
    if (!Number.isFinite(edge.weight)) {
      return `Edge ${edge.id} has an invalid non-finite weight.`;
    }
  }
  return null;
}

export function createFloydWarshallInitialWorld(input: GraphRunInput): WorldSnapshot {
  const { labels, dist, nextIdx } = buildInitialMatrices(input);
  const nextCells = nextIdx.map((row) => row.map((v) => (v === null ? null : labels[v] ?? null)));
  return buildGraphInitialWorld(
    input.graph,
    [],
    {
      k: -1,
      relaxations: 0,
      hasNegativeCycle: false,
      start: input.startId,
      target: input.targetId ?? null,
    },
    {
      tables: [
        {
          id: FW_DIST_TABLE,
          label: 'Distance Matrix dist[i][j]',
          rows: labels.length,
          cols: labels.length,
          rowLabels: labels,
          colLabels: labels,
          cells: dist,
        },
        {
          id: FW_NEXT_TABLE,
          label: 'Next-Hop Matrix next[i][j]',
          rows: labels.length,
          cols: labels.length,
          rowLabels: labels,
          colLabels: labels,
          cells: nextCells,
        },
      ],
    },
  );
}

export function* runFloydWarshall(input: GraphRunInput): Generator<ExecEvent, void, void> {
  const err = validateFloydWarshallInput(input);
  if (err) throw new Error(err);

  const { nodeIds, labels, dist, nextIdx, nextEdge } = buildInitialMatrices(input);
  const n = nodeIds.length;
  const idxMap = new Map(nodeIds.map((id, i) => [id, i]));
  const r = new GraphOpRecorder(createFloydWarshallInitialWorld(input));

  yield r.emit('init', 'init', { n }, []);

  let relaxations = 0;
  let lastKNode: Id | null = null;
  const emitNoImprove = n <= 8;

  for (let k = 0; k < n; k++) {
    const phaseOps: Op[] = [];
    r.clearTableTransientMarks(phaseOps, FW_DIST_TABLE);
    r.clearTableTransientMarks(phaseOps, FW_NEXT_TABLE);
    if (lastKNode) r.setNodeMark(phaseOps, lastKNode, 'current', false);
    r.setNodeMark(phaseOps, nodeIds[k]!, 'current', true);
    lastKNode = nodeIds[k]!;
    r.setVar(phaseOps, 'k', k);
    yield r.emit('phaseK', 'phaseK', { k: labels[k]!, idx: k + 1, n }, phaseOps);

    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const dik = dist[i]![k];
        const dkj = dist[k]![j];
        if (dik === null || dik === undefined || dkj === null || dkj === undefined) continue;
        const cand = Number((dik + dkj).toFixed(6));
        const prev = dist[i]![j] ?? null;

        if (prev === null || cand < prev) {
          const ops: Op[] = [];
          r.clearTableTransientMarks(ops, FW_DIST_TABLE);
          r.clearTableTransientMarks(ops, FW_NEXT_TABLE);

          dist[i]![j] = cand;
          const nxt = nextIdx[i]![k] ?? null;
          nextIdx[i]![j] = nxt;
          nextEdge[i]![j] = nextEdge[i]![k] ?? null;
          relaxations += 1;

          const nextLabel = nxt === null ? null : (labels[nxt] ?? null);
          ops.push({ t: 'compare', a: { literal: cand }, b: { literal: prev }, result: -1 });
          r.setCell(ops, FW_DIST_TABLE, i, j, cand, [
            [i, k],
            [k, j],
          ]);
          r.setCellMark(ops, FW_DIST_TABLE, i, k, 'compare', true);
          if (k !== i || j !== k) {
            r.setCellMark(ops, FW_DIST_TABLE, k, j, 'compare', true);
          }
          r.setCellMark(ops, FW_DIST_TABLE, i, j, 'write', true);
          r.setCell(ops, FW_NEXT_TABLE, i, j, nextLabel, [[i, k]]);
          r.setCellMark(ops, FW_NEXT_TABLE, i, j, 'write', true);
          r.setVar(ops, 'relaxations', relaxations);

          yield r.emit(
            'relax',
            'relaxImprove',
            {
              i: labels[i]!,
              j: labels[j]!,
              k: labels[k]!,
              dik,
              dkj,
              cand,
              prev,
              nextLabel,
            },
            ops,
          );
        } else if (emitNoImprove && i !== k && j !== k) {
          const ops: Op[] = [];
          r.clearTableTransientMarks(ops, FW_DIST_TABLE);
          r.clearTableTransientMarks(ops, FW_NEXT_TABLE);
          ops.push({
            t: 'compare',
            a: { literal: cand },
            b: { literal: prev },
            result: cand === prev ? 0 : 1,
          });
          const marked = new Set<string>();
          const markCmp = (rr: number, cc: number): void => {
            const key = `${rr}:${cc}`;
            if (marked.has(key)) return;
            marked.add(key);
            r.setCellMark(ops, FW_DIST_TABLE, rr, cc, 'compare', true);
          };
          markCmp(i, k);
          markCmp(k, j);
          markCmp(i, j);
          yield r.emit(
            'noImprove',
            'noImprove',
            {
              i: labels[i]!,
              j: labels[j]!,
              k: labels[k]!,
              dik,
              dkj,
              cand,
              prev,
            },
            ops,
          );
        }
      }
    }
  }

  // Negative cycle detection on diagonal
  const negIndices: number[] = [];
  for (let i = 0; i < n; i++) {
    const diag = dist[i]![i];
    if (diag !== null && diag !== undefined && diag < 0) {
      negIndices.push(i);
    }
  }

  if (negIndices.length > 0) {
    const cycOps: Op[] = [];
    r.clearTableTransientMarks(cycOps, FW_DIST_TABLE);
    r.clearTableTransientMarks(cycOps, FW_NEXT_TABLE);
    if (lastKNode) r.setNodeMark(cycOps, lastKNode, 'current', false);

    for (const idx of negIndices) {
      r.setCellMark(cycOps, FW_DIST_TABLE, idx, idx, 'error', true);
      r.setCellMark(cycOps, FW_DIST_TABLE, idx, idx, 'cycle', true);
      r.setNodeMark(cycOps, nodeIds[idx]!, 'cycle', true);
    }
    const negSet = new Set(negIndices.map((i) => nodeIds[i]!));
    for (const e of input.graph.edges) {
      if (negSet.has(e.from) && negSet.has(e.to)) {
        r.setEdgeMark(cycOps, e.id, 'cycle', true);
      }
    }
    const names = negIndices.map((i) => labels[i]!).join(', ');
    r.setVar(cycOps, 'hasNegativeCycle', true);
    r.setVar(cycOps, 'negativeNodes', names);
    yield r.emit('negCycle', 'negCycle', { nodes: names }, cycOps);
    return;
  }

  // Finalize optional shortest path reconstruction via next[][]
  const doneOps: Op[] = [];
  r.clearTableTransientMarks(doneOps, FW_DIST_TABLE);
  r.clearTableTransientMarks(doneOps, FW_NEXT_TABLE);
  if (lastKNode) r.setNodeMark(doneOps, lastKNode, 'current', false);

  const s = idxMap.get(input.startId);
  const t = input.targetId ? idxMap.get(input.targetId) : undefined;
  if (s !== undefined && t !== undefined) {
    const totalDist = dist[s]![t];
    if (totalDist === null || totalDist === undefined || nextIdx[s]![t] === null) {
      yield r.emit(
        'done',
        'targetUnreachable',
        { start: labels[s]!, target: labels[t]! },
        doneOps,
      );
      return;
    }

    const pathNodes: Id[] = [nodeIds[s]!];
    const pathLabels: string[] = [labels[s]!];
    const pathEdges: Id[] = [];
    r.setNodeMark(doneOps, nodeIds[s]!, 'path', true);
    r.setCellMark(doneOps, FW_DIST_TABLE, s, t, 'done', true);

    let cur = s;
    let guard = 0;
    while (cur !== t && guard <= n) {
      const nxt = nextIdx[cur]![t];
      if (nxt === null || nxt === undefined) break;
      const eId = nextEdge[cur]![t];
      if (eId) pathEdges.push(eId);
      r.setCellMark(doneOps, FW_NEXT_TABLE, cur, t, 'path', true);
      cur = nxt;
      pathNodes.push(nodeIds[cur]!);
      pathLabels.push(labels[cur]!);
      r.setNodeMark(doneOps, nodeIds[cur]!, 'path', true);
      guard += 1;
    }
    for (const eId of pathEdges) {
      r.setEdgeMark(doneOps, eId, 'path', true);
    }

    yield r.emit(
      'done',
      'pathFound',
      { path: pathLabels.join(' → '), dist: totalDist },
      doneOps,
    );
    return;
  }

  yield r.emit('done', 'done', { n, relaxations }, doneOps);
}
