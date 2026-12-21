import { expect, test } from '@playwright/test';
import { loadExampleOutline } from '../tests/helpers';

for (const width of [390, 1280]) {
  for (const theme of ['light', 'dark']) {
    test(`Share preview scrolls by keyboard without losing access to Copy (${theme}, ${width}px)`, async ({ page }) => {
      await page.setViewportSize({ width, height: 650 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.addInitScript(theme => {
        localStorage.setItem('basel-ds-theme', JSON.stringify(theme));
        Object.defineProperty(navigator, 'clipboard', {
          configurable: true,
          value: { async writeText() {} },
        });
      }, theme);
      await page.goto('/');
      await loadExampleOutline(page);
      const more = page.getByRole('button', { name: 'More', exact: true });
      if (width === 390) await more.press('Enter');
      const opener = page.getByRole('button', { name: 'Share plan', exact: true });
      await opener.press('Enter');

      const dialog = page.getByRole('dialog', { name: 'Share plan' });
      const close = dialog.getByRole('button', { name: 'Close', exact: true });
      const enableCompletion = dialog.getByRole('checkbox', { name: 'Include completion in share link' });
      const preview = dialog.getByRole('region', { name: 'Courses in this share' });
      await expect(close).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(enableCompletion).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(preview).toBeFocused();
      await expect(preview).toHaveCSS('outline-style', 'solid');
      expect(await preview.evaluate(el => el.scrollHeight)).toBeGreaterThan(await preview.evaluate(el => el.clientHeight));

      await page.keyboard.press('End');
      await expect.poll(() => preview.evaluate(el => el.scrollHeight - el.clientHeight - el.scrollTop)).toBeLessThanOrEqual(2);
      await expect(preview.getByRole('listitem').last()).toBeInViewport({ ratio: 0.5 });
      await expect(close).toBeInViewport({ ratio: 1 });
      await page.keyboard.press('Home');
      await expect.poll(() => preview.evaluate(el => el.scrollTop)).toBe(0);

      await page.keyboard.press('Tab');
      const copy = dialog.getByRole('button', { name: 'Copy link' });
      await expect(copy).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(dialog.getByRole('status').filter({ hasText: 'Share link copied.' })).toBeVisible();
      await expect(copy).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
      await expect(width === 390 ? more : opener).toBeFocused();
    });
  }
}
