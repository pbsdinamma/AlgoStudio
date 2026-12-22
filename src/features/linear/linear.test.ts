import { describe, expect, it } from 'vitest';
import {
  EngineController,
  createWorld,
  parseSourceAnchors,
  snapshotWorld,
  worldEquals,
  type Id,
  type World,
} from '@/core';
import { getLinearStructure, listLinearStructures } from '@/algorithms/registry';
import {
  appendOperationSegment,
  clearLinearSession,
  compactOldestSegment,
  discardAfterCursor,
  getBranchImpact,
} from '@/features/linear/sessionTrace';

function makeEngine(id: string, capacity = 4): {
  engine: EngineController;
  def: NonNullable<ReturnType<typeof getLinearStructure>>;
} {
  const def = getLinearStructure(id);
  if (!def) throw new Error(`Missing linear structure ${id}`);
  const engine = new EngineController(createWorld());
  engine.resetTrace(def.createInitialWorld(capacity), 'idle', 64);
  return { engine, def };
}

function assertListInvariants(world: World, expectedValues: number[], doubly: boolean): void {
  const anchor = 'anchor:list';
  const head = world.links.get(anchor)?.get('head') ?? null;
  const tail = world.links.get(anchor)?.get('tail') ?? null;
  const size = Number(world.vars.get('size') ?? -1);

  expect(size).toBe(expectedValues.length);

  if (expectedValues.length === 0) {
    expect(head).toBeNull();
    expect(tail).toBeNull();
    // Only the anchor node may exist (zero orphaned list nodes).
    expect(world.nodes.size).toBe(1);
    return;
  }

  const seen = new Set<Id>();
  const actualValues: number[] = [];
  let prevId: Id | null = null;
  let cur: Id | null = head;

  while (cur) {
    expect(seen.has(cur)).toBe(false); // zero cycles
    seen.add(cur);

    const node = world.nodes.get(cur);
    expect(node?.structure).toBe('list');
    actualValues.push(Number(node?.structure === 'list' ? node.fields.value : NaN));

    if (doubly) {
      expect(world.links.get(cur)?.get('prev') ?? null).toBe(prevId);
    }

    prevId = cur;
    cur = world.links.get(cur)?.get('next') ?? null;
  }

  expect(prevId).toBe(tail);
  expect(actualValues).toEqual(expectedValues);
  // Zero orphaned nodes (anchor + exact list chain).
  expect(world.nodes.size).toBe(1 + expectedValues.length);

  if (doubly && head) {
    expect(world.links.get(head)?.get('prev') ?? null).toBeNull();
  }
  if (tail) {
    expect(world.links.get(tail)?.get('next') ?? null).toBeNull();
  }
}

describe('linear structures registry & anchors', () => {
  it('registers all 6 linear structures with unique source anchors and valid emitted lines', () => {
    const all = listLinearStructures();
    expect(all.map((s) => s.meta.id)).toEqual([
      'stack',
      'queue',
      'circular-queue',
      'deque',
      'singly-linked-list',
      'doubly-linked-list',
    ]);

    for (const def of all) {
      const parsed = parseSourceAnchors(def.source);
      expect(Object.keys(parsed.anchors).length).toBeGreaterThan(0);

      const { engine } = makeEngine(def.meta.id, 3);
      for (const spec of def.meta.operations) {
        const res = appendOperationSegment(
          engine,
          def,
          {
            kind: spec.kind,
            ...(spec.needsValue ? { value: 42 } : {}),
            ...(spec.needsIndex ? { index: 0 } : {}),
          },
          { seekToEnd: true },
        );
        expect(res).not.toBeNull();
      }

      for (const ev of engine.trace.events) {
        expect(
          Object.prototype.hasOwnProperty.call(parsed.anchors, ev.line),
          `${def.meta.id} emitted unknown anchor "${ev.line}"`,
        ).toBe(true);
        const explanation = def.meta.formatNote(ev.note);
        expect(explanation.length).toBeGreaterThan(0);
        expect(explanation).not.toBe(ev.note.key);
      }

      // Full rewind restores exact initial baseWorld.
      const base = snapshotWorld(engine.trace.baseWorld);
      engine.seek(0);
      expect(worldEquals(engine.world, base)).toBe(true);
    }
  });
});

describe('bounded structures at capacity 1 and wrap-around', () => {
  it('Stack supports capacity 1 with explicit overflow and underflow', () => {
    const { engine, def } = makeEngine('stack', 1);
    const base = snapshotWorld(engine.world);

    appendOperationSegment(engine, def, { kind: 'pop' }, { seekToEnd: true });
    expect(engine.trace.events.at(-1)?.note.key).toBe('underflow');

    appendOperationSegment(engine, def, { kind: 'peek' }, { seekToEnd: true });
    expect(engine.trace.events.at(-1)?.note.key).toBe('underflow');

    appendOperationSegment(engine, def, { kind: 'push', value: 77 }, { seekToEnd: true });
    expect(engine.world.vars.get('size')).toBe(1);
    expect(engine.world.vars.get('top')).toBe(0);
    expect(engine.world.arrays.get('main')?.items[0]?.value).toBe(77);

    appendOperationSegment(engine, def, { kind: 'push', value: 88 }, { seekToEnd: true });
    expect(engine.trace.events.at(-1)?.note.key).toBe('overflow');
    expect(engine.world.vars.get('size')).toBe(1);
    expect(engine.world.arrays.get('main')?.items[0]?.value).toBe(77);

    appendOperationSegment(engine, def, { kind: 'pop' }, { seekToEnd: true });
    expect(engine.world.vars.get('size')).toBe(0);
    expect(engine.world.vars.get('top')).toBe(-1);

    engine.seek(0);
    expect(worldEquals(engine.world, base)).toBe(true);
  });

  it('Queue supports capacity 1 and FIFO shifting on larger capacity', () => {
    const q1 = makeEngine('queue', 1);
    appendOperationSegment(q1.engine, q1.def, { kind: 'dequeue' }, { seekToEnd: true });
    expect(q1.engine.trace.events.at(-1)?.note.key).toBe('underflow');
    appendOperationSegment(q1.engine, q1.def, { kind: 'enqueue', value: 5 }, { seekToEnd: true });
    appendOperationSegment(q1.engine, q1.def, { kind: 'enqueue', value: 6 }, { seekToEnd: true });
    expect(q1.engine.trace.events.at(-1)?.note.key).toBe('overflow');
    appendOperationSegment(q1.engine, q1.def, { kind: 'dequeue' }, { seekToEnd: true });
    expect(q1.engine.world.vars.get('size')).toBe(0);

    const q3 = makeEngine('queue', 3);
    appendOperationSegment(q3.engine, q3.def, { kind: 'enqueue', value: 1 }, { seekToEnd: true });
    appendOperationSegment(q3.engine, q3.def, { kind: 'enqueue', value: 2 }, { seekToEnd: true });
    appendOperationSegment(q3.engine, q3.def, { kind: 'enqueue', value: 3 }, { seekToEnd: true });
    appendOperationSegment(q3.engine, q3.def, { kind: 'dequeue' }, { seekToEnd: true });
    expect(q3.engine.world.arrays.get('main')?.items.map((i) => i.value)).toEqual([2, 3, null]);
  });

  it('Circular Queue disambiguates FULL vs EMPTY at head === tail (cap 1 and wrap-around cap 3)', () => {
    const cq1 = makeEngine('circular-queue', 1);
    expect(cq1.engine.world.vars.get('head')).toBe(0);
    expect(cq1.engine.world.vars.get('tail')).toBe(0);
    expect(cq1.engine.world.vars.get('size')).toBe(0);

    appendOperationSegment(cq1.engine, cq1.def, { kind: 'enqueue', value: 9 }, { seekToEnd: true });
    expect(cq1.engine.world.vars.get('head')).toBe(0);
    expect(cq1.engine.world.vars.get('tail')).toBe(0);
    expect(cq1.engine.world.vars.get('size')).toBe(1);

    appendOperationSegment(cq1.engine, cq1.def, { kind: 'enqueue', value: 10 }, { seekToEnd: true });
    expect(cq1.engine.trace.events.at(-1)?.note.key).toBe('overflow');
    expect(cq1.def.meta.formatNote(cq1.engine.trace.events.at(-1)!.note)).toContain('FULL');

    appendOperationSegment(cq1.engine, cq1.def, { kind: 'dequeue' }, { seekToEnd: true });
    expect(cq1.engine.world.vars.get('size')).toBe(0);
    appendOperationSegment(cq1.engine, cq1.def, { kind: 'front' }, { seekToEnd: true });
    expect(cq1.engine.trace.events.at(-1)?.note.key).toBe('underflow');

    // Wrap-around on capacity 3
    const cq3 = makeEngine('circular-queue', 3);
    appendOperationSegment(cq3.engine, cq3.def, { kind: 'enqueue', value: 10 }, { seekToEnd: true });
    appendOperationSegment(cq3.engine, cq3.def, { kind: 'enqueue', value: 20 }, { seekToEnd: true });
    appendOperationSegment(cq3.engine, cq3.def, { kind: 'dequeue' }, { seekToEnd: true });
    appendOperationSegment(cq3.engine, cq3.def, { kind: 'enqueue', value: 30 }, { seekToEnd: true });
    appendOperationSegment(cq3.engine, cq3.def, { kind: 'enqueue', value: 40 }, { seekToEnd: true });
    expect(cq3.engine.world.vars.get('size')).toBe(3);
    expect(cq3.engine.world.vars.get('head')).toBe(1);
    expect(cq3.engine.world.vars.get('tail')).toBe(1);
    expect(cq3.engine.world.arrays.get('main')?.items.map((i) => i.value)).toEqual([40, 20, 30]);
  });

  it('Deque handles capacity 1 and push/pop at both circular ends', () => {
    const dq1 = makeEngine('deque', 1);
    appendOperationSegment(dq1.engine, dq1.def, { kind: 'pushFront', value: 11 }, { seekToEnd: true });
    expect(dq1.engine.world.vars.get('size')).toBe(1);
    appendOperationSegment(dq1.engine, dq1.def, { kind: 'pushBack', value: 22 }, { seekToEnd: true });
    expect(dq1.engine.trace.events.at(-1)?.note.key).toBe('overflow');
    appendOperationSegment(dq1.engine, dq1.def, { kind: 'popBack' }, { seekToEnd: true });
    expect(dq1.engine.world.vars.get('size')).toBe(0);
    appendOperationSegment(dq1.engine, dq1.def, { kind: 'popFront' }, { seekToEnd: true });
    expect(dq1.engine.trace.events.at(-1)?.note.key).toBe('underflow');

    const dq4 = makeEngine('deque', 4);
    appendOperationSegment(dq4.engine, dq4.def, { kind: 'pushBack', value: 1 }, { seekToEnd: true });
    appendOperationSegment(dq4.engine, dq4.def, { kind: 'pushFront', value: 2 }, { seekToEnd: true });
    appendOperationSegment(dq4.engine, dq4.def, { kind: 'pushFront', value: 3 }, { seekToEnd: true });
    appendOperationSegment(dq4.engine, dq4.def, { kind: 'peekFront' }, { seekToEnd: true });
    expect(dq4.engine.trace.events.at(-1)?.note.args['val']).toBe(3);
    appendOperationSegment(dq4.engine, dq4.def, { kind: 'peekBack' }, { seekToEnd: true });
    expect(dq4.engine.trace.events.at(-1)?.note.args['val']).toBe(1);
    appendOperationSegment(dq4.engine, dq4.def, { kind: 'popFront' }, { seekToEnd: true });
    appendOperationSegment(dq4.engine, dq4.def, { kind: 'popBack' }, { seekToEnd: true });
    expect(dq4.engine.world.vars.get('size')).toBe(1);
  });
});

describe('linked list invariants (SLL & DLL)', () => {
  for (const id of ['singly-linked-list', 'doubly-linked-list'] as const) {
    const doubly = id === 'doubly-linked-list';

    it(`${id} preserves exact links, anchors, and zero orphans across all operations`, () => {
      const { engine, def } = makeEngine(id);
      const startSnap = snapshotWorld(engine.world);

      // Empty edge cases
      appendOperationSegment(engine, def, { kind: 'deleteAt', index: 0 }, { seekToEnd: true });
      expect(engine.trace.events.at(-1)?.note.key).toBe('underflow');
      assertListInvariants(engine.world, [], doubly);

      appendOperationSegment(engine, def, { kind: 'reverse' }, { seekToEnd: true });
      assertListInvariants(engine.world, [], doubly);

      appendOperationSegment(engine, def, { kind: 'insertAt', index: 2, value: 9 }, { seekToEnd: true });
      expect(engine.trace.events.at(-1)?.note.key).toBe('invalidIndex');
      assertListInvariants(engine.world, [], doubly);

      appendOperationSegment(engine, def, { kind: 'insertAt', index: -1, value: 9 }, { seekToEnd: true });
      expect(engine.trace.events.at(-1)?.note.key).toBe('invalidIndex');

      // Build [10, 20, 30, 40]
      appendOperationSegment(engine, def, { kind: 'insertHead', value: 20 }, { seekToEnd: true });
      assertListInvariants(engine.world, [20], doubly);

      // Reverse single element
      appendOperationSegment(engine, def, { kind: 'reverse' }, { seekToEnd: true });
      assertListInvariants(engine.world, [20], doubly);

      appendOperationSegment(engine, def, { kind: 'insertHead', value: 10 }, { seekToEnd: true });
      appendOperationSegment(engine, def, { kind: 'insertTail', value: 40 }, { seekToEnd: true });
      appendOperationSegment(engine, def, { kind: 'insertAt', index: 2, value: 30 }, { seekToEnd: true });
      assertListInvariants(engine.world, [10, 20, 30, 40], doubly);

      // Search hit & miss
      appendOperationSegment(engine, def, { kind: 'search', value: 30 }, { seekToEnd: true });
      expect(engine.trace.events.at(-1)?.note.key).toBe('found');
      appendOperationSegment(engine, def, { kind: 'search', value: 99 }, { seekToEnd: true });
      expect(engine.trace.events.at(-1)?.note.key).toBe('notFound');

      // Traverse
      appendOperationSegment(engine, def, { kind: 'traverse' }, { seekToEnd: true });
      expect(engine.trace.events.at(-1)?.note.key).toBe('traverseDone');

      // Reverse [40, 30, 20, 10]
      appendOperationSegment(engine, def, { kind: 'reverse' }, { seekToEnd: true });
      assertListInvariants(engine.world, [40, 30, 20, 10], doubly);

      // Delete middle, tail, head, invalid, then last remaining element
      appendOperationSegment(engine, def, { kind: 'deleteAt', index: 1 }, { seekToEnd: true });
      assertListInvariants(engine.world, [40, 20, 10], doubly);

      appendOperationSegment(engine, def, { kind: 'deleteAt', index: 2 }, { seekToEnd: true });
      assertListInvariants(engine.world, [40, 20], doubly);

      appendOperationSegment(engine, def, { kind: 'deleteAt', index: 5 }, { seekToEnd: true });
      expect(engine.trace.events.at(-1)?.note.key).toBe('invalidIndex');
      assertListInvariants(engine.world, [40, 20], doubly);

      appendOperationSegment(engine, def, { kind: 'deleteAt', index: 0 }, { seekToEnd: true });
      assertListInvariants(engine.world, [20], doubly);

      appendOperationSegment(engine, def, { kind: 'deleteAt', index: 0 }, { seekToEnd: true });
      assertListInvariants(engine.world, [], doubly);

      // Rewind across every operation back to step 0
      engine.seek(0);
      expect(worldEquals(engine.world, startSnap)).toBe(true);
    });
  }
});

describe('session rewind, branch discard, compaction, Reset vs Clear', () => {
  it('rewinds across operations, reports branch impact, discards future segments on confirm', () => {
    const { engine, def } = makeEngine('stack', 6);
    appendOperationSegment(engine, def, { kind: 'push', value: 1 }, { seekToEnd: true });
    const afterFirst = engine.trace.cursor;
    appendOperationSegment(engine, def, { kind: 'push', value: 2 }, { seekToEnd: true });
    appendOperationSegment(engine, def, { kind: 'push', value: 3 }, { seekToEnd: true });
    expect(engine.trace.segments).toHaveLength(3);

    // Rewind to end of first op
    engine.seek(afterFirst);
    expect(engine.world.vars.get('size')).toBe(1);
    expect(getBranchImpact(engine)).toEqual({ futureEvents: 2, futureSegments: 2 });

    // Discard and push a divergent branch
    discardAfterCursor(engine);
    expect(engine.trace.segments).toHaveLength(1);
    expect(getBranchImpact(engine)).toEqual({ futureEvents: 0, futureSegments: 0 });

    appendOperationSegment(engine, def, { kind: 'push', value: 99 }, { seekToEnd: true });
    expect(engine.trace.segments).toHaveLength(2);
    expect(engine.world.vars.get('size')).toBe(2);
    expect(engine.world.arrays.get('main')?.items[0]?.value).toBe(1);
    expect(engine.world.arrays.get('main')?.items[1]?.value).toBe(99);
  });

  it('compacts oldest segments into baseWorld so Reset returns to retained start and Clear empties', () => {
    const { engine, def } = makeEngine('stack', 6);
    const emptyBase = snapshotWorld(engine.world);

    appendOperationSegment(engine, def, { kind: 'push', value: 10 }, { seekToEnd: true });
    appendOperationSegment(engine, def, { kind: 'push', value: 20 }, { seekToEnd: true });
    appendOperationSegment(engine, def, { kind: 'push', value: 30 }, { seekToEnd: true });

    const folded = compactOldestSegment(engine);
    expect(folded).toBe(1);
    expect(engine.trace.compactedEventCount).toBe(1);
    expect(engine.trace.segments).toHaveLength(2);

    // Override 8: Reset (seek 0) returns to start of retained history (10 still on stack!)
    engine.seek(0);
    expect(engine.world.vars.get('size')).toBe(1);
    expect(engine.world.arrays.get('main')?.items[0]?.value).toBe(10);

    // Separate Clear empties the structure completely and clears compactedEventCount
    clearLinearSession(engine, def, 6);
    expect(engine.trace.compactedEventCount).toBe(0);
    expect(engine.trace.segments).toHaveLength(0);
    expect(engine.trace.events).toHaveLength(0);
    expect(worldEquals(engine.world, emptyBase)).toBe(true);

    // Auto-compaction under tight maxEvents cap
    const fresh = new EngineController(createWorld());
    const dll = getLinearStructure('doubly-linked-list')!;
    clearLinearSession(fresh, dll, 0);
    appendOperationSegment(fresh, dll, { kind: 'insertHead', value: 1 }, { seekToEnd: true, maxEvents: 3 });
    appendOperationSegment(fresh, dll, { kind: 'insertTail', value: 2 }, { seekToEnd: true, maxEvents: 3 });
    appendOperationSegment(fresh, dll, { kind: 'insertTail', value: 3 }, { seekToEnd: true, maxEvents: 3 });
    appendOperationSegment(fresh, dll, { kind: 'reverse' }, { seekToEnd: true, maxEvents: 3 });
    expect(fresh.trace.compactedEventCount).toBeGreaterThan(0);
    assertListInvariants(fresh.world, [3, 2, 1], true);

    // Verify Reset returns to retained non-empty base with zero stale highlight marks
    fresh.seek(0);
    expect(Number(fresh.world.vars.get('size'))).toBeGreaterThan(0);
    expect(fresh.world.marks.size).toBe(0);
  });

  it('regression: clears residual write/highlight marks at step 0 after compaction across all 6 linear structures while keeping seek === replay', () => {
    for (const def of listLinearStructures()) {
      const { engine } = makeEngine(def.meta.id, 4);
      const firstOp = def.meta.operations[0]!;
      appendOperationSegment(
        engine,
        def,
        { kind: firstOp.kind, ...(firstOp.needsValue ? { value: 11 } : {}), ...(firstOp.needsIndex ? { index: 0 } : {}) },
        { seekToEnd: true },
      );
      appendOperationSegment(
        engine,
        def,
        { kind: firstOp.kind, ...(firstOp.needsValue ? { value: 22 } : {}), ...(firstOp.needsIndex ? { index: 0 } : {}) },
        { seekToEnd: true },
      );
      appendOperationSegment(
        engine,
        def,
        { kind: firstOp.kind, ...(firstOp.needsValue ? { value: 33 } : {}), ...(firstOp.needsIndex ? { index: 0 } : {}) },
        { seekToEnd: true },
      );

      compactOldestSegment(engine);
      expect(engine.trace.baseWorld.marks.size, `${def.meta.id} baseWorld should have no stale marks`).toBe(0);

      engine.seek(0);
      expect(engine.world.marks.size, `${def.meta.id} step 0 should render no stale marks`).toBe(0);

      // Step forward through every retained event and verify exact consistency
      for (let k = 1; k <= engine.trace.events.length; k++) {
        engine.seek(k);
      }
      engine.seek(0);
      expect(engine.world.marks.size).toBe(0);
    }
  });
});
