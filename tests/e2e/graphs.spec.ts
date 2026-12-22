import { expect, test } from '@playwright/test';

test.describe('Phase 6 graphs (editor, BFS, DFS, Dijkstra)', () => {
  test('Dijkstra runs weighted diamond, highlights path, rejects negative edge preset, and keeps trace on keyboard node move', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.goto('/graphs/dijkstra');
    await expect(page.getByTestId('graph-canvas')).toBeVisible();
    await expect(page.getByTestId('recording-status')).toHaveText('TRACE READY');

    // Step to end via tape keyboard End key
    const tape = page.getByTestId('execution-tape');
    await tape.focus();
    await tape.press('End');
    await expect(page.getByTestId('narration-line')).toContainText(/Shortest path/i);
    await expect(page.getByTestId('narration-line')).toContainText('A → C → B → D → E → F');
    await expect(page.getByTestId('narration-line')).toContainText('12');
    const beforeStep = await page.getByTestId('tape-step-pill').textContent();

    // Moving node via keyboard ArrowRight NEVER invalidates the active trace!
    const nodeA = page.locator('[data-node-id="n:A"]');
    const beforeTransform = await nodeA.getAttribute('transform');
    await nodeA.focus();
    await nodeA.press('Shift+ArrowRight');
    const afterTransform = await nodeA.getAttribute('transform');
    expect(afterTransform).not.toBe(beforeTransform);
    await expect(page.getByTestId('trace-invalidated-banner')).not.toBeVisible();
    expect(await page.getByTestId('tape-step-pill').textContent()).toBe(beforeStep);

    // Adding a node DOES invalidate the trace
    await page.getByTestId('btn-quick-add-node').click();
    await expect(page.getByTestId('trace-invalidated-banner')).toBeVisible();

    // Undo restores trace? No, undo restores topology and keeps invalidated notice until Run
    await page.getByTestId('btn-graph-undo').click();
    await page.getByTestId('btn-graph-run').click();
    await expect(page.getByTestId('recording-status')).toHaveText('TRACE READY');

    // Negative weight preset is rejected explicitly
    await page.getByTestId('graph-preset-select').selectOption('negative-weight');
    await expect(page.getByTestId('recording-status')).toHaveText('ERROR');
    await expect(page.getByTestId('recording-error')).toContainText(/negative/i);

    expect(errors).toEqual([]);
  });

  test('BFS and DFS render frontiers/frames and adapt cleanly at 360px mobile width', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.goto('/graphs/bfs');
    await expect(page.getByTestId('recording-status')).toHaveText('TRACE READY');
    await expect(page.getByTestId('frontier-queue')).toBeVisible();
    await expect(page.getByTestId('frontier-order')).toBeVisible();

    await page.goto('/graphs/dfs');
    await expect(page.getByTestId('recording-status')).toHaveText('TRACE READY');
    await expect(page.getByTestId('frontier-stack')).toBeVisible();
    await expect(page.getByTestId('dfs-frames')).toBeVisible();

    await page.setViewportSize({ width: 360, height: 740 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    expect(overflow).toBe(false);

    // Light theme toggle
    await page.getByTestId('theme-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    expect(errors).toEqual([]);
  });
});
