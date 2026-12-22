import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from '@playwright/test';

const pnpmDir = path.resolve(process.cwd(), 'node_modules/.pnpm');
const rolldownDir = fs.readdirSync(pnpmDir).find((d) => d.startsWith('rolldown@'));
if (!rolldownDir) throw new Error('rolldown not found');
const { rolldown } = await import(
  `file://${path.resolve(pnpmDir, rolldownDir, 'node_modules/rolldown/dist/index.mjs').replace(/\\/g, '/')}`
);

const entryFile = path.resolve(process.cwd(), 'tests/bench/.tmp-graph-entry.ts');
fs.writeFileSync(
  entryFile,
  `import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { EngineController, PlayerController, createWorld } from '@/core';
import { buildRandomGraph } from '@/algorithms/graphs/presets';
import { runDijkstra, createDijkstraInitialWorld } from '@/algorithms/graphs/dijkstra/run';
import { GraphCanvas } from '@/renderers/graph/GraphCanvas';

declare global {
  interface Window {
    __graphBench?: {
      startPlay: () => void;
      stopPlay: () => void;
      nodeCenter: (id: string) => { x: number; y: number } | null;
      getEventsCount: () => number;
      getCursor: () => number;
    };
  }
}

const built = buildRandomGraph(150, 900, true, 42);
const engine = new EngineController(createWorld());
const input = { graph: built.graph, startId: built.startId, targetId: built.targetId };
engine.resetTrace(createDijkstraInitialWorld(input), 'generating', 3000);
const events = Array.from(runDijkstra(input));
engine.appendChunk(events);
engine.setRecordingStatus('complete');

const player = new PlayerController(
  engine,
  {
    requestFrame: (cb) => window.requestAnimationFrame(cb),
    cancelFrame: (id) => window.cancelAnimationFrame(id),
  },
  120,
);

function App() {
  const [positions, setPositions] = useState(built.positions);

  useEffect(() => {
    window.__graphBench = {
      startPlay: () => player.play(),
      stopPlay: () => player.pause(),
      nodeCenter: (id: string) => {
        const el = document.querySelector(\`[data-node-id="\${id}"]\`);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      },
      getEventsCount: () => events.length,
      getCursor: () => engine.trace.cursor,
    };
  }, []);

  return React.createElement(GraphCanvas, {
    engine,
    nodes: built.graph.nodes,
    edges: built.graph.edges,
    directed: built.graph.directed,
    positions,
    mode: 'select',
    selectedNodeId: null,
    selectedEdgeId: null,
    connectFromId: null,
    startId: built.startId,
    targetId: built.targetId,
    showWeights: false,
    onAddNodeAt: () => undefined,
    onSelectNode: () => undefined,
    onSelectEdge: () => undefined,
    onConnectNodeClick: () => undefined,
    onDeleteNode: () => undefined,
    onDeleteEdge: () => undefined,
    onMoveNodeStart: () => undefined,
    onMoveNodeDrag: (id, x, y) => {
      setPositions((prev) => ({ ...prev, [id]: { x, y } }));
    },
    onMoveNodeEnd: (id, x, y) => {
      setPositions((prev) => ({ ...prev, [id]: { x, y } }));
    },
    onMoveNodeKeyboard: () => undefined,
  });
}

const root = document.getElementById('root');
if (root) createRoot(root).render(React.createElement(App));
`,
);

let jsCode = '';
try {
  const bundle = await rolldown({
    input: entryFile,
    platform: 'browser',
    resolve: {
      alias: { '@': path.resolve(process.cwd(), 'src') },
      extensions: ['.ts', '.tsx', '.js', '.jsx'],
    },
    transform: {
      jsx: { runtime: 'automatic' },
      define: { 'process.env.NODE_ENV': '"production"' },
    },
  });
  const { output } = await bundle.generate({ format: 'iife', codeSplitting: false });
  jsCode = output[0].code;
  await bundle.close();
} finally {
  fs.rmSync(entryFile, { force: true });
}

const html = `<!doctype html><html data-theme="dark"><head><meta charset="utf-8"><style>
:root{--bg:#0e0f11;--panel:#15171a;--text:#e8e6e1;--text-muted:#8a8f98;--primary:#e8e6e1;--primary-fg:#0e0f11;--border:#262a30;--border-strong:#343942;--focus-ring:#e8e6e1;--state-compare:#f5b83d;--state-compare-bg:#261e10;--state-swap:#ff6b57;--state-swap-bg:#291614;--state-swap-fg:#0e0f11;--state-visited:#5b9dff;--state-visited-bg:#141f2e;--state-done:#4fd1a1;--state-done-bg:#13261f;--pattern-ink:rgba(14,15,17,0.32);}
body{margin:0;background:var(--bg);color:var(--text);font-family:monospace;}
#root{width:100vw;height:100vh;display:flex;flex-direction:column;}
svg{width:100%;height:100%;}
</style></head><body><div id="root"></div><script>${jsCode}</script></body></html>`;

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(html);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const { port } = server.address();

const browser = await chromium.launch({ channel: 'chromium' });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto(`http://127.0.0.1:${port}/`);
await page.waitForFunction(() => Boolean(window.__graphBench));

const eventsCount = await page.evaluate(() => window.__graphBench.getEventsCount());

function stats(deltas) {
  const sorted = [...deltas].sort((a, b) => a - b);
  const total = deltas.reduce((s, x) => s + x, 0);
  return {
    frames: deltas.length,
    totalMs: Number(total.toFixed(1)),
    fps: Number(((deltas.length / total) * 1000).toFixed(1)),
    avgMs: Number((total / deltas.length).toFixed(2)),
    p95Ms: Number((sorted[Math.floor(sorted.length * 0.95)] ?? 0).toFixed(2)),
    maxMs: Number((sorted[sorted.length - 1] ?? 0).toFixed(2)),
  };
}

// 1. Playing Dijkstra (150 nodes, 900 directed edges, 120 steps/s)
const playResult = await page.evaluate(async () => {
  window.__graphBench.startPlay();
  const deltas = [];
  await new Promise((resolve) => {
    let last = performance.now();
    const start = last;
    function tick(now) {
      deltas.push(now - last);
      last = now;
      if (now - start >= 2000) resolve();
      else requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  });
  window.__graphBench.stopPlay();
  return { deltas: deltas.slice(1), cursorAfter: window.__graphBench.getCursor() };
});

// 2. Dragging a node continuously (150 nodes, 900 directed edges)
const center = await page.evaluate(() => window.__graphBench.nodeCenter('n:A'));
await page.mouse.move(center.x, center.y);
await page.mouse.down();

const dragMeasurePromise = page.evaluate(async () => {
  const deltas = [];
  await new Promise((resolve) => {
    let last = performance.now();
    const start = last;
    function tick(now) {
      deltas.push(now - last);
      last = now;
      if (now - start >= 1800) resolve();
      else requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  });
  return deltas.slice(1);
});

for (let i = 0; i < 90; i++) {
  const tx = center.x + Math.sin(i * 0.14) * 180;
  const ty = center.y + Math.cos(i * 0.1) * 120;
  await page.mouse.move(tx, ty);
  await page.waitForTimeout(16);
}
await page.mouse.up();
const dragDeltas = await dragMeasurePromise;

console.log(
  JSON.stringify(
    {
      nodes: 150,
      edges: 900,
      events: eventsCount,
      cursorAfterPlay: playResult.cursorAfter,
      play: stats(playResult.deltas),
      drag: stats(dragDeltas),
    },
    null,
    2,
  ),
);

await browser.close();
server.close();
