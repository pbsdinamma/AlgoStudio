import { expect, test } from '@playwright/test';

test.describe('Phase 5 linear structures', () => {
  test('Circular Queue cap 1 shows EMPTY → FULL → overflow explanation → dequeue → EMPTY', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.goto('/linear/circular-queue');
    await expect(page.getByTestId('circular-queue-renderer')).toBeVisible();
    await expect(page.getByTestId('linear-state-badge')).toHaveText('EMPTY');

    await page.getByTestId('linear-capacity-select').selectOption('1');
    await expect(page.getByTestId('linear-state-badge')).toHaveText('EMPTY');

    await page.getByTestId('linear-value-input').fill('42');
    await page.getByTestId('op-enqueue').click();
    await expect(page.getByTestId('linear-state-badge')).toHaveText('FULL');
    await expect(page.getByTestId('player-status')).toHaveText(/ENDED/i);

    await page.getByTestId('linear-value-input').fill('99');
    await page.getByTestId('op-enqueue').click();
    await expect(page.getByTestId('narration-line')).toContainText(/Ring FULL overflow/i);

    await page.getByTestId('op-dequeue').click();
    await expect(page.getByTestId('linear-state-badge')).toHaveText('EMPTY');

    // Light theme toggle check
    await page.getByTestId('theme-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await page.getByTestId('theme-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    expect(errors).toEqual([]);
  });

  test('Doubly Linked List supports multi-op, rewind, branch discard confirm, compaction Reset vs Clear, and 360px layout', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.goto('/linear/doubly-linked-list');
    await expect(page.getByTestId('list-empty-state')).toBeVisible();

    await page.getByTestId('linear-value-input').fill('10');
    await page.getByTestId('op-insertHead').click();
    await expect(page.getByTestId('player-status')).toHaveText(/ENDED/i);

    await page.getByTestId('linear-value-input').fill('20');
    await page.getByTestId('op-insertTail').click();
    await expect(page.getByTestId('player-status')).toHaveText(/ENDED/i);

    await page.getByTestId('linear-value-input').fill('30');
    await page.getByTestId('op-insertTail').click();
    await expect(page.getByTestId('player-status')).toHaveText(/ENDED/i);

    await page.getByTestId('linear-state-badge').waitFor();
    await expect(page.getByTestId('linear-state-badge')).toHaveText('3 NODES');

    // Reverse and wait for completion
    await page.getByTestId('op-reverse').click();
    await expect(page.getByTestId('player-status')).toHaveText(/ENDED/i);
    await expect(page.locator('[data-index="0"]')).toContainText('30');

    // Compact oldest segment and verify Reset returns to retained state (not empty)
    await page.getByTestId('btn-compact-oldest').click();
    await expect(page.getByTestId('compacted-banner')).toBeVisible();

    await page.getByTestId('btn-reset').click();
    await expect(page.getByTestId('linear-state-badge')).toHaveText('1 NODE');

    // Trigger branch discard confirmation when rewound
    await page.getByTestId('linear-value-input').fill('77');
    await page.getByTestId('op-insertHead').click();
    await expect(page.getByTestId('branch-confirm-dialog')).toBeVisible();
    await page.getByTestId('btn-branch-cancel').click();
    await expect(page.getByTestId('branch-confirm-dialog')).not.toBeVisible();

    await page.getByTestId('op-insertHead').click();
    await expect(page.getByTestId('branch-confirm-dialog')).toBeVisible();
    await page.getByTestId('btn-branch-confirm').click();
    await expect(page.getByTestId('player-status')).toHaveText(/ENDED/i);
    await expect(page.getByTestId('linear-state-badge')).toHaveText('2 NODES');

    // Clear empties structure completely
    await page.getByTestId('btn-clear-structure').click();
    await expect(page.getByTestId('list-empty-state')).toBeVisible();
    await expect(page.getByTestId('compacted-banner')).not.toBeVisible();

    // Responsive 360px check — zero horizontal overflow
    await page.setViewportSize({ width: 360, height: 740 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    expect(overflow).toBe(false);

    expect(errors).toEqual([]);
  });
});
