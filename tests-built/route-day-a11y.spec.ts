import { createRequire } from 'node:module';
import { expect, test } from '@playwright/test';

const axePath = createRequire(import.meta.url).resolve('axe-core/axe.min.js');

for (const width of [390, 1280]) {
  test(`Campus route days use one tab stop and arrow navigation (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 840 });
    await page.route('https://tile.openstreetmap.org/**', route => route.abort());
    await page.addInitScript(() => {
      localStorage.setItem('basel-active-programme-v1', 'data-science');
      localStorage.setItem('basel-plan-v7:data-science', JSON.stringify({ s1: ['AD-10489-1', 'S-15731', 'E-55662', 'AD-62060'] }));
    });
    await page.addInitScript({ path: axePath });
    await page.goto('/');
    await page.getByRole('button', { name: 'Timetable view' }).click();
    await page.getByLabel('Timetable week date').fill('2026-09-14');
    await page.getByRole('button', { name: 'Show campus map and route' }).click();
    const days = page.getByRole('tablist', { name: 'Route day' });
    const first = days.getByRole('tab').first();
    const friday = days.getByRole('tab', { name: 'Friday', exact: true });
    await expect(first).toHaveAttribute('tabindex', '0');
    await expect(friday).toHaveAttribute('tabindex', '-1');
    await page.getByRole('button', { name: 'Set home pin' }).focus();
    await page.keyboard.press('Tab');
    await expect(first).toBeFocused();
    await expect(first).toHaveCSS('outline-style', 'solid');
    await page.keyboard.press('ArrowLeft');
    await expect(friday).toBeFocused();
    const fridayRoute = page.getByRole('tabpanel', { name: 'Friday', exact: true });
    await expect(fridayRoute).toContainText('Multimedia Retrieval');
    await expect(friday).toHaveAttribute('aria-selected', 'true');
    await expect(first).toHaveAttribute('tabindex', '-1');
    await page.keyboard.press('ArrowRight');
    await expect(first).toBeFocused();
    await page.keyboard.press('End');
    await expect(friday).toBeFocused();
    await page.keyboard.press('Home');
    await expect(first).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(days.getByRole('tab').nth(1)).toBeFocused();
    await page.keyboard.press('End');
    await page.keyboard.press('Tab');
    await expect(fridayRoute).toBeFocused();
    await expect(page.getByRole('tabpanel')).toHaveCount(1);
    await page.keyboard.press('Shift+Tab');
    await expect(friday).toBeFocused();
    const serious = await days.evaluate(async element => {
      const { axe } = window as Window & { axe?: typeof import('axe-core') };
      if (!axe) throw new Error('axe did not load');
      const { violations } = await axe.run(element, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } });
      return violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => v.id);
    });
    expect(serious).toEqual([]);
  });
}
