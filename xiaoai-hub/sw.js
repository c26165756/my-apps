const CACHE_NAME = 'xiaoai-hub-shell-v18';
const SHELL_ASSETS = [
  './',
  './index.html',
  './app.css',
  './app.js',
  './embed.css',
  './embed.js',
  './manifest.json',
  './live2d/player/xiaoai.js',
  './live2d/player/rig.json',
  './live2d/player/static.webp',
  './live2d/bg/observatory.webp',
  './live2d/bg/sunset.webp',
  './live2d/bg/sakura.webp',
  './live2d/bg/cafe.webp',
  './live2d/bg/rainy_night.webp',
  './live2d/bg/foreground.webp'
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
          .filter((k) => k.startsWith('xiaoai-hub-shell-') && k !== CACHE_NAME)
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
  if (url.origin !== self.location.origin) return;

  // Cache-first for immutable Live2D webp textures/backgrounds for fast repeat loads
  if (url.pathname.includes('/xiaoai-hub/live2d/') && url.pathname.endsWith('.webp')) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match(req).then((cached) => {
          if (cached) return cached;
          return fetch(req).then((res) => {
            if (res && res.status === 200) cache.put(req, res.clone());
            return res;
          });
        })
      )
    );
    return;
  }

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
});
