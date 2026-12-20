import { expect, test } from '@playwright/test';

for (const width of [390, 1280]) {
  test(`Owner login announces a failed attempt and keeps keyboard focus (${width}px)`, async ({ page }) => {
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
      await page.goto('/');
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
      await page.keyboard.press('Escape');
      await expect(dialog).not.toBeVisible();
      await expect(opener).toBeFocused();
    } finally {
      finish();
    }
  });
}
