import { createRequire } from 'node:module';
import { expect, test } from '@playwright/test';

const axePath = createRequire(import.meta.url).resolve('axe-core/axe.min.js');

for (const width of [390, 1280]) {
  for (const theme of ['light', 'dark']) {
    test(`Course Discovery roadmap contrast and keyboard scrolling (${theme}, ${width}px)`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width, height: 800 });
      await page.addInitScript(theme => localStorage.setItem('basel-ds-theme', JSON.stringify(theme)), theme);
      await page.addInitScript({ path: axePath });
      await page.goto('/');
      await expect(page.locator('body')).toHaveClass(new RegExp(`\\b${theme}\\b`));

      const discovery = page.getByRole('button', { name: 'Course Discovery', exact: true });
      await discovery.press('Enter');
      const roadmap = page.getByRole('dialog', { name: 'Degree requirements roadmap' });
      const close = roadmap.getByRole('button', { name: 'Return to Planner' });
      const scroll = roadmap.getByRole('region', { name: 'Roadmap courses' });
      await expect(close).toBeFocused();
      await expect(roadmap).toHaveCSS('opacity', '1');
      const violations = await roadmap.evaluate(async element => {
        const { axe } = window as Window & { axe?: typeof import('axe-core') };
        if (!axe) throw new Error('axe did not load');
        const { violations } = await axe.run(element, { runOnly: { type: 'rule', values: ['color-contrast'] } });
        return violations.map(rule => rule.nodes.map(node => node.failureSummary));
      });
      expect.soft(violations).toEqual([]);

      await page.keyboard.press('Tab');
      await expect(scroll).toBeFocused();
      await expect(scroll).toHaveCSS('outline-style', 'solid');
      await page.keyboard.press('End');
      await expect.poll(() => scroll.evaluate(el => el.scrollHeight - el.clientHeight - el.scrollTop)).toBeLessThanOrEqual(2);
      await expect(close).toBeInViewport({ ratio: 1 });
      await page.keyboard.press('Home');
      await expect.poll(() => scroll.evaluate(el => el.scrollTop)).toBe(0);
      await expect(roadmap.getByRole('heading', { name: 'Conditional Admission' })).toBeInViewport();

      const detailsButton = roadmap.getByRole('button', { name: 'Read Details', exact: true }).first();
      await detailsButton.press('Enter');
      const details = roadmap.getByRole('dialog');
      await expect(details.getByRole('button', { name: 'Close', exact: true })).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(details).toHaveCount(0);
      await expect(detailsButton).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(roadmap).toHaveCount(0);
      await expect(discovery).toBeFocused();
    });
  }
}
