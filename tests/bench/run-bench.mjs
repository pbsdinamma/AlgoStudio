import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from '@playwright/test';
// Use rolldown bundled via vite/vitest in pnpm's node_modules.
const rolldownDir = fs
  .readdirSync(path.resolve(process.cwd(), 'node_modules/.pnpm'))
  .find((d) => d.startsWith('rolldown@'));
if (!rolldownDir) {
  throw new Error('rolldown not found in node_modules/.pnpm');
}
const { rolldown } = await import(
  `file://${path.resolve(process.cwd(), 'node_modules/.pnpm', rolldownDir, 'node_modules/rolldown/dist/index.mjs').replace(/\\/g, '/')}`
);

const outDir = path.resolve(process.cwd(), 'tests/bench/dist');
fs.mkdirSync(outDir, { recursive: true });

for (const [entry, outfile] of [
  ['tests/bench/synthetic-worker.ts', 'synthetic-worker.js'],
  ['tests/bench/bench-main.ts', 'bench-main.js'],
]) {
  const bundle = await rolldown({
    input: path.resolve(process.cwd(), entry),
    platform: 'browser',
  });
  await bundle.write({
    file: path.join(outDir, outfile),
    format: 'es',
  });
  await bundle.close();
}

fs.writeFileSync(
  path.join(outDir, 'index.html'),
  '<!doctype html><html><head><meta charset="utf-8"><title>AlgoStudio 200k Bench</title></head><body><script type="module" src="./bench-main.js"></script></body></html>',
);

const server = http.createServer((req, res) => {
  const urlPath = (req.url ?? '/').split('?')[0] ?? '/';
  const fileName = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
  const filePath = path.join(outDir, fileName);
  if (!fs.existsSync(filePath)) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }
  const ext = path.extname(filePath);
  const mime = ext === '.js' ? 'text/javascript; charset=utf-8' : 'text/html; charset=utf-8';
  res.writeHead(200, { 'Content-Type': mime });
  fs.createReadStream(filePath).pipe(res);
});

await new Promise((resolve) => server.listen(4179, '127.0.0.1', resolve));

const browser = await chromium.launch({ channel: 'chromium', headless: true });
const browserVersion = browser.version();
const results = [];

for (const scenario of ['sorting', 'mixed']) {
  const context = await browser.newContext();
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);

  await page.goto('http://127.0.0.1:4179/', { waitUntil: 'load' });
  await cdp.send('HeapProfiler.collectGarbage');
  const baseHeap = await cdp.send('Runtime.getHeapUsage');

  const loaded = await page.evaluate(async (s) => {
    return await window.__runBench(s);
  }, scenario);

  await cdp.send('HeapProfiler.collectGarbage');
  const afterTraceHeap = await cdp.send('Runtime.getHeapUsage');

  const cpStats = await page.evaluate(() => window.__benchState.buildCheckpoints());
  await cdp.send('HeapProfiler.collectGarbage');
  const afterCpHeap = await cdp.send('Runtime.getHeapUsage');

  const seekStats = await page.evaluate(() => window.__benchState.runSeeks());

  const traceHeapBytes = afterTraceHeap.usedSize - baseHeap.usedSize;
  const checkpointHeapBytes = afterCpHeap.usedSize - afterTraceHeap.usedSize;
  const totalHeapBytes = afterCpHeap.usedSize - baseHeap.usedSize;

  results.push({
    browserVersion,
    scenario,
    eventCount: loaded.eventCount,
    chunkSize: loaded.chunkSize,
    chunkCount: loaded.chunkCount,
    opCounts: loaded.opCounts,
    recordMs: loaded.recordMs,
    workerPostMs: loaded.workerPostMs,
    transferWallMs: loaded.transferWallMs,
    ingestMs: loaded.ingestMs,
    maxChunkIngestMs: loaded.maxChunkIngestMs,
    baseHeapMB: Number((baseHeap.usedSize / (1024 * 1024)).toFixed(2)),
    traceHeapMB: Number((traceHeapBytes / (1024 * 1024)).toFixed(2)),
    bytesPerEvent: Math.round(traceHeapBytes / loaded.eventCount),
    checkpointCount: cpStats.checkpointCount,
    checkpointInterval: cpStats.checkpointInterval,
    checkpointBuildMs: cpStats.checkpointBuildMs,
    checkpointHeapMB: Number((checkpointHeapBytes / (1024 * 1024)).toFixed(2)),
    kbPerCheckpoint: Number((checkpointHeapBytes / Math.max(1, cpStats.checkpointCount - 1) / 1024).toFixed(1)),
    totalHeapMB: Number((totalHeapBytes / (1024 * 1024)).toFixed(2)),
    typicalSeeksMs: seekStats.typicalSeeksMs,
    worstSeeksMs: seekStats.worstSeeksMs,
  });

  await context.close();
}

await browser.close();
server.close();
fs.rmSync(outDir, { recursive: true, force: true });

console.log(JSON.stringify({ browserVersion, results }, null, 2));
