import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const key = 'basel-plan-v7:data-science';

for (const width of [1280, 390]) {
  test(`Analysis II practical omits Easter and downloads the moved room at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 840 });
    await page.addInitScript(key => localStorage.setItem(key,
      JSON.stringify({ s1: ['AD-11039'], s2: [], s3: [], s4: [] })), key);
    await page.goto('/');
    await page.getByRole('combobox', { name: 'Start term' }).selectOption('spring-2027');
    await expect(page.locator('.semester-grid').getByRole('link', { name: /Analysis II.*official course page/ }))
      .toHaveAttribute('href', /id=306110$/);
    await page.getByRole('button', { name: 'Timetable view' }).click();

    const week = page.getByLabel('Timetable week date');
    const slots = page.locator(width === 1280 ? '.tt-session' : '.timetable-agenda__item').filter({ hasText: 'Analysis II' });
    for (const day of ['2027-03-23', '2027-03-30', '2027-04-27', '2027-05-04']) {
      await week.fill(day);
      await expect(slots).toHaveCount(day === '2027-03-30' ? 0 : 1);
      if (day !== '2027-03-30') await expect(slots).toContainText('12:15');
    }

    await page.getByRole('button', { name: 'Export Sem 1 (.ics)' }).click();
    const dialog = page.getByRole('dialog', { name: 'Calendar export preview' });
    await expect(dialog).toContainText('14 events');
    const [download] = await Promise.all([
      page.waitForEvent('download'), dialog.getByRole('button', { name: 'Download .ics' }).click(),
    ]);
    const ics = await readFile((await download.path())!, 'utf8');
    const events = [...ics.matchAll(/BEGIN:VEVENT\r\n([\s\S]*?)\r\nEND:VEVENT/g)].map(match => match[1]);
    expect(events).toHaveLength(4);
    const moved = events.find(event => event.includes('DTSTART;TZID=Europe/Zurich:20270427T121500'));
    expect(moved).toMatch(/LOCATION:Spiegelgasse 1.*00\.003/i);
    expect(moved).not.toContain('RRULE');
    for (const event of events.filter(event => event !== moved)) expect(event).toMatch(/LOCATION:Spiegelgasse 5.*05\.002/i);
    expect(ics).not.toContain('Kollegienhaus');
  });
}
