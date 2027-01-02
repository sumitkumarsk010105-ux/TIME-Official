const CACHE_NAME = 'time-tracker-offline-v8-__BUILD_VERSION__';

// Static assets + build-injected core app-shell chunks to pre-cache on install.
// Heavy lazy/desktop-only bundles (PDF export, quotes pool, .ico, legacy .woff) load on demand and cache at runtime.
const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/manifest.json?v=clock-check-v7',
  '/favicon-tab.png?v=clock-check-v7',
  '/favicon-32.png?v=clock-check-v7',
  '/icon-16.png?v=clock-check-v7',
  '/icon-24.png?v=clock-check-v7',
  '/icon-48.png?v=clock-check-v7',
  '/favicon.svg?v=clock-check-v7',
  '/icon-192.png?v=clock-check-v7',
  '/icon-512.png?v=clock-check-v7',
  '/icon-maskable-192.png?v=clock-check-v5',
  '/icon-maskable-512.png?v=clock-check-v5',
  '/logo.png?v=clock-check-v5',
  '/time-clock.svg',
  /* __BUILD_ASSETS__ */
];

// Install Event: pre-cache core application shell & activate silently
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll([...new Set(PRECACHE_URLS)]))
      .then(() => self.skipWaiting())
  );
});

// Support manual update trigger via message
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

// Activate Event: cleanup old caches and claim all clients immediately
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      const oldBuilds = cacheNames.filter(name => name.startsWith('time-tracker-offline-') && name !== CACHE_NAME);
      return Promise.all(oldBuilds.map(name => caches.delete(name)));
    }).then(() => self.clients.claim())
  );
});

// Serve the versioned cached shell immediately on repeat opens (zero network TTFB stall).
// New deployments install atomically under a new fingerprinted CACHE_NAME in the background.
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    if (request.mode === 'navigate') {
      const isAppShell = ['/', '/index.html'].includes(url.pathname);
      if (isAppShell) {
        const cachedShell = (await cache.match('/', { ignoreVary: true }))
          ?? (await cache.match('/index.html', { ignoreVary: true }));
        if (cachedShell) return cachedShell;
      }

      // Cold start (no installed shell yet) or non-shell route: fetch from network with timeout.
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4000);
      let response;
      try {
        response = await fetch(request, { cache: 'no-store', signal: controller.signal });
        if (response.ok) {
          if (isAppShell) {
            await cache.put('/', response.clone()).catch(() => {});
          }
          return response;
        }
        if (!isAppShell) return response;
      } catch {
        // Offline or deadline exceeded.
      } finally {
        clearTimeout(timer);
      }
      console.warn('[TIME boot] Using installed shell', response?.status ?? 'offline or timeout');
      return (await cache.match('/', { ignoreVary: true }))
        ?? (await cache.match('/index.html', { ignoreVary: true }))
        ?? response ?? Response.error();
    }

    const cached = (await cache.match(request, { ignoreVary: true })) ?? (await cache.match(url.pathname, { ignoreVary: true }));
    if (cached) return cached;

    try {
      const response = await fetch(request);
      if (response.ok) await cache.put(request, response.clone()).catch(() => {});
      return response;
    } catch {
      return (await cache.match(url.pathname, { ignoreVary: true })) ?? Response.error();
    }
  })());
});
