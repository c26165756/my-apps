const CACHE_NAME = 'xiaoai-base-v1';

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  // 直接走網路，確保試算表同步與改版內容永遠是最新的
  event.respondWith(fetch(event.request));
});
