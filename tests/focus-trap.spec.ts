import { test, expect } from '@playwright/test';

// Keyboard-only path through the nested Course Discovery dialogs. Closing the
// nested course details must leave the roadmap open, and closing the roadmap
// afterwards must return focus to the Course Discovery button that opened it,
// not drop it on <body>.
for (const closeWith of ['Escape', 'Close button'] as const) {
  test(`roadmap restores focus to its opener after nested details close via ${closeWith}`, async ({ page }) => {
    await page.goto('/');
    const discovery = page.getByRole('button', { name: /Course Discovery/i });
    const roadmap = page.getByRole('dialog', { name: 'Degree requirements roadmap' });
    const details = page.locator('[role="dialog"]:not([aria-label="Degree requirements roadmap"])');

    await discovery.focus();
    await page.keyboard.press('Enter');
    await expect(roadmap).toBeVisible();

    await page.locator('.explorer-details-link').first().focus();
    await page.keyboard.press('Enter');
    await expect(details).toBeVisible();
    const close = details.getByRole('button', { name: 'Close', exact: true });
    await expect(close).toBeFocused();

    if (closeWith === 'Escape') {
      await page.keyboard.press('Escape');
    } else {
      await page.keyboard.press('Enter');
    }
    await expect(details).toHaveCount(0);
    await expect(roadmap).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(roadmap).toHaveCount(0);
    await expect(discovery).toBeFocused();
  });
}
