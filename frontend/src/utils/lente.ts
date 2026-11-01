import type { Router } from 'vue-router'
import { api } from './api'
import { grupoContexto, setGrupoContexto } from '../stores/GrupoContexto'

/**
 * Lente pedida por uma URL: `?lente=eu` (espaço pessoal) ou `?lente=<grupoId>`.
 * É o que o push e o sino carimbam no deep-link para o pedido abrir
 * no contexto certo (a lente decide o header x-grupo-contexto de TODA
 * requisição, então um pedido do grupo "não existe" na lente pessoal).
 */
export const LENTE_PESSOAL = 'eu'

export function lenteDe(grupo: { id: string } | null | undefined): string {
  return grupo?.id ?? LENTE_PESSOAL
}

export function lenteAtual(): string {
  return lenteDe(grupoContexto.value)
}

/**
 * Aplica a lente pedida. Devolve `true` se o contexto mudou.
 *  - 'eu' → lente pessoal;
 *  - id de grupo → só troca se a pessoa ainda participa dele (valida contra
 *    /auth/grupos, que também dá nome e logo). Se não participa mais (saiu,
 *    foi removida), fica como está — a tela mostra o erro normal da API em vez
 *    de prender a pessoa numa lente sem acesso.
 */
export async function aplicarLente(lente: string): Promise<boolean> {
  const atual = lenteAtual()
  if (lente === atual) return false
  if (lente === LENTE_PESSOAL) {
    setGrupoContexto(null)
    return true
  }
  try {
    const r = await api.get('/auth/grupos')
    if (!r.ok) return false
    const grupos: Array<{ id: string; nome?: string | null; logo_url?: string | null }> = await r.json()
    const g = Array.isArray(grupos) ? grupos.find((x) => x.id === lente) : undefined
    if (g) {
      setGrupoContexto({ id: g.id, nome: g.nome ?? 'Grupo', logo_url: g.logo_url ?? null })
      return true
    }
    // D79: o grupo da plataforma vale como lente de CONSULTA para quem não é membro.
    const rc = await api.get('/auth/grupos/consulta')
    const c = rc.ok ? (await rc.json())?.grupo : null
    if (!c || c.id !== lente) return false
    setGrupoContexto({ id: c.id, nome: c.nome ?? 'Grupo', logo_url: c.logo_url ?? null, consulta: true })
    return true
  } catch {
    return false
  }
}

/**
 * Abre `url` (rota interna, sem lente) NA lente `lente` — o clique do sino.
 * Mesma lente que a atual: navegação normal pelo router. Outra lente: navega
 * com `?lente=` e recarrega a página — é o router que aplica a lente antes de
 * montar a tela, e o reload garante que nada carregado na lente antiga
 * sobreviva (mesmo motivo do seletor de contexto do TopMenu).
 */
export function abrirNaLente(router: Router, url: string, lente: string): void {
  if (lente === lenteAtual()) {
    void router.push(url)
    return
  }
  const sep = url.includes('?') ? '&' : '?'
  window.location.assign(`${url}${sep}lente=${encodeURIComponent(lente)}`)
}

/**
 * D79 (2026-11-01): na lente de CONSULTA (prestação de contas do grupo da
 * plataforma) só a aba de Finanças existe — nem por link, nem pela rota em
 * que a pessoa estava ao trocar de lente. Telas do estado da conta (termos a
 * aceitar, conta em exclusão) continuam abrindo. Devolve a rota para onde
 * redirecionar, ou null se a rota pedida pode abrir.
 */
export const ROTA_DA_CONSULTA = 'gastos'
const ROTAS_DE_ESTADO_DA_CONTA = new Set(['termos', 'conta-em-exclusao'])
export function destinoNaConsulta(
  lente: { consulta?: boolean } | null | undefined,
  rota: { name?: string | symbol | null; meta?: { requiresAuth?: boolean } },
): { name: string } | null {
  if (!lente?.consulta) return null
  if (!rota.meta?.requiresAuth) return null
  const nome = typeof rota.name === 'string' ? rota.name : ''
  if (nome === ROTA_DA_CONSULTA || ROTAS_DE_ESTADO_DA_CONTA.has(nome)) return null
  return { name: ROTA_DA_CONSULTA }
}
