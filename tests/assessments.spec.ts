import { readFile } from "node:fs/promises";
import { expect, test } from '@playwright/test';

test('selected-semester assessment dates and uncertainty are visible on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    localStorage.setItem('basel-active-programme-v1', 'data-science');
    localStorage.setItem('basel-plan-v7:data-science', JSON.stringify({
      s1: ['M-66096'],
      s2: ['S-17164', 'ML-17165', 'S-67924', 'AD-10906'],
      s3: [],
      s4: [],
    }));
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Timetable view' }).click();
  await page.getByRole('group', { name: 'Timetable semester' }).getByRole('button', { name: 'Sem 2' }).click();
  const panel = page.getByRole('region', { name: 'Assessments for my plan' });
  const toggle = panel.getByRole('button', { name: 'Assessments for my plan' });
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await toggle.focus();
  await page.keyboard.press('Enter');
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');

  const confirmed = panel.locator('.assessment-entry--confirmed').filter({ hasText: '17 Jun 2027' });
  await expect(confirmed).toContainText('17 Jun 2027');
  await expect(confirmed).toContainText('10:00–12:00');
  await expect(panel.getByRole('link', { name: /official listing for high performance computing/i }))
    .toHaveAttribute('href', 'https://vorlesungsverzeichnis.unibas.ch/en/course-directory?id=306389');
  await expect(panel.locator('.assessment-entry--expected')).toContainText('15 Jun 2027');
  await expect(panel.locator('.assessment-entry--window')).toContainText('No individual appointment confirmed');
  await expect(panel.locator('.assessment-entry--unconfirmed')).toHaveCount(1);
  await expect(panel.locator('.assessment-entry--confirmed').filter({ hasText: '9 Jun 2027' })).toContainText('Time not published');
  await expect(panel).not.toContainText('2026');

  await page.getByRole('group', { name: 'Timetable semester' }).getByRole('button', { name: 'Sem 1' }).click();
  await expect(panel).not.toContainText('17 Jun 2027');
  await expect(panel.locator('.assessment-entry--unconfirmed')).toHaveCount(1);
  await page.getByRole('group', { name: 'Timetable semester' }).getByRole('button', { name: 'Sem 3' }).click();
  await expect(panel).toContainText('No courses in this semester yet.');
});

for (const width of [390, 1280]) test(`assessment agenda keeps June uncertainty and teaching export intact at ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 844 });
  const planKey = 'basel-plan-v7:data-science';
  await page.addInitScript(() => {
    localStorage.setItem('basel-active-programme-v1', 'data-science');
    localStorage.setItem('basel-plan-v7:data-science', JSON.stringify({
      s1: ['M-66096'], s2: ['S-17164', 'ML-17165', 'ML-13548', 'S-15729', 'AD-10906'], s3: [], s4: [],
    }));
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Timetable view' }).click();
  const semesters = page.getByRole('group', { name: 'Timetable semester' });
  await semesters.getByRole('button', { name: 'Sem 2' }).click();
  const before = await page.evaluate(k => localStorage.getItem(k), planKey);
  const download = async () => {
    await page.getByRole('button', { name: 'Export Sem 2 (.ics)', exact: true }).click();
    const preview = page.getByRole('dialog', { name: 'Calendar export preview' });
    await expect(preview).toBeVisible();
    const pending = page.waitForEvent('download');
    await preview.getByRole('button', { name: 'Download .ics', exact: true }).click();
    const file = await (await pending).path();
    await expect(preview).toBeHidden();
    if (!file) throw new Error('Calendar download missing');
    return (await readFile(file, 'utf8')).replace(/^DTSTAMP:.*(?:\r?\n|$)/gm, '');
  };
  const teaching = await download();
  expect(teaching).toContain('BEGIN:VEVENT');
  const panel = page.getByRole('region', { name: 'Assessments for my plan' });
  const toggle = panel.getByRole('button', { name: 'Assessments for my plan' });
  await toggle.focus(); await page.keyboard.press('Enter');
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(toggle).toBeFocused();
  const agenda = panel.getByRole('region', { name: 'Chronological assessment agenda' });
  const dates = await agenda.getByTestId('assessment-agenda-day').locator('h5 time').evaluateAll(els => els.map(e => e.getAttribute('datetime')));
  expect(dates).toEqual(['2027-04-15', '2027-06-09', '2027-06-15', '2027-06-17', '2027-06-23', '2027-06-24', '2027-06-25']);
  const june23 = agenda.getByTestId('assessment-agenda-day').filter({ has: page.locator('time[datetime="2027-06-23"]') });
  await expect(june23.locator('[data-certainty="expected"]')).toContainText('14:00–16:00');
  await expect(june23.getByTestId('assessment-confirmed-overlap')).toHaveCount(0);
  await expect(agenda.getByTestId('assessment-agenda-undated')).toHaveCount(0);
  await expect(agenda.getByTestId('assessment-unknown-overlap')).toHaveCount(3);
  for (const day of ['23', '24', '25']) {
    const dated = agenda.getByTestId('assessment-agenda-day').filter({ has: page.locator(`time[datetime="2027-06-${day}"]`) });
    await expect(dated.getByTestId('assessment-unknown-overlap')).toContainText('Same day; time overlap unknown');
    await expect(dated.locator('.assessment-agenda__slot').filter({ hasText: /distributed information systems/i })).toContainText('Time not published');
  }
  const solo = agenda.getByTestId('assessment-agenda-day').filter({ has: page.locator('time[datetime="2027-06-09"]') });
  await expect(solo).toContainText('Time not published');
  await expect(solo.getByTestId('assessment-unknown-overlap')).toHaveCount(0);
  await expect(agenda.locator('[data-certainty="window"]')).toHaveCount(5);
  await expect(agenda.locator('[data-certainty="window"]').first()).toContainText('no individual appointment confirmed');
  await expect(agenda.getByTestId('assessment-overlap-summary')).toContainText('Missing or uncertain times cannot establish an all-clear');
  await expect(panel.getByRole('link', { name: /official listing for high performance computing/i })).toHaveCount(1);
  expect(await agenda.evaluate(el => el.scrollWidth <= el.clientWidth + 1 && el.getBoundingClientRect().right <= innerWidth + 1)).toBe(true);
  await toggle.focus(); await page.keyboard.press('Enter');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  expect(await download()).toEqual(teaching);
  expect(await page.evaluate(k => localStorage.getItem(k), planKey)).toEqual(before);
  await toggle.click();
  await semesters.getByRole('button', { name: 'Sem 1' }).click();
  await expect(agenda.getByTestId('assessment-agenda-day')).toHaveCount(0);
  await expect(agenda).toContainText('No verified dated slots');
});
