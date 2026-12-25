import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { loadExampleOutline } from '../tests/helpers';

type Chunk = { file: string; css?: string[] };
const manifest: Record<string, Chunk> = JSON.parse(
  readFileSync(new URL('../dist/.vite/manifest.json', import.meta.url), 'utf8'),
);

function requestPaths(page: Page) {
  const paths = new Set<string>();
  page.on('request', (request) => paths.add(new URL(request.url()).pathname.slice(1)));
  return paths;
}

test('does not fetch map JavaScript or Leaflet CSS until the campus map is opened', async ({ page }) => {
  // No external tile server is needed to check startup requests or map mounting.
  await page.route(/https:\/\/.*\.openstreetmap\.org\//, (route) => route.abort());
  const chunk = manifest['src/CampusRoutePlanner.tsx'];
  expect(chunk?.file).toBeTruthy();
  expect(chunk.css?.length).toBeGreaterThan(0);
  const mapAssets = [chunk.file, ...(chunk.css ?? [])];
  const paths = requestPaths(page);
  await page.goto('/');
  await loadExampleOutline(page);
  const timetable = page.getByRole('button', { name: 'Timetable view' });
  await expect(timetable).toBeVisible();
  const mapRequests = () => mapAssets.filter((file) => paths.has(file));
  expect(mapRequests()).toEqual([]);

  await timetable.click();
  const show = page.getByRole('button', { name: 'Show campus map and route' });
  await expect(show).toHaveAttribute('aria-expanded', 'false');
  await page.getByLabel('Timetable week date').fill('2026-09-21');
  await expect(page.locator('.leaflet-container')).toHaveCount(0);
  expect(mapRequests()).toEqual([]);

  await show.click();
  await expect(page.locator('.leaflet-container')).toBeVisible();
  expect(mapRequests()).toEqual(mapAssets);
  await page.getByRole('button', { name: 'Hide campus map and route' }).click();
  await expect(page.locator('.leaflet-container')).toHaveCount(0);
  await expect(show).toBeFocused();
});

test('explains an empty campus route without contacting the tile provider', async ({ page }) => {
  let tileRequests = 0;
  await page.route(/https:\/\/.*\.openstreetmap\.org\//, (route) => {
    tileRequests += 1;
    return route.abort();
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Timetable view' }).click();
  await page.getByRole('button', { name: 'Show campus map and route' }).click();
  await expect(page.getByText('No scheduled weekday classes for this week.')).toBeVisible();
  await expect(page.locator('.leaflet-container')).toHaveCount(0);
  expect(tileRequests).toBe(0);
});

test('loads QR code only for a share link that can be encoded', async ({ page }) => {
  const qr = Object.entries(manifest).find(([id]) => id.startsWith('node_modules/qrcode.react/'))?.[1];
  expect(qr?.file).toBeTruthy();
  const paths = requestPaths(page);

  await page.goto(`/?${'q'.repeat(2400)}`);
  await loadExampleOutline(page);
  await page.getByRole('button', { name: 'Share plan' }).click();
  await expect(page.getByRole('button', { name: 'Download plan JSON' })).toBeVisible();
  expect(paths.has(qr!.file)).toBe(false);

  await page.goto('/');
  await page.getByRole('button', { name: 'Share plan' }).click();
  await expect(page.getByLabel('QR code for the share link')).toBeVisible();
  expect(paths.has(qr!.file)).toBe(true);
});


test('loads owner sign-in code only on demand and closes it without an unlock request', async ({ page }) => {
  const paths = requestPaths(page);
  const chunk = manifest['src/LoginModal.tsx'];
  expect(chunk?.file).toBeTruthy();
  let unlockRequests = 0;
  await page.route('**/api/unlock', route => { unlockRequests++; return route.abort(); });
  await page.goto('/');
  expect(paths.has(chunk.file)).toBe(false);
  const more = page.getByRole('button', { name: 'More', exact: true });
  if (await more.isVisible()) await more.click();
  await page.getByRole('button', { name: 'Owner sign in' }).click();
  await expect(page.getByRole('dialog', { name: 'Owner login' })).toBeVisible();
  expect(paths.has(chunk.file)).toBe(true);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Owner login' })).toHaveCount(0);
  expect(unlockRequests).toBe(0);
});


test('defers timetable snapshot comparison until planned course details are opened', async ({ page }) => {
  const paths = requestPaths(page);
  const chunk = manifest['src/TimetableChanges.tsx'];
  expect(chunk?.file).toBeTruthy();
  await page.goto('/');
  await loadExampleOutline(page);
  const card = page.locator('.semester-grid .course-card').filter({ hasText: '17165' }).first();
  await expect(card).toBeVisible();
  // Page resource requests exclude the service-worker's background shell precache.
  expect(paths.has(chunk.file)).toBe(false);
  expect(await page.evaluate(asset => performance.getEntriesByName(new URL(asset, location.origin + '/').href).length, chunk.file)).toBe(0);
  await card.getByRole('button', { name: /^Details for/ }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('Timetable changes', { exact: true })).toBeVisible();
  expect(paths.has(chunk.file)).toBe(true);
  await dialog.getByText('Timetable changes', { exact: true }).click();
  await expect(dialog.getByRole('button', { name: 'Save timetable snapshot' })).toBeVisible();
  // Merely viewing comparison must never save or change the plan.
  expect(await page.evaluate(() => localStorage.getItem('basel-timetable-baseline-v1:data-science'))).toBeNull();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
});
