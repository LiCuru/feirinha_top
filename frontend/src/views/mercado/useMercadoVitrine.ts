// A vitrine (aba Feirinha): busca, filtros, lotes do feed e a volta ao
// cartão depois de um desvio.
//
// Parte da tela do Mercado (src/views/Mercado.vue). Quem junta as partes é o
// useMercado.ts; as seções da tela leem tudo pelo useMercadoCtx().

import { nextTick } from 'vue'
import type {
  ProvSlide,
} from './tipos'
import type { MercadoBase } from './useMercadoBase'

export const ordenarOptions = [
  { label: 'Mais recentes', value: null },
  { label: 'Menor preço', value: 'preco_asc' },
  { label: 'Maior preço', value: 'preco_desc' },
]
// ── Return-to-card after a provenance detour ────────────────────────────────
// Opening an atividade is a full route change, so coming
// back remounts Mercado and the list starts at the top — losing whichever card
// the user was reading, which on a long shelf can be a lot of scrolling to find
// again. Remember the card and scroll it back into view on return.
//
// Keyed by produto id rather than a scroll offset on purpose: the list reflows
// as images decode and the sub-view/page may differ on return, so a raw
// scrollTop would land somewhere arbitrary. sessionStorage (not a ref) because
// the value has to outlive the component being torn down.
export const VOLTAR_PRODUTO_KEY = 'mercado:voltarParaProduto'

export function lembrarProdutoVisivel(produtoId: string | null) {
  try {
    if (produtoId) sessionStorage.setItem(VOLTAR_PRODUTO_KEY, produtoId)
  } catch { /* storage unavailable — the detour just won't restore */ }
}

export function useMercadoVitrine(parteBase: MercadoBase) {
  const {
    aplicarFiltros, loadingProdutos, router,
  } = parteBase

  // ── Comprar ──────────────────────────────────────────────────────────────────
  let buscaTimer: ReturnType<typeof setTimeout> | null = null
  function onBuscaInput() {
    if (buscaTimer) clearTimeout(buscaTimer)
    buscaTimer = setTimeout(aplicarFiltros, 300)
  }
  // Clicking a produto now navigates to its dedicated, shareable page
  // (/produto/:id) instead of opening a modal — see ProdutoDetalhe.vue.
  function verProduto(id: string) {
    router.push({ name: 'produto', params: { id } })
  }
  // One page for every tipo of atividade (produção).
  function verAtividade(id: string) {
    router.push(`/atividades/${id}`)
  }

  /**
   * Scroll the remembered card back into view. The lists load asynchronously and
   * their images shift layout as they decode, so this polls for the element
   * instead of assuming it exists by first paint, and gives up quietly rather
   * than fighting a card that never arrives (deleted listing, different filter,
   * another page of results).
   */
  /**
   * Com "Ver mais", a volta recarrega todos os lotes que estavam abertos (um
   * pedido por lote). Quem vai rolar até um card ou até a altura lembrada
   * espera essa carga terminar, em vez de procurar numa lista pela metade.
   */
  async function aguardarProdutos(): Promise<void> {
    await nextTick()
    for (let i = 0; i < 80 && loadingProdutos.value; i++) await new Promise((r) => setTimeout(r, 100))
  }
  async function restaurarProdutoVisivel(): Promise<boolean> {
    let alvo: string | null = null
    try {
      alvo = sessionStorage.getItem(VOLTAR_PRODUTO_KEY)
      if (alvo) sessionStorage.removeItem(VOLTAR_PRODUTO_KEY)
    } catch { return false }
    if (!alvo) return false
    await aguardarProdutos()

    for (let tentativa = 0; tentativa < 20; tentativa++) {
      await nextTick()
      const el = document.querySelector(`[data-produto-id="${CSS.escape(alvo)}"]`)
      if (el) {
        // `auto`, not `smooth`: this is a restore, not a gesture — the card
        // should already be there when the user looks, not glide in after.
        el.scrollIntoView({ block: 'center', behavior: 'auto' })
        return true
      }
      await new Promise((r) => setTimeout(r, 100))
    }
    return false
  }

  function verProvenancia(_kind: ProvSlide['kind'], id: string, produtoId: string | null = null) {
    lembrarProdutoVisivel(produtoId)
    verAtividade(id)
  }

  return {
    aguardarProdutos, onBuscaInput, restaurarProdutoVisivel, verProduto, verProvenancia,
  }
}

export type MercadoVitrine = ReturnType<typeof useMercadoVitrine>
