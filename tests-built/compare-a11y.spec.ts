import { createRequire } from 'node:module';
import { expect, test } from '@playwright/test';

const axePath = createRequire(import.meta.url).resolve('axe-core/axe.min.js');

for (const width of [390, 1280]) {
  for (const theme of ['light', 'dark']) {
    test(`Comparison results scroll by keyboard while Close stays visible (${theme}, ${width}px)`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width, height: 650 });
      await page.addInitScript(theme => {
        localStorage.setItem('basel-ds-theme', JSON.stringify(theme));
        localStorage.setItem('basel-shortlist-v7:data-science', JSON.stringify(['S-17164', 'S-67924', 'S-45402']));
      }, theme);
      await page.addInitScript({ path: axePath });
      await page.goto('/');
      if (width === 390) await page.locator('summary.catalog-summary').click();
      await page.getByRole('checkbox', { name: 'Wishlist only' }).check();
      const picker = page.getByRole('group', { name: 'Compare 2 or 3 wishlist courses' });
      for (const option of await picker.getByRole('checkbox').all()) await option.check();
      const opener = picker.getByRole('button', { name: 'Compare selected courses' });
      await opener.press('Enter');
      const dialog = page.getByRole('dialog', { name: 'Compare courses' });
      const close = dialog.getByRole('button', { name: 'Close comparison' });
      const results = dialog.getByRole('region', { name: 'Comparison details' });
      await expect(close).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(dialog.getByLabel('Check against semester')).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(results).toBeFocused();
      await expect(results).toHaveCSS('outline-style', 'solid');
      await page.keyboard.press('End');
      await expect.poll(() => results.evaluate(el => el.scrollHeight - el.clientHeight - el.scrollTop)).toBeLessThanOrEqual(2);
      expect(await results.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
      await expect(close).toBeInViewport({ ratio: 1 });
      await page.keyboard.press('Home');
      await expect.poll(() => results.evaluate(el => el.scrollTop)).toBe(0);
      const findings = await dialog.evaluate(async el => {
        const { axe } = window as Window & { axe?: typeof import('axe-core') };
        if (!axe) throw new Error('axe did not load');
        const { violations } = await axe.run(el, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } });
        return violations.filter(v => v.impact === 'serious' || v.impact === 'critical')
          .flatMap(v => v.nodes.map(node => [v.id, node.target, node.failureSummary]));
      });
      expect(findings).toEqual([]);
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
      await expect(opener).toBeFocused();
    });
  }
}
