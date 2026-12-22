import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  EngineController,
  createSeededRng,
  createWorld,
  parseSourceAnchors,
  snapshotWorld,
  worldEquals,
  type Id,
  type World,
} from '@/core';
import { getTreeStructure, listTreeStructures } from '@/algorithms/registry';
import {
  MAX_TREE_NODES,
  TREE_ANCHOR,
  formatTreeOpLabel,
  type TreeOperation,
} from '@/algorithms/trees/types';
import { TRIE_ROOT } from '@/algorithms/trees/trie/run';
import {
  appendCustomSegment,
  compactOldestSegment,
  computeWorldAtEnd,
} from '@/features/linear/sessionTrace';
import { computeTidyTreeLayout, type LayoutTreeNode } from '@/renderers/tree/tidyLayout';

function makeTreeEngine(id: string) {
  const def = getTreeStructure(id);
  if (!def) throw new Error(`Missing tree structure ${id}`);
  const engine = new EngineController(createWorld());
  engine.resetTrace(def.createInitialWorld(), 'idle', 64);
  return { engine, def };
}

function applyOp(
  engine: EngineController,
  def: NonNullable<ReturnType<typeof getTreeStructure>>,
  op: TreeOperation,
  maxEvents = 200_000,
) {
  const endWorld = computeWorldAtEnd(engine);
  const events = def.runOperation(endWorld, op);
  appendCustomSegment(engine, formatTreeOpLabel(op), events, { seekToEnd: true, maxEvents });
  return events;
}

function collectBstKeysAndAssert(world: World, isAvl: boolean): number[] {
  const root = world.links.get(TREE_ANCHOR)?.get('root') ?? null;
  const seen = new Set<Id>();
  const inorder: number[] = [];

  function check(id: Id | null, min: number, max: number): number {
    if (!id) return 0;
    expect(seen.has(id)).toBe(false);
    seen.add(id);

    const node = world.nodes.get(id);
    expect(node).toBeDefined();
    expect(node!.structure).toBe(isAvl ? 'avl' : 'bst');
    const key =
      node!.structure === 'bst' || node!.structure === 'avl'
        ? (node!.fields.key as number)
        : NaN;
    expect(key).toBeGreaterThan(min);
    expect(key).toBeLessThan(max);

    const left = world.links.get(id)?.get('left') ?? null;
    const right = world.links.get(id)?.get('right') ?? null;
    const lh = check(left, min, key);
    inorder.push(key);
    const rh = check(right, key, max);
    const h = 1 + Math.max(lh, rh);

    if (isAvl && node!.structure === 'avl') {
      expect(node!.fields.height).toBe(h);
      expect(node!.fields.balanceFactor).toBe(rh - lh);
      expect(Math.abs(node!.fields.balanceFactor)).toBeLessThanOrEqual(1);
    }
    return h;
  }

  check(root, -Infinity, Infinity);
  // Zero orphaned nodes (anchor + exact tree nodes)
  expect(world.nodes.size).toBe(1 + seen.size);
  expect(world.vars.get('size')).toBe(seen.size);
  return inorder;
}

function assertHeapInvariant(world: World, mode: 'min' | 'max'): number[] {
  const items = world.arrays.get('main')?.items ?? [];
  const vals = items.map((it) => Number(it.value));
  expect(world.vars.get('size')).toBe(vals.length);
  for (let i = 0; i < vals.length; i++) {
    const l = 2 * i + 1;
    const r = 2 * i + 2;
    if (l < vals.length) {
      if (mode === 'min') expect(vals[i]!).toBeLessThanOrEqual(vals[l]!);
      else expect(vals[i]!).toBeGreaterThanOrEqual(vals[l]!);
    }
    if (r < vals.length) {
      if (mode === 'min') expect(vals[i]!).toBeLessThanOrEqual(vals[r]!);
      else expect(vals[i]!).toBeGreaterThanOrEqual(vals[r]!);
    }
  }
  return vals;
}

function collectTrieWordsAndAssert(world: World): string[] {
  const root = world.links.get(TREE_ANCHOR)?.get('root');
  expect(root).toBe(TRIE_ROOT);
  const seen = new Set<Id>();
  const words: string[] = [];

  function check(id: Id, prefix: string): number {
    expect(seen.has(id)).toBe(false);
    seen.add(id);
    const node = world.nodes.get(id);
    expect(node?.structure).toBe('trie');
    const f = node!.structure === 'trie' ? node!.fields : { char: '', isEndOfWord: false, wordCount: 0 };

    let total = f.isEndOfWord ? 1 : 0;
    if (f.isEndOfWord) words.push(prefix);

    const children = world.links.get(id);
    if (children) {
      const chars = Array.from(children.keys()).sort();
      for (const ch of chars) {
        const cid = children.get(ch)!;
        total += check(cid, prefix + ch);
      }
    }
    expect(f.wordCount).toBe(total);
    // No dead unpruned non-EOW leaves allowed outside root
    if (id !== TRIE_ROOT && !f.isEndOfWord) {
      expect(children?.size ?? 0).toBeGreaterThan(0);
    }
    return total;
  }

  const totalWords = check(TRIE_ROOT, '');
  expect(world.nodes.size).toBe(1 + seen.size);
  expect(world.vars.get('nodeCount')).toBe(seen.size);
  expect(world.vars.get('size')).toBe(totalWords);
  return words;
}

describe('trees registry, anchors, and rewind', () => {
  it('registers all 4 tree structures with unique anchors, valid emitted lines, and clean compaction', () => {
    const all = listTreeStructures();
    expect(all.map((t) => t.meta.id)).toEqual(['bst', 'avl', 'binary-heap', 'trie']);

    for (const def of all) {
      const parsed = parseSourceAnchors(def.source);
      expect(Object.keys(parsed.anchors).length).toBeGreaterThan(0);

      const { engine } = makeTreeEngine(def.meta.id);
      if (def.meta.id === 'trie') {
        applyOp(engine, def, { kind: 'insert', word: 'cat' });
        applyOp(engine, def, { kind: 'insert', word: 'car' });
        applyOp(engine, def, { kind: 'insert', word: 'cat' }); // duplicate
        applyOp(engine, def, { kind: 'search', word: 'ca' });
        applyOp(engine, def, { kind: 'search', word: 'cat' });
        applyOp(engine, def, { kind: 'prefix', word: 'ca' });
        applyOp(engine, def, { kind: 'delete', word: 'car' });
      } else if (def.meta.id === 'binary-heap') {
        applyOp(engine, def, { kind: 'buildHeap', values: [30, 10, 20, 5] });
        applyOp(engine, def, { kind: 'insert', key: 2 });
        applyOp(engine, def, { kind: 'extract' });
        applyOp(engine, def, { kind: 'setMode', heapMode: 'max' });
      } else {
        applyOp(engine, def, { kind: 'insert', key: 30 });
        applyOp(engine, def, { kind: 'insert', key: 10 });
        applyOp(engine, def, { kind: 'insert', key: 20 }); // LR rotation on AVL
        applyOp(engine, def, { kind: 'insert', key: 20 }); // duplicate
        applyOp(engine, def, { kind: 'search', key: 20 });
        applyOp(engine, def, { kind: 'inorder' });
        applyOp(engine, def, { kind: 'preorder' });
        applyOp(engine, def, { kind: 'postorder' });
        applyOp(engine, def, { kind: 'levelorder' });
        applyOp(engine, def, { kind: 'delete', key: 20 });
      }

      for (const ev of engine.trace.events) {
        expect(
          Object.prototype.hasOwnProperty.call(parsed.anchors, ev.line),
          `${def.meta.id} emitted unknown anchor "${ev.line}"`,
        ).toBe(true);
        const text = def.meta.formatNote(ev.note);
        expect(text.length).toBeGreaterThan(0);
        expect(text).not.toBe(ev.note.key);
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
});

describe('BST, AVL, Heap, and Trie correctness & property tests', () => {
  it('handles all BST delete cases (leaf, 1-child left/right, 2-child direct & deep successor, root changes, duplicates)', () => {
    const { engine, def } = makeTreeEngine('bst');
    // Build [50, 30, 70, 20, 40, 60, 80, 65, 35]
    for (const k of [50, 30, 70, 20, 40, 60, 80, 65, 35]) {
      applyOp(engine, def, { kind: 'insert', key: k });
    }
    // Duplicate rejected
    const dupEv = applyOp(engine, def, { kind: 'insert', key: 40 });
    expect(dupEv.at(-1)?.note.key).toBe('duplicate');
    expect(collectBstKeysAndAssert(engine.world, false)).toEqual([20, 30, 35, 40, 50, 60, 65, 70, 80]);

    // Delete leaf (20)
    applyOp(engine, def, { kind: 'delete', key: 20 });
    expect(collectBstKeysAndAssert(engine.world, false)).toEqual([30, 35, 40, 50, 60, 65, 70, 80]);

    // Delete single-left child (40 -> 35)
    applyOp(engine, def, { kind: 'delete', key: 40 });
    expect(collectBstKeysAndAssert(engine.world, false)).toEqual([30, 35, 50, 60, 65, 70, 80]);

    // Delete single-right child (60 -> 65)
    applyOp(engine, def, { kind: 'delete', key: 60 });
    expect(collectBstKeysAndAssert(engine.world, false)).toEqual([30, 35, 50, 65, 70, 80]);

    // Delete root with two children (50 -> successor 65)
    applyOp(engine, def, { kind: 'delete', key: 50 });
    expect(collectBstKeysAndAssert(engine.world, false)).toEqual([30, 35, 65, 70, 80]);

    // Delete remaining to empty root
    for (const k of [65, 70, 30, 35, 80]) {
      applyOp(engine, def, { kind: 'delete', key: k });
    }
    expect(collectBstKeysAndAssert(engine.world, false)).toEqual([]);
  });

  it('triggers AVL LL, RR, LR, and RL rotations as distinct steps', () => {
    // LL: 30, 20, 10
    const ll = makeTreeEngine('avl');
    applyOp(ll.engine, ll.def, { kind: 'insert', key: 30 });
    applyOp(ll.engine, ll.def, { kind: 'insert', key: 20 });
    const llEv = applyOp(ll.engine, ll.def, { kind: 'insert', key: 10 });
    expect(llEv.some((e) => e.note.key === 'rotateLL')).toBe(true);
    expect(collectBstKeysAndAssert(ll.engine.world, true)).toEqual([10, 20, 30]);

    // RR: 10, 20, 30
    const rr = makeTreeEngine('avl');
    applyOp(rr.engine, rr.def, { kind: 'insert', key: 10 });
    applyOp(rr.engine, rr.def, { kind: 'insert', key: 20 });
    const rrEv = applyOp(rr.engine, rr.def, { kind: 'insert', key: 30 });
    expect(rrEv.some((e) => e.note.key === 'rotateRR')).toBe(true);
    expect(collectBstKeysAndAssert(rr.engine.world, true)).toEqual([10, 20, 30]);

    // LR: 30, 10, 20 -> distinct step 1 + step 2
    const lr = makeTreeEngine('avl');
    applyOp(lr.engine, lr.def, { kind: 'insert', key: 30 });
    applyOp(lr.engine, lr.def, { kind: 'insert', key: 10 });
    const lrEv = applyOp(lr.engine, lr.def, { kind: 'insert', key: 20 });
    expect(lrEv.some((e) => e.note.key === 'rotateLR1')).toBe(true);
    expect(lrEv.some((e) => e.note.key === 'rotateLR2')).toBe(true);
    expect(collectBstKeysAndAssert(lr.engine.world, true)).toEqual([10, 20, 30]);

    // RL: 10, 30, 20 -> distinct step 1 + step 2
    const rl = makeTreeEngine('avl');
    applyOp(rl.engine, rl.def, { kind: 'insert', key: 10 });
    applyOp(rl.engine, rl.def, { kind: 'insert', key: 30 });
    const rlEv = applyOp(rl.engine, rl.def, { kind: 'insert', key: 20 });
    expect(rlEv.some((e) => e.note.key === 'rotateRL1')).toBe(true);
    expect(rlEv.some((e) => e.note.key === 'rotateRL2')).toBe(true);
    expect(collectBstKeysAndAssert(rl.engine.world, true)).toEqual([10, 20, 30]);
  });

  it('property test: random BST and AVL insert/delete sequences match reference Set and preserve all invariants', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(
          fc.record({
            op: fc.constantFrom<'insert' | 'delete'>('insert', 'delete'),
            key: fc.integer({ min: -40, max: 40 }),
          }),
          { minLength: 5, maxLength: 60 },
        ),
        async (ops) => {
          for (const id of ['bst', 'avl'] as const) {
            const { engine, def } = makeTreeEngine(id);
            const ref = new Set<number>();
            for (const step of ops) {
              applyOp(engine, def, { kind: step.op, key: step.key });
              if (step.op === 'insert') ref.add(step.key);
              else ref.delete(step.key);

              const actual = collectBstKeysAndAssert(engine.world, id === 'avl');
              const expected = Array.from(ref).sort((a, b) => a - b);
              expect(actual).toEqual(expected);
            }
          }
        },
      ),
      { numRuns: 25 },
    );
  });

  it('property test: Binary Heap min/max insert, extract, and buildHeap match sorted reference', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(fc.integer({ min: -100, max: 100 }), { minLength: 0, maxLength: 40 }),
        fc.constantFrom<'min' | 'max'>('min', 'max'),
        async (values, mode) => {
          const { engine, def } = makeTreeEngine('binary-heap');
          if (mode === 'max') applyOp(engine, def, { kind: 'setMode', heapMode: 'max' });
          applyOp(engine, def, { kind: 'buildHeap', values });
          assertHeapInvariant(engine.world, mode);

          const extracted: number[] = [];
          for (let i = 0; i < values.length; i++) {
            const ev = applyOp(engine, def, { kind: 'extract' });
            const popNote = ev.find((e) => e.note.key === 'extractPop');
            extracted.push(Number(popNote?.note.args['val']));
            assertHeapInvariant(engine.world, mode);
          }

          const expected = [...values].sort((a, b) => (mode === 'min' ? a - b : b - a));
          expect(extracted).toEqual(expected);
        },
      ),
      { numRuns: 25 },
    );
  });

  it('Trie inserts, searches, prefix-queries, and prunes cleanly without orphans', () => {
    const { engine, def } = makeTreeEngine('trie');
    const words = ['cat', 'car', 'cart', 'dog', 'dot', 'dove'];
    for (const w of words) {
      applyOp(engine, def, { kind: 'insert', word: w });
    }
    expect(collectTrieWordsAndAssert(engine.world).sort()).toEqual([...words].sort());

    const dup = applyOp(engine, def, { kind: 'insert', word: 'cat' });
    expect(dup.at(-1)?.note.key).toBe('duplicate');

    const miss = applyOp(engine, def, { kind: 'search', word: 'ca' });
    expect(miss.at(-1)?.note.key).toBe('notFound');

    const pref = applyOp(engine, def, { kind: 'prefix', word: 'ca' });
    expect(pref.at(-1)?.note.args['count']).toBe(3);

    // Delete 'cart': prunes 't' only; 'car' and 'cat' remain intact
    applyOp(engine, def, { kind: 'delete', word: 'cart' });
    expect(collectTrieWordsAndAssert(engine.world).sort()).toEqual(['car', 'cat', 'dog', 'dot', 'dove']);

    // Delete 'car': prunes 'r'; 'cat' remains
    applyOp(engine, def, { kind: 'delete', word: 'car' });
    expect(collectTrieWordsAndAssert(engine.world).sort()).toEqual(['cat', 'dog', 'dot', 'dove']);

    // Delete all remaining words: only root node stays
    for (const w of ['cat', 'dog', 'dot', 'dove']) {
      applyOp(engine, def, { kind: 'delete', word: w });
    }
    expect(collectTrieWordsAndAssert(engine.world)).toEqual([]);
    expect(engine.world.vars.get('nodeCount')).toBe(1);
  });

  it('tidy layout guarantees zero overlap at the same depth on 500-node BST/AVL/Heap trees', () => {
    const rng = createSeededRng(77);
    const xGap = 64;

    const checkNoOverlap = (root: LayoutTreeNode | null) => {
      const laid = computeTidyTreeLayout(root, { xGap, yGap: 82 });
      expect(laid.nodes.length).toBe(MAX_TREE_NODES);
      const byDepth = new Map<number, number[]>();
      for (const n of laid.nodes) {
        let arr = byDepth.get(n.depth);
        if (!arr) {
          arr = [];
          byDepth.set(n.depth, arr);
        }
        arr.push(n.x);
      }
      for (const xs of byDepth.values()) {
        xs.sort((a, b) => a - b);
        for (let i = 1; i < xs.length; i++) {
          expect(xs[i]! - xs[i - 1]!).toBeGreaterThanOrEqual(xGap - 0.01);
        }
      }
    };

    // Complete 500-node heap
    const makeHeap = (i: number): LayoutTreeNode | null => {
      if (i >= MAX_TREE_NODES) return null;
      const children: LayoutTreeNode[] = [];
      const l = makeHeap(2 * i + 1);
      const r = makeHeap(2 * i + 2);
      if (l) children.push({ ...l, side: 'left' });
      if (r) children.push({ ...r, side: 'right' });
      return { id: `h:${i}`, children };
    };
    checkNoOverlap(makeHeap(0));

    // Random 500-node BST
    interface N { id: string; k: number; l: N | null; r: N | null }
    let root: N | null = null;
    for (let i = 0; i < MAX_TREE_NODES; i++) {
      const k = i + rng() * 0.5;
      const node: N = { id: `b:${i}`, k: Math.floor(rng() * 100000) + i * 0.001, l: null, r: null };
      void k;
      if (!root) {
        root = node;
        continue;
      }
      let cur = root;
      while (true) {
        if (node.k < cur.k) {
          if (!cur.l) { cur.l = node; break; }
          cur = cur.l;
        } else {
          if (!cur.r) { cur.r = node; break; }
          cur = cur.r;
        }
      }
    }
    const toLayout = (n: N): LayoutTreeNode => {
      const children: LayoutTreeNode[] = [];
      if (n.l) children.push({ ...toLayout(n.l), side: 'left' });
      if (n.r) children.push({ ...toLayout(n.r), side: 'right' });
      return { id: n.id, children };
    };
    checkNoOverlap(toLayout(root!));
  });
});
