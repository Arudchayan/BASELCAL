import { createRequire } from 'node:module';
import { expect, test } from '@playwright/test';

const axePath = createRequire(import.meta.url).resolve('axe-core/axe.min.js');

for (const width of [390, 1280]) {
  for (const theme of ['light', 'dark']) {
    test(`names each Course Discovery wishlist toggle and keeps keyboard focus (${theme}, ${width}px)`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.addInitScript(theme => localStorage.setItem('basel-ds-theme', JSON.stringify(theme)), theme);
      await page.addInitScript({ path: axePath });
      await page.goto('/');
      await page.getByRole('button', { name: /Course Discovery/i }).click();
      const roadmap = page.getByRole('dialog', { name: 'Degree requirements roadmap' });
      const switches = roadmap.getByRole('button', { name: /^Wishlist: / });
      await expect(switches.nth(1)).toBeVisible();
      const names = await switches.evaluateAll(elements => elements.slice(0, 2).map(el => el.getAttribute('aria-label')));
      expect(names[0]).not.toBe(names[1]);
      const first = roadmap.getByRole('button', { name: names[0]!, exact: true, pressed: false });
      const second = roadmap.getByRole('button', { name: names[1]!, exact: true, pressed: false });

      await first.focus();
      await page.keyboard.press('Space');
      const selected = roadmap.getByRole('button', { name: names[0]!, exact: true, pressed: true });
      await expect(selected).toBeFocused();
      const violations = await selected.evaluate(async element => {
        const { axe } = window as Window & { axe: typeof import('axe-core') };
        const { violations } = await axe.run(element, { runOnly: ['button-name', 'aria-valid-attr-value'] });
        return violations.map(rule => rule.id);
      });
      expect(violations).toEqual([]);
      await expect(second).toBeVisible();
      await expect(page.getByRole('dialog')).toHaveCount(1);

      await page.keyboard.press('Enter');
      await expect(first).toBeFocused();
      await expect(second).toBeVisible();
      await expect(page.getByRole('dialog')).toHaveCount(1);
    });
  }
}
