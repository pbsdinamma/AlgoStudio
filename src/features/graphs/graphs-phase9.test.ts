import { describe, expect, it } from 'vitest';
import {
  EngineController,
  createSeededRng,
  createWorld,
  parseSourceAnchors,
  snapshotWorld,
  worldEquals,
} from '@/core';
import { getGraphAlgorithm } from '@/algorithms/registry';
import { bellmanFordPlain } from '@/algorithms/graphs/bellman-ford/plain';
import { floydWarshallPlain } from '@/algorithms/graphs/floyd-warshall/plain';
import { kruskalPlain } from '@/algorithms/graphs/kruskal/plain';
import { primPlain } from '@/algorithms/graphs/prim/plain';
import { GRAPH_PRESETS } from '@/algorithms/graphs/presets';
import { topologicalSortPlain } from '@/algorithms/graphs/topological-sort/plain';
import {
  MAX_FLOYD_WARSHALL_NODES,
  compareIds,
  type GraphEdgeInput,
  type GraphNodeInput,
  type GraphRunInput,
  type GraphTopology,
} from '@/algorithms/graphs/types';

function runGraph(id: string, input: GraphRunInput) {
  const algo = getGraphAlgorithm(id);
  if (!algo) throw new Error(`Missing graph algo ${id}`);
  const engine = new EngineController(createWorld());
  const base = algo.createInitialWorld(input);
  engine.resetTrace(base, 'generating', 128);
  const events = Array.from(algo.run(input));
  engine.appendChunk(events);
  engine.setRecordingStatus('complete');
  engine.seek(events.length);
  return { algo, engine, events };
}

function makeRandomGraph(
  rng: () => number,
  nodeCount: number,
  edgeCount: number,
  directed: boolean,
  allowNegative: boolean,
): GraphTopology {
  const nodes: GraphNodeInput[] = Array.from({ length: nodeCount }, (_, i) => ({
    id: `n:${i}`,
    label: `N${i}`,
  }));
  const edges: GraphEdgeInput[] = [];
  for (let i = 0; i < edgeCount; i++) {
    const u = Math.floor(rng() * nodeCount);
    const v = Math.floor(rng() * nodeCount);
    const weight = allowNegative
      ? Math.floor(rng() * 14) - 4 // [-4..9]
      : 1 + Math.floor(rng() * 12);
    edges.push({ id: `e:${i}`, from: `n:${u}`, to: `n:${v}`, weight });
  }
  return { directed, nodes, edges };
}

function makeRandomDag(rng: () => number, nodeCount: number, edgeCount: number): GraphTopology {
  const nodes: GraphNodeInput[] = Array.from({ length: nodeCount }, (_, i) => ({
    id: `n:${i}`,
    label: `N${i}`,
  }));
  const edges: GraphEdgeInput[] = [];
  for (let i = 0; i < edgeCount; i++) {
    const u = Math.floor(rng() * nodeCount);
    const v = Math.floor(rng() * nodeCount);
    if (u === v) continue;
    const [from, to] = u < v ? [u, v] : [v, u];
    edges.push({ id: `e:${i}`, from: `n:${from}`, to: `n:${to}`, weight: 1 });
  }
  return { directed: true, nodes, edges };
}

describe('Phase 9 graph suite: anchors, rewind, and input rules', () => {
  it('registers all 5 Phase 9 algorithms with unique anchors, valid notes, and exact rewind', () => {
    const ids = ['bellman-ford', 'floyd-warshall', 'prim', 'kruskal', 'topological-sort'];
    const samples: Record<string, GraphRunInput> = {
      'bellman-ford': {
        graph: GRAPH_PRESETS.find((p) => p.id === 'negative-weight')!.build(1).graph,
        startId: 'n:A',
        targetId: 'n:D',
      },
      'floyd-warshall': {
        graph: GRAPH_PRESETS.find((p) => p.id === 'negative-weight')!.build(1).graph,
        startId: 'n:A',
        targetId: 'n:D',
      },
      prim: {
        graph: GRAPH_PRESETS.find((p) => p.id === 'undirected-mesh')!.build(1).graph,
        startId: 'n:A',
      },
      kruskal: {
        graph: GRAPH_PRESETS.find((p) => p.id === 'undirected-mesh')!.build(1).graph,
        startId: 'n:A',
      },
      'topological-sort': {
        graph: GRAPH_PRESETS.find((p) => p.id === 'dag-course')!.build(1).graph,
        startId: 'n:A',
      },
    };

    for (const id of ids) {
      const algo = getGraphAlgorithm(id);
      expect(algo).toBeDefined();
      const parsed = parseSourceAnchors(algo!.source);
      expect(Object.keys(parsed.anchors).length).toBeGreaterThan(0);

      const { engine, events } = runGraph(id, samples[id]!);
      for (const ev of events) {
        expect(
          Object.prototype.hasOwnProperty.call(parsed.anchors, ev.line),
          `${id} emitted unknown anchor "${ev.line}"`,
        ).toBe(true);
        const note = algo!.meta.formatNote(ev.note);
        expect(note.length).toBeGreaterThan(0);
        expect(note).not.toBe(ev.note.key);
      }

      const base = snapshotWorld(engine.trace.baseWorld);
      engine.seek(0);
      expect(worldEquals(engine.world, base)).toBe(true);
    }
  });

  it('enforces directed/undirected rules and Floyd-Warshall 25-node limit', () => {
    const dirGraph = GRAPH_PRESETS.find((p) => p.id === 'dijkstra-classic')!.build(1).graph;
    const undirGraph = GRAPH_PRESETS.find((p) => p.id === 'undirected-mesh')!.build(1).graph;

    expect(getGraphAlgorithm('prim')!.validate({ graph: dirGraph, startId: 'n:A' })).toMatch(
      /undirected/i,
    );
    expect(getGraphAlgorithm('kruskal')!.validate({ graph: dirGraph, startId: 'n:A' })).toMatch(
      /undirected/i,
    );
    expect(
      getGraphAlgorithm('topological-sort')!.validate({ graph: undirGraph, startId: 'n:A' }),
    ).toMatch(/directed/i);

    // 25 nodes allowed; 26 nodes rejected
    const g25: GraphTopology = {
      directed: true,
      nodes: Array.from({ length: MAX_FLOYD_WARSHALL_NODES }, (_, i) => ({
        id: `n:${i}`,
        label: `N${i}`,
      })),
      edges: Array.from({ length: MAX_FLOYD_WARSHALL_NODES - 1 }, (_, i) => ({
        id: `e:${i}`,
        from: `n:${i}`,
        to: `n:${i + 1}`,
        weight: 2,
      })),
    };
    expect(getGraphAlgorithm('floyd-warshall')!.validate({ graph: g25, startId: 'n:0' })).toBeNull();
    const res25 = runGraph('floyd-warshall', { graph: g25, startId: 'n:0', targetId: 'n:24' });
    const dt25 = res25.engine.world.tables.get('dist')!;
    const r0 = dt25.rowLabels.indexOf('N0');
    const c24 = dt25.colLabels.indexOf('N24');
    expect(dt25.cells[r0]?.[c24]).toBe(48);

    const g26: GraphTopology = {
      directed: true,
      nodes: [...g25.nodes, { id: 'n:25', label: 'N25' }],
      edges: g25.edges,
    };
    expect(getGraphAlgorithm('floyd-warshall')!.validate({ graph: g26, startId: 'n:0' })).toMatch(
      /25/,
    );
  });
});

describe('Phase 9 differential tests against independent references', () => {
  it('Bellman-Ford matches reference across 25 random graphs and highlights reachable negative cycles', () => {
    const rng = createSeededRng(9001);
    for (let t = 0; t < 25; t++) {
      const g = makeRandomGraph(rng, 2 + Math.floor(rng() * 6), 3 + Math.floor(rng() * 14), t % 4 !== 0, true);
      const input: GraphRunInput = { graph: g, startId: 'n:0', targetId: 'n:1' };
      const expected = bellmanFordPlain(input);
      const { engine } = runGraph('bellman-ford', input);

      expect(engine.world.vars.get('hasNegativeCycle')).toBe(expected.hasNegativeCycle);
      if (!expected.hasNegativeCycle) {
        for (const n of g.nodes) {
          const wNode = engine.world.nodes.get(n.id);
          const got = wNode?.structure === 'graph' ? wNode.fields.dist : null;
          const exp = expected.dist.get(n.id) ?? Infinity;
          expect(got === null ? Infinity : got).toBe(exp);
        }
      }
    }

    // Reachable negative cycle preset marks cycle nodes & edges
    const negCycle = GRAPH_PRESETS.find((p) => p.id === 'negative-cycle')!.build(1).graph;
    const cycRun = runGraph('bellman-ford', { graph: negCycle, startId: 'n:A', targetId: 'n:E' });
    expect(cycRun.engine.world.vars.get('hasNegativeCycle')).toBe(true);
    expect(cycRun.events.at(-1)?.note.key).toBe('negCycle');
    expect(cycRun.engine.world.marks.get('n:n:B')?.has('cycle')).toBe(true);

    // Unreachable negative cycle MUST NOT trigger false positive
    const unreachableNeg: GraphTopology = {
      directed: true,
      nodes: [
        { id: 'n:A', label: 'A' },
        { id: 'n:B', label: 'B' },
        { id: 'n:C', label: 'C' },
      ],
      edges: [
        { id: 'e:1', from: 'n:A', to: 'n:B', weight: 3 },
        { id: 'e:2', from: 'n:C', to: 'n:C', weight: -5 },
      ],
    };
    const okRun = runGraph('bellman-ford', { graph: unreachableNeg, startId: 'n:A' });
    expect(okRun.engine.world.vars.get('hasNegativeCycle')).toBe(false);
  });

  it('Floyd-Warshall matches reference dist matrix, negative cycle detection, and path reconstruction', () => {
    const rng = createSeededRng(9002);
    for (let t = 0; t < 20; t++) {
      const nCount = 2 + Math.floor(rng() * 6);
      const g = makeRandomGraph(rng, nCount, 2 + Math.floor(rng() * 14), t % 3 !== 0, true);
      const input: GraphRunInput = { graph: g, startId: 'n:0', targetId: `n:${nCount - 1}` };
      const expected = floydWarshallPlain(input);
      const { engine, events } = runGraph('floyd-warshall', input);

      expect(engine.world.vars.get('hasNegativeCycle')).toBe(expected.hasNegativeCycle);
      const distTable = engine.world.tables.get('dist')!;
      for (let i = 0; i < nCount; i++) {
        for (let j = 0; j < nCount; j++) {
          const got = distTable.cells[i]![j] ?? null;
          const exp = expected.dist[i]![j]!;
          expect(got === null ? Infinity : got).toBe(exp);
        }
      }
      if (!expected.hasNegativeCycle && expected.path) {
        expect(events.at(-1)?.note.key).toBe('pathFound');
        expect(events.at(-1)?.note.args['dist']).toBe(expected.dist[0]![nCount - 1]!);
      }
    }

    // Negative cycle preset catches negative diagonal
    const negCycle = GRAPH_PRESETS.find((p) => p.id === 'negative-cycle')!.build(1).graph;
    const negRun = runGraph('floyd-warshall', { graph: negCycle, startId: 'n:A', targetId: 'n:E' });
    expect(negRun.engine.world.vars.get('hasNegativeCycle')).toBe(true);
    expect(negRun.engine.world.marks.get('n:n:B')?.has('cycle')).toBe(true);
  });

  it('Prim and Kruskal match independent references and each other, including spanning forests and negatives', () => {
    const rng = createSeededRng(9003);
    for (let t = 0; t < 25; t++) {
      const nCount = 2 + Math.floor(rng() * 9);
      const eCount = Math.floor(rng() * 18); // intentionally allows disconnected forests
      const g = makeRandomGraph(rng, nCount, eCount, false, true);
      const input: GraphRunInput = { graph: g, startId: 'n:0' };

      const pRef = primPlain(input);
      const kRef = kruskalPlain(input);
      expect(pRef.totalWeight).toBe(kRef.totalWeight);
      expect(pRef.componentCount).toBe(kRef.componentCount);
      expect(pRef.mstEdgeIds.length).toBe(kRef.mstEdgeIds.length);

      const pRun = runGraph('prim', input);
      const kRun = runGraph('kruskal', input);

      expect(pRun.engine.world.vars.get('totalWeight')).toBe(pRef.totalWeight);
      expect(pRun.engine.world.vars.get('componentCount')).toBe(pRef.componentCount);
      expect(pRun.engine.world.vars.get('isForest')).toBe(pRef.componentCount > 1);

      expect(kRun.engine.world.vars.get('totalWeight')).toBe(kRef.totalWeight);
      expect(kRun.engine.world.vars.get('componentCount')).toBe(kRef.componentCount);
      expect(kRun.engine.world.vars.get('isForest')).toBe(kRef.componentCount > 1);

      // Verify Kruskal Union-Find roots match componentCount
      const ufNodes = Array.from(kRun.engine.world.nodes.values()).filter(
        (n) => n.structure === 'uf',
      );
      const rootCount = ufNodes.filter(
        (n) => n.structure === 'uf' && n.fields.parent === n.id,
      ).length;
      expect(rootCount).toBe(kRef.componentCount);
    }

    // Disconnected forest preset reports 2 components
    const forest = GRAPH_PRESETS.find((p) => p.id === 'disconnected-mst')!.build(1).graph;
    const pForest = runGraph('prim', { graph: forest, startId: 'n:A' });
    const kForest = runGraph('kruskal', { graph: forest, startId: 'n:A' });
    expect(pForest.events.at(-1)?.note.key).toBe('doneForest');
    expect(kForest.events.at(-1)?.note.key).toBe('doneForest');
    expect(pForest.engine.world.vars.get('componentCount')).toBe(2);
    expect(kForest.engine.world.vars.get('componentCount')).toBe(2);
    expect(pForest.engine.world.vars.get('totalWeight')).toBe(
      kForest.engine.world.vars.get('totalWeight'),
    );
  });

  it('Topological Sort matches reference on 25 random DAGs and reports cycles & self-loops', () => {
    const rng = createSeededRng(9004);
    for (let t = 0; t < 25; t++) {
      const g = makeRandomDag(rng, 1 + Math.floor(rng() * 10), Math.floor(rng() * 18));
      const input: GraphRunInput = { graph: g, startId: 'n:0' };
      const ref = topologicalSortPlain(input);
      const { engine } = runGraph('topological-sort', input);

      expect(ref.hasCycle).toBe(false);
      expect(engine.world.vars.get('hasCycle')).toBe(false);
      const orderItems = engine.world.frontiers.get('order')?.items ?? [];
      const order = orderItems.map((it) => String(it.value));
      expect(order).toEqual(ref.order);
      expect(order.length).toBe(g.nodes.length);

      const pos = new Map(order.map((id, i) => [id, i]));
      for (const e of g.edges) {
        expect(pos.get(e.from)!).toBeLessThan(pos.get(e.to)!);
      }
    }

    // Directed cycle preset
    const cyc = GRAPH_PRESETS.find((p) => p.id === 'directed-cycle')!.build(1).graph;
    const cycRun = runGraph('topological-sort', { graph: cyc, startId: 'n:A' });
    expect(cycRun.engine.world.vars.get('hasCycle')).toBe(true);
    expect(cycRun.events.at(-1)?.note.key).toBe('cycle');
    expect(cycRun.engine.world.marks.get('n:n:B')?.has('cycle')).toBe(true);

    // Self-loop is a directed cycle
    const selfLoop: GraphTopology = {
      directed: true,
      nodes: [...[{ id: 'n:A', label: 'A' }]].sort((a, b) => compareIds(a.id, b.id)),
      edges: [{ id: 'e:1', from: 'n:A', to: 'n:A', weight: 1 }],
    };
    const slRun = runGraph('topological-sort', { graph: selfLoop, startId: 'n:A' });
    expect(slRun.engine.world.vars.get('hasCycle')).toBe(true);
  });
});
