// Minimal installable-PWA service worker (SRS 30.3).
// App-shell caching only — no offline data sync (explicitly deferred, SRS D).
const CACHE = 'rms-shell-v1';
const SHELL = ['/', '/index.html', '/manifest.webmanifest'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) =>
    Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (url.pathname.startsWith('/api/')) return;           // never cache API
  e.respondWith(fetch(e.request).catch(() => caches.match(e.request)));
});
