import { expect, test, type Page } from '@playwright/test';

const resolver = '**/api/unical-resolve';
const mixed = 'https://unical.unibas.ch/calendar?e=00302796,00302775,9999999';
const one = 'https://unical.unibas.ch/calendar?e=00302775';
const planKey = 'basel-plan-v7:data-science';
const initial = { s1: ['M-13358'], s2: ['ML-45401'], s3: ['S-17164'], s4: [] };
const dated = { vvId: '302796', schedule: [{ day: 'Thursday', time: '08:15 - 10:00', room: 'Synthetic room', from: '2026-09-17', until: '2026-12-17' }] };
const getPlan = (page: Page) => page.evaluate(k => JSON.parse(localStorage.getItem(k) || 'null'), planKey);

async function open(page: Page, width: number) {
  await page.setViewportSize({ width, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.evaluate(({ key, initial }) => {
    localStorage.setItem('basel-active-programme-v1', 'data-science');
    localStorage.setItem(key, JSON.stringify(initial));
  }, { key: planKey, initial });
  await page.reload();
  const before = await getPlan(page);
  if (width === 390) await page.getByRole('button', { name: 'More', exact: true }).press('Enter');
  await page.getByRole('button', { name: 'Import UniCal calendar link' }).press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Import UniCal link' });
  const field = dialog.getByRole('textbox', { name: 'UniCal URL' });
  await expect(field).toBeFocused();
  return {
    before, dialog, field, preview: dialog.getByRole('button', { name: 'Preview match' }),
    apply: dialog.getByRole('button', { name: 'Replace Sem 1', exact: true }),
    all: dialog.getByRole('button', { name: 'Select all', exact: true }),
    none: dialog.getByRole('button', { name: 'Select none', exact: true }),
    boxes: dialog.getByRole('checkbox'), status: dialog.getByRole('status'),
  };
}

for (const width of [390,1280]) {
  test(`select only desired matches, preserve other semesters and selected enrichment (${width}px)`, async ({ page }) => {
    await page.route(resolver, route => route.fulfill({ json: { events: [dated, { vvId: '9999999', schedule: dated.schedule }] } }));
    const ui = await open(page, width);
    await ui.field.fill(mixed);
    await ui.preview.press('Enter');
    await expect(ui.boxes).toHaveCount(2);
    const first = ui.dialog.getByRole('checkbox', { name: /10489/ });
    const second = ui.dialog.getByRole('checkbox', { name: /11037/ });
    await expect(first).toBeChecked();
    await expect(second).toBeChecked();
    await expect(ui.status).toContainText('2 of 2 selected');
    await expect(ui.status).toContainText('1 course updated from UniCal');
    await expect(ui.dialog.getByText('Unknown VV ids — 1')).toBeVisible();

    await ui.none.press('Enter');
    await expect(ui.none).toBeFocused();
    await expect(first).not.toBeChecked();
    await expect(second).not.toBeChecked();
    await expect(ui.status).toContainText('0 of 2 selected');
    await expect(ui.status).not.toContainText('updated from UniCal');
    await expect(ui.apply).toBeDisabled();
    // Native disabled guard also blocks a programmatic button click.
    await ui.apply.evaluate((button: HTMLButtonElement) => button.click());
    await expect(page.getByRole('dialog', { name: /Replace Sem 1 with/ })).toHaveCount(0);
    expect(await getPlan(page)).toEqual(ui.before);

    await ui.all.press('Enter');
    await expect(first).toBeChecked();
    await expect(second).toBeChecked();
    await expect(ui.status).toContainText('2 of 2 selected');
    await first.press('Space');
    await expect(first).toBeFocused();
    await expect(first).not.toBeChecked();
    await expect(second).toBeChecked();
    await expect(ui.status).toContainText('1 of 2 selected');
    await expect(ui.status).toContainText('using catalog times');
    await expect(ui.status).not.toContainText('updated from UniCal');
    expect(await getPlan(page)).toEqual(ui.before);

    await ui.apply.press('Enter');
    const confirm = page.getByRole('dialog', { name: 'Replace Sem 1 with 1 UniCal course(s)?' });
    await expect(confirm).toContainText('Sem 2–4 stay unchanged.');
    expect(await getPlan(page)).toEqual(ui.before);
    await confirm.getByRole('button', { name: 'Replace Sem 1', exact: true }).press('Enter');
    await expect.poll(() => getPlan(page)).toEqual({ ...ui.before, s1: ['AD-11037'] });
    await expect(page.getByText(/Sem 1 filled with 1 UniCal course/)).toContainText('date ranges from catalog');
    await expect(page.getByText(/Sem 1 filled with 1 UniCal course/)).toContainText('1 unknown id');
    await page.reload();
    expect(await getPlan(page)).toEqual({ ...ui.before, s1: ['AD-11037'] });
  });

  test(`edited URL and late older resolver cannot reset new selection (${width}px)`, async ({ page }) => {
    let release!: () => void;
    const held = new Promise<void>(resolve => { release = resolve; });
    await page.route(resolver, async route => {
      const { eventIds } = route.request().postDataJSON();
      if (eventIds.includes('302796')) await held;
      await route.fulfill({ json: { events: [] } });
    });
    const ui = await open(page, width);
    await ui.field.fill(mixed);
    const older = page.waitForRequest(resolver);
    await ui.preview.press('Enter');
    const request = await older;
    try {
      await ui.field.fill(one);
      await expect(ui.apply).toBeDisabled();
      await expect(ui.boxes).toHaveCount(0);
      await ui.preview.press('Enter');
      await expect(ui.boxes).toHaveCount(1);
      await expect(ui.boxes.first()).toBeChecked();
      await ui.none.press('Enter');
      await expect(ui.status).toContainText('0 of 1 selected');
    } finally {
      release();
    }
    await (await request.response())?.finished();
    await expect(ui.boxes).toHaveCount(1);
    await expect(ui.boxes.first()).not.toBeChecked();
    await expect(ui.apply).toBeDisabled();
    expect(await getPlan(page)).toEqual(ui.before);
    await ui.field.fill('9999999');
    await expect(ui.boxes).toHaveCount(0);
    await ui.preview.press('Enter');
    await expect(ui.dialog.getByText('No catalog matches — nothing will be applied.')).toBeVisible();
    await expect(ui.all).toHaveCount(0);
    await expect(ui.none).toHaveCount(0);
    await expect(ui.apply).toBeDisabled();
    expect(await getPlan(page)).toEqual(ui.before);
  });

  test(`selected enriched course retains schedule and confirmation cancellation is harmless (${width}px)`, async ({ page }) => {
    await page.route(resolver, route => route.fulfill({ json: { events: [dated] } }));
    const ui = await open(page, width);
    await ui.field.fill(mixed);
    await ui.preview.press('Enter');
    await expect(ui.boxes).toHaveCount(2);
    await ui.dialog.getByRole('checkbox', { name: /11037/ }).press('Space');
    await expect(ui.status).toContainText('1 of 2 selected');
    await expect(ui.status).toContainText('1 course updated from UniCal');
    await ui.apply.press('Enter');
    const confirm = page.getByRole('dialog', { name: 'Replace Sem 1 with 1 UniCal course(s)?' });
    await confirm.getByRole('button', { name: 'Cancel' }).press('Enter');
    await expect(ui.dialog).toBeVisible();
    await expect(ui.status).toContainText('1 of 2 selected');
    expect(await getPlan(page)).toEqual(ui.before);
    await ui.apply.press('Enter');
    await confirm.getByRole('button', { name: 'Replace Sem 1', exact: true }).press('Enter');
    await expect.poll(async () => (await getPlan(page)).s1[0]?.id).toBe('AD-10489-1');
    const saved = await getPlan(page);
    expect(saved.s1).toHaveLength(1);
    expect(saved.s1[0].unical.rows).toEqual(expect.arrayContaining([expect.objectContaining({ room: 'Synthetic room', from: '2026-09-17', until: '2026-12-17' })]));
    expect(saved.s2).toEqual(ui.before.s2);
    expect(saved.s3).toEqual(ui.before.s3);
    expect(saved.s4).toEqual(ui.before.s4);
  });
}
