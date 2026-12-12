import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const linkA = 'https://unical.unibas.ch/calendar?e=00302796';
const linkB = 'https://unical.unibas.ch/calendar?e=00302775';
const resolver = '**/api/unical-resolve';

async function openImport(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Import UniCal calendar link' }).click();
  const dialog = page.getByRole('dialog', { name: 'Import UniCal link' });
  return {
    dialog,
    field: dialog.getByLabel('UniCal URL'),
    preview: dialog.getByRole('button', { name: 'Preview match' }),
    replace: dialog.getByRole('button', { name: 'Replace Sem 1' }),
  };
}

async function expectOnlyBImported(page: Page, ui: Awaited<ReturnType<typeof openImport>>) {
  await expect(ui.dialog.getByText(/Analysis I \(Standardprogramm\)/)).toBeVisible();
  await expect(ui.dialog.getByRole('listitem').filter({ hasText: /10489/ })).toHaveCount(0);
  await ui.replace.click();
  await page.getByRole('dialog', { name: /Replace Sem 1 with/ })
    .getByRole('button', { name: 'Replace Sem 1' }).click();
  await expect(page.getByRole('heading', { name: 'Weekly Timetable Preview' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => {
    const key = Object.keys(localStorage).find((key) => /^basel-plan-v\d+:data-science$/.test(key));
    return key ? JSON.parse(localStorage.getItem(key)!).s1 : null;
  })).toEqual(['AD-11037']);
}

test('does not restore a late preview for an edited UniCal link', async ({ page }) => {
  let releaseA!: () => void;
  const held = new Promise<void>((resolve) => { releaseA = resolve; });
  await page.route(resolver, async (route) => {
    const { eventIds } = route.request().postDataJSON();
    if (Number(eventIds[0]) === 302796) await held;
    await route.fulfill({ json: { events: [] } });
  });
  const ui = await openImport(page);
  await ui.field.fill(linkA);
  const requestA = page.waitForRequest(resolver);
  await ui.preview.click();
  await requestA;

  const responseA = page.waitForResponse(resolver);
  await ui.field.fill(linkB);
  releaseA();
  await (await responseA).finished();
  await expect(ui.preview).toBeEnabled();
  await expect(ui.replace).toBeDisabled();
  await expect(ui.dialog.getByText('1 course matched')).toHaveCount(0);

  await ui.preview.click();
  await expectOnlyBImported(page, ui);
});

test('clears a settled UniCal preview as soon as the link changes', async ({ page }) => {
  await page.route(resolver, (route) => route.fulfill({ json: { events: [] } }));
  const ui = await openImport(page);
  await ui.field.fill(linkA);
  await ui.preview.click();
  await expect(ui.replace).toBeEnabled();

  await ui.field.fill(linkB);
  await expect(ui.replace).toBeDisabled();
  await expect(ui.dialog.getByText('1 course matched')).toHaveCount(0);

  await ui.preview.click();
  await expectOnlyBImported(page, ui);
});

test('an older UniCal response cannot overwrite a newer preview', async ({ page }) => {
  let releaseA!: () => void;
  const held = new Promise<void>((resolve) => { releaseA = resolve; });
  await page.route(resolver, async (route) => {
    const { eventIds } = route.request().postDataJSON();
    if (Number(eventIds[0]) === 302796) await held;
    await route.fulfill({ json: { events: [] } });
  });
  const ui = await openImport(page);
  await ui.field.fill(linkA);
  const requestA = page.waitForRequest(resolver);
  await ui.preview.click();
  await requestA;

  try {
    await ui.field.fill(linkB);
    await ui.preview.click();
    await expect(ui.dialog.getByText(/Analysis I \(Standardprogramm\)/)).toBeVisible();
  } finally {
    releaseA();
  }
  const responseA = await (await requestA).response();
  await responseA?.finished();
  await expectOnlyBImported(page, ui);
});
