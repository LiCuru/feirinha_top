// Minimal service worker — exists to satisfy Chrome's PWA install criteria
// (Android Chrome versions that still require a SW with a fetch handler before
// offering the real "Instalar app" / WebAPK instead of a bare shortcut).
//
// Deliberately PASS-THROUGH: no caching, no offline. Every request goes
// straight to the network, so the dev server (and later the real backend)
// stays authoritative and nothing gets served stale. Offline support, when we
// want it, replaces this file — it doesn't extend it.
self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

self.addEventListener('fetch', (event) => {
  // An explicit respondWith is what makes this count as a "fetch handler"
  // for install criteria — a listener that does nothing is ignored.
  event.respondWith(fetch(event.request))
})
