import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const dates = [
  '2027-02-25', '2027-02-26', '2027-03-04', '2027-03-05', '2027-03-11', '2027-03-12',
  '2027-03-18', '2027-03-19', '2027-04-08', '2027-04-09', '2027-04-15', '2027-04-16',
  '2027-04-22', '2027-04-23', '2027-04-29', '2027-04-30', '2027-05-13', '2027-05-14',
  '2027-05-20', '2027-05-21', '2027-05-27', '2027-05-28', '2027-06-03', '2027-06-04',
];
const iso = (stamp: string) => stamp.replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3');
const room = 'Alte Universität, Hörsaal -101';

test('Analysis II Spring VV dates agree between the timetable and iCalendar export', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.addInitScript(() => {
    localStorage.setItem('basel-active-programme-v1', 'data-science');
    localStorage.setItem('basel-plan-v7:data-science', JSON.stringify({ s2: ['AD-10489-2'] }));
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Timetable view' }).click();
  await page.getByRole('group', { name: 'Timetable semester' }).getByRole('button', { name: 'Sem 2' }).click();
  const week = page.getByLabel('Timetable week date');
  const cards = page.locator('.tt-session').filter({ hasText: 'Analysis II' });
  for (const date of ['2027-02-22', '2027-03-15', '2027-04-05', '2027-05-10', '2027-05-31']) {
    await week.fill(date);
    await expect(cards).toHaveCount(2);
    for (const card of await cards.all()) {
      await expect(card).toHaveAttribute('title', /08:15.*10:00.*Hörsaal -101/s);
    }
  }
  for (const date of ['2027-02-15', '2027-03-22', '2027-03-29', '2027-05-03', '2027-06-07']) {
    await week.fill(date);
    await expect(cards).toHaveCount(0);
  }
  await page.getByRole('button', { name: 'Export Sem 2 (.ics)' }).click();
  const dialog = page.getByRole('dialog', { name: 'Calendar export preview' });
  await expect(dialog).toContainText('24 events');
  await dialog.locator('summary').filter({ hasText: 'Analysis II' }).click();
  expect(await dialog.locator('details li').allTextContents()).toEqual(dates);
  const [download] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Download .ics' }).click()]);
  const ics = (await readFile((await download.path())!, 'utf8')).replace(/\r?\n[ \t]/g, '');
  const events = ics.split('BEGIN:VEVENT').slice(1);
  expect(events).toHaveLength(6);
  const exported = [];
  for (const event of events) {
    const start = event.match(/^DTSTART;TZID=Europe\/Zurich:(\d{8})T081500\r?$/m);
    const end = event.match(/^RRULE:FREQ=WEEKLY;.*UNTIL=(\d{8})T\d{6}Z\r?$/m);
    expect(start).not.toBeNull();
    expect(end).not.toBeNull();
    expect(event).toMatch(/^DTEND;TZID=Europe\/Zurich:\d{8}T100000\r?$/m);
    expect(event.replaceAll('\\,', ',')).toContain(room);
    for (let day = Date.parse(iso(start![1])); day <= Date.parse(iso(end![1])); day += 7 * 86_400_000) {
      exported.push(new Date(day).toISOString().slice(0, 10));
    }
  }
  expect(exported.sort()).toEqual(dates);
});
