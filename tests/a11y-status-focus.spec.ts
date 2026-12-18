import { expect, test } from '@playwright/test';

test('light-mode text on the admission warning has at least 4.5:1 contrast', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('basel-ds-admission-target', '12'));
  await page.goto('/');
  const warning = page.locator('.audit-chip--warn').filter({ hasText: /Missing 12 ECTS/ });
  await expect(warning).toBeVisible();
  await expect(page.locator('body')).not.toHaveClass(/\bdark\b/);

  const contrast = await warning.evaluate((chip) => {
    const channels = (color: string) => color.match(/[\d.]+/g)!.map(Number);
    const over = ([r, g, b, alpha = 1]: number[], background: number[]) =>
      [r, g, b].map((channel, i) => channel * alpha + background[i] * (1 - alpha));
    const luminance = (rgb: number[]) => rgb.reduce((sum, byte, i) => {
      const c = byte / 255;
      return sum + [0.2126, 0.7152, 0.0722][i] *
        (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    }, 0);
    const surfaces: Element[] = [];
    for (let node: Element | null = chip; node; node = node.parentElement) surfaces.push(node);
    const background = surfaces.reverse().reduce((rgb, node) =>
      over(channels(getComputedStyle(node).backgroundColor), rgb), [255, 255, 255]);
    const fg = luminance(over(channels(getComputedStyle(chip).color), background));
    const bg = luminance(background);
    return (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
  });
  expect(contrast).toBeGreaterThanOrEqual(4.5);
});

test('a mobile dialog opened from More traps focus and returns it to More', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const more = page.getByRole('button', { name: 'More', exact: true });
  await more.focus();
  await page.keyboard.press('Enter');
  const sheet = page.getByRole('dialog', { name: 'More actions' });
  const signIn = sheet.getByRole('button', { name: 'Owner sign in' });
  await signIn.focus();
  await page.keyboard.press('Enter');

  const dialog = page.getByRole('dialog', { name: 'Owner login' });
  const close = dialog.getByRole('button', { name: 'Close login' });
  const submit = dialog.getByRole('button', { name: 'Sign in', exact: true });
  await expect(close).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(submit).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(close).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(sheet).toHaveCount(0);
  await expect(more).toBeFocused();
});
