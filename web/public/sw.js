// Phase 10a Service Worker
// Caches app shell and last scorecard for offline view.
// NEVER caches auth, chat, predictions, ask, or WebSocket traffic.
const CACHE_NAME = 'krikbuzz-shell-v2';
const SCORECARD_CACHE = 'krikbuzz-scorecard-v2';
const PRECACHE_ASSETS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/icon.svg',
  /*__PRECACHE_ASSETS__*/
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_ASSETS)),
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== CACHE_NAME && k !== SCORECARD_CACHE)
          .map((k) => caches.delete(k)),
      ),
    ),
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET') return;

  // NEVER cache WebSockets, auth, chat, predictions, or ask endpoints
  if (
    url.pathname.startsWith('/ws') ||
    url.pathname.startsWith('/api/auth') ||
    url.pathname.includes('/chat') ||
    url.pathname.includes('/predictions') ||
    url.pathname.includes('/ask') ||
    url.pathname.startsWith('/api/admin') ||
    url.pathname.startsWith('/api/push')
  ) {
    return;
  }

  // Network-first cache for scorecard so offline users see last scorecard
  if (url.pathname.match(/^\/api\/matches\/[^/]+\/scorecard$/)) {
    event.respondWith(
      fetch(event.request)
        .then((res) => {
          if (res.ok) {
            const clone = res.clone();
            void caches.open(SCORECARD_CACHE).then((c) => c.put(event.request, clone));
          }
          return res;
        })
        .catch(() => caches.match(event.request)),
    );
    return;
  }

  if (url.pathname.startsWith('/api/')) {
    return;
  }

  // Stale-while-revalidate for static assets / shell
  event.respondWith(
    caches.match(event.request).then((cached) => {
      const networkFetch = fetch(event.request)
        .then((res) => {
          if (res.ok && res.type === 'basic') {
            const clone = res.clone();
            void caches.open(CACHE_NAME).then((c) => c.put(event.request, clone));
          }
          return res;
        })
        .catch(() => cached || caches.match('/index.html'));
      return cached || networkFetch;
    }),
  );
});

// Phase 10b: Wicket Web Push notification handler
self.addEventListener('push', (event) => {
  if (!event.data) return;
  try {
    const data = event.data.json();
    event.waitUntil(
      self.registration.showNotification(data.title || 'Krikbuzz Live', {
        body: data.body || 'Wicket!',
        icon: '/icon.svg',
        tag: `wicket-${data.seq || Date.now()}`,
        data: { url: data.url || '/' },
      }),
    );
  } catch {
    // ignore malformed push payload
  }
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow(event.notification.data?.url || '/'));
});
