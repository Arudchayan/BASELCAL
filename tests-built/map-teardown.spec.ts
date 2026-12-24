import { expect, test } from '@playwright/test';
import { loadExampleOutline } from '../tests/helpers';

for (const width of [390, 1280]) {
  for (const trigger of ['switch route day', 'zoom in'] as const) {
    test(`Campus map can hide and reopen immediately after ${trigger} (${width}px)`, async ({ page }) => {
      await page.setViewportSize({ width, height: 720 });
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await page.route('https://tile.openstreetmap.org/**', route => route.abort());
      const errors: string[] = [];
      page.on('pageerror', error => errors.push(error.stack ?? error.message));
      await page.goto('/');
      await loadExampleOutline(page);
      await page.getByRole('button', { name: 'Timetable view' }).click();
      await page.getByLabel('Timetable week date').fill('2026-09-21');
      await page.getByRole('button', { name: 'Show campus map and route' }).click();
      const map = page.locator('.leaflet-container');
      const days = page.getByRole('tablist', { name: 'Route day' }).getByRole('tab');
      const hide = page.getByRole('button', { name: 'Hide map', exact: true });
      const show = page.getByRole('button', { name: 'Show map', exact: true });
      await expect(map).toBeVisible();
      expect(await days.count()).toBeGreaterThan(1);
      for (let i = 0; i < 4; i++) {
        const target = trigger === 'zoom in'
          ? map.getByRole('button', { name: 'Zoom in' })
          : page.getByRole('tab', { selected: false }).first();
        if (trigger === 'zoom in') await expect(target).not.toHaveClass(/leaflet-disabled/);
        await target.evaluate(el => el.click());
        await hide.evaluate(async el => {
          // Give the browser a frame to start zoom, then hide before it ends.
          await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
          el.click();
        });
        await expect(map).toHaveCount(0);
        await show.click();
        await expect(map).toBeVisible();
      }
      // Wait past Leaflet 1.9.4’s 250 ms zoom completion fallback.
      await page.waitForTimeout(300);
      expect(errors).toEqual([]);
    });
  }
}
