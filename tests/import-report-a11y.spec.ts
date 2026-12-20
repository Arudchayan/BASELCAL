import { createRequire } from 'node:module';
import { expect, test } from '@playwright/test';

const axePath = createRequire(import.meta.url).resolve('axe-core/axe.min.js');

for (const width of [1280, 390]) {
  for (const theme of ['light', 'dark']) {
    test(`long import report is readable with the keyboard (${theme}, ${width}px)`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width, height: 640 });
      await page.addInitScript(theme => localStorage.setItem('basel-ds-theme', JSON.stringify(theme)), theme);
      await page.goto('/');
      await expect(page.locator('body')).toHaveClass(new RegExp(`\\b${theme}\\b`));

      const more = page.getByRole('button', { name: 'More', exact: true });
      const opener = page.getByRole('button', { name: 'Import plan JSON', exact: true });
      if (width === 390) {
        await more.focus();
        await page.keyboard.press('Enter');
      }
      await opener.focus();
      const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.keyboard.press('Enter')]);
      await chooser.setFiles({
        name: 'plan.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify({
          version: 3,
          plan: {
            s1: ['ML-45401', ...Array.from({ length: 45 }, (_, i) => `UNKNOWN-${i}`)],
            s2: ['ML-45401'], s3: [], s4: [],
          },
          notes: {}, shortlist: [], admissionTarget: 0,
        })),
      });
      await page.getByRole('dialog', { name: 'Import this plan file?' })
        .getByRole('button', { name: 'Import plan', exact: true }).press('Enter');
      const report = page.getByRole('dialog', { name: 'Plan imported', exact: true });
      const close = report.getByRole('button', { name: 'Close', exact: true });
      const details = report.getByRole('region', { name: 'Import details' });
      await expect(close).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(details).toBeFocused();
      await expect.poll(() => details.evaluate(el => getComputedStyle(el).outlineStyle)).toBe('solid');
      await expect(details.getByRole('heading', { name: 'Dropped unknown references — 45' })).toBeAttached();
      await page.keyboard.press('End');
      await expect.poll(() => details.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
      await expect(details.getByRole('heading', { name: 'Skipped duplicate placements — 1' })).toBeInViewport();

      await page.addScriptTag({ path: axePath });
      const serious = await report.evaluate(async element => {
        const { axe } = window as Window & { axe?: typeof import('axe-core') };
        if (!axe) throw new Error('axe did not load');
        const results = await axe.run(element, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] });
        return results.violations.filter(({ impact }) => impact === 'serious' || impact === 'critical')
          .map(({ id, nodes }) => ({ id, targets: nodes.map(({ target }) => target) }));
      });
      expect(serious).toEqual([]);
      await page.keyboard.press('Tab');
      await expect(close).toBeFocused();
      await page.keyboard.press('Shift+Tab');
      await expect(details).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(report).toHaveCount(0);
      await expect(width === 390 ? more : opener).toBeFocused();
    });
  }
}
