import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const key = 'basel-plan-v7:data-science';
for (const width of [390, 1280]) {
  test(`review and export chosen course events at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.addInitScript(key => localStorage.setItem(key,
      JSON.stringify({ s1: ['AD-10489-1', 'AD-62060'], s2: [], s3: [], s4: [] })), key);
    await page.goto('/');
    const original = await page.evaluate(k => localStorage.getItem(k), key);
    const opener = page.getByRole('button', { name: 'Export timetable to calendar (.ics)' });
    const more = page.getByRole('button', { name: 'More', exact: true });
    const returnTarget = width === 390 ? more : opener;
    const openPreview = async () => {
      if (width === 390) await more.click();
      await opener.click();
    };
    await openPreview();
    const dialog = page.getByRole('dialog', { name: 'Calendar export preview' });
    const analysis = dialog.getByRole('checkbox', { name: /Include .*Analysis I/ });
    const science = dialog.getByRole('checkbox', { name: /Include .*Scientific Computing/ });
    const download = dialog.getByRole('button', { name: 'Download .ics' });
    await expect(dialog).toContainText('40 events');
    await expect(analysis).toBeChecked();
    await expect(science).toBeChecked();

    await dialog.getByRole('button', { name: 'Select no courses' }).click();
    await expect(dialog).toContainText('No events to download');
    await expect(download).toBeDisabled();
    await expect(dialog.locator('summary')).toHaveCount(0);
    await dialog.getByRole('button', { name: 'Select all courses' }).click();
    await expect(dialog).toContainText('40 events');
    await analysis.focus();
    await analysis.press('Space');
    await expect(analysis).not.toBeChecked();
    await expect(science).toBeChecked();
    await expect(dialog.locator('#calendar-preview-summary')).toContainText('13 events');
    await expect(dialog.locator('summary').filter({ hasText: 'Scientific Computing' })).toBeVisible();
    await expect(dialog.locator('summary').filter({ hasText: 'Analysis I' })).toHaveCount(0);
    expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);

    // Cancel leaves the plan intact and re-opening restores all checked.
    await dialog.getByRole('button', { name: 'Close' }).click();
    await expect(returnTarget).toBeFocused();
    await openPreview();
    await expect(analysis).toBeChecked();
    await expect(science).toBeChecked();
    await analysis.uncheck();
    const [file] = await Promise.all([page.waitForEvent('download'), download.click()]);
    const ics = await readFile((await file.path())!, 'utf8');
    expect(ics).toContain('Scientific Computing');
    expect(ics).not.toContain('Analysis I');
    expect(ics).toMatch(/EXDATE;TZID=Europe\/Zurich:[^\r\n]*20261127T/);
    expect(file.suggestedFilename()).toContain('AD-62060');
    await expect(returnTarget).toBeFocused();
    expect(await page.evaluate(k => localStorage.getItem(k), key)).toBe(original);
  });
}
