import { createRequire } from 'node:module';
import { expect, test } from '@playwright/test';

const axePath = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

for (const width of [1280, 390]) {
  for (const theme of ['light', 'dark']) {
    test(`Course Discovery returns to the same card (${theme}, ${width}px)`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width, height: 800 });
      await page.addInitScript(theme => localStorage.setItem('basel-ds-theme', JSON.stringify(theme)), theme);
      await page.addInitScript({ path: axePath });
      await page.goto('/');
      await expect(page.locator('body')).toHaveClass(new RegExp(`\\b${theme}\\b`));

      const discovery = page.getByRole('button', { name: 'Course Discovery', exact: true });
      await discovery.focus();
      await page.keyboard.press('Enter');
      const roadmap = page.getByRole('dialog', { name: 'Degree requirements roadmap' });
      await expect(roadmap.getByRole('button', { name: 'Return to Planner' })).toBeFocused();
      const opener = roadmap.getByRole('button', { name: 'Read Details', exact: true }).first();
      await opener.focus();
      await page.keyboard.press('Enter');

      const details = roadmap.getByRole('dialog');
      const close = details.getByRole('button', { name: 'Close', exact: true });
      const wishlist = details.getByRole('button', { name: 'Add to Wishlist', exact: true });
      const content = details.getByRole('region', { name: 'Course information' });

      await expect(close).toBeFocused();
      await expect(roadmap).toHaveCSS('opacity', '1');
      await expect(details).toHaveCSS('opacity', '1');
      await expect(roadmap.locator('.explorer-backdrop')).toHaveCSS('opacity', '1');
      const scan = () => details.evaluate(async (element, tags) => {
        const { axe } = window as Window & { axe?: typeof import('axe-core') };
        if (!axe) throw new Error('axe did not load');
        const results = await axe.run(element, { runOnly: { type: 'tag', values: tags } });
        return results.violations.map(({ id, impact, nodes }) => ({ id, impact, targets: nodes.map(({ target, failureSummary }) => ({ target, failureSummary })) }));
      }, tags);
      expect(await scan()).toEqual([]);

      await page.keyboard.press('Shift+Tab');
      await expect(wishlist).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(close).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(details).toHaveCount(0);
      await expect(opener).toBeFocused();

      await page.keyboard.press('Enter');
      await expect(close).toBeFocused();
      await expect(details).toHaveCSS('opacity', '1');
      await expect(roadmap.locator('.explorer-backdrop')).toHaveCSS('opacity', '1');
      await page.keyboard.press('Tab');
      await expect(content).toBeFocused();
      await expect(content).toHaveCSS('outline-style', 'solid');
      if (width === 390) {
        await page.keyboard.press('End');
        await expect.poll(() => content.evaluate(element => element.scrollTop)).toBeGreaterThan(0);
        await expect(close).toBeInViewport({ ratio: 1 });
        expect(await scan()).toEqual([]);
      }

      await page.keyboard.press('Shift+Tab');
      await expect(close).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(details).toHaveCount(0);
      await expect(opener).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(roadmap).toHaveCount(0);
      await expect(discovery).toBeFocused();
    });
  }
}
