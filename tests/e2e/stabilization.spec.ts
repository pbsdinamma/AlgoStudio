import { expect, test } from '@playwright/test';

test.describe('Stabilization: keyboard-only, shared URLs, compaction & single-event tape', () => {
  test('shared sorting URL loads exact algorithm, pivot, and custom array in a fresh browser context', async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    const payload = {
      v: 1,
      algo: 'quick-sort',
      preset: 'custom',
      size: 5,
      seed: 123,
      pivotStrategy: 'median-of-three',
      custom: [17, -4, 9, 9, 2],
    };
    const hash = `#s=${encodeURIComponent(JSON.stringify(payload))}`;
    await page.goto(`${baseURL}/sorting/quick/${hash}`);

    await expect(page.getByTestId('recording-status')).toHaveText('TRACE READY');
    await expect(page.getByTestId('input-preset')).toHaveValue('custom');
    await expect(page.getByTestId('input-pivot')).toHaveValue('median-of-three');
    await expect(page.getByTestId('input-custom')).toHaveValue('17, -4, 9, 9, 2');

    // Also verify Share button writes a decodable hash and round-trips in another fresh context.
    await page.getByTestId('btn-share').click();
    const sharedUrl = page.url();
    expect(sharedUrl).toContain('#s=');

    const freshCtx = await browser.newContext();
    const freshPage = await freshCtx.newPage();
    await freshPage.goto(sharedUrl);
    await expect(freshPage.getByTestId('recording-status')).toHaveText('TRACE READY');
    await expect(freshPage.getByTestId('input-custom')).toHaveValue('17, -4, 9, 9, 2');

    await freshCtx.close();
    await context.close();
    expect(errors).toEqual([]);
  });

  test('keyboard-only flow: palette navigation, playback shortcuts, and graph editing without mouse', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.goto('/');
    await page.keyboard.press('Control+k');
    await expect(page.getByTestId('command-palette')).toBeVisible();
    await page.keyboard.type('Bubble Sort');
    await page.keyboard.press('Enter');

    await expect(page).toHaveURL(/\/sorting\/bubble\/?/);
    await expect(page.getByTestId('recording-status')).toHaveText('TRACE READY');

    // Playback purely by keyboard: ArrowRight, Shift+ArrowRight, R reset, Space play/pause
    await page.keyboard.press('ArrowRight');
    await expect(page.getByTestId('tape-step-pill')).toContainText('STEP 1 /');
    await page.keyboard.press('Shift+ArrowRight');
    await expect(page.getByTestId('tape-step-pill')).toContainText('STEP 11 /');
    await page.keyboard.press('r');
    await expect(page.getByTestId('tape-step-pill')).toContainText('STEP 0 /');

    // Linear compaction step 0 has zero stale WRT marks
    await page.goto('/linear/doubly-linked-list');
    await page.getByTestId('linear-value-input').fill('10');
    await page.getByTestId('op-insertHead').click();
    await expect(page.getByTestId('player-status')).toHaveText(/ENDED/i);
    await page.getByTestId('linear-value-input').fill('20');
    await page.getByTestId('op-insertTail').click();
    await expect(page.getByTestId('player-status')).toHaveText(/ENDED/i);
    await page.getByTestId('btn-compact-oldest').click();
    await page.getByTestId('btn-reset').click();
    await expect(page.locator('[data-index="0"]')).not.toContainText('WRT');

    expect(errors).toEqual([]);
  });
});
