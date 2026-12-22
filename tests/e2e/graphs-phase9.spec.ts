import { expect, test } from '@playwright/test';

test.describe('Phase 9 graph algorithms', () => {
  test('Bellman-Ford handles negative edges and detects reachable negative cycles', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.goto('/graphs/bellman-ford');
    await expect(page.getByTestId('recording-status')).toHaveText('TRACE READY');
    await page.getByTestId('execution-tape').focus();
    await page.getByTestId('execution-tape').press('End');
    await expect(page.getByTestId('narration-line')).toContainText(/total distance 3/i);

    await page.getByTestId('graph-preset-select').selectOption('negative-cycle');
    await expect(page.getByTestId('recording-status')).toHaveText('TRACE READY');
    await page.getByTestId('execution-tape').focus();
    await page.getByTestId('execution-tape').press('End');
    await expect(page.getByTestId('narration-line')).toContainText(/negative cycle detected/i);
    await expect(page.getByTestId('inspector-panel')).toContainText('NEGATIVE CYCLE');
    expect(errors).toEqual([]);
  });

  test('Floyd-Warshall renders dist/next matrices, flags negative cycle, and fits 360px', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.goto('/graphs/floyd-warshall');
    await expect(page.getByTestId('recording-status')).toHaveText('TRACE READY');
    await expect(page.getByTestId('fw-matrix-dist')).toBeVisible();
    await page.getByTestId('fw-tab-next').click();
    await expect(page.getByTestId('fw-matrix-next')).toBeVisible();
    await page.getByTestId('fw-tab-dist').click();

    await page.getByTestId('execution-tape').focus();
    await page.getByTestId('execution-tape').press('End');
    await expect(page.getByTestId('narration-line')).toContainText(/Reconstructed path/i);

    await page.getByTestId('graph-preset-select').selectOption('negative-cycle');
    await expect(page.getByTestId('recording-status')).toHaveText('TRACE READY');
    await page.getByTestId('execution-tape').focus();
    await page.getByTestId('execution-tape').press('End');
    await expect(page.getByTestId('narration-line')).toContainText(/Negative cycle detected/i);

    await page.setViewportSize({ width: 360, height: 740 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1),
    ).toBe(false);
    expect(errors).toEqual([]);
  });

  test('Prim & Kruskal enforce undirected mode, report spanning forests, and show Union-Find', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.goto('/graphs/kruskal');
    await expect(page.getByTestId('recording-status')).toHaveText('TRACE READY');
    await expect(page.getByTestId('uf-panel')).toBeVisible();

    // Disconnected forest preset
    await page.getByTestId('graph-preset-select').selectOption('disconnected-mst');
    await expect(page.getByTestId('recording-status')).toHaveText('TRACE READY');
    await page.getByTestId('execution-tape').focus();
    await page.getByTestId('execution-tape').press('End');
    await expect(page.getByTestId('narration-line')).toContainText(/spanning forest/i);
    await expect(page.getByTestId('inspector-panel')).toContainText('FOREST (2 comps)');

    // Reject directed toggle
    await page.getByTestId('btn-toggle-directed').click();
    await page.getByTestId('btn-graph-run').click();
    await expect(page.getByTestId('recording-error')).toContainText(/undirected/i);

    // Prim disconnected forest
    await page.goto('/graphs/prim');
    await page.getByTestId('graph-preset-select').selectOption('disconnected-mst');
    await expect(page.getByTestId('recording-status')).toHaveText('TRACE READY');
    await page.getByTestId('execution-tape').focus();
    await page.getByTestId('execution-tape').press('End');
    await expect(page.getByTestId('narration-line')).toContainText(/spanning forest/i);
    expect(errors).toEqual([]);
  });

  test('Topological Sort enforces directed mode, orders DAG, and detects cycles', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.goto('/graphs/topological-sort');
    await expect(page.getByTestId('recording-status')).toHaveText('TRACE READY');
    await page.getByTestId('execution-tape').focus();
    await page.getByTestId('execution-tape').press('End');
    await expect(page.getByTestId('narration-line')).toContainText(/Topological order complete/i);

    await page.getByTestId('graph-preset-select').selectOption('directed-cycle');
    await expect(page.getByTestId('recording-status')).toHaveText('TRACE READY');
    await page.getByTestId('execution-tape').focus();
    await page.getByTestId('execution-tape').press('End');
    await expect(page.getByTestId('narration-line')).toContainText(/Cycle detected/i);
    await expect(page.getByTestId('inspector-panel')).toContainText('CYCLE DETECTED');

    await page.getByTestId('btn-toggle-directed').click();
    await page.getByTestId('btn-graph-run').click();
    await expect(page.getByTestId('recording-error')).toContainText(/directed/i);
    expect(errors).toEqual([]);
  });
});
