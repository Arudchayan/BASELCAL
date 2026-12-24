import { createRequire } from 'node:module';
import { expect, test, type Locator } from '@playwright/test';

const axePath = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

async function severeViolations(dialog: Locator) {
  return dialog.evaluate(async (element, tags) => {
    const { axe } = window as Window & { axe?: typeof import('axe-core') };
    if (!axe) throw new Error('axe did not load');
    const results = await axe.run(element, { runOnly: { type: 'tag', values: tags } });
    return results.violations
      .filter(({ impact }) => impact === 'serious' || impact === 'critical')
      .map(({ id, impact, nodes }) => ({ id, impact, targets: nodes.map(({ target }) => target) }));
  }, tags);
}

for (const width of [390, 1280]) {
  for (const theme of ['light', 'dark'] as const) {
    test(`Owner login announces a failed attempt and passes axe (${theme}, ${width}px)`, async ({ page }) => {
      let requests = 0;
      let finish!: () => void;
      const release = new Promise<void>((resolve) => { finish = resolve; });
      await page.route('**/api/unlock', async (route) => {
        requests++;
        await release;
        await route.fulfill({ status: 401, json: { ok: false } });
      });

      try {
        await page.setViewportSize({ width, height: 800 });
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.addInitScript(value => localStorage.setItem('basel-ds-theme', JSON.stringify(value)), theme);
        await page.goto('/');
        await expect(page.locator('body')).toHaveClass(new RegExp(`\\b${theme}\\b`));
        const owner = page.getByRole('button', { name: 'Owner sign in' });
        const more = page.getByRole('button', { name: 'More', exact: true });
        const opener = await more.isVisible() ? more : owner;
        if (opener === more) await more.click();
        await owner.focus();
        await page.keyboard.press('Enter');

        const dialog = page.getByRole('dialog', { name: 'Owner login' });
        const close = dialog.getByRole('button', { name: 'Close login' });
        const submit = dialog.getByRole('button', { name: /sign(ing)? in/i });
        const error = dialog.getByRole('alert');
        await expect(close).toBeFocused();
        await page.keyboard.press('Shift+Tab');
        await expect(submit).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(close).toBeFocused();
        await expect(error).toBeAttached();
        await expect(error).toBeEmpty();
        await expect(dialog).toHaveAccessibleDescription('Public visitors keep the sandbox. This unlocks the private overlay.');
        // Production CSP allows external same-origin scripts. Only this test
        // context serves the pinned dependency; the build serves no axe asset.
        const axeUrl = new URL('/__baselcal_test__/axe.min.js', page.url()).href;
        await page.route(axeUrl, route => route.fulfill({
          path: axePath,
          contentType: 'text/javascript',
        }));
        await page.addScriptTag({ url: axeUrl });
        await expect.poll(() => severeViolations(dialog)).toEqual([]);
        await dialog.getByLabel('Username').fill('qa-example');
        await dialog.getByLabel('Password').fill('fake-password');
        await submit.focus();
        await page.keyboard.press('Enter');
        await expect(submit).toHaveAttribute('aria-disabled', 'true');
        await expect(submit).toBeFocused();
        await page.keyboard.press('Enter');
        finish();

        await expect(error).toHaveText('Invalid login');
        await expect(submit).toBeFocused();
        expect(requests).toBe(1);
        await expect.poll(() => severeViolations(dialog)).toEqual([]);
        await page.keyboard.press('Escape');
        await expect(dialog).not.toBeVisible();
        await expect(opener).toBeFocused();
      } finally {
        finish();
      }
    });
  }
}
