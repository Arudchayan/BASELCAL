import { expect, test } from '@playwright/test';

test('semester contact time follows published dates and plan edits independently of CP', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('basel-plan-v7:data-science', JSON.stringify({
    s1: ['E-64323', 'AD-11037'], s2: [], s3: [], s4: [],
  })));
  await page.goto('/');
  await page.getByText('Weekly contact hours', { exact: true }).click();
  const date = page.getByRole('region', { name: 'Sem 1 · Fall 2026 contact hours' }).getByLabel(/Week/);
  const semester = page.locator('.semester-card').filter({ has: page.getByRole('heading', { name: 'Sem 1 · Fall 2026' }) });
  const summary = semester.locator('.semester-summary');
  await date.fill('2026-09-14');
  await expect(summary).toContainText('0 h contact time');
  await expect(summary).toContainText('5 CP');
  await date.fill('2026-09-21');
  await expect(summary).toContainText('3.5 h contact time');
  await expect(summary).toContainText('5 CP');
  await expect(summary.getByRole('img', { name: /Monday: 1 h 45 min, Tuesday: 1 h 45 min/ })).toBeVisible();
  const monday = summary.locator('[title="Monday: 1 h 45 min"]');
  const tuesday = summary.locator('[title="Tuesday: 1 h 45 min"]');
  await expect(monday.getByText('1 h 45 min', { exact: true })).toBeVisible();
  await expect(tuesday.getByText('1 h 45 min', { exact: true })).toBeVisible();
  await semester.getByRole('button', { name: /^Remove Analysis I/ }).click();
  await expect(summary.locator('[aria-live="polite"]')).toContainText('1 h 45 min contact time');
  await expect(summary).toContainText('3 CP');
  await page.locator('.toast').getByRole('button', { name: 'Undo' }).click();
  await expect(summary).toContainText('3.5 h contact time');
  await expect(summary).toContainText('5 CP');
});
