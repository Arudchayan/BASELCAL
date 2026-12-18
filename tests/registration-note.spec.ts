import { test, expect } from '@playwright/test';

const key = 'basel-plan-v7:data-science';
const snapshotKey = 'basel-timetable-baseline-v1:data-science';
const current = 'https://vorlesungsverzeichnis.unibas.ch/en/course-directory?id=306356';
const archived = 'https://vorlesungsverzeichnis.unibas.ch/en/course-directory?id=297695';

test('Spring 2027 planned seminar shows its verified registration note without writing to plan storage', async ({ page }) => {
  await page.addInitScript(({ key, snapshotKey, archived }) => {
    localStorage.setItem(key, JSON.stringify({ s1: [], s2: ['ML-45366', 'M-66096'], s3: [], s4: [] }));
    localStorage.setItem(snapshotKey, JSON.stringify({ section: 'ML-45366', title: 'Machine Intelligence',
      listing: archived, savedOn: '2026-12-01', slots: [{ day: 'Monday', time: '10:15 - 12:00', room: 'Archived fixture room' }] }));
  }, { key, snapshotKey, archived });
  await page.goto('/');
  const board = page.locator('.semester-grid');
  await expect(board.getByRole('link', { name: /Machine Intelligence.*official course page/ })).toHaveAttribute('href', current);
  await expect(board.getByText('Registration note:')).toHaveCount(1);
  await page.evaluate(({ key, snapshotKey }) => {
    const original = Storage.prototype.setItem;
    const remove = Storage.prototype.removeItem;
    const writes: string[] = [];
    Object.defineProperty(window, 'registrationTestWrites', { value: writes });
    Storage.prototype.setItem = function (name, value) {
      if (name === key || name === snapshotKey) writes.push(name);
      return original.call(this, name, value);
    };
    Storage.prototype.removeItem = function (name) {
      if (name === key || name === snapshotKey) writes.push(name);
      return remove.call(this, name);
    };
  }, { key, snapshotKey });
  await board.getByRole('button', { name: 'Details for Machine Intelligence', exact: true }).click();
  const dialog = page.getByRole('dialog');
  const note = dialog.getByRole('region', { name: 'Registration note' });
  await expect(note).toContainText('24 places, first come with preference for master’s students');
  await expect(note.locator('time')).toHaveAttribute('datetime', '2027-02-22T10:15:00+01:00');
  await expect(dialog.getByText(/basic knowledge in probability theory and statistics/)).toBeVisible();
  await expect(dialog.getByText(/24 places/)).toHaveCount(1);
  await expect(dialog.getByRole('link', { name: 'Open official course page' })).toHaveAttribute('href', current);
  await dialog.getByText('Timetable changes', { exact: true }).click();
  await expect(dialog.getByRole('link', { name: 'Open official timetable listing' })).toHaveAttribute('href', current);
  await expect(dialog.getByText(/Unconfirmed: the same listing/)).toBeVisible();
  await expect(dialog.getByText('Archived fixture room', { exact: false })).toHaveCount(0);
  await expect(dialog.locator(`a[href="${archived}"]`)).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  expect(await page.evaluate(() => (window as Window & { registrationTestWrites?: string[] }).registrationTestWrites)).toEqual([]);
});

test('same seminar in another term shows no current registration rule', async ({ page }) => {
  await page.addInitScript(({ key }) => {
    localStorage.setItem(key, JSON.stringify({ s1: [], s2: [], s3: [], s4: ['ML-45366'] }));
  }, { key });
  await page.goto('/');
  const board = page.locator('.semester-grid');
  await expect(board.getByRole('link', { name: /Machine Intelligence.*archived Spring 2026/ })).toHaveAttribute('href', archived);
  await expect(board.getByText('Registration note:')).toHaveCount(0);
  await board.getByRole('button', { name: 'Details for Machine Intelligence', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText(/basic knowledge in probability theory and statistics/)).toBeVisible();
  await expect(dialog.getByText(/limited to 24|first lecture|Registration note/)).toHaveCount(0);
  await expect(dialog.getByRole('link', { name: 'Open archived Spring 2026 listing' })).toHaveAttribute('href', archived);
  await dialog.getByText('Timetable changes', { exact: true }).click();
  await expect(dialog.getByRole('link', { name: 'Open archived Spring 2026 timetable listing' })).toHaveAttribute('href', archived);
  await expect(dialog.locator(`a[href="${current}"]`)).toHaveCount(0);
});
