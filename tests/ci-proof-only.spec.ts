import { expect, test } from '@playwright/test';

// Deliberate throwaway failure for #40. This branch must never merge.
test('CI proof only: retain a trace for an intentional browser assertion failure', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Intentional CI fixture: no such heading' })).toBeVisible({ timeout: 500 });
});
