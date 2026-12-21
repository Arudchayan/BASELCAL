import { expect, test } from '@playwright/test';

for (const theme of ['light', 'dark']) {
  test(`Mobile More keeps keyboard focus in the sheet (${theme})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(theme => localStorage.setItem('basel-ds-theme', JSON.stringify(theme)), theme);
    await page.goto('/');
    const more = page.getByRole('button', { name: 'More', exact: true });
    const sheet = page.getByRole('dialog', { name: 'More actions' });
    const first = sheet.getByRole('button', { name: 'Load example outline' });
    await more.press('Enter');
    await expect(first).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    const close = sheet.getByRole('button', { name: 'Close actions' });
    await expect(close).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(first).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);
    await expect(more).toBeFocused();
    await more.press('Enter');
    await close.press('Space');
    await expect(more).toBeFocused();

    await more.press('Enter');
    await sheet.getByRole('button', { name: 'Owner sign in' }).press('Enter');
    const login = page.getByRole('dialog', { name: 'Owner login' });
    await expect(login.getByRole('button', { name: 'Close login' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(login).toHaveCount(0);
    await expect(more).toBeFocused();
  });
}
