import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const name = 'Deep Learning for Medical Image Analysis';
const key = 'basel-plan-v7:data-science';

test('mobile keyboard preview and file agree on the dated MIA fixture and Easter break', async ({ page }) => {
  // The stock catalogue still links an old VV ID. Simulate a dated UniCal
  // response through the current catalogue key, not a live term correction.
  await page.route('**/api/unical-resolve', route => route.fulfill({ json: {
    ok: true, events: [{ vvId: '299034', schedule: [{
      day: 'Wednesday', time: '15:15 - 17:00', room: 'Fixture room',
      from: '2027-02-24', until: '2027-06-02',
    }] }], errors: [],
  } }));
  await page.goto('/');
  await page.getByRole('button', { name: 'Import UniCal calendar link' }).click();
  await page.getByLabel('UniCal URL').fill('https://unical.unibas.ch/calendar?e=00299034');
  await page.getByRole('button', { name: 'Preview match' }).click();
  await page.getByRole('button', { name: 'Replace Sem 1' }).click();
  await page.getByRole('dialog', { name: /Replace Sem 1/ }).getByRole('button', { name: 'Replace Sem 1' }).click();
  await page.getByRole('combobox', { name: 'Start term' }).selectOption('spring-2027');
  const oldPlan = await page.evaluate(k => localStorage.getItem(k), key);
  await page.setViewportSize({ width: 320, height: 720 });
  const opener = page.getByRole('button', { name: 'Export Sem 1 (.ics)' });
  await opener.focus();
  await opener.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Calendar export preview' });
  await expect(dialog).toContainText('14 events · 2027-02-24 to 2027-06-02');
  await expect(dialog).toContainText('2027-03-31 · Easter break');
  await dialog.getByText(new RegExp(name)).click();
  await expect(dialog.getByText('2027-03-24', { exact: true })).toBeVisible();
  await expect(dialog.getByText('2027-04-07', { exact: true })).toBeVisible();
  expect(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth + 1)).toBe(true);
  const button = dialog.getByRole('button', { name: 'Download .ics' });
  await dialog.getByRole('button', { name: 'Close', exact: true }).focus();
  await page.keyboard.press('Tab');
  await expect(button).toBeFocused();
  const [file] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Enter')]);
  const ics = await readFile((await file.path())!, 'utf8');
  expect(ics).toContain('DTSTART;TZID=Europe/Zurich:20270224T151500');
  expect(ics).toContain('UNTIL=20270602T215900Z');
  expect(ics).toContain('EXDATE;TZID=Europe/Zurich:20270331T151500');
  expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(1); // one weekly series; 15 starts minus one EXDATE
  expect(await page.evaluate(k => localStorage.getItem(k), key)).toBe(oldPlan);
});

test('an undated catalogue slot is explained and cannot be downloaded', async ({ page }) => {
  await page.addInitScript(key => localStorage.setItem(key,
    JSON.stringify({ s1: [], s2: ['E-53822'], s3: [], s4: [] })), key);
  await page.goto('/');
  await page.getByRole('button', { name: 'Export timetable to calendar (.ics)' }).click();
  const dialog = page.getByRole('dialog', { name: 'Calendar export preview' });
  await expect(dialog).toContainText('Not included');
  await expect(dialog).toContainText('Meeting date range is not confirmed');
  await expect(dialog.getByRole('button', { name: 'Download .ics' })).toBeDisabled();
});
