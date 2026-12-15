const CACHE_NAME = 'calibration-v1.1-cache-20261215b';
const PRECACHE_URLS = [
  './',
  './index.html',
  './app.css',
  './seed-data.js',
  './export.js',
  './app.js',
  './manifest.json',
  './icon.png'
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS).catch(() => {}))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === 'https://script.google.com' || url.origin === 'https://script.googleusercontent.com') return;

  const isSameOrigin = url.origin === self.location.origin;
  const isCdn = url.origin === 'https://cdn.tailwindcss.com' || url.origin === 'https://cdn.jsdelivr.net';
  if (!isSameOrigin && !isCdn) return;

  const isCode = isSameOrigin && (req.mode === 'navigate' || /\.(html|js|css)$/i.test(url.pathname) || url.pathname.endsWith('/'));
  if (isCode) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        fetch(req)
          .then((res) => {
            if (res && res.status === 200) cache.put(req, res.clone());
            return res;
          })
          .catch(() => cache.match(req))
      )
    );
    return;
  }

  event.respondWith(
    caches.open(CACHE_NAME).then((cache) =>
      cache.match(req).then((cached) => {
        const net = fetch(req).then((res) => {
          if (res && (res.status === 200 || res.type === 'opaque')) cache.put(req, res.clone());
          return res;
        }).catch(() => cached);
        return cached || net;
      })
    )
  );
});
