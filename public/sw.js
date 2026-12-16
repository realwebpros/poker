// Abe’s Den service worker: lets the app open instantly and install as an app.
// Everything tries the network first, so a new version shows on the very next load; the cache is only
// for opening with no connection. (Cache-first once kept a phone on an old version for a whole visit.)
// Never caches /index.html by name: the host redirects it, and a cached redirect breaks installed iPhone apps.
const CACHE = 'sd-v4';
const SHELL = ['/play', '/style.css', '/js/app.js', '/js/chips.js', '/js/cards.js', '/js/shuffle.js', '/js/evaluator.js', '/js/engine.js', '/manifest.webmanifest', '/icons/icon.svg'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).catch(() => caches.match('/play')));
    return;
  }
  e.respondWith(caches.open(CACHE).then((c) => fetch(e.request, { cache: 'no-cache' })
    .then((r) => { if (r.ok && !r.redirected) c.put(e.request, r.clone()); return r; })
    .catch(async () => (await c.match(e.request)) || Response.error())));
});
