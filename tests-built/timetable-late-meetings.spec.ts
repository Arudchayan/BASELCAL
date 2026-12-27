import { expect, test } from '@playwright/test';

const title = 'Causal Inference for Policy Evaluation';
const keys = ['basel-plan-v7:data-science', 'basel-start-term-v1:data-science', 'basel-completed-v1:data-science'];

for (const width of [740, 1280, 390]) {
  test('the selected week represents a real meeting until 19:45 at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await page.evaluate(keys => {
      localStorage.setItem('basel-active-programme-v1', 'data-science');
      localStorage.setItem(keys[0], JSON.stringify({ s1: [], s2: ['E-58920'], s3: [], s4: [] }));
      localStorage.setItem(keys[1], 'fall-2026');
      localStorage.setItem(keys[2], JSON.stringify({ 'E-58920': true }));
    }, keys);
    await page.reload();
    const saved = () => page.evaluate(keys => keys.map(key => localStorage.getItem(key)), keys);
    const before = await saved();
    await page.getByRole('button', { name: 'Timetable view' }).click();
    await page.getByRole('group', { name: 'Timetable semester' }).getByRole('button', { name: 'Sem 2', exact: true }).click();
    const date = page.getByLabel('Timetable week date');
    await date.fill('2027-03-08');
    const grid = page.locator('.timetable-grid');
    const meeting = grid.locator('.tt-session').filter({ hasText: title });
    if (width > 720) {
      await expect(meeting).toHaveCount(1);
      await expect(meeting).toContainText('16:15 - 19:45');
      await expect(grid.locator('.tt-hour').last()).toHaveText('19:00');
      expect(await meeting.evaluate(el => {
        const rect = el.getBoundingClientRect(), column = el.parentElement!.getBoundingClientRect();
        return { top: Math.round(rect.top - column.top), height: Math.round(rect.height), columnHeight: Math.round(column.height),
          contained: rect.bottom <= column.bottom && rect.top >= column.top };
      })).toEqual({ top: 495, height: 208, columnHeight: 720, contained: true });
      const details = meeting.getByRole('button', { name: /Details for Causal Inference/ });
      await details.press('Enter');
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
      await expect(details).toBeFocused();
    } else {
      const agenda = page.getByRole('region', { name: 'Day-by-day agenda view' });
      await expect(agenda.getByText('16:15 - 19:45', { exact: true })).toBeVisible();
      await expect(agenda.getByRole('button', { name: /Causal Inference.*Course details/ })).toBeVisible();
      await expect(grid).not.toBeVisible();
    }
    await page.getByRole('button', { name: 'Previous week', exact: true }).click();
    await expect(date).toHaveValue('2027-03-01');
    if (width > 720) {
      await expect(grid.locator('.tt-hour').last()).toHaveText('17:00');
      await expect(meeting).toContainText('16:15 - 17:45');
      expect(await meeting.evaluate(el => el.getBoundingClientRect().bottom <= el.parentElement!.getBoundingClientRect().bottom)).toBe(true);
    } else {
      await expect(page.getByRole('region', { name: 'Day-by-day agenda view' }).getByText('16:15 - 17:45', { exact: true })).toBeVisible();
    }
    await date.fill('2027-03-15');
    await expect(meeting).toHaveCount(0);
    await expect(grid.locator('.tt-hour').last()).toHaveText('17:00');
    expect(await saved()).toEqual(before);
  });
}
