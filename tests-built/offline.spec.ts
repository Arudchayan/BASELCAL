import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import { loadExampleOutline } from '../tests/helpers';

const dist = resolve('dist');
const vercel = JSON.parse(readFileSync('vercel.json', 'utf8'));
const securityHeaders: Record<string, string> = Object.fromEntries(
  vercel.headers[0].headers.map(({ key, value }: { key: string; value: string }) => [key.toLowerCase(), value]),
);
const manifest = JSON.parse(readFileSync(join(dist, '.vite/manifest.json'), 'utf8'));
let server: Server;
let origin: string;
let root: string;
let files: string;
let paths: Set<string>;
let failingPaths: Set<string>;

test.beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), 'baselcal-offline-'));
  files = dist;
  paths = new Set();
  failingPaths = new Set();
  server = createServer((req, res) => {
    const { pathname } = new URL(req.url!, 'http://localhost');
    paths.add(pathname);
    for (const [name, value] of Object.entries(securityHeaders)) res.setHeader(name, value);
    if (failingPaths.has(pathname)) { res.writeHead(503).end(); return; }
    if (pathname.startsWith('/api/')) {
      // Synthetic API responses must not be captured by the service worker.
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end('{"fixture":true}');
      return;
    }
    const file = resolve(files, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (!file.startsWith(files + '/')) { res.writeHead(404).end(); return; }
    try {
      const content = readFileSync(file);
      const mime = { js: 'application/javascript', html: 'text/html', css: 'text/css' };
      res.writeHead(200, { 'Content-Type': mime[file.split('.').at(-1) as keyof typeof mime] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
      res.end(content);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Test server did not bind');
  origin = `http://127.0.0.1:${address.port}`;
});

test.afterEach(async () => {
  server.closeAllConnections();
  await new Promise<void>((done) => server.close(() => done()));
  rmSync(root, { recursive: true, force: true });
});

test('cold offline reload restores the plan and never caches API or lazy map/QR assets', async ({ browser }) => {
  test.setTimeout(90_000);
  const context = await browser.newContext({ serviceWorkers: 'allow' });
  try {
    const page = await context.newPage();
    const online = await page.goto(origin);
    expect(await online?.allHeaders()).toMatchObject(securityHeaders);
    await loadExampleOutline(page);
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 15_000 }).toBe(true);
    const cacheUrls = () => page.evaluate(async () => {
      const cacheName = (await caches.keys()).find((name) => name.startsWith('baselcal-shell-'));
      return (await (await caches.open(cacheName!)).keys()).map((request) => new URL(request.url).pathname);
    });
    const initial = await cacheUrls();
    const map = manifest['src/CampusRoutePlanner.tsx'];
    const qr = Object.entries(manifest).find(([key]) => key.startsWith('node_modules/qrcode.react/'))?.[1] as { file: string };
    expect(qr?.file).toBeTruthy();
    for (const asset of [map.file, ...map.css, qr.file]) {
      expect(initial).not.toContain('/' + asset);
      expect(paths.has('/' + asset)).toBe(false);
    }
    for (const path of ['/api/unical-resolve', '/api/unlock']) {
      expect(await page.evaluate(async (url) => (await fetch(url, { method: 'POST' })).ok, path)).toBe(true);
    }
    const before = await page.evaluate(() => Object.entries(localStorage).filter(([key]) => key.startsWith('basel-plan-v7:')));
    expect(before.length).toBeGreaterThan(0);
    await context.setOffline(true);
    const response = await page.reload();
    expect(response?.fromServiceWorker()).toBe(true);
    expect(await response?.allHeaders()).toMatchObject(securityHeaders);
    await expect(page.getByText(/Offline · Your saved plan/)).toBeVisible();
    await expect(page.getByText('Analysis I', { exact: false }).first()).toBeVisible();
    await page.getByRole('button', { name: 'Course Discovery' }).click();
    await expect(page.getByRole('dialog', { name: 'Degree requirements roadmap' })).toBeVisible();
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Timetable view' }).click();
    await expect(page.getByLabel('Timetable week date')).toBeVisible();
    await page.getByRole('button', { name: 'Import UniCal calendar link' }).click();
    const dialog = page.getByRole('dialog', { name: 'Import UniCal link' });
    await dialog.getByLabel('UniCal URL').fill('https://unical.unibas.ch/calendar?e=00302775');
    await dialog.getByRole('button', { name: 'Preview match' }).click();
    await expect(dialog.getByText(/Could not reach UniCal resolve API/)).toBeVisible();
    await expect(dialog.getByText(/Analysis I/)).toBeVisible();
    for (const path of ['/api/unical-resolve', '/api/unlock']) {
      expect(await page.evaluate(async (url) => {
        try { await fetch(url, { method: 'POST' }); return true; } catch { return false; }
      }, path)).toBe(false);
    }
    expect((await cacheUrls()).some((path) => path.startsWith('/api/') || path.includes('openstreetmap'))).toBe(false);
    expect(await page.evaluate(() => Object.entries(localStorage).filter(([key]) => key.startsWith('basel-plan-v7:')))).toEqual(before);
  } finally {
    await context.close();
  }
});

test('cold offline optional panels explain unavailability without losing the plan', async ({ browser }) => {
  test.setTimeout(90_000);
  const context = await browser.newContext({ serviceWorkers: 'allow' });
  try {
    const page = await context.newPage();
    await page.goto(origin);
    await loadExampleOutline(page);
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 15_000 }).toBe(true);
    const plan = await page.evaluate(() => {
      localStorage.setItem('basel-shortlist-v7:data-science', JSON.stringify(['S-17164', 'S-67924']));
      return localStorage.getItem('basel-plan-v7:data-science');
    });
    expect(plan).toBeTruthy();
    await context.setOffline(true);
    await page.reload();
    const requests = new Set<string>();
    context.on('request', (request) => requests.add(new URL(request.url()).pathname.slice(1)));

    await page.getByRole('button', { name: 'Share plan' }).click();
    await expect(page.getByText(/Share plan is unavailable offline/)).toBeVisible();
    await page.getByRole('button', { name: 'Dismiss', exact: true }).click();

    await page.getByRole('checkbox', { name: 'Wishlist only' }).check();
    const picker = page.getByRole('group', { name: 'Compare 2 or 3 wishlist courses' });
    await picker.getByRole('checkbox').nth(0).check();
    await picker.getByRole('checkbox').nth(1).check();
    await picker.getByRole('button', { name: 'Compare selected courses' }).click();
    await expect(page.getByText(/Course comparison is unavailable offline/)).toBeVisible();
    await page.getByRole('button', { name: 'Dismiss', exact: true }).click();

    await page.getByRole('button', { name: 'Timetable view' }).click();
    await page.getByRole('button', { name: 'Show campus map and route' }).click();
    await expect(page.getByText(/Campus map is unavailable offline/)).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Weekly Timetable Preview' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Clear all planner data & reload' })).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem('basel-plan-v7:data-science'))).toBe(plan);
    for (const id of ['src/CampusRoutePlanner.tsx', 'src/ShareModal.tsx', 'src/CourseCompare.tsx']) {
      expect(requests.has(manifest[id].file)).toBe(false);
      expect(paths.has('/' + manifest[id].file)).toBe(false);
    }

    await context.setOffline(false);
    await page.getByLabel('Timetable week date').fill('2026-09-21');
    await page.route('https://tile.openstreetmap.org/**', (route) => route.abort());
    await expect(page.locator('.leaflet-container')).toBeVisible();
    expect(requests.has(manifest['src/CampusRoutePlanner.tsx'].file)).toBe(true);
  } finally {
    await context.close();
  }
});

test('a failed online lazy import is contained without an app reset', async ({ browser }) => {
  test.setTimeout(60_000);
  const context = await browser.newContext({ serviceWorkers: 'allow' });
  try {
    const page = await context.newPage();
    const share = '/' + manifest['src/ShareModal.tsx'].file;
    failingPaths.add(share);
    await page.goto(origin);
    await loadExampleOutline(page);
    await page.getByRole('button', { name: 'Share plan' }).click();
    await expect(page.getByText(/Share plan could not load/)).toBeVisible({ timeout: 15_000 });
    expect(paths.has(share)).toBe(true);
    await expect(page.getByText('Curriculum Progress')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Clear all planner data & reload' })).toHaveCount(0);
  } finally {
    await context.close();
  }
});

test('cold offline JSON replacement preserves its full receipt and saved IDs', async ({ browser }) => {
  test.setTimeout(75_000);
  const context = await browser.newContext({ serviceWorkers: 'allow' });
  try {
    const page = await context.newPage();
    await page.goto(origin);
    await loadExampleOutline(page);
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 15_000 }).toBe(true);
    const before = await page.evaluate(() => localStorage.getItem('basel-plan-v7:data-science'));
    expect(before).toBeTruthy();
    await context.setOffline(true);
    expect((await page.reload())?.fromServiceWorker()).toBe(true);
    const plan = { s1: ['ML-45401'], s2: ['ML-45401', 'NOPE-99999'], s3: [], s4: [] };
    await page.locator('input[type="file"]').setInputFiles({
      name: 'replacement.json', mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify({ version: 3, plan, notes: {}, shortlist: [], admissionTarget: 0 })),
    });
    await page.getByRole('dialog', { name: 'Import this plan file?' })
      .getByRole('button', { name: 'Import plan', exact: true }).click();
    const report = page.getByRole('dialog', { name: 'Plan imported' });
    await expect(report.getByText('Kept — 1 course')).toBeVisible();
    await expect(report.getByText('Dropped unknown references — 1')).toBeVisible();
    await expect(report.getByText('Skipped duplicate placements — 1')).toBeVisible();
    await expect(report.getByText('NOPE-99999')).toBeVisible();
    await expect(report.getByText(/Bioinformatics Algorithms \(45401\)/)).toHaveCount(2);
    await report.getByRole('button', { name: 'Close' }).click();
    await expect(report).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Clear all planner data & reload' })).toHaveCount(0);
    const read = () => page.evaluate(() => localStorage.getItem('basel-plan-v7:data-science'));
    const saved = await read();
    expect(saved).not.toBe(before);
    expect(JSON.parse(saved!)).toEqual({ s1: ['ML-45401'], s2: [], s3: [], s4: [] });
    await page.reload();
    await expect(page.getByText('Curriculum Progress')).toBeVisible();
    expect(await read()).toBe(saved);
  } finally {
    await context.close();
  }
});

test('a failed lazy QR chunk does not hide Copy link or Close', async ({ browser }) => {
  test.setTimeout(60_000);
  const context = await browser.newContext({ serviceWorkers: 'allow', permissions: ['clipboard-read', 'clipboard-write'] });
  try {
    const entry = Object.entries(manifest).find(([id]) => id.startsWith('node_modules/qrcode.react/'))?.[1] as { file: string };
    expect(entry?.file).toBeTruthy();
    const qr = '/' + entry.file;
    failingPaths.add(qr);
    const page = await context.newPage();
    await page.goto(origin);
    await loadExampleOutline(page);
    expect(paths.has(qr)).toBe(false);
    await page.getByRole('button', { name: 'Share plan' }).click();
    const dialog = page.getByRole('dialog', { name: 'Share plan' });
    await expect(dialog.getByText(/QR code could not load/)).toBeVisible();
    expect(paths.has(qr)).toBe(true);
    await dialog.getByRole('button', { name: 'Copy link' }).click();
    await expect(dialog.getByRole('button', { name: 'Copy link', exact: true })).toBeFocused();
    await expect(dialog.locator('.share-copy-feedback').getByRole('status')).toHaveText('Share link copied.');
    const link = await page.evaluate(() => navigator.clipboard.readText());
    expect(new URL(link).hash).toMatch(/^#p=/);
    await dialog.getByRole('button', { name: 'Close' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Clear all planner data & reload' })).toHaveCount(0);
  } finally {
    await context.close();
  }
});

test('waits for an explicit update and leaves another tab’s open dialog intact', async ({ browser }) => {
  test.setTimeout(90_000);
  const context = await browser.newContext({ serviceWorkers: 'allow' });
  try {
    const page = await context.newPage();
    await page.goto(origin);
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 15_000 }).toBe(true);
    const oldCache = await page.evaluate(async () => (await caches.keys()).find((key) => key.startsWith('baselcal-shell-')));
    const other = await context.newPage();
    await other.goto(origin);
    await other.getByRole('button', { name: 'Import UniCal calendar link' }).click();
    const unsaved = other.getByRole('dialog').getByLabel('UniCal URL');
    await unsaved.fill('unsaved fixture');

    const updated = join(root, 'next');
    execFileSync(process.execPath, ['--input-type=module', '-e', `
      import { build } from 'vite';
      await build({
        build: { outDir: process.argv[1] },
        plugins: [{
          name: 'offline-update-fixture',
          transformIndexHtml: (html) => html.replace('</head>',
            '<meta name="offline-version-fixture" content="next"></head>'),
        }],
      });
    `, updated], { env: { ...process.env, BASELCAL_DISABLE_STUDENT_CONFIG: '1' } });
    execFileSync(process.execPath, ['scripts/build-offline.mjs', updated]);
    files = updated;
    await page.evaluate(async () => (await navigator.serviceWorker.ready).update());
    const button = page.getByRole('button', { name: 'Reload to update' });
    await expect(button).toBeVisible();
    await expect(page.locator('meta[name="offline-version-fixture"]')).toHaveCount(0);
    await button.click();
    await expect(page.getByText('Close other BaselCal tabs before reloading to update.')).toBeVisible();
    await expect(other.getByRole('dialog')).toBeVisible();
    await expect(unsaved).toHaveValue('unsaved fixture');
    await other.close();
    await button.click();
    await expect(page.locator('meta[name="offline-version-fixture"]')).toHaveAttribute('content', 'next');
    const cachesAfter = await page.evaluate(async () => (await caches.keys()).filter((key) => key.startsWith('baselcal-shell-')));
    expect(cachesAfter).toHaveLength(1);
    expect(cachesAfter).not.toContain(oldCache);
  } finally {
    await context.close();
  }
});


test('cold offline first-open timetable comparison retains the planned course and snapshot controls', async ({ browser }) => {
  test.setTimeout(90_000);
  const context = await browser.newContext({ serviceWorkers: 'allow' });
  try {
    const page = await context.newPage();
    await page.goto(origin);
    await loadExampleOutline(page);
    const before = await page.evaluate(() => localStorage.getItem('basel-plan-v7:data-science'));
    expect(before).toBeTruthy();
    const chunk = manifest['src/TimetableChanges.tsx'];
    expect(chunk?.file).toBeTruthy();
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 15_000 }).toBe(true);
    expect(await page.evaluate(async (asset) => !!await caches.match('/' + asset), chunk.file)).toBe(true);
    // SW shell installation is independent of page execution; details were never opened.
    expect(await page.evaluate(asset => performance.getEntriesByName(new URL(asset, location.origin + '/').href).length, chunk.file)).toBe(0);
    await context.setOffline(true);
    expect((await page.reload())?.fromServiceWorker()).toBe(true);
    const card = page.locator('.semester-grid .course-card').filter({ hasText: '17165' }).first();
    await card.getByRole('button', { name: /^Details for/ }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText('Timetable changes', { exact: true })).toBeVisible();
    await dialog.getByText('Timetable changes', { exact: true }).click();
    await expect(dialog.getByRole('button', { name: 'Save timetable snapshot' })).toBeVisible();
    await expect(dialog.getByText(/Timetable changes is unavailable offline/)).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem('basel-timetable-baseline-v1:data-science'))).toBeNull();
    expect(await page.evaluate(() => localStorage.getItem('basel-plan-v7:data-science'))).toBe(before);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  } finally {
    await context.close();
  }
});
