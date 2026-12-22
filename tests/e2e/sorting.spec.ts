import { expect, test } from '@playwright/test';

test.describe('Phase 3 sorting suite', () => {
  test('Merge Sort shows aux buffer and promotes to Canvas renderer above 100 bars', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/sorting/merge/');
    await expect(page.getByTestId('recording-status')).toHaveText('TRACE READY', { timeout: 10_000 });
    await expect(page.getByTestId('aux-array-aux')).toBeVisible();
    await expect(page.getByTestId('bar-renderer')).toBeVisible();

    // Raise size > 100 to switch automatically to Canvas renderer.
    await page.getByTestId('input-size').fill('200');
    await page.getByTestId('btn-apply-input').click();
    await expect(page.getByTestId('canvas-bar-renderer')).toBeVisible();
    await expect(page.getByTestId('recording-status')).toHaveText('TRACE READY', { timeout: 15_000 });

    expect(errors).toEqual([]);
  });

  test('Quick Sort supports pivot strategies and truncates cleanly on sorted n=2000 last pivot', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/sorting/quick/');
    await expect(page.getByTestId('input-pivot')).toBeVisible();
    await expect(page.getByTestId('recording-status')).toHaveText('TRACE READY', { timeout: 10_000 });

    // Switch to last-element pivot on nearly-sorted / reversed n=2000? Use custom sorted 1..2000!
    // Wait: test reversed n=2000 with last pivot -> quadratic, definitely hits 200k cap!
    await page.getByTestId('input-preset').selectOption('reversed');
    await page.getByTestId('input-pivot').selectOption('last');
    await page.getByTestId('input-size').fill('2000');
    await page.getByTestId('btn-apply-input').click();
    await expect(page.getByTestId('recording-status')).toHaveText('TRUNCATED', { timeout: 25_000 });
    await expect(page.getByTestId('recording-truncated')).toBeVisible();
  });

  test('Heap Sort renders synced tree view and Counting Sort enforces integer/range rules', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/sorting/heap/');
    await expect(page.getByTestId('recording-status')).toHaveText('TRACE READY', { timeout: 10_000 });
    await expect(page.getByTestId('heap-tree-view')).toBeVisible();

    await page.getByTestId('toggle-tree-view').click();
    await expect(page.getByTestId('heap-tree-view')).toBeHidden();

    await page.goto('/sorting/counting/');
    await expect(page.getByTestId('recording-status')).toHaveText('TRACE READY', { timeout: 10_000 });
    await expect(page.getByTestId('aux-array-count')).toBeVisible();
    await expect(page.getByTestId('aux-array-output')).toBeVisible();

    await page.getByTestId('input-preset').selectOption('custom');
    await page.getByTestId('input-custom').fill('1, 2.5, 3');
    await page.getByTestId('btn-apply-input').click();
    await expect(page.getByTestId('input-error')).toContainText(/integer/i);

    await page.getByTestId('input-custom').fill('0, 1001');
    await page.getByTestId('btn-apply-input').click();
    await expect(page.getByTestId('input-error')).toContainText(/range/i);

    await page.getByTestId('input-custom').fill('4, -2, 4, 0, -2, 7');
    await page.getByTestId('btn-apply-input').click();
    await expect(page.getByTestId('recording-status')).toHaveText('TRACE READY', { timeout: 10_000 });
  });
});
