import { createRequire } from 'node:module';
import { expect, test } from '@playwright/test';

const axePath = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

for (const width of [390, 1280]) {
  for (const theme of ['light', 'dark']) {
    test(`Calendar export preview scrolls and keeps focus (${theme}, ${width}px)`, async ({ page }) => {
      await page.setViewportSize({ width, height: 420 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.addInitScript(theme => {
        localStorage.setItem('basel-ds-theme', JSON.stringify(theme));
        localStorage.setItem('basel-plan-v7:data-science', JSON.stringify({ s1: ['E-53822'], s2: [], s3: [], s4: [] }));
      }, theme);
      await page.addInitScript({ path: axePath });
      await page.goto('/');
      await expect(page.locator('body')).toHaveClass(new RegExp(`\\b${theme}\\b`));
      await page.getByRole('combobox', { name: 'Start term' }).selectOption('spring-2027');
      await page.getByRole('button', { name: 'Timetable view' }).click();
      const opener = page.getByRole('button', { name: 'Export Sem 1 (.ics)' });
      const dialog = page.getByRole('dialog', { name: 'Calendar export preview' });
      const close = dialog.getByRole('button', { name: 'Close', exact: true });
      const download = dialog.getByRole('button', { name: 'Download .ics' });
      const content = dialog.getByRole('region', { name: 'Calendar export details' });
      let downloads = 0;
      page.on('download', () => downloads++);

      await opener.focus();
      await page.keyboard.press('Enter');
      await expect(close).toBeFocused();
      await page.keyboard.press('Shift+Tab');
      await expect(dialog.locator('summary')).toBeFocused();
      await page.keyboard.press('Enter');
      await page.keyboard.press('Shift+Tab');
      await expect(content).toBeFocused();
      await expect(content).toHaveCSS('outline-style', 'solid');
      await page.keyboard.press('End');
      await expect.poll(() => content.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
      await expect(download).toBeInViewport({ ratio: 1 });
      await expect(close).toBeInViewport({ ratio: 1 });
      const violations = await dialog.evaluate(async (node, tags) => {
        const { axe } = window as Window & { axe: typeof import('axe-core') };
        const result = await axe.run(node, { runOnly: { type: 'tag', values: tags } });
        return result.violations.map(({ id, impact, nodes }) => ({ id, impact, targets: nodes.map(item => item.target) }));
      }, tags);
      expect(violations).toEqual([]);
      await page.keyboard.press('Shift+Tab');
      await expect(download).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(content).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
      await expect(opener).toBeFocused();
      expect(downloads).toBe(0);
    });
  }
}
