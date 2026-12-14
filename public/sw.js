const CACHE_NAME = 'time-tracker-offline-v4';

// Static assets + build-injected bundle chunks to pre-cache on install
const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/manifest.json?v=2',
  '/favicon-tab.png?v=400',
  '/favicon-32.png?v=400',
  '/favicon.png?v=400',
  '/favicon.ico?v=400',
  '/desktop_icon.ico?v=400',
  '/icon-192.png?v=400',
  '/icon-192.png',
  '/icon-512.png',
  '/logo.png?v=108',
  /* __BUILD_ASSETS__ */
];

// Install Event: pre-cache core application shell & activate silently
self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(PRECACHE_URLS).catch((err) => {
        console.warn('[SW] Pre-cache error:', err);
      });
    })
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
      return Promise.all(
        cacheNames.map((name) => {
          if (name !== CACHE_NAME) {
            return caches.delete(name);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

// Fetch Event: Cache-First with Network Fallback & Runtime Caching
self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);

  // Skip non-GET requests or backend API endpoints
  if (request.method !== 'GET' || url.pathname.startsWith('/api/')) {
    return;
  }

  // Skip cross-origin extensions or tracking
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return;
  }

  event.respondWith(
    caches.match(request).then((cachedResponse) => {
      if (cachedResponse) {
        // Return cached asset immediately
        // Fetch fresh copy in background to keep cache up to date if online
        fetch(request).then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(request, networkResponse);
            });
          }
        }).catch(() => {
          // Offline, ignore network error
        });
        return cachedResponse;
      }

      // Not in cache: fetch from network and cache for offline use
      return fetch(request).then((networkResponse) => {
        if (!networkResponse || networkResponse.status !== 200) {
          return networkResponse;
        }

        const responseToCache = networkResponse.clone();
        caches.open(CACHE_NAME).then((cache) => {
          cache.put(request, responseToCache);
        });

        return networkResponse;
      }).catch(() => {
        // If offline and navigating to a page, serve the cached index.html
        if (request.mode === 'navigate') {
          return caches.match('/') || caches.match('/index.html');
        }
      });
    })
  );
});
