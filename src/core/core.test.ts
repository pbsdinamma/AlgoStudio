import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  InvariantError,
  appendEvents,
  applyEvent,
  applyOp,
  compactPrefix,
  computeCheckpointInterval,
  createTrace,
  createWorld,
  eventCursorForTick,
  getEventTickCost,
  getTransientOverlay,
  getVersion,
  replaySequential,
  revertEvent,
  revertOp,
  seekTo,
  snapshotWorld,
  worldEquals,
  type ExecEvent,
  type MarkFlag,
  type NodeData,
  type Op,
  type OpType,
  type Value,
  type World,
} from '@/core';

const MARK_FLAGS: readonly MarkFlag[] = [
  'compare',
  'swap',
  'write',
  'active',
  'current',
  'visited',
  'frontier',
  'done',
  'sorted',
  'pivot',
  'path',
  'mst',
  'relaxing',
  'cycle',
  'tombstone',
  'highlighted',
  'warning',
  'error',
];

function createBaseTestWorld(): World {
  const nodes: NodeData[] = [
    { id: 'anchor:root', structure: 'anchor', fields: { label: 'root' } },
    {
      id: 'g:A',
      structure: 'graph',
      fields: {
        label: 'A',
        dist: 0,
        pred: null,
        inDegree: 0,
        discovered: null,
        finished: null,
        component: null,
      },
    },
    {
      id: 'g:B',
      structure: 'graph',
      fields: {
        label: 'B',
        dist: null,
        pred: null,
        inDegree: 1,
        discovered: null,
        finished: null,
        component: null,
      },
    },
    {
      id: 'avl:10',
      structure: 'avl',
      fields: { key: 10, value: 'ten', height: 1, balanceFactor: 0, duplicateCount: 1 },
    },
    {
      id: 'trie:a',
      structure: 'trie',
      fields: { char: 'a', isEndOfWord: false, wordCount: 0 },
    },
    {
      id: 'hash:0',
      structure: 'hash',
      fields: { key: null, value: null, hash: null, status: 'empty' },
    },
    {
      id: 'uf:0',
      structure: 'uf',
      fields: { label: '0', parent: 'uf:0', rank: 0, size: 1 },
    },
    {
      id: 'bst:5',
      structure: 'bst',
      fields: { key: 5, value: 5, duplicateCount: 1 },
    },
    {
      id: 'list:1',
      structure: 'list',
      fields: { value: 42 },
    },
    {
      id: 'heap:0',
      structure: 'heap',
      fields: { value: 9 },
    },
  ];

  return createWorld({
    arrays: [
      {
        id: 'main',
        label: 'Array',
        role: 'main',
        items: [
          { id: 'i0', value: 5 },
          { id: 'i1', value: 2 },
          { id: 'i2', value: 8 },
          { id: 'i3', value: 1 },
        ],
      },
    ],
    nodes,
    edges: [
      { id: 'e:AB', from: 'g:A', to: 'g:B', weight: 4, directed: true },
    ],
    links: [{ from: 'anchor:root', slot: 'root', to: 'avl:10' }],
    frontiers: [{ id: 'pq', kind: 'pq', label: 'Priority Queue', items: [] }],
    tables: [
      {
        id: 'dp',
        label: 'DP Table',
        rows: 3,
        cols: 3,
        rowLabels: ['0', '1', '2'],
        colLabels: ['0', '1', '2'],
        cells: [
          [0, 0, 0],
          [0, null, null],
          [0, null, null],
        ],
      },
    ],
    vars: { step: 0, flag: false },
  });
}

/**
 * Generates one valid op against the current mutable world so random fast-check
 * sequences exercise all 18 op types with authentic preconditions.
 */
function buildValidOp(world: World, stepKind: number, rngVal: number, seq = stepKind): Op {
  const opsCount = 18;
  const pick = ((stepKind % opsCount) + opsCount) % opsCount;
  const flag = MARK_FLAGS[Math.abs(rngVal) % MARK_FLAGS.length] ?? 'compare';

  switch (pick) {
    case 0: // compare
      return {
        t: 'compare',
        a: { arr: 'main', i: 0 },
        b: { arr: 'main', i: Math.min(1, (world.arrays.get('main')?.items.length ?? 1) - 1) },
        result: ((Math.abs(rngVal) % 3) - 1) as -1 | 0 | 1,
      };

    case 1: {
      // arr.create / arr.destroy toggle
      const tempId = 'aux:tmp';
      const existing = world.arrays.get(tempId);
      if (!existing) {
        return {
          t: 'arr.create',
          arr: tempId,
          label: 'Aux',
          role: 'aux',
          items: [{ id: `tmp-${rngVal}`, value: rngVal }],
        };
      }
      // Clear any slot mark on aux:tmp before destroy? Avoid marking aux:tmp in generator.
      return {
        t: 'arr.destroy',
        arr: tempId,
        label: existing.label,
        role: existing.role,
        items: existing.items.map((it) => ({ ...it })),
      };
    }

    case 2: {
      // arr.destroy (or create if absent)
      const aux = world.arrays.get('aux:tmp');
      if (aux) {
        return {
          t: 'arr.destroy',
          arr: 'aux:tmp',
          label: aux.label,
          role: aux.role,
          items: aux.items.map((it) => ({ ...it })),
        };
      }
      return {
        t: 'arr.create',
        arr: 'aux:tmp',
        label: 'Aux',
        role: 'aux',
        items: [{ id: `tmp2-${rngVal}`, value: rngVal }],
      };
    }

    case 3: {
      // arr.insert
      const arr = world.arrays.get('main');
      const len = arr?.items.length ?? 0;
      const idx = len === 0 ? 0 : Math.abs(rngVal) % (len + 1);
      return {
        t: 'arr.insert',
        arr: 'main',
        i: idx,
        item: { id: `ins-${seq}`, value: rngVal },
      };
    }

    case 4: {
      // arr.remove (only pick an unmarked slot, keep at least 2 items)
      const arr = world.arrays.get('main');
      if (arr && arr.items.length > 2) {
        for (let i = arr.items.length - 1; i >= 0; i--) {
          if (!world.marks.has(`s:main:${i}`)) {
            const item = arr.items[i];
            if (item) {
              return { t: 'arr.remove', arr: 'main', i, item: { ...item } };
            }
          }
        }
      }
      return { t: 'compare', a: { literal: 1 }, b: { literal: 2 }, result: -1 };
    }

    case 5: {
      // arr.swap
      const arr = world.arrays.get('main');
      const len = arr?.items.length ?? 0;
      if (len >= 2) {
        const i = Math.abs(rngVal) % len;
        const j = Math.abs(rngVal + 1) % len;
        return { t: 'arr.swap', arr: 'main', i, j };
      }
      return { t: 'compare', a: { literal: 0 }, b: { literal: 0 }, result: 0 };
    }

    case 6: {
      // arr.write
      const arr = world.arrays.get('main');
      const len = arr?.items.length ?? 0;
      if (len >= 1) {
        const i = Math.abs(rngVal) % len;
        const prev = arr?.items[i]?.value ?? null;
        return { t: 'arr.write', arr: 'main', i, prev, next: rngVal };
      }
      return { t: 'compare', a: { literal: 0 }, b: { literal: 0 }, result: 0 };
    }

    case 7: {
      // node.insert
      const tempId = 'dyn:node';
      const existing = world.nodes.get(tempId);
      if (!existing) {
        return {
          t: 'node.insert',
          node: { id: tempId, structure: 'list', fields: { value: rngVal } },
        };
      }
      return { t: 'node.remove', node: { id: existing.id, structure: existing.structure, fields: { ...existing.fields } } as NodeData };
    }

    case 8: {
      // node.remove (mirrors node.insert when present)
      const existing = world.nodes.get('dyn:node');
      if (existing && !world.marks.has('n:dyn:node') && !world.links.has('dyn:node') && !world.incomingLinks.has('dyn:node')) {
        return { t: 'node.remove', node: { id: existing.id, structure: existing.structure, fields: { ...existing.fields } } as NodeData };
      }
      return {
        t: 'node.insert',
        node: { id: `dyn:${seq}`, structure: 'list', fields: { value: rngVal } },
      };
    }

    case 9: {
      // node.patch across multiple structure types
      const mode = Math.abs(rngVal) % 4;
      if (mode === 0) {
        const node = world.nodes.get('g:B');
        if (node?.structure === 'graph') {
          return {
            t: 'node.patch',
            structure: 'graph',
            node: 'g:B',
            key: 'dist',
            prev: node.fields.dist,
            next: node.fields.dist === null ? Math.abs(rngVal) % 20 : null,
          };
        }
      } else if (mode === 1) {
        const node = world.nodes.get('avl:10');
        if (node?.structure === 'avl') {
          return {
            t: 'node.patch',
            structure: 'avl',
            node: 'avl:10',
            key: 'balanceFactor',
            prev: node.fields.balanceFactor,
            next: (rngVal % 3) - 1,
          };
        }
      } else if (mode === 2) {
        const node = world.nodes.get('trie:a');
        if (node?.structure === 'trie') {
          return {
            t: 'node.patch',
            structure: 'trie',
            node: 'trie:a',
            key: 'isEndOfWord',
            prev: node.fields.isEndOfWord,
            next: !node.fields.isEndOfWord,
          };
        }
      } else {
        const node = world.nodes.get('hash:0');
        if (node?.structure === 'hash') {
          const nextStatus =
            node.fields.status === 'empty'
              ? 'occupied'
              : node.fields.status === 'occupied'
                ? 'tombstone'
                : 'empty';
          return {
            t: 'node.patch',
            structure: 'hash',
            node: 'hash:0',
            key: 'status',
            prev: node.fields.status,
            next: nextStatus,
          };
        }
      }
      return { t: 'compare', a: { literal: 0 }, b: { literal: 0 }, result: 0 };
    }

    case 10: {
      // link
      const prev = world.links.get('anchor:root')?.get('alt') ?? null;
      const next = prev === null ? 'bst:5' : null;
      return { t: 'link', from: 'anchor:root', slot: 'alt', prev, next };
    }

    case 11: {
      // mark across all 4 target kinds (node, edge, slot, cell)
      const targetKind = Math.abs(rngVal) % 4;
      if (targetKind === 0) {
        const prev = world.marks.get('n:g:A')?.has(flag) ?? false;
        return { t: 'mark', target: { kind: 'node', id: 'g:A' }, flag, prev, next: !prev };
      }
      if (targetKind === 1) {
        const prev = world.marks.get('e:e:AB')?.has(flag) ?? false;
        return { t: 'mark', target: { kind: 'edge', id: 'e:AB' }, flag, prev, next: !prev };
      }
      if (targetKind === 2) {
        const prev = world.marks.get('s:main:0')?.has(flag) ?? false;
        return {
          t: 'mark',
          target: { kind: 'slot', arr: 'main', i: 0 },
          flag,
          prev,
          next: !prev,
        };
      }
      const prev = world.marks.get('c:dp:1:1')?.has(flag) ?? false;
      return {
        t: 'mark',
        target: { kind: 'cell', table: 'dp', r: 1, c: 1 },
        flag,
        prev,
        next: !prev,
      };
    }

    case 12: {
      // var (cycles absent -> value -> null -> absent)
      const name = 'cursor_var';
      if (!world.vars.has(name)) {
        return {
          t: 'var',
          name,
          prev: { present: false },
          next: { present: true, value: rngVal },
        };
      }
      const current = world.vars.get(name) as Value;
      if (current !== null) {
        return {
          t: 'var',
          name,
          prev: { present: true, value: current },
          next: { present: true, value: null },
        };
      }
      return {
        t: 'var',
        name,
        prev: { present: true, value: null },
        next: { present: false },
      };
    }

    case 13: // frame.push
      return {
        t: 'frame.push',
        frame: { id: `f-${seq}`, label: 'fn', args: { depth: world.frames.length, v: rngVal } },
      };

    case 14: {
      // frame.pop
      const top = world.frames[world.frames.length - 1];
      if (top) {
        return {
          t: 'frame.pop',
          frame: { id: top.id, label: top.label, args: { ...top.args }, ...(top.line ? { line: top.line } : {}) },
        };
      }
      return {
        t: 'frame.push',
        frame: { id: `f-${seq}`, label: 'fn', args: { depth: 0 } },
      };
    }

    case 15: {
      // frontier.insert
      const f = world.frontiers.get('pq');
      const len = f?.items.length ?? 0;
      const idx = len === 0 ? 0 : Math.abs(rngVal) % (len + 1);
      return {
        t: 'frontier.insert',
        frontier: 'pq',
        index: idx,
        item: { id: `pq-${seq}`, value: 'B', priority: Math.abs(rngVal) % 50 },
      };
    }

    case 16: {
      // frontier.remove
      const f = world.frontiers.get('pq');
      if (f && f.items.length > 0) {
        const idx = Math.abs(rngVal) % f.items.length;
        const item = f.items[idx];
        if (item) {
          return { t: 'frontier.remove', frontier: 'pq', index: idx, item: { ...item } };
        }
      }
      return {
        t: 'frontier.insert',
        frontier: 'pq',
        index: 0,
        item: { id: `pq-seed-${seq}`, value: 'A', priority: 0 },
      };
    }

    default: {
      // cell
      const table = world.tables.get('dp');
      const r = 1 + (Math.abs(rngVal) % 2);
      const c = 1 + (Math.abs(rngVal >> 2) % 2);
      const prev = table?.cells[r]?.[c] ?? null;
      return {
        t: 'cell',
        table: 'dp',
        r,
        c,
        prev,
        next: rngVal,
        deps: [
          [r - 1, c],
          [r, c - 1],
        ],
      };
    }
  }
}

describe('core event engine', () => {
  it('individually reverts every single op type to the exact prior world', () => {
    const cases: Array<{ type: OpType; op: Op; setup?: (w: World) => void }> = [
      { type: 'compare', op: { t: 'compare', a: { arr: 'main', i: 0 }, b: { arr: 'main', i: 1 }, result: 1 } },
      { type: 'arr.create', op: { t: 'arr.create', arr: 'aux', label: 'Aux', role: 'aux', items: [{ id: 'x', value: 7 }] } },
      {
        type: 'arr.destroy',
        setup: (w) => applyOp(w, { t: 'arr.create', arr: 'old', label: 'Old', role: 'buckets', items: [{ id: 'k', value: 3 }] }),
        op: { t: 'arr.destroy', arr: 'old', label: 'Old', role: 'buckets', items: [{ id: 'k', value: 3 }] },
      },
      { type: 'arr.insert', op: { t: 'arr.insert', arr: 'main', i: 2, item: { id: 'ins', value: 99 } } },
      { type: 'arr.remove', op: { t: 'arr.remove', arr: 'main', i: 1, item: { id: 'i1', value: 2 } } },
      { type: 'arr.swap', op: { t: 'arr.swap', arr: 'main', i: 0, j: 3 } },
      { type: 'arr.write', op: { t: 'arr.write', arr: 'main', i: 2, prev: 8, next: 42 } },
      { type: 'node.insert', op: { t: 'node.insert', node: { id: 'n:new', structure: 'list', fields: { value: 'hi' } } } },
      {
        type: 'node.remove',
        op: { t: 'node.remove', node: { id: 'list:1', structure: 'list', fields: { value: 42 } } },
      },
      {
        type: 'node.patch',
        op: { t: 'node.patch', structure: 'graph', node: 'g:B', key: 'dist', prev: null, next: 7 },
      },
      { type: 'link', op: { t: 'link', from: 'anchor:root', slot: 'root', prev: 'avl:10', next: 'bst:5' } },
      { type: 'mark', op: { t: 'mark', target: { kind: 'edge', id: 'e:AB' }, flag: 'relaxing', prev: false, next: true } },
      { type: 'var', op: { t: 'var', name: 'fresh', prev: { present: false }, next: { present: true, value: true } } },
      { type: 'frame.push', op: { t: 'frame.push', frame: { id: 'f1', label: 'dfs', args: { u: 'A' } } } },
      {
        type: 'frame.pop',
        setup: (w) => applyOp(w, { t: 'frame.push', frame: { id: 'f0', label: 'root', args: { n: 4 } } }),
        op: { t: 'frame.pop', frame: { id: 'f0', label: 'root', args: { n: 4 } } },
      },
      {
        type: 'frontier.insert',
        op: { t: 'frontier.insert', frontier: 'pq', index: 0, item: { id: 'p0', value: 'A', priority: 0 } },
      },
      {
        type: 'frontier.remove',
        setup: (w) => applyOp(w, { t: 'frontier.insert', frontier: 'pq', index: 0, item: { id: 'p1', value: 'B', priority: 4 } }),
        op: { t: 'frontier.remove', frontier: 'pq', index: 0, item: { id: 'p1', value: 'B', priority: 4 } },
      },
      {
        type: 'cell',
        op: { t: 'cell', table: 'dp', r: 1, c: 1, prev: null, next: 12, deps: [[0, 1], [1, 0]] },
      },
    ];

    expect(new Set(cases.map((c) => c.type)).size).toBe(18);

    for (const c of cases) {
      const world = createBaseTestWorld();
      c.setup?.(world);
      const before = snapshotWorld(world);
      applyOp(world, c.op);
      revertOp(world, c.op);
      expect(worldEquals(before, world), `revert failed for op type ${c.type}`).toBe(true);
    }
  });

  it('tracks independent boolean mark flags without precedence clobbering', () => {
    const world = createBaseTestWorld();
    const before = snapshotWorld(world);

    applyOp(world, { t: 'mark', target: { kind: 'node', id: 'g:A' }, flag: 'visited', prev: false, next: true });
    applyOp(world, { t: 'mark', target: { kind: 'node', id: 'g:A' }, flag: 'current', prev: false, next: true });
    applyOp(world, { t: 'mark', target: { kind: 'node', id: 'g:A' }, flag: 'current', prev: true, next: false });

    const flags = world.marks.get('n:g:A');
    expect(flags?.has('visited')).toBe(true);
    expect(flags?.has('current')).toBe(false);

    revertOp(world, { t: 'mark', target: { kind: 'node', id: 'g:A' }, flag: 'current', prev: true, next: false });
    revertOp(world, { t: 'mark', target: { kind: 'node', id: 'g:A' }, flag: 'current', prev: false, next: true });
    revertOp(world, { t: 'mark', target: { kind: 'node', id: 'g:A' }, flag: 'visited', prev: false, next: true });

    expect(world.marks.size).toBe(0);
    expect(worldEquals(before, world)).toBe(true);
  });

  it('shifts slot marks accurately on arr.insert / arr.remove and rejects unmarked violations', () => {
    const world = createBaseTestWorld();
    const before = snapshotWorld(world);

    applyOp(world, { t: 'mark', target: { kind: 'slot', arr: 'main', i: 2 }, flag: 'pivot', prev: false, next: true });
    applyOp(world, { t: 'arr.insert', arr: 'main', i: 1, item: { id: 'ins', value: 77 } });
    expect(world.marks.get('s:main:2')).toBeUndefined();
    expect(world.marks.get('s:main:3')?.has('pivot')).toBe(true);

    revertOp(world, { t: 'arr.insert', arr: 'main', i: 1, item: { id: 'ins', value: 77 } });
    expect(world.marks.get('s:main:2')?.has('pivot')).toBe(true);
    revertOp(world, { t: 'mark', target: { kind: 'slot', arr: 'main', i: 2 }, flag: 'pivot', prev: false, next: true });
    expect(worldEquals(before, world)).toBe(true);

    // Removing a node that still has incoming link must throw InvariantError
    expect(() =>
      applyOp(world, {
        t: 'node.remove',
        node: {
          id: 'avl:10',
          structure: 'avl',
          fields: { key: 10, value: 'ten', height: 1, balanceFactor: 0, duplicateCount: 1 },
        },
      }),
    ).toThrow(InvariantError);

    // Removing a node that still has an active mark must throw InvariantError
    applyOp(world, { t: 'mark', target: { kind: 'node', id: 'list:1' }, flag: 'active', prev: false, next: true });
    expect(() =>
      applyOp(world, { t: 'node.remove', node: { id: 'list:1', structure: 'list', fields: { value: 42 } } }),
    ).toThrow(InvariantError);
  });

  it('enforces exact Override 5 compare ticks and Override 7 transient overlays', () => {
    const world = createBaseTestWorld();
    const events: ExecEvent[] = [
      {
        line: 'cmp',
        note: { key: 'cmp', args: { i: 0, j: 1 } },
        ops: [
          { t: 'compare', a: { arr: 'main', i: 0 }, b: { arr: 'main', i: 1 }, result: 1 },
          { t: 'mark', target: { kind: 'slot', arr: 'main', i: 0 }, flag: 'compare', prev: false, next: true },
        ],
      },
      {
        line: 'swap',
        note: { key: 'swap', args: { i: 0, j: 1 } },
        ops: [{ t: 'arr.swap', arr: 'main', i: 0, j: 1 }],
      },
      {
        line: 'write',
        note: { key: 'write', args: { i: 2, val: 9 } },
        ops: [{ t: 'arr.write', arr: 'main', i: 2, prev: 8, next: 9 }],
      },
      {
        line: 'cell',
        note: { key: 'cell', args: { r: 1, c: 1 } },
        ops: [{ t: 'cell', table: 'dp', r: 1, c: 1, prev: null, next: 3, deps: [[0, 1], [1, 0]] }],
      },
    ];

    expect(getEventTickCost(events[0]!)).toBe(1);
    expect(getEventTickCost(events[1]!)).toBe(2);
    expect(getEventTickCost(events[2]!)).toBe(1);
    expect(getEventTickCost(events[3]!)).toBe(0);

    const trace = createTrace(world);
    appendEvents(trace, events);
    expect(trace.tickPrefix).toEqual([0, 1, 3, 4, 4]);
    expect(eventCursorForTick(trace, 0)).toBe(0);
    expect(eventCursorForTick(trace, 1)).toBe(1);
    expect(eventCursorForTick(trace, 3)).toBe(2);
    expect(eventCursorForTick(trace, 4)).toBe(3);

    expect(getTransientOverlay(trace.events, 0)).toBeNull();
    seekTo(world, trace, 1);
    expect(world.counters).toEqual({ comparisons: 1, swaps: 0, writes: 0, ticks: 1 });
    expect(getTransientOverlay(trace.events, 1)?.compareRefs).toHaveLength(2);
    expect(getTransientOverlay(trace.events, 1)?.line).toBe('cmp');

    seekTo(world, trace, 4);
    expect(world.counters).toEqual({ comparisons: 1, swaps: 1, writes: 1, ticks: 4 });
    expect(getTransientOverlay(trace.events, 4)?.cellDeps).toEqual([
      { table: 'dp', r: 1, c: 1, deps: [[0, 1], [1, 0]] },
    ]);

    seekTo(world, trace, 0);
    expect(world.counters).toEqual({ comparisons: 0, swaps: 0, writes: 0, ticks: 0 });
    expect(getTransientOverlay(trace.events, 0)).toBeNull();
  });

  it('property test: revert(apply(w, e)) === w for random multi-op sequences across all 18 ops', async () => {
    await fc.assert(
      fc.property(
        fc.array(
          fc.record({
            ops: fc.array(
              fc.record({
                kind: fc.integer({ min: 0, max: 17 }),
                val: fc.integer({ min: -50, max: 50 }),
              }),
              { minLength: 1, maxLength: 5 },
            ),
          }),
          { minLength: 1, maxLength: 40 },
        ),
        (rawEvents) => {
          const initial = createBaseTestWorld();
          const work = createBaseTestWorld();
          const events: ExecEvent[] = [];

          let seq = 0;
          for (let ei = 0; ei < rawEvents.length; ei++) {
            const raw = rawEvents[ei];
            if (!raw) continue;
            const builtOps: Op[] = [];
            for (let oi = 0; oi < raw.ops.length; oi++) {
              const spec = raw.ops[oi];
              if (!spec) continue;
              const op = buildValidOp(work, spec.kind, spec.val, seq++);
              applyOp(work, op);
              builtOps.push(op);
            }
            events.push({
              line: `l${ei}`,
              note: { key: 'step', args: { ei } },
              ops: builtOps,
            });
          }

          // Rewind step-by-step and verify exact equality with initial world.
          for (let ei = events.length - 1; ei >= 0; ei--) {
            const event = events[ei];
            if (event) {
              revertEvent(work, event);
            }
          }
          expect(worldEquals(initial, work)).toBe(true);

          // Also verify every single intermediate snapshot equals forward apply -> revert.
          const stepWorld = createBaseTestWorld();
          for (const event of events) {
            const before = snapshotWorld(stepWorld);
            applyEvent(stepWorld, event);
            revertEvent(stepWorld, event);
            expect(worldEquals(before, stepWorld)).toBe(true);
            applyEvent(stepWorld, event);
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  it('property test: seek(k) equals sequential replay(k) with checkpoints and keeps versions monotonic', async () => {
    await fc.assert(
      fc.property(
        fc.array(
          fc.record({
            kind: fc.integer({ min: 0, max: 17 }),
            val: fc.integer({ min: -100, max: 100 }),
          }),
          { minLength: 10, maxLength: 60 },
        ),
        fc.array(fc.integer({ min: 0, max: 60 }), { minLength: 5, maxLength: 15 }),
        (rawOps, targets) => {
          const initial = createBaseTestWorld();
          const genWorld = createBaseTestWorld();
          const events: ExecEvent[] = rawOps.map((spec, idx) => {
            const op = buildValidOp(genWorld, spec.kind, spec.val, idx);
            applyOp(genWorld, op);
            return { line: `l${idx}`, note: { key: 'n', args: { idx } }, ops: [op] };
          });

          const trace = createTrace(initial, events.length);
          appendEvents(trace, events);
          const liveWorld = createBaseTestWorld();
          const replayWorld = createBaseTestWorld();
          let prevArrVer = getVersion(liveWorld, 'arr:main');

          for (const rawTarget of targets) {
            const target = rawTarget % (events.length + 1);
            seekTo(liveWorld, trace, target);
            replaySequential(replayWorld, initial, events, target);

            expect(worldEquals(replayWorld, liveWorld)).toBe(true);
            const nextArrVer = getVersion(liveWorld, 'arr:main');
            expect(nextArrVer).toBeGreaterThanOrEqual(prevArrVer);
            prevArrVer = nextArrVer;
          }
        },
      ),
      { numRuns: 60 },
    );
  });

  it('exercises checkpoint interval widening and exact compaction (Override 8)', () => {
    const initial = createWorld({
      arrays: [
        { id: 'main', label: 'A', role: 'main', items: [{ id: 'a', value: 0 }, { id: 'b', value: 1 }] },
      ],
    });
    const events: ExecEvent[] = [];
    let prev = 0;
    for (let i = 0; i < 1200; i++) {
      const next = i + 1;
      events.push({
        line: 'write',
        note: { key: 'w', args: { next } },
        ops: [{ t: 'arr.write', arr: 'main', i: 0, prev, next }],
      });
      prev = next;
    }

    const trace = createTrace(initial);
    appendEvents(trace, events.slice(0, 600));
    expect(trace.checkpoints.interval).toBe(500);
    const live = createWorld({
      arrays: [
        { id: 'main', label: 'A', role: 'main', items: [{ id: 'a', value: 0 }, { id: 'b', value: 1 }] },
      ],
    });
    seekTo(live, trace, 600);
    expect(trace.checkpoints.entries.map((c) => c.cursor)).toEqual([0, 500]);

    // Widening interval across 1,200 events keeps interval >= 500.
    appendEvents(trace, events.slice(600));
    expect(computeCheckpointInterval(1200)).toBe(500);
    seekTo(live, trace, 1200);
    expect(trace.checkpoints.entries.map((c) => c.cursor)).toEqual([0, 500, 1000]);

    // Compact oldest 500 events: Reset (seekTo 0) returns to value 500, not 0!
    trace.segments.push(
      { id: 's1', label: 'op1', start: 0, end: 500 },
      { id: 's2', label: 'op2', start: 500, end: 1200 },
    );
    compactPrefix(live, trace, 500);
    expect(trace.compactedEventCount).toBe(500);
    expect(trace.events).toHaveLength(700);
    expect(trace.cursor).toBe(700);
    expect(trace.segments).toEqual([{ id: 's2', label: 'op2', start: 0, end: 700 }]);

    seekTo(live, trace, 0);
    expect(live.arrays.get('main')?.items[0]?.value).toBe(500);
    expect(live.counters.writes).toBe(500);
  });

  it('property test: seek(k) matches sequential replay(k) across multiple checkpoints (1,600 events)', () => {
    const initial = createBaseTestWorld();
    const genWorld = createBaseTestWorld();
    const events: ExecEvent[] = [];
    for (let i = 0; i < 1600; i++) {
      const op = buildValidOp(genWorld, i % 18, (i * 37 + 13) % 97 - 48, i);
      applyOp(genWorld, op);
      events.push({ line: `l${i % 20}`, note: { key: 's', args: { i } }, ops: [op] });
    }

    const trace = createTrace(initial, events.length);
    appendEvents(trace, events);
    const live = createBaseTestWorld();
    const replay = createBaseTestWorld();

    // Populate checkpoints up to end, then jump forward/backward across checkpoint boundaries.
    const targets = [1600, 240, 1250, 500, 499, 1001, 0, 750, 1599, 250, 1000, 0];
    for (const target of targets) {
      seekTo(live, trace, target);
      replaySequential(replay, initial, events, target);
      expect(worldEquals(replay, live), `mismatch seeking to ${target}`).toBe(true);
    }
    expect(trace.checkpoints.entries.map((c) => c.cursor)).toEqual([0, 500, 1000, 1500]);
  });
});
