/* global VERSION, PRECACHE, self, caches */
const prefix = 'baselcal-shell-';
const cacheName = prefix + VERSION;
const shell = new Set(PRECACHE);

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) =>
    cache.addAll(PRECACHE.map((path) => new Request(path, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith(prefix) && name !== cacheName)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data !== 'baselcal-activate-update' || !event.source || !event.ports[0]) return;
  event.waitUntil((async () => {
    const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    // Do not switch the running version out from under another planner tab.
    const otherTab = clients.some((client) => client.id !== event.source.id);
    event.ports[0].postMessage({ accepted: !otherTab });
    if (!otherTab) await self.skipWaiting();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  // Leave all APIs, optional assets and external tiles strictly network-only.
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  const key = request.mode === 'navigate' && url.pathname === '/' ? '/index.html' : url.pathname;
  if (!shell.has(key) || request.headers.has('range')) return;
  event.respondWith(caches.open(cacheName).then(async (cache) =>
    (await cache.match(key)) ?? fetch(request)));
});
