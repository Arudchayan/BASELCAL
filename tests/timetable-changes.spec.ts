import { expect, test } from '@playwright/test';

const programme = 'data-science';
const planKey = `basel-plan-v7:${programme}`;
const snapshotKey = `basel-timetable-baseline-v1:${programme}`;
const title = 'Numerical Methods for Partial Differential Equations';
const source = 'https://vorlesungsverzeichnis.unibas.ch/en/course-directory?id=302777';
const previous = {
  section: 'M-12246',
  title,
  listing: source,
  savedOn: '2026-12-01',
  slots: [{ day: 'Thursday', time: '09:15–10:00', room: 'Fixture old room' }],
};

test('one planned section compares without modifying persisted data', async ({ page }) => {
  await page.addInitScript(({ planKey, snapshotKey, previous }) => {
    localStorage.setItem(planKey, JSON.stringify({ s1: [{ id: previous.section, allocatedModule: 'Electives in Data Science' }], s2: [], s3: [], s4: [] }));
    localStorage.setItem(snapshotKey, JSON.stringify(previous));
  }, { planKey, snapshotKey, previous });
  await page.goto('/');
  const opener = page.getByRole('button', { name: `Details for ${title}`, exact: true });
  await expect(opener).toBeVisible();
  const stored = () => page.evaluate(() => JSON.stringify({ ...localStorage }));
  // Startup persists the empty notes ledger independently of this dialog.
  await expect.poll(() => page.evaluate((key) => localStorage.getItem(key), `basel-notes-v7:${programme}`)).toBe('{}');
  const before = await stored();
  await opener.click();
  const dialog = page.getByRole('dialog', { name: title });
  await expect(dialog.getByText(/January\/February 2026/)).toBeVisible();
  await expect(dialog.getByTitle("Date this course's VV detail was last verified against the official catalog", { exact: true })).toHaveCount(0);
  await dialog.getByText('Timetable changes', { exact: true }).click();
  await expect(dialog.getByText(/09:15–10:00.*Fixture old room/)).toBeVisible();
  await expect(dialog.getByText(/10:15–12:00.*Spiegelgasse 5/).first()).toBeVisible();
  await expect(dialog.getByText(/Timetable last verified:/).locator('time')).toHaveAttribute('datetime', '2026-12-11');
  await expect(dialog.getByRole('link', { name: 'Open official timetable listing' })).toHaveAttribute('href', source);
  await dialog.getByRole('button', { name: 'Close course details' }).click();
  await expect(dialog).toHaveCount(0);
  expect(await stored()).toBe(before);
});

test('a prior snapshot stays accessible if the section is missing', async ({ page }) => {
  await page.addInitScript(({ snapshotKey, previous }) => {
    localStorage.setItem(snapshotKey, JSON.stringify({ ...previous, section: 'missing-fixture-section' }));
  }, { snapshotKey, previous });
  await page.goto('/');
  await page.getByText('Timetable changes', { exact: true }).click();
  await expect(page.getByText(/^Unconfirmed:/)).toBeVisible();
  await expect(page.getByText(/Timetable check date unavailable/)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open official timetable listing' })).toHaveAttribute('href', source);
  expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}').section, snapshotKey))
    .toBe('missing-fixture-section');
});

test('first capture is explicit and uses a separate key', async ({ page }) => {
  await page.addInitScript(({ planKey, previous }) => {
    localStorage.setItem(planKey, JSON.stringify({ s1: [previous.section], s2: [], s3: [], s4: [] }));
  }, { planKey, previous });
  await page.goto('/');
  await page.getByRole('button', { name: `Details for ${title}`, exact: true }).click();
  const dialog = page.getByRole('dialog', { name: title });
  await dialog.getByText('Timetable changes', { exact: true }).click();
  const read = (key: string) => page.evaluate((k) => localStorage.getItem(k), key);
  const planBefore = await read(planKey);
  expect(await read(snapshotKey)).toBeNull();
  await dialog.getByRole('button', { name: 'Save timetable snapshot' }).click();
  await expect(dialog.getByText('No timetable differences from your saved snapshot.')).toBeVisible();
  expect(await read(planKey)).toBe(planBefore);
  const persisted = await read(snapshotKey);
  expect(JSON.parse(persisted ?? '{}').listing).toBe(source);
  await page.reload();
  await page.getByRole('button', { name: `Details for ${title}`, exact: true }).click();
  await dialog.getByText('Timetable changes', { exact: true }).click();
  await expect(dialog.getByText('No timetable differences from your saved snapshot.')).toBeVisible();
  expect(await read(snapshotKey)).toBe(persisted);
});

test('an applied practical is not compared with the bundled lecture', async ({ page }) => {
  await page.addInitScript(({ planKey, snapshotKey }) => {
    localStorage.setItem(planKey, JSON.stringify({ s1: [], s2: [{ id: 'ML-13548', practicalChoice: '13548-03' }], s3: [], s4: [] }));
    localStorage.setItem(snapshotKey, JSON.stringify({
      section: 'ML-13548', title: 'Foundations of Artificial Intelligence',
      listing: 'https://vorlesungsverzeichnis.unibas.ch/en/course-directory?id=297690',
      savedOn: '2026-12-01',
      slots: [{ day: 'Monday', time: '16:15–18:00', room: 'Fixture lecture' }],
    }));
  }, { planKey, snapshotKey });
  await page.goto('/');
  await page.getByRole('button', { name: 'Details for Foundations of Artificial Intelligence', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Foundations of Artificial Intelligence', exact: true });
  await dialog.getByText('Timetable changes', { exact: true }).click();
  await expect(dialog.getByText(/Unconfirmed: the selected practical/)).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Save timetable snapshot' })).toHaveCount(0);
  await expect(dialog.getByRole('link', { name: 'Open official timetable listing' })).toHaveCount(0);
  const saved = await page.evaluate((key) => localStorage.getItem(key), snapshotKey);
  expect(JSON.parse(saved ?? '{}').slots[0].room).toBe('Fixture lecture');
});
