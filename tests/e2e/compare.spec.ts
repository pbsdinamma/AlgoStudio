import { expect, test } from '@playwright/test';

test.describe('Phase 4 Compare mode & benchmarking', () => {
  test('syncs 4 panels on shared tick clock, shows ranks, and runs/guards plain benchmark', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/compare/');

    await expect(page.getByTestId('compare-clock-note')).toContainText(/not real speed/i);
    for (const id of ['bubble-sort', 'selection-sort', 'merge-sort', 'quick-sort']) {
      await expect(page.getByTestId(`compare-status-${id}`)).toHaveText('READY', {
        timeout: 15_000,
      });
    }

    // Step forward 1 tick -> shared clock advances all 4 panels.
    await page.getByTestId('compare-step-forward').click();
    await expect(page.getByTestId('compare-tick-readout')).toContainText('TICK 1 /');

    // Run real-time benchmark while paused.
    await page.getByTestId('btn-run-benchmark').click();
    await expect(page.getByTestId('bench-row-bubble-sort')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId('bench-row-quick-sort')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId('benchmark-panel')).toContainText(/Specific to this device/i);

    // While playing, Run benchmark button must be disabled.
    await page.getByTestId('compare-play-pause').click();
    await expect(page.getByTestId('compare-player-status')).toHaveText('PLAYING');
    await expect(page.getByTestId('btn-run-benchmark')).toBeDisabled();
    await page.getByTestId('compare-play-pause').click();
    await expect(page.getByTestId('btn-run-benchmark')).toBeEnabled();

    // Seek scrubber all the way to the end -> all 4 panels finish and receive ranks.
    const scrubber = page.getByTestId('compare-scrubber');
    const maxVal = await scrubber.getAttribute('max');
    await scrubber.fill(maxVal ?? '0');
    await expect(page.getByTestId('compare-status-merge-sort')).toContainText(/DONE #\d/);
    await expect(page.getByTestId('compare-status-bubble-sort')).toContainText(/DONE #\d/);

    // Reset returns to tick 0.
    await page.getByTestId('compare-reset').click();
    await expect(page.getByTestId('compare-tick-readout')).toContainText('TICK 0 /');

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('excludes truncated run from ranking and avoids overflow at 360px', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/compare/');
    await expect(page.getByTestId('compare-status-bubble-sort')).toHaveText('READY', {
      timeout: 15_000,
    });

    // Drop quadratic sorts so n = 2,000 is allowed (strictest limit rises to 2,000).
    await page.getByTestId('select-algo-bubble-sort').click();
    await page.getByTestId('select-algo-selection-sort').click();
    await expect(page.getByTestId('compare-limit-label')).toContainText('2,000');

    // Run reversed n = 2,000 with Quick Sort last-element pivot -> Quick truncates, Merge ranks #1.
    await page.getByTestId('compare-preset').selectOption('reversed');
    await page.getByTestId('compare-pivot').selectOption('last');
    await page.getByTestId('compare-size').fill('2000');
    await page.getByTestId('compare-apply').click();

    await expect(page.getByTestId('compare-status-merge-sort')).toHaveText('READY', {
      timeout: 25_000,
    });
    await expect(page.getByTestId('compare-status-quick-sort')).toHaveText('TRUNCATED', {
      timeout: 25_000,
    });

    const scrubber = page.getByTestId('compare-scrubber');
    const maxVal = await scrubber.getAttribute('max');
    await scrubber.fill(maxVal ?? '0');
    await expect(page.getByTestId('compare-status-merge-sort')).toHaveText('DONE #1');
    await expect(page.getByTestId('compare-status-quick-sort')).toHaveText('TRUNCATED');

    // Check 360px layout has zero horizontal overflow and reachable controls.
    await page.setViewportSize({ width: 360, height: 740 });
    await expect(page.getByTestId('compare-play-pause')).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);
  });
});
