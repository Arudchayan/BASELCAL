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

  const confirmed = panel.locator('.assessment-entry--confirmed').filter({ hasText: 'Written exam' });
  await expect(confirmed).toContainText('17 Jun 2027');
  await expect(confirmed).toContainText('10:00–12:00');
  await expect(panel.getByRole('link', { name: /official listing for high performance computing/i }))
    .toHaveAttribute('href', 'https://vorlesungsverzeichnis.unibas.ch/en/course-directory?id=306389');
  await expect(panel.locator('.assessment-entry--expected')).toContainText('15 Jun 2027');
  await expect(panel.locator('.assessment-entry--window')).toContainText('No individual appointment confirmed');
  await expect(panel.locator('.assessment-entry--unconfirmed')).toHaveCount(2);
  await expect(panel).not.toContainText('2026');

  await page.getByRole('group', { name: 'Timetable semester' }).getByRole('button', { name: 'Sem 1' }).click();
  await expect(panel).not.toContainText('17 Jun 2027');
  await expect(panel.locator('.assessment-entry--unconfirmed')).toHaveCount(1);
  await page.getByRole('group', { name: 'Timetable semester' }).getByRole('button', { name: 'Sem 3' }).click();
  await expect(panel).toContainText('No courses in this semester yet.');
});
