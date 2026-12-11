import { expect, test } from '@playwright/test';

test('preview and cancel do not write; Apply persists and one Undo restores the plan', async ({ page }) => {
  await page.addInitScript(() => {
    const key = 'basel-plan-v7:data-science';
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ s1: [], s2: ['ML-13548', 'ML-17165'], s3: [], s4: [] }));
    localStorage.setItem('basel-active-programme-v1', 'data-science');
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Timetable view' }).click();
  await page.locator('.segmented').getByRole('button', { name: 'Sem 2' }).click();
  await page.getByLabel('Timetable week date').fill('2027-02-22');
  const button = page.getByRole('button', { name: 'Try a swap' }).first();
  await button.click();
  const dialog = page.getByRole('dialog', { name: 'Try a swap' });
  const original = await page.evaluate(() => localStorage.getItem('basel-plan-v7:data-science'));
  await dialog.getByLabel('Replace or change section for').selectOption('ML-13548');
  await dialog.getByLabel('Alternative').selectOption('13548-03');
  await expect(dialog.getByText('Removed (14)', { exact: true })).toBeVisible();
  await expect(dialog.getByText('Remaining (14)', { exact: true })).toBeVisible();
  await expect(dialog.getByText('Introduced (0)', { exact: true })).toBeVisible();
  await expect(dialog.getByText('Credit change: 0 CP.')).toBeVisible();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('basel-plan-v7:data-science'))).toBe(original);
  await button.click();
  await dialog.getByLabel('Replace or change section for').selectOption('ML-13548');
  await dialog.getByLabel('Alternative').selectOption('13548-03');
  await dialog.getByRole('button', { name: 'Apply swap' }).click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('basel-plan-v7:data-science'))).toContain('13548-03');
  await page.getByRole('button', { name: 'Undo', exact: true }).last().click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('basel-plan-v7:data-science'))).toBe(original);
});
