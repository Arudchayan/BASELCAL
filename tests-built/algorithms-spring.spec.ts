import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

for (const width of [390, 1280]) {
  test(`Algorithms shows separate exam registration without exporting the exam at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 840 });
    await page.addInitScript(() => localStorage.setItem('basel-plan-v7:data-science',
      JSON.stringify({ s1: ['AD-10906'], s2: [], s3: [], s4: [] })));
    await page.goto('/');
    await page.getByRole('combobox', { name: 'Start term' }).selectOption('spring-2027');
    await page.getByRole('button', { name: 'Timetable view' }).click();
    const panel = page.getByRole('region', { name: 'Assessments for my plan' });
    await panel.getByRole('button', { name: 'Assessments for my plan' }).click();
    await expect(panel.getByRole('link', { name: 'Faculty exam registration guidance' }))
      .toHaveAttribute('href', 'https://philnat.unibas.ch/de/examen/');
    await expect(panel.getByRole('link', { name: /Official listing for Algorithms and Data Structures/ }))
      .toHaveAttribute('href', /id=306363$/);
    const exam = panel.locator('.assessment-entry--confirmed').filter({ hasText: 'Written exam' });
    await expect(exam.locator('time')).toHaveAttribute('datetime', '2027-06-09');
    await expect(exam).toContainText('Time not published');
    await expect(exam).toContainText('Biozentrum U1.101 and U1.131');
    const agenda = panel.getByRole('region', { name: 'Chronological assessment agenda' });
    await expect(agenda.getByTestId('assessment-agenda-day')).toHaveCount(1);
    await expect(agenda.getByTestId('assessment-agenda-day')).toContainText('Time not published');
    await expect(agenda.getByTestId('assessment-unknown-overlap')).toHaveCount(0);
    await expect(exam).toContainText('Register for the exam separately in University of Basel Services.');
    await panel.getByRole('button', { name: 'Assessments for my plan' }).click();

    await page.getByRole('button', { name: 'Export Sem 1 (.ics)' }).click();
    const dialog = page.getByRole('dialog', { name: 'Calendar export preview' });
    await expect(dialog).toContainText('26 events');
    const [download] = await Promise.all([
      page.waitForEvent('download'), dialog.getByRole('button', { name: 'Download .ics' }).click(),
    ]);
    const ics = await readFile((await download.path())!, 'utf8');
    expect(ics).not.toContain('20270609T');
    expect(ics).toContain('LOCATION:Biozentrum\\, Hörsaal U1.131');
    expect(ics).toContain('LOCATION:Alte Universität\\, Hörsaal -101');
  });
}
