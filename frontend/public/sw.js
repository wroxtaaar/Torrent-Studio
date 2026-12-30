/* Torrent Studio service worker. Caches only the app shell and static assets.
   /api/* is never touched, so ratings, torrents and search results are always live. */
const VERSION = 'v2';
const SHELL = 'ts-shell-' + VERSION;
const ASSETS = 'ts-assets-' + VERSION;
const IMAGES = 'ts-images-' + VERSION;
const IMAGE_LIMIT = 150;
const PRECACHE = ['/offline.html', '/icon-192.png', '/icon-512.png', '/manifest.webmanifest'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(SHELL).then(cache => cache.addAll(PRECACHE)));
  // Take over silently; open pages are never reloaded.
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keep = [SHELL, ASSETS, IMAGES];
    for (const key of await caches.keys()) if (!keep.includes(key)) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

async function trim(cacheName, max) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Page loads: network first (index.html carries live settings), offline page as fallback.
  if (req.mode === 'navigate') {
    event.respondWith(fetch(req).catch(async () => (await caches.match('/offline.html')) || Response.error()));
    return;
  }

  if (url.origin === self.location.origin) {
    if (url.pathname.startsWith('/api/')) return;   // never cached
    if (url.pathname === '/sw.js') return;
    // Fingerprinted build files never change, so cache first.
    if (url.pathname.startsWith('/assets/')) {
      event.respondWith(caches.open(ASSETS).then(async cache => {
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) cache.put(req, res.clone());
        return res;
      }));
      return;
    }
    if (PRECACHE.includes(url.pathname)) {
      event.respondWith(caches.match(req).then(hit => hit || fetch(req)));
    }
    return;
  }

  // Posters from other hosts: show the cached one at once, refresh it in the background.
  if (req.destination === 'image') {
    event.respondWith(caches.open(IMAGES).then(async cache => {
      const hit = await cache.match(req);
      const fresh = fetch(req).then(res => {
        if (res && (res.ok || res.type === 'opaque')) { cache.put(req, res.clone()); trim(IMAGES, IMAGE_LIMIT); }
        return res;
      }).catch(() => hit);
      return hit || fresh;
    }));
  }
});
