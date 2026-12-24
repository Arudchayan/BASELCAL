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
  await expect(dialog.getByText(/basic probability, statistics/)).toBeVisible();
  await expect(dialog.getByText(/24 places/)).toHaveCount(1);
  await expect(dialog.getByRole('link', { name: 'Open official course page' })).toHaveAttribute('href', current);
  await dialog.getByText('Timetable changes', { exact: true }).click();
  await expect(dialog.getByRole('link', { name: 'Open official timetable listing' })).toHaveAttribute('href', current);
  await expect(dialog.getByText('Unconfirmed: listing, time or room not confirmed. Not evidence of cancellation.', { exact: true })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Acknowledge timetable changes' })).toHaveCount(0);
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
  await expect(board.getByRole('link', { name: /Machine Intelligence.*Spring 2027/ })).toHaveAttribute('href', current);
  await expect(board.getByText('Registration note:')).toHaveCount(0);
  await board.getByRole('button', { name: 'Details for Machine Intelligence', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText(/basic probability, statistics/)).toBeVisible();
  await expect(dialog.getByText(/limited to 24|first lecture|Registration note/)).toHaveCount(0);
  await expect(dialog.getByRole('link', { name: 'Open Spring 2027 listing' })).toHaveAttribute('href', current);
  await dialog.getByText('Timetable changes', { exact: true }).click();
  await expect(dialog.getByRole('link', { name: 'Open Spring 2027 timetable listing' })).toHaveAttribute('href', current);
  await expect(dialog.locator(`a[href="${archived}"]`)).toHaveCount(0);
});

test('Bayesian Reasoning has its own published allocation, not a first-meeting rule', async ({ page }) => {
  const source = 'https://vorlesungsverzeichnis.unibas.ch/en/course-directory?id=306931';
  await page.addInitScript(({ key }) => {
    localStorage.setItem(key, JSON.stringify({ s1: [], s2: ['ML-80946'], s3: [], s4: [] }));
  }, { key });
  await page.goto('/');
  const board = page.locator('.semester-grid');
  const cardNote = board.getByText(/Registration note: 20 places/);
  await expect(cardNote).toContainText(/registration date, with priority for Mathematics and Computer Science bachelor’s and master’s students/i);
  await expect(cardNote).not.toContainText(/first meeting/i);
  await expect(board.getByRole('link', { name: /Bayesian Reasoning.*official course page/ })).toHaveAttribute('href', source);
  await board.getByRole('button', { name: 'Details for Bayesian Reasoning', exact: true }).click();
  const dialog = page.getByRole('dialog');
  const note = dialog.getByRole('region', { name: 'Registration note' });
  await expect(note).toContainText('80946-01 · Spring 2027');
  await expect(note).toContainText(/does not register you or show whether places are available/);
  await expect(note.getByText(/first meeting/i)).toHaveCount(0);
  await expect(note.locator('time')).toHaveCount(0);
  await expect(dialog.getByRole('link', { name: 'Open official course page' })).toHaveAttribute('href', source);
});
