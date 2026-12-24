// Minhas compras: período, lista de pedidos, cancelar, "não recebi",
// devolução (arrependimento) e reembolso do lado de quem compra.
//
// Parte da tela do Mercado (src/views/Mercado.vue). Quem junta as partes é o
// useMercado.ts; as seções da tela leem tudo pelo useMercadoCtx().

import { ref, computed, watch, nextTick, onBeforeUnmount } from 'vue'
import { somenteDigitos } from '../../utils/documentosFiscais'
import { onBeforeRouteLeave } from 'vue-router'
import { api } from '../../utils/api'
import { on as onRealtime } from '../../utils/realtime'
import { usePeriodoFiltro } from '../../utils/usePeriodoFiltro'
import { type EtiquetaDaFeira } from '../../components/FiltroEtiquetas.vue'
import { grupoContexto } from '../../stores/GrupoContexto'
import { podeAprovar } from '../../stores/GrupoPermissoes'
import { type FreteComprovante } from '../../components/FreteComprovanteBotao.vue'
import { useBackButtonClose } from '../../utils/backButtonClose'
import { type AnunciarPrefill, consumirPrefill } from '../../utils/anunciarPrefill'
import type {
  Compra, Endereco, EntregaFeita, EventoPedidoInfo, NovaVariante, Produto, ProvenanciaOpcao, UserRef,
} from './tipos'
import type { MercadoBase } from './useMercadoBase'
import type { MercadoCarrinho } from './useMercadoCarrinho'
import { ehDespacho } from './useMercadoBase'
import { recortePedidosQuery, rolarAteCompra } from './useMercadoCarrinho'

// Sair da rota com um lote AINDA expandido dispararia a limpeza do
// useBackButtonClose (history.back() no unmount, para não vazar a entrada do
// Back) — o que desfazia a navegação que acabou de acontecer: era exatamente
// isso que impedia o link do produto em "Minhas Compras" de abrir a página do
// anúncio. Colapsar antes de sair zera o `open` que essa limpeza consulta.
// Os ids ficam guardados para reabrir o mesmo lote na volta.
export const LOTES_ABERTOS_KEY = 'mercado:lotesAbertos'
/** Endereço inteiro, com complemento e CEP — é o que cada radio do carrinho mostra. */
export function enderecoCompleto(e: Endereco): string {
  const cidade = e.localidade && e.uf ? `${e.localidade}/${e.uf}` : e.localidade ?? ''
  return [e.logradouro, e.complemento, e.bairro, cidade, e.cep ? `CEP ${e.cep}` : null].filter(Boolean).join(', ') || e.cep
}
export function blankVariante(): NovaVariante {
  return { unidade: 'kg', quantidade_por_unidade: 1, rotulo: '', preco: null, quantidade_inicial: 1 }
}
/** O bloco 🧾 (e o checkbox) aparecem nesta venda? Mesma regra de antes. */
export function mostraNotaFiscalVendedor(c: Compra): boolean {
  return !!c.nota_fiscal && ['pago', 'separado', 'conferido', 'entregue'].includes(c.status)
    && (c.nota_fiscal.exigida || c.nota_fiscal.anexada || c.nota_fiscal.vendedor_perfil_fiscal !== 'nao_contribuinte')
}
/** A nota vem ANTES de "Separado" na fileira. Quando é EXIGIDA (critério
 *  legal do servidor: Correios, comprador CNPJ, perfil obrigado, pedido do
 *  comprador) e ainda não anexada, o passo mostra o aviso — mas NÃO trava
 *  (2026-09-26: aviso sem trava; a plataforma informa, o vendedor responde). */
export function notaPendente(c: Compra): boolean {
  return mostraNotaFiscalVendedor(c) && !!c.nota_fiscal?.exigida && !c.nota_fiscal?.anexada
}

export function temNaoEntregue(c: Compra): boolean {
  return (c.itens ?? []).some((i) => i.nao_entregue)
}
// 'pending' e 'comprovante' são dois baldes DISJUNTOS do mesmo status
// `pending`: sem × com comprovante anexado — o segundo é a fila de trabalho
// do vendedor no modo manual ("tem Pix esperando minha conferência").
export const VENDAS_STATUS_OPTIONS: ReadonlyArray<{ label: string; value: string | null }> = [
  { label: 'Todos',                 value: null },
  // 1–5: a ordem em que uma venda caminha; o número diz "em que passo
  // estou" sem a pessoa ter que decorar a sequência.
  { label: '1. Comprovante recebido', value: 'comprovante' },
  { label: '2. Pagamento confirmado', value: 'pago' },
  { label: '3. Separado',             value: 'separado' },
  { label: '4. Conferido',            value: 'conferido' },
  { label: '5. Entregue ou postado',  value: 'entregue' },
  { label: 'Com nota fiscal',       value: 'com_nota' },
  { label: 'Sem nota fiscal',       value: 'sem_nota' },
  { label: 'Reembolsado',           value: 'reembolsado' },
  { label: 'Cancelado',             value: 'cancelado' },
  { label: 'Aguardando comprovante', value: 'pending' },
]
/** O chip de status em que esta venda cai hoje (inverso de `vendaNoFiltro`
 *  para os baldes por status; a nota é transversal e não entra). */
export function chipDaVenda(c: Compra): string | null {
  const valor = c.status === 'pending' ? (c.pix?.comprovante ? 'comprovante' : 'pending') : c.status
  return VENDAS_STATUS_OPTIONS.some((o) => o.value === valor) ? valor : null
}

/** Rows for the audit modal in chronological order. Cancelado is only */
/** included if its timestamp is set, so a healthy order doesn't show a */
/** ghost "—" row. Reembolsado isn't in workflow_at form on the backend, */
/** so we synthesise it from `c.status` + the venda's vendedor. */
export const ACAO_LABEL: Record<string, string> = {
  criar: 'Pedido criado', pagar: 'Pagamento confirmado', separar: 'Separado',
  conferir: 'Conferido', entregar: 'Entregue', cancelar: 'Cancelado', reembolsar: 'Reembolsado',
  tentativa_entrega: 'Entrega não realizada',
  // Registro de diligência gravado JUNTO com o "Entregue" quando a venda pedia
  // nota fiscal e nenhuma foi anexada (compraService.entregar). Sem rótulo
  // caía no para_status e aparecia como um segundo "entregue".
  entregue_sem_nota: 'Aviso registrado: entregue sem nota fiscal anexada',
  solicitar_devolucao: 'Devolução solicitada (CDC art. 49)',
  aceitar_devolucao: 'Devolução aceita pelo vendedor',
  reembolsar_parcial: 'Devolução de parte do pedido reembolsada',
  devolucao_recebida: 'Produto devolvido recebido por quem vendeu',
  contestar_reembolso: 'Comprador contestou o reembolso (não recebeu)',
  encerrar_reembolso: 'Reembolso encerrado sem contestação no prazo',
}
export const ACAO_TONE: Record<string, 'ok' | 'error' | 'muted'> = {
  criar: 'ok', pagar: 'ok', separar: 'ok', conferir: 'ok', entregar: 'ok',
  reverter: 'muted', cancelar: 'error', reembolsar: 'muted', tentativa_entrega: 'error',
  solicitar_devolucao: 'muted', aceitar_devolucao: 'ok', devolucao_recebida: 'ok', reembolsar_parcial: 'muted',
  contestar_reembolso: 'error', encerrar_reembolso: 'muted', entregue_sem_nota: 'muted',
}
export const STATUS_LABEL_PT: Record<string, string> = {
  pending: 'Pendente', pago: 'Pago', separado: 'Separado', conferido: 'Conferido',
  entregue: 'Entregue', cancelado: 'Cancelado', reembolsado: 'Reembolsado',
  devolucao_solicitada: 'Devolução solicitada',
}
// The audit timeline now renders the full append-only event history (oldest →
// newest), so undos appear as their own "Desfeito" rows rather than silently
// rewinding the earlier steps.
// `paraComprador`: tira o aviso de nota fiscal ausente, que é assunto de quem
// vende — na tela de quem compra ele só parecia um "entregue" repetido.
export function auditoriaRows(c: Compra, paraComprador = false): Array<{ key: string; label: string; at: string | null; por: UserRef | null; tone: 'ok' | 'error' | 'muted'; imagem_url: string | null }> {
  const evs = c.eventos ?? []
  if (evs.length === 0) {
    return [{ key: 'criado', label: 'Pedido criado', at: c.criado_em, por: c.comprador, tone: 'ok', imagem_url: null }]
  }
  const rows = evs.map((e, i) => ({
    key: `${e.acao}-${i}`,
    label: e.acao === 'reverter'
      ? `Desfeito — voltou para ${e.para_status === 'entregue' && ehDespacho(c) ? 'Postado' : (STATUS_LABEL_PT[e.para_status] ?? e.para_status)}`
      // Entrega não realizada: o motivo vai junto, é o que interessa na linha.
      : e.acao === 'tentativa_entrega'
        ? `Entrega não realizada${e.nota ? ` — ${e.nota}` : ''}`
        : e.acao === 'entregar' && ehDespacho(c)
          ? 'Postado'
          : (ACAO_LABEL[e.acao] ?? e.para_status),
    at: e.at as string | null,
    por: e.por,
    tone: (ACAO_TONE[e.acao] ?? 'ok') as 'ok' | 'error' | 'muted',
    imagem_url: e.imagem_url ?? null,
  }))
  // Reembolso por fora: comprovante e confirmação não são eventos de status,
  // mas fecham a história do pedido — entram como linhas sintéticas no fim.
  // Uma linha por comprovante do reembolso (histórico, do mais antigo ao
  // mais novo — a lista do servidor vem invertida).
  const reembolsoCps = c.reembolso?.comprovantes?.length
    ? [...c.reembolso.comprovantes].reverse()
    : (c.reembolso?.comprovante ? [c.reembolso.comprovante] : [])
  reembolsoCps.forEach((cp, i) => {
    rows.push({ key: `reembolso_comprovante-${i}`, label: i === 0 ? 'Comprovante do reembolso anexado' : 'Comprovante do reembolso reenviado', at: cp.enviado_em, por: cp.por ?? (c.grupo_vendedor ? null : c.vendedor), tone: 'muted', imagem_url: null })
  })
  if (c.reembolso?.confirmado_em && !c.reembolso.encerrado_auto) {
    rows.push({ key: 'reembolso_confirmado-0', label: 'Comprador confirmou o reembolso', at: c.reembolso.confirmado_em, por: c.comprador, tone: 'ok', imagem_url: null })
  }
  // Comprovante(s) do Pix (modo manual): o comprador envia, o vendedor confere
  // e dá a baixa. Não é evento de status, mas é o "quando" que explica a
  // espera entre "Pedido criado" e "Pagamento confirmado" — sem ele a timeline
  // sugere que o vendedor demorou. Um por envio (reenvios aparecem todos).
  const cps = [...(c.pix?.comprovantes ?? [])].reverse() // a API manda do mais recente ao mais antigo
  cps.forEach((cp, i) => {
    rows.push({ key: `comprovante_pix-${i}`, label: i === 0 ? 'Comprovante do Pix enviado' : 'Comprovante do Pix reenviado', at: cp.enviado_em, por: c.comprador, tone: 'muted', imagem_url: null })
  })
  // Ordem cronológica: as linhas sintéticas entram no lugar certo da história
  // (sort estável — empates e datas nulas mantêm a ordem de inserção).
  return (paraComprador ? rows.filter((r) => !r.key.startsWith('entregue_sem_nota-')) : rows)
    .map((r, i) => ({ r, i, t: r.at ? new Date(r.at).getTime() : NaN }))
    .sort((a, b) => (Number.isNaN(a.t) || Number.isNaN(b.t)) ? a.i - b.i : (a.t - b.t || a.i - b.i))
    .map((x) => x.r)
}

export function onReembolsoComprovanteAnexado(c: Compra, cp: FreteComprovante) {
  // Nova rodada: zera confirmação E contestação (igual ao servidor). O
  // histórico cresce — o comprovante anterior continua visível.
  const anteriores = c.reembolso?.comprovantes?.length
    ? c.reembolso.comprovantes
    : (c.reembolso?.comprovante ? [c.reembolso.comprovante] : [])
  c.reembolso = { comprovante: cp, comprovantes: [cp, ...anteriores], confirmado_em: null, contestado_em: null, contestado_nota: null, e2e_id: cp.e2e_id ?? null, encerrado_auto: false }
}
/** Campo de texto dentro de modal, no celular: espera o teclado abrir (~300ms)
 *  e rola o campo para o centro da área que sobrou visível. */
export function rolarCampoParaVista(e: FocusEvent) {
  const el = e.target as HTMLElement | null
  if (!el) return
  setTimeout(() => { try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }) } catch { /* sem DOM */ } }, 300)
}

export const DIA_MS = 24 * 60 * 60 * 1000

/** O aplicativo abre em Minhas/Nossas vendas? (GET /auth/vendedor/inicio) */
export async function abreEmVendas(): Promise<boolean> {
  try {
    const r = await api.get('/auth/vendedor/inicio')
    if (!r.ok) return false
    return (await r.json())?.vender === true
  } catch { return false }
}
export const EVENTO_PEDIDO_INFO: Record<string, EventoPedidoInfo> = {
  // Aberto pelo link "Ver histórico do pedido" do card (sem etapa a destacar):
  // mesma linha do tempo, só a explicação é genérica.
  historico: {
    icone: '🕓', titulo: 'Histórico do pedido',
    explicacao: 'Cada etapa do seu pedido, quem fez e quando — do pedido criado ao comprovante, pagamento, separação, conferência e entrega.',
  },
  pedido_pago: {
    icone: '✅', titulo: 'Pagamento confirmado',
    explicacao: 'O vendedor confirmou que recebeu o seu Pix. Agora ele vai separar e conferir os itens antes da entrega — você recebe um aviso a cada etapa.',
  },
  pedido_separado: {
    icone: '🧺', titulo: 'Pedido separado',
    explicacao: 'O vendedor já separou os itens do seu pedido. O próximo passo é a conferência, antes de sair para entrega.',
  },
  pedido_conferido: {
    icone: '☑️', titulo: 'Pedido conferido',
    explicacao: 'Os itens foram conferidos e o pedido está pronto. A próxima etapa é a entrega (ou a retirada, se você escolheu buscar).',
  },
  pedido_entregue: {
    icone: '📦', titulo: 'Pedido entregue',
    explicacao: 'O vendedor marcou o pedido como entregue. Se algo não chegou, use "Não recebi" no item.',
  },
  pedido_entrega_falhou: {
    icone: '⚠️', titulo: 'Entrega não realizada',
    explicacao: 'Quem foi entregar o seu pedido não conseguiu. O motivo está na linha destacada abaixo. O pedido continua aguardando entrega: fale com quem vende para combinar um novo dia, horário ou ponto de encontro.',
  },
  pedido_revertido: {
    icone: '↩️', titulo: 'Etapa desfeita',
    explicacao: 'O vendedor desfez a última etapa do seu pedido — geralmente para corrigir um toque errado. O status atual aparece abaixo; nada mais muda para você.',
  },
  pedido_cancelado: {
    icone: '🚫', titulo: 'Pedido cancelado',
    explicacao: 'Este pedido foi cancelado antes do pagamento. Os itens voltaram para a prateleira; nenhum valor foi cobrado.',
  },
  pedido_reembolsado: {
    icone: '💸', titulo: 'Pedido reembolsado',
    explicacao: 'O vendedor marcou este pedido como reembolsado. No Pix manual, ele devolve o valor pelo banco e anexa o comprovante aqui — você recebe outro aviso para confirmar quando o dinheiro cair.',
  },
  devolucao_recebida: {
    icone: '📦', titulo: 'Produto devolvido recebido',
    explicacao: 'Quem vendeu registrou que recebeu de volta o produto da sua devolução, com foto e data. O reembolso segue o próprio caminho: o comprovante aparece no pedido quando for anexado.',
  },
  // `reembolso_comprovante` não tem janela (2026-12-22): o toque no aviso abre
  // o pedido direto, já no comprovante — ver handleDeepLink.
}
/** Aviso "pedido entregue" de um despacho: o pacote foi POSTADO (2026-12-13). */
export const EVENTO_PEDIDO_POSTADO: EventoPedidoInfo = {
  icone: '📦', titulo: 'Pedido postado',
  explicacao: 'O vendedor entregou o seu pacote à transportadora: ele está a caminho, ainda não chegou. O código de rastreio fica no pedido. Se passar do prazo e nada chegar, use "Não recebi" no item.',
}
// Qual linha da timeline o aviso se refere: a última com a ação correspondente
// ao tipo da notificação (o aviso chega depois do evento ser gravado).
export const EVENTO_ACAO: Record<string, string> = {
  pedido_pago: 'pagar', pedido_separado: 'separar', pedido_conferido: 'conferir', pedido_entregue: 'entregar',
  pedido_revertido: 'reverter', pedido_cancelado: 'cancelar', pedido_reembolsado: 'reembolsar',
  pedido_entrega_falhou: 'tentativa_entrega',
  devolucao_recebida: 'devolucao_recebida',
}

export function useMercadoCompras(parteBase: MercadoBase, parteCarrinho: MercadoCarrinho) {
  const {
    comprarView, compras, message, modo, route, router, venderView,
  } = parteBase
  const {
    comprasExpandidas, cpfOk, enderecoSel, enderecos, enderecosOk, irMinhasCompras, loadMinhasCompras,
    loadingPedidos, nomePerfil, oferecerNotificacoesDaCompra, temCpf, temNome, vendas, whatsapps,
    whatsappsOk,
  } = parteCarrinho

  const meusAnuncios = ref<Produto[]>([])
  const loadingAnuncios = ref(false)
  function toggleCompra(id: string) {
    comprasExpandidas.value[id] = !comprasExpandidas.value[id]
  }
  // Mobile/system back collapses the expanded batch card(s) instead of leaving
  // the view — same stack the modals use, bridged via a writable computed
  // (aberto = any batch expanded; Back fecha todos os abertos).
  const compraBatchAberto = computed<boolean>({
    get: () => Object.values(comprasExpandidas.value).some(Boolean),
    set: (v) => { if (!v) comprasExpandidas.value = {} },
  })
  useBackButtonClose(compraBatchAberto)

  // "Vendas feitas" mirrors the batch layout: each sale is a collapsible batch
  // (one order from a buyer, holding many units). Separate map from the buyer
  // side so the two lists expand independently.
  // Histórico de entregas: cards fechados por padrão; o Back do celular
  // fecha os abertos antes de sair da aba (mesmo esquema das vendas).
  const entregasExpandidas = ref<Record<string, boolean>>({})
  // 2026-10-27: as entregas moram dentro do card de quem entregou (dropdown
  // por entregador). Este mapa diz quais cards estão abertos; o de cima, quais
  // gavetas de entrega estão abertas dentro deles.
  const entregadoresAbertos = ref<Record<string, boolean>>({})
  // Fila de Entregas pendentes (2026-11-19): mesmas gavetas do histórico, sem
  // o agrupamento por entregador — aqui só a lista de ids abertos.
  const entregasPendentesAbertas = ref<string[]>([])
  function toggleEntregador(chave: string) {
    entregadoresAbertos.value[chave] = !entregadoresAbertos.value[chave]
  }
  /** Nomes (ids) das gavetas abertas de um entregador — o que o n-collapse recebe. */
  function entregasAbertasDe(chave: string): string[] {
    return entregasDe(chave).map((e) => e.id).filter((id) => !!entregasExpandidas.value[id])
  }
  /** O n-collapse devolveu a lista de abertas desse entregador: grava no mapa. */
  function setEntregasAbertas(chave: string, nomes: Array<string | number>) {
    const abertas = new Set(nomes.map(String))
    for (const e of entregasDe(chave)) entregasExpandidas.value[e.id] = abertas.has(e.id)
  }
  // O Back do celular fecha primeiro as gavetas e os cards abertos, depois sai.
  const entregaBatchAberto = computed<boolean>({
    get: () => Object.values(entregasExpandidas.value).some(Boolean) || Object.values(entregadoresAbertos.value).some(Boolean) || entregasPendentesAbertas.value.length > 0,
    set: (v) => { if (!v) { entregasExpandidas.value = {}; entregadoresAbertos.value = {}; entregasPendentesAbertas.value = [] } },
  })
  useBackButtonClose(entregaBatchAberto)
  const vendasExpandidas = ref<Record<string, boolean>>({})
  function toggleVenda(id: string) {
    vendasExpandidas.value[id] = !vendasExpandidas.value[id]
  }
  // Same back-button behaviour on the seller side.
  const vendaBatchAberto = computed<boolean>({
    get: () => Object.values(vendasExpandidas.value).some(Boolean),
    set: (v) => { if (!v) vendasExpandidas.value = {} },
  })
  useBackButtonClose(vendaBatchAberto)
  onBeforeRouteLeave(() => {
    const abertos = {
      compras: Object.keys(comprasExpandidas.value).filter((id) => comprasExpandidas.value[id]),
      vendas: Object.keys(vendasExpandidas.value).filter((id) => vendasExpandidas.value[id]),
    }
    try {
      if (abertos.compras.length || abertos.vendas.length) {
        sessionStorage.setItem(LOTES_ABERTOS_KEY, JSON.stringify(abertos))
      }
    } catch { /* storage indisponível — só não reabre na volta */ }
    comprasExpandidas.value = {}
    vendasExpandidas.value = {}
  })

  /** Reabre os lotes que estavam expandidos antes do desvio (ver acima). */
  function restaurarLotesAbertos() {
    try {
      const raw = sessionStorage.getItem(LOTES_ABERTOS_KEY)
      if (!raw) return
      sessionStorage.removeItem(LOTES_ABERTOS_KEY)
      const abertos = JSON.parse(raw) as { compras?: string[]; vendas?: string[] }
      for (const id of abertos.compras ?? []) comprasExpandidas.value[id] = true
      for (const id of abertos.vendas ?? []) vendasExpandidas.value[id] = true
    } catch { /* nada a restaurar */ }
  } // GET /auth/profile/whatsapp respondeu 2xx
  async function loadWhatsapps() {
    try {
      const r = await api.get('/auth/profile/whatsapp')
      if (r.ok) { whatsapps.value = await r.json(); whatsappsOk.value = true }
    } catch { /* ignore */ }
  } // GET /auth/profile/full respondeu 2xx
  async function loadCpf() {
    try {
      const r = await api.get('/auth/profile/full')
      if (r.ok) {
        const perfil = await r.json()
        temCpf.value = somenteDigitos(perfil?.cpf).length === 11
        nomePerfil.value = String(perfil?.nome ?? '').trim()
        temNome.value = nomePerfil.value.length >= 2
        cpfOk.value = true
      }
    } catch { /* ignore */ }
  }
  // Sem a opção "sem endereço": a retirada no local é regional como a entrega
  // local, e aferir isso exige um destino — o backend recusa a compra sem
  // endereco_id (ver CompraService.createFromCart).
  async function loadEnderecos() {
    try {
      const r = await api.get('/auth/profile/enderecos')
      if (r.ok) { enderecos.value = await r.json(); enderecosOk.value = true }
      // Endereço padrão = o primeiro do comprador: sem isso o checkout nascia
      // em "sem endereço" e pulava o frete SILENCIOSAMENTE — um vendedor/grupo
      // com taxa de entrega configurada nunca a recebia. Retirada continua
      // disponível, mas como escolha explícita.
      const primeiro = enderecos.value[0]
      if (enderecoSel.value == null && primeiro) {
        enderecoSel.value = primeiro.id
      }
    } catch { /* ignore */ }
  }

  // Novo produto modal
  const showNovoModal = ref(false)
  const novoForm = ref<{
    titulo: string; descricao: string;
    unidades_tipo: NovaVariante[];
    semente_crioula: boolean; is_doacao: boolean; compliance_attested: boolean;
    /** D80: origem animal + registro da inspeção sanitária. */
    origem_animal: boolean; registro_sanitario: string;
    enviavel_correios: boolean;
    perecivel: boolean | null;
    /** Etiquetas (2026-10-26). */
    tags: string[];
    peso_gramas: number | null; altura_cm: number | null; largura_cm: number | null; comprimento_cm: number | null;
    atividade_ids: string[];
    /** D42: null = automático (herda da produção vinculada / do grupo). */
    responsavel_pessoa_id: string | null;
  }>({
    titulo: '', descricao: '',
    unidades_tipo: [blankVariante()],
    // Ordinary listing by default; the seller opts in to "semente crioula".
    semente_crioula: false, is_doacao: false, compliance_attested: false,
    origem_animal: false, registro_sanitario: '',
    // Frete: perecível por default (não vai pelos Correios).
    enviavel_correios: false,
    // Perecível: pergunta obrigatória (sem default — o vendedor responde).
    perecivel: null,
    peso_gramas: null, altura_cm: null, largura_cm: null, comprimento_cm: null,
    // Optional provenance links (the atividades this product came from).
    atividade_ids: [],
    responsavel_pessoa_id: null,
  })
  const novoImagemIds = ref<string[]>([])
  const novoImagemPreviews = ref<string[]>([])

  // ── Provenance link (atividade) ─────────────────────────────────────────────
  // The seller can tie a listing to one OR MORE atividades (2026-09-06) — the
  // plantio, colheita and/or fabricação the product came from (the chain
  // colheita ← plantio also shows on each atividade page via `origem`). The list is the seller's own records
  // (GET /auth/atividades), loaded when the create/edit modal opens — under the
  // grupo lens that lists ONLY the grupo's records, so a group listing can't
  // point at personal production. Linking promotes the chosen record to
  // `public` server-side so buyers can open it — the modal copy makes that
  // explicit.
  const meusAtividades = ref<ProvenanciaOpcao[]>([])
  const provenanciaCarregada = ref(false)
  async function carregarProvenancia() {
    if (provenanciaCarregada.value) return
    try {
      const r = await api.get('/auth/atividades')
      if (r.ok) {
        const rows = await r.json()
        // Só produção que tem card em Produção (pendurada num produto, 2026-10-26).
        meusAtividades.value = (Array.isArray(rows) ? rows : []).filter((a: any) => !!a.produto_artesanal).map((a: any) => ({
          id: a.id, tipo: a.tipo, subtipo: a.subtipo ?? null,
          // De que lente é (2026-10-26): a lista guardada entre recargas pode
          // ser de outra lente; o seletor só oferece as da lente atual.
          grupo_id: a.grupo_id ?? null,
          // O nome próprio: o do produto.
          nome: a.produto_artesanal?.nome ?? null,
          data: a.data ?? null, visibility: a.visibility,
          tem_foto: !!a.imagem_url,
        }))
      }
    } catch { /* non-fatal — the select just stays empty */ }
    finally { provenanciaCarregada.value = true }
  }

  // ── Sementes crioulas authorization gate ────────────────────────────────────
  // Cached "is this user authorized to sell sementes crioulas?" check. Lazily
  // fetched the first time the seller ticks the semente checkbox; the result is
  // cached for the modal's lifetime (`abrirNovoProduto` resets it).
  //
  // Two reasons we don't show the compliance-attestation callout unconditionally:
  //   1. If the user isn't authorized, ticking the legal-attestation box does
  //      nothing — the server-side gate in `produtoVendaService.create` would
  //      reject anyway.
  //   2. We want to route unauthorized users into the request flow *before*
  //      they fill out the rest of the form (matches "Open authorization modal
  //      directly" UX answer).
  const sementesAuthorized = ref(false)
  const sementesAuthChecked = ref(false)
  async function ensureSementesAuthChecked() {
    if (sementesAuthChecked.value) return
    try {
      const r = await api.get('/auth/sementes/autorizacao/status')
      if (r.ok) {
        const data = await r.json()
        sementesAuthorized.value = data?.authorized === true
      }
    } catch { /* fall through — treat as unauthorized */ }
    finally { sementesAuthChecked.value = true }
  }
  // A lista de compras muda de dona com a lente (pessoal ↔ "Compras do grupo",
  // nunca união): trocar a lente dentro do Mercado recarrega.
  watch(() => grupoContexto.value?.id ?? null, () => { void loadMinhasCompras() })
  // Mesmo desenho de Compras feitas: o que foi carregado, quantas vendas
  // encerradas mais antigas ficaram no servidor, e a data da primeira venda de
  // todas (o CSV "desde o começo" precisa dela).
  // Minhas Vendas, lente pessoal (2026-11-19): as vendas de grupo não vêm na
  // lista pessoal (o servidor separa), então o que a pessoa tem para colher num
  // grupo chega por um endpoint à parte e vira um aviso por grupo, com o nome,
  // que troca a lente e abre as Nossas Vendas dele.
  const pendenciasColheitaDeGrupo = ref<{ grupo_id: string; nome: string; colher: number; aguardando: number }[]>([])
  async function carregarPendenciasColheitaDeGrupo() {
    if (grupoContexto.value) { pendenciasColheitaDeGrupo.value = []; return }
    try {
      const r = await api.get('/auth/compras/vendas/pendencias-grupos')
      const body = r.ok ? await r.json() : []
      pendenciasColheitaDeGrupo.value = Array.isArray(body) ? body : []
    } catch { pendenciasColheitaDeGrupo.value = [] }
  }
  let vendasDesdeCarregado: number | null | undefined = undefined
  const vendasMaisAntigas = ref(0)
  const vendasPrimeiraEm = ref<number | null>(null)
  /** `silencioso`: recarrega sem trocar a lista pelo indicador de carga (ver loadMinhasCompras). */
  async function irMinhasVendas(silencioso = false) {
    venderView.value = 'vendas'
    if (!silencioso) loadingPedidos.value = true
    void carregarPendenciasColheitaDeGrupo()
    // Carga por período, como em Compras feitas (ver loadMinhasCompras).
    const desde = vendasFromDate.value
    try {
      const r = await api.get(`/auth/compras/vendas${recortePedidosQuery(desde, vendasExpandidas.value, vendas.value)}`)
      const body = r.ok ? await r.json() : []
      if (Array.isArray(body)) {
        vendas.value = body
        vendasMaisAntigas.value = 0
        vendasPrimeiraEm.value = null
      } else {
        vendas.value = Array.isArray(body?.itens) ? body.itens : []
        vendasMaisAntigas.value = Number(body?.mais_antigos) || 0
        const t = body?.primeira_em ? new Date(body.primeira_em).getTime() : NaN
        vendasPrimeiraEm.value = Number.isFinite(t) ? t : null
      }
      if (r.ok) vendasDesdeCarregado = desde
    }
    finally { loadingPedidos.value = false }
    // O recorte default (7 dias) nunca pode esconder a lista inteira: quem tem
    // vendas, mas nenhuma na última semana, abriria a aba num vazio que parece
    // bug, não filtro. Enquanto o usuário não mexeu no período, se a janela
    // default não contém nada — ou não contém o pedido que um deep-link de
    // notificação mandou abrir expandido — o recorte cai para "Tudo".
    if (!vendasFiltro.tocado() && (vendas.value.length > 0 || vendasMaisAntigas.value > 0)) {
      const visiveis = vendasPeriodo.value
      const deepLinkEscondido = Object.keys(vendasExpandidas.value).some((id) =>
        vendasExpandidas.value[id] && vendas.value.some((c) => c.id === id) && !visiveis.some((c) => c.id === id))
      if (visiveis.length === 0 || deepLinkEscondido) {
        vendasPreset.value = 'all'
        vendasFromDate.value = null
        vendasToDate.value = null
      }
    }
  }
  // ── Cancelar pedido (Minhas Compras) ────────────────────────────────────────
  // Cancelar libera o estoque reservado e encerra o pedido, então passa por uma
  // confirmação — mesmo padrão dos outros confirms do view. Ref nullable
  // bridgeada para um boolean writable para o Back do celular fechar o modal.
  const compraToCancel = ref<Compra | null>(null)
  const cancelandoCompra = ref(false)
  const cancelMotivo = ref<'desistencia' | 'outro'>('desistencia')
  const cancelNota = ref('')
  const compraCancelOpen = computed<boolean>({
    get: () => compraToCancel.value !== null,
    set: (v) => { if (!v) compraToCancel.value = null },
  })
  useBackButtonClose(compraCancelOpen)

  function cancelar(c: Compra) {
    compraToCancel.value = c
  }

  async function confirmarCancelamento() {
    const c = compraToCancel.value
    if (!c || cancelandoCompra.value) return
    cancelandoCompra.value = true
    try {
      const r = await api.post(`/auth/compras/${c.id}/cancelar`, {
        motivo: cancelMotivo.value,
        nota: cancelMotivo.value === 'outro' ? cancelNota.value.trim() : null,
      })
      if (r.ok) {
        message.success('Pedido cancelado')
        compraToCancel.value = null
        cancelMotivo.value = 'desistencia'
        cancelNota.value = ''
        irMinhasCompras()
      } else {
        const body = await r.json().catch(() => ({}))
        message.error(body?.error ?? 'Não foi possível cancelar')
      }
    } catch { message.error('Erro de conexão') }
    finally { cancelandoCompra.value = false }
  }
  // ── "Não recebi" confirm modal ─────────────────────────────────────────────
  // The buyer's "Não recebi" button is destructive in tone (the seller gets a
  // notification + the order shows a dispute tag), so we route it through a
  // confirm dialog instead of POSTing on first tap. `compraNaoRecebi` is null
  // when the modal is closed; `enviandoNaoRecebi` disables the confirm button
  // during the in-flight POST so a fast double-tap can't double-report.
  const compraNaoRecebi = ref<Compra | null>(null)
  const enviandoNaoRecebi = ref(false)
  // Mobile/system back closes the "Não recebi" confirmation dialog.
  const compraNaoRecebiOpen = computed<boolean>({
    get: () => compraNaoRecebi.value !== null,
    set: (v) => { if (!v) compraNaoRecebi.value = null },
  })
  useBackButtonClose(compraNaoRecebiOpen)

  /** Returns true if any item in the order has been flagged by the buyer. */
  /** Form da nota (anexar/trocar) aberto por venda — o checkbox "Nota fiscal"
   *  da fileira do workflow é quem liga/desliga. */
  const notaVendaAberta = ref<Record<string, boolean>>({})

  function naoRecebi(c: Compra) {
    compraNaoRecebi.value = c
  }
  function cancelarNaoRecebi() {
    compraNaoRecebi.value = null
  }
  async function confirmarNaoRecebi() {
    const c = compraNaoRecebi.value
    if (!c) return
    // "Não recebi" reports the whole *batch*, so flag every item still unflagged.
    // Reporting only the first item (as before) made the seller see a single line
    // marked instead of the batch as "Comprador não recebeu".
    const itens = (c.itens ?? []).filter((i) => !i.nao_entregue)
    if (itens.length === 0) { compraNaoRecebi.value = null; return }
    enviandoNaoRecebi.value = true
    try {
      const results = await Promise.all(
        itens.map((item) =>
          api.post(`/auth/compras/${c.id}/itens/${item.id}/nao-entregue`, { note: 'Não recebido' }),
        ),
      )
      if (results.every((r) => r.ok)) {
        message.success('Reportado ao vendedor')
      } else {
        message.warning('Alguns itens não puderam ser reportados')
      }
      compraNaoRecebi.value = null
      irMinhasCompras()
    } finally { enviandoNaoRecebi.value = false }
  }

  // ── Status filter chips above the vendas list ──────────────────────────────
  // `null` ⇒ "Todos" (no filter). Counts are computed from the *unfiltered*
  // vendas array so each chip can show e.g. "Pago (3)" — the seller sees
  // where the workload is without having to click through.
  const vendasStatusFiltro = ref<string | null>(null)
  // ── Período das vendas — mesmo idioma de Minhas finanças e do histórico de
  // entregas: presets + dois pickers, recorte todo no cliente sobre a lista já
  // carregada. Default: últimos 7 dias (padrão do app inteiro); "Tudo" fica a
  // um toque para quem procura um pedido antigo.
  // Período de Vendas feitas: ver usePeriodoFiltro.
  const vendasFiltro = usePeriodoFiltro()
  const { preset: vendasPreset, from: vendasFromDate, to: vendasToDate, aplicar: aplicarVendasPreset, aoMudarData: onVendasDateChange } = vendasFiltro
  // O período foi alargado para antes do que está carregado (ou para "Tudo"):
  // busca de novo (ver irMinhasVendas). Fica aqui, depois de `vendasFromDate`
  // existir.
  watch(vendasFromDate, (novo) => {
    if (vendasDesdeCarregado === undefined || vendasDesdeCarregado === null) return
    if (venderView.value !== 'vendas') return
    if (novo == null || novo < vendasDesdeCarregado) void irMinhasVendas()
  })
  // Período primeiro: os chips de status contam sobre este recorte. A data é a
  // DO PEDIDO (`criado_em`) — a mesma que o card mostra e a mesma de Minhas
  // compras. Antes era a da última alteração (baixa, entrega, reembolso…): a
  // operadora filtrava 27/10 e via vendas escritas "26/10" (2026-10-27).
  const vendasPeriodo = computed(() => {
    const from = vendasFromDate.value
    const to = vendasToDate.value
    if (from == null && to == null) return vendas.value
    const DIA = 24 * 60 * 60 * 1000
    return vendas.value.filter((c) => {
      const t = new Date(c.criado_em).getTime()
      return (from == null || t >= from) && (to == null || t < to + DIA)
    })
  })
  // Venda PENDENTE (toggle, 2026-10-27): comprovante já enviado e a venda ainda
  // não chegou ao fim — nem entregue, nem cancelada, nem reembolsada. Devolução
  // solicitada conta (está esperando o reembolso).
  const VENDA_ENCERRADA = new Set(['entregue', 'cancelado', 'reembolsado'])
  function vendaPendente(c: Compra): boolean {
    if (VENDA_ENCERRADA.has(c.status)) return false
    if (c.status === 'pending') return !!c.pix?.comprovante
    return true
  }
  // 'todas' = nenhum botão aceso (lista o recorte inteiro). Chega-se nele
  // tocando de novo no botão que está aceso.
  const vendasModo = ref<'todas' | 'pendentes' | 'entregues' | 'canceladas'>('pendentes')
  // ── Arrependimento (CDC art. 49) ────────────────────────────────────────────
  // Comprador: modal "Quero devolver" (motivo opcional) → POST /devolucao.
  // Vendedor: Aceitar (reembolso integral — o direito é potestativo, não há
  // recusa) e, em caso de abuso claro, denunciar o comprador à moderação.
  // Enquanto a devolução está em análise o repasse fica travado no servidor.
  const showDevolucaoModal = ref(false)
  const showDenunciaCompradorModal = ref(false)
  const devolucaoTarget = ref<Compra | null>(null)
  const devolucaoMotivo = ref('')
  const denunciaCompradorMotivo = ref<string | null>(null)
  const denunciaCompradorDetalhe = ref('')
  const devolucaoBusy = ref<string | null>(null)
  useBackButtonClose(showDevolucaoModal)
  useBackButtonClose(showDenunciaCompradorModal)

  // Devolução por item (2026-11-24): id do item → quantas unidades voltam
  // (0 = não marcado). Só depois da entrega; antes dela é o pedido inteiro.
  const devolucaoSel = ref<Record<string, number>>({})
  const devolucaoPorItem = computed(() => devolucaoTarget.value?.status === 'entregue')
  const devolucaoQtdEscolhida = computed(() => Object.values(devolucaoSel.value).reduce((s, n) => s + (n || 0), 0))
  /** Com o que está marcado, o pedido inteiro volta? (aí o frete volta junto) */
  const devolucaoPedidoInteiro = computed(() => {
    const c = devolucaoTarget.value
    if (!c || !c.itens.length) return false
    return c.itens.every((i) => (i.devolvido ?? 0) + (i.devolucao_pendente ?? 0) + (devolucaoSel.value[i.id] ?? 0) >= i.quantidade)
  })
  const devolucaoValorEscolhido = computed(() => {
    const c = devolucaoTarget.value
    if (!c) return 0
    if (devolucaoPedidoInteiro.value) return Math.round(((c.pix?.valor ?? c.total ?? 0) - (c.devolucao?.devolvido_valor ?? 0)) * 100) / 100
    return Math.round(c.itens.reduce((s, i) => s + (i.preco_unitario ?? 0) * (devolucaoSel.value[i.id] ?? 0), 0) * 100) / 100
  })
  function devolucaoMarcarTodos() {
    const c = devolucaoTarget.value
    if (!c) return
    devolucaoSel.value = Object.fromEntries(c.itens.map((i) => [i.id, i.pode_devolver ?? 0]))
  }
  function abrirDevolucao(c: Compra) {
    devolucaoTarget.value = c
    devolucaoMotivo.value = ''
    // Um item só, uma unidade só: não há o que escolher, já vem marcado.
    const devolviveis = c.itens.filter((i) => (i.pode_devolver ?? 0) > 0)
    devolucaoSel.value = devolviveis.length === 1 && (devolviveis[0].pode_devolver ?? 0) === 1 ? { [devolviveis[0].id]: 1 } : {}
    showDevolucaoModal.value = true
  }
  async function confirmarDevolucao() {
    const c = devolucaoTarget.value
    if (!c) return
    devolucaoBusy.value = c.id
    try {
      const itens = devolucaoPorItem.value
        ? Object.entries(devolucaoSel.value).filter(([, n]) => n > 0).map(([compra_produto_id, quantidade]) => ({ compra_produto_id, quantidade }))
        : null
      if (devolucaoPorItem.value && !itens?.length) { message.warning('Marque ao menos um item para devolver'); return }
      const r = await api.post(`/auth/compras/${c.id}/devolucao`, { motivo: devolucaoMotivo.value.trim() || null, ...(itens ? { itens } : {}) })
      const data = await r.json().catch(() => ({}))
      if (!r.ok) { message.error(data?.error ?? 'Falha ao solicitar devolução'); return }
      message.success('Devolução solicitada — combine a entrega de volta pelo chat.')
      showDevolucaoModal.value = false
      await loadMinhasCompras()
    } catch { message.error('Erro de conexão') }
    finally { devolucaoBusy.value = null }
  }


  function abrirDenunciaComprador(c: Compra) {
    devolucaoTarget.value = c
    denunciaCompradorMotivo.value = null
    denunciaCompradorDetalhe.value = ''
    showDenunciaCompradorModal.value = true
  }
  async function confirmarDenunciaComprador() {
    const c = devolucaoTarget.value
    const compradorId = c?.comprador?.id
    if (!c || !compradorId || !denunciaCompradorMotivo.value) return
    devolucaoBusy.value = c.id
    try {
      const r = await api.post(`/auth/usuarios/${compradorId}/denuncias`, {
        motivo: denunciaCompradorMotivo.value,
        detalhe: `[${c.status === 'devolucao_solicitada' ? 'Devolução do pedido' : 'Pedido'} ${c.id.slice(0, 8)}] ${denunciaCompradorDetalhe.value.trim()}`.trim(),
        // D56: a moderação abre o pedido e os comprovantes direto da fila.
        compra_id: c.id,
      })
      const data = await r.json().catch(() => ({}))
      if (!r.ok) { message.error(data?.error ?? 'Falha ao enviar denúncia'); return }
      message.success('Denúncia enviada — a moderação vai analisar a conta do comprador.')
      showDenunciaCompradorModal.value = false
    } catch { message.error('Erro de conexão') }
    finally { devolucaoBusy.value = null }
  }

  /** Vendedor anexou o comprovante do reembolso — reflete no card sem recarregar
   *  (reenviar zera a confirmação do comprador, igual ao servidor). */
  /** Substitui o pedido nas listas (compras e vendas) pelo DTO devolvido pelo servidor. */
  function aplicarCompraAtualizada(nova: Compra | null | undefined) {
    if (!nova?.id) return
    for (const lista of [compras, vendas]) {
      const i = lista.value.findIndex((x) => x.id === nova.id)
      if (i >= 0) lista.value.splice(i, 1, nova)
    }
  }
  // Comprador: "Recebi o reembolso" → confirm (modal, Back do celular fecha) →
  // POST /reembolso-confirmar; o servidor avisa a parte vendedora.
  const reembolsoConfirmando = ref<string | null>(null)
  const showConfirmarReembolso = ref(false)
  const confirmarReembolsoCompra = ref<Compra | null>(null)
  useBackButtonClose(showConfirmarReembolso)
  function abrirConfirmarReembolso(c: Compra) {
    confirmarReembolsoCompra.value = c
    showConfirmarReembolso.value = true
  }
  async function confirmarReembolsoDoModal() {
    const c = confirmarReembolsoCompra.value
    if (!c) return
    await confirmarReembolso(c)
    showConfirmarReembolso.value = false
  }
  async function confirmarReembolso(c: Compra) {
    if (reembolsoConfirmando.value) return
    reembolsoConfirmando.value = c.id
    try {
      const r = await api.post(`/auth/compras/${c.id}/reembolso-confirmar`, {})
      const data = await r.json().catch(() => ({}))
      if (r.ok) {
        message.success('Reembolso confirmado — o vendedor foi avisado')
        c.reembolso = data?.reembolso ?? { ...(c.reembolso ?? { comprovante: null }), confirmado_em: new Date().toISOString(), contestado_em: null, contestado_nota: null }
      } else message.error(data?.error ?? 'Não foi possível confirmar o reembolso')
    } catch { message.error('Erro de conexão') }
    finally { reembolsoConfirmando.value = null }
  }
  // Comprador: "Não recebi o reembolso" → POST /reembolso-contestar (nota
  // opcional); o servidor avisa a parte vendedora. Flag, não status.
  const showContestarReembolso = ref(false)
  const contestarReembolsoCompra = ref<Compra | null>(null)
  const contestarReembolsoNota = ref('')
  const contestarReembolsoBusy = ref(false)
  useBackButtonClose(showContestarReembolso)
  function abrirContestarReembolso(c: Compra) {
    contestarReembolsoCompra.value = c
    contestarReembolsoNota.value = ''
    showContestarReembolso.value = true
  }
  async function confirmarContestarReembolso() {
    const c = contestarReembolsoCompra.value
    if (!c || contestarReembolsoBusy.value) return
    contestarReembolsoBusy.value = true
    try {
      const r = await api.post(`/auth/compras/${c.id}/reembolso-contestar`, { nota: contestarReembolsoNota.value.trim() || null })
      const data = await r.json().catch(() => ({}))
      if (r.ok) {
        message.success('Contestação registrada — o vendedor foi avisado')
        c.reembolso = data?.reembolso ?? { ...(c.reembolso ?? { comprovante: null, confirmado_em: null }), contestado_em: new Date().toISOString(), contestado_nota: contestarReembolsoNota.value.trim() || null }
        showContestarReembolso.value = false
      } else message.error(data?.error ?? 'Não foi possível contestar o reembolso')
    } catch { message.error('Erro de conexão') }
    finally { contestarReembolsoBusy.value = false }
  }

  // ── Vender / anúncios ────────────────────────────────────────────────────────
  async function irMeusAnuncios() {
    venderView.value = 'anuncios'
    loadingAnuncios.value = true
    try {
      const r = await api.get('/auth/produtos/meus')
      if (r.ok) meusAnuncios.value = await r.json()
      else {
        meusAnuncios.value = []
        // A 403 under the lens is "no grant on produtos": the access tag and
        // the empty state already say it — a red toast on top reads as a bug.
        // Any other failure still surfaces its real reason.
        if (r.status !== 403) {
          const body = await r.json().catch(() => ({}))
          message.error(body?.error ?? 'Não foi possível carregar os anúncios')
        }
      }
    } finally { loadingAnuncios.value = false }
  }

  // ── Lens: fila de aprovação de anúncios do grupo ────────────────────────────
  const pendentesAprovacao = ref<Produto[]>([])
  const loadingAprovacao = ref(false)
  const aprovacaoErro = ref<string | null>(null)

  async function irAprovarAnuncios() {
    venderView.value = 'aprovar'
    loadingAprovacao.value = true
    aprovacaoErro.value = null
    try {
      const r = await api.get('/auth/produtos/aprovacao')
      if (r.ok) pendentesAprovacao.value = await r.json()
      else {
        const body = await r.json().catch(() => ({}))
        pendentesAprovacao.value = []
        aprovacaoErro.value = body?.error ?? 'Você não tem permissão para aprovar anúncios deste grupo.'
      }
    } catch {
      aprovacaoErro.value = 'Erro de conexão'
    } finally {
      loadingAprovacao.value = false
    }
  }
  const entregasHistorico = ref<EntregaFeita[]>([])

  // ── Histórico: recortes por período / método / entregador ───────────────────
  // Tudo no cliente: o GET devolve o histórico inteiro, então período (mesmo
  // idioma de Minhas finanças: presets + dois pickers simples — dois pickers
  // para fugir da máquina de estados frágil do daterange), método (chips) e
  // entregador (tocar no card do resumo) só fatiam a lista já carregada.
  // Período do histórico de entregas: ver usePeriodoFiltro.
  const histFiltro = usePeriodoFiltro()
  const { preset: histPreset, from: histFromDate, to: histToDate, aplicar: aplicarHistPreset, aoMudarData: onHistDateChange } = histFiltro
  const histMetodoFiltro = ref<'local' | 'correios' | 'retirada' | null>(null)
  // Quem pagou a postagem (venda de grupo pelos Correios): 'membro' = do bolso
  // (o grupo reembolsa), 'grupo' = caixa do grupo.
  const histPagoPorFiltro = ref<'membro' | 'grupo' | null>(null)
  // Período primeiro: contador e chips contam sobre este recorte. Entregas sem
  // carimbo de entrega (evento antigo sem `entregar`) só aparecem no "Tudo" —
  // não há como situá-las num intervalo.
  const historicoPeriodo = computed(() => {
    const from = histFromDate.value
    const to = histToDate.value
    if (from == null && to == null) return entregasHistorico.value
    return entregasHistorico.value.filter((e) => {
      if (!e.entregue_em) return false
      const t = new Date(e.entregue_em).getTime()
      return (from == null || t >= from) && (to == null || t < to + DIA_MS)
    })
  })
  const historicoPorMetodo = computed(() => {
    const porMetodo = histMetodoFiltro.value ? historicoPeriodo.value.filter((e) => e.frete_metodo === histMetodoFiltro.value) : historicoPeriodo.value
    return histPagoPorFiltro.value ? porMetodo.filter((e) => e.frete_custo_pago_por === histPagoPorFiltro.value) : porMetodo
  })
  /** As entregas de um entregador no recorte, mais recentes primeiro. */
  function entregasDe(chave: string): EntregaFeita[] {
    return historicoPorMetodo.value.filter((e) => (e.entregador?.id ?? 'sistema') === chave)
  }
  /** Origem do pré-preenchimento (botão "anunciar" do card da produção); null = modal em branco. */
  const novoOrigem = ref<AnunciarPrefill | null>(null)

  async function abrirNovoProduto(origem: AnunciarPrefill | null = null) {
    // Só aceita um pacote de verdade. O botão "+ Anunciar produto" chamava a
    // função sem parênteses e o Vue passava o evento do clique aqui: a função
    // achava que era o pacote, quebrava ao ler `atividade_ids` e a janela nunca
    // abria — "clico e nada acontece" (2026-10-26).
    const prefill: AnunciarPrefill | null = origem && typeof origem === 'object' && Array.isArray((origem as AnunciarPrefill).atividade_ids) ? origem : null
    // Tier 0 do onboarding: anunciar exige o cadastro de vendedor aprovado
    // (fila de moderação). Checado a cada abertura — o usuário pode ter sido
    // aprovado entre uma tentativa e outra. Se não liberado, abre o onboarding
    // ("Quero vender") no lugar do modal de anúncio.
    // Sob a lente de um grupo o cadastro de vendedora da PESSOA não entra
    // (D152, 2026-12-20): quem pediu a venda do grupo já informou nome, CPF e
    // documento, e abrir o "Quero vender" aqui pedia tudo de novo. Pelo grupo
    // valem a venda do grupo aprovada (logo abaixo) e a identidade (a lente).
    if (!grupoContexto.value) {
      try {
        const r = await api.get('/auth/vendedor/tier')
        if (r.ok) {
          const t = await r.json()
          if (!t?.anunciar?.liberado) {
            showVendedorOnboarding.value = true
            return
          }
        }
      } catch { /* rede fora: deixa o backend barrar na criação */ }
    }
    // Anúncio grupo-branded: além da aprovação pessoal, o GRUPO precisa da
    // autorização de venda da plataforma — solicitada pelo dono na página do
    // grupo, aprovada na aba Grupos do /moderacao. Explica em vez de deixar o
    // formulário inteiro ser preenchido para falhar no envio.
    if (grupoContexto.value?.id) {
      try {
        const rg = await api.get(`/auth/grupos/${grupoContexto.value.id}/vendedor-autorizacao/status`)
        if (rg.ok) {
          const st = await rg.json()
          // 2026-12-13: em vez de só avisar, abre o formulário "Vender pelo
          // grupo", que mostra o que falta e manda o pedido. Também abre para
          // grupo autorizado que ainda não completou endereço, entrega, Pix,
          // cadastro fiscal ou dia do repasse (o servidor recusaria o anúncio).
          const falta = st?.requisitos_grupo ? Object.entries(st.requisitos_grupo).some(([k, v]) => k !== 'despacho_sem_conta' && v === false) : false
          if (!st?.autorizado || falta) {
            showGrupoVendedorOnboarding.value = true
            return
          }
        }
      } catch { /* rede fora: o servidor barra na criação */ }
    }
    novoForm.value = {
      titulo: '', descricao: '',
      unidades_tipo: [blankVariante()],
      // Ordinary listing by default; the seller opts in to "semente crioula".
      semente_crioula: false, is_doacao: false, compliance_attested: false,
      origem_animal: false, registro_sanitario: '',
      enviavel_correios: false,
      perecivel: null,
      tags: [],
      peso_gramas: null, altura_cm: null, largura_cm: null, comprimento_cm: null,
      atividade_ids: [],
      responsavel_pessoa_id: null,
    }
    provenanciaCarregada.value = false
    void carregarProvenancia()
    // Force a fresh authorization check on every open (the user may have been
    // approved between opens). Because `semente_crioula` now starts true, the
    // toggle-watch won't fire — so kick the check off here directly.
    sementesAuthChecked.value = false
    sementesAuthorized.value = false
    void ensureSementesAuthChecked()
    novoImagemIds.value = []
    novoImagemPreviews.value = []
    // Vindo do card da produção: nome, descrição, fotos (as enviadas por quem
    // anuncia), as produções para o vínculo e, sob a lente, a responsável. O
    // anúncio nasce vinculado — é o único caminho de cadastro que vincula
    // (2026-10-20 tirou o seletor do modal; aqui a origem é a própria produção).
    novoOrigem.value = prefill
    if (prefill) {
      novoForm.value.titulo = prefill.titulo
      novoForm.value.descricao = prefill.descricao
      novoForm.value.atividade_ids = [...prefill.atividade_ids]
      novoForm.value.responsavel_pessoa_id = grupoContexto.value ? prefill.responsavel_pessoa_id : null
      novoImagemIds.value = prefill.imagens.map((i) => i.imagem_id)
      novoImagemPreviews.value = prefill.imagens.map((i) => i.url)
    }
    void carregarTagsExistentes()
    showNovoModal.value = true
  }

  // ── Sementes authorization request modal ────────────────────────────────────
  // Opened from the "Solicitar autorização" button inside the Anunciar-produto
  // modal when the seller doesn't have an `aprovada` row yet. Collects:
  //   - categoria (Lei 11.326/2006: assentado | indigena | quilombola | outro)
  //   - documentos (image uploads via the same /imagens endpoint produto images
  //     and avatars use; the API attaches them as documento_imagem rows)
  //   - observação (free-text context)
  // POSTs to /auth/sementes/autorizacao; on success closes the modal and
  // shows a toast pointing the user at the moderation queue. The Anunciar
  // modal stays open so the user can keep working on the listing while the
  // review is in flight (next attempt re-checks status).
  // Onboarding de vendedor (Tier 0) — aberto quando o usuário tenta anunciar
  // sem cadastro aprovado; ver components/VendedorOnboarding.vue.
  const showVendedorOnboarding = ref(false)
  const showGrupoVendedorOnboarding = ref(false)
  // Etiquetas do dono da lente (2026-10-26) — sugestões para tocar e colocar.
  const tagsExistentes = ref<{ id: string; nome: string; anuncios: number }[]>([])
  // E as mais usadas na feira inteira (2026-11-19): quem ia escrever "horta" vê
  // "hortaliças" já existindo e toca nela — é o que mantém curto o filtro do feed.
  const tagsDaFeira = ref<EtiquetaDaFeira[]>([])
  async function carregarTagsExistentes() {
    const [minhas, feira] = await Promise.all([
      api.get('/auth/tags').then((r) => (r.ok ? r.json() : [])).catch(() => []),
      api.get('/auth/tags/sugestoes').then((r) => (r.ok ? r.json() : [])).catch(() => []),
    ])
    tagsExistentes.value = Array.isArray(minhas) ? minhas : []
    tagsDaFeira.value = Array.isArray(feira) ? feira : []
  }
  const showEventoPedidoModal = ref(false)
  // Back do celular fecha a linha do tempo em vez de sair do Mercado.
  useBackButtonClose(showEventoPedidoModal)
  const eventoPedidoModal = ref<{ tipo: string; compraId: string } | null>(null)
  function abrirHistoricoCompra(c: Compra) {
    eventoPedidoModal.value = { tipo: 'historico', compraId: c.id }
    showEventoPedidoModal.value = true
  }
  const eventoPedidoCompra = computed(() => eventoPedidoModal.value ? compras.value.find((c) => c.id === eventoPedidoModal.value!.compraId) ?? null : null)
  const eventoPedidoInfo = computed(() => {
    const tipo = eventoPedidoModal.value?.tipo
    if (!tipo) return null
    if (tipo === 'pedido_entregue' && ehDespacho(eventoPedidoCompra.value)) return EVENTO_PEDIDO_POSTADO
    return EVENTO_PEDIDO_INFO[tipo] ?? null
  })
  const eventoPedidoRowAtual = computed(() => {
    const c = eventoPedidoCompra.value
    const tipo = eventoPedidoModal.value?.tipo
    if (!c || !tipo) return null
    const rows = auditoriaRows(c, true)
    const acao = EVENTO_ACAO[tipo]
    for (let i = rows.length - 1; i >= 0; i--) {
      const key = rows[i]?.key
      if (key?.startsWith(`${acao}-`)) return key
    }
    return null
  })

  async function handleDeepLink() {
    const compraId = typeof route.query.compra === 'string' ? route.query.compra : null
    // `?evento=pedido_*`: vem junto do `?compra` nas notificações de mudança
    // de status (sino e push). Além de abrir o pedido, mostra um modal
    // explicando a etapa — quem toca no aviso quer saber "o que aconteceu?".
    const evento = typeof route.query.evento === 'string' ? route.query.evento : null
    // `?notificacoes=1`: junto do `?compra`, quando a compra acabou de ser
    // terminada FORA desta tela (comprovante compartilhado do app do banco,
    // ComprovanteCompartilhado.vue) — oferece o modal "Ative as notificações".
    const oferecerNotificacoes = route.query.notificacoes === '1'
    // `?venda=<compraId>`: deep-link do push "comprovante recebido" — abre
    // Vendas feitas com o lote do pedido já expandido, o comprovante e o botão
    // de baixa na cara. Cada toque a menos aqui é latência de baixa a menos.
    const vendaId = typeof route.query.venda === 'string' ? route.query.venda : null
    const produtoId = typeof route.query.produto === 'string' ? route.query.produto : null
    const anuncioId = typeof route.query.anuncio === 'string' ? route.query.anuncio : null
    // `?anunciar=<produto artesanal>`: o botão "anunciar" do card da produção
    // (2026-10-22) — abre Meus anúncios com o modal já preenchido com o pacote
    // que a tela de Produção deixou no sessionStorage (ver anunciarPrefill.ts).
    // `?anunciar=novo` (2026-12-20): o aviso "venda do grupo aprovada" abre o
    // mesmo modal, vazio, na lente do grupo (não há pacote com esse id).
    const anunciarDe = typeof route.query.anunciar === 'string' ? route.query.anunciar : null
    // `?aba=produtos|compras` opens a specific comprar sub-tab (used by the
    // sub-tab strip the user-profile page teleports into the TopMenu).
    const aba = typeof route.query.aba === 'string' ? route.query.aba : null
    if (compraId) {
      modo.value = 'comprar'
      comprasExpandidas.value[compraId] = true
      await irMinhasCompras()
      // Aviso do comprovante do reembolso (2026-12-22): sem janela — o pedido
      // abre recarregado (irMinhasCompras busca de novo no servidor) e a tela
      // para no comprovante.
      void rolarAteCompra(compraId, evento === 'reembolso_comprovante')
      // Limpa a URL ANTES de abrir a linha do tempo, e espera (2026-11-21). Na
      // ordem inversa o replace caía em cima da entrada de histórico que o
      // Voltar consome para fechar o modal: o Voltar então navegava de volta
      // para ?compra=&evento=, este handler rodava de novo e REABRIA o modal —
      // no celular a linha do tempo "não fechava".
      await router.replace({ query: { ...route.query, compra: undefined, evento: undefined, notificacoes: undefined } })
      if (evento && EVENTO_PEDIDO_INFO[evento]) {
        eventoPedidoModal.value = { tipo: evento, compraId }
        showEventoPedidoModal.value = true
      } else if (oferecerNotificacoes) {
        oferecerNotificacoesDaCompra()
      }
    } else if (vendaId) {
      modo.value = 'vender'
      vendasExpandidas.value[vendaId] = true
      await irMinhasVendas()
      // O chip de status correspondente já selecionado: a notificação é sobre
      // "este pedido nesta etapa", então a lista abre filtrada nela — e o chip
      // vem do estado ATUAL do pedido (não do tipo do aviso), para o card
      // nunca sumir atrás de um filtro de etapa que ele já deixou.
      const venda = vendas.value.find((c) => c.id === vendaId)
      vendasStatusFiltro.value = venda ? chipDaVenda(venda) : null
      if (venda) {
        // O link aponta para ESTA venda: nenhum filtro pode escondê-la. Venda
        // já encerrada (entregue, cancelada, reembolsada — é o caso de quem
        // vem de um repasse) não está entre as pendentes, então o botão aceso
        // passa a ser o de todas as vendas; pendente segue no padrão.
        vendasModo.value = vendaPendente(venda) ? 'pendentes' : 'todas'
        // Período escolhido antes pelo usuário que deixa a venda de fora → Tudo.
        if (!vendasPeriodo.value.some((c) => c.id === vendaId)) {
          vendasPreset.value = 'all'
          vendasFromDate.value = null
          vendasToDate.value = null
        }
        // E a tela rola até o card (já expandido).
        await nextTick()
        setTimeout(() => {
          try { document.getElementById(`venda-card-${vendaId}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' }) } catch { /* sem DOM */ }
        }, 300)
      }
      router.replace({ query: { ...route.query, venda: undefined } })
    } else if (produtoId) {
      // Deep-link to a single product → its dedicated, shareable page.
      router.replace({ name: 'produto', params: { id: produtoId } })
    } else if (anunciarDe) {
      modo.value = 'vender'
      await irMeusAnuncios()
      await router.replace({ query: { ...route.query, anunciar: undefined } })
      await abrirNovoProduto(consumirPrefill(anunciarDe))
    } else if (anuncioId) {
      // `?anuncio=<id>`: notificações do fluxo de aprovação (aguardando /
      // aprovado / reprovado). Quem pode aprovar cai na fila; os demais na
      // própria prateleira — o anúncio está num dos dois lugares.
      modo.value = 'vender'
      if (grupoContexto.value && podeAprovar('produtos')) await irAprovarAnuncios()
      else await irMeusAnuncios()
      router.replace({ query: { ...route.query, anuncio: undefined } })
    } else if (aba === 'inicio') {
      // Abertura do aplicativo (2026-12-07): quem tem anúncio na prateleira ou
      // venda esperando ação abre em Minhas/Nossas vendas; os demais, na
      // vitrine. A pergunta vai ao servidor (vale para a pessoa ou para o grupo
      // da lente); sem resposta, abre na vitrine.
      await router.replace({ query: { ...route.query, aba: undefined } })
      if (await abreEmVendas()) {
        modo.value = 'vender'
        await irMinhasVendas()
      } else {
        modo.value = 'comprar'
        comprarView.value = 'produtos'
      }
    } else if (aba === 'compras' || aba === 'produtos') {
      modo.value = 'comprar'
      if (aba === 'compras') await irMinhasCompras()
      else comprarView.value = 'produtos'
      router.replace({ query: { ...route.query, aba: undefined } })
    } else if (route.query.vender) {
      // `?vender=1` (D95): o aviso "a moderação pediu um documento" abre o
      // formulário "Quero vender", onde estão a mensagem e o campo da foto.
      modo.value = 'vender'
      // Mesma ordem do ?compra: URL limpa primeiro, modal depois.
      await router.replace({ query: { ...route.query, vender: undefined } })
      showVendedorOnboarding.value = true
    } else if (aba === 'vendas') {
      // Deep-link do lembrete matinal de baixas pendentes.
      modo.value = 'vender'
      await irMinhasVendas()
      router.replace({ query: { ...route.query, aba: undefined } })
    }
  }
  watch(() => route.query, () => { handleDeepLink() })

  // Reembolso ao vivo (2026-12-22): o aviso chega pelo canal do sino enquanto
  // a lista está na tela — comprovante anexado (lado de quem comprou),
  // confirmação ou contestação (lado de quem vende). Recarrega em silêncio,
  // sem piscar nem fechar o card aberto; fora dessas duas listas não faz nada.
  const AVISOS_DO_REEMBOLSO = new Set(['reembolso_comprovante', 'pedido_reembolsado', 'reembolso_confirmado', 'reembolso_contestado'])
  const pararAvisosDoReembolso = onRealtime('notificacao', (n) => {
    if (n?.ref_tipo !== 'compra' || !AVISOS_DO_REEMBOLSO.has(n?.tipo)) return
    if (modo.value === 'comprar' && comprarView.value === 'compras') void loadMinhasCompras(true)
    else if (modo.value === 'vender' && venderView.value === 'vendas') void irMinhasVendas(true)
  })
  onBeforeUnmount(pararAvisosDoReembolso)

  return {
    abrirConfirmarReembolso, abrirContestarReembolso, abrirDenunciaComprador, abrirDevolucao,
    abrirHistoricoCompra, abrirNovoProduto, aplicarCompraAtualizada, aplicarHistPreset,
    aplicarVendasPreset, aprovacaoErro, cancelMotivo, cancelNota, cancelandoCompra, cancelar,
    cancelarNaoRecebi, carregarProvenancia, carregarTagsExistentes, compraCancelOpen, compraNaoRecebi,
    compraToCancel, confirmarCancelamento, confirmarContestarReembolso, confirmarDenunciaComprador,
    confirmarDevolucao, confirmarNaoRecebi, confirmarReembolsoCompra, confirmarReembolsoDoModal,
    contestarReembolsoBusy, contestarReembolsoCompra, contestarReembolsoNota, denunciaCompradorDetalhe,
    denunciaCompradorMotivo, devolucaoBusy, devolucaoMarcarTodos, devolucaoMotivo,
    devolucaoPedidoInteiro, devolucaoPorItem, devolucaoQtdEscolhida, devolucaoSel, devolucaoTarget,
    devolucaoValorEscolhido, ensureSementesAuthChecked, entregadoresAbertos, entregasAbertasDe,
    entregasDe, entregasHistorico, entregasPendentesAbertas, enviandoNaoRecebi, eventoPedidoCompra,
    eventoPedidoInfo, eventoPedidoModal, eventoPedidoRowAtual, handleDeepLink, histFiltro, histFromDate,
    histMetodoFiltro, histPagoPorFiltro, histPreset, histToDate, historicoPeriodo, historicoPorMetodo,
    irAprovarAnuncios, irMeusAnuncios, irMinhasVendas, loadCpf, loadEnderecos, loadWhatsapps,
    loadingAnuncios, loadingAprovacao, meusAnuncios, meusAtividades, naoRecebi, notaVendaAberta,
    novoForm, novoImagemIds, novoImagemPreviews, novoOrigem, onHistDateChange, onVendasDateChange,
    pendenciasColheitaDeGrupo, pendentesAprovacao, provenanciaCarregada, reembolsoConfirmando,
    restaurarLotesAbertos, sementesAuthChecked, sementesAuthorized, setEntregasAbertas,
    showConfirmarReembolso, showContestarReembolso, showDenunciaCompradorModal, showDevolucaoModal,
    showEventoPedidoModal, showGrupoVendedorOnboarding, showNovoModal, showVendedorOnboarding,
    tagsDaFeira, tagsExistentes, toggleCompra, toggleEntregador, toggleVenda, vendaPendente,
    vendasExpandidas, vendasFromDate, vendasModo, vendasPeriodo, vendasPreset, vendasPrimeiraEm,
    vendasStatusFiltro, vendasToDate,
  }
}

export type MercadoCompras = ReturnType<typeof useMercadoCompras>
