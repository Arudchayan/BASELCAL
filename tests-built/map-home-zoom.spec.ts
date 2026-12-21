import { expect, test } from '@playwright/test';
import { loadExampleOutline } from '../tests/helpers';

for (const width of [390,1280]) test(`arming a home pin preserves manual map zoom at ${width}`, async ({ page }) => {
  await page.setViewportSize({width,height:850});
  await page.emulateMedia({reducedMotion:'reduce'});
  const tileZooms:number[] = [];
  await page.route('https://tile.openstreetmap.org/**', route => {
    tileZooms.push(Number(new URL(route.request().url()).pathname.split('/')[1]));
    return route.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jqLgAAAAASUVORK5CYII=','base64')});
  });
  await page.goto('/');
  await loadExampleOutline(page);
  await page.getByRole('button',{name:'Timetable view'}).click();
  await page.getByLabel('Timetable week date').fill('2026-09-21');
  await page.getByRole('button',{name:'Show campus map and route'}).click();
  const map=page.locator('.leaflet-container');
  await expect(map.locator('.leaflet-tile')).not.toHaveCount(0);
  await page.waitForTimeout(450);
  const activeZoom=()=>map.locator('.leaflet-tile-container').evaluateAll(levels => {
    const current = levels.sort((a,b) => Number((b as HTMLElement).style.zIndex) - Number((a as HTMLElement).style.zIndex))[0];
    const img = current?.querySelector('img');
    return img ? Number(new URL(img.src).pathname.split('/')[1]) : null;
  });
  const before=(await activeZoom())!;
  const zoomIn=map.getByRole('button',{name:'Zoom in'});
  await zoomIn.click();
  await expect.poll(activeZoom).toBe(before+1);
  await page.waitForTimeout(400);
  await page.getByRole('button',{name:'Set home pin'}).click();
  await expect(page.getByText(/Click your home location on the map/)).toBeVisible();
  await page.waitForTimeout(650);
  expect(await activeZoom(), 'arming pin mode must not discard manual zoom').toBe(before+1);
  // Confirm an actual synthetic point changes the fitted bounds.
  const count=tileZooms.length;
  await map.click({position:{x:41,y:185}});
  await expect(page.getByRole('button',{name:'Move home pin'})).toBeVisible();
  await expect.poll(()=>tileZooms.length).toBeGreaterThan(count);
  await expect.poll(activeZoom).not.toBe(before+1);
});
