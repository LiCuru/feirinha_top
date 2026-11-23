/**
 * Quantidade de um item de pedido, do jeito que se lê na sacola.
 *
 * `quantidade` é o número de EMBALAGENS compradas; o tamanho de cada uma vem
 * em `quantidade_por_unidade` + `unidade` (500 + "g"). Juntar só `quantidade`
 * com `unidade` dava "1 g" para um pacote de 500 g (2026-11-21).
 *
 *   1 pacote de 500 g            → "1 × 500 g"
 *   2 de 0,5 kg, rótulo "saco"   → "2 × saco (0,5 kg)"
 *   sem tamanho (dado antigo)    → "1"
 */
export interface ItemQuantidade {
  quantidade: number
  unidade?: string | null
  quantidade_por_unidade?: number | null
  rotulo?: string | null
}

export function formatQuantidadeItem(it: ItemQuantidade): string {
  const por = it.quantidade_por_unidade
  const tamanho = it.unidade && por != null && por > 0
    ? `${por.toLocaleString('pt-BR', { maximumFractionDigits: 4 })} ${it.unidade}`
    : null
  const rotulo = (it.rotulo ?? '').trim()
  if (rotulo && tamanho) return `${it.quantidade} × ${rotulo} (${tamanho})`
  if (rotulo) return `${it.quantidade} × ${rotulo}`
  if (tamanho) return `${it.quantidade} × ${tamanho}`
  return String(it.quantidade)
}
