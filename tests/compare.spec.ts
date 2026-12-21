import { expect, test } from '@playwright/test';
import { COURSES } from '../src/courses';
import { findConflicts } from '../src/conflicts';
import type { Course } from '../src/types';

const ids = ['S-17164', 'S-67924', 'S-45402', 'AD-10489-1'];
const candidates = ids.map(id => (COURSES as Course[]).find(course => course.id === id)!);
const planned = (COURSES as Course[]).find(course => course.id === 'AD-10489-2')!;

test.beforeEach(async ({ page }) => {
  await page.addInitScript(({ ids, plannedId }) => {
    localStorage.setItem('basel-shortlist-v7:data-science', JSON.stringify(ids));
    localStorage.setItem('basel-plan-v7:data-science', JSON.stringify({ s1: [plannedId], s2: [], s3: [], s4: [] }));
  }, { ids, plannedId: planned.id });
  await page.goto('/');
  await page.getByRole('checkbox', { name: 'Wishlist only' }).check();
});

test('wishlist comparison limits selections, uses catalogue rows and adds only on request', async ({ page }) => {
  const picker = page.getByRole('group', { name: 'Compare 2 or 3 wishlist courses' });
  const options = picker.getByRole('checkbox');
  const compare = picker.getByRole('button', { name: 'Compare selected courses' });
  await expect(compare).toBeDisabled();
  for (const index of [0, 1, 2]) await options.nth(index).check();
  await options.nth(3).click();
  await expect(options.nth(3)).not.toBeChecked();
  await expect(picker.getByRole('status')).toHaveText(/Choose up to 3/);
  await options.nth(2).uncheck();
  const before = await page.evaluate(() => localStorage.getItem('basel-plan-v7:data-science'));
  await compare.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Compare courses' });
  await expect(dialog.getByRole('region', { name: 'Comparison details' }).getByRole('region')).toHaveCount(2);
  await expect(dialog.getByRole('button', { name: 'Close comparison' })).toBeFocused();
  const first = dialog.getByRole('region', { name: candidates[0].title, exact: true });
  await expect(first.getByText(`${candidates[0].cp} CP`, { exact: true })).toBeVisible();
  await expect(first.getByText(candidates[0].lecturer?.trim() || 'Not specified', { exact: true }).first()).toBeVisible();
  await expect(dialog.getByText('Differs').first()).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('basel-plan-v7:data-science'))).toBe(before);
  const clash = findConflicts([planned, candidates[0]], 's1')[0];
  if (clash) await expect(first.getByText(new RegExp(clash.day))).toBeVisible();
  else if (candidates[0].schedule?.length) await expect(first.getByText('No clashes in listed sessions')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(compare).toBeFocused();
  await compare.press('Enter');
  await dialog.getByLabel('Check against semester').selectOption('s3');
  await first.getByRole('button', { name: 'Add to Sem 3' }).click();
  await expect(first.getByRole('button', { name: /already planned/i })).toHaveAttribute('aria-disabled', 'true');
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('basel-plan-v7:data-science')!).s3)).toContain(ids[0]);
});

test('comparison stacks its cards at 390 px without horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const picker = page.getByRole('group', { name: 'Compare 2 or 3 wishlist courses' });
  await picker.getByRole('checkbox').nth(0).check();
  await picker.getByRole('checkbox').nth(1).check();
  await picker.getByRole('button', { name: 'Compare selected courses' }).click();
  const dialog = page.getByRole('dialog', { name: 'Compare courses' });
  const cards = dialog.getByRole('region', { name: 'Comparison details' }).getByRole('region');
  await expect(cards).toHaveCount(2);
  const [a, b] = await Promise.all([cards.nth(0).boundingBox(), cards.nth(1).boundingBox()]);
  expect(a && b && b.y > a.y).toBe(true);
  expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
});
