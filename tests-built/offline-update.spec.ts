import { readFileSync } from 'node:fs';
import { createServer, type ServerResponse } from 'node:http';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';

const dist = resolve('dist');

async function fixture() {
  let version = 1;
  let posts = 0;
  let navigation = 0;
  const replies: ServerResponse[] = [];
  const server = createServer((req, res) => {
    const { pathname } = new URL(req.url!, 'http://localhost');
    res.setHeader('Cache-Control', 'no-store');
    if (pathname === '/sw.js') {
      res.setHeader('Content-Type', 'application/javascript');
      res.end(`
        // Synthetic worker versions; the production protocol is unchanged.
        const version = ${version};
        self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
        self.addEventListener('message', e => {
          if (e.data !== 'baselcal-activate-update') return;
          e.waitUntil((async () => {
            const mode = await fetch('/fixture-decision').then(r => r.text());
            if (mode === 'silent') return;
            if (mode === 'early') { await self.skipWaiting(); return; }
            e.ports[0].postMessage({ accepted: mode !== 'reject' });
            if (mode === 'activate') await self.skipWaiting();
          })());
        });
      `);
      return;
    }
    if (pathname === '/fixture-decision') { posts++; replies.push(res); return; }
    if (pathname === '/') navigation++;
    const file = resolve(dist, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (!file.startsWith(dist + '/')) { res.writeHead(404).end(); return; }
    try {
      const mime: Record<string, string> = { js: 'application/javascript', html: 'text/html', css: 'text/css' };
      res.setHeader('Content-Type', mime[file.split('.').at(-1)!] ?? 'application/octet-stream');
      res.end(readFileSync(file));
    } catch { res.writeHead(404).end(); }
  });
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Fixture did not bind');
  return {
    origin: 'http://127.0.0.1:' + address.port,
    update: () => { version = 2; },
    posts: () => posts,
    navigation: () => navigation,
    reply: (mode: string) => replies.shift()?.end(mode),
    close: async () => {
      for (const reply of replies) reply.end('silent');
      server.closeAllConnections();
      await new Promise<void>(done => server.close(() => done()));
    },
  };
}

for (const width of [390, 1280]) {
  test(`held activation protects a newly opened dialog at ${width}px`, async ({ browser }) => {
    const site = await fixture();
    const context = await browser.newContext({ serviceWorkers: 'allow', viewport: { width, height: 844 } });
    try {
      const page = await context.newPage();
      await page.goto(site.origin);
      await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
      site.update();
      await page.evaluate(async () => (await navigator.serviceWorker.ready).update());
      const reload = page.getByRole('button', { name: 'Reload to update' });
      await expect(reload).toBeVisible();
      const plan = await page.evaluate(() => Object.entries(localStorage).filter(([key]) => key.startsWith('basel-plan-v7:')));
      const initialNavigation = site.navigation();
      await reload.focus();
      await page.keyboard.press('Enter');
      await page.keyboard.press('Enter');
      await expect(reload).toBeFocused();
      await expect(reload).toHaveAttribute('aria-disabled', 'true');
      await expect.poll(site.posts).toBe(1);
      const more = page.getByRole('button', { name: 'More', exact: true });
      if (await more.isVisible()) await more.click();
      await page.getByRole('button', { name: 'Import UniCal calendar link' }).click();
      const dialog = page.getByRole('dialog', { name: 'Import UniCal link' });
      await dialog.getByLabel('UniCal URL').fill('unsaved fixture');
      site.reply('early'); // controllerchange before acknowledgement
      await expect(page.getByText(/Update activated. Finish or close/)).toBeVisible();
      await expect(dialog.getByLabel('UniCal URL')).toHaveValue('unsaved fixture');
      expect(site.navigation()).toBe(initialNavigation);
      await dialog.getByRole('button', { name: 'Close' }).click();
      await expect(reload).toBeVisible();
      expect(site.navigation()).toBe(initialNavigation);
      await reload.click();
      await expect.poll(site.navigation).toBe(initialNavigation + 1);
      expect(await page.evaluate(() => Object.entries(localStorage).filter(([key]) => key.startsWith('basel-plan-v7:')))).toEqual(plan);
    } finally { await context.close(); await site.close(); }
  });
}

test('rejection, synchronous send failure and both phase timeouts remain retryable', async ({ browser }) => {
  test.setTimeout(60_000);
  const site = await fixture();
  const context = await browser.newContext({ serviceWorkers: 'allow' });
  try {
    const page = await context.newPage();
    await page.goto(site.origin);
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
    site.update();
    await page.evaluate(async () => (await navigator.serviceWorker.ready).update());
    const reload = page.getByRole('button', { name: 'Reload to update' });
    await expect(reload).toBeVisible();
    await page.evaluate(() => {
      const original = ServiceWorker.prototype.postMessage;
      ServiceWorker.prototype.postMessage = function () {
        ServiceWorker.prototype.postMessage = original;
        throw new Error('synthetic send failure');
      };
    });
    await reload.click();
    await expect(page.getByText('Could not request the update. Try again.')).toBeVisible();
    expect(site.posts()).toBe(0);
    await reload.click();
    await expect.poll(site.posts).toBe(1);
    site.reply('reject');
    await expect(page.getByText('Close other BaselCal tabs before reloading to update.')).toBeVisible();
    await reload.click();
    await expect.poll(site.posts).toBe(2);
    site.reply('silent');
    await expect(page.getByText('The update did not respond. Try again.')).toBeVisible({ timeout: 8000 });
    await reload.click();
    await expect.poll(site.posts).toBe(3);
    site.reply('accept');
    await expect(page.getByText('Activating update…')).toBeVisible();
    await expect(page.getByText('The update did not activate. Try again.')).toBeVisible({ timeout: 13000 });
    const initialNavigation = site.navigation();
    await reload.click();
    await expect.poll(site.posts).toBe(4);
    site.reply('activate');
    await expect.poll(site.navigation).toBe(initialNavigation + 1);
  } finally { await context.close(); await site.close(); }
});

test('a timed-out request that activates later requires an explicit reload', async ({ browser }) => {
  const site = await fixture();
  const context = await browser.newContext({ serviceWorkers: 'allow' });
  try {
    const page = await context.newPage();
    await page.goto(site.origin);
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
    site.update();
    await page.evaluate(async () => (await navigator.serviceWorker.ready).update());
    const reload = page.getByRole('button', { name: 'Reload to update' });
    await reload.click();
    await expect.poll(site.posts).toBe(1);
    await expect(page.getByText('The update did not respond. Try again.')).toBeVisible({ timeout: 8000 });
    const navigation = site.navigation();
    site.reply('early');
    await expect(page.getByText('Update activated. Reload when you are ready.')).toBeVisible();
    expect(site.navigation()).toBe(navigation);
    await reload.click();
    await expect.poll(site.navigation).toBe(navigation + 1);
  } finally { await context.close(); await site.close(); }
});
