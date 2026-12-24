// O que todo o Mercado usa: sessão, lente do grupo, rota, as listas
// carregadas e os formatadores de texto.
//
// Parte da tela do Mercado (src/views/Mercado.vue). Quem junta as partes é o
// useMercado.ts; as seções da tela leem tudo pelo useMercadoCtx().

import { NOME_DA_FEIRINHA } from '../../utils/nomeDaFeirinha'
import { ref, computed, watch } from 'vue'
import { TAMANHO_DO_LOTE, lotesLembrados, juntarSemRepetir } from '../../utils/feedPorLotes'
import { useEconomiaDeCartoes } from '../../utils/economiaDeCartoes'
import { useMessage } from 'naive-ui'
import { useRoute, useRouter } from 'vue-router'
import { api } from '../../utils/api'
import { useAuthStore } from '../../stores/AuthStore'
import { grupoContexto } from '../../stores/GrupoContexto'
import { linkWhatsapp } from '../../utils/contatoFormat'
import { type EtiquetaDaFeira } from '../../components/FiltroEtiquetas.vue'
import { type NivelAcesso, podeAprovar, acessoDe } from '../../stores/GrupoPermissoes'
import { useCartStore } from '../../stores/CartStore'
import { useLocalizacaoComprador } from '../../stores/LocalizacaoCompradorStore'
import { storeToRefs } from 'pinia'
import type {
  Compra, CompraItem, EntregaPendente, Produto, UserRef,
} from './tipos'

// The app scrolls inside #app-scroll (App.vue), not the window — read from there.
export function appScrollEl(): HTMLElement | null {
  return document.getElementById('app-scroll')
}
// "Ver mais" (2026-12-07): a API entrega 24 anúncios por lote e a lista cresce
// para baixo, em vez de trocar de página e voltar ao topo. `lotes` é quantos
// lotes estão na tela. Fica lembrado no sessionStorage junto com a rolagem
// (SCROLL_FEIRINHA_KEY): sair para um anúncio ou outra aba e voltar remonta o
// Mercado, e sem os mesmos lotes a rolagem lembrada não teria onde cair.
export const LOTES_FEIRINHA_KEY = 'mercado:lotesFeirinha'
export const pageSize = TAMANHO_DO_LOTE
/**
 * D55 — reserva aberta = pedido de Pix manual aguardando pagamento e SEM
 * comprovante. Para quem compra ela ainda é carrinho (as linhas continuam
 * lá, e "Pagar com PIX" reabre o mesmo Pix), então não aparece como
 * pedido em Minhas Compras. `pix.chave` só vem preenchida no modo manual e
 * enquanto o pedido não foi pago.
 */
export function ehReservaAberta(c: Compra): boolean {
  return c.status === 'pending' && !!c.pix?.chave && !c.pix?.comprovante
}

// ── Helpers ────────────────────────────────────────────────────────────────
/** Identifica o grupo na confirmação da ação, sem uma faixa permanente no topo. */
export function tituloComGrupo(titulo: string): string {
  const nome = grupoContexto.value?.nome
  return nome ? `${titulo} · ${nome}` : titulo
}

export function formatBRL(v: number | null | undefined): string {
  return v == null ? '—' : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}
export function formatData(s: string): string {
  return s ? new Date(s).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }) : ''
}
/** Date + hh:mm used by the audit modal so each workflow row is fully scoped. */
export function formatDataHora(s: string | null | undefined): string {
  if (!s) return '—'
  return new Date(s).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}
export function nomeUser(u: UserRef | null): string {
  return u?.nome ?? u?.username_slug ?? 'usuário'
}
// Nome do "vendedor" de uma compra: o produtor de registro, ou o GRUPO numa
// compra grupo-branded multi-produtor (vendedor null).
/** Quem vendeu, do ponto de vista do comprador: numa venda de GRUPO é o
 *  grupo (a compra é do grupo, o reembolso é do grupo) — o produtor é um
 *  detalhe do item, não o vendedor. Só sem grupo o vendedor é a pessoa. */
export function nomeVendedorCompra(c: Compra): string {
  if (c.grupo_vendedor) return c.grupo_vendedor.nome ?? c.grupo_vendedor.username_slug ?? 'grupo'
  if (c.vendedor) return nomeUser(c.vendedor)
  return 'vendedor'
}
/** Como o pedido foi combinado: entrega local, Correios ou retirada. */
/** Tipo de entrega sem emoji, para a linha "Entrega" dos cards de Compras e Vendas. */
/** Despacho: "Correios", "Correios (PAC)" ou, na cotação pelo Melhor Envio, a
 *  transportadora e o serviço como vieram de lá (ex.: "Jadlog .Package"). */
export function rotuloDespacho(servico?: string | null): string {
  if (!servico || servico === 'estimado') return 'Correios'
  return servico === 'PAC' ? 'Correios (PAC)' : servico
}
export function entregaTipo(c: Compra): string {
  const f = c.frete
  if (!f) return ''
  if (f.metodo === 'retirada') return 'Retirada no local'
  if (f.metodo === 'correios') return rotuloDespacho(f.servico)
  return 'Delivery'
}
// Initials avatar fallback — until the marketplace endpoint embeds the seller's
// avatar URL, render the first letter of their first + last word so each seller
// is still visually distinguishable.
export function initialsFromUser(u: UserRef | null): string {
  const name = u?.nome ?? u?.username_slug ?? ''
  if (!name) return '?'
  const parts = name.trim().split(/\s+/).filter(Boolean)
  const first  = parts[0]?.[0]  ?? ''
  const second = parts[1]?.[0]  ?? ''
  return ((first + second) || first || '?').toUpperCase()
}
export function tituloPedido(c: Compra): string {
  return c.itens?.[0]?.titulo ?? 'Pedido'
}
/** Pedido de despacho por transportadora? Nele, a última etapa é "postado":
 *  o pacote foi entregue à transportadora, não a quem comprou (2026-12-13).
 *  O status gravado continua `entregue`; muda só o nome na tela. */
export function ehDespacho(c: { frete?: { metodo?: string | null } | null; frete_metodo?: string | null } | null | undefined): boolean {
  return (c?.frete?.metodo ?? c?.frete_metodo) === 'correios'
}
export function statusLabel(s: string, despacho = false): string {
  const m: Record<string, string> = {
    pending: 'aguardando pagamento', pago: 'pago', separado: 'separado',
    conferido: 'conferido', entregue: despacho ? 'postado' : 'entregue', cancelado: 'cancelado',
    reembolsado: 'reembolsado', devolucao_solicitada: 'devolução solicitada',
  }
  return m[s] ?? s
}
export function statusType(s: string): 'default' | 'warning' | 'success' | 'info' | 'error' {
  // 'sem_nota' é o chip de Vendas feitas para nota exigida e não anexada:
  // trabalho pendente, mesma cor de "aguardando".
  if (s === 'pending' || s === 'devolucao_solicitada' || s === 'sem_nota') return 'warning'
  // Terminais negativos em vermelho: o pedido não vai acontecer (cancelado)
  // ou foi desfeito com dinheiro de volta (reembolsado).
  if (s === 'cancelado' || s === 'reembolsado') return 'error'
  // Pedido andando bem (pago e cada etapa até a entrega) em verde.
  if (s === 'pago' || s === 'separado' || s === 'conferido' || s === 'entregue') return 'success'
  return 'info'
}
export const chaveEtiqueta = (nome: string) => nome.trim().replace(/\s+/g, ' ').toLowerCase()

export function useMercadoBase() {

  const message = useMessage()
  const authStore = useAuthStore()
  const route = useRoute()
  const router = useRouter()

  /** Conversa do pedido pelo WhatsApp (o chat interno saiu em 2026-10-11):
   *  o comprador abre o número de quem vende; o vendedor, o de quem comprou.
   *  O texto já diz de que pedido se trata. */
  /** Fila de entregas: abre o WhatsApp de quem comprou, com o pedido já no texto. */
  function conversarEntrega(e: EntregaPendente) {
    const numero = e.contato_whatsapp_comprador
    if (!numero?.trim()) { message.info('Este pedido não tem o WhatsApp do comprador.'); return }
    const valor = e.total != null ? ` de ${formatBRL(e.total)}` : ''
    const data = e.criado_em ? ` (${formatData(e.criado_em)})` : ''
    const texto = `Olá! Sobre a entrega do seu pedido${valor}${data} na ${NOME_DA_FEIRINHA}: `
    window.open(`${linkWhatsapp(numero)}?text=${encodeURIComponent(texto)}`, '_blank', 'noopener')
  }
  function conversarPedido(c: Compra, lado: 'vendedor' | 'comprador') {
    const numero = lado === 'vendedor' ? c.contato_whatsapp_vendedor : c.contato_whatsapp_comprador
    if (!numero?.trim()) {
      message.info(lado === 'vendedor'
        ? 'Quem vendeu não tem WhatsApp cadastrado — não há como abrir a conversa por aqui.'
        : 'Este pedido é antigo e não tem o WhatsApp do comprador.')
      return
    }
    const texto = lado === 'vendedor'
      ? `Olá! Sobre o meu pedido de ${formatBRL(c.total)} (${formatData(c.criado_em)}) na ${NOME_DA_FEIRINHA}: `
      : `Olá! Sobre o seu pedido de ${formatBRL(c.total)} (${formatData(c.criado_em)}) na ${NOME_DA_FEIRINHA}: `
    window.open(`${linkWhatsapp(numero)}?text=${encodeURIComponent(texto)}`, '_blank', 'noopener')
  }

  // Same two modes with or without the lens: under a grupo lens Compra is the
  // group's storefront (buying in the group's name) and Venda the group's shelf.
  const modo = ref<'comprar' | 'vender'>('comprar')
  const comprarView = ref<'produtos' | 'compras'>('produtos')

  // Scroll-aware sub-tabs strip. `hideTabs` collapses the Produtos / Minhas
  // compras tab strip when the user scrolls down past a small threshold, and
  // re-opens it on any upward scroll. Threshold (80px) keeps the strip visible
  // at the very top of the page so a flick at rest never flickers it. Listener
  // is attached on mount and torn down on unmount.
  const hideTabs = ref(false)
  let lastScrollY = 0
  function onScroll() {
    const y = appScrollEl()?.scrollTop ?? window.scrollY
    if (y < 80) {
      hideTabs.value = false
    } else if (y > lastScrollY) {
      hideTabs.value = true
    } else if (y < lastScrollY) {
      hideTabs.value = false
    }
    lastScrollY = y
  }
  const venderView = ref<'anuncios' | 'vendas' | 'aprovar' | 'entregas' | 'entregas-historico'>('vendas')

  /**
   * Access level to report on the Aprovar Anúncios queue.
   *
   * `aprovar` is a separate responsibility from `gerenciar` (separation of duties
   * — see GrupoAuthService.hasGrupoGrant), so this must NOT fall through to the
   * produtos level: doing that made a `produtos / gerenciar` holder without the
   * `aprovar` grant read as 'gerenciar', and the tag then rendered its
   * rotulo-gerenciar — telling them "Você pode aprovar" when the API would
   * refuse. Anyone who can reach the queue but not stamp it is read-only on it,
   * whatever their produtos level. `null` (no produtos access at all) still hides
   * the tag entirely.
   */
  const nivelAprovacao = computed<NivelAcesso>(() => {
    if (podeAprovar('produtos')) return 'gerenciar'
    return acessoDe('produtos') ? 'visualizar' : null
  })
  const pixConfigurado = ref(true)

  const busca = ref('')
  const produtos = ref<Produto[]>([])
  const loadingProdutos = ref(false)
  const produtosTotal = ref(0)
  // Anúncios que a vitrine escondeu por não alcançarem a cidade pinada — nem
  // entrega local, nem retirada (as duas valem só na área atendida), nem
  // Correios. Contado no backend antes da paginação; aqui só explica o vazio,
  // para a lista curta não parecer falta de produto.
  const produtosOcultos = ref(0)
  // Filtro por etiqueta no topo do feed (2026-11-19): os botões vêm do próprio feed.
  const etiquetasFeed = ref<EtiquetaDaFeira[]>([])
  const etiquetaFiltro = ref<string | null>(null)
  function filtrarPorEtiqueta(chave: string | null) {
    etiquetaFiltro.value = chave
    aplicarFiltros()
  }
  // Toque na etiqueta do card (2026-11-28): o card já perguntou; aqui só filtra
  // e sobe ao topo, onde o botão da etiqueta aparece marcado.
  function filtrarPelaEtiquetaDoCard(nome: string) {
    filtrarPorEtiqueta(chaveEtiqueta(nome))
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const lotes = ref((() => { try { return lotesLembrados(sessionStorage.getItem(LOTES_FEIRINHA_KEY)) } catch { return 1 } })())
  watch(lotes, (n) => { try { sessionStorage.setItem(LOTES_FEIRINHA_KEY, String(n)) } catch { /* sem storage: só não lembra */ } })
  const carregandoMais = ref(false)
  // D120: com a lista carregada e a rolagem lembrada já restaurada, o navegador
  // pode pular o desenho dos cartões fora da tela.
  const economizarCards = useEconomiaDeCartoes(loadingProdutos)
  const temMaisProdutos = computed(() => produtos.value.length < produtosTotal.value)
  // Cada recarga do começo ganha um número: resposta de recarga antiga é descartada.
  let pedidoProdutos = 0
  const precoMin = ref<number | null>(null)
  const precoMax = ref<number | null>(null)
  const ordenar = ref<string | null>(null)

  const compras = ref<Compra[]>([])

  // Cart (Phase 6) — state lives in CartStore so the TopMenu CartIcon and this
  // view share the same source of truth. `showCartModal` is destructured as a
  // ref so v-model:show + useBackButtonClose can both bind to it.
  const cartStore = useCartStore()

  // Localização "pinada" do comprador — decide quais anúncios podem prometer
  // entrega local / retirada no local (os dois só valem na área que o vendedor
  // declarou atender). Trocar a cidade recarrega a vitrine com os selos novos.
  const localizacao = useLocalizacaoComprador()
  const { showModal: showCartModal } = storeToRefs(cartStore)

  // ── Pix manual (o único modo, sem PSP) ──────────────────────────────────────
  // O Pix vai direto para a chave do vendedor/grupo, o comprador anexa o
  // comprovante (ou manda pelo WhatsApp) e o VENDEDOR dá a baixa em "Vendas
  // feitas". O servidor ainda devolve `manual` em /auth/pagamento/modo (sempre
  // true) — a ref fica só para o template não depender da ordem do fetch.
  const pagamentoManual = ref(true)
  // Cada item de "Compras/Vendas feitas" linka para a página do produto — que
  // mostra o status quando o anúncio saiu do ar (pausado/aprovação/horário).
  function verProdutoDoItem(it: CompraItem) {
    if (it.post_id) router.push({ name: 'produto', params: { id: it.post_id } })
  }
  // Navigate to the seller's public profile (`/u/:slug`). No slug → no-op so
  // grupo-sellers and legacy rows without a slug don't break the click handler.
  function goToVendedor(u: UserRef | null) {
    if (!u?.username_slug) return
    router.push({ name: 'user-profile', params: { slug: u.username_slug } })
  }
  function goToGrupo(g: { username_slug?: string | null } | null) {
    // Public grupo storefront (/g/:slug). Nothing to navigate to when the grupo
    // has no slug — older grupos may predate the slug field.
    if (!g?.username_slug) return
    router.push({ name: 'grupo-publico', params: { slug: g.username_slug } })
  }
  // Saída do carrinho para uma vitrine (vendedor/grupo): fecha o modal primeiro,
  // para `cartStore.showModal` não ficar armado e reabrir o carrinho sozinho na
  // próxima vez que o Mercado montar.
  function irParaVitrineDoCarrinho(navegar: () => void) {
    showCartModal.value = false
    navegar()
  }
  function aplicarFiltros() {
    lotes.value = 1
    loadProdutos()
  }
  function paramsDoLote(n: number): URLSearchParams {
    const params = new URLSearchParams()
    const q = busca.value.trim()
    if (q) params.set('q', q)
    if (precoMin.value != null) params.set('preco_min', String(precoMin.value))
    if (precoMax.value != null) params.set('preco_max', String(precoMax.value))
    if (ordenar.value) params.set('ordenar', ordenar.value)
    params.set('page', String(n))
    params.set('page_size', String(pageSize))
    // Localização pinada do comprador: o backend a usa para decidir se cada
    // anúncio mostra entrega local / retirada no local (só dentro da área
    // atendida pelo vendedor ou grupo). Sempre presente — loadProdutos não
    // busca sem pin.
    localizacao.aplicarParams(params)
    if (etiquetaFiltro.value) params.set('etiqueta', etiquetaFiltro.value)
    return params
  }
  /** Carrega do começo: todos os lotes que estavam abertos (um só, na primeira vez). */
  async function loadProdutos() {
    const meu = ++pedidoProdutos
    // Pin obrigatório: sem a cidade do comprador a vitrine não busca nada —
    // entrega e retirada dependem da região atendida pelo vendedor, então não
    // há como afirmar que um anúncio chega até ele. O template mostra só o
    // convite de localização nesse estado.
    if (!localizacao.temPin) {
      produtos.value = []
      produtosTotal.value = 0
      produtosOcultos.value = 0
      etiquetasFeed.value = []
      loadingProdutos.value = false
      return
    }
    loadingProdutos.value = true
    try {
      let lista: Produto[] = []
      let data: any = { items: [], total: 0 }
      let ok = true
      for (let n = 1; n <= lotes.value; n++) {
        const res = await api.get(`/auth/produtos?${paramsDoLote(n).toString()}`)
        if (meu !== pedidoProdutos) return
        ok = res.ok
        data = res.ok ? await res.json() : { items: [], total: 0 }
        if (meu !== pedidoProdutos) return
        const itens: Produto[] = data.items ?? []
        lista = juntarSemRepetir(lista, itens)
        // Há menos lotes do que da última vez (anúncios saíram, filtro mudou): para aqui.
        if (!res.ok || itens.length === 0 || lista.length >= (data.total ?? 0)) { lotes.value = n; break }
      }
      produtos.value = lista
      produtosTotal.value = Math.max(data.total ?? 0, lista.length)
      produtosOcultos.value = data.ocultos_fora_da_area ?? 0
      etiquetasFeed.value = Array.isArray(data.etiquetas) ? data.etiquetas : []
      // A chave do filtro é a do servidor (junta acento e plural): o toque no
      // card manda o nome como foi escrito, e o botão marcado é o da chave.
      if (ok && etiquetaFiltro.value && typeof data.etiqueta_chave === 'string') etiquetaFiltro.value = data.etiqueta_chave
      // A etiqueta escolhida deixou de existir no que se vê (trocou a cidade, a
      // busca, o anúncio esgotou): volta para "Todas" em vez de um feed vazio.
      if (ok && etiquetaFiltro.value && !etiquetasFeed.value.some((e) => e.chave === etiquetaFiltro.value)) {
        etiquetaFiltro.value = null
        lotes.value = 1
        void loadProdutos()
        return
      }
    } catch {
      if (meu === pedidoProdutos) { produtos.value = []; produtosTotal.value = 0; produtosOcultos.value = 0 }
    } finally { if (meu === pedidoProdutos) loadingProdutos.value = false }
  }
  /** "Ver mais": busca só o lote seguinte e junta ao fim da lista; a tela não sai do lugar. */
  async function verMaisProdutos() {
    if (carregandoMais.value || loadingProdutos.value || !temMaisProdutos.value) return
    const meu = pedidoProdutos
    carregandoMais.value = true
    try {
      const res = await api.get(`/auth/produtos?${paramsDoLote(lotes.value + 1).toString()}`)
      if (meu !== pedidoProdutos) return
      if (!res.ok) { message.error('Não foi possível carregar mais anúncios. Toque de novo.'); return }
      const data = await res.json()
      if (meu !== pedidoProdutos) return
      const itens: Produto[] = data.items ?? []
      produtos.value = juntarSemRepetir(produtos.value, itens)
      lotes.value++
      // Lote vazio: acabou (anúncios saíram desde a primeira busca). O botão some.
      produtosTotal.value = itens.length === 0 ? produtos.value.length : Math.max(data.total ?? 0, produtos.value.length)
    } catch {
      if (meu === pedidoProdutos) message.error('Não foi possível carregar mais anúncios. Toque de novo.')
    } finally { carregandoMais.value = false }
  }

  // ── Status de pedidos do modo manual (Compras E Vendas feitas) ──────────────
  // A jornada real do Pix manual é a mesma para os dois lados: aguardando
  // comprovante → comprovante enviado/recebido → pagamento confirmado. O passo
  // do meio muda de verbo conforme o lado (2026-10-11): o comprador vê
  // "comprovante enviado", o vendedor vê "comprovante recebido".
  function compraManual(c: Compra): boolean {
    return (c.pix as any)?.split?.modo === 'manual' || pagamentoManual.value
  }
  function compraStatusLabel(c: Compra, lado: 'comprador' | 'vendedor' = 'comprador'): string {
    if (compraManual(c)) {
      if (c.status === 'pending') {
        if (!c.pix?.comprovante) return 'aguardando comprovante'
        return lado === 'vendedor' ? 'comprovante recebido' : 'comprovante enviado'
      }
      if (c.status === 'pago') return 'pagamento confirmado'
    }
    return statusLabel(c.status, ehDespacho(c))
  }
  function compraStatusType(c: Compra): 'success' | 'warning' | 'error' | 'info' | 'default' {
    if (compraManual(c) && c.status === 'pending' && c.pix?.comprovante) return 'info'
    return statusType(c.status)
  }
  /** Card de Minhas Compras: sem tag azul (azul é cor de ação na tela) — o que
   *  seria azul ("comprovante enviado") sai verde. Vendas feitas mantém o azul. */
  function compraStatusTypeComprador(c: Compra): 'success' | 'warning' | 'error' | 'default' {
    const t = compraStatusType(c)
    return t === 'info' ? 'success' : t
  }

  return {
    aplicarFiltros, authStore, busca, carregandoMais, cartStore, compraManual, compraStatusLabel,
    compraStatusType, compraStatusTypeComprador, comprarView, compras, conversarEntrega, conversarPedido,
    economizarCards, etiquetaFiltro, etiquetasFeed, filtrarPelaEtiquetaDoCard, filtrarPorEtiqueta,
    goToGrupo, goToVendedor, irParaVitrineDoCarrinho, loadProdutos, loadingProdutos, localizacao, lotes,
    message, modo, nivelAprovacao, onScroll, ordenar, pagamentoManual, pixConfigurado, precoMax,
    precoMin, produtos, produtosOcultos, produtosTotal, route, router, showCartModal, temMaisProdutos,
    venderView, verMaisProdutos, verProdutoDoItem,
  }
}

export type MercadoBase = ReturnType<typeof useMercadoBase>
