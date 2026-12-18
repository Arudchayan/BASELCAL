import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const planKey = 'basel-plan-v7:data-science';
const startKey = 'basel-start-term-v1:data-science';

async function seed(page: Page) {
  await page.goto('/');
  await page.evaluate(key => localStorage.setItem(key, JSON.stringify({ s1: ['M-12246'], s2: [], s3: [], s4: [] })), planKey);
  await page.reload();
}

test('default stays unchanged; Spring persists and changes the board and seasonal advice', async ({page}) => {
  await seed(page);
  const select = page.getByRole('combobox', { name: 'Start term' });
  const semester = page.locator('.semester-card').first();
  await expect(select).toHaveValue('fall-2026');
  await expect(semester).toContainText('Sem 1 · Fall 2026');
  const before = await page.evaluate(key => localStorage.getItem(key), planKey);
  await select.selectOption('spring-2027');
  await expect(semester).toContainText('Sem 1 · Spring 2027');
  await expect(semester).toContainText('Usually only offered in Fall semesters!');
  await expect.poll(() => page.evaluate(key => localStorage.getItem(key), startKey)).toBe('spring-2027');
  await page.reload();
  await expect(select).toHaveValue('spring-2027');
  await expect(page.locator('.semester-card').nth(2)).toContainText('Sem 3 · Spring 2028');
  expect(await page.evaluate(key => localStorage.getItem(key), planKey)).toBe(before);
  await select.selectOption('fall-2026');
  expect(await page.evaluate(key => localStorage.getItem(key), startKey)).toBeNull();

  await semester.getByRole('button', { name: 'Remove Numerical Methods for Partial Differential Equations', exact: true }).click();
  await expect(semester).not.toContainText('Numerical Methods');
  await select.selectOption('fall-2027');
  await select.blur();
  await page.keyboard.press('Control+z');
  await expect(semester).toContainText('Numerical Methods');
  await expect(select).toHaveValue('fall-2027');
});

test('an alternate start travels in the actual share and the calendar marks provisional periods', async ({page, context}) => {
  await seed(page);
  const select = page.getByRole('combobox', { name: 'Start term' });
  await select.selectOption('spring-2032');
  await expect(page.getByText(/Provisional terms have no published dates/)).toBeVisible();
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export timetable to calendar (.ics)' }).click()]);
  const ics = await readFile((await file.path())!, 'utf8');
  expect(ics).toContain('X-BASELCAL-START-TERM:spring-2032');
  expect(ics).toContain('X-BASELCAL-PROVISIONAL:fall-2032,spring-2033,fall-2033');
  expect(ics).not.toMatch(/DTSTART;TZID=Europe\/Zurich:203[34]/);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('button', { name: /Share plan/i }).click();
  await page.getByRole('button', { name: 'Copy link', exact: true }).click();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  // Use the real copied link, but prepare a distinct saved plan and start term
  // before opening it to make restoration of each value observable.
  await page.evaluate(({startKey, planKey}) => {
    localStorage.setItem(startKey, 'spring-2027');
    localStorage.setItem(planKey, JSON.stringify({s1: ['ML-45366'], s2: [], s3: [], s4: []}));
  }, {startKey, planKey});
  await page.goto(link);
  await page.reload();
  await page.getByRole('button', { name: 'Load shared plan', exact: true }).click();
  await expect(select).toHaveValue('spring-2032');
  await expect(page.locator('.semester-card').nth(1)).toContainText('Fall 2032 · provisional');
  await expect(page.locator('.semester-card').first()).toContainText('Numerical Methods');
  await page.keyboard.press('Control+z');
  await expect(select).toHaveValue('spring-2027');
  await expect(page.locator('.semester-card').first()).toContainText('Machine Intelligence');
  await expect.poll(() => page.evaluate(key => localStorage.getItem(key), startKey)).toBe('spring-2027');
  await page.reload();
  await expect(select).toHaveValue('spring-2027');
  await expect(page.locator('.semester-card').first()).toContainText('Machine Intelligence');
});
