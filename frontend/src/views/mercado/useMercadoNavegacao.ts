// Modo (comprar/vender), abas, botão Voltar, arrastar entre abas,
// links diretos (avisos) e a carga inicial da tela.
//
// Parte da tela do Mercado (src/views/Mercado.vue). Quem junta as partes é o
// useMercado.ts; as seções da tela leem tudo pelo useMercadoCtx().

import { nextTick, ref, watch, computed, onMounted, onBeforeUnmount } from 'vue'
import { api } from '../../utils/api'
import { useVoltarAoTopoDoFeed } from '../../utils/voltarAoTopoDoFeed'
import { abrirNaLente } from '../../utils/lente'
import { grupoContexto } from '../../stores/GrupoContexto'
import { podeVer } from '../../stores/GrupoPermissoes'
import { useSubTabSwipe } from '../../utils/useSubTabSwipe'
import { persistRef } from '../../utils/persistState'
import type {
  MercadoTab,
} from './tipos'
import type { MercadoBase } from './useMercadoBase'
import type { MercadoVitrine } from './useMercadoVitrine'
import type { MercadoCarrinho } from './useMercadoCarrinho'
import { abreEmVendas } from './useMercadoCompras'
import type { MercadoCompras } from './useMercadoCompras'
import type { MercadoVendas } from './useMercadoVendas'
import type { MercadoEntregas } from './useMercadoEntregas'
import type { MercadoAnuncios } from './useMercadoAnuncios'
import { appScrollEl } from './useMercadoBase'

/**
 * Dispatcher for the Comprar sub-tab — fetches the orders list whenever the
 * user switches to "Minhas compras" so the data is fresh, otherwise just
 * flips the view. Keeps the click/load contract the old buttons had.
 */
// ── Scroll memory for the Feirinha shelf ────────────────────────────────────
// The tabs swap the rendered branch inside the shared #app-scroll container, so
// coming back to Feirinha inherits whatever offset the other tab left behind —
// in practice the top. Remember where the shelf was and put it back, so a
// detour into Compras or the Vender side doesn't cost the user their place.
//
// Mirrored into sessionStorage, not just held in memory: swiping sideways to
// Nossas Finanças is a ROUTE change (TopMenu's gesture), which unmounts Mercado
// entirely — an in-memory offset dies with the component, so the shelf came
// back at the top. The stored copy survives that round trip.
export const SCROLL_FEIRINHA_KEY = 'mercado:scrollFeirinha'

export function lerScrollFeirinha(): number {
  try {
    const raw = sessionStorage.getItem(SCROLL_FEIRINHA_KEY)
    const n = raw ? Number(raw) : 0
    return Number.isFinite(n) && n > 0 ? n : 0
  } catch { return 0 }
}
export const DEFAULT_TAB: MercadoTab = { modo: 'comprar', comprarView: 'produtos', venderView: 'vendas' }
export function sameTab(a: MercadoTab | undefined | null, b: MercadoTab): boolean {
  return !!a && a.modo === b.modo && a.comprarView === b.comprarView && a.venderView === b.venderView
}

export function useMercadoNavegacao(parteBase: MercadoBase, parteVitrine: MercadoVitrine, parteCarrinho: MercadoCarrinho, parteCompras: MercadoCompras, parteVendas: MercadoVendas, parteEntregas: MercadoEntregas, parteAnuncios: MercadoAnuncios) {
  const {
    cartStore, comprarView, loadProdutos, modo, onScroll, pixConfigurado, route, router, venderView,
  } = parteBase
  const {
    aguardarProdutos, restaurarProdutoVisivel,
  } = parteVitrine
  const {
    carregarModoPagamento, irMinhasCompras, loadMeusGruposCompra, loadMinhasCompras, pararPixAutomatico,
  } = parteCarrinho
  const {
    carregarProvenancia, handleDeepLink, irAprovarAnuncios, irMeusAnuncios, irMinhasVendas, loadCpf,
    loadEnderecos, loadWhatsapps, restaurarLotesAbertos, showGrupoVendedorOnboarding, showNovoModal,
    showVendedorOnboarding,
  } = parteCompras
  const {
    irEntregas,
  } = parteVendas
  const {
    irHistoricoEntregas,
  } = parteEntregas
  const {
    showVincularModal,
  } = parteAnuncios

  let scrollFeirinha = lerScrollFeirinha()

  function guardarScrollFeirinha() {
    // Guarded on the *current* view, so calling this before a switch only records
    // an offset that actually belongs to the shelf.
    if (modo.value === 'comprar' && comprarView.value === 'produtos') {
      scrollFeirinha = appScrollEl()?.scrollTop ?? 0
      try { sessionStorage.setItem(SCROLL_FEIRINHA_KEY, String(scrollFeirinha)) } catch { /* non-fatal */ }
    }
  }

  async function restaurarScrollFeirinha() {
    // Only meaningful on the shelf itself. The tab handlers call this straight
    // after selecting it; on mount it keeps us from scrolling some other sub-view
    // to the shelf's offset.
    if (modo.value !== 'comprar' || comprarView.value !== 'produtos') return
    const alvo = scrollFeirinha
    if (alvo <= 0) return
    await aguardarProdutos()
    if (modo.value !== 'comprar' || comprarView.value !== 'produtos') return
    // Poll until the container can actually hold the offset: the branch has to
    // render and its cards have to lay out (images decoding change heights)
    // before the scroll height is big enough to accept it. Assigning too early
    // silently clamps to the bottom of a half-built list.
    for (let tentativa = 0; tentativa < 20; tentativa++) {
      await nextTick()
      const el = appScrollEl()
      if (el && el.scrollHeight - el.clientHeight >= alvo) {
        el.scrollTop = alvo
        return
      }
      await new Promise((r) => setTimeout(r, 50))
    }
  }

  function onComprarViewChange(name: string | number) {
    const v = String(name) as 'produtos' | 'compras'
    guardarScrollFeirinha()
    if (v === 'compras') irMinhasCompras()
    else { comprarView.value = v; void loadProdutos(); void restaurarScrollFeirinha() }
    pushTabHistory()
  }
  /**
   * Toda aba, ao ser selecionada, mostra dados buscados agora — nunca o que
   * ficou de uma visita anterior (uma venda paga enquanto a pessoa estava em
   * Produtos, uma entrega dada baixa por outro membro…). Os handlers acima já
   * buscam na troca; este recarrega a aba ATUAL, para (a) o botão Comprar /
   * Vender de baixo, que pode cair numa sub-aba lembrada que não é a padrão,
   * e (b) o toque na aba que já está aberta — o n-tabs não emite update:value
   * nesse caso, então ouvimos o clique nativo na faixa.
   */
  function recarregarAbaAtual() {
    if (modo.value === 'comprar') {
      if (comprarView.value === 'compras') void loadMinhasCompras()
      else void loadProdutos()
      return
    }
    const v = venderView.value
    if (v === 'vendas') void irMinhasVendas()
    else if (v === 'aprovar') void irAprovarAnuncios()
    else if (v === 'entregas') irEntregas()
    else if (v === 'entregas-historico') irHistoricoEntregas()
    else void irMeusAnuncios()
  }
  function onSubTabClick(ev: MouseEvent) {
    const tab = (ev.target as HTMLElement | null)?.closest<HTMLElement>('.n-tabs-tab')
    if (!tab) return
    const nome = tab.dataset.name
    // Fase de captura: lemos a aba ANTES de o n-tabs trocar — senão, na troca,
    // a "atual" já seria a nova e a lista seria buscada duas vezes.
    const atual = modo.value === 'comprar' ? comprarView.value : venderView.value
    // Aba diferente: o update:value do n-tabs cuida (e busca).
    if (nome !== atual) return
    recarregarAbaAtual()
  }
  /**
   * Same shape for the Vender sub-tab. Both `irMeusAnuncios` and `irMinhasVendas`
   * already set the view and fetch their respective list, so we just dispatch.
   */
  function onVenderViewChange(name: string | number) {
    const v = String(name) as 'anuncios' | 'vendas' | 'aprovar' | 'entregas' | 'entregas-historico'
    if (v === 'vendas') irMinhasVendas()
    else if (v === 'aprovar') irAprovarAnuncios()
    else if (v === 'entregas') irEntregas()
    else if (v === 'entregas-historico') irHistoricoEntregas()
    else irMeusAnuncios()
    pushTabHistory()
  }
  function verColheitaDoGrupo(grupoId: string) {
    abrirNaLente(router, '/mercado?aba=vendas', grupoId)
  }

  // ── Modo / init ──────────────────────────────────────────────────────────────
  // ── Gate do modo Venda ──────────────────────────────────────────────────────
  // O primeiro toque em "Vender" de quem ainda não vende abre a SOLICITAÇÃO de
  // autorização (VendedorOnboarding → fila de moderação, aba Vendedores do
  // /moderacao) em vez da área de venda. Libera quem tem o cadastro APROVADO
  // (tier anunciar) ou ainda tem anúncio ou venda SUA em aberto.
  // Participar de grupo não abre mais (2026-12-27, pedido da operadora): são
  // duas autorizações separadas. O trabalho do grupo, inclusive o de quem só
  // entrega ou aprova, fica na lente dele; a lente pessoal nunca listou venda
  // nem entrega de grupo.
  // Cache positivo por sessão: aprovado uma vez, não re-checa a cada toque; o
  // negativo re-checa sempre (a aprovação pode ter saído entre um toque e outro).
  const vendaLiberada = ref(false)
  // `chegada`: a pessoa já caiu em Vender por um link ou pela aba guardada. Só
  // tira dali com a resposta clara de que ela não vende e não tem venda sua.
  async function podeEntrarVenda(chegada = false): Promise<boolean> {
    if (vendaLiberada.value) return true
    try {
      const r = await api.get('/auth/vendedor/tier')
      const anunciar = r.ok ? (await r.json())?.anunciar : null
      if (anunciar?.liberado) { vendaLiberada.value = true; return true }
      if (chegada && (typeof anunciar?.liberado !== 'boolean' || anunciar.requisitos?.aprovado_como_vendedor)) return true
      // Autorização revogada (D178): entra sempre. Quem vendeu ainda pode ter de
      // entregar, aceitar uma devolução ou reembolsar, inclusive um pedido já
      // entregue ou cancelado, que não conta como venda em aberto. Anúncio novo
      // o servidor recusa.
      if (anunciar?.solicitacao?.status === 'revogada') return true
      // Sem autorização, mas com anúncio ou venda em aberto: precisa entrar.
      return await abreEmVendas()
    } catch {
      // Rede fora: deixa entrar — anunciar continua gateado no servidor.
      return true
    }
  }

  /**
   * O grupo da lente pode entrar na área de vender? (2026-12-13, pedido da
   * operadora.) Grupo sem a venda aprovada se comporta como a pessoa sem
   * aprovação: não entra, e abre o formulário "Vender pelo grupo". Só barra
   * quando o servidor diz com todas as letras que NÃO está autorizado; sem
   * resposta (rede, servidor antigo) deixa entrar, e o servidor barra as ações.
   * O "sim" fica guardado por grupo; o "não" é perguntado de novo a cada vez,
   * porque a aprovação pode ter saído entre um toque e outro.
   */
  const grupoVendaLiberada = ref<Record<string, boolean>>({})
  async function grupoPodeEntrarVenda(grupoId: string): Promise<boolean> {
    if (grupoVendaLiberada.value[grupoId]) return true
    try {
      const r = await api.get(`/auth/grupos/${grupoId}/vendedor-autorizacao/status`)
      if (!r.ok) return true
      const st = await r.json()
      // Venda do grupo revogada: a mesma razão da pessoa (entregar, reembolsar).
      if (st?.ultima?.status === 'revogada') return true
      if (st?.autorizado === false) return false
      grupoVendaLiberada.value[grupoId] = true
      return true
    } catch { return true }
  }
  // Rede de segurança para os outros caminhos que levam a Vender (link de
  // aviso, abertura do app, Voltar do celular): chegou em Vender com um grupo
  // sem a venda aprovada, volta para Comprar e abre o formulário.
  watch([() => modo.value, () => grupoContexto.value?.id], async ([m, gid]) => {
    if (m !== 'vender' || grupoContexto.value?.consulta) return
    if (!gid) {
      // A pessoa, fora da lente: mesma regra (2026-12-27). A aba guardada da
      // visita anterior devolvia a Vender sem passar pelo botão.
      if (await podeEntrarVenda(true)) return
      if (modo.value !== 'vender' || grupoContexto.value) return
      modo.value = 'comprar'
      comprarView.value = 'produtos'
      showVendedorOnboarding.value = true
      return
    }
    if (await grupoPodeEntrarVenda(gid)) return
    if (modo.value !== 'vender' || grupoContexto.value?.id !== gid) return
    modo.value = 'comprar'
    comprarView.value = 'produtos'
    showGrupoVendedorOnboarding.value = true
  }, { immediate: true })

  function setModo(m: 'comprar' | 'vender') {
    // Sob a lente: o grupo com a venda aprovada entra; o que ainda não tem vê
    // o formulário "Vender pelo grupo" no lugar (como a pessoa sem aprovação
    // vê o "Quero vender"). Dentro de Vender, cada superfície continua
    // explicando a própria trava de permissão (GrupoAcessoPainel).
    if (m === 'vender' && grupoContexto.value) {
      const gid = grupoContexto.value.id
      void (async () => {
        if (await grupoPodeEntrarVenda(gid)) aplicarModo('vender')
        else showGrupoVendedorOnboarding.value = true
      })()
      return
    }
    if (m === 'vender') {
      void (async () => {
        if (await podeEntrarVenda()) aplicarModo('vender')
        else showVendedorOnboarding.value = true
      })()
      return
    }
    aplicarModo(m)
  }
  function aplicarModo(m: 'comprar' | 'vender') {
    guardarScrollFeirinha()
    modo.value = m
    // O botão "Vender" abre sempre em Minhas/Nossas vendas (2026-12-07, pedido
    // da operadora): é o que quem vende vem olhar, pedido novo e o que separar.
    // Antes abria na última sub-aba visitada, com Meus anúncios de padrão. A
    // volta de outra página e o Voltar do celular continuam devolvendo a
    // sub-aba em que a pessoa estava (tabMemoria / applyTab).
    if (m === 'vender') venderView.value = 'vendas'
    // Recarrega a sub-aba em que o lado abre: o que a pessoa vê ao chegar é o
    // estado de agora (em Comprar, a lembrada da última visita).
    recarregarAbaAtual()
    if (m === 'comprar' && comprarView.value === 'produtos') void restaurarScrollFeirinha()
    pushTabHistory()
  }
  let restoringTab = false
  function tabSnapshot(): MercadoTab {
    return { modo: modo.value, comprarView: comprarView.value, venderView: venderView.value }
  }

  // The history.state snapshot below survives a reload (same history entry), but
  // NOT navigating away and back — swiping left off `aprovar` hands the gesture
  // to TopMenu, which routes to /gastos, and coming back lands on a fresh entry
  // with no snapshot, dumping the user on the default tab. Mirroring the snapshot
  // into sessionStorage gives Mercado a memory that outlives the route change, so
  // returning from Nossas Finanças puts you back on the sub-view you left from.
  const tabMemoria = ref<MercadoTab>({ ...DEFAULT_TAB })
  persistRef('mercado:tab', tabMemoria)
  // Not `immediate` — the persisted value must survive setup untouched so
  // onMounted can read what the *previous* visit left behind.
  watch([modo, comprarView, venderView], () => { tabMemoria.value = tabSnapshot() })
  // Push the current (already-applied) tab state. Skips duplicates (re-selecting
  // the active tab) and never runs while restoring from a back navigation.
  function pushTabHistory() {
    if (restoringTab) return
    const snap = tabSnapshot()
    if (sameTab(history.state?.mercadoTab, snap)) return
    // `feedRolado` é o marcador do "Voltar sobe o feed" (voltarAoTopoDoFeed) e
    // vale só para a entrada dele — não acompanha a entrada da aba.
    const { feedRolado: _feedRolado, ...estado } = history.state ?? {}
    history.pushState({ ...estado, mercadoTab: snap }, '')
  }
  // Feed rolado: o Voltar do celular sobe ao topo (busca, filtros e etiquetas)
  // antes de sair ou de trocar de aba.
  useVoltarAoTopoDoFeed(() => modo.value === 'comprar' && comprarView.value === 'produtos')
  // Apply a snapshot without pushing (used by popstate). Reuses the same loaders
  // the click handlers do so the active list refreshes. No-op when already there
  // — which also makes "back to close a modal" leave the tabs untouched.
  function applyTab(snap: MercadoTab) {
    if (sameTab(snap, tabSnapshot())) return
    restoringTab = true
    try {
      // Back between tabs should feel like tapping them — same scroll memory.
      guardarScrollFeirinha()
      modo.value = snap.modo
      if (snap.modo === 'comprar') {
        if (snap.comprarView === 'compras') irMinhasCompras()
        else { comprarView.value = 'produtos'; loadProdutos(); void restaurarScrollFeirinha() }
      } else {
        if (snap.venderView === 'vendas') irMinhasVendas()
        // The aprovar queue only exists in grupo context — a stale snapshot
        // (context switched off meanwhile) falls back to anúncios. Entregas
        // and its histórico always render (locked door without grants), so they
        // restore as-is.
        else if (snap.venderView === 'aprovar' && grupoContexto.value && podeVer('produtos')) irAprovarAnuncios()
        else if (snap.venderView === 'entregas') irEntregas()
        else if (snap.venderView === 'entregas-historico') irHistoricoEntregas()
        else irMeusAnuncios()
      }
    } finally {
      restoringTab = false
    }
  }
  function onTabPopState(e: PopStateEvent) {
    // Back consumido por um modal/lote (useBackButtonClose tagueia o evento):
    // as abas não se movem — um Back fecha UMA coisa só. Sem isto, fechar o
    // "Pagar com PIX" com o Back também "voltava de tela".
    if ((e as PopStateEvent & { __backCloseHandled?: boolean }).__backCloseHandled) return
    const snap = (e.state && (e.state as { mercadoTab?: MercadoTab }).mercadoTab) || null
    // Entrada SEM snapshot = marker de popover consumido invisível ou a
    // entrada-base da rota (chegada por deep-link não empurra snapshot).
    // Aplicar DEFAULT_TAB aqui jogava o usuário de volta à prateleira; sem
    // snapshot, as abas ficam onde estão e o próximo Back segue o rumo normal.
    if (snap) applyTab(snap)
  }

  // ── Arrastar entre as sub-vistas do Mercado ────────────────────────────────
  // Mesmo motor das outras faixas (`utils/swipePager.ts`, via useSubTabSwipe);
  // a cópia local do gesto saiu em 2026-10-22. A lista depende do modo ativo e
  // espelha a ordem dos n-tab-pane da faixa teleportada — inclusive `aprovar`,
  // que é a ponta esquerda e só existe na lente de grupo. Entregas e o
  // histórico sempre existem (porta trancada sem grant), então são sempre
  // alvos; o histórico fecha a faixa.
  const subVistasDoMercado = computed<readonly string[]>(() =>
    modo.value === 'comprar'
      ? ['produtos', 'compras']
      : [
          ...(grupoContexto.value ? ['aprovar', 'anuncios', 'vendas'] : ['anuncios', 'vendas']),
          'entregas',
          'entregas-historico',
        ],
  )
  useSubTabSwipe({
    subViews: () => subVistasDoMercado.value,
    current: () => (modo.value === 'comprar' ? comprarView.value : venderView.value) as string,
    onChange: (next) => {
      if (modo.value === 'comprar') onComprarViewChange(next)
      else onVenderViewChange(next)
    },
  })

  onMounted(async () => {
    try {
      const r = await api.get('/auth/pagamento/status')
      if (r.ok) {
        const d = await r.json()
        pixConfigurado.value = d.pix_configurado ?? false
      }
    } catch { /* ignore */ }
    // Prazo do aceite automático de devoluções, escrito nas telas.
    void carregarModoPagamento()
    loadProdutos()
    loadEnderecos()
    loadWhatsapps()
    loadCpf()
    loadMeusGruposCompra()
    // Silent — feeds `produtosComprados` so the "Sua nota" widget shows up on
    // the card grid without waiting for the user to open the Compras tab.
    loadMinhasCompras()
    // Idempotent — TopMenu also hydrates the cart on login. Calling here too
    // covers landing directly on /mercado after a refresh (TopMenu's onMounted
    // runs in parallel; either path populates the store before the user can
    // click "+" on a card).
    cartStore.hydrate()
    // Scroll happens inside #app-scroll (App.vue); fall back to window if absent.
    ;(appScrollEl() ?? window).addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('popstate', onTabPopState)
    // Restore the nested tab + bottom-menu position the user was on before a
    // reload. The latest tab snapshot lives in history.state (which the browser
    // preserves for the current entry across reloads); apply it before deep-link
    // handling so an explicit ?conversa=/?produto= link still wins. Open modals
    // are restored separately by the persistRef block above.
    // history.state wins (it is the more specific "this exact entry" record);
    // the sessionStorage memory is the fallback for arriving on a fresh entry
    // after navigating away. applyTab already downgrades a stale `aprovar` to
    // `anuncios` when the grupo lens is no longer active.
    // `?aba=` states the sub-view outright (the post-login landing, the profile
    // page's sub-tab strip), so restoring the remembered tab first would fetch
    // and paint the *other* view for a frame before the deep-link corrects it.
    const savedTab = (history.state as { mercadoTab?: MercadoTab } | null)?.mercadoTab ?? tabMemoria.value
    if (savedTab && !route.query.aba) applyTab(savedTab)
    await handleDeepLink()
    // Volta de um desvio (ex.: abrir o anúncio de um item): reabre o lote que
    // estava expandido em Compras/Vendas feitas.
    restaurarLotesAbertos()
    // After the tab snapshot and any deep-link have settled, so we scroll within
    // the sub-view the user actually lands on. Returning from a provenance detour
    // is the more specific intent and wins; otherwise put the shelf back where it
    // was before the user swiped off to another route. Only one of the two ever
    // runs — both write scrollTop on the same container.
    if (!await restaurarProdutoVisivel()) void restaurarScrollFeirinha()
    // If a reload restored an open create/vincular modal, refresh its provenance
    // option lists (they were persisted for instant render; this re-fetches them).
    if (showNovoModal.value || showVincularModal.value) carregarProvenancia()
  })

  onBeforeUnmount(() => {
    pararPixAutomatico()
    // Leaving Mercado entirely (TopMenu's sideways route swipe to Nossas
    // Finanças, a bottom-menu jump, a deep link out). None of those go through
    // the tab handlers, so this is the only chance to record where the shelf was.
    guardarScrollFeirinha()
    ;(appScrollEl() ?? window).removeEventListener('scroll', onScroll)
    window.removeEventListener('popstate', onTabPopState)
    // Leave with a clean cart-modal flag. It lives in the store (shared with the
    // global CartIcon), so if we left it true on unmount the modal would silently
    // re-open the next time Mercado mounts.
    cartStore.showModal = false
  })

  return {
    onComprarViewChange, onSubTabClick, onVenderViewChange, setModo, verColheitaDoGrupo,
  }
}

export type MercadoNavegacao = ReturnType<typeof useMercadoNavegacao>
