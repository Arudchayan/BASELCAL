import { createRequire } from 'node:module';
import { expect, test } from '@playwright/test';

const axe = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

for (const width of [390, 1280]) {
  for (const theme of ['light', 'dark']) {
    test(`long import report can be read and dismissed by keyboard (${width}px, ${theme})`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.addInitScript(theme => localStorage.setItem('basel-ds-theme', JSON.stringify(theme)), theme);
      await page.goto('/');
      await expect(page.locator('body')).toHaveClass(new RegExp(`\\b${theme}\\b`));

      const more = page.locator('button[aria-controls="topnav-more-panel"]');
      const opener = page.getByRole('button', { name: 'Import plan JSON' });
      if (width === 390) {
        await more.press('Enter');
        await expect(more).toHaveAttribute('aria-expanded', 'true');
        await expect(page.getByRole('button', { name: 'Load example outline', exact: true })).toBeFocused();
      }
      await expect(opener).toBeVisible();
      await opener.focus();
      await expect(opener).toBeFocused();
      if (width === 390) {
        // The mobile Import action closes the menu and restores More before file selection.
        await page.keyboard.press('Escape');
        await expect(more).toHaveAttribute('aria-expanded', 'false');
        await expect(more).toBeFocused();
      }
      const payload = {
        version: 3,
        plan: {
          s1: ['ML-45401', ...Array.from({ length: 55 }, (_, i) => `UNKNOWN-${i}`)],
          s2: ['ML-45401'],
          s3: [],
          s4: [],
        },
        notes: {},
        shortlist: [],
        admissionTarget: 0,
      };
      // Substitute only the OS file picker; confirm and read the real dialogs by keyboard.
      await page.locator('input[type="file"]').setInputFiles({
        name: 'import-report-a11y.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(payload)),
      });
      const confirm = page.getByRole('dialog', { name: 'Import this plan file?', exact: true });
      await expect(confirm.getByRole('button', { name: 'Cancel', exact: true })).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(confirm.getByRole('button', { name: 'Import plan', exact: true })).toBeFocused();
      await page.keyboard.press('Enter');

      const report = page.getByRole('dialog', { name: 'Plan imported', exact: true });
      const close = report.getByRole('button', { name: 'Close', exact: true });
      const details = report.getByRole('region', { name: 'Import details', exact: true });
      await expect(close).toBeFocused();
      const summary = report.locator('p').first();
      const summaryText = (await summary.innerText()).replace(/\s+/g, ' ').trim();
      expect(summaryText).not.toBe('');
      await expect(report).toHaveAccessibleDescription(summaryText);
      await expect(details.getByRole('heading', { name: 'Dropped unknown references — 55' })).toBeVisible();
      const finalHeading = details.getByRole('heading', { name: 'Skipped duplicate placements — 1' });
      await expect(finalHeading).toBeAttached();

      await page.keyboard.press('Tab');
      await expect(details).toBeFocused();
      const outline = await details.evaluate(node => {
        const style = getComputedStyle(node);
        return { width: Number.parseFloat(style.outlineWidth), style: style.outlineStyle, color: style.outlineColor };
      });
      expect(outline.width).toBeGreaterThan(0);
      expect(outline.style).not.toMatch(/^(none|hidden)$/);
      expect(outline.color).not.toMatch(/^(transparent|rgba\([^)]*,\s*0\))$/);
      await page.keyboard.press('End');
      await expect.poll(() => details.evaluate(node => node.scrollTop)).toBeGreaterThan(0);
      await expect(finalHeading).toBeInViewport({ ratio: 1 });
      await expect(close).toBeInViewport();
      await page.keyboard.press('Tab');
      await expect(close).toBeFocused();
      await page.keyboard.press('Shift+Tab');
      await expect(details).toBeFocused();

      // Serve the test dependency from a virtual same-origin URL; keep the built CSP enforced.
      await page.route('**/__baselcal-test-axe.js', route => route.fulfill({ path: axe, contentType: 'application/javascript' }));
      await page.addScriptTag({ url: '/__baselcal-test-axe.js' });
      const serious = await report.evaluate(async (node, tags) => {
        const engine = (window as Window & { axe?: typeof import('axe-core') }).axe;
        if (!engine) throw new Error('axe did not load');
        const result = await engine.run(node, { runOnly: { type: 'tag', values: tags } });
        return result.violations.filter(item => item.impact === 'serious' || item.impact === 'critical')
          .map(item => ({ id: item.id, targets: item.nodes.map(node => node.target) }));
      }, tags);
      expect(serious).toEqual([]);

      await page.keyboard.press('Escape');
      await expect(report).toHaveCount(0);
      await expect(width === 390 ? more : opener).toBeFocused();
    });
  }
}
