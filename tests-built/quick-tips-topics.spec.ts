import { expect, test } from '@playwright/test';

for (const width of [390, 1280]) for (const theme of ['light', 'dark']) {
  test(`Quick Tips chooses explicitly and labels requirements (${width}px, ${theme})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 640 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript(theme => localStorage.setItem('basel-ds-theme', JSON.stringify(theme)), theme);
    await page.goto('/');
    // Configure a synthetic admission target before taking the storage receipt.
    const cp = theme === 'dark' ? 28 : 0;
    await page.getByRole('spinbutton', { name: 'Admission conditions in CP' }).fill(String(cp));
    await expect.poll(() => page.evaluate(() => localStorage.getItem('basel-notes-v7:data-science'))).toBe('{}');
    const before = await page.evaluate(() => JSON.stringify(Object.entries(localStorage).sort()));
    const opener = page.getByRole('button', { name: 'Open quick tips' });
    await opener.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Quick tips' });
    const history = dialog.getByRole('log', { name: 'Tip conversation' });
    const input = dialog.getByRole('textbox', { name: 'Tip question' });
    const choice = dialog.getByRole('group', { name: 'Choose a tip topic' });
    const get = choice.getByRole('button', { name: 'Total', exact: true });
    await expect(dialog.getByText('Keyword helper — not an AI model')).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Close tips' })).toBeFocused();
    await expect(choice.getByRole('button')).toHaveCount(6);
    const send = async (question: string, response: RegExp) => {
      await input.fill(question);
      await input.press('Enter');
      await expect(history.locator('.quick-tip-message--bot').last()).toHaveText(response);
      await expect(input).toHaveValue('');
      await expect(input).toBeFocused();
    };
    await send('Explain thesis', /Thesis block is exactly 36 CP/);
    await send('How many credits remain for electives?', /Electives must be exactly 20 CP/);
    await send('Auflagen', new RegExp(`configured target is ${cp} CP`));
    for (const question of ['email', 'train', 'HTML', 'ML and math', 'Raum 120', '120 seats', '148 participants']) {
      await send(question, /Choose one topic/);
    }
    await send('120 CP', /targets, not earned credits/);
    await send('148 CP', /targets, not earned credits/);
    await input.fill('Unsent input stays here');
    await get.press('Enter');
    await expect(history.getByText(new RegExp(`configured grand-total requirement \\(MSc \\+ admission\\): ${120 + cp} CP`)).last()).toBeVisible();
    await expect(history.getByText(/targets, not earned credits/).last()).toBeVisible();
    await expect(get).toBeFocused();
    await expect(input).toHaveValue('Unsent input stays here');
    expect(await page.evaluate(() => JSON.stringify(Object.entries(localStorage).sort()))).toBe(before);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(opener).toBeFocused();
    await opener.press('Enter');
    await expect(input).toHaveValue('Unsent input stays here');
    await expect(history.getByText(/targets, not earned credits/).last()).toBeVisible();
    expect(await dialog.evaluate(el => el.getBoundingClientRect().left >= 0 && el.getBoundingClientRect().right <= innerWidth)).toBe(true);
  });
}


test('cold offline Quick Tips first opening works without loading an unseen optional chunk', async ({ page, context }) => {
  await page.goto('/');
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 15_000 }).toBe(true);
  await context.setOffline(true);
  expect((await page.reload())?.fromServiceWorker()).toBe(true);
  const opener = page.getByRole('button', { name: 'Open quick tips' });
  await opener.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Quick tips' });
  await dialog.getByRole('button', { name: 'Thesis', exact: true }).press('Enter');
  await expect(dialog.getByRole('log').getByText(/Thesis block is exactly 36 CP/)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
  await expect(page.getByRole('button', { name: 'Clear all planner data & reload' })).toHaveCount(0);
});
