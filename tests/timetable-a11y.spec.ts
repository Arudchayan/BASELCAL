import { createRequire } from 'node:module';
import { expect, test, type Locator } from '@playwright/test';

const axe = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];
// Keep the synthetic same-origin axe script under Playwright routing, not the app service worker.
test.use({ serviceWorkers: "block" });

async function scanTimetable(panel: Locator) {
  return panel.evaluate(async (node, tags) => {
    const engine = (window as Window & { axe?: typeof import('axe-core') }).axe;
    if (!engine) throw new Error('axe did not load');
    const result = await engine.run(node, { runOnly: { type: 'tag', values: tags } });
    return result.violations
      .filter(({ impact }) => impact === 'serious' || impact === 'critical')
      .map(({ id, nodes }) => ({ id, targets: nodes.map(({ target }) => target) }));
  }, tags);
}

for (const width of [390, 1280]) {
  for (const theme of ['light', 'dark']) {
    for (const filled of [false, true]) {
      test(`Timetable has accessible agenda semantics (${filled ? 'populated' : 'empty'}, ${width}px, ${theme})`, async ({ page }) => {
        await page.setViewportSize({ width, height: 844 });
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.addInitScript(({ theme, filled }) => {
          localStorage.setItem('basel-ds-theme', JSON.stringify(theme));
          localStorage.setItem('basel-active-programme-v1', 'data-science');
          localStorage.setItem('basel-plan-v7:data-science', JSON.stringify({
            s1: filled ? ['AD-10489-1', 'S-15731', 'E-55662', 'AD-62060'] : [],
          }));
        }, { theme, filled });
        await page.goto('/');
        await page.getByRole('button', { name: 'Timetable view' }).click();
        await expect(page.getByRole('heading', { name: 'Weekly Timetable Preview' })).toBeVisible();
        await expect(page.locator('body')).toHaveClass(new RegExp(`\\b${theme}\\b`));
        await page.getByLabel('Timetable week date').fill('2026-09-14');
        await page.evaluate(() => document.fonts.ready);
        await page.route('**/__baselcal-test-axe.js', route => route.fulfill({
          path: axe, contentType: 'application/javascript',
        }));
        await page.addScriptTag({ url: '/__baselcal-test-axe.js' });
        const panel = page.locator('.timetable-panel');
        expect(await scanTimetable(panel)).toEqual([]);

        const agenda = panel.getByRole('region', { name: 'Day-by-day agenda view' });
        if (width === 390 && filled) {
          await expect(agenda).toBeVisible();
          const details = agenda.getByRole('button', { name: /Analysis I.*Course details/ }).first();
          await details.focus();
          await page.keyboard.press('Enter');
          const dialog = page.getByRole('dialog');
          await expect(dialog).toBeVisible();
          await page.keyboard.press('Escape');
          await expect(dialog).toHaveCount(0);
          await expect(details).toBeFocused();
        } else {
          await expect(agenda).toHaveCount(0);
          await expect(panel.locator('.timetable-agenda')).toHaveCount(0);
        }
      });
    }
  }
}
