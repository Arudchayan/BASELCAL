import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const name = 'Deep Learning for Medical Image Analysis';
const key = 'basel-plan-v7:data-science';

test('mobile preview, weekly timetable and file agree on the published MIA dates', async ({ page }) => {
  await page.addInitScript(key => localStorage.setItem(key,
    JSON.stringify({ s1: ['E-53822'], s2: [], s3: [], s4: [] })), key);
  await page.goto('/');
  await page.getByRole('combobox', { name: 'Start term' }).selectOption('spring-2027');
  await expect(page.getByRole('link', { name: /Deep Learning for Medical Image Analysis/ }).first())
    .toHaveAttribute('href', 'https://vorlesungsverzeichnis.unibas.ch/en/course-directory?id=307169');
  await page.getByRole('button', { name: 'Timetable view' }).click();
  const week = page.getByLabel('Timetable week date');
  await week.fill('2027-03-31');
  await expect(page.getByText(/Not meeting in week of 2027-03-29/)).toBeVisible();
  await week.fill('2027-04-07');
  await expect(page.getByText(/Hegenheimermattweg 167B/).first()).toBeVisible();
  const oldPlan = await page.evaluate(k => localStorage.getItem(k), key);
  await page.setViewportSize({ width: 320, height: 720 });
  const opener = page.getByRole('button', { name: 'Export Sem 1 (.ics)' });
  await opener.focus();
  await opener.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Calendar export preview' });
  await expect(dialog).toContainText('14 events · 2027-02-24 to 2027-06-02');
  await expect(dialog.getByRole('button', { name: 'Close', exact: true })).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(dialog.locator('summary').filter({ hasText: name })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(dialog.getByText('2027-03-24', { exact: true })).toBeVisible();
  await expect(dialog.getByText('2027-04-07', { exact: true })).toBeVisible();
  expect(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth + 1)).toBe(true);
  const dates = await dialog.locator('details li').allTextContents();
  const button = dialog.getByRole('button', { name: 'Download .ics' });
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(button).toBeFocused();
  const [file] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Enter')]);
  await expect(opener).toBeFocused();
  const ics = await readFile((await file.path())!, 'utf8');
  const expectedDates = [
    '2027-02-24', '2027-03-03', '2027-03-10', '2027-03-17', '2027-03-24',
    '2027-04-07', '2027-04-14', '2027-04-21', '2027-04-28', '2027-05-05',
    '2027-05-12', '2027-05-19', '2027-05-26', '2027-06-02',
  ];
  const events = Array.from(ics.matchAll(/BEGIN:VEVENT\r\n([\s\S]*?)\r\nEND:VEVENT/g), ([, event]) => event);
  expect(events).toHaveLength(2);
  // The first block ends before Swiss daylight saving time begins.
  expect(events[0]).toContain('UNTIL=20270324T225900Z');
  expect(events[1]).toContain('UNTIL=20270602T215900Z');
  const days = events.flatMap(event => {
    expect(event).toContain('LOCATION:Hegenheimermattweg 167B\\, Lecture Hall 02. 097');
    expect(event).toMatch(/DTEND;TZID=Europe\/Zurich:\d{8}T170000/);
    const start = /DTSTART;TZID=Europe\/Zurich:(\d{4})(\d{2})(\d{2})T151500/.exec(event)!;
    const until = /UNTIL=(\d{4})(\d{2})(\d{2})T/.exec(event)!;
    const actual: string[] = [];
    for (let day = Date.UTC(+start[1], +start[2] - 1, +start[3]);
      day <= Date.UTC(+until[1], +until[2] - 1, +until[3]); day += 7 * 86_400_000) {
      actual.push(new Date(day).toISOString().slice(0, 10));
    }
    return actual;
  });
  expect(days).toEqual(expectedDates);
  expect(dates).toEqual(expectedDates);
  expect(await page.evaluate(k => localStorage.getItem(k), key)).toBe(oldPlan);
});

test('an undated catalogue slot is explained and cannot be downloaded', async ({ page }) => {
  await page.addInitScript(key => localStorage.setItem(key,
    JSON.stringify({ s1: [], s2: ['E-64324'], s3: [], s4: [] })), key);
  await page.goto('/');
  await page.getByRole('button', { name: 'Export timetable to calendar (.ics)' }).click();
  const dialog = page.getByRole('dialog', { name: 'Calendar export preview' });
  await expect(dialog).toContainText('Not included');
  await expect(dialog).toContainText('Meeting date range is not confirmed');
  await expect(dialog.getByRole('button', { name: 'Download .ics' })).toBeDisabled();
});

test('stock Fall timetable excludes Dies Academicus but keeps both adjacent Fridays', async ({ page }) => {
  await page.addInitScript(key => localStorage.setItem(key, JSON.stringify({
    s1: ['AD-10489-1', 'AD-62060'], s2: [], s3: [], s4: [],
  })), key);
  await page.goto('/');
  await page.getByRole('button', { name: 'Export timetable to calendar (.ics)' }).click();
  const dialog = page.getByRole('dialog', { name: 'Calendar export preview' });
  await expect(dialog).toContainText('40 events');
  await expect(dialog.locator('summary').filter({ hasText: 'Analysis I' })).toContainText('27 events');
  await expect(dialog.locator('summary').filter({ hasText: 'Scientific Computing' })).toContainText('13 events');
  await expect(dialog).toContainText('2026-11-27 · Dies Academicus');
  const [download] = await Promise.all([
    page.waitForEvent('download'), dialog.getByRole('button', { name: 'Download .ics' }).click(),
  ]);
  const ics = await readFile((await download.path())!, 'utf8');
  const series = Array.from(ics.matchAll(/BEGIN:VEVENT\r\n([\s\S]*?)\r\nEND:VEVENT/g), match => {
    const start = /DTSTART;TZID=Europe\/Zurich:(\d{8})T(\d{6})/.exec(match[1])!;
    const end = /UNTIL=(\d{8})/.exec(match[1])![1];
    const excluded = new Set(/EXDATE;TZID=Europe\/Zurich:([^\r\n]+)/.exec(match[1])?.[1].split(',') ?? []);
    const dates: string[] = [];
    const day = new Date(start[1].replace(/^(....)(..)(..)$/, '$1-$2-$3'));
    for (; day.toISOString().slice(0, 10).replaceAll('-', '') <= end; day.setUTCDate(day.getUTCDate() + 7)) {
      const date = day.toISOString().slice(0, 10).replaceAll('-', '') + 'T' + start[2];
      if (!excluded.has(date)) dates.push(date);
    }
    return dates;
  });
  const dates = series.flat();
  expect(dates).toHaveLength(40);
  for (const time of ['081500', '101500']) {
    expect(dates).toContain('20261120T' + time);
    expect(dates).not.toContain('20261127T' + time);
    expect(dates).toContain('20261204T' + time);
  }
});

for (const width of [1280, 390]) {
  test(`the Fall Friday cancellation appears in the weekly view at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 840 });
    await page.addInitScript(key => localStorage.setItem(key, JSON.stringify({
      s1: ['AD-10489-1', 'AD-62060'], s2: [], s3: [], s4: [],
    })), key);
    await page.goto('/');
    await page.getByRole('button', { name: 'Timetable view' }).click();
    const date = page.getByLabel('Timetable week date');
    const friday = width === 1280
      ? page.locator('.timetable-grid > :last-child')
      : page.locator('.timetable-agenda__day').filter({ has: page.getByRole('heading', { name: 'Friday', exact: true }) });
    for (const week of ['2026-11-16', '2026-11-23', '2026-11-30']) {
      await date.fill(week);
      for (const title of ['Analysis I', 'Scientific Computing']) {
        const slots = friday.locator(width === 1280 ? '.tt-session' : '.timetable-agenda__item').filter({ hasText: title });
        if (week === '2026-11-23') await expect(slots).toHaveCount(0);
        else await expect(slots).toBeVisible();
      }
    }
  });
}
