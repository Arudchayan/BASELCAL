import { expect, test } from '@playwright/test';

for (const width of [390, 1280]) {
  test(`Building Large Language Models shows assessment registration at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.addInitScript(() => {
      localStorage.setItem('basel-active-programme-v1', 'data-science');
      localStorage.setItem('basel-plan-v7:data-science', JSON.stringify({ s1: [], s2: ['ML-80986'], s3: [], s4: [] }));
    });
    await page.goto('/');
    await page.getByRole('button', { name: 'Timetable view' }).click();
    await page.getByRole('group', { name: 'Timetable semester' }).getByRole('button', { name: 'Sem 2' }).click();
    const panel = page.getByRole('region', { name: 'Assessments for my plan' });
    const toggle = panel.getByRole('button', { name: 'Assessments for my plan' });
    if (await toggle.getAttribute('aria-expanded') === 'false') await toggle.press('Enter');
    await expect(panel.getByRole('link', { name: /official listing for building large language models/i }))
      .toHaveAttribute('href', 'https://vorlesungsverzeichnis.unibas.ch/en/course-directory?id=306885#perf');
    await expect(panel.locator('.assessment-entry--unconfirmed')).toContainText('Register by enrolling in the course; no repeat exam.');
    await expect(panel.locator('.assessment-entry--confirmed, .assessment-entry--expected, .assessment-entry--window')).toHaveCount(0);
  });
}
