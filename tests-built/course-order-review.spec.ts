import { expect, test } from '@playwright/test';
import { COURSES } from '../src/courses';

const planKey = 'basel-plan-v7:data-science';
const marksKey = 'basel-completed-v1:data-science';
const hpc = COURSES.find(course => course.id === 'S-17164')!;
const privacy = COURSES.find(course => course.id === 'S-67924')!;

for (const width of [390, 1280]) {
  test(`review course order across semesters without changing the board (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript(({ planKey, marksKey }) => {
      localStorage.setItem(planKey, JSON.stringify({ s1: ['S-17164'], s2: ['S-67924'], s3: ['S-45402'], s4: [] }));
      localStorage.setItem(marksKey, JSON.stringify({ 'S-45402': true }));
    }, { planKey, marksKey });
    await page.goto('/');
    const read = () => page.evaluate(keys => keys.map(key => localStorage.getItem(key)), [planKey, marksKey]);
    const before = await read();
    const summary = page.locator('summary').filter({ hasText: /^Course order review/ });
    await expect(summary).toHaveText('Course order review (2 courses)');
    const review = summary.locator('..');
    await expect(review).not.toHaveAttribute('open', '');
    await summary.press('Enter');
    await expect(review).toHaveAttribute('open', '');
    await expect(review.getByText(/Advisory catalogue references only, not proof of eligibility/)).toBeVisible();
    await expect(review.getByText(/VV names Foundations of Distributed Systems; it is planned in Sem 3./)).toHaveCount(2);
    await expect(review.getByRole('button', { name: `Review ${hpc.title} details` })).toBeVisible();
    await expect(review.getByRole('button', { name: `Review ${privacy.title} details` })).toBeVisible();
    expect(await review.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    expect(await read()).toEqual(before);
    // Opening details from the review uses the same existing dialog and a stable return target.
    await review.getByRole('button', { name: `Review ${hpc.title} details` }).press('Enter');
    const modal = page.getByRole('dialog');
    await expect(modal).toBeVisible();
    await modal.getByText('Course order hint', { exact: true }).press('Enter');
    await expect(modal.getByText(/VV names Foundations of Distributed Systems; it is planned in Sem 3./)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(summary).toBeFocused();
    expect(await read()).toEqual(before);
    // A deliberate change to course placement resolves only the corresponding advisory hint.
    const card = page.locator('[data-rfd-draggable-id]').filter({ hasText: hpc.title }).filter({
      has: page.getByRole('combobox', { name: new RegExp('Move .*' + hpc.title + '.* to another semester') })
    });
    await card.getByRole('combobox', { name: new RegExp('Move .*' + hpc.title + '.* to another semester') }).selectOption('s4');
    await expect(review.locator('summary')).toHaveText('Course order review (1 course)');
    await expect(review.getByRole('button', { name: `Review ${hpc.title} details` })).toHaveCount(0);
    const moved = await read();
    expect(moved[0]).not.toBe(before[0]);
    expect(moved[1]).toBe(before[1]);
    // Dismissing the final hint in the details modal removes its row but not the disclosure or focus.
    await review.getByRole('button', { name: `Review ${privacy.title} details` }).press('Enter');
    await modal.getByText('Course order hint', { exact: true }).press('Enter');
    await modal.getByRole('button', { name: 'Dismiss course order hints' }).press('Enter');
    await page.keyboard.press('Escape');
    await expect(review.locator('summary')).toBeFocused();
    await expect(review.locator('summary')).toHaveText('Course order review (0 courses)');
    await expect(review.getByText('No undismissed course order hints in this plan.')).toBeVisible();
    expect(await read()).toEqual(moved);
  });
}

test('missing named course is distinguished from a later planned course, with no eligibility claim', async ({ page }) => {
  await page.addInitScript(key => localStorage.setItem(key, JSON.stringify({
    s1: ['S-17164'], s2: [], s3: [], s4: []
  })), planKey);
  await page.goto('/');
  const summary = page.getByText('Course order review (1 course)', { exact: true });
  await summary.press('Enter');
  const review = summary.locator('..');
  await expect(review.getByText('VV names Foundations of Distributed Systems; it is not in this plan.')).toBeVisible();
  await expect(review.getByText(/not proof of eligibility/)).toBeVisible();
});
