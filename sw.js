/* Guitar Trainer service worker.
   Bump CACHE together with BUILD (and the ?v= script URLs) in index.html on every release.
   Pages and scripts: network-first (fresh online, cached offline).
   Guitar samples and icons never change: cache-first, so they download once. */
const CACHE = 'gt-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE && k.startsWith('gt-')).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  const still = /\/samples\/|icon|\.png$/.test(req.url);
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (still) {
      const hit = await caches.match(req);
      if (hit) return hit;
      const r = await fetch(req); if (r.ok) cache.put(req, r.clone()); return r;
    }
    try { const r = await fetch(req); if (r.ok) cache.put(req, r.clone()); return r; }
    catch (err) { const hit = await caches.match(req, { ignoreSearch: true }); if (hit) return hit; throw err; }
  })());
});
