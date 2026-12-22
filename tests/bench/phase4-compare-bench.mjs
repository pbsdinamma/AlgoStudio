import { spawn } from 'node:child_process';
import { chromium } from '@playwright/test';

const PORT = 4185;
const outDir = 'C:/Users/akell/.gemini/antigravity/brain/6dd37b4d-ed50-4ab2-a8f2-3702e15378a4/scratch';
const server = spawn('node', ['tests/e2e/static-server.mjs', String(PORT)], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 900));

const browser = await chromium.launch({ channel: 'chromium', headless: true });
const browserVersion = browser.version();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

await page.goto(`http://127.0.0.1:${PORT}/compare/`, { waitUntil: 'networkidle' });
for (const id of ['bubble-sort', 'selection-sort', 'merge-sort', 'quick-sort']) {
  await page.getByTestId(`compare-status-${id}`).filter({ hasText: 'READY' }).waitFor({ timeout: 20_000 });
}

// Play 4 panels at 1440px (speed 120 ticks/s) and measure real frame rate.
await page.getByTestId('compare-speed-slider').fill('750');
await page.getByTestId('compare-speed-slider').dispatchEvent('input');
await page.getByTestId('compare-play-pause').click();

const fps1440 = await page.evaluate(async () => {
  const frames = [];
  const start = performance.now();
  await new Promise((resolve) => {
    let last = performance.now();
    function tick(now) {
      frames.push(now - last);
      last = now;
      if (now - start >= 2000) {
        resolve(undefined);
        return;
      }
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  });
  const usable = frames.slice(1);
  const elapsedMs = usable.reduce((a, b) => a + b, 0);
  const sorted = [...usable].sort((a, b) => a - b);
  return {
    frameCount: usable.length,
    elapsedMs: Number(elapsedMs.toFixed(1)),
    fps: Number(((usable.length / Math.max(1, elapsedMs)) * 1000).toFixed(1)),
    avgFrameMs: Number((elapsedMs / Math.max(1, usable.length)).toFixed(2)),
    p95FrameMs: Number((sorted[Math.floor(sorted.length * 0.95)] ?? 0).toFixed(2)),
    maxFrameMs: Number((sorted[sorted.length - 1] ?? 0).toFixed(2)),
  };
});

await page.getByTestId('compare-play-pause').click();
await page.screenshot({ path: `${outDir}/p4-compare-1440.png` });

// Run real benchmark and capture bottom benchmark table.
await page.getByTestId('btn-run-benchmark').click();
await page.getByTestId('bench-row-bubble-sort').waitFor({ timeout: 20_000 });
await page.getByTestId('bench-row-quick-sort').waitFor({ timeout: 20_000 });
await page.getByTestId('benchmark-panel').scrollIntoViewIfNeeded();
await page.waitForTimeout(200);
await page.screenshot({ path: `${outDir}/p4-compare-bench.png` });

// Mobile 360px screenshot.
await page.setViewportSize({ width: 360, height: 740 });
await page.evaluate(() => {
  const main = document.getElementById('main-content');
  if (main) main.scrollTop = 0;
});
await page.waitForTimeout(200);
await page.screenshot({ path: `${outDir}/p4-compare-360.png` });

await browser.close();
server.kill();

console.log(JSON.stringify({ browserVersion, fps1440 }, null, 2));
