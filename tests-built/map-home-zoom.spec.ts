import { expect, test } from '@playwright/test';

for (const width of [390, 1280]) test(`arming a home pin preserves manual map zoom at ${width}`, async ({ page }) => {
  await page.setViewportSize({ width, height: 850 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  // Keep the map fixture independent of the changing example outline:
  // Friday has two mapped, non-overlapping stops at distinct locations.
  await page.addInitScript(() => {
    localStorage.setItem('basel-active-programme-v1', 'data-science');
    localStorage.setItem('basel-start-term-v1:data-science', 'fall-2026');
    localStorage.setItem('basel-plan-v7:data-science', JSON.stringify({
      s1: ['AD-10489-1', 'AD-62060'], s2: [], s3: [], s4: [],
    }));
  });
  await page.route('https://tile.openstreetmap.org/**', route => route.fulfill({
    contentType: 'image/png',
    body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jqLgAAAAASUVORK5CYII=', 'base64'),
  }));
  await page.goto('/');
  await page.getByRole('button', { name: 'Timetable view' }).click();
  await page.getByLabel('Timetable week date').fill('2026-09-21');
  await page.getByRole('button', { name: 'Show campus map and route' }).click();
  await page.getByRole('tab', { name: 'Friday', exact: true }).click();
  const route = page.getByRole('tabpanel', { name: 'Friday', exact: true });
  await expect(route.locator('.route-stop__body > strong')).toHaveText(['Analysis I', 'Scientific Computing']);
  await expect(route.locator('.route-leg')).toHaveCount(1);
  const map = route.locator('.leaflet-container');
  const pin = page.getByRole('button', { name: 'Set home pin' });
  const stored = () => page.evaluate(() => localStorage.getItem('baselcal-home-v1'));
  await expect.poll(stored).toBeNull();
  await expect(map.locator('.leaflet-tile')).not.toHaveCount(0);
  const activeZoom = () => map.locator('.leaflet-tile-container').evaluateAll(levels => {
    const current = levels.sort((a, b) => Number((b as HTMLElement).style.zIndex) - Number((a as HTMLElement).style.zIndex))[0];
    const img = current?.querySelector('img');
    return img ? Number(new URL(img.src).pathname.split('/')[1]) : null;
  });
  // Judge actual rendered viewport geometry, not the number of requested tiles.
  // Leaflet can reuse existing tiles (including after a fit to a different center).
  const markersFit = (count: number) => map.evaluate((element, expected) => {
    const frame = element.getBoundingClientRect();
    const markers = Array.from(element.querySelectorAll('path[fill="#3559e0"], path[fill="#d04b75"]'));
    return markers.length === expected && markers.every(marker => {
      const r = marker.getBoundingClientRect();
      return r.width >= 14 && r.height >= 14 &&
        r.left >= frame.left && r.right <= frame.right && r.top >= frame.top && r.bottom <= frame.bottom;
    });
  }, count);
  await expect.poll(() => markersFit(2)).toBe(true);
  await expect.poll(activeZoom).not.toBeNull();
  const before = (await activeZoom())!;
  const zoomIn = map.getByRole('button', { name: 'Zoom in' });
  await zoomIn.click();
  await expect.poll(activeZoom).toBe(before + 1);
  // Make a real refit necessary even on the wider viewport. If a second
  // zoom is needed, at least one campus marker must then be outside the map.
  let manual = before + 1;
  if (await markersFit(2)) {
    await zoomIn.click();
    manual++;
    await expect.poll(activeZoom).toBe(manual);
  }
  await expect.poll(() => markersFit(2)).toBe(false);
  await pin.click();
  await expect(pin).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText(/Click your home location on the map/)).toBeVisible();
  // Wait through Leaflet's zoom-settlement window so a delayed reset is caught.
  await page.waitForTimeout(400);
  expect(await activeZoom(), 'arming pin mode must not discard manual zoom').toBe(manual);
  expect(await markersFit(2), 'arming must not fit the route').toBe(false);
  await pin.click();
  await expect(pin).toHaveAttribute('aria-pressed', 'false');
  expect(await stored()).toBeNull();
  await page.waitForTimeout(400);
  expect(await activeZoom(), 'cancelling must preserve manual zoom').toBe(manual);

  await pin.click();
  const bounds = await map.boundingBox();
  if (!bounds) throw new Error('Expected visible map');
  await map.click({ position: { x: Math.round(bounds.width * .75), y: Math.round(bounds.height * .3) } });
  const move = page.getByRole('button', { name: 'Move home pin' });
  await expect(move).toHaveAttribute('aria-pressed', 'false');
  // All original campus markers and the saved home must be visible after fit.
  await expect(map.locator('path[fill="#d04b75"]')).toHaveCount(1);
  await expect.poll(() => markersFit(3)).toBe(true);
  await expect.poll(activeZoom).not.toBe(manual);
  await expect.poll(stored).not.toBeNull();
  const home = JSON.parse((await stored())!) as { lat: number; lng: number };
  expect(Number.isFinite(home.lat) && Number.isFinite(home.lng)).toBe(true);
  await expect(route.locator('.home-route-leg')).toHaveCount(2);
  const directions = await route.locator('.home-route-leg a').evaluateAll(links =>
    links.map(link => new URL((link as HTMLAnchorElement).href).searchParams.get('route')?.split(';')));
  const point = `${home.lat},${home.lng}`;
  expect(directions[0]?.[0]).toBe(point);
  expect(directions[1]?.[1]).toBe(point);
});
