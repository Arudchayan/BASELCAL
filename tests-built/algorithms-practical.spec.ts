import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

for (const width of [1280, 390]) {
  test(`Spring Algorithms practical preserves Wednesday group 02 at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 840 });
    await page.addInitScript(() => localStorage.setItem('basel-plan-v7:data-science',
      JSON.stringify({ s1: ['AD-62061'], s2: [], s3: [], s4: [] })));
    await page.goto('/');
    await page.getByRole('combobox', { name: 'Start term' }).selectOption('spring-2027');
    await expect(page.locator('.semester-grid').getByRole('link', { name: /Algorithms and Data Structures.*official course page/ }))
      .toHaveAttribute('href', /id=306392$/);
    await page.getByRole('button', { name: 'Timetable view' }).click();

    const week = page.getByLabel('Timetable week date');
    const slots = page.locator(width === 1280 ? '.tt-session' : '.timetable-agenda__item').filter({ hasText: 'Algorithms and Data Structures' });
    for (const day of ['2027-02-24', '2027-03-24', '2027-03-31', '2027-04-07', '2027-06-02']) {
      await week.fill(day);
      await expect(slots).toHaveCount(day === '2027-03-31' ? 0 : 1);
      if (day !== '2027-03-31') await expect(slots).toContainText('10:15');
    }

    await page.getByRole('button', { name: 'Export Sem 1 (.ics)' }).click();
    const dialog = page.getByRole('dialog', { name: 'Calendar export preview' });
    await expect(dialog).toContainText('14 events');
    const [download] = await Promise.all([
      page.waitForEvent('download'), dialog.getByRole('button', { name: 'Download .ics' }).click(),
    ]);
    const ics = await readFile((await download.path())!, 'utf8');
    const events = [...ics.matchAll(/BEGIN:VEVENT\r\n([\s\S]*?)\r\nEND:VEVENT/g)].map(match => match[1]);
    expect(events).toHaveLength(2);
    for (const [event, date] of events.map((event, i) => [event, ['0224', '0407'][i]])) {
      expect(event).toContain(`DTSTART;TZID=Europe/Zurich:2027${date}T101500`);
      expect(event).toContain(`DTEND;TZID=Europe/Zurich:2027${date}T120000`);
      expect(event).toMatch(/LOCATION:Pharmazentrum.*U1075/);
    }
    expect(ics).not.toMatch(/20270331T|midterm/i);
  });
}
