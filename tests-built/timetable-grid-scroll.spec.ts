import { createRequire } from 'node:module';
import { expect, test } from '@playwright/test';
import { loadExampleOutline } from '../tests/helpers';

const axePath = createRequire(import.meta.url).resolve('axe-core/axe.min.js');

for (const theme of ['light', 'dark']) {
  test(`Weekly timetable overflow can be scrolled by keyboard (${theme})`, async ({ page }) => {
    await page.setViewportSize({ width: 740, height: 720 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript(value =>
      localStorage.setItem('basel-ds-theme', JSON.stringify(value)), theme);
    await page.addInitScript({ path: axePath });
    await page.goto('/');
    await loadExampleOutline(page);
    await page.getByRole('button', { name: 'Timetable view' }).click();
    const opener = page.getByRole('button', { name: 'Show campus map and route' });
    const grid = page.getByRole('region', { name: 'Weekly timetable grid' });
    await opener.focus();
    await page.keyboard.press('Tab');
    await expect(grid).toBeFocused();
    await expect(grid).toHaveCSS('outline-style', 'solid');
    expect(await grid.evaluate(el => el.scrollWidth - el.clientWidth)).toBeGreaterThan(0);

    await page.keyboard.press('ArrowRight');
    await expect.poll(() => grid.evaluate(el => el.scrollLeft)).toBeGreaterThan(0);
    await page.keyboard.press('ArrowLeft');
    await expect.poll(() => grid.evaluate(el => el.scrollLeft)).toBe(0);
    await page.keyboard.press('Tab');
    await expect(grid.getByRole('button').first()).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(grid).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(opener).toBeFocused();

    const violations = await grid.evaluate(async element => {
      const { axe } = window as Window & { axe?: typeof import('axe-core') };
      if (!axe) throw new Error('axe did not load');
      return (await axe.run(element, { runOnly: ['scrollable-region-focusable'] })).violations;
    });
    expect(violations).toEqual([]);

    for (const width of [1280, 390]) {
      await page.setViewportSize({ width, height: 720 });
      await expect(grid).toHaveCount(0);
      await expect(page.locator('.timetable-scroll')).not.toHaveAttribute('tabindex', '0');
    }
    await page.setViewportSize({ width: 740, height: 720 });
    await expect(grid).toHaveAttribute('tabindex', '0');
  });
}
