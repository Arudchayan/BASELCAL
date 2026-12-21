import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const key = 'basel-plan-v7:data-science';
const dates = '0223 0302 0309 0316 0323 0406 0413 0420 0427 0504 0511 0518 0525 0601'.split(' ');

for (const width of [1280, 390]) {
  test(`Grundlagen der Finanz- und Versicherungsmathematik weekly view and download use the official Spring 2027 dates at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 840 });
    await page.addInitScript(key => localStorage.setItem(key,
      JSON.stringify({ s1: ['E-44811'], s2: [], s3: [], s4: [] })), key);
    await page.goto('/');
    await page.getByRole('combobox', { name: 'Start term' }).selectOption('spring-2027');
    await expect(page.locator('.semester-grid').getByRole('link', { name: /Grundlagen der Finanz- und Versicherungsmathematik.*official course page/ }))
      .toHaveAttribute('href', /id=297651$/);
    await page.getByRole('button', { name: 'Timetable view' }).click();
    const panel = page.getByRole('region', { name: 'Assessments for my plan' });
    const toggle = panel.getByRole('button', { name: 'Assessments for my plan' });
    await toggle.click();
    const exam = panel.locator('.assessment-entry--unconfirmed').filter({ hasText: 'Written exam' });
    await expect(exam).toContainText('Final teaching week; exact date, time, and room are not published.');
    await expect(panel.locator('.assessment-entry--confirmed, .assessment-entry--expected')).toHaveCount(0);
    await toggle.click();
    const week = page.getByLabel('Timetable week date');
    for (const day of ['2027-03-23', '2027-03-30', '2027-04-06']) {
      await week.fill(day);
      const slots = page.locator(width === 1280 ? '.tt-session' : '.timetable-agenda__item').filter({ hasText: 'Grundlagen der Finanz- und Versicherungsmathematik' });
      await expect(slots).toHaveCount(day === '2027-03-30' ? 0 : 1);
      if (day !== '2027-03-30') await expect(slots).toContainText(/09:15/);
    }
    const saved = await page.evaluate(key => localStorage.getItem(key), key);
    await page.getByRole('button', { name: 'Export Sem 1 (.ics)' }).click();
    const dialog = page.getByRole('dialog', { name: 'Calendar export preview' });
    await expect(dialog).toContainText('14 events');
    const [download] = await Promise.all([
      page.waitForEvent('download'), dialog.getByRole('button', { name: 'Download .ics' }).click(),
    ]);
    const ics = await readFile((await download.path())!, 'utf8');
    const events = [...ics.matchAll(/BEGIN:VEVENT\r\n([\s\S]*?)\r\nEND:VEVENT/g)].map(match => match[1]);
    expect(events).toHaveLength(2);
    const actual = events.flatMap(event => {
      expect(event).toMatch(/DTEND;TZID=Europe\/Zurich:2027\d{4}T120000/);
      expect(event).toMatch(/^LOCATION:Kollegienhaus.*114/m);
      const start = /DTSTART;TZID=Europe\/Zurich:2027(\d{2})(\d{2})T091500/.exec(event)!;
      const end = /UNTIL=2027(\d{4})T(\d{6})Z/.exec(event)!;
      expect(end[2]).toBe(end[1] === '0323' ? '225900' : '215900');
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
