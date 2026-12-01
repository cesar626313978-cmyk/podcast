const CACHE_NAME = 'audiocar-podcasts-v1';

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  // Do not intercept audio streams or RSS API calls in service worker cache
  if (url.pathname.includes('/api/rss') || event.request.destination === 'audio') {
    return;
  }
});
