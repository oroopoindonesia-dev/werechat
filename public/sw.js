const CACHE_NAME = 'werechat-static-v4';
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/styles.css',
  '/css/normalize.css',
  '/css/skeleton.css',
  '/manifest.json',
  '/Minimalist_modern_app_icon_logo_for_WereChat_two_overlapping.jpg', 
  '/Minimalist_modern_app_icon_logo_for_WereChat_two_overlapping.png'
];

// Install Service Worker dan simpan aset tampilan dasar
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS);
    })
  );
  self.skipWaiting();
});

// Hapus cache versi lama saat ada pembaruan
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames
          .filter((name) => name !== CACHE_NAME)
          .map((name) => caches.delete(name))
      );
    })
  );
  self.clients.claim();
});

// Strategi Network-First & lewati jalur chat real-time (PartyKit / WebSocket)
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Jangan pernah cache koneksi WebSocket, API, atau jalur room chat (/parties)
  if (
    event.request.method !== 'GET' ||
    url.pathname.startsWith('/parties') ||
    event.request.headers.get('upgrade') === 'websocket'
  ) {
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((networkResponse) => {
        // Perbarui cache dengan versi terbaru dari server jika berhasil
        if (networkResponse && networkResponse.status === 200) {
          const responseClone = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseClone);
          });
        }
        return networkResponse;
      })
      .catch(() => {
        // Gunakan cache hanya jika pengguna sedang offline
        return caches.match(event.request);
      })
  );
});
