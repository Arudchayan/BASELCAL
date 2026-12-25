import { createRequire } from 'node:module';
import { expect, test } from '@playwright/test';

const axePath = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

for (const width of [390, 1280]) {
  for (const theme of ['light', 'dark']) {
    test(`replacing a plan requires moving focus off Cancel (${width}px, ${theme})`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.addInitScript(theme => {
        localStorage.setItem('basel-ds-theme', JSON.stringify(theme));
        localStorage.setItem('basel-plan-v7:data-science', JSON.stringify({ s1: ['E-53822'], s2: [], s3: [], s4: [] }));
      }, theme);
      await page.goto('/');
      await expect(page.locator('body')).toHaveClass(new RegExp(`\\b${theme}\\b`));
      const more = page.locator('button[aria-controls="topnav-more-panel"]');
      const opener = page.getByRole('button', { name: 'Load example outline', exact: true });
      const dialog = page.getByRole('dialog', { name: /^Load .+\?$/ });
      const cancel = dialog.getByRole('button', { name: 'Cancel' });
      const replace = dialog.getByRole('button', { name: 'Load example outline', exact: true });
      const original = page.locator('.semester-grid .course-card').getByText('Deep Learning for Medical Image Analysis', { exact: true });
      const sample = page.locator('.semester-grid .course-card').getByText('Numerical Methods for Partial Differential Equations', { exact: true });
      await expect(original).toHaveCount(1);
      const open = async () => {
        if (width === 390) await more.press('Enter');
        await opener.press('Enter');
        await expect(cancel).toBeFocused();
      };

      await open();
      await expect(dialog).toHaveAccessibleDescription(/^This replaces your board and uses the Fall 2026 start\./);
      await page.route('**/__baselcal-test-axe.js', route => route.fulfill({ path: axePath, contentType: 'application/javascript' }));
      await page.addScriptTag({ url: '/__baselcal-test-axe.js' });
      const violations = await dialog.evaluate(async (node, tags) => {
        const { axe } = window as Window & { axe: typeof import('axe-core') };
        const result = await axe.run(node, { runOnly: { type: 'tag', values: tags } });
        return result.violations.map(({ id, nodes }) => ({ id, targets: nodes.map(item => item.target) }));
      }, tags);
      expect(violations).toEqual([]);
      await page.keyboard.press('Shift+Tab');
      await expect(replace).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(cancel).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(dialog).toHaveCount(0);
      await expect(width === 390 ? more : opener).toBeFocused();
      await expect(original).toHaveCount(1);
      await expect(sample).toHaveCount(0);

      await open();
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
      await expect(width === 390 ? more : opener).toBeFocused();
      await expect(original).toHaveCount(1);
      await expect(sample).toHaveCount(0);

      await open();
      await page.keyboard.press('Tab');
      await expect(replace).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(dialog).toHaveCount(0);
      await expect(sample).toHaveCount(1);
      await expect(original).toHaveCount(0);
    });
  }
}
