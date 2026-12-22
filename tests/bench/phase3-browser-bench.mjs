import { spawn } from 'node:child_process';
import { chromium } from '@playwright/test';

const PORT = 4181;
const server = spawn('node', ['tests/e2e/static-server.mjs', String(PORT)], {
  stdio: 'ignore',
});

await new Promise((r) => setTimeout(r, 900));

const browser = await chromium.launch({ channel: 'chromium', headless: true });
const browserVersion = browser.version();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

// 1. Measure real FPS with 2,000 bars playing Merge Sort at 2,000 steps/s.
await page.goto(`http://127.0.0.1:${PORT}/sorting/merge/`, { waitUntil: 'networkidle' });
await page.getByTestId('input-size').fill('2000');
await page.getByTestId('btn-apply-input').click();
await page.getByTestId('recording-status').filter({ hasText: 'TRACE READY' }).waitFor({ timeout: 25_000 });

// Set speed slider to max (2,000 steps/s).
await page.getByTestId('speed-slider').fill('1000');
await page.getByTestId('speed-slider').dispatchEvent('input');
await page.getByTestId('btn-play-pause').click();

const fpsResult = await page.evaluate(async () => {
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
  const avgFrameMs = elapsedMs / Math.max(1, usable.length);
  const sorted = [...usable].sort((a, b) => a - b);
  return {
    frameCount: usable.length,
    elapsedMs: Number(elapsedMs.toFixed(1)),
    fps: Number(((usable.length / Math.max(1, elapsedMs)) * 1000).toFixed(1)),
    avgFrameMs: Number(avgFrameMs.toFixed(2)),
    p95FrameMs: Number((sorted[Math.floor(sorted.length * 0.95)] ?? 0).toFixed(2)),
    maxFrameMs: Number((sorted[sorted.length - 1] ?? 0).toFixed(2)),
  };
});

await page.getByTestId('btn-play-pause').click();

// 2. Measure seek latency on Bubble Sort reversed n = 400 (~160,400 events)
await page.goto(`http://127.0.0.1:${PORT}/sorting/bubble/`, { waitUntil: 'networkidle' });
await page.getByTestId('input-preset').selectOption('reversed');
await page.getByTestId('input-size').fill('400');
await page.getByTestId('btn-apply-input').click();
await page.getByTestId('recording-status').filter({ hasText: 'TRACE READY' }).waitFor({ timeout: 30_000 });

const bubbleInfo = await page.getByTestId('tape-step-pill').innerText();
const bubbleSeeks = await measureTapeSeeks(page);

// 3. Measure seek latency on Quick Sort last-pivot reversed n = 2,000 (200,000 events truncated!)
await page.goto(`http://127.0.0.1:${PORT}/sorting/quick/`, { waitUntil: 'networkidle' });
await page.getByTestId('input-preset').selectOption('reversed');
await page.getByTestId('input-pivot').selectOption('last');
await page.getByTestId('input-size').fill('2000');
await page.getByTestId('btn-apply-input').click();
await page.getByTestId('recording-status').filter({ hasText: 'TRUNCATED' }).waitFor({ timeout: 30_000 });

const quickInfo = await page.getByTestId('tape-step-pill').innerText();
const quickSeeks = await measureTapeSeeks(page);

await browser.close();
server.kill();

console.log(
  JSON.stringify(
    {
      browserVersion,
      merge2000Fps: fpsResult,
      bubble400Reversed: { tape: bubbleInfo, seekMs: bubbleSeeks },
      quick2000Truncated: { tape: quickInfo, seekMs: quickSeeks },
    },
    null,
    2,
  ),
);

async function measureTapeSeeks(p) {
  const tape = p.getByTestId('execution-tape');
  const box = await tape.boundingBox();
  if (!box) throw new Error('No tape bounding box');
  const fractions = [0.99, 0.01, 0.5, 0.85, 0.25, 0.72, 0.12, 0.96];
  const times = [];
  for (const f of fractions) {
    const x = box.x + box.width * f;
    const y = box.y + box.height / 2;
    const dt = await p.evaluate(
      async ({ cx, cy }) => {
        const el = document.querySelector('[data-testid="execution-tape"]');
        const t0 = performance.now();
        el.dispatchEvent(new PointerEvent('pointerdown', { clientX: cx, clientY: cy, bubbles: true }));
        el.dispatchEvent(new PointerEvent('pointerup', { clientX: cx, clientY: cy, bubbles: true }));
        await new Promise((r) => requestAnimationFrame(r));
        return performance.now() - t0;
      },
      { cx: x, cy: y },
    );
    times.push(Number(dt.toFixed(2)));
  }
  const sorted = [...times].sort((a, b) => a - b);
  return {
    samples: times,
    min: sorted[0],
    median: sorted[Math.floor(sorted.length / 2)],
    max: sorted[sorted.length - 1],
  };
}
