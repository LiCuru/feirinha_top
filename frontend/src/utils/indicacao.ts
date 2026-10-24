/**
 * Afiliação (2026-10-23): o link de quem vende a Feirinha é `/?v=@slug`.
 * Guardamos o @ por 30 dias (localStorage, como a lente) e o mandamos no
 * cadastro da conta (e-mail ou Google) e na criação de grupo como
 * `indicacao_slug`; o servidor grava quem indicou (a PRIMEIRA indicação
 * vale) e, a cada mensalidade paga, o quinhão de quem indicou sai pelo split
 * do grupo da Feirinha. Regras no docs/CONTRATO_AFILIACAO.md.
 */
const CHAVE = 'indicacao'
export const INDICACAO_JANELA_MS = 30 * 24 * 60 * 60 * 1000

/** Lê `?v=` da URL e guarda, se ainda não há indicação válida (a primeira vale). Devolve o @ vigente. */
export function guardarIndicacaoDaUrl(search: string, agora = Date.now()): string | null {
  const vigente = indicacaoSlug(agora)
  const v = new URLSearchParams(search).get('v')
  if (!v) return vigente
  const slug = v.trim().replace(/^@/, '').toLowerCase()
  if (!slug || slug.length > 100 || !/^[a-z0-9._-]+$/.test(slug)) return vigente
  if (vigente) return vigente
  try { localStorage.setItem(CHAVE, JSON.stringify({ slug, em: agora })) } catch { /* sem storage: só não lembra */ }
  return slug
}

/** O @ de quem indicou, se dentro da janela; fora dela apaga e devolve null. */
export function indicacaoSlug(agora = Date.now()): string | null {
  try {
    const raw = localStorage.getItem(CHAVE)
    if (!raw) return null
    const dados = JSON.parse(raw) as { slug?: unknown; em?: unknown }
    if (typeof dados.slug !== 'string' || typeof dados.em !== 'number') return null
    if (agora - dados.em > INDICACAO_JANELA_MS) { localStorage.removeItem(CHAVE); return null }
    return dados.slug
  } catch { return null }
}

export function limparIndicacao(): void {
  try { localStorage.removeItem(CHAVE) } catch { /* nada */ }
}
