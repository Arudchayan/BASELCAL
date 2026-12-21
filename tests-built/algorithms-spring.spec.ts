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
    const exam = panel.locator('.assessment-entry--unconfirmed').filter({ hasText: 'Written exam' });
    await expect(exam).toContainText('9 June 2027, Biozentrum U1.101 and U1.131. Time not published.');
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
