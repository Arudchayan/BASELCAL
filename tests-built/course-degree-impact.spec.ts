import { expect, test } from '@playwright/test';
import { COURSES } from '../src/courses';

const titles = Object.fromEntries(COURSES.map(course => [course.id, course.title]));
const planKey = 'basel-plan-v7:data-science';
const marksKey = 'basel-completed-v1:data-science';
for (const width of [390, 1280]) {
  test(`degree impact is a read-only default/alternate projection (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript(() => {
      localStorage.setItem('basel-plan-v7:data-science', JSON.stringify({ s1: ['M-13358', 'M-66096', 'M-16948'], s2: [], s3: [], s4: [] }));
      localStorage.setItem('basel-completed-v1:data-science', JSON.stringify({ 'M-13358': true }));
      localStorage.setItem('basel-shortlist-v7:data-science', JSON.stringify(['M-77777', 'M-12246', 'AD-10489-1']));
    });
    await page.goto('/');
    if (width === 390) await page.locator('summary.catalog-summary').press('Enter');
    await page.getByRole('checkbox', { name: 'Wishlist only' }).check();
    const picker = page.getByRole('group', { name: 'Compare 2 or 3 wishlist courses' });
    for (const option of await picker.getByRole('checkbox').all()) await option.check();
    const opener = picker.getByRole('button', { name: 'Compare selected courses' });
    const saved = () => page.evaluate(keys => keys.map(key => localStorage.getItem(key)), [planKey, marksKey]);
    const before = await saved();
    await opener.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Compare courses' });
    const details = dialog.getByRole('region', { name: 'Comparison details' });
    await expect(dialog.getByRole('button', { name: 'Close comparison' })).toBeFocused();
    const row = (id: string, name: string) => details.getByRole('region', { name: titles[id], exact: true })
      .locator('dl > div').filter({ has: page.locator('dt').filter({ hasText: name }) }).locator('dd');
    await expect(row('M-77777', 'Degree-bucket impact')).toContainText('18 → 24 CP (target 18; minimum met)');
    await expect(row('M-12246', 'Degree-bucket impact')).toContainText('Default allocation: Mathematical Foundations');
    await expect(row('M-12246', 'Alternate allocations')).toContainText('Hypothetical only — Electives in Data Science');
    await expect(row('M-12246', 'Alternate allocations')).toContainText('0 → 8 CP (target 20; 12 CP short)');
    await expect(row('AD-10489-1', 'Degree-bucket impact')).toContainText('configurable admission requirement');
    await expect(row('AD-10489-1', 'Degree-bucket impact')).not.toContainText('target 0');
    await page.keyboard.press('Tab');
    await expect(dialog.getByLabel('Check against semester')).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Tab');
    await expect(details).toBeFocused();
    await row('M-12246', 'Alternate allocations').scrollIntoViewIfNeeded();
    await expect(row('M-12246', 'Alternate allocations')).toBeInViewport();
    expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    expect(await details.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    expect(await saved()).toEqual(before);
    await page.keyboard.press('Escape');
    await expect(opener).toBeFocused();
    expect(await saved()).toEqual(before);
  });

  test(`planned and mutually exclusive courses do not double count CP (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.addInitScript(() => {
      localStorage.setItem('basel-plan-v7:data-science', JSON.stringify({ s1: [], s2: ['ML-PROJ6'], s3: [], s4: [] }));
      localStorage.setItem('basel-completed-v1:data-science', JSON.stringify({ 'ML-PROJ6': true }));
      localStorage.setItem('basel-shortlist-v7:data-science', JSON.stringify(['ML-PROJ6', 'ML-PROJ12', 'S-17164']));
    });
    await page.goto('/');
    if (width === 390) await page.locator('summary.catalog-summary').press('Enter');
    await page.getByRole('checkbox', { name: 'Wishlist only' }).check();
    const picker = page.getByRole('group', { name: 'Compare 2 or 3 wishlist courses' });
    for (const option of await picker.getByRole('checkbox').all()) await option.check();
    await picker.getByRole('button', { name: 'Compare selected courses' }).press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Compare courses' });
    await expect(dialog.getByRole('region', { name: titles['ML-PROJ6'], exact: true })).toContainText('Already planned — no additional CP');
    const blocked = dialog.getByRole('region', { name: titles['ML-PROJ12'], exact: true });
    await expect(blocked).toContainText('Project variant already planned — no additional CP');
    const unchanged = () => page.evaluate(keys => keys.map(key => localStorage.getItem(key)), [planKey, marksKey]);
    const before = await unchanged();
    await blocked.getByRole('button', { name: /Variant already planned/ }).press('Enter');
    expect(await unchanged()).toEqual(before);
    await page.keyboard.press('Escape');
    expect(await unchanged()).toEqual(before);
  });
}
