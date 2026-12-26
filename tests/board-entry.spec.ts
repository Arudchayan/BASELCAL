import { expect, test } from '@playwright/test';

for (const width of [320, 390, 768, 1280, 1440]) {
  test(`board shortcuts open a usable catalog at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    const shortcut = page.getByRole('button', { name: /Find courses/ });
    await expect(shortcut).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
    expect(await fits()).toBe(true);
    expect((await shortcut.boundingBox())!.y).toBeLessThan(650);
    if (width >= 1280) {
      expect((await page.locator('.semester-drop').first().boundingBox())!.y).toBeLessThan(750);
    }
    await shortcut.press('Enter');
    const search = page.getByLabel('Search courses');
    await expect(search).toBeFocused();
    await expect(search).toBeInViewport();
    await search.fill('nothing');
    await page.getByRole('button', { name: 'Browse Electives courses' }).click();
    await expect(search).toHaveValue('');
    await expect(search).toBeFocused();
    const moduleFilter = page.getByLabel('Filter by module');
    await expect(moduleFilter).toHaveValue('Electives in Data Science');

    const semester = page.locator('.semester-card').nth(1);
    if (width <= 720) await semester.locator('summary').click();
    await semester.getByRole('button', { name: /Browse Sem 2/ }).click();
    await expect(search).toBeFocused();
    await expect(moduleFilter).toHaveValue('');
    await expect(page.getByLabel('Filter by semester offering')).toHaveValue('s2');
    await page.locator(width <= 720 ? '.card-add-labeled' : '.card-quick-add').first().click();
    await expect(semester.locator('.course-card')).toHaveCount(1);
    expect(await fits()).toBe(true);
  });
}
