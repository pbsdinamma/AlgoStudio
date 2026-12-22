import { expect, test } from '@playwright/test';

test.describe('Phase 7 trees (BST, AVL, Binary Heap, Trie)', () => {
  test('AVL shows heights/balance factors, executes LR double rotation, rejects duplicates, and supports pan/zoom', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.goto('/trees/avl');
    await expect(page.getByTestId('tree-empty-state')).toBeVisible();

    for (const k of ['30', '10', '20']) {
      await page.getByTestId('tree-key-input').fill(k);
      await page.getByTestId('tree-op-insert').click();
      await expect(page.getByTestId('player-status')).toHaveText(/ENDED/i);
    }

    // Root should now be 20 after LR double rotation
    await expect(page.getByTestId('tree-canvas')).toContainText('20');
    await expect(page.getByTestId('tree-canvas')).toContainText('h:2 bf:0');

    // Duplicate key rejected
    await page.getByTestId('tree-key-input').fill('20');
    await page.getByTestId('tree-op-insert').click();
    await expect(page.getByTestId('narration-line')).toContainText(/Duplicate key rejected/i);

    // Zoom controls update readout
    await page.getByTestId('tree-zoom-in').click();
    await expect(page.getByTestId('tree-zoom-readout')).toHaveText('125%');
    await page.getByTestId('tree-fit-view').click();
    await expect(page.getByTestId('tree-zoom-readout')).toHaveText('100%');

    expect(errors).toEqual([]);
  });

  test('Binary Heap syncs array view, Trie prunes on delete, and 360px has zero overflow', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.goto('/trees/binary-heap');
    await page.getByTestId('tree-op-buildHeap').click();
    await expect(page.getByTestId('player-status')).toHaveText(/ENDED/i);
    await expect(page.getByTestId('aux-array-main')).toBeVisible();
    await expect(page.getByTestId('aux-array-main')).toContainText('8');

    // Switch to Max heap
    await page.getByTestId('heap-mode-max').click();
    await expect(page.getByTestId('player-status')).toHaveText(/ENDED/i);
    await expect(page.getByTestId('aux-array-main')).toContainText('90');

    // Trie insert, prefix query, delete with pruning
    await page.goto('/trees/trie');
    await page.getByTestId('tree-word-input').fill('cat');
    await page.getByTestId('tree-op-insert').click();
    await expect(page.getByTestId('player-status')).toHaveText(/ENDED/i);

    await page.getByTestId('tree-word-input').fill('car');
    await page.getByTestId('tree-op-insert').click();
    await expect(page.getByTestId('player-status')).toHaveText(/ENDED/i);

    await page.getByTestId('tree-word-input').fill('ca');
    await page.getByTestId('tree-op-prefix').click();
    await expect(page.getByTestId('narration-line')).toContainText(/matches 2 word/i);

    await page.getByTestId('tree-word-input').fill('car');
    await page.getByTestId('tree-op-delete').click();
    await expect(page.getByTestId('narration-line')).toContainText(/pruned 1 node/i);

    await page.setViewportSize({ width: 360, height: 740 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    expect(overflow).toBe(false);

    expect(errors).toEqual([]);
  });
});
