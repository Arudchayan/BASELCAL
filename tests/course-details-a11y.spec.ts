import { createRequire } from 'node:module';
import { expect, test } from '@playwright/test';

const axePath = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

for (const width of [1280, 390]) {
  for (const theme of ['light', 'dark']) {
    test(`Course Details scrolls and keeps keyboard focus (${theme}, ${width}px)`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width, height: 720 });
      await page.addInitScript(theme => localStorage.setItem('basel-ds-theme', JSON.stringify(theme)), theme);
      await page.addInitScript({ path: axePath });
      await page.goto('/');
      await expect(page.locator('body')).toHaveClass(new RegExp(`\\b${theme}\\b`));

      if (width === 390) {
        await page.locator('summary.catalog-summary').focus();
        await page.keyboard.press('Enter');
        await expect(page.locator('details.catalog-panel')).toHaveJSProperty('open', true);
      }

      const opener = page.getByRole('button', { name: 'Details for Analysis I', exact: true }).first();
      await opener.focus();
      await page.keyboard.press('Enter');
      const dialog = page.getByRole('dialog', { name: 'Analysis I', exact: true });
      const close = dialog.getByRole('button', { name: 'Close course details' });
      const content = dialog.getByRole('region', { name: 'Course information' });
      const official = dialog.getByRole('link', { name: /Open / }).last();

      await expect(close).toBeFocused();
      const scan = () => dialog.evaluate(async (element, tags) => {
        const { axe } = window as Window & { axe?: typeof import('axe-core') };
        if (!axe) throw new Error('axe did not load');
        const results = await axe.run(element, { runOnly: { type: 'tag', values: tags } });
        return results.violations.map(({ id, impact, nodes }) => ({ id, impact, targets: nodes.map(({ target, failureSummary }) => ({ target, failureSummary })) }));
      }, tags);
      expect(await scan()).toEqual([]);

      await page.keyboard.press('Tab');
      await expect(content).toBeFocused();
      await expect(content).toHaveCSS('outline-style', 'solid');
      expect(await content.evaluate(element => element.scrollTop)).toBe(0);
      await page.keyboard.press('End');
      await expect.poll(() => content.evaluate(element => element.scrollTop)).toBeGreaterThan(0);
      await expect(official).toBeInViewport({ ratio: 1 });
      await expect(close).toBeInViewport({ ratio: 1 });
      expect(await scan()).toEqual([]);

      await page.keyboard.press('Shift+Tab');
      await expect(close).toBeFocused();
      await page.keyboard.press('Shift+Tab');
      await expect(official).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(close).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
      await expect(opener).toBeFocused();
    });
  }
}
