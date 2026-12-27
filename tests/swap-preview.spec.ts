import { expect, test } from '@playwright/test';

test('preview and cancel do not write; Apply persists and one Undo restores the plan', async ({ page }) => {
  await page.addInitScript(() => {
    const key = 'basel-plan-v7:data-science';
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ s1: [], s2: ['ML-13548', 'ML-17165'], s3: [], s4: [] }));
    localStorage.setItem('basel-active-programme-v1', 'data-science');
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Timetable view' }).click();
  await page.locator('.segmented').getByRole('button', { name: 'Sem 2' }).click();
  await page.getByLabel('Timetable week date').fill('2027-02-22');
  const button = page.getByRole('button', { name: 'Try a swap' }).first();
  await button.click();
  const dialog = page.getByRole('dialog', { name: 'Try a swap' });
  const original = await page.evaluate(() => localStorage.getItem('basel-plan-v7:data-science'));
  await dialog.getByLabel('Replace or change section for').selectOption('ML-13548');
  await dialog.getByLabel('Alternative').selectOption('13548-03');
  await expect(dialog.getByText(/Official Spring 2027 comparison/)).toBeVisible();
  const friday = dialog.getByRole('list', { name: 'Dated conflict comparisons' })
    .locator(':scope > li').filter({ hasText: 'Friday AI practical' });
  await expect(friday.getByText('Removed (14)', { exact: true })).toBeVisible();
  await expect(friday.getByText('Remaining (14)', { exact: true })).toBeVisible();
  await expect(friday.getByText('Introduced (0)', { exact: true })).toBeVisible();
  await expect(dialog.getByText('Credit change: 0 CP.')).toBeVisible();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('basel-plan-v7:data-science'))).toBe(original);
  await button.click();
  await dialog.getByLabel('Replace or change section for').selectOption('ML-13548');
  await dialog.getByLabel('Alternative').selectOption('13548-03');
  await dialog.getByRole('button', { name: 'Apply swap' }).click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('basel-plan-v7:data-science'))).toContain('13548-03');
  await page.getByRole('button', { name: 'Undo', exact: true }).last().click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('basel-plan-v7:data-science'))).toBe(original);
});

for (const mode of ['Move to', 'drag-and-drop'] as const) {
  test(`${mode} drops the Spring practical on a cross-semester move and Undo restores it`, async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1050 });
    await page.addInitScript(() => {
      const key = 'basel-plan-v7:data-science';
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({
        s1: [], s2: [{ id: 'ML-13548', allocatedModule: 'Machine Learning Foundations', practicalChoice: '13548-03' }],
        s3: ['ML-17165'], s4: [],
      }));
      localStorage.setItem('basel-active-programme-v1', 'data-science');
    });
    await page.goto('/');
    const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('basel-plan-v7:data-science')!));
    const start = await read();
    const move = async () => {
      if (mode === 'Move to') {
        await page.getByLabel(/Move Foundations of Artificial Intelligence .*another semester/i).selectOption('s3');
      } else {
        const card = page.locator('[data-rfd-draggable-id="ML-13548_planned"]');
        const handle = card.getByRole('button', { name: /^Drag Foundations of Artificial Intelligence/ });
        // Aim below the existing card's midpoint. The column centre is
        // ambiguous once card heights change after opening details.
        const target = page.locator('[data-rfd-draggable-id="ML-17165_planned"]');
        await page.evaluate(() => document.fonts.ready);
        await handle.scrollIntoViewIfNeeded();
        await target.scrollIntoViewIfNeeded();
        const from = await handle.boundingBox();
        const to = await target.boundingBox();
        expect(from).not.toBeNull();
        expect(to).not.toBeNull();
        const edge = { x: from!.x + from!.width / 2, y: from!.y + from!.height / 2 };
        await page.mouse.move(edge.x, edge.y);
        await page.mouse.down();
        await page.mouse.move(edge.x + 8, edge.y + 15, { steps: 4 });
        await page.mouse.move(to!.x + to!.width / 2, to!.y + to!.height * 0.85, { steps: 16 });
        await page.mouse.up();
      }
      await expect.poll(async () => (await read()).s3).toContainEqual({
        id: 'ML-13548', allocatedModule: 'Machine Learning Foundations'
      });
    };
    const details = async (hasFriday: boolean) => {
      await page.getByRole('button', { name: 'Details for Foundations of Artificial Intelligence', exact: true }).click();
      const modal = page.getByRole('dialog', { name: 'Foundations of Artificial Intelligence', exact: true });
      if (hasFriday) await expect(modal.getByText(/Pharmazentrum, Sitzungszimmer 1067/).first()).toBeVisible();
      else await expect(modal).not.toContainText('Pharmazentrum, Sitzungszimmer 1067');
      await modal.getByRole('button', { name: 'Close course details' }).click();
      await expect(modal).toHaveCount(0);
    };
    await details(true);
    await move();
    const moved = await read();
    await details(false);
    await page.getByRole('button', { name: 'Undo', exact: true }).last().click();
    await expect.poll(read).toEqual(start);
    await move();
    await page.reload();
    await expect.poll(read).toEqual(moved);
    await details(false);
  });
}
