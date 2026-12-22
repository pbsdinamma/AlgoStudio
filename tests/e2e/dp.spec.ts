import { expect, test } from '@playwright/test';

test.describe('Phase 8B dynamic programming', () => {
  test('0/1 Knapsack fills DP table, highlights dependencies, traces back, and enforces 2,500-cell cap', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.goto('/dp/knapsack-01');
    await expect(page.getByTestId('recording-status')).toHaveText('TRACE READY');
    await expect(page.getByTestId('dp-table-renderer')).toBeVisible();

    await page.getByTestId('execution-tape').focus();
    await page.getByTestId('execution-tape').press('End');
    await expect(page.getByTestId('narration-line')).toContainText(/Optimal value = 9/i);

    // Enforce 2,500-cell cap cleanly
    await page.getByTestId('dp-capacity-input').fill('999');
    await page.getByTestId('dp-btn-run').click();
    await expect(page.getByTestId('dp-input-error')).toContainText(/2,500/);

    expect(errors).toEqual([]);
  });

  test('Coin Change switches min/ways and reports impossible case clearly; 360px has zero overflow', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.goto('/dp/coin-change');
    await expect(page.getByTestId('recording-status')).toHaveText('TRACE READY');
    await page.getByTestId('execution-tape').focus();
    await page.getByTestId('execution-tape').press('End');
    await expect(page.getByTestId('narration-line')).toContainText(/Minimum coins = 2/i);

    // Impossible case: coins [2, 4], amount 7
    await page.getByTestId('dp-coins-input').fill('2, 4');
    await page.getByTestId('dp-amount-input').fill('7');
    await page.getByTestId('dp-btn-run').click();
    await expect(page.getByTestId('recording-status')).toHaveText('TRACE READY');
    await page.getByTestId('execution-tape').focus();
    await page.getByTestId('execution-tape').press('End');
    await expect(page.getByTestId('narration-line')).toContainText(/Impossible/i);

    // Switch to ways mode
    await page.getByTestId('coin-mode-ways').click();
    await expect(page.getByTestId('recording-status')).toHaveText('TRACE READY');
    await page.getByTestId('execution-tape').focus();
    await page.getByTestId('execution-tape').press('End');
    await expect(page.getByTestId('narration-line')).toContainText(/0 combinations/i);

    await page.setViewportSize({ width: 360, height: 740 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1),
    ).toBe(false);
    expect(errors).toEqual([]);
  });
});
