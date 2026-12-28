// Keeps an opened lesson usable without internet.
// The lesson page fills this cache; see src/learn/offline.js.
const CACHE = 'lessonlab-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin) return;

  if (request.mode === 'navigate' && url.pathname === '/learn.html') {
    event.respondWith(networkFirst(request, '/learn.html'));
  } else if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/uploads/') || url.pathname === '/icon.svg') {
    event.respondWith(cacheFirst(request));
  }
});

async function networkFirst(request, key) {
  try {
    return await fetch(request);
  } catch (error) {
    const saved = await caches.match(key);
    if (saved) return saved;
    throw error;
  }
}

async function cacheFirst(request) {
  return await caches.match(request) ?? fetch(request);
}
