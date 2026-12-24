import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const name = 'Applied Programming Projects';
const key = 'basel-plan-v7:data-science';

for (const width of [390, 1280]) {
  test(`Applied Programming Projects keeps Spring and Fall rooms separate at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 840 });
    for (const season of ['fall', 'spring'] as const) {
      await page.addInitScript(k => localStorage.setItem(k, JSON.stringify({ s1: ['E-64323'], s2: [], s3: [], s4: [] })), key);
      await page.goto('/');
      await page.getByRole('combobox', { name: 'Start term' }).selectOption(season === 'fall' ? 'fall-2026' : 'spring-2027');
      await page.getByRole('button', { name: 'Timetable view' }).click();
      const week = page.getByLabel('Timetable week date');
      const slot = page.locator(width === 1280 ? '.tt-session' : '.timetable-agenda__item').filter({ hasText: name });
      const checkpoints = season === 'fall'
        ? [['2026-10-12', 'Kollegienhaus'], ['2026-10-19', 'Seminarraum S 01']]
        : [['2027-03-22', 'Sitzungszimmer S 183'], ['2027-03-29', ''], ['2027-04-05', 'Sitzungszimmer S 183'], ['2027-05-17', ''], ['2027-05-24', 'Sitzungszimmer S 183']];
      for (const [date, room] of checkpoints) {
        await week.fill(date);
        if (room) await expect(slot).toContainText(room);
        else await expect(slot).toHaveCount(0);
      }
      const before = await page.evaluate(k => localStorage.getItem(k), key);
      await page.getByRole('button', { name: 'Export Sem 1 (.ics)' }).click();
      const dialog = page.getByRole('dialog', { name: 'Calendar export preview' });
      await expect(dialog).toContainText('13 events');
      const [file] = await Promise.all([
        page.waitForEvent('download'), dialog.getByRole('button', { name: 'Download .ics' }).click(),
      ]);
      const data = await readFile((await file.path())!, 'utf8');
      expect(data).toContain(`DTSTART;TZID=Europe/Zurich:${season === 'fall' ? '20260921' : '20270222'}T141500`);
      expect(data).not.toContain(season === 'fall' ? 'Sitzungszimmer S 183' : 'Kollegienhaus');
      expect(data).toContain(season === 'fall' ? 'Seminarraum S 01' : 'Sitzungszimmer S 183');
      expect(await page.evaluate(k => localStorage.getItem(k), key)).toBe(before);
    }
  });
}
