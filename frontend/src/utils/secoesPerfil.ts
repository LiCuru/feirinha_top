// A mesma chave identifica o destino, o botão do índice e o título na página.
export const titulosPerfil = {
  membros: 'Membros',
  entregas: 'Entregas',
  bloqueados: 'Bloqueados',
  'dia-do-repasse': 'Comissão e repasse',
  fiscal: 'Cadastro fiscal',
  mensalidade: 'Mensalidade',
  financeiro: 'Pix e vendas',
  notificacoes: 'Avisos',
  senha: 'Senha',
  'duas-etapas': 'Duas etapas',
  termos: 'Termos e privacidade',
  'conta-anterior': 'Conta anterior',
  dados: 'Meus dados',
  'apagar-conta': 'Exclusão da conta',
}

export type SecaoPerfil = keyof typeof titulosPerfil

export function rolarAte(elemento: HTMLElement, block: ScrollLogicalPosition) {
  const reduzir = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  elemento.scrollIntoView({ behavior: reduzir ? 'instant' : 'smooth', block })
}

export function irParaSecao(id: string) {
  const destino = document.getElementById(id)
  if (!destino) return
  destino.focus({ preventScroll: true })
  rolarAte(destino, 'start')
}

let paradaAtual: (() => void) | null = null
const GESTOS = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const

/**
 * Para quem CHEGA à tela por um aviso ou link (2026-12-27): os blocos de cima
 * ainda estão carregando e empurram a seção depois da rolagem. Espera a seção
 * existir e, por alguns segundos, a recoloca no alto sempre que ela sair do
 * lugar. O primeiro toque, tecla ou rolagem da pessoa encerra.
 */
export function irParaSecaoAoChegar(id: string, duracaoMs = 6000) {
  paradaAtual?.()
  const fim = Date.now() + duracaoMs
  let ultimoTopo: number | null = null
  const ajustar = () => {
    if (Date.now() > fim) return parar()
    const destino = document.getElementById(id)
    if (!destino) return
    if (ultimoTopo !== null && Math.abs(destino.getBoundingClientRect().top - ultimoTopo) <= 2) return
    if (ultimoTopo === null) destino.focus({ preventScroll: true })
    destino.scrollIntoView({ behavior: 'instant', block: 'start' })
    ultimoTopo = destino.getBoundingClientRect().top
  }
  const relogio = setInterval(ajustar, 100)
  function parar() {
    clearInterval(relogio)
    for (const g of GESTOS) window.removeEventListener(g, parar, true)
    if (paradaAtual === parar) paradaAtual = null
  }
  paradaAtual = parar
  for (const g of GESTOS) window.addEventListener(g, parar, { capture: true, passive: true })
  ajustar()
}
