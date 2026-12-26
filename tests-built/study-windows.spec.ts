import { expect, test } from '@playwright/test';

const planKey = 'basel-plan-v7:data-science';
for (const width of [390, 1280]) {
  test('dated between-class study windows track the current week without changing plan ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript(key => localStorage.setItem(key, JSON.stringify({
      s1: ['AD-10489-1', 'AD-62060', 'S-15731', 'ML-45401', 'S-45402'],
      s2: [], s3: [], s4: [],
    })), planKey);
    await page.goto('/');
    const before = await page.evaluate(key => localStorage.getItem(key), planKey);
    await page.getByRole('button', { name: 'Timetable view' }).click();
    const week = page.getByLabel('Timetable week date');
    await week.fill('2026-09-21');
    const summary = page.locator('summary').filter({ hasText: 'Between-class study windows' });
    await expect(summary).toContainText('3 gaps of at least 30 min');
    await summary.focus();
    await summary.press('Enter');
    await expect(summary).toBeFocused();
    const list = page.getByRole('list', { name: 'Between-class study windows' });
    await expect(list.getByRole('listitem')).toHaveText([
      'Tuesday 2026-09-22 · 12:00–13:15 · 75 min',
      'Thursday 2026-09-24 · 12:00–14:15 · 135 min',
      'Friday 2026-09-25 · 12:00–15:15 · 195 min',
    ]);
    await expect(page.getByText(/not guaranteed free times/)).toBeVisible();
    expect(await list.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);

    // Dies Academicus removes every Friday meeting; no imaginary Friday gap.
    await week.fill('2026-11-23');
    await expect(summary).toContainText('2 gaps');
    await expect(list.getByRole('listitem')).toHaveCount(2);
    await expect(list.getByText('Friday', { exact: false })).toHaveCount(0);
    await page.getByRole('button', { name: 'Next week' }).click();
    await expect(summary).toContainText('3 gaps');
    await expect(list.getByRole('listitem').last()).toContainText('Friday 2026-12-04');

    await week.fill('2027-01-04');
    await expect(summary).toContainText('0 gaps');
    await expect(page.getByText('No gaps of at least 30 minutes between the displayed meetings this week.')).toBeVisible();
    await expect(list).toHaveCount(0);
    expect(await page.evaluate(key => localStorage.getItem(key), planKey)).toBe(before);
    await page.getByRole('group', { name: 'Timetable semester' }).getByRole('button', { name: 'Sem 2', exact: true }).click();
    await expect(summary).toHaveCount(0);
  });
}

test('cold offline timetable still shows the reviewed weekly gaps', async ({ page, context }) => {
  await page.addInitScript(key => localStorage.setItem(key, JSON.stringify({
    s1: ['AD-62060', 'S-15731'], s2: [], s3: [], s4: [],
  })), planKey);
  await page.goto('/');
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 15_000 }).toBe(true);
  await context.setOffline(true);
  expect((await page.reload())?.fromServiceWorker()).toBe(true);
  await page.getByRole('button', { name: 'Timetable view' }).click();
  await page.getByLabel('Timetable week date').fill('2026-09-21');
  const summary = page.locator('summary').filter({ hasText: 'Between-class study windows' });
  await expect(summary).toContainText('1 gap');
  await summary.press('Enter');
  await expect(page.getByRole('list', { name: 'Between-class study windows' })).toHaveText('Friday 2026-09-25 · 12:00–15:15 · 195 min');
});
