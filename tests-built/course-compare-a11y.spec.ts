import { expect, test } from '@playwright/test';
import { COURSES } from '../src/courses';

const ids = ['S-17164', 'S-67924', 'S-45402'];
const courses = ids.map(id => COURSES.find(course => course.id === id)!);

for (const width of [390, 1280]) {
  for (const theme of ['light', 'dark']) {
    test(`comparison buttons identify their courses without changing the visible labels (${width}px, ${theme})`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.addInitScript(({ ids, theme }) => {
        localStorage.setItem('basel-shortlist-v7:data-science', JSON.stringify(ids));
        localStorage.setItem('basel-ds-theme', JSON.stringify(theme));
      }, { ids, theme });
      await page.goto('/');
      await expect(page.locator('body')).toHaveClass(new RegExp(`\\b${theme}\\b`));
      if (width === 390) await page.locator('summary.catalog-summary').press('Enter');
      await page.getByRole('checkbox', { name: 'Wishlist only' }).check();
      const picker = page.getByRole('group', { name: 'Compare 2 or 3 wishlist courses' });
      for (const option of await picker.getByRole('checkbox').all()) await option.check();
      const opener = picker.getByRole('button', { name: 'Compare selected courses' });
      await opener.press('Enter');
      const dialog = page.getByRole('dialog', { name: 'Compare courses' });
      const close = dialog.getByRole('button', { name: 'Close comparison' });
      await expect(close).toBeFocused();
      const actions = dialog.locator('.course-compare-card button');
      await expect(actions).toHaveText(['Add to Sem 1', 'Add to Sem 1', 'Add to Sem 1']);
      for (const course of courses) {
        await expect(dialog.getByRole('button', { name: `Add to Sem 1: ${course.title} (${course.code})`, exact: true })).toHaveCount(1);
      }

      await dialog.getByLabel('Check against semester').selectOption('s3');
      const course = courses[0];
      const add = dialog.getByRole('button', { name: `Add to Sem 3: ${course.title} (${course.code})`, exact: true });
      await add.press('Enter');
      const planned = dialog.getByRole('button', { name: `Already planned or variant planned: ${course.title} (${course.code})`, exact: true });
      await expect(planned).toHaveAttribute('aria-disabled', 'true');
      await expect(planned).toBeFocused();
      await page.keyboard.press('Enter');
      await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('basel-plan-v7:data-science') ?? '{}').s3)).toEqual([course.id]);
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
      await expect(opener).toBeFocused();
    });
  }
}
