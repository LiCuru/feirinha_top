// A aba Entregas: fila de entregas pendentes, histórico e a entrega
// não realizada.
//
// Parte da tela do Mercado (src/views/Mercado.vue). Quem junta as partes é o
// useMercado.ts; as seções da tela leem tudo pelo useMercadoCtx().

import { ref, computed, watch } from 'vue'
import { api } from '../../utils/api'
import { grupoContexto } from '../../stores/GrupoContexto'
import { permissoesProntas, podeVer, type NivelAcesso, acessoDe, ENTREGA_FUNCIONALIDADES, podeEntregar } from '../../stores/GrupoPermissoes'
import { useBackButtonClose } from '../../utils/backButtonClose'
import type {
  EntregaFeita, EntregaPendente, EntregadorResumo, MotivoNaoEntregue, Produto,
} from './tipos'
import type { MercadoBase } from './useMercadoBase'
import type { MercadoCompras } from './useMercadoCompras'
import type { MercadoVendas } from './useMercadoVendas'
import { ENTREGA_FUNCS, RASTREIO_RE } from './useMercadoVendas'

export const ENTREGA_METODO_LABEL: Record<string, string> = {
  local: 'Delivery', correios: 'Despacho', retirada: 'Retirada',
}
export const ENTREGA_METODO_ICONE: Record<string, string> = { local: '🛵', correios: '📦', retirada: '🏠' }
export function metodoLabel(m: string | null): string { return m ? (ENTREGA_METODO_LABEL[m] ?? m) : '—' }
export function metodoIcone(m: string | null): string { return m ? (ENTREGA_METODO_ICONE[m] ?? '') : '' }
/** Per-order gate for the "Registrar entrega" button: the grant of THAT method. */
export function podeEntregarMetodo(metodo: string | null): boolean {
  if (!grupoContexto.value) return true
  if (acessoDe('produtos') === 'gerenciar') return true
  const f = metodo === 'local' || metodo === 'correios' || metodo === 'retirada'
    ? ENTREGA_FUNCIONALIDADES[metodo]
    : null
  return f ? podeEntregar(f) : false
}
/** O dinheiro que a entrega movimenta (cabeçalho da gaveta): frete do
 *  Delivery a repassar; nos Correios, o que foi pago no balcão (do bolso ou
 *  do caixa); retirada e postagem sem valor informado: nada. */
export function valorDaEntrega(e: EntregaFeita): number | null {
  if (e.frete_metodo === 'local') return e.frete_valor
  if (e.frete_metodo === 'correios') return e.frete_custo_real
  return null
}
/**
 * Postagem digitada (rastreio, valor e recibo do balcão): desde a D117
 * (2026-12-05) só para pedido ANTIGO, cotado antes da etiqueta obrigatória, ou
 * compra em nome de grupo — o servidor diz qual em `balcao`.
 */
export function precisaDadosDoBalcao(e: EntregaPendente | null | undefined): boolean {
  return e?.frete_metodo === 'correios' && !e.etiqueta && e.balcao === true
}
/** Despacho que só fecha com a etiqueta do Melhor Envio, e ela ainda não foi gerada. */
export function precisaEtiqueta(e: EntregaPendente | null | undefined): boolean {
  return e?.frete_metodo === 'correios' && !e.etiqueta && e.balcao !== true
}

export function useMercadoEntregas(parteBase: MercadoBase, parteCompras: MercadoCompras, parteVendas: MercadoVendas) {
  const {
    message, venderView,
  } = parteBase
  const {
    entregasHistorico, histFiltro, histFromDate, histMetodoFiltro, histPreset, histToDate,
    historicoPeriodo, historicoPorMetodo, pendentesAprovacao,
  } = parteCompras
  const {
    entregas, loadEntregas,
  } = parteVendas

  const aprovandoId = ref<string | null>(null)
  const entregasFiltro = ref<'local' | 'correios' | 'retirada' | null>(null)
  const loadingHistoricoEntregas = ref(false)

  // Content gate for the Entregas tab — mirrors the server gate on
  // GET /auth/compras/entregas: personal context = own sales, always in; grupo
  // lens needs `entregar` on at least one method or `produtos / gerenciar` (who
  // can already mark delivered). The TAB itself is always rendered (lens rule:
  // every door visible); this decides queue vs. locked-door panel.
  /** Under the lens with no grant on produtos (e.g. an entregador): label it. */
  const semAcessoProdutos = computed(() => !!grupoContexto.value && permissoesProntas.value && !podeVer('produtos'))
  // Compras do grupo (modo Comprar sob a lente): só com compras/visualizar.
  const semAcessoCompras = computed(() => !!grupoContexto.value && permissoesProntas.value && !podeVer('compras'))
  /**
   * Level for the Entregas access badge: the best of the three method grants
   * (`produtos / gerenciar` counts as gerenciar, as on the server). Personal
   * context → null → no badge.
   */
  const nivelEntregas = computed<NivelAcesso>(() => {
    if (!grupoContexto.value) return null
    if (acessoDe('produtos') === 'gerenciar') return 'gerenciar'
    const niveis = ENTREGA_FUNCS.map((f) => acessoDe(f))
    return niveis.includes('gerenciar') ? 'gerenciar' : niveis.includes('visualizar') ? 'visualizar' : null
  })
  // The histórico tab ("who delivered what + payouts") needs `gerenciar` on some
  // delivery method — same rule as GET /auth/compras/entregas/historico.
  const podeGerenciarEntregas = computed(() => {
    if (!grupoContexto.value) return true
    if (acessoDe('produtos') === 'gerenciar') return true
    return ENTREGA_FUNCS.some((f) => acessoDe(f) === 'gerenciar')
  })
  /** Under the lens, grants known, and no `gerenciar` on any method: the locked door. */
  const semAcessoHistoricoEntregas = computed(() => !!grupoContexto.value && permissoesProntas.value && !podeGerenciarEntregas.value)

  const entregasFilterOptions = computed(() => ([
    { label: 'Todas', value: null as 'local' | 'correios' | 'retirada' | null, count: entregas.value.length },
    { label: 'Retirada', value: 'retirada' as const, count: entregas.value.filter((e) => e.frete_metodo === 'retirada').length },
    { label: 'Despacho', value: 'correios' as const, count: entregas.value.filter((e) => e.frete_metodo === 'correios').length },
    { label: 'Delivery', value: 'local' as const, count: entregas.value.filter((e) => e.frete_metodo === 'local').length },
  ]))
  const entregasFiltradas = computed(() =>
    entregasFiltro.value ? entregas.value.filter((e) => e.frete_metodo === entregasFiltro.value) : entregas.value,
  )
  const histFilterOptions = computed(() => ([
    { label: 'Todos os tipos de entrega', value: null as 'local' | 'correios' | 'retirada' | null, count: historicoPeriodo.value.length },
    { label: 'Retirada', value: 'retirada' as const, count: historicoPeriodo.value.filter((e) => e.frete_metodo === 'retirada').length },
    { label: 'Despacho', value: 'correios' as const, count: historicoPeriodo.value.filter((e) => e.frete_metodo === 'correios').length },
    { label: 'Delivery', value: 'local' as const, count: historicoPeriodo.value.filter((e) => e.frete_metodo === 'local').length },
  ]))
  // Só conta postagens com resposta (venda de grupo pelos Correios); sem
  // nenhuma no recorte a fileira de chips nem aparece.
  const pagoPorFilterOptions = computed(() => {
    const base = histMetodoFiltro.value ? historicoPeriodo.value.filter((e) => e.frete_metodo === histMetodoFiltro.value) : historicoPeriodo.value
    const bolso = base.filter((e) => e.frete_custo_pago_por === 'membro').length
    const grupo = base.filter((e) => e.frete_custo_pago_por === 'grupo').length
    if (bolso + grupo === 0) return [] as Array<{ label: string; value: 'membro' | 'grupo' | null; count: number }>
    return [
      { label: 'Todos os tipos de pagamento', value: null, count: base.length },
      { label: 'Postagem do bolso', value: 'membro' as const, count: bolso },
      { label: 'Postagem com dinheiro do grupo', value: 'grupo' as const, count: grupo },
    ]
  })
  // Recalculado do recorte período+método (mesma regra do servidor: só o frete
  // das entregas na cidade vira repasse), para os números do resumo baterem com
  // a lista que está na tela. Chave 'sistema' agrupa baixas sem ator.
  const entregadoresResumo = computed<EntregadorResumo[]>(() => {
    const por = new Map<string, EntregadorResumo>()
    for (const e of historicoPorMetodo.value) {
      const chave = e.entregador?.id ?? 'sistema'
      const r = por.get(chave) ?? {
        chave, entregador: e.entregador, total: 0,
        por_metodo: { local: 0, correios: 0, retirada: 0 }, a_receber: 0,
      }
      r.total += 1
      if (e.frete_metodo) r.por_metodo[e.frete_metodo] = (r.por_metodo[e.frete_metodo] ?? 0) + 1
      if (e.frete_metodo === 'local') r.a_receber = Math.round((r.a_receber + (e.frete_valor ?? 0)) * 100) / 100
      // Postagem paga do bolso: o grupo deve a quem postou o que foi pago no balcão.
      if (e.frete_metodo === 'correios' && e.frete_custo_pago_por === 'membro') r.a_receber = Math.round((r.a_receber + (e.frete_custo_real ?? 0)) * 100) / 100
      por.set(chave, r)
    }
    return [...por.values()].sort((a, b) => b.total - a.total)
  })
  // O recorte completo é período + método (+ quem pagou a postagem); o
  // entregador não filtra mais — cada um tem o próprio card com as entregas
  // dentro (2026-10-27).
  const historicoFiltrado = computed(() => historicoPorMetodo.value)
  // O frete que vira repasse dentro do recorte completo (período + método):
  // o frete do Delivery e o reembolso da postagem paga do bolso
  // (mesma regra do servidor em Repasses do grupo).
  const histTotalAReceber = computed(() =>
    Math.round(historicoFiltrado.value.reduce(
      (s, e) => s + (e.frete_metodo === 'local' ? (e.frete_valor ?? 0) : 0)
        + (e.frete_metodo === 'correios' && e.frete_custo_pago_por === 'membro' ? (e.frete_custo_real ?? 0) : 0), 0,
    ) * 100) / 100,
  )
  // O outro lado do frete: o que foi PAGO nos Correios ao postar dentro do
  // mesmo recorte (frete_custo_real, informado na baixa — não o frete cobrado
  // do comprador). Não é repasse a ninguém — é dinheiro que saiu para os
  // Correios —, por isso soma separado do `histTotalAReceber`.
  const histTotalCorreios = computed(() =>
    Math.round(historicoFiltrado.value.reduce(
      (s, e) => s + (e.frete_metodo === 'correios' ? (e.frete_custo_real ?? 0) : 0), 0,
    ) * 100) / 100,
  )
  // undefined = nada carregado; null = histórico inteiro; número = início do carregado.
  let histDesdeCarregado: number | null | undefined = undefined
  watch(histFromDate, (novo) => {
    if (histDesdeCarregado === undefined || histDesdeCarregado === null) return
    if (novo == null || novo < histDesdeCarregado) void loadHistoricoEntregas()
  })
  async function loadHistoricoEntregas() {
    loadingHistoricoEntregas.value = true
    try {
      // Carga por período, como em Compras e Vendas feitas: só as entregas
      // feitas a partir do início do período escolhido.
      const desde = histFromDate.value
      const r = await api.get(`/auth/compras/entregas/historico${desde != null ? `?desde=${encodeURIComponent(new Date(desde).toISOString())}` : ''}`)
      if (r.ok) {
        const data = await r.json()
        entregasHistorico.value = Array.isArray(data?.entregas) ? data.entregas : []
        const maisAntigas = Number(data?.mais_antigas) || 0
        histDesdeCarregado = desde
        // Mesma regra de Vendas feitas: o recorte default de 7 dias não pode
        // abrir a aba num vazio quando o histórico existe mas é mais antigo
        // (inclusive quando o mais antigo ficou no servidor: o período passa a
        // "Tudo" e o watch abaixo busca o resto).
        if (!histFiltro.tocado() && (entregasHistorico.value.length > 0 || maisAntigas > 0) && historicoPeriodo.value.length === 0) {
          histPreset.value = 'all'
          histFromDate.value = null
          histToDate.value = null
        }
      } else {
        entregasHistorico.value = []
        const body = await r.json().catch(() => ({}))
        message.error(body?.error ?? 'Não foi possível carregar o histórico de entregas')
      }
    } catch { message.error('Erro de conexão') }
    finally { loadingHistoricoEntregas.value = false }
  }
  function irHistoricoEntregas() {
    venderView.value = 'entregas-historico'
    // No `gerenciar` under the lens: the pane shows the locked-door panel, and
    // the fetch would only 403 into an error toast.
    if (semAcessoHistoricoEntregas.value) { entregasHistorico.value = []; return }
    void loadHistoricoEntregas()
  }

  // Checkout de uma entrega — mesma forma dos outros confirms do view: ref
  // nullable + bridge booleana para o Back do celular fechar o modal.
  const entregaToCheckout = ref<EntregaPendente | null>(null)
  const checkoutPendente = ref<string | null>(null)
  const entregaCheckoutOpen = computed<boolean>({
    get: () => entregaToCheckout.value !== null,
    set: (v) => { if (!v) entregaToCheckout.value = null },
  })
  useBackButtonClose(entregaCheckoutOpen)
  // Código de rastreio, valor pago no balcão e (via FreteComprovanteBotao) o
  // recibo — os três obrigatórios na baixa correios; o servidor recusa sem.
  const rastreioCheckout = ref('')
  const rastreioCheckoutOk = computed(() => RASTREIO_RE.test(rastreioCheckout.value.trim()))
  const custoCorreiosCheckout = ref<number | null>(null)
  // Venda de grupo pelos Correios: quem pagou a postagem (obrigatório sob a lente).
  const custoPagoPorCheckout = ref<'membro' | 'grupo' | null>(null)
  function pedirCheckout(e: EntregaPendente) {
    if (!podeEntregarMetodo(e.frete_metodo) || checkoutPendente.value) return
    if (precisaEtiqueta(e)) {
      message.warning('Gere a etiqueta pelo Melhor Envio antes de registrar o despacho deste pedido.')
      return
    }
    rastreioCheckout.value = ''
    custoCorreiosCheckout.value = null
    custoPagoPorCheckout.value = null
    entregaToCheckout.value = e
  }
  const entregaNaoFeita = ref<EntregaPendente | null>(null)
  const naoEntregueMotivo = ref<MotivoNaoEntregue | null>(null)
  const naoEntregueNota = ref('')
  const naoEntregueEnviando = ref(false)
  const naoEntregueOpen = computed<boolean>({
    get: () => entregaNaoFeita.value !== null,
    set: (v) => { if (!v) entregaNaoFeita.value = null },
  })
  useBackButtonClose(naoEntregueOpen)
  // As opções fazem sentido para o tipo de entrega do pedido.
  const motivosNaoEntregue = computed<Array<{ value: MotivoNaoEntregue; label: string }>>(() => {
    const metodo = entregaNaoFeita.value?.frete_metodo
    if (metodo === 'retirada') return [
      { value: 'nao_retirou', label: 'Quem comprou não veio buscar' },
      { value: 'remarcar', label: 'Quem comprou pediu para remarcar' },
      { value: 'outro', label: 'Outro motivo' },
    ]
    if (metodo === 'correios') return [
      { value: 'nao_postado', label: 'Não consegui postar nos Correios' },
      { value: 'outro', label: 'Outro motivo' },
    ]
    return [
      { value: 'ausente', label: 'Não tinha ninguém para receber' },
      { value: 'endereco_nao_encontrado', label: 'Não encontrei o endereço' },
      { value: 'recusou', label: 'A pessoa recusou o pedido' },
      { value: 'remarcar', label: 'Quem comprou pediu para remarcar' },
      { value: 'outro', label: 'Outro motivo' },
    ]
  })
  function pedirNaoEntregue(e: EntregaPendente) {
    if (!podeEntregarMetodo(e.frete_metodo) || naoEntregueEnviando.value) return
    naoEntregueMotivo.value = null
    naoEntregueNota.value = ''
    entregaNaoFeita.value = e
  }
  async function confirmarNaoEntregue() {
    const e = entregaNaoFeita.value
    const motivo = naoEntregueMotivo.value
    if (!e || !motivo || naoEntregueEnviando.value) return
    if (motivo === 'outro' && !naoEntregueNota.value.trim()) return
    naoEntregueEnviando.value = true
    try {
      const r = await api.post(`/auth/compras/${e.id}/entrega-nao-realizada`, { motivo, nota: naoEntregueNota.value.trim() || null })
      if (r.ok) {
        // O servidor descarta o mesmo toque repetido em poucos segundos
        // (`registrado: false`): a tela diz a verdade em vez de "Registrado".
        const body = await r.json().catch(() => ({}))
        if (body?.registrado === false) message.info('Essa tentativa acabou de ser registrada. Para registrar outra, espere alguns segundos.')
        else message.success('Registrado. Quem comprou foi avisado.')
        entregaNaoFeita.value = null
        // Recarrega a fila: o card passa a mostrar a tentativa.
        await loadEntregas()
      } else {
        const body = await r.json().catch(() => ({}))
        message.error(body?.error ?? 'Não foi possível registrar')
      }
    } catch { message.error('Erro de conexão') }
    finally { naoEntregueEnviando.value = false }
  }
  async function confirmarCheckout() {
    const e = entregaToCheckout.value
    if (!e || checkoutPendente.value) return
    if (precisaDadosDoBalcao(e) && (!rastreioCheckoutOk.value || custoCorreiosCheckout.value == null || !e.comprovante_postagem || (grupoContexto.value && !custoPagoPorCheckout.value))) return
    checkoutPendente.value = e.id
    try {
      const rastreio = rastreioCheckout.value.trim().toUpperCase()
      const r = await api.post(`/auth/compras/${e.id}/entregar`, {
        ...(rastreio ? { rastreio } : {}),
        ...(e.frete_metodo === 'correios' && custoCorreiosCheckout.value != null
          ? { frete_custo_real: custoCorreiosCheckout.value }
          : {}),
        ...(e.frete_metodo === 'correios' && grupoContexto.value && custoPagoPorCheckout.value
          ? { frete_custo_pago_por: custoPagoPorCheckout.value }
          : {}),
      })
      if (r.ok) {
        message.success('Entrega confirmada')
        // Remove localmente — o contador do topo acompanha sem refetch.
        entregas.value = entregas.value.filter((x) => x.id !== e.id)
      } else {
        const body = await r.json().catch(() => ({}))
        message.error(body?.error ?? 'Não foi possível confirmar a entrega')
      }
    } catch { message.error('Erro de conexão') }
    finally { checkoutPendente.value = null; entregaToCheckout.value = null }
  }

  // Approval is a one-way, group-visible act (it publishes the listing to the
  // marketplace under the grupo's name), so it goes through a confirmation the
  // same way pausing and removing do. Nullable ref bridged to a boolean so the
  // mobile/system back button closes the dialog instead of leaving Mercado.
  const anuncioToAprovar = ref<Produto | null>(null)
  const anuncioAprovarOpen = computed<boolean>({
    get: () => anuncioToAprovar.value !== null,
    set: (v) => { if (!v) anuncioToAprovar.value = null },
  })
  useBackButtonClose(anuncioAprovarOpen)
  function confirmarAprovar(p: Produto) { anuncioToAprovar.value = p }
  async function doAprovarConfirmed() {
    const p = anuncioToAprovar.value
    anuncioToAprovar.value = null
    if (p) await aprovarAnuncio(p)
  }

  async function aprovarAnuncio(p: Produto) {
    aprovandoId.value = p.id
    try {
      const r = await api.post(`/auth/produtos/${p.id}/aprovar`, {})
      if (r.ok) {
        pendentesAprovacao.value = pendentesAprovacao.value.filter((x) => x.id !== p.id)
        message.success('Anúncio aprovado — já aparece em Anúncios do grupo e no mercado')
      } else {
        const body = await r.json().catch(() => ({}))
        message.error(body?.error ?? 'Não foi possível aprovar o anúncio')
      }
    } catch {
      message.error('Erro de conexão')
    } finally {
      aprovandoId.value = null
    }
  }

  return {
    anuncioToAprovar, aprovandoId, checkoutPendente, confirmarAprovar, confirmarCheckout,
    confirmarNaoEntregue, custoCorreiosCheckout, custoPagoPorCheckout, doAprovarConfirmed,
    entregaCheckoutOpen, entregaNaoFeita, entregaToCheckout, entregadoresResumo, entregasFilterOptions,
    entregasFiltradas, entregasFiltro, histFilterOptions, histTotalAReceber, histTotalCorreios,
    historicoFiltrado, irHistoricoEntregas, loadingHistoricoEntregas, motivosNaoEntregue,
    naoEntregueEnviando, naoEntregueMotivo, naoEntregueNota, naoEntregueOpen, nivelEntregas,
    pagoPorFilterOptions, pedirCheckout, pedirNaoEntregue, podeGerenciarEntregas, rastreioCheckout,
    rastreioCheckoutOk, semAcessoCompras, semAcessoHistoricoEntregas, semAcessoProdutos,
  }
}

export type MercadoEntregas = ReturnType<typeof useMercadoEntregas>
