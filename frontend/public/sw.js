// Minimal service worker — exists to satisfy Chrome's PWA install criteria
// (Android Chrome versions that still require a SW with a fetch handler before
// offering the real "Instalar app" / WebAPK instead of a bare shortcut) and to
// receber o SHARE TARGET do comprovante (app do banco → compartilhar →
// Feirinha). Fora isso é deliberately PASS-THROUGH: no caching, no offline —
// tudo vai direto à rede, nada é servido stale. Offline support, when we want
// it, replaces this file — it doesn't extend it.
self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

// Share target (manifest.webmanifest → share_target): o Android entrega o
// arquivo compartilhado como um POST multipart nesta rota. O SW guarda o
// arquivo no Cache API (a única ponte durável entre este contexto e a página)
// e redireciona para a rota GET — lá a página lê o arquivo, pergunta de qual
// pedido é o comprovante e sobe pelo endpoint normal.
const SHARE_PATH = '/comprovante-compartilhado'
const SHARE_CACHE = 'comprovante-compartilhado'
const SHARE_KEY = '/comprovante-compartilhado/arquivo'

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url)
  if (event.request.method === 'POST' && url.pathname === SHARE_PATH) {
    event.respondWith((async () => {
      try {
        const form = await event.request.formData()
        const file = form.get('comprovante')
        if (file && typeof file !== 'string' && file.size > 0) {
          const cache = await caches.open(SHARE_CACHE)
          await cache.put(
            SHARE_KEY,
            new Response(file, {
              headers: {
                'content-type': file.type || 'application/octet-stream',
                // Header values são ISO-8859-1 — o nome vai percent-encodado.
                'x-nome': encodeURIComponent(file.name || 'comprovante'),
              },
            }),
          )
        }
      } catch { /* sem arquivo legível — a página mostra o estado vazio */ }
      return Response.redirect(SHARE_PATH, 303)
    })())
    return
  }
  // An explicit respondWith is what makes this count as a "fetch handler"
  // for install criteria — a listener that does nothing is ignored.
  event.respondWith(fetch(event.request))
})
