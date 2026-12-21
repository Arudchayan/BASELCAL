import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

for (const width of [390, 1280]) {
  test(`Machine Learning shows its expected exam room without exporting it at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 840 });
    await page.addInitScript(() => localStorage.setItem('basel-plan-v7:data-science',
      JSON.stringify({ s1: ['ML-17165'], s2: [], s3: [], s4: [] })));
    await page.goto('/');
    await page.getByRole('combobox', { name: 'Start term' }).selectOption('spring-2027');
    await page.getByRole('button', { name: 'Timetable view' }).click();
    const panel = page.getByRole('region', { name: 'Assessments for my plan' });
    const toggle = panel.getByRole('button', { name: 'Assessments for my plan' });
    await toggle.click();
    const exam = panel.locator('.assessment-entry--expected').filter({ hasText: 'Written exam' });
    await expect(exam).toContainText('Expected date');
    await expect(exam).toContainText('15 Jun 2027 · 14:00–16:00 · Biozentrum, M.E. Müller Saal U1.111');
    await expect(panel.getByRole('link', { name: /Official listing for Machine Learning/ }))
      .toHaveAttribute('href', /id=306398$/);
    await toggle.click();

    await page.getByRole('button', { name: 'Export Sem 1 (.ics)' }).click();
    const dialog = page.getByRole('dialog', { name: 'Calendar export preview' });
    const [download] = await Promise.all([
      page.waitForEvent('download'), dialog.getByRole('button', { name: 'Download .ics' }).click(),
    ]);
    const ics = await readFile((await download.path())!, 'utf8');
    expect((ics.match(/BEGIN:VEVENT/g) ?? []).length).toBeGreaterThan(0);
    expect(ics).not.toMatch(/^DTSTART[^\r\n]*:20270615T/m);
    expect(ics).not.toContain('Müller Saal');
  });
}
