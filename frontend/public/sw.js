// Minimal pass-through Service Worker for PWA installability (Android Chrome / iOS)
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', () => {
  // Pass-through to network (no offline cache interference)
});
