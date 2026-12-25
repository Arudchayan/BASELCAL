import { expect, test } from '@playwright/test';
import { loadExampleOutline } from './helpers';

for (const width of [390, 1280]) {
  test(`offline Share notice traps and restores keyboard focus (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/');
    await loadExampleOutline(page);
    // Make the application observe offline state without requiring an installed worker.
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
      window.dispatchEvent(new Event('offline'));
    });
    const timetable = page.getByRole('button', { name: 'Timetable view', exact: true });
    const board = page.getByRole('button', { name: 'Board view', exact: true });
    const more = page.getByRole('button', { name: 'More', exact: true });
    if (width === 390) await more.click();
    const opener = page.getByRole('button', { name: 'Share plan', exact: true });
    const returnTarget = width === 390 ? more : opener;
    await expect(board).toHaveAttribute('aria-pressed', 'true');
    const target = await timetable.boundingBox();
    if (!target) throw new Error('Expected a visible timetable button');
    await opener.focus();
    await page.keyboard.press('Enter');

    const dialog = page.getByRole('dialog', { name: 'Share plan', exact: true });
    const dismiss = dialog.getByRole('button', { name: 'Dismiss', exact: true });
    await expect(dialog).toHaveAccessibleDescription('Share plan is unavailable offline. Reconnect to open it.');
    await expect(dismiss).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(dismiss).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(dismiss).toBeFocused();
    // Use real pointer hit testing rather than dispatching a synthetic click.
    for (const tab of ['Tab', 'Shift+Tab']) {
      await page.mouse.click(target.x + target.width / 2, target.y + target.height / 2);
      await expect(dialog).toBeVisible();
      await page.keyboard.press(tab);
      await expect(dismiss).toBeFocused();
      await dialog.getByText('Share plan is unavailable offline.', { exact: false }).click();
      await page.keyboard.press(tab);
      await expect(dismiss).toBeFocused();
    }
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(returnTarget).toBeFocused();
    await expect(board).toHaveAttribute('aria-pressed', 'true');
    if (width === 390) {
      await more.click();
      await opener.click();
      await expect(dismiss).toBeFocused();
      await page.setViewportSize({ width: 1280, height: 844 });
      await expect(more).toBeHidden();
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
      await expect(board).toBeFocused();
    }
  });
}
