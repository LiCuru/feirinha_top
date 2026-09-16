import { copyText, canWebShare } from './clipboard'

/**
 * Compartilhar um link do app (anúncio, vitrine da pessoa, vitrine do grupo).
 *
 * É o canal de venda que combina com o público: a vendedora manda o link no
 * grupo de WhatsApp dos clientes dela. Por isso o texto vai JUNTO do link —
 * "Tomate, R$ 8,00 por kg, de Dona Maria" — para a mensagem já dizer o que é
 * antes mesmo da prévia carregar (a prévia com foto vem do /previa/* da API,
 * via proxy; ver docs/EXPLICADOR_GERAL_DO_SISTEMA.md).
 *
 * Caminhos: folha nativa de compartilhar (celular, contexto seguro) → cópia
 * de "texto + link" para a área de transferência → devolve 'falhou' para a
 * tela mostrar o link e a pessoa copiar na mão.
 */
export type ResultadoCompartilhar = 'compartilhado' | 'copiado' | 'cancelado' | 'falhou'

export async function compartilharLink(opts: { titulo: string; texto?: string | null; url: string }): Promise<ResultadoCompartilhar> {
  const { titulo, url } = opts
  const texto = opts.texto?.trim() || null
  if (canWebShare()) {
    try {
      // Sem `text` quando não há: no Android o WhatsApp descarta a URL se o
      // campo text vier vazio em algumas versões.
      await navigator.share(texto ? { title: titulo, text: texto, url } : { title: titulo, url })
      return 'compartilhado'
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return 'cancelado'
      // Outra falha (ex.: share indisponível na prática): cai para a cópia.
    }
  }
  const ok = await copyText(texto ? `${texto}\n${url}` : url)
  return ok ? 'copiado' : 'falhou'
}

/** "R$ 8,00" — mesmo formato do ProdutoCard. */
export function precoBRL(v: number | null | undefined): string | null {
  return v == null ? null : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}
