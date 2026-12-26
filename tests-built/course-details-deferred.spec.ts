import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

const manifest = JSON.parse(readFileSync('dist/.vite/manifest.json', 'utf8'));
const bodyAsset = '/' + manifest['src/CourseDetailsBody.tsx'].file;

for (const width of [390, 1280]) {
  test(`course details keeps the shell usable while content loads (${width}px)`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width, height: 800 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
    try {
      const page = await context.newPage();
      const errors: string[] = [];
      page.on('pageerror', e => errors.push(e.message));
      let release!: () => void;
      const pending = new Promise<void>(done => { release = done; });
      let requests = 0;
      await page.route('**' + bodyAsset, async route => { requests++; await pending; await route.continue(); });
      await page.goto('http://localhost:4199/');
      if (width === 390) await page.locator('summary.catalog-summary').press('Enter');
      const opener = page.getByRole('button', { name: 'Details for Analysis I', exact: true }).first();
      expect(requests).toBe(0);
      await opener.press('Enter');
      const dialog = page.getByRole('dialog', { name: 'Analysis I', exact: true });
      const close = dialog.getByRole('button', { name: 'Close course details' });
      const region = dialog.getByRole('region', { name: 'Course information' });
      await expect(close).toBeFocused();
      await expect(dialog.getByRole('status')).toContainText('Loading course information');
      await page.keyboard.press('Tab');
      await expect(region).toBeFocused();
      await page.keyboard.press('End');
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
      await expect(opener).toBeFocused();
      release();
      await opener.press('Enter');
      await expect(close).toBeFocused();
      await expect(dialog.getByText('Course description', { exact: true })).toBeVisible();
      expect(await region.evaluate(el => el.scrollTop)).toBe(0);
      await page.keyboard.press('Tab');
      await expect(region).toBeFocused();
      await page.keyboard.press('End');
      await expect.poll(() => region.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
      await page.keyboard.press('Escape');
      await expect(opener).toBeFocused();
      expect(requests).toBe(1);
      expect(errors).toEqual([]);
    } finally { await context.close(); }
  });

  for (const followup of ['none', 'Home', 'Shift+Tab'] as const) {
    test(`deferred End respects the latest keyboard intent (${width}px, ${followup})`, async ({ browser }) => {
      const context = await browser.newContext({ viewport: { width, height: 720 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
      try {
        const page = await context.newPage();
        let release!: () => void;
        const pending = new Promise<void>(done => { release = done; });
        await page.route('**' + bodyAsset, async route => { await pending; await route.continue(); });
        await page.goto('http://localhost:4199/');
        if (width === 390) await page.locator('summary.catalog-summary').press('Enter');
        const opener = page.getByRole('button', { name: 'Details for Analysis I', exact: true }).first();
        await opener.press('Enter');
        const dialog = page.getByRole('dialog', { name: 'Analysis I', exact: true });
        const close = dialog.getByRole('button', { name: 'Close course details' });
        const region = dialog.getByRole('region', { name: 'Course information' });
        await expect(close).toBeFocused();
        await expect(dialog.getByRole('status')).toContainText('Loading course information');
        await page.keyboard.press('Tab');
        await expect(region).toBeFocused();
        await page.keyboard.press('End');
        if (followup !== 'none') await page.keyboard.press(followup);
        await expect(followup === 'Shift+Tab' ? close : region).toBeFocused();
        release();
        await expect(dialog.getByText('Course description', { exact: true })).toBeVisible();
        const bottom = await region.evaluate(el => el.scrollHeight - el.clientHeight);
        expect(bottom).toBeGreaterThan(0);
        await expect.poll(() => region.evaluate(el => el.scrollTop)).toBe(followup === 'none' ? bottom : 0);
        await expect(followup === 'Shift+Tab' ? close : region).toBeFocused();
        if (followup === 'none') {
          await expect(dialog.getByRole('link', { name: /Open / }).last()).toBeInViewport({ ratio: 1 });
          // Loaded region still uses normal native Home/End.
          await page.keyboard.press('Home');
          await expect.poll(() => region.evaluate(el => el.scrollTop)).toBe(0);
        }
        await page.keyboard.press('Escape');
        await expect(opener).toBeFocused();
      } finally { await context.close(); }
    });
  }

  test(`course information is available on a cold offline reload (${width}px)`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width, height: 800 }, reducedMotion: 'reduce', serviceWorkers: 'allow' });
    try {
      const page = await context.newPage();
      await page.goto('http://localhost:4199/');
      await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 15000 }).toBe(true);
      const cached = await page.evaluate(async path => !!await caches.match(path), bodyAsset);
      expect(cached).toBe(true);
      await context.setOffline(true);
      await page.reload();
      if (width === 390) await page.locator('summary.catalog-summary').press('Enter');
      const opener = page.getByRole('button', { name: 'Details for Analysis I', exact: true }).first();
      await opener.press('Enter');
      const dialog = page.getByRole('dialog', { name: 'Analysis I', exact: true });
      await expect(dialog.getByText('Course description', { exact: true })).toBeVisible();
      await expect(dialog.getByRole('button', { name: 'Close course details' })).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(opener).toBeFocused();
    } finally { await context.close(); }
  });
}
