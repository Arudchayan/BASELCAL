import { expect, test } from '@playwright/test';

const planKey = 'basel-plan-v7:data-science';
const snapshotKey = 'basel-timetable-baseline-v1:data-science';
const title = 'Numerical Methods for Partial Differential Equations';

for (const [width, theme] of [[390, 'light'], [1280, 'dark']] as const) {
  for (const blockStorage of [false, true]) {
    test(`Snapshot keeps keyboard context at ${width}px in ${theme} (${blockStorage ? 'storage denied' : 'saved'})`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width, height: 844 });
      await page.addInitScript(({ planKey, snapshotKey, theme, blockStorage }) => {
        localStorage.setItem(planKey, JSON.stringify({ s1: ['M-12246'], s2: [], s3: [], s4: [] }));
        localStorage.setItem('basel-ds-theme', JSON.stringify(theme));
        if (blockStorage) {
          const write = Storage.prototype.setItem;
          Storage.prototype.setItem = function(key: string, value: string) {
            if (key === snapshotKey) throw new DOMException('Synthetic quota failure', 'QuotaExceededError');
            return write.call(this, key, value);
          };
        }
      }, { planKey, snapshotKey, theme, blockStorage });
      await page.goto('/');
      const read = (key: string) => page.evaluate(k => localStorage.getItem(k), key);
      const opener = page.getByRole('button', { name: `Details for ${title}`, exact: true });
      await opener.press('Enter');
      const dialog = page.getByRole('dialog', { name: title });
      const summary = dialog.getByText('Timetable changes', { exact: true });
      await summary.press('Enter');
      const plan = await read(planKey);
      const save = dialog.getByRole('button', { name: 'Save timetable snapshot' });
      await save.press('Enter');
      if (blockStorage) {
        await expect(dialog.getByRole('alert')).toContainText('Could not save');
        await expect(save).toBeFocused();
        expect(await read(snapshotKey)).toBeNull();
      } else {
        await expect(save).toHaveCount(0);
        await expect(summary).toBeFocused();
        await expect(dialog.getByRole('status').filter({ hasText: 'Timetable snapshot saved.' })).toBeVisible();
        expect(JSON.parse((await read(snapshotKey)) ?? '{}').section).toBe('M-12246');
      }
      expect(await read(planKey)).toBe(plan);
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
      await expect(opener).toBeFocused();
    });
  }
}
