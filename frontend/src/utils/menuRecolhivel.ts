/**
 * Top menu que se recolhe ao rolar para baixo e volta ao rolar para cima
 * (App.vue). A decisão fica aqui, pura, para ser testável sem DOM.
 *
 * Regras:
 *  • perto do topo o menu está sempre visível;
 *  • só recolhe quando há conteúdo suficiente abaixo para ocupar o espaço que
 *    o menu libera — senão o scroll "acabaria" com o menu escondido e sem jeito
 *    de rolar para cima para trazê-lo de volta;
 *  • deltas menores que LIMIAR_PX não contam (jitter de toque/trackpad), mas
 *    acumulam: quem rola devagar também recolhe;
 *  • o menu só volta por gesto de quem rola. Quando o conteúdo muda de altura
 *    acima da tela (um cartão do feed que o navegador redesenha, uma foto que
 *    chega), o navegador corrige o scrollTop sozinho para a tela não pular.
 *    Essa correção para trás não é "rolar para cima" (2026-12-18: no Firefox,
 *    descendo o feed, ela trazia o menu de volta a toda hora).
 */

/** Movimento mínimo acumulado, em px, para mudar o estado do menu. */
export const LIMIAR_PX = 10
/** Até esta distância do topo o menu nunca se recolhe. */
export const ZONA_TOPO_PX = 8
/** Janela em que eventos de scroll são ignorados após uma troca de estado —
 *  recolher/mostrar muda a altura da área rolável e o navegador reajusta o
 *  scrollTop sozinho; ler isso como gesto do usuário causava oscilação. */
export const TRAVA_MS = 350

export interface EstadoScroll {
  /** scrollTop atual da área rolável. */
  top: number
  /** scrollHeight - clientHeight da área rolável. */
  max: number
  /** scrollTop na última decisão. */
  ultimoTop: number
  /** O menu está recolhido agora? */
  recolhido: boolean
  /** Altura do menu em px — o espaço que recolher libera. */
  alturaMenu: number
  /**
   * O scrollHeight mudou desde o último evento de scroll? Então um recuo do
   * scrollTop pode ser a correção do navegador, e não conta para mostrar.
   */
  conteudoMudou?: boolean
}

export type AcaoMenu = 'recolher' | 'mostrar' | null

export interface DecisaoMenu {
  /** O que fazer com o menu; `null` = nada muda. */
  acao: AcaoMenu
  /**
   * O `ultimoTop` a guardar para a próxima decisão. Segue o scroll sempre que
   * o movimento passou do limiar (mesmo sem trocar o estado) — senão a
   * referência fica presa e, por exemplo, subir 300px e descer 300px lê como
   * delta zero. Movimentos abaixo do limiar NÃO movem a referência: acumulam.
   */
  referencia: number
}

/** Decide o que fazer com o menu dado o scroll atual. */
export function decidirMenu(e: EstadoScroll): DecisaoMenu {
  // Overscroll (iOS elástico) — não é gesto sobre o conteúdo.
  if (e.top < 0 || e.top > e.max) return { acao: null, referencia: e.ultimoTop }
  if (e.top <= ZONA_TOPO_PX || e.max <= 0) return { acao: e.recolhido ? 'mostrar' : null, referencia: e.top }
  const delta = e.top - e.ultimoTop
  // Recuo junto com mudança de altura do conteúdo: correção do navegador.
  // A referência acompanha, para o recuo não somar ao próximo gesto.
  if (e.conteudoMudou && delta < 0) return { acao: null, referencia: e.top }
  if (Math.abs(delta) < LIMIAR_PX) return { acao: null, referencia: e.ultimoTop }
  if (delta > 0) {
    // Só vale recolher se o que falta rolar preenche o espaço do menu.
    const recolher = !e.recolhido && e.max - e.top > e.alturaMenu
    return { acao: recolher ? 'recolher' : null, referencia: e.top }
  }
  return { acao: e.recolhido ? 'mostrar' : null, referencia: e.top }
}

/**
 * O menu está recolhido e não chega evento de scroll: ele precisa voltar
 * sozinho? Sim quando a tela está no topo ou não há o que rolar — nesses
 * casos a pessoa não tem gesto que o traga de volta.
 */
export function deveMostrarSemGesto(top: number, max: number): boolean {
  return top <= ZONA_TOPO_PX || max <= 0
}
