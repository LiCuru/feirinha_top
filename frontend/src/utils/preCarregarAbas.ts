/**
 * Pré-carga das abas principais (2026-11-27).
 *
 * Cada aba do menu é um pedaço de código separado, baixado só na primeira
 * visita — por isso a primeira troca de aba demorava. Depois que a tela
 * inicial está de pé, baixamos os pedaços das outras abas em segundo plano,
 * um de cada vez, nos momentos em que o navegador está à toa. O clique
 * encontra o código já no aparelho.
 *
 * Não roda com "economia de dados" ligada nem em rede 2G: ali baixar o que
 * talvez não seja usado custa mais do que ajuda. Falha de rede é ignorada —
 * a aba baixa normalmente quando for aberta.
 */
type Carregador = () => Promise<unknown>

interface Conexao { saveData?: boolean; effectiveType?: string }

export function redePermitePreCarga(nav: { connection?: Conexao } = navigator as unknown as { connection?: Conexao }): boolean {
  const c = nav.connection
  if (!c) return true
  if (c.saveData) return false
  return !/(^|-)2g$/.test(c.effectiveType ?? '')
}

function quandoOcioso(fn: () => void, espera: number) {
  const w = window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => void }
  if (typeof w.requestIdleCallback === 'function') w.requestIdleCallback(fn, { timeout: espera })
  else setTimeout(fn, Math.min(espera, 1500))
}

/** Os acessos de administração da conta (os mesmos que mostram as abas no menu). */
export interface AcessosDeAdministracao { termos: boolean; seguranca: boolean; moderacao: boolean; mensalidades: boolean }

/**
 * Abas de administração na pré-carga (2026-12-13). Elas ficavam de fora, e por
 * isso abriam mais devagar que as outras: o código só era baixado no toque.
 * Entram só as que a conta enxerga no menu, na mesma ordem dele; quem não
 * administra nada não baixa nada a mais.
 */
export function carregadoresDeAdministracao(acessos: AcessosDeAdministracao, abas: Record<keyof AcessosDeAdministracao, Carregador>): Carregador[] {
  return (['termos', 'seguranca', 'moderacao', 'mensalidades'] as const).filter((a) => acessos[a]).map((a) => abas[a])
}

let agendada = false
/** Para os testes. */
export function reiniciarPreCarga() { agendada = false }

/** Baixa os pedaços em fila, um por vez, só uma vez por abertura do app. */
export function preCarregarAbas(carregadores: Carregador[], opcoes: { inicioMs?: number } = {}): boolean {
  if (agendada || !redePermitePreCarga()) return false
  agendada = true
  const fila = [...carregadores]
  const proximo = () => {
    const carregar = fila.shift()
    if (!carregar) return
    quandoOcioso(() => { void carregar().catch(() => { /* baixa quando a aba for aberta */ }).finally(proximo) }, 4000)
  }
  // Dá tempo de a primeira tela buscar os dados dela antes de competir pela rede.
  setTimeout(proximo, opcoes.inicioMs ?? 2500)
  return true
}
