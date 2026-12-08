/**
 * Frase do selo de entrega dos cartões do Mercado. Uma função só para o
 * cartão de casa (ProdutoCard) e o de outra feirinha (CartaoFederado), para
 * os dois dizerem a mesma coisa com as mesmas palavras.
 */
export interface MetodosDeEntrega {
  /** Despacho por transportadora (D117: pela conta do Melhor Envio de quem vende). */
  correios: boolean
  local: boolean
  retirada: boolean
  /** A cidade de quem navega é conhecida e a área atendida foi conferida. */
  confirmada: boolean
}

export function fraseDoSeloDeEntrega(m: MetodosDeEntrega): string {
  const partes: string[] = []
  if (m.correios) partes.push('Envio por transportadora')
  if (m.local) partes.push(partes.length ? 'entrega' : 'Entrega')
  if (m.retirada) partes.push(partes.length ? 'retirada no local' : 'Retirada no local')
  // Sem nenhum método: "a combinar" só é honesto enquanto NÃO se sabe a cidade
  // do comprador. Sabendo, e nada cobrindo, é porque o vendedor não atende a
  // região — retirada no local vale só onde a entrega local vale, e prometer
  // "combinar" levaria a um carrinho que o checkout recusa.
  if (partes.length === 0) {
    return m.confirmada ? 'Vendedor não atende sua cidade' : 'Retirada / entrega a combinar com o vendedor'
  }
  const ultima = partes.pop() as string
  return partes.length ? `${partes.join(', ')} ou ${ultima}` : ultima
}
