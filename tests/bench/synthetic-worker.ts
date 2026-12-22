import {
  applyOp,
  createWorld,
  type ExecEvent,
  type FrontierData,
  type Item,
  type MarkFlag,
  type NodeData,
  type Op,
  type TableData,
  type World,
} from '../../src/core';

export type BenchScenario = 'sorting' | 'mixed';

export interface BenchWorkerRequest {
  readonly cmd: 'record';
  readonly scenario: BenchScenario;
  readonly eventCount: number;
  readonly chunkSize: number;
}

const FLAGS: readonly MarkFlag[] = ['compare', 'swap', 'visited', 'done', 'active', 'frontier'];

function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s;
  };
}

export function buildInitialWorld(scenario: BenchScenario): World {
  const items: Item[] = [];
  for (let i = 0; i < 2000; i++) {
    items.push({ id: `i${i}`, value: (i * 73 + 19) % 2000 });
  }

  if (scenario === 'sorting') {
    return createWorld({
      arrays: [{ id: 'main', label: 'Array', role: 'main', items }],
      vars: { i: 0, j: 0, pivot: 0, low: 0, high: 1999 },
    });
  }

  const nodes: NodeData[] = [];
  for (let i = 0; i < 150; i++) {
    nodes.push({
      id: `g:${i}`,
      structure: 'graph',
      fields: {
        label: `N${i}`,
        dist: i === 0 ? 0 : null,
        pred: null,
        inDegree: 2,
        discovered: null,
        finished: null,
        component: null,
      },
    });
  }

  const edges = [];
  for (let i = 0; i < 300; i++) {
    const from = i % 150;
    const to = (i * 7 + 13) % 150;
    edges.push({
      id: `e:${i}`,
      from: `g:${from}`,
      to: `g:${to === from ? (from + 1) % 150 : to}`,
      weight: (i % 20) + 1,
      directed: true,
    });
  }

  const cells: (number | null)[][] = [];
  const rowLabels: string[] = [];
  const colLabels: string[] = [];
  for (let r = 0; r < 40; r++) {
    rowLabels.push(String(r));
    colLabels.push(String(r));
    const row: (number | null)[] = [];
    for (let c = 0; c < 40; c++) {
      row.push(r === 0 || c === 0 ? 0 : null);
    }
    cells.push(row);
  }

  const table: TableData = {
    id: 'dp',
    label: 'DP 40x40',
    rows: 40,
    cols: 40,
    rowLabels,
    colLabels,
    cells,
  };

  const frontier: FrontierData = {
    id: 'pq',
    kind: 'pq',
    label: 'Priority Queue',
    items: [],
  };

  return createWorld({
    arrays: [{ id: 'main', label: 'Array', role: 'main', items }],
    nodes,
    edges,
    frontiers: [frontier],
    tables: [table],
    vars: { i: 0, j: 0, relaxations: 0, depth: 0 },
  });
}

function generateEvents(scenario: BenchScenario, count: number): {
  events: ExecEvent[];
  recordMs: number;
  counts: Record<string, number>;
} {
  const world = buildInitialWorld(scenario);
  const rng = createRng(0x5eed1234);
  const events: ExecEvent[] = new Array<ExecEvent>(count);
  const counts: Record<string, number> = {};
  const bump = (t: string) => {
    counts[t] = (counts[t] ?? 0) + 1;
  };

  let varI = 0;
  let frameSeq = 0;
  let pqSeq = 0;

  const t0 = performance.now();

  for (let k = 0; k < count; k++) {
    const r = rng();
    const bucket = r % 100;
    const ops: Op[] = [];
    let line = 'step';
    let noteKey = 'step';
    let args: Record<string, number | string | boolean | null> = {};

    if (scenario === 'sorting') {
      if (bucket < 45) {
        const a = r % 2000;
        const b = (a + 1 + (r % 5)) % 2000;
        ops.push({ t: 'compare', a: { arr: 'main', i: a }, b: { arr: 'main', i: b }, result: -1 });
        line = 'compare';
        noteKey = 'cmp';
        args = { i: a, j: b };
        if (k % 4 === 0) {
          const prev = world.marks.get(`s:main:${a}`)?.has('compare') ?? false;
          ops.push({ t: 'mark', target: { kind: 'slot', arr: 'main', i: a }, flag: 'compare', prev, next: !prev });
        }
      } else if (bucket < 70) {
        const a = r % 2000;
        const b = (a + 1) % 2000;
        ops.push({ t: 'arr.swap', arr: 'main', i: a, j: b });
        line = 'swap';
        noteKey = 'swap';
        args = { i: a, j: b };
      } else if (bucket < 86) {
        const idx = r % 2000;
        const prev = world.arrays.get('main')?.items[idx]?.value ?? 0;
        const next = (r >>> 4) % 2000;
        ops.push({ t: 'arr.write', arr: 'main', i: idx, prev, next });
        line = 'write';
        noteKey = 'write';
        args = { i: idx, v: next };
      } else if (bucket < 94) {
        const idx = r % 2000;
        const flag = FLAGS[r % FLAGS.length] ?? 'active';
        const prev = world.marks.get(`s:main:${idx}`)?.has(flag) ?? false;
        ops.push({ t: 'mark', target: { kind: 'slot', arr: 'main', i: idx }, flag, prev, next: !prev });
        line = 'mark';
        noteKey = 'mark';
        args = { i: idx, flag };
      } else {
        const nextI = varI + 1;
        ops.push({
          t: 'var',
          name: 'i',
          prev: { present: true, value: varI },
          next: { present: true, value: nextI },
        });
        varI = nextI;
        line = 'loop';
        noteKey = 'loop';
        args = { i: nextI };
      }
    } else {
      // Realistic mixed workload across all primary op types.
      if (bucket < 35) {
        const a = r % 2000;
        const b = (a + 1 + (r % 5)) % 2000;
        ops.push({ t: 'compare', a: { arr: 'main', i: a }, b: { arr: 'main', i: b }, result: -1 });
        line = 'compare';
        noteKey = 'cmp';
        args = { i: a, j: b };
        if (k % 4 === 0) {
          const prev = world.marks.get(`s:main:${a}`)?.has('compare') ?? false;
          ops.push({ t: 'mark', target: { kind: 'slot', arr: 'main', i: a }, flag: 'compare', prev, next: !prev });
        }
      } else if (bucket < 55) {
        const a = r % 2000;
        const b = (a + 1) % 2000;
        ops.push({ t: 'arr.swap', arr: 'main', i: a, j: b });
        line = 'swap';
        noteKey = 'swap';
        args = { i: a, j: b };
      } else if (bucket < 70) {
        const idx = r % 2000;
        const prev = world.arrays.get('main')?.items[idx]?.value ?? 0;
        const next = (r >>> 4) % 2000;
        ops.push({ t: 'arr.write', arr: 'main', i: idx, prev, next });
        line = 'write';
        noteKey = 'write';
        args = { i: idx, v: next };
      } else if (bucket < 80) {
        const edgeIdx = r % 300;
        const flag = FLAGS[r % FLAGS.length] ?? 'relaxing';
        const prev = world.marks.get(`e:e:${edgeIdx}`)?.has(flag) ?? false;
        ops.push({ t: 'mark', target: { kind: 'edge', id: `e:${edgeIdx}` }, flag, prev, next: !prev });
        line = 'mark';
        noteKey = 'mark';
        args = { edge: edgeIdx, flag };
      } else if (bucket < 86) {
        const nextI = varI + 1;
        ops.push({
          t: 'var',
          name: 'i',
          prev: { present: true, value: varI },
          next: { present: true, value: nextI },
        });
        varI = nextI;
        line = 'loop';
        noteKey = 'loop';
        args = { i: nextI };
      } else if (bucket < 91) {
        const nid = `g:${r % 150}`;
        const node = world.nodes.get(nid);
        const prevDist = node?.structure === 'graph' ? node.fields.dist : null;
        const nextDist = (r >>> 5) % 100;
        ops.push({
          t: 'node.patch',
          structure: 'graph',
          node: nid,
          key: 'dist',
          prev: prevDist,
          next: nextDist,
        });
        line = 'relax';
        noteKey = 'relax';
        args = { n: nid, dist: nextDist };
      } else if (bucket < 95) {
        const pq = world.frontiers.get('pq');
        if (pq && pq.items.length >= 16) {
          const item = pq.items[0];
          if (item) {
            ops.push({ t: 'frontier.remove', frontier: 'pq', index: 0, item: { ...item } });
          }
        } else {
          pqSeq += 1;
          ops.push({
            t: 'frontier.insert',
            frontier: 'pq',
            index: 0,
            item: { id: `pq:${pqSeq}`, value: `g:${r % 150}`, priority: r % 100 },
          });
        }
        line = 'pq';
        noteKey = 'pq';
        args = { seq: pqSeq };
      } else if (bucket < 98) {
        const row = 1 + (r % 39);
        const col = 1 + ((r >>> 6) % 39);
        const prev = world.tables.get('dp')?.cells[row]?.[col] ?? null;
        const next = (r >>> 3) % 500;
        ops.push({
          t: 'cell',
          table: 'dp',
          r: row,
          c: col,
          prev,
          next,
          deps: [
            [row - 1, col],
            [row, col - 1],
          ],
        });
        line = 'dp';
        noteKey = 'dp';
        args = { r: row, c: col, v: next };
      } else {
        if (world.frames.length >= 12) {
          const top = world.frames[world.frames.length - 1];
          if (top) {
            ops.push({
              t: 'frame.pop',
              frame: { id: top.id, label: top.label, args: { ...top.args } },
            });
          }
        } else {
          frameSeq += 1;
          ops.push({
            t: 'frame.push',
            frame: { id: `f:${frameSeq}`, label: 'step', args: { depth: world.frames.length } },
          });
        }
        line = 'frame';
        noteKey = 'frame';
        args = { depth: world.frames.length };
      }
    }

    for (const op of ops) {
      applyOp(world, op);
      bump(op.t);
    }

    events[k] = {
      line,
      note: { key: noteKey, args },
      ops,
    };
  }

  const recordMs = performance.now() - t0;
  return { events, recordMs, counts };
}

self.onmessage = (ev: MessageEvent<BenchWorkerRequest>) => {
  const { scenario, eventCount, chunkSize } = ev.data;
  const { events, recordMs, counts } = generateEvents(scenario, eventCount);

  const transferStart = performance.now();
  let chunkCount = 0;
  for (let offset = 0; offset < events.length; offset += chunkSize) {
    const chunk = events.slice(offset, offset + chunkSize);
    chunkCount += 1;
    self.postMessage({
      type: 'chunk',
      chunkIndex: chunkCount - 1,
      sentAt: performance.now(),
      events: chunk,
    });
  }
  const workerPostMs = performance.now() - transferStart;

  self.postMessage({
    type: 'done',
    recordMs,
    workerPostMs,
    chunkCount,
    eventCount: events.length,
    counts,
  });
};
