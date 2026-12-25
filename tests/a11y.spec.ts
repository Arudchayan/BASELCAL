import { createRequire } from 'node:module';
import { expect, test, type Locator } from '@playwright/test';

const axePath = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

async function seriousViolations(dialog: Locator) {
  return dialog.evaluate(async (element, tags) => {
    const { axe } = window as Window & { axe?: typeof import('axe-core') };
    if (!axe) throw new Error('axe did not load');
    const results = await axe.run(element, { runOnly: { type: 'tag', values: tags } });
    return results.violations
      .filter(({ impact }) => impact === 'serious' || impact === 'critical')
      .map(({ id, impact, nodes }) => ({ id, impact, targets: nodes.map(({ target }) => target) }));
  }, tags);
}

for (const width of [1280, 390]) {
  for (const theme of ['light', 'dark']) {
    test(`UniCal import announces results and stays keyboard accessible (${theme}, ${width}px)`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width, height: 844 });
      await page.addInitScript(theme => localStorage.setItem('basel-ds-theme', JSON.stringify(theme)), theme);
      let requested = 0;
      let finishResolve!: () => void;
      const pending = new Promise<void>(resolve => { finishResolve = resolve; });
      await page.route('**/api/unical-resolve', async route => {
        requested++;
        await pending;
        await route.fulfill({ json: { events: [] } });
      });
      await page.goto('/');
      await expect(page.locator('body')).toHaveClass(new RegExp(`\\b${theme}\\b`));

      const more = page.getByRole('button', { name: 'More', exact: true });
      const opener = page.getByRole('button', { name: 'Import UniCal calendar link' });
      if (width === 390) {
        await more.focus();
        await page.keyboard.press('Enter');
      }
      await opener.focus();
      await page.keyboard.press('Enter');

      const modal = page.getByRole('dialog', { name: 'Import UniCal link' });
      const field = modal.getByRole('textbox', { name: 'UniCal URL' });
      const close = modal.getByRole('button', { name: 'Close', exact: true });
      const replace = modal.getByRole('button', { name: 'Replace Sem 1', exact: true });
      await expect(field).toBeFocused();
      const status = modal.getByRole('status');
      const results = modal.getByRole('region', { name: 'UniCal match results' });
      await expect(results).toHaveCount(0);
      await expect(status).toBeEmpty();
      await page.addScriptTag({ path: axePath });
      await expect.poll(() => seriousViolations(modal)).toEqual([]);

      const match = modal.getByRole('button', { name: 'Preview match' });
      await field.fill('https://unical.unibas.ch/calendar?e=bad');
      await match.focus();
      await page.keyboard.press('Enter');
      const invalidLink = modal.getByRole('alert');
      await expect(invalidLink).toContainText('Invalid event id');
      await expect(field).toHaveAttribute('aria-invalid', 'true');
      await page.keyboard.press('Shift+Tab');
      await expect(field).toBeFocused();
      await expect(field).toHaveAccessibleDescription(/Invalid event id.*Expected digits only/);
      expect(requested).toBe(0);
      await expect.poll(() => seriousViolations(modal)).toEqual([]);

      const unknownIds = Array.from({ length: 32 }, (_, index) => 9900000 + index);
      await field.fill(`https://unical.unibas.ch/calendar?e=00302775,${unknownIds.join(',')}`);
      await expect(invalidLink).toHaveCount(0);
      await expect(field).not.toHaveAttribute('aria-invalid', 'true');
      await expect(field).toHaveAccessibleDescription('');
      await match.focus();
      await page.keyboard.press('Enter');
      const loading = modal.getByRole('button', { name: 'Matching…' });
      try {
        await expect(status).toContainText('Matching UniCal courses');
        await expect(loading).toBeFocused();
        await expect(loading).toHaveAttribute('aria-disabled', 'true');
        await page.keyboard.press('Enter');
        await page.keyboard.press('Space');
        await expect(loading).toBeFocused();
      } finally {
        finishResolve();
      }
      await expect(status).toContainText('1 course matched');
      await expect(match).toBeFocused();
      expect(requested).toBe(1);
      await expect(replace).toBeEnabled();
      await expect(results).toContainText('Unknown VV ids — 32');
      await expect.poll(() => seriousViolations(modal)).toEqual([]);

      await replace.focus();
      await page.keyboard.press('Tab');
      await expect(results).toBeFocused();
      await page.keyboard.press('End');
      await expect.poll(() => results.evaluate(element => element.scrollTop)).toBeGreaterThan(0);
      const selectAll = results.getByRole('button', { name: 'Select all', exact: true });
      const selectNone = results.getByRole('button', { name: 'Select none', exact: true });
      const course = results.getByRole('checkbox');
      await page.keyboard.press('Tab');
      await expect(selectAll).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(selectNone).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(course).toBeFocused();
      await expect(course).toBeChecked();
      await page.keyboard.press('Tab');
      await expect(close).toBeFocused();
      await page.keyboard.press('Shift+Tab');
      await expect(course).toBeFocused();
      await page.keyboard.press('Shift+Tab');
      await expect(selectNone).toBeFocused();
      await page.keyboard.press('Shift+Tab');
      await expect(selectAll).toBeFocused();
      await page.keyboard.press('Shift+Tab');
      await expect(results).toBeFocused();
      await page.keyboard.press('Shift+Tab');
      await expect(replace).toBeFocused();

      await field.fill('https://unical.unibas.ch/calendar?e=00302796');
      await expect(status).toBeEmpty();
      await expect(replace).toBeDisabled();
      await expect(results).toHaveCount(0);
      await page.keyboard.press('Escape');
      await expect(modal).toHaveCount(0);
      await expect(width === 390 ? more : opener).toBeFocused();
    });
  }
}
