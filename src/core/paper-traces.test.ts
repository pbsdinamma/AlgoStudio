import { describe, expect, it } from 'vitest';
import {
  appendEvents,
  createTrace,
  createWorld,
  replaySequential,
  restoreWorldFromSnapshot,
  seekTo,
  snapshotWorld,
  worldEquals,
  type ExecEvent,
  type World,
} from '@/core';

function buildAvlLrTrace(): { initial: World; events: ExecEvent[] } {
  // Tree before LR rotation: root -> 30, 30.left -> 10, 10.right -> 20, 20.left -> 15, 20.right -> 25
  // Note: 20 is the newly inserted subtree causing bf(10)=+1, bf(30)=-2 (textbook non-trivial LR with T2 & T3).
  const initial = createWorld({
    nodes: [
      { id: 'anchor:tree', structure: 'anchor', fields: { label: 'AVL' } },
      {
        id: 'avl:30',
        structure: 'avl',
        fields: { key: 30, value: 30, height: 3, balanceFactor: -1, duplicateCount: 1 },
      },
      {
        id: 'avl:10',
        structure: 'avl',
        fields: { key: 10, value: 10, height: 2, balanceFactor: 0, duplicateCount: 1 },
      },
      {
        id: 'avl:15',
        structure: 'avl',
        fields: { key: 15, value: 15, height: 1, balanceFactor: 0, duplicateCount: 1 },
      },
      {
        id: 'avl:25',
        structure: 'avl',
        fields: { key: 25, value: 25, height: 1, balanceFactor: 0, duplicateCount: 1 },
      },
    ],
    links: [
      { from: 'anchor:tree', slot: 'root', to: 'avl:30' },
      { from: 'avl:30', slot: 'left', to: 'avl:10' },
    ],
    vars: { rotations: 0 },
  });

  const events: ExecEvent[] = [
    // Insert 20 with subtrees 15 (T2) and 25 (T3) already attached to demonstrate full LR pointer rewiring.
    {
      line: 'avl.insert',
      note: { key: 'avl.insert', args: { key: 20, parent: 10 } },
      ops: [
        { t: 'compare', a: { literal: 20 }, b: { node: 'avl:10' }, result: 1 },
        {
          t: 'node.insert',
          node: {
            id: 'avl:20',
            structure: 'avl',
            fields: { key: 20, value: 20, height: 2, balanceFactor: 0, duplicateCount: 1 },
          },
        },
        { t: 'link', from: 'avl:20', slot: 'left', prev: null, next: 'avl:15' },
        { t: 'link', from: 'avl:20', slot: 'right', prev: null, next: 'avl:25' },
        { t: 'link', from: 'avl:10', slot: 'right', prev: null, next: 'avl:20' },
        { t: 'mark', target: { kind: 'node', id: 'avl:20' }, flag: 'active', prev: false, next: true },
      ],
    },
    // Recompute heights and detect imbalance at avl:30 (bf = -2, left child avl:10 has bf = +1 => LR).
    {
      line: 'avl.rebalance',
      note: { key: 'avl.imbalanced', args: { node: 30, bf: -2, child: 10, childBf: 1, case: 'LR' } },
      ops: [
        { t: 'node.patch', structure: 'avl', node: 'avl:10', key: 'height', prev: 2, next: 3 },
        { t: 'node.patch', structure: 'avl', node: 'avl:10', key: 'balanceFactor', prev: 0, next: 1 },
        { t: 'node.patch', structure: 'avl', node: 'avl:30', key: 'height', prev: 3, next: 4 },
        { t: 'node.patch', structure: 'avl', node: 'avl:30', key: 'balanceFactor', prev: -1, next: -2 },
        { t: 'mark', target: { kind: 'node', id: 'avl:30' }, flag: 'warning', prev: false, next: true },
        { t: 'mark', target: { kind: 'node', id: 'avl:30' }, flag: 'error', prev: false, next: true },
      ],
    },
    // Step 1 of LR: Left-rotate at avl:10 (rewire 10.right = 20.left (15), 20.left = 10, 30.left = 20).
    {
      line: 'avl.rotateLeft',
      note: { key: 'avl.rotate.left', args: { pivot: 10, promoted: 20 } },
      ops: [
        { t: 'link', from: 'avl:20', slot: 'left', prev: 'avl:15', next: 'avl:10' },
        { t: 'link', from: 'avl:10', slot: 'right', prev: 'avl:20', next: 'avl:15' },
        { t: 'link', from: 'avl:30', slot: 'left', prev: 'avl:10', next: 'avl:20' },
        { t: 'node.patch', structure: 'avl', node: 'avl:10', key: 'height', prev: 3, next: 2 },
        { t: 'node.patch', structure: 'avl', node: 'avl:10', key: 'balanceFactor', prev: 1, next: 1 },
        { t: 'node.patch', structure: 'avl', node: 'avl:20', key: 'height', prev: 2, next: 3 },
        { t: 'node.patch', structure: 'avl', node: 'avl:20', key: 'balanceFactor', prev: 0, next: -1 },
        { t: 'var', name: 'rotations', prev: { present: true, value: 0 }, next: { present: true, value: 1 } },
      ],
    },
    // Step 2 of LR: Right-rotate at avl:30 (rewire 30.left = 20.right (25), 20.right = 30, root = 20).
    {
      line: 'avl.rotateRight',
      note: { key: 'avl.rotate.right', args: { pivot: 30, promoted: 20 } },
      ops: [
        { t: 'link', from: 'avl:20', slot: 'right', prev: 'avl:25', next: 'avl:30' },
        { t: 'link', from: 'avl:30', slot: 'left', prev: 'avl:20', next: 'avl:25' },
        { t: 'link', from: 'anchor:tree', slot: 'root', prev: 'avl:30', next: 'avl:20' },
        { t: 'node.patch', structure: 'avl', node: 'avl:30', key: 'height', prev: 4, next: 2 },
        { t: 'node.patch', structure: 'avl', node: 'avl:30', key: 'balanceFactor', prev: -2, next: -1 },
        { t: 'node.patch', structure: 'avl', node: 'avl:20', key: 'balanceFactor', prev: -1, next: 0 },
        { t: 'mark', target: { kind: 'node', id: 'avl:30' }, flag: 'warning', prev: true, next: false },
        { t: 'mark', target: { kind: 'node', id: 'avl:30' }, flag: 'error', prev: true, next: false },
        { t: 'mark', target: { kind: 'node', id: 'avl:20' }, flag: 'active', prev: true, next: false },
        { t: 'mark', target: { kind: 'node', id: 'avl:20' }, flag: 'done', prev: false, next: true },
        { t: 'var', name: 'rotations', prev: { present: true, value: 1 }, next: { present: true, value: 2 } },
      ],
    },
  ];

  return { initial, events };
}

function buildDijkstraTrace(): { initial: World; events: ExecEvent[] } {
  const mkGraphNode = (id: string, label: string, dist: number | null) => ({
    id,
    structure: 'graph' as const,
    fields: {
      label,
      dist,
      pred: null,
      inDegree: 0,
      discovered: null,
      finished: null,
      component: null,
    },
  });

  const initial = createWorld({
    nodes: [
      mkGraphNode('g:A', 'A', 0),
      mkGraphNode('g:B', 'B', null),
      mkGraphNode('g:C', 'C', null),
      mkGraphNode('g:D', 'D', null),
    ],
    edges: [
      { id: 'e:AB', from: 'g:A', to: 'g:B', weight: 4, directed: true },
      { id: 'e:AC', from: 'g:A', to: 'g:C', weight: 7, directed: true },
      { id: 'e:BC', from: 'g:B', to: 'g:C', weight: 1, directed: true },
      { id: 'e:BD', from: 'g:B', to: 'g:D', weight: 8, directed: true },
      { id: 'e:CD', from: 'g:C', to: 'g:D', weight: 2, directed: true },
    ],
    frontiers: [
      {
        id: 'pq',
        kind: 'pq',
        label: 'Priority Queue',
        items: [{ id: 'pq:A:0', value: 'g:A', label: 'A', priority: 0 }],
      },
      {
        id: 'settled',
        kind: 'set',
        label: 'Settled',
        items: [],
      },
    ],
    vars: { relaxations: 0 },
  });

  const events: ExecEvent[] = [
    // Pop A (dist 0)
    {
      line: 'dijkstra.pop',
      note: { key: 'dijkstra.pop', args: { node: 'A', dist: 0 } },
      ops: [
        {
          t: 'frontier.remove',
          frontier: 'pq',
          index: 0,
          item: { id: 'pq:A:0', value: 'g:A', label: 'A', priority: 0 },
        },
        { t: 'mark', target: { kind: 'node', id: 'g:A' }, flag: 'current', prev: false, next: true },
      ],
    },
    // Relax A -> B (0 + 4 < inf)
    {
      line: 'dijkstra.relax',
      note: { key: 'dijkstra.relax.improve', args: { u: 'A', v: 'B', du: 0, w: 4, dv: null, next: 4 } },
      ops: [
        { t: 'mark', target: { kind: 'edge', id: 'e:AB' }, flag: 'relaxing', prev: false, next: true },
        { t: 'compare', a: { literal: 4 }, b: { literal: null }, result: -1 },
        { t: 'node.patch', structure: 'graph', node: 'g:B', key: 'dist', prev: null, next: 4 },
        { t: 'node.patch', structure: 'graph', node: 'g:B', key: 'pred', prev: null, next: 'g:A' },
        {
          t: 'frontier.insert',
          frontier: 'pq',
          index: 0,
          item: { id: 'pq:B:4', value: 'g:B', label: 'B', priority: 4 },
        },
        { t: 'mark', target: { kind: 'node', id: 'g:B' }, flag: 'frontier', prev: false, next: true },
        { t: 'mark', target: { kind: 'edge', id: 'e:AB' }, flag: 'relaxing', prev: true, next: false },
        { t: 'var', name: 'relaxations', prev: { present: true, value: 0 }, next: { present: true, value: 1 } },
      ],
    },
    // Relax A -> C (0 + 7 < inf)
    {
      line: 'dijkstra.relax',
      note: { key: 'dijkstra.relax.improve', args: { u: 'A', v: 'C', du: 0, w: 7, dv: null, next: 7 } },
      ops: [
        { t: 'mark', target: { kind: 'edge', id: 'e:AC' }, flag: 'relaxing', prev: false, next: true },
        { t: 'compare', a: { literal: 7 }, b: { literal: null }, result: -1 },
        { t: 'node.patch', structure: 'graph', node: 'g:C', key: 'dist', prev: null, next: 7 },
        { t: 'node.patch', structure: 'graph', node: 'g:C', key: 'pred', prev: null, next: 'g:A' },
        {
          t: 'frontier.insert',
          frontier: 'pq',
          index: 1,
          item: { id: 'pq:C:7', value: 'g:C', label: 'C', priority: 7 },
        },
        { t: 'mark', target: { kind: 'node', id: 'g:C' }, flag: 'frontier', prev: false, next: true },
        { t: 'mark', target: { kind: 'edge', id: 'e:AC' }, flag: 'relaxing', prev: true, next: false },
        { t: 'var', name: 'relaxations', prev: { present: true, value: 1 }, next: { present: true, value: 2 } },
      ],
    },
    // Settle A, pop B (4)
    {
      line: 'dijkstra.settle',
      note: { key: 'dijkstra.settle', args: { node: 'A' } },
      ops: [
        { t: 'mark', target: { kind: 'node', id: 'g:A' }, flag: 'current', prev: true, next: false },
        { t: 'mark', target: { kind: 'node', id: 'g:A' }, flag: 'done', prev: false, next: true },
        {
          t: 'frontier.insert',
          frontier: 'settled',
          index: 0,
          item: { id: 'set:A', value: 'g:A', label: 'A' },
        },
      ],
    },
    {
      line: 'dijkstra.pop',
      note: { key: 'dijkstra.pop', args: { node: 'B', dist: 4 } },
      ops: [
        {
          t: 'frontier.remove',
          frontier: 'pq',
          index: 0,
          item: { id: 'pq:B:4', value: 'g:B', label: 'B', priority: 4 },
        },
        { t: 'mark', target: { kind: 'node', id: 'g:B' }, flag: 'frontier', prev: true, next: false },
        { t: 'mark', target: { kind: 'node', id: 'g:B' }, flag: 'current', prev: false, next: true },
        { t: 'mark', target: { kind: 'edge', id: 'e:AB' }, flag: 'done', prev: false, next: true },
      ],
    },
    // Decrease-key relaxation: B -> C (4 + 1 = 5 < 7)
    {
      line: 'dijkstra.relax',
      note: { key: 'dijkstra.relax.improve', args: { u: 'B', v: 'C', du: 4, w: 1, dv: 7, next: 5 } },
      ops: [
        { t: 'mark', target: { kind: 'edge', id: 'e:BC' }, flag: 'relaxing', prev: false, next: true },
        { t: 'compare', a: { literal: 5 }, b: { literal: 7 }, result: -1 },
        { t: 'node.patch', structure: 'graph', node: 'g:C', key: 'dist', prev: 7, next: 5 },
        { t: 'node.patch', structure: 'graph', node: 'g:C', key: 'pred', prev: 'g:A', next: 'g:B' },
        {
          t: 'frontier.remove',
          frontier: 'pq',
          index: 0,
          item: { id: 'pq:C:7', value: 'g:C', label: 'C', priority: 7 },
        },
        {
          t: 'frontier.insert',
          frontier: 'pq',
          index: 0,
          item: { id: 'pq:C:5', value: 'g:C', label: 'C', priority: 5 },
        },
        { t: 'mark', target: { kind: 'edge', id: 'e:BC' }, flag: 'relaxing', prev: true, next: false },
        { t: 'var', name: 'relaxations', prev: { present: true, value: 2 }, next: { present: true, value: 3 } },
      ],
    },
    // Non-improving relaxation: B -> D (4 + 8 = 12 < inf => improves initially), then C -> D improves to 7
    {
      line: 'dijkstra.relax',
      note: { key: 'dijkstra.relax.improve', args: { u: 'B', v: 'D', du: 4, w: 8, dv: null, next: 12 } },
      ops: [
        { t: 'compare', a: { literal: 12 }, b: { literal: null }, result: -1 },
        { t: 'node.patch', structure: 'graph', node: 'g:D', key: 'dist', prev: null, next: 12 },
        { t: 'node.patch', structure: 'graph', node: 'g:D', key: 'pred', prev: null, next: 'g:B' },
        {
          t: 'frontier.insert',
          frontier: 'pq',
          index: 1,
          item: { id: 'pq:D:12', value: 'g:D', label: 'D', priority: 12 },
        },
        { t: 'mark', target: { kind: 'node', id: 'g:D' }, flag: 'frontier', prev: false, next: true },
        { t: 'var', name: 'relaxations', prev: { present: true, value: 3 }, next: { present: true, value: 4 } },
      ],
    },
    // Settle B, pop C (5), relax C -> D (5 + 2 = 7 < 12)
    {
      line: 'dijkstra.settle',
      note: { key: 'dijkstra.settle', args: { node: 'B' } },
      ops: [
        { t: 'mark', target: { kind: 'node', id: 'g:B' }, flag: 'current', prev: true, next: false },
        { t: 'mark', target: { kind: 'node', id: 'g:B' }, flag: 'done', prev: false, next: true },
        {
          t: 'frontier.insert',
          frontier: 'settled',
          index: 1,
          item: { id: 'set:B', value: 'g:B', label: 'B' },
        },
        {
          t: 'frontier.remove',
          frontier: 'pq',
          index: 0,
          item: { id: 'pq:C:5', value: 'g:C', label: 'C', priority: 5 },
        },
        { t: 'mark', target: { kind: 'node', id: 'g:C' }, flag: 'frontier', prev: true, next: false },
        { t: 'mark', target: { kind: 'node', id: 'g:C' }, flag: 'current', prev: false, next: true },
        { t: 'mark', target: { kind: 'edge', id: 'e:BC' }, flag: 'done', prev: false, next: true },
      ],
    },
    {
      line: 'dijkstra.relax',
      note: { key: 'dijkstra.relax.improve', args: { u: 'C', v: 'D', du: 5, w: 2, dv: 12, next: 7 } },
      ops: [
        { t: 'mark', target: { kind: 'edge', id: 'e:CD' }, flag: 'relaxing', prev: false, next: true },
        { t: 'compare', a: { literal: 7 }, b: { literal: 12 }, result: -1 },
        { t: 'node.patch', structure: 'graph', node: 'g:D', key: 'dist', prev: 12, next: 7 },
        { t: 'node.patch', structure: 'graph', node: 'g:D', key: 'pred', prev: 'g:B', next: 'g:C' },
        {
          t: 'frontier.remove',
          frontier: 'pq',
          index: 0,
          item: { id: 'pq:D:12', value: 'g:D', label: 'D', priority: 12 },
        },
        {
          t: 'frontier.insert',
          frontier: 'pq',
          index: 0,
          item: { id: 'pq:D:7', value: 'g:D', label: 'D', priority: 7 },
        },
        { t: 'mark', target: { kind: 'edge', id: 'e:CD' }, flag: 'relaxing', prev: true, next: false },
        { t: 'var', name: 'relaxations', prev: { present: true, value: 4 }, next: { present: true, value: 5 } },
      ],
    },
  ];

  return { initial, events };
}

describe('paper-trace verification', () => {
  it('executes and fully rewinds a textbook AVL LR double rotation with subtrees T2/T3', () => {
    const { initial, events } = buildAvlLrTrace();
    const base = snapshotWorld(initial);
    const trace = createTrace(initial, events.length);
    appendEvents(trace, events);

    const live = createWorld();
    restoreWorldFromSnapshot(live, base);
    const replay = createWorld();

    // Step forward through every event and verify seek/replay equivalence.
    seekTo(live, trace, 0);
    for (let k = 1; k <= events.length; k++) {
      seekTo(live, trace, k);
      replaySequential(replay, base, events, k);
      expect(worldEquals(replay, live)).toBe(true);
    }

    // Verify final balanced AVL topology: root -> 20, 20.left -> 10 (right 15), 20.right -> 30 (left 25).
    expect(live.links.get('anchor:tree')?.get('root')).toBe('avl:20');
    expect(live.links.get('avl:20')?.get('left')).toBe('avl:10');
    expect(live.links.get('avl:20')?.get('right')).toBe('avl:30');
    expect(live.links.get('avl:10')?.get('right')).toBe('avl:15');
    expect(live.links.get('avl:30')?.get('left')).toBe('avl:25');
    expect(live.vars.get('rotations')).toBe(2);
    expect(live.marks.get('n:avl:30')).toBeUndefined();
    expect(live.marks.get('n:avl:20')?.has('done')).toBe(true);

    // Rewind all the way back and assert exact match with initial state.
    seekTo(live, trace, 0);
    expect(worldEquals(base, live)).toBe(true);
  });

  it('executes and fully rewinds Dijkstra relaxations including decrease-key', () => {
    const { initial, events } = buildDijkstraTrace();
    const base = snapshotWorld(initial);
    const trace = createTrace(initial, events.length);
    appendEvents(trace, events);

    const live = createWorld();
    restoreWorldFromSnapshot(live, base);
    const replay = createWorld();

    for (let k = 0; k <= events.length; k++) {
      seekTo(live, trace, k);
      replaySequential(replay, base, events, k);
      expect(worldEquals(replay, live)).toBe(true);
    }

    const nodeC = live.nodes.get('g:C');
    const nodeD = live.nodes.get('g:D');
    expect(nodeC?.structure === 'graph' && nodeC.fields.dist).toBe(5);
    expect(nodeC?.structure === 'graph' && nodeC.fields.pred).toBe('g:B');
    expect(nodeD?.structure === 'graph' && nodeD.fields.dist).toBe(7);
    expect(nodeD?.structure === 'graph' && nodeD.fields.pred).toBe('g:C');
    expect(live.frontiers.get('pq')?.items).toEqual([
      { id: 'pq:D:7', value: 'g:D', label: 'D', priority: 7 },
    ]);
    expect(live.vars.get('relaxations')).toBe(5);
    expect(live.marks.get('e:e:BC')?.has('done')).toBe(true);
    expect(live.marks.get('e:e:AB')?.has('done')).toBe(true);

    seekTo(live, trace, 0);
    expect(worldEquals(base, live)).toBe(true);
  });
});
