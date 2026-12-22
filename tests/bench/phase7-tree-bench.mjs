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

const entryFile = path.resolve(process.cwd(), 'tests/bench/.tmp-tree-entry.ts');
fs.writeFileSync(
  entryFile,
  `import React, { useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { EngineController, PlayerController, createWorld } from '@/core';
import { createBinaryHeapInitialWorld, runBinaryHeapOperation } from '@/algorithms/trees/binary-heap/run';
import { TreeCanvas } from '@/renderers/tree/TreeCanvas';

declare global {
  interface Window {
    __treeBench?: {
      startPlay: () => void;
      stopPlay: () => void;
      seekBench: () => { min: number; median: number; max: number; samples: number };
      getEventsCount: () => number;
    };
  }
}

const values = Array.from({ length: 500 }, (_, i) => ((i * 73) % 997) - 400);
const engine = new EngineController(createWorld());
const base = createBinaryHeapInitialWorld();
engine.resetTrace(base, 'generating', 3000);
const events = runBinaryHeapOperation(base, { kind: 'buildHeap', values });
engine.appendChunk(events);
engine.setRecordingStatus('complete');

const player = new PlayerController(
  engine,
  {
    requestFrame: (cb) => window.requestAnimationFrame(cb),
    cancelFrame: (id) => window.cancelAnimationFrame(id),
  },
  60,
);

function App() {
  useEffect(() => {
    window.__treeBench = {
      startPlay: () => player.play(),
      stopPlay: () => player.pause(),
      getEventsCount: () => events.length,
      seekBench: () => {
        const times: number[] = [];
        const targets = [events.length, 0, Math.floor(events.length * 0.75), Math.floor(events.length * 0.25), events.length, 10];
        for (let r = 0; r < 4; r++) {
          for (const t of targets) {
            const s = performance.now();
            engine.seek(t);
            times.push(performance.now() - s);
          }
        }
        times.sort((a, b) => a - b);
        return {
          samples: times.length,
          min: Number((times[0] ?? 0).toFixed(2)),
          median: Number((times[Math.floor(times.length / 2)] ?? 0).toFixed(2)),
          max: Number((times[times.length - 1] ?? 0).toFixed(2)),
        };
      },
    };
  }, []);

  return React.createElement(TreeCanvas, { engine, kind: 'binary-heap' });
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
:root{--bg:#0e0f11;--panel:#15171a;--text:#e8e6e1;--text-muted:#8a8f98;--primary:#e8e6e1;--primary-fg:#0e0f11;--border:#262a30;--border-strong:#343942;--focus-ring:#e8e6e1;--state-compare:#f5b83d;--state-compare-bg:#261e10;--state-swap:#ff6b57;--state-swap-bg:#291614;--state-visited:#5b9dff;--state-visited-bg:#141f2e;--state-done:#4fd1a1;--state-done-bg:#13261f;--state-error:#ff6b57;--state-error-bg:#291614;--pattern-ink:rgba(14,15,17,0.32);}
body{margin:0;background:var(--bg);color:var(--text);font-family:monospace;}
#root{width:100vw;height:100vh;display:flex;flex-direction:column;}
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
await page.waitForFunction(() => Boolean(window.__treeBench));

const eventsCount = await page.evaluate(() => window.__treeBench.getEventsCount());
const seekStats = await page.evaluate(() => window.__treeBench.seekBench());

const deltas = await page.evaluate(async () => {
  window.__treeBench.startPlay();
  const ds = [];
  await new Promise((resolve) => {
    let last = performance.now();
    const start = last;
    function tick(now) {
      ds.push(now - last);
      last = now;
      if (now - start >= 2000) resolve();
      else requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  });
  window.__treeBench.stopPlay();
  return ds.slice(1);
});

const sorted = [...deltas].sort((a, b) => a - b);
const total = deltas.reduce((s, x) => s + x, 0);
console.log(
  JSON.stringify(
    {
      nodes: 500,
      events: eventsCount,
      fps: Number(((deltas.length / total) * 1000).toFixed(1)),
      avgMs: Number((total / deltas.length).toFixed(2)),
      p95Ms: Number((sorted[Math.floor(sorted.length * 0.95)] ?? 0).toFixed(2)),
      maxMs: Number((sorted[sorted.length - 1] ?? 0).toFixed(2)),
      seekMs: seekStats,
    },
    null,
    2,
  ),
);

await browser.close();
server.close();
