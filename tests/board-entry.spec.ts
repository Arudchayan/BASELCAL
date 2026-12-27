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

test('Electives shortcut assigns a cross-listing to the selected requirement', async ({ page }) => {
  await page.goto('/');
  const summary = page.locator('.catalog-summary');
  await expect(summary).toHaveAttribute('tabindex', '-1');
  await summary.press('Enter');
  await page.getByRole('button', { name: 'Browse Electives courses' }).press('Enter');
  await page.getByLabel('Search courses').fill('12246');
  const card = page.locator('[data-rfd-draggable-id="M-12246"]');
  await expect(card.locator('.module-dot')).toHaveAttribute('title', 'Electives in Data Science');
  await expect(card.locator('.card-quick-add')).toHaveAccessibleName(/Electives in Data Science/);
  await card.locator('.card-quick-add').click();
  const allocation = page.getByLabel(/Credit allocation for/);
  await expect(allocation).toHaveValue('Electives in Data Science');
  await page.reload();
  await expect(allocation).toHaveValue('Electives in Data Science');
  await page.getByRole('button', { name: 'Timetable view' }).click();
  await expect(page.locator('.timetable-panel')).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const board = page.getByRole('button', { name: 'Board view' });
  await board.press('Enter');
  await expect(board).toBeInViewport();
  await expect(board).toBeFocused();
});
