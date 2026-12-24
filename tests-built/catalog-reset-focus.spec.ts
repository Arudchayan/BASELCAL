import { expect, test } from '@playwright/test';

for (const width of [390, 1280]) {
  for (const theme of ['light', 'dark']) {
    test(`clearing empty catalog filters restores search focus (${theme}, ${width}px)`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.addInitScript(value => localStorage.setItem('basel-ds-theme', JSON.stringify(value)), theme);
      await page.goto('/');
      await expect(page.locator('body')).toHaveClass(new RegExp(`\\b${theme}\\b`));
      if (width === 390) await page.locator('summary.catalog-summary').press('Enter');

      const search = page.getByRole('textbox', { name: 'Search courses' });
      const module = page.getByRole('combobox', { name: 'Filter by module' });
      await module.selectOption('Mathematical Foundations');
      await search.fill('zz-no-course-fixture-zz');
      const clear = page.getByRole('button', { name: 'Clear search & filters' });
      await clear.press('Enter');
      await expect(clear).toHaveCount(0);
      await expect(search).toBeFocused({ timeout: 1000 });
      await expect(search).toHaveValue('');
      await expect(module).toHaveValue('');
      await page.keyboard.press('Tab');
      await expect(module).toBeFocused();
    });
  }
}
