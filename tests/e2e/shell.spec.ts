import { expect, test } from '@playwright/test';

test.describe('Phase 1 app shell', () => {
  test('renders dark theme tokens by default, switches to light theme, and persists reload', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    // Verify dark default tokens from prompt spec
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    const darkBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    const darkColor = await page.evaluate(() => getComputedStyle(document.body).color);
    expect(darkBg).toBe('rgb(14, 15, 17)'); // #0E0F11
    expect(darkColor).toBe('rgb(232, 230, 225)'); // #E8E6E1

    // Switch to light theme
    await page.getByTestId('theme-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    const lightBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(lightBg).toBe('rgb(246, 245, 241)'); // #F6F5F1

    // Confirm persistence across full reload
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    const reloadedBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(reloadedBg).toBe('rgb(246, 245, 241)');

    // Zero dead "#" links
    const deadLinks = await page.locator('a[href="#"]').count();
    expect(deadLinks).toBe(0);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('supports Ctrl+K command palette and Escape close', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    await page.keyboard.press('Control+k');
    const palette = page.getByTestId('command-palette');
    await expect(palette).toBeVisible();

    await palette.getByLabel('Search commands').fill('light');
    await palette.getByRole('button', { name: /Switch to light theme/i }).click();
    await expect(palette).toBeHidden();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

    await page.keyboard.press('Control+k');
    await expect(palette).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(palette).toBeHidden();
  });

  test('collapses sidebar below 768px and avoids horizontal overflow at 360px', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/');

    const menuButton = page.getByTestId('mobile-menu-button');
    await expect(menuButton).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);

    await menuButton.click();
    await expect(page.getByTestId('mobile-sidebar')).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(page.getByTestId('mobile-sidebar')).toBeHidden();
  });

  test('shows desktop sidebar at 768px and 1024px without horizontal overflow', async ({
    page,
  }) => {
    for (const width of [768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/');
      await expect(page.getByTestId('mobile-menu-button')).toBeHidden();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(overflow).toBe(false);
    }
  });
});
