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

// ── Web Push ────────────────────────────────────────────────────────────────
// O payload vem pronto do PushService da API: { titulo, corpo, url, tipo,
// silencioso }. `silencioso` implementa as horas de silêncio (21h–7h): a
// notificação aparece, mas sem som/vibração — quem acorda às 5 encontra o
// aviso, não é acordado por ele.
self.addEventListener('push', (event) => {
  let dados = {}
  try { dados = event.data ? event.data.json() : {} } catch { /* payload não-JSON */ }
  const titulo = dados.titulo || 'Feirinha'
  event.waitUntil(self.registration.showNotification(titulo, {
    body: dados.corpo || '',
    icon: '/icons/icon-192.png',
    // O badge (ícone pequeno da barra de status no Android) é renderizado
    // como silhueta branca a partir SÓ do canal alfa. O icon-192 é um círculo
    // opaco, então virava uma bolinha; este é o joinha branco em fundo
    // transparente, feito para isso.
    badge: '/icons/badge-96.png',
    tag: dados.tipo ? `feirinha-${dados.tipo}` : undefined,
    renotify: true,
    silent: !!dados.silencioso,
    data: { url: dados.url || '/' },
  }))
})

// Toque na notificação: foca uma aba do app já aberta (navegando para o
// deep-link) ou abre uma nova — direto no pedido, zero toques intermediários.
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  // Só caminho do PRÓPRIO site (revisão de 2026-12-21, A08-3): o endereço vem
  // dentro da notificação; um "/algo" abre, qualquer outra coisa (http…, //…)
  // cai na página inicial.
  const pedido = String(event.notification.data?.url || '/')
  const url = pedido.startsWith('/') && !pedido.startsWith('//') ? pedido : '/'
  event.waitUntil((async () => {
    const janelas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const c of janelas) {
      if ('focus' in c) {
        await c.focus()
        // `navigate` recusa janela que este SW não controla (aba aberta antes
        // de o SW assumir, recarga forçada). Se falhar, abre uma janela nova
        // em vez de só focar a antiga — senão o toque "não fazia nada" e a
        // pessoa ficava na lente em que estava.
        if ('navigate' in c) {
          const ok = await c.navigate(url).then(() => true).catch(() => false)
          if (ok) return
        }
        break
      }
    }
    await self.clients.openWindow(url)
  })())
})
