import { createRequire } from 'node:module';
import { expect, test, type Locator } from '@playwright/test';
import { loadExampleOutline } from './helpers';

const axePath = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

async function seriousViolations(dialog: Locator) {
  return dialog.evaluate(async (element, tags) => {
    const { axe } = window as Window & { axe?: typeof import('axe-core') };
    if (!axe) throw new Error('axe did not load');
    const results = await axe.run(element, { runOnly: { type: 'tag', values: tags } });
    return results.violations
      .filter(({ impact }) => impact === 'serious' || impact === 'critical')
      .map(({ id, impact, nodes }) => ({ id, impact, targets: nodes.map(({ target }) => target) }));
  }, tags);
}

for (const width of [390, 1280]) {
  for (const theme of ['light', 'dark']) {
    test(`Share announces clipboard results and preserves focus (${theme}, ${width}px)`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width, height: 844 });
      await page.addInitScript(theme => {
        localStorage.setItem('basel-ds-theme', JSON.stringify(theme));
        let writes = 0;
        Object.defineProperty(navigator, 'clipboard', {
          configurable: true,
          value: { async writeText() { if (++writes > 1) throw new Error('Clipboard denied'); } },
        });
      }, theme);
      await page.goto('/');
      await loadExampleOutline(page);
      await expect(page.locator('body')).toHaveClass(new RegExp(`\\b${theme}\\b`));
      const more = page.getByRole('button', { name: 'More', exact: true });
      const opener = page.getByRole('button', { name: 'Share plan', exact: true });
      if (width === 390) await more.click();
      await opener.focus();
      await page.keyboard.press('Enter');

      const dialog = page.getByRole('dialog', { name: 'Share plan', exact: true });
      const close = dialog.getByRole('button', { name: 'Close', exact: true });
      const copy = dialog.getByRole('button', { name: 'Copy link', exact: true });
      const status = dialog.locator('.share-copy-feedback').getByRole('status');
      await expect(close).toBeFocused();
      // A pointer click on dialog chrome can focus the dialog rather than a control.
      await dialog.getByRole('heading', { name: 'Share plan' }).click();
      await expect(dialog).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(close).toBeFocused();
      await dialog.getByRole('heading', { name: 'Share plan' }).click();
      await expect(dialog).toBeFocused();
      await page.keyboard.press('Shift+Tab');
      await expect(copy).toBeFocused();
      await expect(status).toBeEmpty();
      await page.keyboard.press('Enter');
      await expect(status).toHaveText('Share link copied.');
      await expect(copy).toBeFocused();
      await page.route('**/__baselcal-test-axe.js', route => route.fulfill({ path: axePath, contentType: 'application/javascript' }));
      await page.addScriptTag({ url: '/__baselcal-test-axe.js' });
      expect(await seriousViolations(dialog)).toEqual([]);

      await dialog.getByRole('checkbox', { name: 'Include completion in share link' }).check();
      await expect(status).toBeEmpty();
      await copy.focus();
      await page.keyboard.press('Enter');
      await expect(status).toContainText('Copy unavailable');
      await expect(copy).toBeFocused();
      const manual = dialog.getByRole('textbox', { name: 'Copy this share link manually' });
      await page.keyboard.press('Tab');
      await expect(manual).toBeFocused();
      const value = await manual.inputValue();
      expect(value).toMatch(/^https?:\/\//);
      expect(await manual.evaluate((input: HTMLInputElement) => [input.selectionStart, input.selectionEnd])).toEqual([0, value.length]);
      expect(await seriousViolations(dialog)).toEqual([]);
      await page.keyboard.press('Tab');
      await expect(close).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(dialog).not.toBeVisible();
      await expect(width === 390 ? more : opener).toBeFocused();
    });
  }
}
