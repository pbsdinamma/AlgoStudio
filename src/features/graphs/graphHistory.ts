import { z } from 'zod';
import {
  MAX_GRAPH_NODES,
  topologySignature,
  type GraphEdgeInput,
  type GraphNodeInput,
  type GraphPositions,
  type GraphTopology,
} from '@/algorithms/graphs/types';
import { clampPosition, clonePositions } from '@/algorithms/graphs/presets';

export interface GraphEditorSnapshot {
  readonly graph: GraphTopology;
  readonly positions: GraphPositions;
  readonly nextNodeSeq: number;
  readonly nextEdgeSeq: number;
}

export interface GraphEditorHistory {
  readonly past: readonly GraphEditorSnapshot[];
  readonly present: GraphEditorSnapshot;
  readonly future: readonly GraphEditorSnapshot[];
}

export const nodeLabelSchema = z
  .string()
  .trim()
  .min(1, 'Node label is required.')
  .max(6, 'Node label must be 6 characters or fewer.');

export const edgeWeightSchema = z
  .string()
  .trim()
  .refine((v) => /^-?\d+(\.\d+)?$/.test(v), 'Weight must be a valid finite number.')
  .transform((v) => Number(v))
  .refine((n) => Number.isFinite(n) && Math.abs(n) <= 9999, 'Weight must be between -9999 and 9999.');

const MAX_HISTORY = 80;

export function createInitialHistory(
  graph: GraphTopology,
  positions: GraphPositions,
): GraphEditorHistory {
  let maxEdge = 0;
  for (const e of graph.edges) {
    const m = /^e:(\d+)$/.exec(e.id);
    if (m && m[1]) maxEdge = Math.max(maxEdge, Number(m[1]));
  }
  return {
    past: [],
    present: {
      graph: {
        directed: graph.directed,
        nodes: graph.nodes.map((n) => ({ ...n })),
        edges: graph.edges.map((e) => ({ ...e })),
      },
      positions: clonePositions(positions),
      nextNodeSeq: graph.nodes.length,
      nextEdgeSeq: maxEdge + 1,
    },
    future: [],
  };
}

export function commitSnapshot(
  history: GraphEditorHistory,
  next: GraphEditorSnapshot,
): { history: GraphEditorHistory; topologyChanged: boolean } {
  const prevSig = topologySignature(history.present.graph);
  const nextSig = topologySignature(next.graph);
  const past = [...history.past, history.present];
  if (past.length > MAX_HISTORY) {
    past.shift();
  }
  return {
    history: { past, present: next, future: [] },
    topologyChanged: prevSig !== nextSig,
  };
}

export function undoHistory(
  history: GraphEditorHistory,
): { history: GraphEditorHistory; topologyChanged: boolean } {
  if (history.past.length === 0) {
    return { history, topologyChanged: false };
  }
  const previous = history.past[history.past.length - 1]!;
  const topologyChanged =
    topologySignature(history.present.graph) !== topologySignature(previous.graph);
  return {
    history: {
      past: history.past.slice(0, -1),
      present: previous,
      future: [history.present, ...history.future],
    },
    topologyChanged,
  };
}

export function redoHistory(
  history: GraphEditorHistory,
): { history: GraphEditorHistory; topologyChanged: boolean } {
  if (history.future.length === 0) {
    return { history, topologyChanged: false };
  }
  const next = history.future[0]!;
  const topologyChanged =
    topologySignature(history.present.graph) !== topologySignature(next.graph);
  return {
    history: {
      past: [...history.past, history.present],
      present: next,
      future: history.future.slice(1),
    },
    topologyChanged,
  };
}

export function generateUniqueNodeId(snapshot: GraphEditorSnapshot): { id: string; label: string; nextSeq: number } {
  const existing = new Set(snapshot.graph.nodes.map((n) => n.id));
  let seq = snapshot.nextNodeSeq;
  while (true) {
    const label = seq < 26 ? String.fromCharCode(65 + seq) : `N${seq}`;
    const id = seq < 26 ? `n:${String.fromCharCode(65 + seq)}` : `n:${seq}`;
    seq += 1;
    if (!existing.has(id)) {
      return { id, label, nextSeq: seq };
    }
  }
}

export function addGraphNode(
  history: GraphEditorHistory,
  x: number,
  y: number,
  customLabel?: string,
): { history: GraphEditorHistory; nodeId?: string; error?: string; topologyChanged: boolean } {
  if (history.present.graph.nodes.length >= MAX_GRAPH_NODES) {
    return {
      history,
      error: `Node limit reached: maximum ${MAX_GRAPH_NODES} nodes allowed.`,
      topologyChanged: false,
    };
  }
  const generated = generateUniqueNodeId(history.present);
  let label = generated.label;
  if (customLabel !== undefined && customLabel.trim() !== '') {
    const parsed = nodeLabelSchema.safeParse(customLabel);
    if (!parsed.success) {
      return { history, error: parsed.error.issues[0]?.message ?? 'Invalid label.', topologyChanged: false };
    }
    label = parsed.data;
  }

  const node: GraphNodeInput = { id: generated.id, label };
  const clamped = clampPosition(x, y);
  const next: GraphEditorSnapshot = {
    graph: {
      ...history.present.graph,
      nodes: [...history.present.graph.nodes, node],
    },
    positions: { ...history.present.positions, [node.id]: clamped },
    nextNodeSeq: generated.nextSeq,
    nextEdgeSeq: history.present.nextEdgeSeq,
  };
  return { ...commitSnapshot(history, next), nodeId: node.id };
}

export function deleteGraphNode(
  history: GraphEditorHistory,
  nodeId: string,
): { history: GraphEditorHistory; topologyChanged: boolean } {
  if (!history.present.graph.nodes.some((n) => n.id === nodeId)) {
    return { history, topologyChanged: false };
  }
  const nextPos = clonePositions(history.present.positions);
  delete nextPos[nodeId];
  const next: GraphEditorSnapshot = {
    graph: {
      ...history.present.graph,
      nodes: history.present.graph.nodes.filter((n) => n.id !== nodeId),
      edges: history.present.graph.edges.filter((e) => e.from !== nodeId && e.to !== nodeId),
    },
    positions: nextPos,
    nextNodeSeq: history.present.nextNodeSeq,
    nextEdgeSeq: history.present.nextEdgeSeq,
  };
  return commitSnapshot(history, next);
}

export function renameGraphNode(
  history: GraphEditorHistory,
  nodeId: string,
  rawLabel: string,
): { history: GraphEditorHistory; error?: string; topologyChanged: boolean } {
  const parsed = nodeLabelSchema.safeParse(rawLabel);
  if (!parsed.success) {
    return { history, error: parsed.error.issues[0]?.message ?? 'Invalid label.', topologyChanged: false };
  }
  const next: GraphEditorSnapshot = {
    ...history.present,
    graph: {
      ...history.present.graph,
      nodes: history.present.graph.nodes.map((n) =>
        n.id === nodeId ? { ...n, label: parsed.data } : n,
      ),
    },
  };
  return commitSnapshot(history, next);
}

export function addGraphEdge(
  history: GraphEditorHistory,
  from: string,
  to: string,
  rawWeight: string | number,
): { history: GraphEditorHistory; edgeId?: string; error?: string; topologyChanged: boolean } {
  const nodeIds = new Set(history.present.graph.nodes.map((n) => n.id));
  if (!nodeIds.has(from) || !nodeIds.has(to)) {
    return { history, error: 'Both edge endpoints must exist in the graph.', topologyChanged: false };
  }
  const parsed = edgeWeightSchema.safeParse(String(rawWeight));
  if (!parsed.success) {
    return { history, error: parsed.error.issues[0]?.message ?? 'Invalid edge weight.', topologyChanged: false };
  }
  const edge: GraphEdgeInput = {
    id: `e:${history.present.nextEdgeSeq}`,
    from,
    to,
    weight: parsed.data,
  };
  const next: GraphEditorSnapshot = {
    ...history.present,
    graph: {
      ...history.present.graph,
      edges: [...history.present.graph.edges, edge],
    },
    nextEdgeSeq: history.present.nextEdgeSeq + 1,
  };
  return { ...commitSnapshot(history, next), edgeId: edge.id };
}

export function updateGraphEdgeWeight(
  history: GraphEditorHistory,
  edgeId: string,
  rawWeight: string | number,
): { history: GraphEditorHistory; error?: string; topologyChanged: boolean } {
  const parsed = edgeWeightSchema.safeParse(String(rawWeight));
  if (!parsed.success) {
    return { history, error: parsed.error.issues[0]?.message ?? 'Invalid edge weight.', topologyChanged: false };
  }
  const next: GraphEditorSnapshot = {
    ...history.present,
    graph: {
      ...history.present.graph,
      edges: history.present.graph.edges.map((e) =>
        e.id === edgeId ? { ...e, weight: parsed.data } : e,
      ),
    },
  };
  return commitSnapshot(history, next);
}

export function deleteGraphEdge(
  history: GraphEditorHistory,
  edgeId: string,
): { history: GraphEditorHistory; topologyChanged: boolean } {
  if (!history.present.graph.edges.some((e) => e.id === edgeId)) {
    return { history, topologyChanged: false };
  }
  const next: GraphEditorSnapshot = {
    ...history.present,
    graph: {
      ...history.present.graph,
      edges: history.present.graph.edges.filter((e) => e.id !== edgeId),
    },
  };
  return commitSnapshot(history, next);
}

export function setGraphDirected(
  history: GraphEditorHistory,
  directed: boolean,
): { history: GraphEditorHistory; topologyChanged: boolean } {
  if (history.present.graph.directed === directed) {
    return { history, topologyChanged: false };
  }
  const next: GraphEditorSnapshot = {
    ...history.present,
    graph: { ...history.present.graph, directed },
  };
  return commitSnapshot(history, next);
}

export function moveGraphNodeWithoutInvalidating(
  history: GraphEditorHistory,
  nodeId: string,
  x: number,
  y: number,
  recordUndo: boolean,
  baseSnapshot?: GraphEditorSnapshot,
): GraphEditorHistory {
  if (!history.present.positions[nodeId]) return history;
  const clamped = clampPosition(x, y);
  const nextPresent: GraphEditorSnapshot = {
    ...history.present,
    positions: { ...history.present.positions, [nodeId]: clamped },
  };
  if (!recordUndo) {
    return { ...history, present: nextPresent };
  }
  const pastEntry = baseSnapshot ?? history.present;
  const past = [...history.past, pastEntry];
  if (past.length > MAX_HISTORY) past.shift();
  return { past, present: nextPresent, future: [] };
}
