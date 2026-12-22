import { expect, test } from '@playwright/test';

test.describe('Phase 2 Bubble Sort workspace', () => {
  test('streams trace in worker, steps forward/back, drags tape, and updates code/counters', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const loc = msg.location().url;
        consoleErrors.push(loc ? `${msg.text()} (${loc})` : msg.text());
      }
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    // Navigate from Dashboard to Bubble Sort.
    await page.getByRole('region', { name: 'Algorithm catalog' }).getByRole('link', { name: /Bubble Sort/i }).click();
    await expect(page).toHaveURL(/\/sorting\/bubble\/?$/);

    // Wait for worker trace to complete.
    await expect(page.getByTestId('recording-status')).toHaveText('TRACE READY', { timeout: 10_000 });
    await expect(page.getByTestId('player-status')).toContainText('IDLE');

    // Code panel renders cleanly without raw //@ anchor comments.
    const codePanel = page.getByTestId('code-panel');
    await expect(codePanel).toBeVisible();
    await expect(codePanel).not.toContainText('//@');

    // Step forward twice (init -> outer pass start -> compare).
    await page.getByTestId('btn-step-forward').click();
    await expect(page.getByTestId('tape-step-pill')).toContainText('STEP 1 /');
    await page.getByTestId('btn-step-forward').click();
    await page.getByTestId('btn-step-forward').click();
    await expect(page.getByTestId('counter-comparisons')).toHaveText('1');
    await expect(page.getByTestId('counter-ticks')).toHaveText('1');
    await expect(page.getByTestId('narration-line')).toContainText(/Compare arr\[0\]/);
    await expect(codePanel.locator('[data-active="true"]')).toHaveCount(1);

    // Step back restores exact prior comparison counter.
    await page.getByTestId('btn-step-back').click();
    await expect(page.getByTestId('counter-comparisons')).toHaveText('0');
    await expect(page.getByTestId('counter-ticks')).toHaveText('0');

    // Click execution tape near middle -> seeks and flips counters.
    const tape = page.getByTestId('execution-tape');
    const box = await tape.boundingBox();
    expect(box).not.toBeNull();
    if (box) {
      await page.mouse.click(box.x + box.width * 0.85, box.y + box.height / 2);
      const pill = page.getByTestId('tape-step-pill');
      await expect(pill).toHaveClass(/right-2/);
    }

    // Play and reset.
    await page.getByTestId('btn-reset').click();
    await expect(page.getByTestId('tape-step-pill')).toContainText('STEP 0 /');
    await expect(page.getByTestId('counter-comparisons')).toHaveText('0');
    await page.getByTestId('btn-play-pause').click();
    await expect(page.getByTestId('player-status')).toContainText('PLAYING');
    await page.waitForTimeout(250);
    await page.getByTestId('btn-play-pause').click();
    await expect(page.getByTestId('player-status')).toContainText('PAUSED');

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('validates input cap, renders custom negative arrays, switches theme, and adapts responsively', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/sorting/bubble/');
    await expect(page.getByTestId('recording-status')).toHaveText('TRACE READY', { timeout: 10_000 });

    // Reject size > 400 (Phase 3 quadratic cap).
    await page.getByTestId('input-size').fill('450');
    await page.getByTestId('btn-apply-input').click();
    await expect(page.getByTestId('input-error')).toBeVisible();

    // Custom array with negative values & duplicates.
    await page.getByTestId('input-preset').selectOption('custom');
    await page.getByTestId('input-custom').fill('12, -4, 7, -4, 0, 9');
    await page.getByTestId('btn-apply-input').click();
    await expect(page.getByTestId('recording-status')).toHaveText('TRACE READY', { timeout: 10_000 });
    await expect(page.getByTestId('bar-renderer')).toContainText('-4');

    // Theme switch persists inside workspace.
    await page.getByTestId('theme-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

    // Inspector drawer at 1024px.
    await page.setViewportSize({ width: 1024, height: 800 });
    await page.getByRole('button', { name: 'Open inspector drawer' }).click();
    await expect(page.getByRole('dialog', { name: 'Inspector' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Inspector' })).toBeHidden();

    // Mobile 360px has no horizontal overflow and reachable controls.
    await page.setViewportSize({ width: 360, height: 740 });
    await expect(page.getByTestId('btn-play-pause')).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);
  });
});
