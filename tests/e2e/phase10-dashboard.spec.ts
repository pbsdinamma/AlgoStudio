import { expect, test } from '@playwright/test';

test.describe('Phase 10 dashboard, recent sessions & reduced motion', () => {
  test('filters catalog by search and category, shows empty state, and resets', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.goto('/');
    await page.getByTestId('catalog-search-input').fill('floyd');
    const catalog = page.getByRole('region', { name: 'Algorithm catalog' });
    await expect(catalog.getByRole('link')).toHaveCount(1);
    await expect(catalog.getByRole('link', { name: /Floyd-Warshall/i })).toBeVisible();

    await page.getByTestId('catalog-search-input').fill('nonexistent-xyz');
    await expect(page.getByTestId('catalog-empty')).toBeVisible();
    await page.getByRole('button', { name: 'Reset filters' }).click();
    await expect(catalog.getByRole('link')).toHaveCount(32);

    await page.getByTestId('catalog-filter-graphs').click();
    await expect(catalog.getByRole('link')).toHaveCount(8);
    expect(errors).toEqual([]);
  });

  test('records recent sessions in localStorage and clears them across reload', async ({
    page,
  }) => {
    await page.goto('/graphs/kruskal');
    await expect(page.getByTestId('recording-status')).toHaveText('TRACE READY');
    await page.goto('/');
    const recent = page.getByTestId('recent-sessions');
    await expect(recent).toBeVisible();
    await expect(recent).toContainText('Kruskal');

    await page.getByTestId('clear-recent-sessions').click();
    await expect(page.getByTestId('recent-sessions')).toHaveCount(0);
    await page.reload();
    await expect(page.getByTestId('recent-sessions')).toHaveCount(0);
  });

  test('respects prefers-reduced-motion media query', async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    const page = await context.newPage();
    await page.goto('/');
    const dur = await page.evaluate(() => {
      const btn = document.querySelector('button');
      return btn ? getComputedStyle(btn).transitionDuration : 'none';
    });
    expect(parseFloat(dur)).toBeLessThanOrEqual(0.001);
    await context.close();
  });
});
