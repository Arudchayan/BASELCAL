import { createRequire } from 'node:module';
import { expect, test } from '@playwright/test';
import { COURSES } from '../src/courses';
import type { Course } from '../src/types';

const axePath = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
const catalog = COURSES as Course[];
// Independent catalogue membership oracle; no runtime import of types.ts,
// which loads examplePlan.json in the app bundler, not in the Node test runner.
const modules = new Set(['Admission requirement', 'Mathematical Foundations', 'Machine Learning Foundations',
  'Systems Foundations', 'Electives in Data Science', 'Thesis']);
const eligible = (course: Course) => course.eligibleModules?.length ? course.eligibleModules : [course.module];
const rendered = catalog.filter(course => eligible(course).some(module => modules.has(module)));
const unique = new Set(rendered.map(course => course.id)).size;
const appearances = rendered.reduce((total, course) => total + eligible(course).filter(module => modules.has(module)).length, 0);
const title = (id: string) => catalog.find(course => course.id === id)!.title;
for (const width of [390, 1280]) {
  test(`roadmap combines search/wishlist without changing credit totals or plan (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript(() => {
      localStorage.setItem('basel-shortlist-v7:data-science', JSON.stringify(['AD-10489-1', 'M-12246', 'M-66096']));
      localStorage.setItem('basel-plan-v7:data-science', JSON.stringify({ s1: ['AD-10489-1', 'M-12246'], s2: [], s3: [], s4: [] }));
      localStorage.setItem('basel-completed-v1:data-science', JSON.stringify({ 'M-12246': true }));
    });
    await page.addInitScript({ path: axePath });
    await page.goto('/');
    const planBytes = () => page.evaluate(() => [
      localStorage.getItem('basel-plan-v7:data-science'),
      localStorage.getItem('basel-completed-v1:data-science'),
    ]);
    const before = await planBytes();
    const discovery = page.getByRole('button', { name: 'Course Discovery', exact: true });
    await discovery.press('Enter');
    const roadmap = page.getByRole('dialog', { name: 'Degree requirements roadmap' });
    const group = roadmap.getByRole('group', { name: 'Roadmap course filters' });
    const search = group.getByRole('searchbox', { name: 'Search roadmap courses' });
    const only = group.getByRole('checkbox', { name: 'Wishlist only' });
    const status = group.getByRole('status');
    const reset = group.getByRole('button', { name: 'Reset filters' });
    const cards = roadmap.getByRole('button', { name: /^Wishlist: / });
    const header = roadmap.locator('.explorer-head');
    const headings = roadmap.locator('.explorer-scroll h2');
    const savings = () => page.evaluate(() => localStorage.getItem('basel-shortlist-v7:data-science'));
    const wishlistBefore = await savings();
    await expect(roadmap.getByRole('button', { name: 'Return to Planner' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(roadmap.getByRole('region', { name: 'Roadmap courses' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(search).toBeFocused();
    await expect(status).toHaveText(`${unique} matching courses`);
    await expect(cards).toHaveCount(appearances);
    await expect(headings).toHaveCount(6);
    const totals = await header.textContent();
    expect(totals).toContain('24 CP');
    expect(totals).toContain('16/64');

    await search.fill(' 10489 ');
    await expect(status).toHaveText('2 matching courses');
    await expect(cards).toHaveCount(2); // planned Analysis I is still searchable.
    await search.fill('  HÖRSAAL  -101 ');
    await expect(roadmap.getByRole('button', { name: `Wishlist: ${title('AD-10489-1')} (10489)`, exact: true })).toHaveCount(1);
    await expect(roadmap.getByRole('button', { name: `Wishlist: ${title('AD-10489-2')} (10489)`, exact: true })).toHaveCount(1);
    await search.fill('GIANLUCA CRIPPA');
    await expect(roadmap.getByRole('button', { name: `Wishlist: ${title('AD-10489-1')} (10489)`, exact: true })).toHaveCount(1);

    await search.fill('12246');
    await expect(status).toHaveText('1 matching course');
    const cross = roadmap.getByRole('button', { name: `Wishlist: ${title('M-12246')} (12246)`, exact: true });
    await expect(cross).toHaveCount(2);
    await only.check();
    await expect(cross).toHaveCount(2);
    const opener = cross.nth(1).locator('xpath=../..').getByRole('button', { name: 'Read Details', exact: true });
    await opener.press('Enter');
    const details = roadmap.getByRole('dialog', { name: title('M-12246') });
    await expect(details.getByRole('button', { name: 'Close', exact: true })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(details).toHaveCount(0);
    await expect(opener).toBeFocused();
    await search.fill('zzzz-no-roadmap-match');
    await expect(status).toHaveText('0 matching courses. No courses match these filters.');
    await expect(cards).toHaveCount(0);
    await expect(headings).toHaveCount(6);
    expect(await header.textContent()).toBe(totals);
    expect(await savings()).toBe(wishlistBefore);
    expect(await planBytes()).toEqual(before);
    expect(await roadmap.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    expect(await group.evaluate(async el => {
      const { axe } = window as Window & { axe: typeof import('axe-core') };
      const r = await axe.run(el, { runOnly: { type: 'tag', values: ['wcag2a','wcag2aa','wcag21a','wcag21aa'] } });
      return r.violations.map(x => x.id);
    })).toEqual([]);

    await search.fill('12246');
    await cross.first().press('Space');
    await expect(cross).toHaveCount(0);
    await expect(search).toBeFocused();
    await expect(status).toContainText('0 matching courses');
    await reset.press('Enter');
    await expect(search).toBeFocused();
    await expect(search).toHaveValue('');
    await expect(only).not.toBeChecked();
    await expect(status).toHaveText(`${unique} matching courses`);
    await expect(cards).toHaveCount(appearances);

    // Nested removal also needs a stable fallback because its exact opener
    // disappears from the wishlist-only results.
    await search.fill('66096');
    await only.check();
    const star = roadmap.getByRole('button', { name: `Wishlist: ${title('M-66096')} (66096)`, exact: true });
    await star.locator('xpath=../..').getByRole('button', { name: 'Read Details' }).press('Enter');
    await roadmap.getByRole('dialog', { name: title('M-66096') }).getByRole('button', { name: 'Remove from Wishlist' }).press('Enter');
    await expect(star).toHaveCount(0);
    await expect(search).toBeFocused();
    expect(await planBytes()).toEqual(before);
    await page.keyboard.press('Escape');
    await expect(discovery).toBeFocused();
  });
}
