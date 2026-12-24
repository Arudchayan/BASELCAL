import { expect, test } from '@playwright/test';

for (const width of [390, 1280]) {
  test(`compares dated practical swaps before selection without changing the plan (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 });
    const key = 'basel-plan-v7:data-science';
    await page.addInitScript(key => {
      localStorage.setItem(key, JSON.stringify({ s1: [], s2: ['ML-13548', 'ML-17165', 'ML-80986'], s3: [], s4: [] }));
      localStorage.setItem('basel-active-programme-v1', 'data-science');
    }, key);
    await page.goto('/');
    const read = () => page.evaluate(key => localStorage.getItem(key), key);
    const original = await read();
    await page.getByRole('button', { name: 'Timetable view' }).click();
    await page.locator('.segmented').getByRole('button', { name: 'Sem 2' }).click();
    await page.getByLabel('Timetable week date').fill('2027-02-22');
    await page.getByRole('button', { name: 'Try a swap' }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Try a swap' });
    await dialog.getByLabel('Replace or change section for').selectOption('ML-13548');
    const alternative = dialog.getByLabel('Alternative');
    const status = dialog.getByRole('status');
    await expect(status).toBeAttached();
    await expect(status).toBeEmpty();
    const apply = dialog.getByRole('button', { name: 'Apply swap' });
    await expect(alternative).toHaveValue('');
    await expect(apply).toBeDisabled();
    expect(await alternative.locator('option').evaluateAll(options => options.map(x => (x as HTMLOptionElement).value))).toEqual(['', '13548-03', '13548-02']);
    const comparisons = dialog.getByRole('list', { name: 'Dated conflict comparisons' });
    const friday = comparisons.locator(':scope > li').first();
    await expect(friday).toContainText('Friday AI practical (13548-03): 14 removed, 11 introduced, 14 remaining');
    await friday.getByText(/Friday AI practical .*14 removed/).click();
    await expect(friday.getByText(/^2027-02-24:/).first()).toBeVisible();
    await expect(friday.getByText(/^2027-02-26:/)).toBeVisible();
    await friday.getByText('Remaining (14)', { exact: true }).click();
    await expect(friday.getByText(/2027-02-24:.*14:15 - 16:00/)).toBeVisible();
    await expect(alternative).toHaveValue('');
    expect(await read()).toBe(original);
    await alternative.focus();
    await alternative.selectOption('13548-03');
    await expect(status).toHaveText('Credit change: 0 CP. 14 conflicts removed, 11 introduced, 14 remaining.');
    await expect(alternative).toBeFocused();
    await alternative.selectOption('');
    await expect(status).toBeEmpty();
    await expect(apply).toBeDisabled();
    await alternative.selectOption('13548-03');
    await expect(status).toContainText('14 conflicts removed');
    expect(await read()).toBe(original);
    await apply.click();
    await expect.poll(read).toContain('13548-03');
    const applied = JSON.parse((await read())!);
    expect(applied.s2).toContain('ML-17165');
    expect(applied.s2).toContain('ML-80986');
  });
}

test('labels unpublished alternatives and the published baseline before selection', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('basel-plan-v7:data-science', JSON.stringify({
      s1: [], s2: ['ML-13548', 'ML-17165', 'ML-80986'], s3: [], s4: [],
    }));
    localStorage.setItem('basel-active-programme-v1', 'data-science');
    localStorage.setItem('basel-shortlist-v7:data-science', JSON.stringify(['E-49935', 'S-67924']));
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Timetable view' }).click();
  await page.locator('.segmented').getByRole('button', { name: 'Sem 2' }).click();
  await page.getByLabel('Timetable week date').fill('2027-02-22');
  await page.getByRole('button', { name: 'Try a swap' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Try a swap' });
  await dialog.getByLabel('Replace or change section for').selectOption('ML-13548');
  const alternative = dialog.getByLabel('Alternative');
  await expect(alternative).toHaveValue('');
  await expect(dialog.getByText(/AI practicals use the published/)).toBeVisible();
  const optionRows = dialog.getByRole('list', { name: 'Dated conflict comparisons' }).locator(':scope > li');
  await expect(optionRows).toHaveCount(4);
  await expect(optionRows.last().locator(':scope > details > summary')).toContainText(/Applied Statistics Using R.*Times unpublished or unavailable/);
  await expect(alternative.getByRole('option').last()).toContainText(/Applied Statistics Using R.*Times unpublished or unavailable/);
  await expect(dialog.getByRole('button', { name: 'Apply swap' })).toBeDisabled();
});
