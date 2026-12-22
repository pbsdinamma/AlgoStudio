import { describe, expect, it } from 'vitest';
import {
  EngineController,
  createSeededRng,
  createWorld,
  parseSourceAnchors,
  snapshotWorld,
  worldEquals,
  type ExecEvent,
} from '@/core';
import { getGraphAlgorithm, listGraphAlgorithms } from '@/algorithms/registry';
import { bfsPlain } from '@/algorithms/graphs/bfs/plain';
import { dfsPlain } from '@/algorithms/graphs/dfs/plain';
import { dijkstraPlain } from '@/algorithms/graphs/dijkstra/plain';
import { GRAPH_PRESETS, buildRandomGraph } from '@/algorithms/graphs/presets';
import {
  MAX_GRAPH_NODES,
  type GraphEdgeInput,
  type GraphNodeInput,
  type GraphTopology,
} from '@/algorithms/graphs/types';
import {
  addGraphEdge,
  addGraphNode,
  createInitialHistory,
  deleteGraphEdge,
  deleteGraphNode,
  moveGraphNodeWithoutInvalidating,
  redoHistory,
  setGraphDirected,
  undoHistory,
  updateGraphEdgeWeight,
} from '@/features/graphs/graphHistory';

function runToEnd(algoId: string, graph: GraphTopology, startId: string, targetId?: string | null): {
  engine: EngineController;
  events: ExecEvent[];
} {
  const algo = getGraphAlgorithm(algoId);
  if (!algo) throw new Error(`Missing graph algo ${algoId}`);
  const input = { graph, startId, targetId: targetId ?? null };
  const initial = algo.createInitialWorld(input);
  const engine = new EngineController(createWorld());
  engine.resetTrace(initial, 'generating', 64);
  const events = Array.from(algo.run(input));
  engine.appendChunk(events);
  engine.setRecordingStatus('complete');
  engine.seek(events.length);
  return { engine, events };
}

function makeRandomMultiGraph(seed: number, directed: boolean): GraphTopology {
  const rng = createSeededRng(seed);
  const nodeCount = 5 + Math.floor(rng() * 10);
  const nodes: GraphNodeInput[] = Array.from({ length: nodeCount }, (_, i) => ({
    id: `n:${i}`,
    label: `V${i}`,
  }));
  const edgeCount = Math.floor(rng() * (nodeCount * 2.5));
  const edges: GraphEdgeInput[] = [];
  for (let e = 0; e < edgeCount; e++) {
    const u = Math.floor(rng() * nodeCount);
    const v = Math.floor(rng() * nodeCount);
    // Include self-loops and parallel edges intentionally.
    edges.push({
      id: `e:${e}`,
      from: `n:${u}`,
      to: `n:${v}`,
      weight: Math.floor(rng() * 15),
    });
  }
  return { directed, nodes, edges };
}

describe('graph algorithms registry, anchors, and rewind', () => {
  it('registers all 8 graph algorithms with unique source anchors and exact emitted lines', () => {
    const all = listGraphAlgorithms();
    expect(all.map((a) => a.meta.id)).toEqual([
      'bfs',
      'dfs',
      'dijkstra',
      'bellman-ford',
      'floyd-warshall',
      'prim',
      'kruskal',
      'topological-sort',
    ]);

    const preset = GRAPH_PRESETS[2]!.build(7); // includes parallel edge, self-loop, unreachable nodes
    for (const algo of all) {
      const parsed = parseSourceAnchors(algo.source);
      expect(Object.keys(parsed.anchors).length).toBeGreaterThan(0);

      const graphForAlgo = algo.meta.requireUndirected
        ? { ...preset.graph, directed: false }
        : preset.graph;
      const { engine, events } = runToEnd(
        algo.meta.id,
        graphForAlgo,
        preset.startId,
        preset.targetId,
      );
      expect(events.length).toBeGreaterThan(0);

      for (const ev of events) {
        expect(
          Object.prototype.hasOwnProperty.call(parsed.anchors, ev.line),
          `${algo.meta.id} emitted unknown anchor "${ev.line}"`,
        ).toBe(true);
        const text = algo.meta.formatNote(ev.note);
        expect(text.length).toBeGreaterThan(0);
        expect(text).not.toBe(ev.note.key);
      }

      // Full rewind restores exact initial baseWorld.
      const base = snapshotWorld(engine.trace.baseWorld);
      engine.seek(0);
      expect(worldEquals(engine.world, base)).toBe(true);
    }
  });
});

describe('differential tests vs independent reference implementations', () => {
  it('BFS, DFS, and Dijkstra match reference results on 30 random directed/undirected multigraphs', () => {
    for (let trial = 0; trial < 30; trial++) {
      const directed = trial % 2 === 0;
      const graph = makeRandomMultiGraph(1000 + trial, directed);
      const startId = 'n:0';
      const targetId = `n:${graph.nodes.length - 1}`;

      // BFS
      const bfsRef = bfsPlain(graph, startId);
      const bfsRun = runToEnd('bfs', graph, startId);
      const bfsOrder = bfsRun.engine.world.frontiers.get('order')?.items.map((it) => String(it.value));
      expect(bfsOrder).toEqual(bfsRef.order);
      for (const node of graph.nodes) {
        const wn = bfsRun.engine.world.nodes.get(node.id);
        expect(wn?.structure === 'graph' && wn.fields.dist).toBe(bfsRef.dist.get(node.id));
        expect(wn?.structure === 'graph' && wn.fields.pred).toBe(bfsRef.pred.get(node.id));
      }

      // DFS
      const dfsRef = dfsPlain(graph, startId);
      const dfsRun = runToEnd('dfs', graph, startId);
      const dfsOrder = dfsRun.engine.world.frontiers.get('order')?.items.map((it) => String(it.value));
      expect(dfsOrder).toEqual(dfsRef.order);
      expect(dfsRun.engine.world.frames).toHaveLength(0);
      for (const node of graph.nodes) {
        const wn = dfsRun.engine.world.nodes.get(node.id);
        expect(wn?.structure === 'graph' && wn.fields.discovered).toBe(dfsRef.discovered.get(node.id));
        expect(wn?.structure === 'graph' && wn.fields.finished).toBe(dfsRef.finished.get(node.id));
        expect(wn?.structure === 'graph' && wn.fields.pred).toBe(dfsRef.pred.get(node.id));
      }

      // Dijkstra
      const dRef = dijkstraPlain(graph, startId);
      const dRun = runToEnd('dijkstra', graph, startId, targetId);
      for (const node of graph.nodes) {
        const wn = dRun.engine.world.nodes.get(node.id);
        expect(wn?.structure === 'graph' && wn.fields.dist).toBe(dRef.dist.get(node.id));
        expect(wn?.structure === 'graph' && wn.fields.pred).toBe(dRef.pred.get(node.id));
      }
      // If target reachable, verify winning edge id is marked path
      const targetWinEdge = dRef.predEdge.get(targetId);
      if (targetWinEdge) {
        expect(dRun.engine.world.marks.get(`e:${targetWinEdge}`)?.has('path')).toBe(true);
      }
    }
  });

  it('rejects negative weights on Dijkstra (including self-loops) and missing start nodes', () => {
    const dijkstra = getGraphAlgorithm('dijkstra')!;
    const bfs = getGraphAlgorithm('bfs')!;
    const negPreset = GRAPH_PRESETS.find((p) => p.id === 'negative-weight')!.build(1);

    const negMsg = dijkstra.validate({ graph: negPreset.graph, startId: 'n:A', targetId: 'n:D' });
    expect(negMsg).toMatch(/negative/i);
    expect(negMsg).toContain('-3');

    const negSelfLoop: GraphTopology = {
      directed: true,
      nodes: [{ id: 'n:A', label: 'A' }],
      edges: [{ id: 'e:loop', from: 'n:A', to: 'n:A', weight: -1 }],
    };
    expect(dijkstra.validate({ graph: negSelfLoop, startId: 'n:A' })).toMatch(/negative/i);

    expect(bfs.validate({ graph: negPreset.graph, startId: 'n:MISSING' })).toMatch(/does not exist/i);
    expect(dijkstra.validate({ graph: negPreset.graph, startId: 'n:MISSING' })).toMatch(/does not exist/i);
  });

  it('handles parallel edges by selecting shortest edge and reports unreachable target', () => {
    const preset = GRAPH_PRESETS.find((p) => p.id === 'unreachable-components')!.build(1);
    const { engine, events } = runToEnd('dijkstra', preset.graph, 'n:A', 'n:E');
    const bNode = engine.world.nodes.get('n:B');
    expect(bNode?.structure === 'graph' ? bNode.fields.dist : undefined).toBe(3);
    // e:2 has weight 3 (< e:1 weight 9)
    expect(engine.world.marks.get('e:e:2')?.has('mst')).toBe(true);
    expect(engine.world.marks.get('e:e:1')?.has('mst') ?? false).toBe(false);
    expect(events.at(-1)?.note.key).toBe('targetUnreachable');
  });

  it('runs cleanly at the 150-node limit', () => {
    const large = buildRandomGraph(MAX_GRAPH_NODES, 260, false, 42);
    const { engine } = runToEnd('dijkstra', large.graph, large.startId, large.targetId);
    const ref = dijkstraPlain(large.graph, large.startId);
    const targetNode = engine.world.nodes.get(large.targetId);
    expect(targetNode?.structure === 'graph' ? targetNode.fields.dist : undefined).toBe(
      ref.dist.get(large.targetId),
    );
  });
});

describe('graph editor history, validation, and invalidation rules', () => {
  it('enforces 150-node cap, validates weights, supports undo/redo, and never invalidates on move', () => {
    const preset = GRAPH_PRESETS[0]!.build(42);
    let hist = createInitialHistory(preset.graph, preset.positions);

    // Moving a node records undo WITHOUT flagging topologyChanged!
    const moved = moveGraphNodeWithoutInvalidating(hist, 'n:A', 200, 300, true);
    expect(moved.present.positions['n:A']).toEqual({ x: 200, y: 300 });
    const undoMove = undoHistory(moved);
    expect(undoMove.topologyChanged).toBe(false);
    expect(undoMove.history.present.positions['n:A']).toEqual({ x: 130, y: 280 });
    const redoMove = redoHistory(undoMove.history);
    expect(redoMove.topologyChanged).toBe(false);
    expect(redoMove.history.present.positions['n:A']).toEqual({ x: 200, y: 300 });

    // Adding node, edge, weight edit, direction toggle DO invalidate trace
    const addN = addGraphNode(hist, 500, 500, 'Z');
    expect(addN.topologyChanged).toBe(true);
    hist = addN.history;

    const badW = addGraphEdge(hist, 'n:A', addN.nodeId!, 'abc');
    expect(badW.error).toMatch(/valid finite number/i);

    const goodE = addGraphEdge(hist, 'n:A', addN.nodeId!, '-2.5');
    expect(goodE.topologyChanged).toBe(true);
    hist = goodE.history;

    const updW = updateGraphEdgeWeight(hist, goodE.edgeId!, '7');
    expect(updW.topologyChanged).toBe(true);
    hist = updW.history;

    const dir = setGraphDirected(hist, false);
    expect(dir.topologyChanged).toBe(true);
    hist = dir.history;

    const delE = deleteGraphEdge(hist, goodE.edgeId!);
    expect(delE.topologyChanged).toBe(true);
    hist = delE.history;

    const delN = deleteGraphNode(hist, addN.nodeId!);
    expect(delN.topologyChanged).toBe(true);
    hist = delN.history;

    // 150-node limit
    const full = buildRandomGraph(MAX_GRAPH_NODES, MAX_GRAPH_NODES - 1, true, 1);
    const fullHist = createInitialHistory(full.graph, full.positions);
    const overCap = addGraphNode(fullHist, 100, 100);
    expect(overCap.error).toMatch(/150/);
  });
});
