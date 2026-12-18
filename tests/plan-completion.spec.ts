import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
const KEY = 'basel-completed-v1:data-science';
const IDS = ['M-12246', 'M-79161'];
const mark = (tab: Page, code: string) => tab.locator(`button[aria-label^="Completed:"][aria-label*="${code}"]`);
const board = { s1: IDS, s2: [], s3: [], s4: [] };

for (const operation of ['mark', 'move'] as const) {
  test(`two tabs preserve unrelated marks when the stale one tries to ${operation}`, async ({ page, context }) => {
    await page.goto('/');
    await page.evaluate(value => localStorage.setItem('basel-plan-v7:data-science', JSON.stringify(value)), board);
    await page.reload();
    const stale = await context.newPage();
    // A parked tab can receive the action before its storage event callback.
    await stale.addInitScript(() => window.addEventListener('storage', (event) => event.stopImmediatePropagation(), { capture: true }));
    await stale.goto('/');
    const read = () => stale.evaluate(key => JSON.parse(localStorage.getItem(key) ?? '{}'), KEY);
    await expect(mark(stale, '79161')).toHaveAttribute('aria-pressed', 'false');
    await mark(page, '12246').click();
    await expect.poll(read).toEqual({ [IDS[0]]: true });
    await expect(mark(stale, '12246')).toHaveAttribute('aria-pressed', 'false');
    if (operation === 'mark') {
      // Stale unchecked UI means "mark completed", not "invert another tab's value".
      await mark(stale, '12246').click();
      await expect(mark(stale, '12246')).toHaveAttribute('aria-pressed', 'true');
      await expect.poll(read).toEqual({ [IDS[0]]: true });
      await mark(stale, '79161').click();
      await expect.poll(read).toEqual({ [IDS[0]]: true, [IDS[1]]: true });
      await mark(stale, '79161').click();
      await expect.poll(read).toEqual({ [IDS[0]]: true });
      await mark(stale, '79161').click();
      const card = stale.locator('.semester-grid .course-card').filter({ hasText: '79161' }).first();
      await card.getByRole('button', { name: /^Remove / }).click();
      await expect.poll(read).toEqual({ [IDS[0]]: true });
      await stale.locator('.toast').getByRole('button', { name: 'Undo' }).click();
      await expect.poll(read).toEqual({ [IDS[0]]: true, [IDS[1]]: true });
    } else {
      const card = stale.locator('.semester-grid .course-card').filter({ hasText: '79161' }).first();
      await card.getByRole('combobox', { name: /move/i }).selectOption('s2');
      await expect.poll(() => stale.evaluate(() => JSON.parse(localStorage.getItem('basel-plan-v7:data-science')!).s2)).toContain(IDS[1]);
      await expect.poll(read).toEqual({ [IDS[0]]: true });
    }
    const reopened = await context.newPage();
    await reopened.goto('/');
    await expect(mark(reopened, '12246')).toHaveAttribute('aria-pressed', 'true');
    await expect(mark(reopened, '79161')).toHaveAttribute('aria-pressed', operation === 'mark' ? 'true' : 'false');
  });
}

test('overlength Share JSON stays private unless completion is selected', async ({ page }) => {
  await page.goto(`/?${'x'.repeat(2400)}`);
  await page.evaluate(value => localStorage.setItem('basel-plan-v7:data-science', JSON.stringify(value)), board);
  await page.reload();
  await mark(page, '12246').click();
  await expect(mark(page, '12246')).toHaveAttribute('aria-pressed', 'true');
  const downloadFromShare = async (includeCompletion: boolean) => {
    await page.getByRole('button', { name: 'Share plan' }).click();
    const dialog = page.getByRole('dialog', { name: 'Share plan' });
    const checkbox = dialog.getByRole('checkbox', { name: /include completion/i });
    await expect(checkbox).not.toBeChecked();
    if (includeCompletion) await checkbox.check();
    const pending = page.waitForEvent('download');
    await dialog.getByRole('button', { name: 'Download plan JSON' }).click();
    return JSON.parse(await readFile((await (await pending).path())!, 'utf8'));
  };
  expect(await downloadFromShare(false)).not.toHaveProperty('completed');
  expect((await downloadFromShare(true)).completed).toEqual({ [IDS[0]]: true });
});

test('simultaneous independent marks are serialized and visible in both tabs', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(value => localStorage.setItem('basel-plan-v7:data-science', JSON.stringify(value)), board);
  await page.reload();
  const other = await context.newPage();
  await other.goto('/');
  expect(await page.evaluate(() => typeof navigator.locks?.request)).toBe('function');
  await Promise.all([
    mark(page, '12246').evaluate((button: HTMLButtonElement) => button.click()),
    mark(other, '79161').evaluate((button: HTMLButtonElement) => button.click()),
  ]);
  for (const tab of [page, other]) {
    await expect(mark(tab, '12246')).toHaveAttribute('aria-pressed', 'true');
    await expect(mark(tab, '79161')).toHaveAttribute('aria-pressed', 'true');
  }
});
