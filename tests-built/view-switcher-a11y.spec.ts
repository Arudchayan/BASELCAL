import { createRequire } from 'node:module';
import { expect, test } from '@playwright/test';

const axePath = createRequire(import.meta.url).resolve('axe-core/axe.min.js');

for (const width of [390, 1280]) {
  for (const theme of ['light', 'dark']) {
    test(`View switcher labels are readable and keyboard usable (${theme}, ${width}px)`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width, height: 844 });
      await page.addInitScript(value => localStorage.setItem('basel-ds-theme', JSON.stringify(value)), theme);
      await page.addInitScript({ path: axePath });
      await page.addInitScript(() => {
        const observer = new MutationObserver(() => {
          const nav = document.querySelector<HTMLElement>('.topnav');
          if (!nav) return;
          document.documentElement.dataset.initialNavOpacity = nav.style.opacity;
          observer.disconnect();
        });
        observer.observe(document, { childList: true, subtree: true });
      });
      await page.goto('/');
      await expect(page.locator('body')).toHaveClass(new RegExp(`\\b${theme}\\b`));
      await expect(page.locator('html')).toHaveAttribute('data-initial-nav-opacity', '1');
      await expect(page.locator('.topnav')).toHaveCSS('opacity', '1');
      const group = page.getByRole('group', { name: 'View mode' });
      const board = group.getByRole('button', { name: 'Board view' });
      const timetable = group.getByRole('button', { name: 'Timetable view' });

      const contrast = () => group.evaluate(async element => {
        const { axe } = window as Window & { axe?: typeof import('axe-core') };
        if (!axe) throw new Error('axe did not load');
        const { violations } = await axe.run(element, { runOnly: { type: 'rule', values: ['color-contrast'] } });
        return violations.flatMap(rule => rule.nodes.map(node => node.failureSummary));
      });
      await expect(board).toHaveAttribute('aria-pressed', 'true');
      await expect(timetable).toHaveAttribute('aria-pressed', 'false');
      expect.soft(await contrast()).toEqual([]);

      await board.focus();
      await page.keyboard.press('Tab');
      await expect(timetable).toBeFocused();
      await expect(timetable).toHaveCSS('outline-style', 'solid');
      await page.keyboard.press('Enter');
      await expect(timetable).toHaveAttribute('aria-pressed', 'true');
      await expect(board).toHaveAttribute('aria-pressed', 'false');
      expect.soft(await contrast()).toEqual([]);

      await page.keyboard.press('Shift+Tab');
      await expect(board).toBeFocused();
      await expect(board).toHaveCSS('outline-style', 'solid');
      await page.keyboard.press('Space');
      await expect(board).toHaveAttribute('aria-pressed', 'true');
    });
  }
}
