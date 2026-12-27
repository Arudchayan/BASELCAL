import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const key = 'basel-plan-v7:data-science';
const raw = '{"s1":["ML-45401"]';
test('keeps the unreadable original through reload, then clears it on sign-out', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(({ key, raw }) => {
    localStorage.setItem(key, raw);
    localStorage.setItem('basel-ds-plan-v4', 'older');
  }, { key, raw });
  await page.reload();
  const button = page.getByRole('button', { name: 'Download unreadable plan' });
  await expect(button).toBeVisible();
  await page.reload();
  const download = page.waitForEvent('download');
  await button.click();
  expect(await readFile(await (await download).path(), 'utf8')).toBe(raw);
  expect(await page.evaluate(() => localStorage.getItem('basel-ds-plan-v4'))).toBe('older');
  await page.evaluate(async () => (await import('/src/planStorage.ts')).clearOwnerBrowserData());
  expect(await page.evaluate(key => localStorage.getItem(key + ':recovery'), key)).toBeNull();
});
for (const blocked of [true, false]) {
  test('preserves the primary when recovery storage is ' + (blocked ? 'denied' : 'occupied'), async ({ page }) => {
    await page.addInitScript(({ key, raw, blocked }) => {
      localStorage.setItem(key, raw);
      if (!blocked) localStorage.setItem(key + ':recovery', 'first');
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function (name, data) {
        if (blocked && name === key + ':recovery') throw new DOMException('Quota exceeded');
        set.call(this, name, data);
      };
    }, { key, raw, blocked });
    await page.goto('/');
    await expect(page.getByText(/Changes may not persist/)).toBeVisible();
    await expect(page.getByRole('button', { name: /Download unreadable plan/ })).toHaveCount(blocked ? 1 : 2);
    expect(await page.evaluate(key => [localStorage.getItem(key), localStorage.getItem(key + ':recovery')], key))
      .toEqual([raw, blocked ? null : 'first']);
  });
}

test('distinct legacy data cannot resurrect a cleared board', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(key => {
    localStorage.setItem(key, JSON.stringify({ s1: ['ML-45401'] }));
    localStorage.setItem('basel-ds-plan-v5', JSON.stringify({ s2: ['ML-17165'] }));
  }, key);
  await page.reload();
  await expect(page.locator('.semester-grid')).toContainText('Bioinformatics Algorithms');
  const empty = JSON.stringify({ s1: [], s2: [], s3: [], s4: [] });
  await page.evaluate(([key, empty]) => localStorage.setItem(key, empty), [key, empty]);
  await page.reload();
  await expect(page.locator('.semester-grid')).toBeVisible();
  expect(await page.evaluate(key => localStorage.getItem(key), key)).toBe(empty);
  expect(await page.evaluate(() => localStorage.getItem('basel-ds-plan-v5'))).toContain('ML-17165');
});

test('retains retired course IDs when autosave normalizes the board', async ({ page }) => {
  await page.goto('/');
  const original = JSON.stringify({ s1: ['RETIRED-01'] });
  await page.evaluate(([key, data]) => localStorage.setItem(key, data), [key, original]);
  await page.reload();
  await expect(page.getByText(/Dropped 1 unknown/)).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Download unreadable plan' })).toBeVisible();
  expect(await page.evaluate(key => localStorage.getItem(key + ':recovery'), key)).toBe(original);
});
