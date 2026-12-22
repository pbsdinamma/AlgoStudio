import { expect, test } from '@playwright/test';

test.describe('Phase 8A hashing (separate chaining & linear probing)', () => {
  test('Linear Probing creates tombstones, searches past them, and rehashes cleanly', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.goto('/hashing/linear-probing');
    await page.getByTestId('hash-cap-select').selectOption('5');
    await page.getByTestId('hash-threshold-select').selectOption('1.00');

    // Insert colliding keys 0, 5, 10 (home slot 0 -> slots 0, 1, 2)
    for (const k of ['0', '5', '10']) {
      await page.getByTestId('hash-key-input').fill(k);
      await page.getByTestId('hash-val-input').fill(`v${k}`);
      await page.getByTestId('hash-op-insert').click();
      await expect(page.getByTestId('player-status')).toHaveText(/ENDED/i);
    }

    // Delete 5 -> tombstone at slot 1
    await page.getByTestId('hash-key-input').fill('5');
    await page.getByTestId('hash-op-delete').click();
    await expect(page.getByTestId('player-status')).toHaveText(/ENDED/i);
    await expect(page.locator('[data-probe-slot="1"]')).toHaveAttribute('data-status', 'tombstone');

    // Search 10 passes tombstone and finds v10
    await page.getByTestId('hash-key-input').fill('10');
    await page.getByTestId('hash-op-search').click();
    await expect(page.getByTestId('player-status')).toHaveText(/ENDED/i);
    await expect(page.getByTestId('narration-line')).toContainText(/Found "10" = "v10"/i);

    // Manual rehash clears tombstone
    await page.getByTestId('hash-op-rehash').click();
    await expect(page.getByTestId('player-status')).toHaveText(/ENDED/i);
    await expect(page.getByTestId('narration-line')).toContainText(/cleared 1 tombstone/i);

    await page.setViewportSize({ width: 360, height: 740 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1),
    ).toBe(false);
    expect(errors).toEqual([]);
  });

  test('Separate Chaining shows collisions and buckets', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.goto('/hashing/separate-chaining');
    await page.getByTestId('hash-key-input').fill('7');
    await page.getByTestId('hash-val-input').fill('first');
    await page.getByTestId('hash-op-insert').click();
    await expect(page.getByTestId('player-status')).toHaveText(/ENDED/i);

    await page.getByTestId('hash-key-input').fill('14');
    await page.getByTestId('hash-val-input').fill('second');
    await page.getByTestId('hash-op-insert').click();
    await expect(page.getByTestId('player-status')).toHaveText(/ENDED/i);
    await expect(page.getByTestId('narration-line')).toContainText(/collision/i);
    expect(errors).toEqual([]);
  });
});
