import { test, expect } from '@playwright/test';

test('review legacy replacements, cancel without writes and confirm across reload', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const entries = {
    'basel-plan-v7:data-science': JSON.stringify({ s1: ['M-12246'], s2: [], s3: [], s4: [] }),
    'basel-completed-v1:data-science': '{"M-12246":true}',
    'basel-notes-v7:data-science': '{"M-12246":"Keep this note"}',
    'basel-shortlist-v7:data-science': '["M-12246"]',
    'basel-start-term-v1:data-science': 'spring-2027',
    'basel-ds-admission-target': '8',
  };
  await page.addInitScript(entries => {
    if (sessionStorage.getItem('basel-test-seeded')) return;
    sessionStorage.setItem('basel-test-seeded', 'true');
    for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, value);
  }, entries);
  await page.goto('/');
  const saved = () => page.evaluate(keys =>
    Object.fromEntries(keys.map(key => [key, localStorage.getItem(key)])), Object.keys(entries));
  const file = page.locator('input[type="file"]');
  const select = (value: unknown) => file.setInputFiles({
    name: 'plan.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(value)),
  });
  await select({ version: 2, plan: { s1: [{}] } });
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Your saved plan is unchanged');
  await dialog.getByRole('button', { name: 'OK' }).click();
  expect(await saved()).toEqual(entries);

  const payload = {
    version: 3, plan: { s1: ['ML-45401', 'NOPE', 'ML-45401'] },
    notes: { 'ML-45401': 'Recovered' }, shortlist: [], admissionTarget: 12,
  };
  await select(payload);
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await expect(dialog).toContainText('Spring 2027 → Fall 2026');
  await expect(dialog).toContainText('Admission 8 → 12 CP');
  await expect(dialog).toContainText('Completed 1 → 0');
  await expect(dialog).toContainText('Replace all notes');
  await expect(dialog).toContainText('Replace wishlist');
  await expect(dialog).toContainText('NOPE');
  await expect(dialog.getByRole('region')).toBeInViewport();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  expect(await saved()).toEqual(entries);

  await select(payload);
  await dialog.getByRole('button', { name: 'Import plan' }).click();
  await expect(dialog).toHaveAccessibleName('Plan imported');
  const expected = {
    'basel-plan-v7:data-science': JSON.stringify({ s1: ['ML-45401'], s2: [], s3: [], s4: [] }),
    'basel-completed-v1:data-science': '{}',
    'basel-notes-v7:data-science': JSON.stringify(payload.notes),
    'basel-shortlist-v7:data-science': '[]',
    'basel-start-term-v1:data-science': null,
    'basel-ds-admission-target': '12',
  };
  await expect.poll(saved).toEqual(expected);
  await page.reload();
  expect(await saved()).toEqual(expected);
});

test('a newer note in a second tab invalidates the import preview', async ({ page, context }) => {
  await page.goto('/');
  const other = await context.newPage();
  await other.goto('/');
  await expect(other.locator('.semester-grid')).toBeVisible();
  await page.locator('input[type=file]').setInputFiles({
    name: 'backup.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ version: 3, plan: { s1: ['ML-45401'] }, notes: {} })),
  });
  const confirm = page.getByRole('dialog').getByRole('button', { name: 'Import plan' });
  await expect(confirm).toBeVisible();
  await other.evaluate(() => localStorage.setItem('basel-notes-v7:data-science', '{"ML-45401":"Newer"}'));
  await confirm.click();
  await expect(page.getByText(/Your saved data changed/)).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('basel-notes-v7:data-science'))).toContain('Newer');
  expect(await page.evaluate(() => localStorage.getItem('basel-plan-v7:data-science'))).not.toContain('ML-45401');
});

test('a stale tab must reload before reviewing a replacement', async ({ page, context }) => {
  await page.goto('/');
  await expect(page.locator('.semester-grid')).toBeVisible();
  const other = await context.newPage();
  await other.goto('/');
  await expect(other.locator('.semester-grid')).toBeVisible();
  const noteKey = 'basel-notes-v7:data-science';
  await other.evaluate(key => localStorage.setItem(key, '{"ML-45401":"Keep"}'), noteKey);
  const select = () => page.locator('input[type=file]').setInputFiles({
    name: 'backup.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ version: 3, plan: { s1: ['ML-45401'] }, notes: {} })),
  });
  await select();
  await expect(page.getByText(/Your saved data changed/)).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.reload();
  await select();
  await expect(page.getByRole('dialog')).toContainText('Replace all notes (1 → 0)');
  await page.keyboard.press('Escape');
  expect(await page.evaluate(key => localStorage.getItem(key), noteKey)).toContain('Keep');
});
