import type { ExecEvent, Op, WorldSnapshot } from '@/core';
import { buildGraphInitialWorld, GraphOpRecorder } from '../traceHelper';
import { buildSortedAdjacency, type GraphRunInput } from '../types';

export function validateDfsInput(input: GraphRunInput): string | null {
  if (input.graph.nodes.length === 0) return 'Add at least one node before running DFS.';
  if (!input.graph.nodes.some((n) => n.id === input.startId)) {
    return `Start node "${input.startId}" does not exist in the graph.`;
  }
  return null;
}

export function createDfsInitialWorld(input: GraphRunInput): WorldSnapshot {
  return buildGraphInitialWorld(
    input.graph,
    [
      { id: 'stack', kind: 'stack', label: 'DFS Stack', items: [] },
      { id: 'order', kind: 'list', label: 'Visit Order', items: [] },
    ],
    { visitedCount: 0, timer: 0, start: input.startId },
  );
}

interface DfsFrameState {
  readonly nodeId: string;
  readonly depth: number;
  nextIdx: number;
}

export function* runDfs(input: GraphRunInput): Generator<ExecEvent, void, void> {
  const err = validateDfsInput(input);
  if (err) throw new Error(err);

  const r = new GraphOpRecorder(createDfsInitialWorld(input));
  const adj = buildSortedAdjacency(input.graph);
  const visited = new Set<string>([input.startId]);
  let timer = 0;
  let visitCount = 0;
  let lastTransientEdge: string | null = null;
  let currentActiveNode: string | null = null;

  const frames: DfsFrameState[] = [{ nodeId: input.startId, depth: 0, nextIdx: 0 }];

  const enterNode = (state: DfsFrameState): ExecEvent => {
    const ops: Op[] = [];
    if (lastTransientEdge) {
      r.setEdgeMark(ops, lastTransientEdge, 'compare', false);
      lastTransientEdge = null;
    }
    if (currentActiveNode && currentActiveNode !== state.nodeId) {
      r.setNodeMark(ops, currentActiveNode, 'current', false);
      r.setNodeMark(ops, currentActiveNode, 'frontier', true);
    }
    timer += 1;
    visitCount += 1;
    const label = r.getNodeLabel(state.nodeId);
    r.patchGraph(ops, state.nodeId, 'discovered', timer);
    r.patchGraph(ops, state.nodeId, 'dist', state.depth);
    r.setNodeMark(ops, state.nodeId, 'frontier', false);
    r.setNodeMark(ops, state.nodeId, 'current', true);
    currentActiveNode = state.nodeId;
    r.pushFrame(ops, {
      id: `f:${state.nodeId}`,
      label: `dfs(${label})`,
      args: { depth: state.depth, disc: timer },
      line: 'enter',
    });
    r.frontierInsert(ops, 'stack', r.frontierItems('stack').length, {
      id: `st:${state.nodeId}`,
      value: state.nodeId,
      label,
    });
    r.frontierInsert(ops, 'order', visitCount - 1, {
      id: `ord:${state.nodeId}`,
      value: state.nodeId,
      label,
    });
    r.setVar(ops, 'timer', timer);
    r.setVar(ops, 'visitedCount', visitCount);
    return r.emit(
      'enter',
      'enter',
      { u: label, depth: state.depth, disc: timer, order: visitCount },
      ops,
    );
  };

  yield enterNode(frames[0]!);

  while (frames.length > 0) {
    const top = frames[frames.length - 1]!;
    const neighbors = adj.get(top.nodeId) ?? [];
    const uLabel = r.getNodeLabel(top.nodeId);

    if (top.nextIdx < neighbors.length) {
      const edge = neighbors[top.nextIdx]!;
      top.nextIdx += 1;

      const ops: Op[] = [];
      if (lastTransientEdge) {
        r.setEdgeMark(ops, lastTransientEdge, 'compare', false);
        lastTransientEdge = null;
      }

      if (edge.to === top.nodeId) {
        r.setEdgeMark(ops, edge.edgeId, 'compare', true);
        lastTransientEdge = edge.edgeId;
        yield r.emit('selfLoop', 'selfLoop', { u: uLabel, edgeId: edge.edgeId }, ops);
        continue;
      }

      const vLabel = r.getNodeLabel(edge.to);
      if (!visited.has(edge.to)) {
        visited.add(edge.to);
        r.patchGraph(ops, edge.to, 'pred', top.nodeId);
        r.setEdgeMark(ops, edge.edgeId, 'mst', true);
        yield r.emit('treeEdge', 'treeEdge', { u: uLabel, v: vLabel }, ops);

        const child: DfsFrameState = { nodeId: edge.to, depth: top.depth + 1, nextIdx: 0 };
        frames.push(child);
        yield enterNode(child);
      } else {
        r.setEdgeMark(ops, edge.edgeId, 'compare', true);
        lastTransientEdge = edge.edgeId;
        yield r.emit('skipVisited', 'skipVisited', { u: uLabel, v: vLabel }, ops);
      }
      continue;
    }

    // Finish current frame
    frames.pop();
    timer += 1;
    const finOps: Op[] = [];
    if (lastTransientEdge) {
      r.setEdgeMark(finOps, lastTransientEdge, 'compare', false);
      lastTransientEdge = null;
    }
    r.patchGraph(finOps, top.nodeId, 'finished', timer);
    r.setNodeMark(finOps, top.nodeId, 'current', false);
    r.setNodeMark(finOps, top.nodeId, 'frontier', false);
    r.setNodeMark(finOps, top.nodeId, 'done', true);
    r.popFrame(finOps);
    const stItems = r.frontierItems('stack');
    if (stItems.length > 0) {
      r.frontierRemove(finOps, 'stack', stItems.length - 1);
    }
    r.setVar(finOps, 'timer', timer);

    const parent = frames[frames.length - 1];
    if (parent) {
      r.setNodeMark(finOps, parent.nodeId, 'frontier', false);
      r.setNodeMark(finOps, parent.nodeId, 'current', true);
      currentActiveNode = parent.nodeId;
    } else {
      currentActiveNode = null;
    }

    yield r.emit('finish', 'finish', { u: uLabel, fin: timer }, finOps);
  }

  const total = input.graph.nodes.length;
  yield r.emit(
    'done',
    'done',
    { visited: visitCount, total, unreachable: total - visitCount },
    [],
  );
}
