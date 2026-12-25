import { expect, test } from '@playwright/test';

for (const width of [390, 1280]) {
  test(`compare shortlisted courses together without editing the board (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript(() => {
      localStorage.setItem('basel-shortlist-v7:data-science', JSON.stringify(['ML-17165', 'E-53822']));
      localStorage.setItem('basel-plan-v7:data-science', JSON.stringify({ s1: [], s2: [], s3: [], s4: [] }));
      localStorage.setItem('basel-active-programme-v1', 'data-science');
      localStorage.removeItem('basel-start-term-v1:data-science');
    });
    await page.goto('/');
    if (width === 390) await page.locator('summary.catalog-summary').press('Enter');
    await page.getByRole('checkbox', { name: 'Wishlist only' }).check();
    const picker = page.getByRole('group', { name: 'Compare 2 or 3 wishlist courses' });
    for (const option of await picker.getByRole('checkbox').all()) await option.check();
    const opener = picker.getByRole('button', { name: 'Compare selected courses' });
    const before = await page.evaluate(() => localStorage.getItem('basel-plan-v7:data-science'));
    await opener.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Compare courses' });
    const results = dialog.getByRole('region', { name: 'Comparison details' });
    await expect(dialog.getByRole('heading', { name: 'Taking these courses together?' })).toBeVisible();
    const semester = dialog.getByLabel('Check against semester');
    await semester.selectOption('s1');
    await expect(results.getByText('Cannot fully check this pair.')).toBeVisible();
    await semester.focus();
    await semester.selectOption('s2');
    await expect(semester).toBeFocused();
    await expect(results.getByText('Listed session overlaps:')).toBeVisible();
    await expect(results.getByText(/Wednesday: .*14:15 - 16:00.*15:15 - 17:00|Wednesday: .*15:15 - 17:00.*14:15 - 16:00/)).toHaveCount(2);
    await expect(results.getByText(/Wednesday: .*16:15 - 18:00.*15:15 - 17:00|Wednesday: .*15:15 - 17:00.*16:15 - 18:00/)).toHaveCount(2);
    await expect(results.getByText(/Wednesday: .*24 Feb.*24 Mar/)).toHaveCount(2);
    await expect(results.getByText(/Wednesday: .*7 Apr.*2 Jun/)).toHaveCount(2);
    expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    expect(await page.evaluate(() => localStorage.getItem('basel-plan-v7:data-science'))).toBe(before);
    await page.keyboard.press('Escape');
    await expect(opener).toBeFocused();
  });
}

test('distinguishes alternative project variants from unconfirmed teaching times', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    localStorage.setItem('basel-shortlist-v7:data-science', JSON.stringify(['ML-PROJ6', 'ML-PROJ12', 'ML-17165']));
    localStorage.setItem('basel-plan-v7:data-science', JSON.stringify({ s1: [], s2: [], s3: [], s4: [] }));
  });
  await page.goto('/');
  await page.locator('summary.catalog-summary').press('Enter');
  await page.getByRole('checkbox', { name: 'Wishlist only' }).check();
  const picker = page.getByRole('group', { name: 'Compare 2 or 3 wishlist courses' });
  for (const option of await picker.getByRole('checkbox').all()) await option.check();
  await picker.getByRole('button', { name: 'Compare selected courses' }).press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Compare courses' });
  await dialog.getByLabel('Check against semester').selectOption('s2');
  const results = dialog.getByRole('region', { name: 'Comparison details' });
  await expect(results.getByText('Choose one: these are mutually exclusive project variants.')).toBeVisible();
  await expect(results.getByText('Cannot fully check this pair.')).toHaveCount(2);
  await expect(results.getByText(/Incomplete or unavailable schedule for Machine Learning Project/)).toHaveCount(2);
  await expect(results.getByRole('button', { name: /Add to Sem 2: Machine Learning Project/ })).toHaveCount(2);
});
