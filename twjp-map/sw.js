const CACHE_NAME = 'twjp-map-shell-v10';
const SHELL_ASSETS = [
  './',
  './index.html',
  './app.css',
  './maps.js',
  './data.js',
  './app.js',
  './manifest.json',
  './icon.png',
  './sprites/xiaoai_idle.png',
  './sprites/xiaoai_happy.png',
  './sprites/xiaoai_cheer.png',
  './sprites/xiaoai_float.png',
  '../xiaoai-hub/embed.css',
  '../xiaoai-hub/embed.js',
  'https://cdn.tailwindcss.com/3.4.17'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(SHELL_ASSETS.map((url) => cache.add(url)))
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k.startsWith('twjp-map-shell-') && k !== CACHE_NAME)
          .map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (
    url.hostname.includes('script.google.com') ||
    url.hostname.includes('script.googleusercontent.com')
  ) {
    return;
  }

  const isSameOrigin = url.origin === self.location.origin;
  const isTailwindCdn = url.hostname === 'cdn.tailwindcss.com';
  if (!isSameOrigin && !isTailwindCdn) return;

  const isCodeAsset =
    isSameOrigin &&
    (req.mode === 'navigate' ||
      /\.(html|js|css|gs)$/i.test(url.pathname) ||
      url.pathname.endsWith('/'));

  if (isCodeAsset) {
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
        const networkFetch = fetch(req)
          .then((res) => {
            if (res && (res.status === 200 || res.type === 'opaque')) {
              cache.put(req, res.clone());
            }
            return res;
          })
          .catch(() => cached);
        return cached || networkFetch;
      })
    )
  );
});
