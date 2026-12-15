// Service worker. lib/swPlugin.ts replaces the placeholders at build time.
// It's plain JS, since it isn't bundled.

const VERSION = '__VERSION__';
const ASSETS = __ASSETS__;
const CACHE = `svgomg-${VERSION}`;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(['/', ...ASSETS])),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key !== CACHE) await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'skipWaiting') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== location.origin) return;

  if (request.mode === 'navigate') {
    // The app is one page, so every navigation gets the cached shell.
    event.respondWith(
      caches.match('/').then((response) => response || fetch(request)),
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((response) => response || fetch(request)),
  );
});
