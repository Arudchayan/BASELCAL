import { expect, test, type Page } from '@playwright/test';

const programme = 'data-science';
const planKey = `basel-plan-v7:${programme}`;
const snapshotKey = `basel-timetable-baseline-v1:${programme}`;
const title = 'Numerical Methods for Partial Differential Equations';
const listing = 'https://vorlesungsverzeichnis.unibas.ch/en/course-directory?id=302777';
const baseline = {
  section: 'M-12246', title, listing, savedOn: '2026-12-01',
  slots: [{ day: 'Thursday', time: '09:15–10:00', room: 'Fixture old room' }],
};
const read = (page: Page, key: string) => page.evaluate(key => localStorage.getItem(key), key);
const otherBytes = (page: Page) => page.evaluate(key => JSON.stringify(Object.entries(localStorage)
  .filter(([name]) => name !== key).sort(([a], [b]) => a.localeCompare(b))), snapshotKey);

async function openDiff(page: Page, width: number) {
  await page.setViewportSize({ width, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(({ planKey, snapshotKey, baseline }) => {
    if (localStorage.getItem(planKey) === null) {
      localStorage.setItem(planKey, JSON.stringify({ s1: [{ id: baseline.section, allocatedModule: 'Electives in Data Science' }], s2: [], s3: [], s4: [] }));
      localStorage.setItem(snapshotKey, JSON.stringify(baseline));
    }
  }, { planKey, snapshotKey, baseline });
  await page.goto('/');
  await expect.poll(() => read(page, `basel-notes-v7:${programme}`)).toBe('{}');
  await page.getByRole('button', { name: `Details for ${title}`, exact: true }).click();
  const dialog = page.getByRole('dialog', { name: title });
  const summary = dialog.getByText('Timetable changes', { exact: true });
  await summary.press('Enter');
  await expect(dialog.getByText(/09:15–10:00.*Fixture old room/)).toBeVisible();
  return { dialog, summary, ack: dialog.getByRole('button', { name: 'Acknowledge timetable changes' }) };
}

for (const width of [390, 1280]) {
  test(`acknowledges confirmed timetable changes and returns focus (${width}px)`, async ({ page }) => {
    const { dialog, summary, ack } = await openDiff(page, width);
    const before = await otherBytes(page);
    await ack.press('Enter');
    await expect(dialog.getByText('Timetable snapshot saved.')).toBeVisible();
    await expect(dialog.getByText('No timetable differences from your saved snapshot.')).toBeVisible();
    await expect(ack).toHaveCount(0);
    await expect(summary).toBeFocused();
    const persisted = await read(page, snapshotKey);
    expect(JSON.parse(persisted ?? '{}')).toMatchObject({ section: baseline.section, listing });
    expect(persisted).not.toContain('Fixture old room');
    expect(await otherBytes(page)).toBe(before);
    await page.reload();
    await page.getByRole('button', { name: `Details for ${title}`, exact: true }).click();
    await dialog.getByText('Timetable changes', { exact: true }).press('Enter');
    await expect(dialog.getByText('No timetable differences from your saved snapshot.')).toBeVisible();
    expect(await read(page, snapshotKey)).toBe(persisted);
  });

  test(`denied acknowledgement retains displayed comparison and bytes (${width}px)`, async ({ page }) => {
    const { dialog, ack } = await openDiff(page, width);
    const before = await read(page, snapshotKey);
    const other = await otherBytes(page);
    await page.evaluate(key => {
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function(name, value) {
        if (name === key) throw new Error('Fixture denied write');
        return set.call(this, name, value);
      };
    }, snapshotKey);
    await ack.press('Enter');
    await expect(dialog.getByRole('alert')).toHaveText('Could not save the timetable snapshot on this device.');
    await expect(ack).toBeFocused();
    await expect(dialog.getByText(/Fixture old room/)).toBeVisible();
    expect(await read(page, snapshotKey)).toBe(before);
    expect(await otherBytes(page)).toBe(other);
  });

  for (const [label, next] of [
    ['replacement', JSON.stringify({ ...baseline, savedOn: '2026-12-02', slots: [{ ...baseline.slots[0], room: 'Newer fixture room' }] })],
    ['deletion', null],
    ['malformed', '{invalid'],
    ['other listing', JSON.stringify({ ...baseline, listing: 'https://vorlesungsverzeichnis.unibas.ch/en/course-directory?id=123' })],
  ] as const) {
    test(`refuses stale acknowledgement after second-tab ${label} (${width}px)`, async ({ page, context }) => {
      const { dialog, ack } = await openDiff(page, width);
      const peer = await context.newPage();
      await peer.goto('/');
      const other = await otherBytes(page);
      await peer.evaluate(({ key, next }) => {
        if (next === null) localStorage.removeItem(key);
        else localStorage.setItem(key, next);
      }, { key: snapshotKey, next });
      // A still-open comparison must not overwrite the newer stored baseline.
      await expect(dialog.getByText(/Fixture old room/)).toBeVisible();
      await ack.press('Enter');
      await expect(dialog.getByRole('alert')).toHaveText('Snapshot changed. Reload to review.');
      await expect(ack).toBeFocused();
      expect(await read(page, snapshotKey)).toBe(next);
      expect(await otherBytes(page)).toBe(other);
      await peer.close();
    });
  }
}

test('cold offline planned comparison and acknowledgement stay available before first opening', async ({ page, context }) => {
  await page.addInitScript(({ planKey, snapshotKey, baseline }) => {
    if (localStorage.getItem(planKey) === null) {
      localStorage.setItem(planKey, JSON.stringify({ s1: [baseline.section], s2: [], s3: [], s4: [] }));
      localStorage.setItem(snapshotKey, JSON.stringify(baseline));
    }
  }, { planKey, snapshotKey, baseline });
  await page.goto('/');
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 15_000 }).toBe(true);
  await context.setOffline(true);
  expect((await page.reload())?.fromServiceWorker()).toBe(true);
  await page.getByRole('button', { name: `Details for ${title}`, exact: true }).click();
  const dialog = page.getByRole('dialog', { name: title });
  await dialog.getByText('Timetable changes', { exact: true }).press('Enter');
  await expect(dialog.getByText(/Fixture old room/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Acknowledge timetable changes' }).press('Enter');
  await expect(dialog.getByText('No timetable differences from your saved snapshot.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Clear all planner data & reload' })).toHaveCount(0);
});

test('cold offline first navigation shows a missing-section snapshot without crashing', async ({ page, context }) => {
  await page.goto('/');
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 15_000 }).toBe(true);
  const archived = JSON.stringify({ ...baseline, section: 'archived-fixture-section' });
  await page.evaluate(({ key, archived }) => localStorage.setItem(key, archived), { key: snapshotKey, archived });
  await context.setOffline(true);
  expect((await page.reload())?.fromServiceWorker()).toBe(true);
  await page.getByText('Timetable changes', { exact: true }).press('Enter');
  await expect(page.getByText(/^Unconfirmed:/)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open official timetable listing' })).toHaveAttribute('href', listing);
  await expect(page.getByRole('button', { name: 'Acknowledge timetable changes' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Clear all planner data & reload' })).toHaveCount(0);
  expect(await read(page, snapshotKey)).toBe(archived);
});
