import API_BASE from '../environment/environment'

/**
 * Registra a origem de uma visita a vitrine pública (/u/:slug, /g/:slug).
 *
 * É a medição pedida em docs/POSICIONAMENTO_NO_MERCADO.md §11: de onde vem
 * quem abre a vitrine — Instagram, WhatsApp, boca a boca. O servidor
 * classifica (POST /vitrines/visita); daqui vão só as pistas que o navegador
 * tem: referrer, utm_* do link, se está logado e o anúncio marcado no link.
 *
 * Melhor-esforço e silencioso: nunca atrasa nem quebra a vitrine. Uma vez por
 * vitrine por carregamento de página; da segunda vitrine em diante, dentro da
 * mesma página (SPA), o referrer enviado é o do próprio app — document.referrer
 * não muda em navegação interna e repetiria "instagram" a cada tela.
 */
const enviadas = new Set<string>()
let primeiraDaPagina = true

export interface VisitaVitrine {
  tipo: 'usuario' | 'grupo'
  slug: string
  produtoId?: string | null
  logado: boolean
  /** route.query — de onde saem utm_source/utm_medium/utm_campaign. */
  query?: Record<string, unknown>
}

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null)

export function registrarVisitaVitrine(v: VisitaVitrine): void {
  if (typeof window === 'undefined' || !v.slug) return
  const chave = `${v.tipo}|${v.slug}`
  if (enviadas.has(chave)) return
  enviadas.add(chave)
  const referrer = primeiraDaPagina ? document.referrer : window.location.origin + '/'
  primeiraDaPagina = false
  const q = v.query ?? {}
  const body = {
    vitrine_tipo: v.tipo,
    vitrine_slug: v.slug,
    produto_id: v.produtoId ?? null,
    referrer,
    host: window.location.host,
    utm_source: str(q.utm_source),
    utm_medium: str(q.utm_medium),
    utm_campaign: str(q.utm_campaign),
    visitante_logado: v.logado,
  }
  try {
    // keepalive: sobrevive se a pessoa sair da página logo depois.
    void fetch(`${API_BASE}/vitrines/visita`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      keepalive: true,
    }).catch(() => { /* medição é melhor-esforço */ })
  } catch { /* idem */ }
}

/** Só para testes. */
export function _resetVisitaVitrine(): void {
  enviadas.clear()
  primeiraDaPagina = true
}
