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
    await expect(friday).toHaveText('Friday');
    expect(await days.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await expect(first).toHaveAttribute('tabindex', '0');
    await expect(friday).toHaveAttribute('tabindex', '-1');
    await page.getByRole('button', { name: 'Set home pin' }).focus();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Exclude Home' })).toBeFocused();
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

for (const width of [390, 1280]) {
  test(`Campus route home pin mode keeps the map visible and cancels on hide (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 840 });
    await page.route('https://tile.openstreetmap.org/**', route => route.abort());
    // Public synthetic coordinate only, never a user's configured location.
    const synthetic = JSON.stringify({ lat: 47.56, lng: 7.58 });
    await page.addInitScript(seed => {
      localStorage.setItem('basel-active-programme-v1', 'data-science');
      localStorage.setItem('basel-plan-v7:data-science', JSON.stringify({ s1: ['AD-10489-1', 'S-15731'] }));
      localStorage.setItem('baselcal-home-v1', seed);
    }, synthetic);
    await page.goto('/');
    await page.getByRole('button', { name: 'Timetable view' }).click();
    await page.getByLabel('Timetable week date').fill('2026-09-14');
    await page.getByRole('button', { name: 'Show campus map and route' }).click();
    const map = page.locator('#campus-route-map');
    const pin = page.getByRole('button', { name: 'Move home pin' });
    const hide = page.getByRole('button', { name: 'Hide map' });
    const show = page.getByRole('button', { name: 'Show map' });
    const stored = () => page.evaluate(() => localStorage.getItem('baselcal-home-v1'));
    await expect(pin).toHaveAttribute('aria-pressed', 'false');
    await hide.click();
    await expect(map).toHaveCount(0);
    await pin.focus();
    await page.keyboard.press('Enter');
    await expect(map).toBeVisible();
    await expect(pin).toHaveAttribute('aria-pressed', 'true');
    await expect(pin).toBeFocused();
    await expect(page.locator('.home-privacy')).toContainText('press the pin button again to cancel');
    expect(await stored()).toBe(synthetic);
    await hide.click();
    await expect(pin).toHaveAttribute('aria-pressed', 'false');
    await show.click();
    await expect(map).toBeVisible();
    await expect(pin).toHaveAttribute('aria-pressed', 'false');
    const surface = map.locator('.leaflet-container');
    const bounds = await surface.boundingBox();
    if (!bounds) throw new Error('Expected map surface');
    const pick = { x: Math.round(bounds.width * .75), y: Math.round(bounds.height * .30) };
    await surface.click({ position: pick });
    expect(await stored()).toBe(synthetic);
    await pin.click();
    await expect(pin).toHaveAttribute('aria-pressed', 'true');
    await pin.click();
    await expect(pin).toHaveAttribute('aria-pressed', 'false');
    expect(await stored()).toBe(synthetic);
    await pin.click();
    // The outer planner stays open when a week has no classes.
    const week = page.getByLabel('Timetable week date');
    await week.fill('2026-09-07');
    await expect(page.getByText('No scheduled weekday classes for this week.')).toBeVisible();
    await expect(map).toHaveCount(0);
    await week.fill('2026-09-14');
    await expect(surface).toBeVisible();
    await expect(pin).toHaveAttribute('aria-pressed', 'false');
    await surface.click({ position: pick });
    expect(await stored()).toBe(synthetic);
    await expect(page.locator('.home-privacy')).toContainText('Opening Directions shares the route endpoints with OpenStreetMap.');
    await pin.click();
    await surface.click({ position: pick });
    await expect(pin).toHaveAttribute('aria-pressed', 'false');
    await expect.poll(stored).not.toBe(synthetic);
  });
}
