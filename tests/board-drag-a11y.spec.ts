import { createRequire } from 'node:module';
import { expect, test, type Page } from '@playwright/test';
import { loadExampleOutline } from './helpers';

const axePath = createRequire(import.meta.url).resolve('axe-core/axe.min.js');

async function expectNoNestedControls(page: Page) {
  const violations = await page.locator('.board-layout').evaluate(async (board) => {
    const { axe } = window as Window & { axe: typeof import('axe-core') };
    const results = await axe.run(board, { runOnly: ['nested-interactive'] });
    return results.violations.flatMap(violation => violation.nodes.map(node => node.target));
  });
  expect(violations).toEqual([]);
}

for (const width of [1280, 390]) {
  for (const theme of ['light', 'dark']) {
    test(`course board separates drag handles from card actions (${theme}, ${width}px)`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.addInitScript(theme => localStorage.setItem('basel-ds-theme', JSON.stringify(theme)), theme);
      await page.route('**/__board-axe.js', route => route.fulfill({ path: axePath, contentType: 'text/javascript' }));
      await page.goto('/');
      await expect(page.locator('body')).toHaveClass(new RegExp(`\\b${theme}\\b`));
      await expect(page.locator('.board-layout')).toBeVisible();
      await page.addScriptTag({ url: '/__board-axe.js' });
      await expectNoNestedControls(page);

      await loadExampleOutline(page);
      const card = page.locator('.semester-grid .course-card').first();
      await expect(card).toBeVisible();
      await expectNoNestedControls(page);

      const handle = card.getByRole('button', { name: /^Drag / });
      if (width === 390) {
        await expect(handle).toHaveCount(0);
        await expect(card.getByRole('combobox', { name: /^Move / })).toBeVisible();
        return;
      }

      // The handle gets a visible focus ring; Tab still reaches a separate control.
      await handle.focus();
      await page.keyboard.press('Tab');
      await expect(card.getByRole('button', { name: /^Copy course code/ })).toBeFocused();
      await page.keyboard.press('Shift+Tab');
      await expect(handle).toBeFocused();
      await expect(handle).toHaveCSS('outline-style', 'solid');
      await expect(handle).toHaveCSS('outline-width', '2px');

      const plan = () => page.evaluate(() => localStorage.getItem('basel-plan-v7:data-science'));
      const before = await plan();
      await page.keyboard.press('Space');
      await expect(handle).toHaveCSS('cursor', 'grabbing');
      await page.keyboard.press('Escape');
      await expect(handle).toBeFocused();
      await expect(handle).toHaveCSS('cursor', 'grab');
      expect(await plan()).toEqual(before);

      const semester = page.locator('.semester-grid .semester-drop').first();
      const cards = semester.locator('.course-card');
      const firstId = await cards.nth(0).getAttribute('data-rfd-draggable-id');
      const secondId = await cards.nth(1).getAttribute('data-rfd-draggable-id');
      await page.keyboard.press('Space');
      await expect(handle).toHaveCSS('cursor', 'grabbing');
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Space');
      await expect(cards.nth(0)).toHaveAttribute('data-rfd-draggable-id', secondId!);
      await expect(cards.nth(1)).toHaveAttribute('data-rfd-draggable-id', firstId!);
      await expect(cards.nth(1).getByRole('button', { name: /^Drag / })).toBeFocused();
    });
  }
}
