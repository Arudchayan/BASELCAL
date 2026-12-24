import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const courseId = 'ML-78174';
const key = 'basel-plan-v7:data-science';
const title = 'Modern Reinforcement Learning: From Agents to LLMs';
const dates = '0226 0305 0312 0319 0409 0416 0423 0430 0514 0521 0528 0604'.split(' ');

for (const width of [1280, 390]) {
  test(`Modern Reinforcement Learning shows and exports the published slots at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 840 });
    await page.addInitScript(({ key, courseId }) => localStorage.setItem(key,
      JSON.stringify({ s1: [courseId], s2: [], s3: [], s4: [] })), { key, courseId });
    await page.goto('/');
    await page.getByRole('combobox', { name: 'Start term' }).selectOption('spring-2027');
    await expect(page.locator('.semester-grid').getByRole('link', { name: /Modern Reinforcement Learning.*official course page/ }))
      .toHaveAttribute('href', /id=306380$/);
    await page.getByRole('button', { name: 'Timetable view' }).click();
    const panel = page.getByRole('region', { name: 'Assessments for my plan' });
    const toggle = panel.getByRole('button', { name: 'Assessments for my plan' });
    await toggle.click();
    await expect(panel.locator('.assessment-entry--unconfirmed')).toContainText('Spring 2027 date, time, and room are not confirmed.');
    await expect(panel.locator('.assessment-entry--confirmed, .assessment-entry--expected')).toHaveCount(0);
    await toggle.click();
    const week = page.getByLabel('Timetable week date');
    const slots = page.locator(width === 1280 ? '.tt-session' : '.timetable-agenda__item').filter({ hasText: title });
    for (const day of ['2027-03-19', '2027-04-09', '2027-06-04']) {
      await week.fill(day);
      await expect(slots).toHaveCount(2);
      await expect(slots.filter({ hasText: '14:15' })).toHaveCount(1);
      await expect(slots.filter({ hasText: '16:15' })).toHaveCount(1);
    }
    for (const day of ['2027-03-26', '2027-04-02', '2027-05-07']) {
      await week.fill(day);
      await expect(slots).toHaveCount(0);
    }
    const saved = await page.evaluate(key => localStorage.getItem(key), key);
    await page.getByRole('button', { name: 'Export Sem 1 (.ics)' }).click();
    const dialog = page.getByRole('dialog', { name: 'Calendar export preview' });
    await expect(dialog).toContainText('24 events');
    const [download] = await Promise.all([
      page.waitForEvent('download'), dialog.getByRole('button', { name: 'Download .ics' }).click(),
    ]);
    const ics = await readFile((await download.path())!, 'utf8');
    const events = [...ics.matchAll(/BEGIN:VEVENT\r\n([\s\S]*?)\r\nEND:VEVENT/g)].map(match => match[1]);
    expect(events).toHaveLength(6);
    const actual = events.flatMap(event => {
      expect(event).toMatch(/^LOCATION:Spiegelgasse 1.*00\.003/m);
      const start = /DTSTART;TZID=Europe\/Zurich:2027(\d{2})(\d{2})T(141500|161500)/.exec(event)!;
      const end = /UNTIL=2027(\d{4})T\d{6}Z/.exec(event)!;
      expect(event).toContain(start[3] === '141500' ? 'T160000' : 'T170000');
      const expanded: string[] = [];
      for (const day = new Date(Date.UTC(2027, +start[1] - 1, +start[2])); day.toISOString().slice(5, 10).replace('-', '') <= end[1]; day.setUTCDate(day.getUTCDate() + 7)) {
        expanded.push(day.toISOString().slice(5, 10).replace('-', '') + start[3]);
      }
      return expanded;
    });
    expect(actual.sort()).toEqual(dates.flatMap(date => [date + '141500', date + '161500']));
    expect(ics).not.toMatch(/20260713|Written exam/);
    expect(await page.evaluate(key => localStorage.getItem(key), key)).toBe(saved);
  });
}
