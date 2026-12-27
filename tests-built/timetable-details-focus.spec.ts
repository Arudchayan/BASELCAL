import { expect, test } from '@playwright/test';

for (const width of [390, 1280]) {
  for (const theme of ['light', 'dark']) {
    test(`Timetable details opens and restores keyboard focus (${width}px, ${theme})`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.addInitScript(value => {
        localStorage.setItem('basel-ds-theme', JSON.stringify(value));
        localStorage.setItem('basel-active-programme-v1', 'data-science');
        localStorage.setItem('basel-plan-v7:data-science', JSON.stringify({ s1: ['AD-10489-1'] }));
      }, theme);
      await page.goto('/');
      await page.getByRole('button', { name: 'Timetable view' }).click();
      await expect(page.locator('body')).toHaveClass(new RegExp(`\\b${theme}\\b`));
      await page.getByLabel('Timetable week date').fill('2026-09-14');

      const slot = page.locator(width === 390 ? '.timetable-agenda__item' : '.tt-session')
        .filter({ hasText: 'Analysis I' }).first();
      const download = slot.getByRole('button', { name: /Download calendar for Analysis I/ });
      const details = slot.getByRole('button', { name: width === 390 ? /Analysis I.*Course details/ : /Details for Analysis I/ });
      await download.focus();
      const toDetails = width === 390 ? 'Tab' : 'Shift+Tab';
      const toDownload = width === 390 ? 'Shift+Tab' : 'Tab';
      await page.keyboard.press(toDetails);
      await expect(details).toBeFocused({ timeout: 2500 });
      await expect(details).toHaveCSS('outline-style', 'solid');

      const dialog = page.getByRole('dialog');
      for (const key of ['Enter', 'Space']) {
        await page.keyboard.press(key);
        await expect(dialog.getByRole('heading', { name: 'Analysis I', exact: true })).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(dialog).toHaveCount(0);
        await expect(details).toBeFocused();
      }
      await page.keyboard.press(toDownload);
      await expect(download).toBeFocused();
      await expect(dialog).toHaveCount(0);
      await download.click();
      const preview = page.getByRole('dialog', { name: 'Calendar export preview' });
      await expect(preview).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(preview).toHaveCount(0);
      await expect(download).toBeFocused();
    });
  }
}
