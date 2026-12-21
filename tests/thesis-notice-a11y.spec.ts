import { createRequire } from 'node:module';
import { expect, test } from '@playwright/test';
import { loadExampleOutline } from './helpers';

const axePath = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
for (const width of [390, 1280]) {
  for (const theme of ['light', 'dark']) {
    test(`thesis gate text remains readable in ${theme} at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.addInitScript(theme => {
        localStorage.setItem('basel-ds-theme', JSON.stringify(theme));
      }, theme);
      await page.addInitScript({ path: axePath });
      await page.goto('/');
      await expect(page.locator('body')).toHaveClass(new RegExp(`\\b${theme}\\b`));
      await loadExampleOutline(page);
      const label = page.getByText('Thesis gate:', { exact: true });
      await expect(label).toBeVisible();
      await label.scrollIntoViewIfNeeded();
      const contrast = await label.evaluate(async node => {
        await document.fonts.ready;
        const { axe } = window as Window & { axe: typeof import('axe-core') };
        const result = await axe.run(node.parentElement!, {
          runOnly: { type: 'rule', values: ['color-contrast'] },
        });
        return {
          checked: result.passes.some(rule => rule.nodes.some(item => item.html.includes('Thesis gate:'))),
          violations: result.violations.flatMap(rule => rule.nodes.map(item => item.failureSummary)),
        };
      });
      expect(contrast.violations).toEqual([]);
      expect(contrast.checked).toBe(true);
    });
  }
}
