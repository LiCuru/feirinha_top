// Minhas vendas: etapas do pedido, baixa do pagamento, recusa de
// comprovante, devolução recebida, reembolso, filtros e resumo do ano.
//
// Parte da tela do Mercado (src/views/Mercado.vue). Quem junta as partes é o
// useMercado.ts; as seções da tela leem tudo pelo useMercadoCtx().

import { cabecalhoDeSessao, CREDENCIAIS_DA_SESSAO } from '../../utils/sessaoNoPedido'
import { ref, computed } from 'vue'
import { api, getDeviceInfo } from '../../utils/api'
import { comprimirParaUpload } from '../../utils/imageCompression'
import { grupoContexto } from '../../stores/GrupoContexto'
import { podeGerenciar, acessoDe, podeEntregar, permissoesProntas } from '../../stores/GrupoPermissoes'
import { reembolsarComArquivo, ehTimeout } from '../../utils/comprovante'
import { confirmarArquivo } from '../../utils/confirmarArquivo'
import { useBackButtonClose } from '../../utils/backButtonClose'
import ENDERECO_DE_REDE_DA_API from '../../environment/environment'
import type {
  Compra, DevolucaoRecebida, EntregaPendente, ResumoAno,
} from './tipos'
import type { MercadoBase } from './useMercadoBase'
import type { MercadoCarrinho } from './useMercadoCarrinho'
import type { MercadoCompras } from './useMercadoCompras'
import { ehDespacho } from './useMercadoBase'
import { VENDAS_STATUS_OPTIONS, notaPendente } from './useMercadoCompras'

/**
 * Ordered workflow steps the seller can tick through. Order is the same as
 * the backend transitions (`pago → separado → conferido → entregue`),
 * which `isStepDone` / `isStepActionable` use to decide what's checked vs
 * what's the next clickable box. `key` is the *status the step represents*;
 * `action` is the verb the backend route expects.
 */
export const workflowSteps = [
  { key: 'pago' as const,       label: 'Pago',      action: null },
  { key: 'separado' as const,   label: 'Separado',  action: 'separar' as const },
  { key: 'conferido' as const,  label: 'Conferido', action: 'conferir' as const },
  { key: 'entregue' as const,   label: 'Entregue',  action: 'entregar' as const },
]
export type WorkflowKey = typeof workflowSteps[number]['key']
export type WorkflowAction = Exclude<typeof workflowSteps[number]['action'], null>

export const statusOrder: Record<string, number> = { pago: 1, separado: 2, conferido: 3, entregue: 4 }
/** True if `c` is already at this step or beyond — checks the box + disables it. */
export function isStepDone(c: Compra, step: WorkflowKey): boolean {
  return (statusOrder[c.status] ?? 0) >= (statusOrder[step] ?? 0)
}
/** True if this step is *next* and the seller can click it now. `pago` is */
/** never actionable (the PIX webhook owns it). */
export function isStepActionable(c: Compra, step: WorkflowKey): boolean {
  if (step === 'pago') return false
  // A nota fiscal (quando exigida) fica logo antes de "Separado" na fileira
  // como aviso; desde 2026-09-26 ela não trava o passo.
  const curr = statusOrder[c.status] ?? 0
  const want = statusOrder[step] ?? 0
  return want === curr + 1
}

// A pending workflow change awaiting confirmation in the modal — either a
// forward step (separar/conferir/entregar) or an undo of the current step.
export type PendingWorkflow =
  | { kind: 'forward'; compra: Compra; action: WorkflowAction; label: string }
  | { kind: 'undo'; compra: Compra; fromLabel: string; toLabel: string }

// Statuses a seller can undo. `entregue` never: it stamps the payout clock
// and the CDC window — mistakes after delivery go through devolução / "não
// recebi". `pago` undoes only for manual baixas (server enforces: a webhook
// payment belongs to the PSP).
export const STATUS_REVERTIVEL = ['pago', 'separado', 'conferido']
export function podeDesfazer(c: Compra): boolean { return STATUS_REVERTIVEL.includes(c.status) || entregaDesfazivel(c) }
/** Mesmo número do servidor (CompraEntrega.DESFAZER_ENTREGA_MINUTOS): é ele quem decide de verdade. */
export const DESFAZER_ENTREGA_MINUTOS = 30
/**
 * A entrega marcada por engano se desfaz (2026-12-26): só entrega em mãos ou
 * retirada (despacho não), e só até 30 minutos depois da marcação. As outras
 * travas (repasse pago, devolução, "não recebi", avaliação) quem confere é o
 * servidor, que recusa com o motivo.
 */
export function entregaDesfazivel(c: Compra, agora = Date.now()): boolean {
  if (c.status !== 'entregue' || ehDespacho(c)) return false
  const at = c.workflow?.entregue?.at
  if (!at) return false
  return agora - new Date(at).getTime() < DESFAZER_ENTREGA_MINUTOS * 60_000
}
/** A etapa em que o pedido estava antes de ser marcado como entregue. */
export function statusAntesDaEntrega(c: Compra): string {
  const evs = c.eventos ?? []
  for (let i = evs.length - 1; i >= 0; i--) {
    const e = evs[i]
    if (e?.acao === 'entregar' && e.de_status && STATUS_REVERTIVEL.includes(e.de_status)) return e.de_status
  }
  return 'conferido'
}
export function labelDoStatus(s: string, despacho = false): string { return s === 'pending' ? 'Aguardando pagamento' : s === 'entregue' && despacho ? 'Postado' : (workflowSteps.find((w) => w.key === s)?.label ?? s) }
export function statusAnterior(s: string): string {
  const order = ['pending', 'pago', 'separado', 'conferido', 'entregue']
  const i = order.indexOf(s)
  return i > 0 ? (order[i - 1] ?? s) : s
}
export function devolucaoRecebidaDe(c: Compra): DevolucaoRecebida | null {
  const e = (c.eventos ?? []).find((ev) => ev.acao === 'devolucao_recebida')
  return e ? { at: e.at ?? null, por: e.por ?? null, nota: e.nota ?? null, imagem_url: e.imagem_url ?? null } : null
}
/** Só pedido que chegou a ser entregue e está em devolução (ou já reembolsado por ela). */
export function podeRegistrarDevolucaoRecebida(c: Compra): boolean {
  if (!['devolucao_solicitada', 'reembolsado'].includes(c.status) && !((c.devolucao?.devolvido_valor ?? 0) > 0)) return false
  const evs = c.eventos ?? []
  return evs.some((e) => e.acao === 'entregar') && evs.some((e) => e.acao === 'solicitar_devolucao')
}
// Código de rastreio (obrigatório no correios) — só letras e números, até 30,
// a mesma regra do servidor; a validação inline evita o 400 depois do toque.
export const RASTREIO_RE = /^[A-Za-z0-9]{1,30}$/

// ── Recusar comprovante (D37) ────────────────────────────────────────────
export const RECUSA_MOTIVOS = [
  { value: 'nao_esta_no_extrato', label: 'Não está no extrato' },
  { value: 'valor_diferente', label: 'Valor diferente' },
  { value: 'favorecido_errado', label: 'Favorecido errado' },
  { value: 'ilegivel', label: 'Ilegível' },
  { value: 'outro', label: 'Outro' },
] as const
export function vendaNoFiltro(c: Compra, valor: string): boolean {
  // Vendas que JÁ têm a nota anexada (chave e/ou arquivo), em qualquer etapa.
  if (valor === 'com_nota') return !!c.nota_fiscal?.anexada
  // Vendas em que a nota é EXIGIDA e ainda não foi anexada — a fila fiscal
  // do vendedor. Mesma regra do aviso 🧾 da fileira (`notaPendente`): só
  // pedidos vivos (pago em diante); cancelado/reembolsado não devem nota.
  if (valor === 'sem_nota') return notaPendente(c)
  if (valor === 'comprovante') return c.status === 'pending' && !!c.pix?.comprovante
  if (valor === 'pending') return c.status === 'pending' && !c.pix?.comprovante
  return c.status === valor
}
export const MESES_NOME = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
export function isoDiaLocal(ts: number): string {
  const d = new Date(ts)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
// Os dois totais em dinheiro do toggle (mesmo papel do contador do
// histórico de entregas).
export const somaTotais = (lista: Compra[]) => lista.reduce((s, c) => s + (c.total ?? 0), 0)

export const ENTREGA_FUNCS = ['entrega_local', 'entrega_correios', 'entrega_retirada'] as const

export function useMercadoVendas(parteBase: MercadoBase, parteCarrinho: MercadoCarrinho, parteCompras: MercadoCompras) {
  const {
    compraManual, message, venderView,
  } = parteBase
  const {
    vendas,
  } = parteCarrinho
  const {
    devolucaoBusy, irMinhasVendas, vendaPendente, vendasFromDate, vendasModo, vendasBuscadas,
    vendasPrimeiraEm, vendasStatusFiltro, vendasToDate,
  } = parteCompras

  // ── Cancelar venda não paga (Vendas feitas) ─────────────────────────────────
  // Mesmo POST do comprador; o servidor reconhece o lado vendedor e avisa o
  // comprador com o motivo. Só aparece em 'pending' — pago já é Reembolsar.
  const vendaToCancel = ref<Compra | null>(null)
  const cancelandoVenda = ref(false)
  const vendaCancelMotivo = ref<'sem_estoque' | 'outro'>('sem_estoque')
  const vendaCancelNota = ref('')
  const vendaCancelOpen = computed<boolean>({
    get: () => vendaToCancel.value !== null,
    set: (v) => { if (!v) vendaToCancel.value = null },
  })
  useBackButtonClose(vendaCancelOpen)

  function cancelarVenda(c: Compra) {
    if (acaoVendaPendente.value) return
    vendaToCancel.value = c
  }

  async function confirmarCancelamentoVenda() {
    const c = vendaToCancel.value
    if (!c || cancelandoVenda.value) return
    cancelandoVenda.value = true
    try {
      const r = await api.post(`/auth/compras/${c.id}/cancelar`, {
        motivo: vendaCancelMotivo.value,
        nota: vendaCancelMotivo.value === 'outro' ? vendaCancelNota.value.trim() : null,
      })
      if (r.ok) {
        message.success('Pedido cancelado — estoque liberado')
        vendaToCancel.value = null
        vendaCancelMotivo.value = 'sem_estoque'
        vendaCancelNota.value = ''
        await irMinhasVendas()
      } else {
        const body = await r.json().catch(() => ({}))
        message.error(body?.error ?? 'Não foi possível cancelar')
      }
    } catch { message.error('Erro de conexão') }
    finally { cancelandoVenda.value = false }
  }
  // ── Minhas vendas — tick row + audit modal + status filter ─────────────────
  // `acaoVendaPendente` tracks the in-flight compra id so the tick row can
  // disable all its checkboxes during the POST (prevents a fast double-tap
  // from ticking *the next step* before the list has refetched). Used by the
  // `:disabled` binding on each `n-checkbox` in the workflow row.
  const acaoVendaPendente = ref<string | null>(null)
  const workflowPrompt = ref<PendingWorkflow | null>(null)
  // Show flag separado do payload — mesmo padrão do confirmarPagShow: a saída
  // do diálogo anima com título/conteúdo intactos em vez de um casco vazio.
  const workflowShow = ref(false)
  // Mobile/system back closes the Vendas-feitas workflow confirmation dialog
  // (advance / undo a sale's status) instead of leaving Mercado.
  const workflowPromptOpen = computed<boolean>({
    get: () => workflowShow.value,
    set: (v) => { if (!v) workflowShow.value = false },
  })
  useBackButtonClose(workflowPromptOpen)

  /** Only the current (latest) step is uncheckable, to undo it; earlier steps
   *  stay locked. `pago` is undoable only when the seller confirmed it by hand
   *  (modo manual) — a webhook payment is the PSP's. Drives `:disabled`. */
  function isStepUndoable(c: Compra, step: WorkflowKey): boolean {
    if (!podeDesfazer(c) || c.status !== step) return false
    if (step === 'pago') return compraManual(c)
    return true
  }

  // ── "Entregue" sai daqui: vai para Entregas pendentes ───────────────────────
  // A entrega tem dados próprios (rastreio, recibo dos Correios, valor pago no
  // balcão, quem entregou) e permissão própria (eixo de entregas). Marcar pelo
  // checkbox de Vendas pulava tudo isso; agora o toque explica e leva para lá.
  const showIrEntregasModal = ref(false)
  const irEntregasCompra = ref<Compra | null>(null)
  useBackButtonClose(showIrEntregasModal)
  function abrirIrEntregasModal(c: Compra) {
    if (acaoVendaPendente.value) return
    irEntregasCompra.value = c
    showIrEntregasModal.value = true
  }
  function irParaEntregasPendentes() {
    showIrEntregasModal.value = false
    irEntregas()
  }
  /** Checkbox tick on the next step → ask before advancing. */
  function pedirAvanco(c: Compra, step: typeof workflowSteps[number]) {
    if (acaoVendaPendente.value || !step.action || !isStepActionable(c, step.key)) return
    // D117: despacho só fecha com a etiqueta do Melhor Envio (gerada na fila de Entregas).
    if (step.action === 'entregar' && c.frete?.metodo === 'correios' && !c.frete.etiqueta && c.frete.balcao !== true) {
      message.warning('Gere a etiqueta pelo Melhor Envio, na fila de Entregas, antes de registrar o despacho.')
      return
    }
    workflowPrompt.value = { kind: 'forward', compra: c, action: step.action, label: step.label }
    custoCorreiosWorkflow.value = null
    custoPagoPorWorkflow.value = null
    rastreioWorkflow.value = ''

    conferirFotoId.value = null
    conferirFotoPreview.value = null
    workflowShow.value = true
  }

  // ── Foto da conferência ─────────────────────────────────────────────────────
  // Na etapa "Conferido" o vendedor pode fotografar o pedido como ele sai para
  // entrega. A foto fica presa ao evento append-only do workflow e aparece para
  // os dois lados — registro do estado real da mercadoria contra disputas com
  // fotos adulteradas por IA ("chegou impróprio para consumo"). Upload no ato da
  // escolha (mesmo padrão das fotos de anúncio); confirmar só envia o id.
  const conferirFotoId = ref<string | null>(null)
  const conferirFotoPreview = ref<string | null>(null)
  const conferirFotoUploading = ref(false)
  /** Sobe uma foto para /imagens (reduzida no navegador) e devolve id + URL; avisa o erro e devolve null. */
  async function enviarFotoDoPedido(original: File): Promise<{ id: string; url: string } | null> {
    try {
      // Reduz no navegador antes de enviar: economiza dados do celular. O
      // servidor aceita até 10 MB e guarda a foto normalizada (1600 px, JPEG 80).
      let file: File
      try { file = await comprimirParaUpload(original) }
      catch (e) { message.error(`Não deu para preparar a imagem: ${e instanceof Error ? e.message : 'erro desconhecido'}`); return null }
      const form = new FormData()
      form.append('file', file, file.name)
      const di = getDeviceInfo()
      const res = await fetch(`${ENDERECO_DE_REDE_DA_API}/imagens`, {
        method: 'POST',
        credentials: CREDENCIAIS_DA_SESSAO,
        headers: {
          ...cabecalhoDeSessao(),
          'x-device-info': JSON.stringify({
            user_agent: di.user_agent, device_type: di.device_type, screen_resolution: di.screen_resolution,
            screen_color_depth: di.screen_color_depth, pixel_ratio: di.pixel_ratio,
          }),
        },
        body: form,
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data?.imagem?.id) { message.error(data?.error ?? 'Falha ao enviar a foto'); return null }
      return { id: data.imagem.id, url: data.imagem.imagem_url ?? '' }
    } catch { message.error('Erro ao enviar a foto'); return null }
  }
  async function onPickConferirFoto(e: Event) {
    const input = e.target as HTMLInputElement
    const original = input.files?.[0]
    if (!original) return
    // Preview grande antes de subir, igual aos comprovantes (2026-11-21): a
    // pessoa vê a foto, pode abrir em tela cheia e só então confirma.
    if (!(await confirmarArquivo(original, { titulo: 'Usar esta foto do pedido?', confirmar: 'É esta, usar' }))) { input.value = ''; return }
    conferirFotoUploading.value = true
    try {
      const foto = await enviarFotoDoPedido(original)
      if (!foto) return
      conferirFotoId.value = foto.id
      conferirFotoPreview.value = foto.url
    } finally { conferirFotoUploading.value = false; input.value = '' }
  }
  const showDevolucaoRecebida = ref(false)
  const devolucaoRecebidaCompra = ref<Compra | null>(null)
  const devolucaoFotoId = ref<string | null>(null)
  const devolucaoFotoPreview = ref<string | null>(null)
  const devolucaoFotoUploading = ref(false)
  const devolucaoVoltaAVenda = ref<boolean | null>(null)
  const devolucaoObservacao = ref('')
  const devolucaoRecebidaBusy = ref(false)
  useBackButtonClose(showDevolucaoRecebida)
  function abrirDevolucaoRecebida(c: Compra) {
    devolucaoRecebidaCompra.value = c
    devolucaoFotoId.value = null
    devolucaoFotoPreview.value = null
    devolucaoVoltaAVenda.value = null
    devolucaoObservacao.value = ''
    showDevolucaoRecebida.value = true
  }
  async function onPickDevolucaoFoto(e: Event) {
    const input = e.target as HTMLInputElement
    const original = input.files?.[0]
    if (!original) return
    if (!(await confirmarArquivo(original, { titulo: 'Usar esta foto do produto devolvido?', confirmar: 'É esta, usar' }))) { input.value = ''; return }
    devolucaoFotoUploading.value = true
    try {
      const foto = await enviarFotoDoPedido(original)
      if (!foto) return
      devolucaoFotoId.value = foto.id
      devolucaoFotoPreview.value = foto.url
    } finally { devolucaoFotoUploading.value = false; input.value = '' }
  }
  async function confirmarDevolucaoRecebida() {
    const c = devolucaoRecebidaCompra.value
    if (!c || devolucaoRecebidaBusy.value || !devolucaoFotoId.value || devolucaoVoltaAVenda.value === null) return
    devolucaoRecebidaBusy.value = true
    try {
      const r = await api.post(`/auth/compras/${c.id}/devolucao-recebida`, {
        imagem_id: devolucaoFotoId.value,
        volta_a_venda: devolucaoVoltaAVenda.value,
        observacao: devolucaoObservacao.value.trim() || null,
      })
      if (r.ok) {
        message.success('Registrado. Quem comprou foi avisado.')
        showDevolucaoRecebida.value = false
        irMinhasVendas()
      } else {
        const body = await r.json().catch(() => ({}))
        message.error(body?.details?.[0] ?? body?.error ?? 'Não foi possível registrar')
      }
    } catch { message.error('Erro de conexão') }
    finally { devolucaoRecebidaBusy.value = false }
  }
  function removerConferirFoto() {
    conferirFotoId.value = null
    conferirFotoPreview.value = null
  }
  // Baixa de entrega correios = postagem: o modal pede o valor pago no balcão
  // antes de confirmar — vira o card de Frete do Gastos.
  const custoCorreiosWorkflow = ref<number | null>(null)
  // Venda de grupo pelos Correios: quem pagou a postagem (obrigatório).
  const custoPagoPorWorkflow = ref<'membro' | 'grupo' | null>(null)
  const rastreioWorkflow = ref('')
  const rastreioWorkflowOk = computed(() => RASTREIO_RE.test(rastreioWorkflow.value.trim()))
  // Recibo da postagem em upload (FreteComprovanteBotao, nos dois confirms):
  // segura o "Confirmar" até o arquivo estar preso ao pedido.
  const freteComprovanteUploading = ref(false)
  const workflowPrecisaCustoCorreios = computed(() =>
    workflowPrompt.value?.kind === 'forward' &&
    workflowPrompt.value.action === 'entregar' &&
    workflowPrompt.value.compra.frete?.metodo === 'correios' &&
    // Com etiqueta do Melhor Envio, rastreio e valor vêm dela (sem recibo).
    !workflowPrompt.value.compra.frete?.etiqueta &&
    // D117: a postagem digitada só vale para pedido antigo ou compra de grupo.
    workflowPrompt.value.compra.frete?.balcao === true,
  )
  /** Unchecking the current step → ask before stepping the status back one. */
  function pedirDesfazer(c: Compra) {
    if (acaoVendaPendente.value || !podeDesfazer(c)) return
    const anterior = c.status === 'entregue' ? statusAntesDaEntrega(c) : statusAnterior(c.status)
    workflowPrompt.value = { kind: 'undo', compra: c, fromLabel: labelDoStatus(c.status, ehDespacho(c)), toLabel: labelDoStatus(anterior, ehDespacho(c)) }
    workflowShow.value = true
  }
  function cancelarWorkflow() { workflowShow.value = false }

  // ── Baixa manual do pagamento (modo PAGAMENTO_MANUAL) ───────────────────────
  // O comprador pagou direto na chave do vendedor e mandou o comprovante por
  // fora; aqui o vendedor confirma o que conferiu no extrato. Confirmação em
  // modal, como nos passos do workflow — uma baixa errada vende estoque.
  const confirmarPagCompra = ref<Compra | null>(null)
  // ALT-5: na lente de um grupo, a baixa do Pix exige `financeiro / gerenciar`.
  // Fora da lente é a venda pessoal: quem vende dá a baixa.
  const podeMexerNaBaixa = computed(() => podeGerenciar('financeiro'))
  // Show flag separado do payload: fechar derruba só o flag e o payload fica
  // até a próxima abertura, então a animação de saída ainda tem o conteúdo.
  // Derrubar o payload junto (:show="payload !== null") deixava um "casco"
  // vazio do diálogo (título + botões, sem texto) atravessando a saída —
  // parecia um segundo modal a ser dispensado.
  const confirmarPagShow = ref(false)
  const confirmarPagOpen = computed<boolean>({
    get: () => confirmarPagShow.value,
    set: (v) => { if (!v) confirmarPagShow.value = false },
  })
  useBackButtonClose(confirmarPagOpen)
  const recusaCompra = ref<Compra | null>(null)
  const recusaMotivo = ref<string>('nao_esta_no_extrato')
  const recusaNota = ref('')
  // D56: denunciar à moderação e/ou bloquear o comprador na mesma recusa.
  const recusaDenunciar = ref(false)
  const recusaBloquear = ref(false)
  const recusando = ref(false)
  const recusaOpen = computed({
    get: () => recusaCompra.value !== null,
    set: (v) => { if (!v) recusaCompra.value = null },
  })
  useBackButtonClose(recusaOpen)

  function pedirRecusarComprovante(c: Compra) {
    if (acaoVendaPendente.value) return
    recusaMotivo.value = 'nao_esta_no_extrato'
    recusaNota.value = ''
    recusaDenunciar.value = false
    recusaBloquear.value = false
    recusaCompra.value = c
  }

  async function confirmarRecusaComprovante() {
    const c = recusaCompra.value
    const cp = c?.pix?.comprovante
    if (!c || !cp?.id || recusando.value) return
    recusando.value = true
    try {
      const r = await api.post(`/auth/compras/${c.id}/comprovante/${cp.id}/recusar`, {
        motivo: recusaMotivo.value,
        nota: recusaNota.value.trim() || null,
        denunciar: recusaDenunciar.value || recusaBloquear.value,
        bloquear: recusaBloquear.value,
      })
      const data = await r.json().catch(() => ({}))
      if (r.ok) {
        message.success(recusaBloquear.value
          ? 'Comprador bloqueado — pedidos pendentes dele cancelados, estoque devolvido e denúncia enviada à moderação'
          : recusaDenunciar.value
            ? 'Comprovante recusado e denúncia enviada à moderação'
            : 'Comprovante recusado — o comprador foi avisado')
        recusaCompra.value = null
        await irMinhasVendas()
      } else message.error(data?.error ?? 'Não foi possível recusar o comprovante')
    } catch { message.error('Erro de conexão') }
    finally { recusando.value = false }
  }

  function pedirConfirmarPagamento(c: Compra) {
    if (acaoVendaPendente.value) return
    confirmarPagCompra.value = c
    confirmarPagShow.value = true
  }

  async function confirmarPagamentoRecebido() {
    const c = confirmarPagCompra.value
    if (!c || acaoVendaPendente.value) return
    // Fecha na hora: o botão do card assume o loading (acaoVendaPendente) e o
    // modal não fica aberto sobre a lista durante o POST + refetch.
    confirmarPagShow.value = false
    acaoVendaPendente.value = c.id
    try {
      const r = await api.post(`/auth/compras/${c.id}/confirmar-pagamento`, {})
      const data = await r.json().catch(() => ({}))
      if (r.ok) { message.success('Pagamento confirmado — pedido pago'); await irMinhasVendas() }
      else message.error(data?.error ?? 'Falha ao confirmar o pagamento')
    } catch { message.error('Erro de conexão') }
    finally { acaoVendaPendente.value = null }
  }

  /** Runs the confirmed change — forward (separar/conferir/entregar) or undo. */
  async function confirmarWorkflow() {
    const p = workflowPrompt.value
    if (!p || acaoVendaPendente.value || conferirFotoUploading.value) return
    if (workflowPrecisaCustoCorreios.value && (!rastreioWorkflowOk.value || custoCorreiosWorkflow.value == null || !p.compra.frete?.comprovante_postagem || (p.compra.grupo_vendedor && !custoPagoPorWorkflow.value))) return
    const custo = workflowPrecisaCustoCorreios.value ? custoCorreiosWorkflow.value : null
    const pagoPor = workflowPrecisaCustoCorreios.value && p.compra.grupo_vendedor ? custoPagoPorWorkflow.value : null
    const rastreio = workflowPrecisaCustoCorreios.value ? rastreioWorkflow.value.trim().toUpperCase() : null
    const fotoConferencia = p.kind === 'forward' && p.action === 'conferir' ? conferirFotoId.value : null
    workflowShow.value = false
    acaoVendaPendente.value = p.compra.id
    try {
      const url = p.kind === 'forward'
        ? `/auth/compras/${p.compra.id}/${p.action}`
        : `/auth/compras/${p.compra.id}/reverter`
      const body: Record<string, unknown> = {}
      if (custo != null) body.frete_custo_real = custo
      if (pagoPor) body.frete_custo_pago_por = pagoPor
      if (rastreio) body.rastreio = rastreio
      if (fotoConferencia) body.imagem_id = fotoConferencia
      const r = await api.post(url, body)
      if (r.ok) { message.success(p.kind === 'forward' ? 'Pedido atualizado' : 'Etapa desfeita'); await irMinhasVendas() }
      else {
        const err = await r.json().catch(() => ({}))
        message.error(err?.error ?? 'Falha ao atualizar')
      }
    } finally { acaoVendaPendente.value = null }
  }
  // ── CSV das vendas pagas no período do filtro ───────────────────────────────
  // O servidor recorta por data de pagamento (é o que vale fiscalmente), então
  // "Tudo" vira [primeira venda, hoje]. Mesmas colunas do CSV do operador, só
  // que das vendas de quem exporta (ou do grupo, sob a lente).
  const vendasCsvBaixando = ref(false)
  const showResumoAno = ref(false)
  useBackButtonClose(showResumoAno)
  const resumoAnoSel = ref(new Date().getFullYear())
  const resumoAnoOpcoes = computed(() => {
    const atual = new Date().getFullYear()
    return Array.from({ length: 7 }, (_, i) => ({ label: String(atual - i), value: atual - i }))
  })
  const resumoAno = ref<ResumoAno | null>(null)
  const resumoAnoCarregando = ref(false)
  const resumoAnoBaixando = ref(false)
  async function carregarResumoAno() {
    resumoAnoCarregando.value = true
    try {
      const r = await api.get(`/auth/compras/vendas/resumo-fiscal?ano=${resumoAnoSel.value}`)
      const b = await r.json().catch(() => ({}))
      if (!r.ok) { resumoAno.value = null; message.error(b?.error ?? 'Falha ao carregar o resumo'); return }
      resumoAno.value = b as ResumoAno
    } catch { resumoAno.value = null; message.error('Erro de conexão') }
    finally { resumoAnoCarregando.value = false }
  }
  function abrirResumoAno() {
    showResumoAno.value = true
    void carregarResumoAno()
  }
  async function baixarResumoAno() {
    resumoAnoBaixando.value = true
    try {
      const r = await api.get(`/auth/compras/vendas/resumo-fiscal?ano=${resumoAnoSel.value}&formato=csv`)
      if (!r.ok) { const b = await r.json().catch(() => ({})); message.error(b?.error ?? 'Falha ao exportar'); return }
      const url = URL.createObjectURL(await r.blob())
      const a = document.createElement('a')
      a.href = url; a.download = `resumo-vendas-${resumoAnoSel.value}.csv`; a.click()
      URL.revokeObjectURL(url)
    } catch { message.error('Erro de conexão') }
    finally { resumoAnoBaixando.value = false }
  }
  async function baixarVendasCsv() {
    const hoje = new Date(); hoje.setHours(0, 0, 0, 0)
    // Parte da primeira venda de todas (dita pelo servidor quando a tela só
    // carregou um período), não só das que estão na tela.
    const primeira = vendas.value.reduce((min, c) => {
      const t = new Date(c.workflow?.pago?.at ?? c.criado_em).getTime()
      return Number.isFinite(t) && t < min ? t : min
    }, Math.min(hoje.getTime(), vendasPrimeiraEm.value ?? hoje.getTime()))
    const de = isoDiaLocal(vendasFromDate.value ?? primeira)
    const ate = isoDiaLocal(vendasToDate.value ?? hoje.getTime())
    vendasCsvBaixando.value = true
    try {
      const r = await api.get(`/auth/compras/vendas.csv?de=${de}&ate=${ate}`)
      if (!r.ok) { const b = await r.json().catch(() => ({})); message.error(b?.error ?? 'Falha ao exportar'); return }
      const blob = await r.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url; a.download = `vendas-${de}-a-${ate}.csv`; a.click()
      URL.revokeObjectURL(url)
    } catch { message.error('Erro de conexão') }
    finally { vendasCsvBaixando.value = false }
  }
  const vendasFilterOptions = computed(() => VENDAS_STATUS_OPTIONS.map((o) => ({
    ...o,
    count: o.value == null ? vendasBuscadas.value.length : vendasBuscadas.value.filter((c) => vendaNoFiltro(c, o.value!)).length,
  })))
  // Os três totais acompanham o período, a busca e a etapa escolhida.
  const vendasRecorte = computed(() => {
    if (!vendasStatusFiltro.value) return vendasBuscadas.value
    return vendasBuscadas.value.filter((c) => vendaNoFiltro(c, vendasStatusFiltro.value!))
  })
  const vendasPendentesRecorte = computed(() => vendasRecorte.value.filter(vendaPendente))
  const vendasEntreguesRecorte = computed(() => vendasRecorte.value.filter((c) => c.status === 'entregue'))
  // Canceladas ou reembolsadas: o terceiro botão (2026-12-07).
  const vendasCanceladasRecorte = computed(() => vendasRecorte.value.filter((c) => c.status === 'cancelado' || c.status === 'reembolsado'))
  function alternarVendasModo(modo: 'pendentes' | 'entregues' | 'canceladas') {
    vendasModo.value = vendasModo.value === modo ? 'todas' : modo
  }
  const vendasFiltradas = computed(() =>
    vendasModo.value === 'pendentes' ? vendasPendentesRecorte.value
      : vendasModo.value === 'entregues' ? vendasEntreguesRecorte.value
        : vendasModo.value === 'canceladas' ? vendasCanceladasRecorte.value
          : vendasRecorte.value)
  const totalVendasEntreguesRecorte = computed(() => somaTotais(vendasEntreguesRecorte.value))
  const totalVendasPendentesRecorte = computed(() => somaTotais(vendasPendentesRecorte.value))
  const totalVendasCanceladasRecorte = computed(() => somaTotais(vendasCanceladasRecorte.value))

  // ── Audit modal — opens on row click, shows every workflow step that fired ─
  const showAuditoria = ref(false)
  const auditoriaCompra = ref<Compra | null>(null)
  useBackButtonClose(showAuditoria)

  function abrirAuditoria(c: Compra) {
    auditoriaCompra.value = c
    showAuditoria.value = true
  }

  // ── Reembolsar / Aceitar devolução (modal de confirmação) ───────────────────
  // Os dois desembocam no mesmo reembolso do servidor. No modo manual o
  // comprovante da transferência é obrigatório e vai JUNTO (multipart): o
  // pedido só fecha com a prova. `devolucaoBusy` continua alimentando o
  // loading do botão "Aceitar devolução" no card.
  const showReembolso = ref(false)
  const reembolsoCompra = ref<Compra | null>(null)
  const reembolsoAceite = ref(false)
  const reembolsoArquivo = ref<File | null>(null)
  const reembolsoBusy = ref(false)
  useBackButtonClose(showReembolso)
  function abrirReembolso(c: Compra, aceiteDevolucao: boolean) {
    reembolsoCompra.value = c
    reembolsoAceite.value = aceiteDevolucao
    reembolsoArquivo.value = null
    showReembolso.value = true
  }
  /** Reembolsar a partir da fila de Entregas pendentes (2026-12-20): a mesma
   *  janela do card da venda. A fila é enxuta, então a janela recebe só o
   *  que ela mostra — primeiro item, quem comprou, valor pago, modo do Pix. */
  function reembolsarEntrega(e: EntregaPendente) {
    const valor = e.valor_pago ?? e.total ?? null
    abrirReembolso({
      id: e.id, status: e.status, total: e.total ?? null, criado_em: e.criado_em,
      comprador: e.comprador, vendedor: null, grupo_vendedor: null,
      itens: (e.itens ?? []).map((i) => ({ id: i.id, post_id: i.post_id ?? null, titulo: i.titulo })),
      pix: valor != null ? { valor, split: e.pagamento_modo ? { modo: e.pagamento_modo } : undefined } : null,
    } as unknown as Compra, false)
  }
  async function onPickReembolsoArquivo(e: Event) {
    const input = e.target as HTMLInputElement
    const file = input.files?.[0] ?? null
    input.value = ''
    if (!file) return
    if (!(await confirmarArquivo(file, { titulo: 'Usar este comprovante do reembolso?', confirmar: 'É este, anexar' }))) return
    reembolsoArquivo.value = file
  }
  async function confirmarReembolsoVendedor() {
    const c = reembolsoCompra.value
    if (!c || reembolsoBusy.value) return
    if (compraManual(c) && !reembolsoArquivo.value) { message.warning('Anexe o comprovante da transferência do reembolso'); return }
    reembolsoBusy.value = true
    if (reembolsoAceite.value) devolucaoBusy.value = c.id
    try {
      // Sem campo de E2E no modal (removido a pedido, 2026-10-12): o servidor segue aceitando null.
      const r = await reembolsarComArquivo(c.id, reembolsoArquivo.value, reembolsoAceite.value)
      const data = await r.json().catch(() => ({}))
      if (r.status === 503) { message.error('Pagamento PIX não está configurado neste servidor'); return }
      if (!r.ok) { message.error(data?.error ?? (reembolsoAceite.value ? 'Falha ao aceitar devolução' : 'Falha ao reembolsar')); return }
      message.success(reembolsoAceite.value ? (c.devolucao?.parcial ? 'Devolução aceita — os itens devolvidos foram reembolsados.' : 'Devolução aceita — pedido reembolsado integralmente.') : 'Pedido reembolsado — o comprador foi avisado')
      showReembolso.value = false
      // Reembolsado pela fila de entregas: fica na fila (o pedido sai dela).
      if (venderView.value === 'entregas') void loadEntregas()
      else irMinhasVendas()
    } catch (err) { message.error(ehTimeout(err) ? 'O envio demorou demais — tente de novo' : 'Erro de conexão') }
    finally { reembolsoBusy.value = false; devolucaoBusy.value = null }
  }

  const entregas = ref<EntregaPendente[]>([])
  /** Pedidos na fila com nota fiscal exigida e ainda não anexada — só a
   *  contagem, para o aviso no topo da fila (a baixa não é travada). */
  const entregasAguardandoNota = ref(0)
  const loadingEntregas = ref(false)
  const podeVerEntregas = computed(() => {
    if (!grupoContexto.value) return true
    if (acessoDe('produtos') === 'gerenciar') return true
    return ENTREGA_FUNCS.some((f) => podeEntregar(f))
  })
  /** Under the lens, grants known, and no way to see the queue: the locked door. */
  const semAcessoEntregas = computed(() => !!grupoContexto.value && permissoesProntas.value && !podeVerEntregas.value)

  async function loadEntregas() {
    loadingEntregas.value = true
    try {
      const r = await api.get('/auth/compras/entregas')
      if (r.ok) {
        // Toda entrega pendente entra na fila; nota exigida sem anexo só
        // conta para o aviso no topo (a baixa não é travada — aviso sem trava).
        const lista: EntregaPendente[] = await r.json()
        entregas.value = lista
        entregasAguardandoNota.value = lista.filter((e) => !!e.nota_fiscal?.exigida && !e.nota_fiscal?.anexada).length
      }
      else {
        entregas.value = []
        // A 403 under the lens is the locked door, which the pane already
        // explains (GrupoAcessoPainel) — no toast on top of it. Can happen when
        // the fetch races the grants load right after a lens switch.
        if (r.status === 403 && grupoContexto.value) return
        const body = await r.json().catch(() => ({}))
        message.error(body?.error ?? 'Não foi possível carregar as entregas')
      }
    } catch { message.error('Erro de conexão') }
    finally { loadingEntregas.value = false }
  }
  function irEntregas() {
    venderView.value = 'entregas'
    // No delivery grant under the lens: the pane shows the locked-door panel,
    // and the fetch would only 403 into an error toast.
    if (semAcessoEntregas.value) { entregas.value = []; return }
    void loadEntregas()
  }

  return {
    abrirAuditoria, abrirDevolucaoRecebida, abrirIrEntregasModal, abrirReembolso, abrirResumoAno,
    reembolsarEntrega,
    acaoVendaPendente, alternarVendasModo, auditoriaCompra, baixarResumoAno, baixarVendasCsv,
    cancelandoVenda, cancelarVenda, cancelarWorkflow, carregarResumoAno, conferirFotoPreview,
    conferirFotoUploading, confirmarCancelamentoVenda, confirmarDevolucaoRecebida, confirmarPagCompra,
    confirmarPagShow, confirmarPagamentoRecebido, confirmarRecusaComprovante, confirmarReembolsoVendedor,
    confirmarWorkflow, custoCorreiosWorkflow, custoPagoPorWorkflow, devolucaoFotoId,
    devolucaoFotoPreview, devolucaoFotoUploading, devolucaoObservacao, devolucaoRecebidaBusy,
    devolucaoRecebidaCompra, devolucaoVoltaAVenda, entregas, entregasAguardandoNota,
    freteComprovanteUploading, irEntregas, irEntregasCompra, irParaEntregasPendentes, isStepUndoable,
    loadEntregas, loadingEntregas, onPickConferirFoto, onPickDevolucaoFoto, onPickReembolsoArquivo,
    pedirAvanco, pedirConfirmarPagamento, pedirDesfazer, pedirRecusarComprovante, podeMexerNaBaixa,
    rastreioWorkflow, rastreioWorkflowOk, recusaBloquear, recusaCompra, recusaDenunciar, recusaMotivo,
    recusaNota, recusaOpen, recusando, reembolsoAceite, reembolsoArquivo, reembolsoBusy, reembolsoCompra,
    removerConferirFoto, resumoAno, resumoAnoBaixando, resumoAnoCarregando, resumoAnoOpcoes,
    resumoAnoSel, semAcessoEntregas, showAuditoria, showDevolucaoRecebida, showIrEntregasModal,
    showReembolso, showResumoAno, totalVendasCanceladasRecorte, totalVendasEntreguesRecorte,
    totalVendasPendentesRecorte, vendaCancelMotivo, vendaCancelNota, vendaCancelOpen, vendaToCancel,
    vendasCanceladasRecorte, vendasCsvBaixando, vendasEntreguesRecorte, vendasFilterOptions,
    vendasFiltradas, vendasPendentesRecorte, workflowPrecisaCustoCorreios, workflowPrompt, workflowShow,
  }
}

export type MercadoVendas = ReturnType<typeof useMercadoVendas>
