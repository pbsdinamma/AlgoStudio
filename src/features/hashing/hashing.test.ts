import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  EngineController,
  createWorld,
  parseSourceAnchors,
  snapshotWorld,
  worldEquals,
} from '@/core';
import { getHashStructure, listHashStructures } from '@/algorithms/registry';
import {
  formatHashOpLabel,
  type HashOperation,
} from '@/algorithms/hashing/types';
import {
  appendCustomSegment,
  compactOldestSegment,
  computeWorldAtEnd,
} from '@/features/linear/sessionTrace';

function makeHashEngine(id: string, cap = 7, threshold = 0.75) {
  const def = getHashStructure(id);
  if (!def) throw new Error(`Missing hash structure ${id}`);
  const engine = new EngineController(createWorld());
  engine.resetTrace(def.createInitialWorld(cap, threshold), 'idle', 64);
  return { engine, def };
}

function applyHashOp(
  engine: EngineController,
  def: NonNullable<ReturnType<typeof getHashStructure>>,
  op: HashOperation,
) {
  const endWorld = computeWorldAtEnd(engine);
  const events = def.runOperation(endWorld, op);
  appendCustomSegment(engine, formatHashOpLabel(op), events, { seekToEnd: true });
  return events;
}

describe('hashing registry, anchors, and differential Map tests', () => {
  it('registers both hash structures with unique anchors, valid emitted lines, and clean rewind/compaction', () => {
    const all = listHashStructures();
    expect(all.map((h) => h.meta.id)).toEqual(['separate-chaining', 'linear-probing']);

    for (const def of all) {
      const parsed = parseSourceAnchors(def.source);
      expect(Object.keys(parsed.anchors).length).toBeGreaterThan(0);

      const { engine } = makeHashEngine(def.meta.id, 5, 0.75);
      // Force collisions, upsert, search, delete, tombstone pass, and automatic rehash
      for (const op of [
        { kind: 'insert', key: '0', value: 'v0' },
        { kind: 'insert', key: '5', value: 'v5' },
        { kind: 'insert', key: '10', value: 'v10' },
        { kind: 'insert', key: '5', value: 'v5b' }, // upsert
        { kind: 'search', key: '10' },
        { kind: 'delete', key: '5' },
        { kind: 'search', key: '10' }, // MUST pass tombstone in linear probing!
        { kind: 'insert', key: '15', value: 'v15' },
        { kind: 'insert', key: '20', value: 'v20' }, // triggers rehash
      ] as const) {
        applyHashOp(engine, def, op);
      }

      for (const ev of engine.trace.events) {
        expect(
          Object.prototype.hasOwnProperty.call(parsed.anchors, ev.line),
          `${def.meta.id} emitted unknown anchor "${ev.line}"`,
        ).toBe(true);
        const note = def.meta.formatNote(ev.note);
        expect(note.length).toBeGreaterThan(0);
        expect(note).not.toBe(ev.note.key);
      }

      const base = snapshotWorld(engine.trace.baseWorld);
      engine.seek(0);
      expect(worldEquals(engine.world, base)).toBe(true);

      compactOldestSegment(engine);
      expect(engine.trace.baseWorld.marks.size).toBe(0);
      engine.seek(0);
      expect(engine.world.marks.size).toBe(0);
    }
  });

  it('property test: Separate Chaining and Linear Probing match JS Map exactly on random sequences', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(
          fc.record({
            kind: fc.constantFrom<'insert' | 'delete' | 'search'>('insert', 'delete', 'search'),
            key: fc.constantFrom('0', '5', '10', '15', '1', '6', 'cat', 'dog', 'ant'),
            value: fc.constantFrom('a', 'b', 'c'),
          }),
          { minLength: 5, maxLength: 45 },
        ),
        async (ops) => {
          for (const id of ['separate-chaining', 'linear-probing'] as const) {
            const { engine, def } = makeHashEngine(id, 5, 0.75);
            const ref = new Map<string, string>();
            for (const op of ops) {
              const events = applyHashOp(engine, def, op);
              const last = events.at(-1)!;
              if (op.kind === 'insert') {
                ref.set(op.key, op.value);
                expect(['insertHead', 'insert', 'update', 'rehash']).toContain(last.note.key);
              } else if (op.kind === 'search') {
                if (ref.has(op.key)) {
                  expect(last.note.key).toBe('found');
                  expect(last.note.args['value']).toBe(ref.get(op.key));
                } else {
                  expect(last.note.key).toBe('notFound');
                }
              } else {
                const existed = ref.delete(op.key);
                if (existed) {
                  expect(['delete', 'tombstone']).toContain(last.note.key);
                } else {
                  expect(last.note.key).toBe('notFound');
                }
              }
              expect(engine.world.vars.get('size')).toBe(ref.size);
            }
          }
        },
      ),
      { numRuns: 20 },
    );
  });

  it('Linear Probing searches past tombstones and terminates safely on a completely full table', () => {
    const { engine, def } = makeHashEngine('linear-probing', 5, 1.0);
    // Fill all 5 slots (same home slot 0 -> forces full linear probing chain 0..4)
    for (const k of ['0', '5', '10', '15', '20']) {
      applyHashOp(engine, def, { kind: 'insert', key: k, value: `v${k}` });
    }
    expect(engine.world.vars.get('size')).toBe(5);

    // Insert into full table MUST terminate with tableFull
    const fullEv = applyHashOp(engine, def, { kind: 'insert', key: '25', value: 'v25' });
    expect(fullEv.at(-1)?.note.key).toBe('tableFull');

    // Search missing key in full table (zero empty slots) MUST terminate with notFound
    const missFull = applyHashOp(engine, def, { kind: 'search', key: '99' });
    expect(missFull.at(-1)?.note.key).toBe('notFound');

    // Delete middle element -> tombstone; search past tombstone finds '20'
    const delEv = applyHashOp(engine, def, { kind: 'delete', key: '5' });
    expect(delEv.at(-1)?.note.key).toBe('tombstone');
    const foundPast = applyHashOp(engine, def, { kind: 'search', key: '20' });
    expect(foundPast.some((e) => e.note.key === 'passTombstone')).toBe(true);
    expect(foundPast.at(-1)?.note.key).toBe('found');
    expect(foundPast.at(-1)?.note.args['value']).toBe('v20');

    // Rehash clears tombstones and preserves all 4 live keys
    const rehEv = applyHashOp(engine, def, { kind: 'rehash' });
    expect(rehEv.at(-1)?.note.key).toBe('rehash');
    expect(engine.world.vars.get('tombstones')).toBe(0);
    expect(engine.world.vars.get('size')).toBe(4);
  });
});
