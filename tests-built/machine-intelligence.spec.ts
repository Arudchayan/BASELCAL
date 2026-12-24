import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const key = 'basel-plan-v7:data-science';
const dates = '0222 0301 0308 0315 0322 0405 0412 0419 0426 0503 0510 0524 0531'.split(' ');

for (const width of [1280, 390]) {
  test(`Machine Intelligence weekly view and download use the official Spring 2027 dates at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 840 });
    await page.addInitScript(key => localStorage.setItem(key,
      JSON.stringify({ s1: ['ML-45366'], s2: [], s3: [], s4: [] })), key);
    await page.goto('/');
    await page.getByRole('combobox', { name: 'Start term' }).selectOption('spring-2027');
    await expect(page.locator('.semester-grid').getByRole('link', { name: /Machine Intelligence.*official course page/ }))
      .toHaveAttribute('href', /id=306356$/);
    await page.getByRole('button', { name: 'Timetable view' }).click();
    const week = page.getByLabel('Timetable week date');
    for (const day of ['2027-03-22', '2027-03-29', '2027-04-05', '2027-05-17', '2027-05-24']) {
      await week.fill(day);
      const slots = page.locator(width === 1280 ? '.tt-session' : '.timetable-agenda__item').filter({ hasText: 'Machine Intelligence' });
      await expect(slots).toHaveCount(day === '2027-03-29' || day === '2027-05-17' ? 0 : 1);
      if (day !== '2027-03-29' && day !== '2027-05-17') await expect(slots).toContainText(/10:15/);
    }
    const saved = await page.evaluate(key => localStorage.getItem(key), key);
    await page.getByRole('button', { name: 'Export Sem 1 (.ics)' }).click();
    const dialog = page.getByRole('dialog', { name: 'Calendar export preview' });
    await expect(dialog).toContainText('13 events');
    const [download] = await Promise.all([
      page.waitForEvent('download'), dialog.getByRole('button', { name: 'Download .ics' }).click(),
    ]);
    const ics = await readFile((await download.path())!, 'utf8');
    const events = [...ics.matchAll(/BEGIN:VEVENT\r\n([\s\S]*?)\r\nEND:VEVENT/g)].map(match => match[1]);
    expect(events).toHaveLength(3);
    const actual = events.flatMap(event => {
      expect(event).toMatch(/DTEND;TZID=Europe\/Zurich:2027\d{4}T120000/);
      expect(event).toMatch(/^LOCATION:Spiegelgasse 1.*00\.003/m);
      const start = /DTSTART;TZID=Europe\/Zurich:2027(\d{2})(\d{2})T101500/.exec(event)!;
      const end = /UNTIL=2027(\d{4})T(\d{6})Z/.exec(event)!;
      expect(end[2]).toBe(end[1] === '0322' ? '225900' : '215900');
      const expanded: string[] = [];
      for (const day = new Date(Date.UTC(2027, +start[1] - 1, +start[2]));
        day.toISOString().slice(5, 10).replace('-', '') <= end[1]; day.setUTCDate(day.getUTCDate() + 7)) {
        expanded.push(day.toISOString().slice(5, 10).replace('-', ''));
      }
      return expanded;
    });
    expect(actual.sort()).toEqual(dates);
    expect(await page.evaluate(key => localStorage.getItem(key), key)).toBe(saved);
  });
}
