// Square Deal service worker: lets the app open instantly and install as an app.
// Pages always try the network first (so updates land), files are served from cache and refreshed behind.
// Never caches /index.html by name: the host redirects it, and a cached redirect breaks installed iPhone apps.
const CACHE = 'sd-v1';
const SHELL = ['/', '/style.css', '/js/app.js', '/js/cards.js', '/js/shuffle.js', '/js/evaluator.js', '/js/engine.js', '/manifest.webmanifest', '/icons/icon.svg'];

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
    e.respondWith(fetch(e.request).catch(() => caches.match('/')));
    return;
  }
  e.respondWith(caches.open(CACHE).then(async (c) => {
    const hit = await c.match(e.request);
    const net = fetch(e.request).then((r) => { if (r.ok && !r.redirected) c.put(e.request, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});
