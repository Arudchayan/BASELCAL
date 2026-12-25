import { expect, test, type Page } from '@playwright/test';

const HOME = 'baselcal-home-v1';
const pin = { lat: 47.545, lng: 7.56 }; // synthetic coordinate; never use a personal address
async function openPlanner(page: Page) {
  await page.goto('/');
  await page.getByRole('button',{name:'Timetable view'}).click();
  await page.getByLabel('Timetable week date').fill('2026-09-14');
  await page.getByRole('button',{name:'Show campus map and route'}).click();
  await expect(page.locator('.campus-route')).toBeVisible();
}
async function chooseMappedDay(page: Page) {
  // The stock timetable-route Friday fixture has four mapped, non-overlapping stops.
  await page.getByRole('tablist', { name: 'Route day' }).getByRole('tab', { name: 'Fri' }).click();
  await expect(page.locator('.campus-route__timeline .route-stop__body > strong')).toHaveText([
    'Analysis I', 'Scientific Computing', 'Applied Mathematics and Informatics in Drug Discovery', 'Multimedia Retrieval',
  ]);
  await expect(page.locator('.home-route-leg')).toHaveCount(2);
  expect(await page.locator('.route-stop a').count()).toBeGreaterThan(0);
}
for (const width of [390,1280]) test(`explicit campus-only routes survive reload and reconcile across tabs at ${width}`, async ({ page, context }) => {
  await page.setViewportSize({width,height:850});
  await context.route('https://tile.openstreetmap.org/**', route => route.fulfill({
    contentType:'image/png',
    body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jqLgAAAAASUVORK5CYII=','base64'),
  }));
  await page.goto('/');
  await page.evaluate(([key,value]) => {
    localStorage.setItem('basel-active-programme-v1', 'data-science');
    localStorage.setItem('basel-plan-v7:data-science', JSON.stringify({
      s1: ['AD-10489-1', 'S-15731', 'E-55662', 'AD-62060'],
    }));
    localStorage.setItem(key,JSON.stringify(value));
  },[HOME,pin] as const);
  await openPlanner(page);
  await chooseMappedDay(page);
  const homeLegs=page.locator('.home-route-leg');
  await expect(page.locator('.leaflet-overlay-pane path[fill="#d04b75"]')).toHaveCount(1);
  const campusLinks=page.locator('.route-stop a');
  const linksBefore=await campusLinks.evaluateAll(nodes=>nodes.map(n=>n.getAttribute('href')));
  const homeBefore=await homeLegs.locator('a').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('href')));
  const totalBefore=await page.locator('.campus-route__summary').innerText();
  const other=await context.newPage();
  await other.setViewportSize({width,height:850});
  await openPlanner(other);
  await chooseMappedDay(other);
  const otherPin=other.getByRole('button',{name:'Move home pin'});
  await otherPin.click();
  await expect(otherPin).toHaveAttribute('aria-pressed','true');
  const exclude=page.getByRole('button',{name:'Exclude Home'});
  await exclude.focus();
  await page.keyboard.press('Enter');
  const restore=page.getByRole('button',{name:'Restore Home'});
  await expect(restore).toBeFocused();
  await expect(homeLegs).toHaveCount(0);
  await expect(page.locator('.leaflet-overlay-pane path[fill="#d04b75"]')).toHaveCount(0);
  await expect(page.locator('.campus-route__summary')).not.toHaveText(totalBefore);
  expect(await campusLinks.evaluateAll(nodes=>nodes.map(n=>n.getAttribute('href')))).toEqual(linksBefore);
  const raw=await page.evaluate(key=>localStorage.getItem(key),HOME);
  expect(JSON.parse(raw!)).toEqual({excluded:true,restore:pin});
  await expect(other.getByRole('button',{name:'Restore Home'})).toBeVisible();
  await expect(other.getByRole('button',{name:'Set home pin'})).toHaveAttribute('aria-pressed','false');
  await expect(other.getByRole('button',{name:'Set home pin'})).toHaveAttribute('aria-disabled','true');
  await other.locator('.leaflet-container').click({position:{x:45,y:100}});
  expect(await other.evaluate(key=>localStorage.getItem(key),HOME)).toBe(raw);
  await openPlanner(page);
  await expect(page.getByRole('button',{name:'Restore Home'})).toBeVisible();
  await expect(homeLegs).toHaveCount(0);
  await page.getByRole('button',{name:'Restore Home'}).click();
  await chooseMappedDay(page);
  expect(await homeLegs.locator('a').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('href')))).toEqual(homeBefore);
  await expect(other.getByRole('button',{name:'Exclude Home'})).toBeVisible();
  // Denied writes leave the prior pin and route unchanged, with a visible retry cue.
  await page.evaluate(key => {
    const set=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v) { if(k===key) throw new Error('synthetic denied write'); return set.call(this,k,v); };
  },HOME);
  await page.getByRole('button',{name:'Exclude Home'}).click();
  await expect(page.getByText('Could not save the Home preference. Try again.',{exact:true})).toBeVisible();
  await expect(homeLegs).toHaveCount(2);
  expect(JSON.parse((await page.evaluate(key=>localStorage.getItem(key),HOME))!)).toEqual(pin);
  await other.close();
});

for (const width of [390,1280]) test(`unreadable Home preferences keep routes private until a read-only retry at ${width}`, async ({ page, context }) => {
  const syntheticHome = { lat: 47.45, lng: 7.45 };
  const excluded = JSON.stringify({ excluded:true, restore:null });
  const denyKey = 'fixture-deny-home-read';
  await page.setViewportSize({ width, height:850 });
  await context.route('https://tile.openstreetmap.org/**', route => route.fulfill({
    contentType:'image/png',
    body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jqLgAAAAASUVORK5CYII=','base64'),
  }));
  await context.addInitScript(({ home, key, denyKey }) => {
    sessionStorage.setItem('basel-ds-unlock-v1', JSON.stringify({ home }));
    const get = Storage.prototype.getItem;
    const set = Storage.prototype.setItem;
    const remove = Storage.prototype.removeItem;
    let writes = 0;
    Object.defineProperty(window, 'fixtureHomeWrites', { get: () => writes });
    Storage.prototype.getItem = function(k) {
      if (this === localStorage && k === key && get.call(sessionStorage, denyKey)) throw new Error('synthetic denied Home read');
      return get.call(this, k);
    };
    Storage.prototype.setItem = function(k,v) {
      if (this === localStorage && k === key) writes++;
      return set.call(this,k,v);
    };
    Storage.prototype.removeItem = function(k) {
      if (this === localStorage && k === key) writes++;
      return remove.call(this,k);
    };
  },{home:syntheticHome,key:HOME,denyKey});
  await page.goto('/');
  await page.evaluate(({key,excluded,denyKey}) => {
    localStorage.setItem('basel-active-programme-v1', 'data-science');
    localStorage.setItem('basel-plan-v7:data-science', JSON.stringify({s1:['AD-10489-1','S-15731','E-55662','AD-62060']}));
    localStorage.setItem(key, excluded);
    sessionStorage.setItem(denyKey, '1');
  },{key:HOME,excluded,denyKey});
  await openPlanner(page);
  await page.getByRole('tab', {name:'Friday',exact:true}).click();
  const marker = page.locator('.leaflet-overlay-pane path[fill="#d04b75"]');
  const legs = page.locator('.home-route-leg');
  const retry = page.getByRole('button',{name:'Retry Home preference'});
  const restore = page.getByRole('button',{name:'Restore Home'});
  const countWrites = () => page.evaluate(() => Reflect.get(window,'fixtureHomeWrites'));
  const campusLinks = () => page.locator('.route-stop a').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('href')));
  const noHome = async () => {
    await expect(marker).toHaveCount(0);
    await expect(legs).toHaveCount(0);
    await expect(page.getByRole('button',{name:'Set home pin'})).toHaveAttribute('aria-disabled','true');
    await expect(restore).toHaveCount(0);
    await expect(retry).toBeVisible();
    await expect(page.locator('.campus-route [role="status"]')).toContainText('Could not read the Home preference');
    expect(await countWrites()).toBe(0);
  };
  await noHome();
  const campusOnlyLinks = await campusLinks();
  const campusOnlySummary = await page.locator('.campus-route__summary').innerText();
  await retry.click(); // still denied; no override or blind restore
  await noHome();
  await page.evaluate(key=>sessionStorage.removeItem(key),denyKey);
  await retry.click();
  await expect(restore).toBeFocused();
  await expect(marker).toHaveCount(0);
  expect(await page.evaluate(key=>localStorage.getItem(key),HOME)).toBe(excluded);
  expect(await countWrites()).toBe(0);

  // Explicit Restore, then another tab excludes Home while A's read is denied.
  await restore.click();
  await expect(marker).toHaveCount(1);
  await expect(legs).toHaveCount(2);
  const other = await context.newPage();
  await other.setViewportSize({width,height:850});
  await openPlanner(other);
  await chooseMappedDay(other);
  // Reload A to reset the write counter while keeping its configured Home visible.
  await openPlanner(page);
  await chooseMappedDay(page);
  await page.getByRole('button',{name:'Move home pin'}).click();
  await expect(page.getByRole('button',{name:'Move home pin'})).toHaveAttribute('aria-pressed','true');
  await page.evaluate(key=>sessionStorage.setItem(key,'1'),denyKey);
  await other.getByRole('button',{name:'Exclude Home'}).click();
  await noHome();
  await expect(page.getByRole('button',{name:'Set home pin'})).toHaveAttribute('aria-pressed','false');
  expect(await campusLinks()).toEqual(campusOnlyLinks);
  await expect(page.locator('.campus-route__summary')).toHaveText(campusOnlySummary);
  expect(await other.evaluate(key=>localStorage.getItem(key),HOME)).toBe(excluded);
  await page.evaluate(key=>sessionStorage.removeItem(key),denyKey);
  await retry.click();
  await expect(restore).toBeFocused();
  await expect(marker).toHaveCount(0);
  await expect(legs).toHaveCount(0);
  expect(await countWrites()).toBe(0);
  expect(await page.evaluate(key=>localStorage.getItem(key),HOME)).toBe(excluded);
  await other.close();
});
