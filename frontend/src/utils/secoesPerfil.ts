// A mesma chave identifica o destino, o botão do índice e o título na página.
export const titulosPerfil = {
  membros: 'Membros',
  entregas: 'Entregas',
  bloqueados: 'Bloqueados',
  'dia-do-repasse': 'Repasse',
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
