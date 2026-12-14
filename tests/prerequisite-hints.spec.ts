import { expect, test } from '@playwright/test';

test('course-order hints are advisory, keyboard-readable and dismissed per course', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('basel-plan-v7:data-science', JSON.stringify({
      s1: ['S-17164', 'S-67924'], s2: [], s3: ['S-45402'], s4: [],
    }));
  });
  await page.goto('/');
  const cards = page.locator('[data-rfd-draggable-id]');
  const card = cards.filter({ hasText: 'High Performance Computing' }).filter({ has: page.getByText('Course order hint', { exact: true }) });
  await expect(card).toHaveCount(1);
  const before = await page.evaluate(() => localStorage.getItem('basel-plan-v7:data-science'));
  const summary = card.getByText('Course order hint', { exact: true });
  await summary.press('Enter');
  await expect(card.getByText('VV names Foundations of Distributed Systems; it is planned in Sem 3.')).toBeVisible();
  await card.getByRole('button', { name: /details/i }).click();
  const modal = page.getByRole('dialog');
  await modal.getByText('Course order hint', { exact: true }).press('Enter');
  await expect(modal.getByText('VV names Foundations of Distributed Systems; it is planned in Sem 3.')).toBeVisible();
  await modal.getByRole('button', { name: 'Dismiss course order hints' }).press('Enter');
  await expect(modal.getByText('Course order hint', { exact: true })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.getByText('Course order hint', { exact: true })).toHaveCount(1);
  expect(await page.evaluate(() => localStorage.getItem('basel-plan-v7:data-science'))).toBe(before);
});
