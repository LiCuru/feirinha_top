<script setup lang="ts">
import ConfirmarAntes from './ConfirmarAntes.vue'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useMessage } from 'naive-ui'
import { abrirNaLente } from '../utils/lente'
import { api } from '../utils/api'
import { formatQuantidadeItem } from '../utils/quantidadeItem'
import { useBackButtonClose } from '../utils/backButtonClose'
import { inicioDoDia } from '../utils/dia'
import { enviarComprovanteRepasseArquivo } from '../utils/comprovante'
import { confirmarArquivo } from '../utils/confirmarArquivo'
import { grupoContexto } from '../stores/GrupoContexto'
import { acessoDe, podeVer, permissoesProntas } from '../stores/GrupoPermissoes'
import AcessoTag from './AcessoTag.vue'
import GrupoAcessoPainel from './GrupoAcessoPainel.vue'
import ComprovantesPix from './ComprovantesPix.vue'
import PixUsado from './PixUsado.vue'
import TituloSticky from './TituloSticky.vue'
import RepassePoliticaInfo from './RepassePoliticaInfo.vue'

// Rateio grupo→produtor do Pix manual — duas faces num componente só, agora
// alternadas por um menu inferior (estilo Mercado):
//  • REPASSES DO GRUPO (lente de grupo, admin com financeiro): pendências por
//    produtor (splits congelados, só compras com a janela do CDC vencida) e
//    lotes já pagos. O admin paga escaneando o QR / copiando o Pix e ENVIA o
//    comprovante — isso registra o pagamento e muda o status num passo só.
//  • MEUS REPASSES (lente pessoal do produtor): lotes recebidos. Com o
//    comprovante anexado o lote está PAGO (2026-11-10) — ninguém cobra
//    confirmação; a pessoa só age se o dinheiro não chegou (comprovante
//    inválido / não recebi). Confirmar o recebimento ficou opcional, só no
//    lote sem comprovante.

interface PendenciaCompra {
  compra_id: string
  valor: number
  entregue_em?: string | null
  liberado_em?: string | null
  /** D53: quando o grupo tinha de pagar; e a semana/o mês que esse repasse cobre (2026-10-22). */
  vence_em?: string | null
  ciclo?: 'semanal' | 'mensal' | null
  ciclo_de?: string | null
  ciclo_ate?: string | null
  /** Papel 'entrega': 'entrega' = frete do Delivery; 'postagem' = reembolso do que pagou nos Correios. */
  tipo?: 'entrega' | 'postagem'
  /** Só em 'postagem': o frete que o comprador pagou (o reembolso é o valor declarado por quem postou). */
  frete_cobrado?: number
}
interface Pendencia {
  produtor: { id: string | null; nome: string | null } | null
  /** Conta favorecida — nula quando a pessoa do grupo não tem conta (D42). */
  produtor_id: string | null
  /** D42: favorecido pessoa do grupo (com ou sem conta). */
  pessoa_id?: string | null
  sem_conta?: boolean
  nome?: string | null
  /**
   * A que título o grupo deve: o quinhão do que a pessoa produziu, ou o frete
   * das entregas na cidade que ela fez. Quem faz as duas coisas aparece duas
   * vezes — são dívidas diferentes, e juntá-las esconderia uma delas.
   */
  papel: 'produtor' | 'entrega'
  pix_key: string | null
  total: number
  compras: PendenciaCompra[]
  copia_cola: string | null
  qr_code_base64: string | null
}
interface Comprovante {
  id: string
  imagem_url: string | null
  enviado_em: string
  is_pdf?: boolean
  conferido?: boolean
  rejeitado_em?: string | null
  motivo?: string | null
  /** Herdado de um lote que este substituiu (pagamento anterior, contestado). */
  herdado_de?: string | null
  herdado_pago_em?: string | null
}
interface VendaItem {
  titulo: string | null
  rotulo: string | null
  unidade: string | null
  quantidade_por_unidade?: number | null
  quantidade: number
  preco_unitario: number
  meu: boolean            // pertence a este produtor (destaque)
}
interface Venda {
  compra_id: string
  valor: number           // quinhão deste produtor nesta venda (destaque)
  /** Papel 'entrega': 'entrega' = frete do Delivery; 'postagem' = reembolso do que pagou nos Correios. */
  tipo?: 'entrega' | 'postagem'
  comprador: { id: string; nome: string | null } | null
  data: string | null
  total: number | null
  status: string | null
  itens: VendaItem[]
}
interface Lote {
  id: string
  grupo: { id: string; nome: string | null } | null
  produtor: { id: string; nome: string | null } | null
  /** D42: pessoa favorecida (com ou sem conta) e o nome de quem recebe. */
  pessoa?: { id: string; nome: string | null; sem_conta: boolean } | null
  favorecido_nome?: string | null
  valor: number
  pago_por: { id: string; nome: string | null } | null
  pago_em: string
  confirmado_em: string | null
  /** Auditoria: o copia-e-cola gerado no ato do pagamento (null = favorecido sem chave Pix na hora). */
  copia_cola?: string | null
  /** D91: até quando quem recebe pode recusar o comprovante (null = sem prazo correndo). */
  contestar_ate?: string | null
  /** D91: o prazo de contestação venceu — lote selado, sem recusar nem anexar. */
  prazo_contestacao_encerrado?: boolean
  /** D53: comprovante recusado e nada confirmado — a dívida voltou a contar. */
  contestado?: boolean
  /** "Não recebi": contestação de lote sem comprovante próprio. */
  contestado_em?: string | null
  contestado_motivo?: string | null
  /** 'entrega' = frete das entregas que você fez, não o que você produziu. */
  papel?: 'produtor' | 'entrega'
  /** Pagamentos anteriores deste repasse (contestados e pagos de novo), do mais recente ao mais antigo. */
  pagamentos_anteriores?: Array<{ lote_id: string; pago_em: string; pago_por: { id: string; nome: string | null } | null }>
  compras: Venda[]
  comprovantes: Comprovante[]
}

type Modo = 'grupo' | 'meus'

/** D42 — "Repasses por pessoa": uma linha por favorecido no recorte. */
interface PorPessoaLinha {
  favorecido: { pessoa_id: string | null; usuario_id: string | null; nome: string | null; username_slug: string | null; sem_conta: boolean }
  vendido: number
  quinhao: number
  /** Ledger (Pix registrado pela gestora) = pago + aguardando_comprovante. */
  repassado: number
  /** Pago: lote com comprovante não recusado (ou confirmado por quem recebe). */
  pago?: number
  /** Lote registrado sem comprovante: falta a gestora anexar. */
  aguardando_comprovante?: number
  pendente: number
  compras: number
  atraso_dias?: number
  atrasado?: boolean
}

/** Atraso do grupo: quinhão liberado há mais de `limite_dias` sem repasse. */
interface Atraso {
  atrasado: boolean
  limite_dias: number
  dias: number
  /** Dívida total com quem está em atraso. */
  total: number
  /** Só a parcela vencida há mais de `limite_dias`. */
  total_atrasado: number
  favorecidos: Array<{ pessoa_id: string | null; usuario_id: string | null; nome: string | null; sem_conta: boolean; total: number; atrasado: number; dias: number }>
}

const message = useMessage()
// Sem router (testes unitários) a rota é undefined — tudo abaixo é opcional.
const route = useRoute()
const router = useRouter()
/** Abre o card desta venda em Nossas Vendas (Mercado) — mesmo deep link dos avisos de pedido.
 *  A venda é do grupo: fora da lente dele, troca para ela (2026-12-27). */
function abrirVenda(compraId: string, grupoId?: string | null) {
  if (router && grupoId && grupoId !== grupoContexto.value?.id) {
    abrirNaLente(router, `/mercado?venda=${encodeURIComponent(compraId)}`, grupoId)
    return
  }
  void router?.push({ name: 'mercado', query: { venda: compraId } })
}
const podeVerLenteGrupo = computed(() => !!grupoContexto.value?.id)
// D53: o link do aviso diz a FACE (`?face=meus|grupo`) e o LOTE (`?lote=`):
// o produtor cai em Meus repasses com o lote aberto para confirmar; a gestora
// em Repasses do grupo, no lote em questão.
const faceDaRota = route?.query?.face === 'meus' ? 'meus' : route?.query?.face === 'grupo' ? 'grupo' : null
const loteDaRota = typeof route?.query?.lote === 'string' ? route.query.lote : null
const modo = ref<Modo>(faceDaRota ?? (podeVerLenteGrupo.value ? 'grupo' : 'meus'))
/** Lote apontado pelo link — destacado na lista e, se for do produtor e estiver aberto, com a confirmação à vista. */
const loteDestacado = ref<string | null>(loteDaRota)
let loteDaRotaTratado = false
// D53: o "i" — a política de repasse do grupo. Abre sozinho na PRIMEIRA
// visita à tela em cada grupo (é assim que quem recebe acesso fica sabendo o
// que assumiu); depois, pelo botão.
const infoShow = ref(false)
function chaveInfoVista(gid: string) { return `repasses-info-vista:${gid}` }
function abrirInfoSePrimeiraVez() {
  const gid = grupoContexto.value?.id
  if (!gid) return
  try {
    if (localStorage.getItem(chaveInfoVista(gid))) return
    localStorage.setItem(chaveInfoVista(gid), new Date().toISOString())
  } catch { return }
  infoShow.value = true
}
const ehLenteGrupo = computed(() => modo.value === 'grupo')
const podeGerenciar = computed(() => acessoDe('financeiro') === 'gerenciar')
/** Under the lens with no financeiro grant at all — the tag says so. */
const semAcessoFinanceiro = computed(() => !!grupoContexto.value && permissoesProntas.value && !podeVer('financeiro'))

const pendencias = ref<Pendencia[]>([])
const lotes = ref<Lote[]>([])
const porPessoa = ref<PorPessoaLinha[]>([])
const atraso = ref<Atraso | null>(null)
/** Nome do favorecido de uma pendência/lote: pessoa (com ou sem conta) ou conta. */
/** Título do dropdown de entrega: separa entregas na cidade de reembolsos de postagem. */
function tituloEntregas(compras: Array<{ tipo?: 'entrega' | 'postagem' }>): string {
  const postagens = compras.filter((c) => c.tipo === 'postagem').length
  const entregas = compras.length - postagens
  const partes: string[] = []
  if (entregas > 0) partes.push(`${entregas} entrega${entregas > 1 ? 's' : ''} na cidade`)
  if (postagens > 0) partes.push(`${postagens} reembolso${postagens > 1 ? 's' : ''} de postagem`)
  return partes.join(' + ')
}
function nomeFavorecido(x: { nome?: string | null; produtor?: { nome: string | null } | null; papel?: string }): string {
  return x.nome ?? x.produtor?.nome ?? (x.papel === 'entrega' ? 'Entregador' : 'Produtor')
}
/** Número em pt-BR com centavos, sem o "R$" — na tabela "Por pessoa" o símbolo repetido 5× por linha não cabia no celular. */
function formatNum(v: number | null | undefined): string {
  return (v ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
function nomeLote(l: Lote): string {
  return l.favorecido_nome ?? l.pessoa?.nome ?? l.produtor?.nome ?? 'Produtor'
}

// ── De qual semana é a pendência (2026-10-22) ───────────────────────────────
interface JanelaPendencia {
  chave: string
  ciclo: 'semanal' | 'mensal' | null
  de: string | null
  ate: string | null
  vence: string | null
  vencida: boolean
  total: number
  vendas: number
}
/** As vendas da pendência agrupadas pela janela do ciclo (semana/mês) em que vencem, da mais antiga à mais nova. */
function janelasDe(p: Pendencia): JanelaPendencia[] {
  const mapa = new Map<string, JanelaPendencia>()
  const agora = Date.now()
  for (const c of p.compras) {
    const chave = c.ciclo_ate ?? c.vence_em ?? 'sem-ciclo'
    const j = mapa.get(chave) ?? {
      chave, ciclo: c.ciclo ?? null, de: c.ciclo_de ?? null, ate: c.ciclo_ate ?? null, vence: c.vence_em ?? null,
      vencida: !!c.vence_em && new Date(c.vence_em).getTime() < agora, total: 0, vendas: 0,
    }
    j.total = Math.round((j.total + c.valor) * 100) / 100
    j.vendas += 1
    mapa.set(chave, j)
  }
  return [...mapa.values()].sort((a, b) => (a.vence ?? '').localeCompare(b.vence ?? ''))
}
function formatDiaMes(iso: string | null): string {
  return iso ? new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' }) : '—'
}
/** "sex 24/10" — o dia do repasse com o dia da semana, que é como o grupo fala dele. */
function formatDiaSemana(iso: string): string {
  const d = new Date(iso)
  const semana = d.toLocaleDateString('pt-BR', { weekday: 'short', timeZone: 'America/Sao_Paulo' }).replace('.', '')
  return `${semana} ${formatDiaMes(iso)}`
}
/** "Semana de 18/10 a 24/10" / "Mês de 11/09 a 10/10" / sem ciclo. */
function rotuloJanela(j: JanelaPendencia): string {
  const vendas = `${j.vendas} venda${j.vendas === 1 ? '' : 's'}`
  if (!j.ciclo || !j.de || !j.ate) return `Sem dia de repasse definido: vence na liberação · ${vendas}`
  return `${j.ciclo === 'semanal' ? 'Semana' : 'Mês'} de ${formatDiaMes(j.de)} a ${formatDiaMes(j.ate)} · ${vendas}`
}
// ── Resumo do topo (lente do grupo) ─────────────────────────────────────────
/** O que o grupo ainda deve no recorte: soma das pendências não pagas. */
const valorPendente = computed(() => Math.round(pendencias.value.reduce((s, p) => s + p.total, 0) * 100) / 100)
/** Um lote "tem comprovante" quando existe ao menos um não recusado. */
function temComprovanteValido(l: Lote): boolean {
  return l.comprovantes.some((c) => !c.rejeitado_em)
}
/** Membros ainda sem comprovante nas mãos: pendência não paga, ou lote
 *  registrado e não confirmado cujo(s) comprovante(s) faltam ou foram recusados. */
const membrosAguardandoComprovante = computed(() => {
  const ids = new Set<string>()
  for (const p of pendencias.value) ids.add(p.pessoa_id ?? p.produtor_id ?? '')
  for (const l of lotes.value) {
    const id = l.pessoa?.id ?? l.produtor?.id
    if (!l.confirmado_em && !temComprovanteValido(l) && id) ids.add(id)
  }
  ids.delete('')
  return ids.size
})
const carregando = ref(false)
const semAcesso = ref(false)
const enviando = ref<string | null>(null)     // produtor_id (pendência) ou lote_id
const confirmando = ref<string | null>(null)   // lote_id
const rejeitando = ref<string | null>(null)     // comprovante_id
const contestando = ref<string | null>(null)    // lote_id ("não recebi")

/** Reembolso de postagem declarado acima do dobro do frete que o comprador pagou: pede conferência do recibo. */
function postagemAcimaDoCobrado(c: { valor: number; frete_cobrado?: number }): boolean {
  return c.frete_cobrado != null && c.frete_cobrado > 0 && c.valor > 2 * c.frete_cobrado
}
function formatBRL(v: number): string {
  return `R$ ${v.toFixed(2).replace('.', ',')}`
}
function formatData(s: string | null | undefined): string {
  return s ? new Date(s).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }) : ''
}
/** Meus repasses mostra data E hora em todos os carimbos: "dd/mm/yyyy às HH:mm". */
function formatDataHora(s: string | null | undefined): string {
  if (!s) return ''
  const d = new Date(s)
  const data = d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })
  const hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  return `${data} às ${hora}`
}
function nomeComprador(c: { nome: string | null } | null): string {
  return c?.nome ?? 'Comprador'
}

// ── Recorte por período (as duas faces) ─────────────────────────────────────
// Lente de grupo: enviado ao servidor como epoch em ms, que é o que os
// seletores produzem — assim o total e o Pix do lote saem do mesmo recorte que
// está na tela. Meus repasses: o mesmo recorte, aplicado aqui no cliente sobre
// a data do repasse (`pago_em`) — a lista pessoal já vem inteira do servidor.
type PeriodoPreset = '7' | '30' | 'all' | 'custom'
// Default: os últimos 7 dias já selecionados — 'Tudo' continua a um toque.
const periodoPreset = ref<PeriodoPreset>('7')
const _fim7 = new Date(); _fim7.setHours(0, 0, 0, 0)
const _ini7 = new Date(); _ini7.setHours(0, 0, 0, 0); _ini7.setDate(_ini7.getDate() - 6)
const periodoDe = ref<number | null>(_ini7.getTime())
const periodoAte = ref<number | null>(_fim7.getTime())
const DIA_MS = 24 * 60 * 60 * 1000

function aplicarPeriodo(p: 7 | 30 | 'all') {
  if (p === 'all') {
    periodoPreset.value = 'all'
    periodoDe.value = null
    periodoAte.value = null
  } else {
    periodoPreset.value = String(p) as PeriodoPreset
    const fim = new Date(); fim.setHours(0, 0, 0, 0)
    const inicio = new Date(); inicio.setHours(0, 0, 0, 0); inicio.setDate(inicio.getDate() - (p - 1))
    periodoDe.value = inicio.getTime()
    periodoAte.value = fim.getTime()
  }
  recarregarSeGrupo()
}
function onPeriodoManual() {
  periodoDe.value = inicioDoDia(periodoDe.value)
  periodoAte.value = inicioDoDia(periodoAte.value)
  periodoPreset.value = (periodoDe.value || periodoAte.value) ? 'custom' : 'all'
  recarregarSeGrupo()
}
/** Só a lente de grupo filtra no servidor; em Meus repasses o recorte é local. */
function recarregarSeGrupo() {
  if (modo.value === 'grupo') carregar()
}
/** Meus repasses no recorte escolhido: pelo dia do repasse (`pago_em`), inclusive nas duas pontas. */
const lotesMeusFiltrados = computed(() => {
  const de = periodoDe.value
  const ate = periodoAte.value != null ? periodoAte.value + DIA_MS - 1 : null
  return lotes.value.filter((l) => {
    const t = new Date(l.pago_em).getTime()
    if (Number.isNaN(t)) return true
    if (de != null && t < de) return false
    if (ate != null && t > ate) return false
    return true
  })
})

/** `ate` vai como FIM do dia escolhido — senão o próprio dia ficaria de fora. */
function queryPeriodo(): string {
  const partes: string[] = []
  if (periodoDe.value) partes.push(`desde=${periodoDe.value}`)
  if (periodoAte.value) partes.push(`ate=${periodoAte.value + DIA_MS - 1}`)
  return partes.length ? `?${partes.join('&')}` : ''
}

async function carregar() {
  carregando.value = true
  semAcesso.value = false
  try {
    if (modo.value === 'grupo' && grupoContexto.value?.id) {
      const gid = grupoContexto.value.id
      const [rp, rl, rpp, ra] = await Promise.all([
        api.get(`/auth/grupos/${gid}/repasses/pendencias${queryPeriodo()}`),
        api.get(`/auth/grupos/${gid}/repasses`),
        // D42: resumo por pessoa no MESMO recorte das pendências.
        api.get(`/auth/grupos/${gid}/repasses/por-pessoa${queryPeriodo()}`),
        // Atraso é sobre TUDO o que se deve, fora do recorte.
        api.get(`/auth/grupos/${gid}/repasses/atraso`),
      ])
      if (rp.status === 403) { semAcesso.value = true; pendencias.value = []; lotes.value = []; porPessoa.value = []; atraso.value = null; return }
      pendencias.value = rp.ok ? await rp.json() : []
      lotes.value = rl.ok ? await rl.json() : []
      porPessoa.value = rpp.ok ? await rpp.json() : []
      const a = ra.ok ? await ra.json() : null
      atraso.value = a && typeof a === 'object' && Array.isArray(a.favorecidos) ? a : null
    } else {
      pendencias.value = []
      const r = await api.get('/auth/repasses-lote/meus')
      lotes.value = r.ok ? await r.json() : []
    }
  } finally { carregando.value = false }
  await tratarLoteDaRota()
}
onMounted(() => { void carregar().then(() => { if (modo.value === 'grupo' && !semAcesso.value && !semAcessoFinanceiro.value) abrirInfoSePrimeiraVez() }) })

// A tela volta a ficar visível (outra aba, outro app, celular que acordou):
// recarrega. É assim que o pagamento registrado pela gestora aparece em Meus
// repasses de quem recebe, e a confirmação de quem recebe aparece na face do
// grupo — sem a pessoa ter de puxar a página.
function recarregarSeVisivel() {
  if (typeof document === 'undefined' || document.visibilityState !== 'visible') return
  if (!carregando.value) void carregar()
}
onMounted(() => {
  document.addEventListener('visibilitychange', recarregarSeVisivel)
  window.addEventListener('focus', recarregarSeVisivel)
})
onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', recarregarSeVisivel)
  window.removeEventListener('focus', recarregarSeVisivel)
})

/** D53: rola até o lote do link. (Não abre mais o diálogo de confirmação: o comprovante anexado já vale como pago.) */
async function tratarLoteDaRota() {
  if (!loteDaRota || loteDaRotaTratado) return
  const lote = lotes.value.find((l) => l.id === loteDaRota)
  if (!lote) return
  loteDaRotaTratado = true
  // O link aponta para um lote específico: se o recorte padrão o esconde, abre
  // para "Tudo" — senão a pessoa cai numa lista sem o que veio ver.
  if (modo.value === 'meus' && !lotesMeusFiltrados.value.some((l) => l.id === lote.id)) {
    periodoPreset.value = 'all'
    periodoDe.value = null
    periodoAte.value = null
  }
  await nextTick()
  try { document.getElementById(`lote-${lote.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }) } catch { /* sem DOM */ }
}

function setModo(m: Modo) {
  if (modo.value === m) return
  modo.value = m
  carregar()
}
// Without financeiro the screen lands on "Meus repasses" (the face that is
// theirs), decided once the grants are known — same as Nossas finanças.
watch(
  () => [permissoesProntas.value, grupoContexto.value?.id ?? null] as const,
  ([prontas]) => {
    if (prontas && grupoContexto.value && !podeVer('financeiro') && modo.value === 'grupo') setModo('meus')
  },
  { immediate: true },
)

async function copiar(texto: string) {
  try { await navigator.clipboard.writeText(texto); message.success('Copiado') }
  catch { message.error('Não foi possível copiar') }
}

function abrirSeletor(id: string) {
  document.getElementById(id)?.click()
}

// Enviar comprovante numa pendência = registrar o pagamento (cria o lote) E
// anexar o comprovante num passo só. Substitui o antigo "Registrar pagamento".
/** Uma pessoa pode ter duas pendências (produção e entrega) — a chave é o par. */
function chavePendencia(p: Pendencia): string {
  return `${p.pessoa_id ?? p.produtor_id}:${p.papel}`
}

async function enviarComprovantePendencia(p: Pendencia, ev: Event) {
  const input = ev.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file || !grupoContexto.value?.id) return
  // Aqui o arquivo REGISTRA o pagamento: confirmar antes vale em dobro.
  if (!(await confirmarArquivo(file, { titulo: `Registrar o pagamento a ${nomeFavorecido(p)} com este comprovante?`, confirmar: 'É este, registrar' }))) return
  enviando.value = chavePendencia(p)
  // O pagamento é registrado ANTES do upload do comprovante. Se o upload cair
  // (rede, arquivo), a tela precisa refletir o pagamento mesmo assim — senão a
  // pendência "paga" continua à vista e a faixa de atraso parece não ter saído.
  let registrou = false
  let loteId: string | null = null
  let caiuNoUpload = false
  try {
    // D42: favorecido pessoa do grupo vai por pessoa_id (com ou sem conta);
    // o legado (quem publicou) e a entrega vão pela conta.
    const resp = await api.post(`/auth/grupos/${grupoContexto.value.id}/repasses`, {
      ...(p.pessoa_id && p.papel !== 'entrega' ? { pessoa_id: p.pessoa_id } : { produtor_id: p.produtor_id }),
      papel: p.papel,
      compra_ids: p.compras.map((c) => c.compra_id),
    })
    if (!resp.ok) {
      const body = await resp.json().catch(() => ({}))
      message.error(body.error ?? 'Não foi possível registrar o pagamento')
      return
    }
    registrou = true
    const lote = await resp.json()
    loteId = lote.id
    const up = await enviarComprovanteRepasseArquivo(lote.id, file)
    if (!up.ok) {
      const body = await up.json().catch(() => ({}))
      message.error(body.error ?? 'Pagamento registrado, mas falhou anexar o comprovante — anexe pela lista de lotes abaixo.')
    } else {
      message.success(p.sem_conta
        ? 'Pagamento registrado e comprovante enviado — pessoa sem conta, sem aviso nem confirmação.'
        : 'Pagamento registrado e comprovante enviado — o produtor foi avisado.')
    }
  } catch {
    if (registrou) caiuNoUpload = true
    else message.error('Falha ao registrar o pagamento')
  } finally {
    enviando.value = null
    // Recarrega na hora, com pagamento registrado ou não: pendências, lotes,
    // "por pessoa" e a faixa de atraso saem do servidor já com o que mudou.
    await carregar()
    // A conexão caiu no upload: só DEPOIS de recarregar dá para saber se o
    // comprovante chegou (ver avisarSeChegou) — no celular, pelo túnel, a
    // resposta é o que se perde, não o arquivo.
    if (caiuNoUpload) avisarSeChegou(loteId, 0, 'Pagamento registrado e comprovante anexado', 'Pagamento registrado, mas falhou anexar o comprovante — anexe pela lista de lotes abaixo.')
  }
}

/** Comprovantes PRÓPRIOS (não herdados) do lote, como a lista está agora. */
function comprovantesDoLote(loteId: string | null): number {
  const l = loteId ? lotes.value.find((x) => x.id === loteId) : undefined
  return l ? comprovantesProprios(l).length : 0
}

/**
 * O upload falhou do lado de cá (rede caiu, timeout) — mas o servidor pode
 * ter recebido o arquivo e só a resposta se perdeu: no celular pelo túnel,
 * a moderação da imagem leva uns 8 s e a conexão não aguenta. Dizer só
 * "falha" fazia a gestora reenviar e o lote ficava com o comprovante em
 * dobro (02/11/2026). Depois de recarregar, compara a contagem: se cresceu,
 * chegou — e não é para reenviar.
 */
function avisarSeChegou(loteId: string | null, antes: number, chegou: string, falhou: string) {
  if (comprovantesDoLote(loteId) > antes) {
    message.warning(`${chegou} — a conexão caiu antes da resposta chegar, mas o comprovante está no repasse. Não precisa reenviar.`, { duration: 8000 })
  } else {
    message.error(`${falhou} Confira a conexão antes de tentar de novo.`)
  }
}

// Anexar mais um comprovante a um lote já existente (admin).
async function enviarComprovanteLote(loteId: string, ev: Event) {
  const input = ev.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  if (!(await confirmarArquivo(file, { titulo: 'Anexar este comprovante ao repasse?', confirmar: 'É este, anexar' }))) return
  enviando.value = loteId
  const antes = comprovantesDoLote(loteId)
  let caiu = false
  try {
    const resp = await enviarComprovanteRepasseArquivo(loteId, file)
    if (!resp.ok) {
      const body = await resp.json().catch(() => ({}))
      message.error(body.error ?? 'Falha ao enviar o comprovante')
      return
    }
    message.success('Comprovante anexado — o produtor foi avisado.')
  } catch {
    caiu = true
  } finally {
    enviando.value = null
    await carregar()
    if (caiu) avisarSeChegou(loteId, antes, 'Comprovante anexado', 'Falha ao enviar o comprovante.')
  }
}

// Confirmar recebimento é OPCIONAL (só aparece no lote sem comprovante — com
// comprovante o lote já conta como pago). É irreversível e diz ao grupo "o
// dinheiro caiu" — vale um passo a mais antes. A flag do modal é separada do payload: derivar o
// `show` do payload esvazia o conteúdo no meio da animação de saída e parece um
// segundo diálogo (mesmo problema já corrigido no diálogo de pagamento).
const confirmarShow = ref(false)
/** O "i" da tabela Por pessoa (o que cada coluna soma). */
const colunasInfoShow = ref(false)
useBackButtonClose(colunasInfoShow)
const loteParaConfirmar = ref<Lote | null>(null)
useBackButtonClose(confirmarShow)

const textoConfirmacao = computed(() => {
  const l = loteParaConfirmar.value
  if (!l) return ''
  return `Confira no extrato se recebeu ${formatBRL(l.valor)} de ${l.grupo?.nome ?? 'seu grupo'}. `
    + 'Vamos avisar o grupo que o repasse chegou. Não dá para desfazer.'
})

function abrirConfirmacao(lote: Lote) {
  loteParaConfirmar.value = lote
  confirmarShow.value = true
}

function confirmarPeloModal() {
  const lote = loteParaConfirmar.value
  confirmarShow.value = false
  if (lote) void confirmarRecebimento(lote)
}

/**
 * O comprovante que o botão "Comprovante inválido" recusa: o mais recente
 * ainda não recusado (o servidor manda do mais novo para o mais velho). É o
 * que está à vista logo acima do botão.
 */
function comprovanteAtivo(l: Lote): Comprovante | null {
  return l.comprovantes.find((c) => !c.rejeitado_em && !c.herdado_de) ?? null
}
/** Só os comprovantes DESTE lote decidem o que a pessoa pode fazer — os herdados de pagamentos anteriores são história. */
function comprovantesProprios(l: Lote): Comprovante[] {
  return l.comprovantes.filter((c) => !c.herdado_de)
}

/**
 * Recusou o comprovante e ainda não chegou outro → não dá para confirmar: quem
 * disse que a prova não serve não pode, no toque seguinte, dá-la por boa. Lote
 * sem comprovante nenhum segue confirmável (Pix combinado por fora). O servidor
 * aplica a mesma regra — aqui é só para explicar antes de o toque falhar.
 */
function aguardandoNovoComprovante(l: Lote): boolean {
  return comprovantesProprios(l).length > 0 && !comprovanteAtivo(l)
}
/** Meus repasses: só os itens do pedido que são de quem recebe este repasse. */
function itensMeus(v: Lote['compras'][number]) {
  return v.itens.filter((it) => it.meu)
}
/** Conta como pago: quem recebe confirmou, ou há comprovante próprio não recusado. */
function lotePago(l: Lote): boolean {
  return !!l.confirmado_em || !!comprovanteAtivo(l)
}
/**
 * Lote em que a gestora ainda deve mandar comprovante: não confirmado e sem
 * comprovante PRÓPRIO em avaliação — nunca anexou, ou tudo o que anexou foi
 * recusado, ou a pessoa disse que não recebeu. É a parte do grupo por fazer.
 */
function precisaComprovante(l: Lote): boolean {
  return !l.confirmado_em && !comprovanteAtivo(l)
}
/** Face do grupo: os que devem comprovante primeiro; dentro de cada bloco, do mais recente. */
const lotesGrupoOrdenados = computed(() => {
  const peso = (l: Lote) => (precisaComprovante(l) ? 0 : 1)
  return [...lotes.value].sort((a, b) => peso(a) - peso(b) || new Date(b.pago_em).getTime() - new Date(a.pago_em).getTime())
})

/**
 * "Não recebi" cabe quando não há comprovante próprio em avaliação (com um, a
 * saída é recusá-lo) e a pessoa ainda não disse isso (o servidor marca
 * `contestado` enquanto não chega um comprovante novo).
 */
function podeDizerNaoRecebi(l: Lote): boolean {
  return !l.confirmado_em && !comprovanteAtivo(l) && !aguardandoNovoComprovante(l) && !l.contestado
}
async function contestarLote(lote: Lote) {
  contestando.value = lote.id
  try {
    const resp = await api.post(`/auth/repasses-lote/${lote.id}/contestar`, {})
    if (!resp.ok) {
      const body = await resp.json().catch(() => ({}))
      message.error(body.error ?? 'Não foi possível registrar que você não recebeu')
      return
    }
    message.success('Registrado: você não recebeu — o grupo foi avisado para anexar o comprovante ou pagar de novo.')
    await carregar()
  } finally { contestando.value = null }
}

/**
 * A linha do tempo deste lote, em ordem cronológica, para as linhas do
 * cabeçalho em Meus repasses: cada comprovante que o grupo enviou, cada um que
 * eu recusei ("não confirmação", pela data da recusa) e, se houver, a
 * confirmação do recebimento. O servidor manda os comprovantes do mais novo
 * para o mais velho, daí a ordenação.
 */
interface EventoLote { chave: string; tipo: 'pagamento_anterior' | 'envio' | 'confirmacao' | 'nao_confirmacao' | 'nao_recebido'; em: string }
const ROTULO_EVENTO: Record<EventoLote['tipo'], string> = {
  pagamento_anterior: 'Data do pagamento anterior:',
  envio: 'Data do envio do comprovante:',
  nao_confirmacao: 'Data em que recusei o comprovante:',
  nao_recebido: 'Data em que disse que não recebi:',
  confirmacao: 'Data da minha confirmação:',
}
function eventosDoLote(l: Lote): EventoLote[] {
  const eventos: EventoLote[] = []
  // Pagamentos anteriores (lote contestado e pago de novo): o registro de
  // cada tentativa fica no card do lote que vale agora.
  for (const p of l.pagamentos_anteriores ?? []) eventos.push({ chave: `pag-${p.lote_id}`, tipo: 'pagamento_anterior', em: p.pago_em })
  for (const c of l.comprovantes) {
    if (c.enviado_em) eventos.push({ chave: `env-${c.id}`, tipo: 'envio', em: c.enviado_em })
    if (c.rejeitado_em) eventos.push({ chave: `rej-${c.id}`, tipo: 'nao_confirmacao', em: c.rejeitado_em })
  }
  if (l.contestado_em) eventos.push({ chave: 'cont', tipo: 'nao_recebido', em: l.contestado_em })
  if (l.confirmado_em) eventos.push({ chave: 'conf', tipo: 'confirmacao', em: l.confirmado_em })
  return eventos.sort((a, b) => new Date(a.em).getTime() - new Date(b.em).getTime())
}

async function confirmarRecebimento(lote: Lote) {
  confirmando.value = lote.id
  try {
    const resp = await api.post(`/auth/repasses-lote/${lote.id}/confirmar`)
    if (!resp.ok) {
      const body = await resp.json().catch(() => ({}))
      message.error(body.error ?? 'Não foi possível confirmar')
      return
    }
    message.success('Recebimento confirmado — o grupo foi avisado.')
    await carregar()
  } finally { confirmando.value = null }
}

// Produtor marca um comprovante como inválido (errado/ilegível) antes de confirmar.
async function rejeitarComprovante(lote: Lote, comp: Comprovante) {
  rejeitando.value = comp.id
  try {
    const resp = await api.post(`/auth/repasses-lote/${lote.id}/comprovante/${comp.id}/rejeitar`, {})
    if (!resp.ok) {
      const body = await resp.json().catch(() => ({}))
      message.error(body.error ?? 'Não foi possível marcar como inválido')
      return
    }
    message.success('Comprovante marcado como inválido — o grupo foi avisado.')
    await carregar()
  } finally { rejeitando.value = null }
}
</script>

<template>
  <div class="repasses">
    <div class="container">
      <!-- Mesma etiqueta das outras telas do grupo, só na face do grupo:
           "Meus repasses" é da pessoa (todo membro): leva "Só você pode acessar";
           "Repasses do grupo" diz o nível ou "sem acesso" (com o painel). -->
      <AcessoTag
        v-if="ehLenteGrupo"
        :nivel="acessoDe('financeiro')"
        :sem-acesso="semAcessoFinanceiro"
      />
      <!-- "Meus repasses" dentro do grupo: só de quem olha (2026-11-28). -->
      <AcessoTag v-else-if="grupoContexto" :nivel="null" so-voce />
      <TituloSticky :texto="ehLenteGrupo ? 'Repasses do grupo' : 'Meus repasses'" icone="repasses" />
      <!-- D53: o "i" — como funciona o repasse neste grupo (dia, quem responde,
           o que acontece no atraso e quando o app avisa). Para todo membro que
           entra nesta tela, nas duas faces. -->
      <div v-if="podeVerLenteGrupo" class="info-linha">
        <n-button size="tiny" round secondary class="info-btn" title="Regras do repasse" data-test="repasse-info" @click="infoShow = true">
          <span class="info-i" aria-hidden="true">i</span> Regras do repasse
        </n-button>
      </div>
      <RepassePoliticaInfo v-if="grupoContexto?.id" v-model:show="infoShow" :grupo-id="grupoContexto.id" />
    </div>

    <div class="container">
      <!-- Recorte por período — o MESMO cabeçalho nas duas faces. Fica fora
           do v-if de carregamento para o seletor de data não desmontar no
           meio de uma escolha.
           • Repasses do grupo: recorte por data de LIBERAÇÃO, do SERVIDOR —
             o total, o copia-e-cola e o QR vêm do mesmo recorte, então o que
             está na tela é exatamente o que se paga. Some na porta trancada
             (sem financeiro): o painel é o conteúdo.
           • Meus repasses: recorte por data do REPASSE (pago_em), aqui no
             cliente — a lista já vem inteira do servidor. -->
      <div v-if="!ehLenteGrupo || !semAcessoFinanceiro" class="hist-filtro">
        <div class="filtro-presets">
          <n-button size="small" :type="periodoPreset === '7' ? 'primary' : 'default'" @click="aplicarPeriodo(7)">7 dias</n-button>
          <n-button size="small" :type="periodoPreset === '30' ? 'primary' : 'default'" @click="aplicarPeriodo(30)">30 dias</n-button>
          <n-button size="small" :type="periodoPreset === 'all' ? 'primary' : 'default'" @click="aplicarPeriodo('all')">Tudo</n-button>
        </div>
        <div class="filtro-datas">
          <n-date-picker
            v-model:value="periodoDe"
            type="date"
            size="small"
            clearable
            input-readonly
            format="dd/MM/yyyy"
            placeholder="Início"
            style="flex: 1;"
            @update:value="onPeriodoManual"
          />
          <span class="filtro-sep">→</span>
          <n-date-picker
            v-model:value="periodoAte"
            type="date"
            size="small"
            clearable
            input-readonly
            format="dd/MM/yyyy"
            placeholder="Fim"
            style="flex: 1;"
            @update:value="onPeriodoManual"
          />
        </div>
      </div>

      <!-- ─── REPASSES DO GRUPO (lente de grupo) ─────────────────────────── -->
      <template v-if="ehLenteGrupo">
        <!-- ATRASO: repasse vencido e não pago. Avisa quem cuida do
             financeiro; não trava as vendas do grupo (D174). -->
        <n-alert
          v-if="!carregando && !semAcesso && !semAcessoFinanceiro && atraso?.atrasado"
          type="error"
          class="repasse-atraso"
          data-test="repasse-atraso"
          :title="`Repasse atrasado há ${atraso.dias} dias`"
        >
          O grupo está há mais de {{ atraso.limite_dias }} dias sem repassar <strong>{{ formatBRL(atraso.total_atrasado) }}</strong> a
          {{ atraso.favorecidos.length }} pessoa{{ atraso.favorecidos.length === 1 ? '' : 's' }}<template v-if="atraso.total > atraso.total_atrasado"> ({{ formatBRL(atraso.total) }} devidos no total)</template>:
          <span v-for="(f, i) in atraso.favorecidos" :key="f.pessoa_id ?? f.usuario_id ?? i">
            <strong>{{ f.nome ?? 'Produtor' }}</strong> ({{ formatBRL(f.atrasado) }} há {{ f.dias }} dias){{ i < atraso.favorecidos.length - 1 ? ', ' : '.' }}
          </span>
          Pague pelas pendências abaixo e anexe o comprovante: com ele o repasse conta como pago.
          <!-- O atraso é sobre TUDO o que se deve; a lista abaixo obedece ao
               filtro de período (7 dias por padrão). Sem este atalho a faixa
               falava de uma pendência que a lista não mostrava — e parecia
               que a última pendência "resolvida" não tinha saído. -->
          <div v-if="periodoPreset !== 'all'" class="repasse-atraso-acao">
            <n-button size="small" type="error" secondary data-test="atraso-ver-tudo" @click="aplicarPeriodo('all')">
              Mostrar as pendências vencidas (fora do período)
            </n-button>
          </div>
        </n-alert>

        <!-- Resumo do recorte, logo abaixo do filtro: quanto o grupo ainda
             deve (pendências não pagas) e quantos membros seguem sem um
             comprovante válido nas mãos (pendência sem pagamento, ou lote
             pago sem comprovante / só com comprovante recusado). -->
        <div v-if="!carregando && !semAcesso && !semAcessoFinanceiro" class="repasse-resumo-topo">
          <span><strong>{{ formatBRL(valorPendente) }}</strong> pendente</span>
          <span class="resumo-sep">·</span>
          <span><strong>{{ membrosAguardandoComprovante }}</strong> membro{{ membrosAguardandoComprovante === 1 ? '' : 's' }} aguardando comprovante</span>
        </div>

        <!-- D42: "Repasses por pessoa" — a gestora vê, por favorecido (pessoa
             com ou sem conta, ou quem publicou no legado), o que vendeu, o
             quinhão, o que já foi repassado e o que ainda falta, no recorte. -->
        <div v-if="!carregando && !semAcesso && !semAcessoFinanceiro && porPessoa.length" class="por-pessoa" data-test="por-pessoa">
          <div class="por-pessoa-topo">
            <div class="por-pessoa-titulo">Por pessoa <span class="por-pessoa-moeda">(valores em R$)</span></div>
            <!-- O "i" da tabela: o que cada coluna soma e por que Quinhão pode
                 ser maior que Pago + Pendente (pedido ainda não liberado). -->
            <n-button
              size="tiny" circle secondary type="info" class="por-pessoa-info"
              title="O que cada coluna soma" aria-label="O que cada coluna soma"
              data-test="por-pessoa-info" @click="colunasInfoShow = true"
            ><span class="por-pessoa-info-i">i</span></n-button>
          </div>
          <!-- Uma tabela de verdade (2026-10-22): antes, cabeçalho e cada linha
               eram grades CSS separadas, cada uma medindo as próprias colunas —
               "CONFIRMADO" e "R$ 1.234,56" empurravam larguras diferentes e os
               títulos saíam do lugar dos números. Numa <table> as colunas são
               as mesmas para todas as linhas. Números à direita. -->
          <table class="por-pessoa-tabela">
            <thead>
              <tr class="por-pessoa-cab">
                <!-- Em tela estreita (celular) os dois títulos compridos
                     encurtam para a tabela caber sem rolar; a nota abaixo da
                     tabela explica os dois por extenso. -->
                <th class="col-nome">Pessoa</th>
                <th class="col-num">Vendido</th>
                <th class="col-num">Quinhão</th>
                <th class="col-num" title="Repasse com comprovante anexado (ou confirmado por quem recebeu)">Pago</th>
                <th class="col-num">Pendente</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="l in porPessoa" :key="l.favorecido.pessoa_id ?? l.favorecido.usuario_id ?? ''" class="por-pessoa-linha" :class="{ 'por-pessoa-atrasada': l.atrasado }" data-test="por-pessoa-linha">
                <td class="col-nome">
                  <span class="por-pessoa-nome">
                    {{ l.favorecido.nome ?? 'Produtor' }}
                    <n-tag v-if="l.favorecido.sem_conta" size="tiny" round type="warning">sem conta</n-tag>
                    <n-tag v-if="l.atrasado" size="tiny" round type="error" data-test="por-pessoa-atraso">{{ l.atraso_dias }} dias</n-tag>
                    <!-- Caso raro (o envio do comprovante falhou depois de o
                         pagamento ser registrado): o valor não está em Pago nem
                         em Pendente; a etiqueta diz onde ele está. -->
                    <n-tag
                      v-if="(l.aguardando_comprovante ?? 0) > 0"
                      size="tiny" round type="warning" data-test="por-pessoa-falta-comprovante"
                      title="Pagamento registrado sem comprovante — anexe o comprovante no lote, abaixo"
                    >falta comprovante: {{ formatNum(l.aguardando_comprovante ?? 0) }}</n-tag>
                  </span>
                </td>
                <td class="col-num">{{ formatNum(l.vendido) }}</td>
                <td class="col-num">{{ formatNum(l.quinhao) }}</td>
                <td class="col-num" data-test="por-pessoa-pago">{{ formatNum(l.pago ?? 0) }}</td>
                <td class="col-num" :class="{ 'por-pessoa-pendente': l.pendente > 0 }">{{ formatNum(l.pendente) }}</td>
              </tr>
            </tbody>
          </table>
          <div class="por-pessoa-nota">
            Pago = repasse com comprovante anexado; quem recebe não precisa confirmar, só avisa se o dinheiro não chegou.
            Pendente = liberado e ainda sem repasse (ou contestado por quem recebe).
          </div>
        </div>

        <n-spin v-if="carregando" size="small" />
        <template v-else-if="semAcesso || semAcessoFinanceiro">
          <GrupoAcessoPainel funcionalidade="financeiro" titulo="Repasses do grupo" />
        </template>
        <template v-else>
          <n-empty
            v-if="pendencias.length === 0 && lotes.length === 0"
            :description="periodoPreset === 'all'
              ? 'Nenhum repasse pendente — as vendas do grupo liberadas já foram todas repassadas.'
              : atraso?.atrasado
                ? 'Nenhum repasse pendente neste período — mas há repasse vencido fora dele. Toque em Tudo para ver.'
                : 'Nenhum repasse pendente neste período.'"
            size="small"
          />
          <!-- Lista do recorte vazia de PENDÊNCIAS, mas com lotes: o mesmo aviso
               de que a dívida vencida está fora do período. -->
          <div v-else-if="pendencias.length === 0 && atraso?.atrasado && periodoPreset !== 'all'" class="repasse-sub repasse-sub-centro" data-test="atraso-fora-periodo">
            As pendências vencidas estão fora do período escolhido — toque em Tudo para vê-las e pagar.
          </div>

          <!-- Pendências por favorecido: quem produziu e quem entregou. -->
          <div v-for="p in pendencias" :key="chavePendencia(p)" class="repasse-card" data-test="pendencia">
            <div class="repasse-linha">
              <strong>
                {{ nomeFavorecido(p) }}
                <n-tag v-if="p.papel === 'entrega'" size="tiny" round type="info">🛵 entrega</n-tag>
                <n-tag v-if="p.sem_conta" size="tiny" round type="warning">sem conta</n-tag>
              </strong>
              <span class="repasse-valor">{{ formatBRL(p.total) }}</span>
            </div>

            <!-- De qual semana (ou mês) é esta pendência (2026-10-22): cada
                 venda liberada vence no dia de repasse do grupo; aqui as
                 vendas são agrupadas pela janela que esse vencimento cobre.
                 Uma linha por janela, com o valor quando há mais de uma. -->
            <div class="repasse-semanas" data-test="pendencia-semanas">
              <div v-for="j in janelasDe(p)" :key="j.chave" class="repasse-semana" :class="{ 'repasse-semana-vencida': j.vencida }" data-test="pendencia-semana">
                <span>📅 {{ rotuloJanela(j) }}</span>
                <span v-if="janelasDe(p).length > 1" class="repasse-valor">{{ formatBRL(j.total) }}</span>
                <n-tag v-if="j.vence" size="tiny" round :type="j.vencida ? 'error' : 'default'">{{ j.vencida ? 'venceu' : 'vence' }} {{ formatDiaSemana(j.vence) }}</n-tag>
              </div>
            </div>

            <!-- O que está sendo pago, num dropdown -->
            <n-collapse class="repasse-vendas">
              <n-collapse-item
                :title="p.papel === 'entrega'
                  ? tituloEntregas(p.compras)
                  : `${p.compras.length} venda${p.compras.length > 1 ? 's' : ''} liberada${p.compras.length > 1 ? 's' : ''}`"
              >
                <div v-for="(c, i) in p.compras" :key="c.compra_id" class="repasse-venda-linha">
                  <span>
                    {{ p.papel === 'entrega' ? (c.tipo === 'postagem' ? 'Reembolso da postagem' : 'Entrega') : 'Venda' }} {{ i + 1 }}<template v-if="c.liberado_em"> · liberada {{ formatData(c.liberado_em) }}</template><template v-if="c.vence_em"> · vence {{ formatData(c.vence_em) }}</template>
                  </span>
                  <span class="repasse-valor">{{ formatBRL(c.valor) }}</span>
                  <!-- Reembolso da postagem: o valor é o que a pessoa DECLAROU
                       ter pago nos Correios. Ao lado, o que o comprador pagou
                       de frete, para conferir com o recibo antes de pagar. -->
                  <div v-if="c.tipo === 'postagem' && c.frete_cobrado != null" class="repasse-postagem-conferencia" data-test="postagem-conferencia">
                    <n-text depth="3">declarado por quem postou · o comprador pagou {{ formatBRL(c.frete_cobrado) }} de frete</n-text>
                    <n-tag v-if="postagemAcimaDoCobrado(c)" size="tiny" round type="warning" data-test="postagem-acima">
                      mais que o dobro do frete cobrado — confira o recibo
                    </n-tag>
                  </div>
                </div>
              </n-collapse-item>
            </n-collapse>

            <!-- Pagar: QR + copia-e-cola -->
            <template v-if="p.copia_cola">
              <div class="repasse-pix">
                <img v-if="p.qr_code_base64" :src="p.qr_code_base64" class="pix-qr" alt="QR Code Pix do repasse" />
                <n-button size="small" @click="copiar(p.copia_cola!)">📋 Copiar Pix ({{ formatBRL(p.total) }})</n-button>
              </div>
            </template>
            <div v-else class="repasse-sub">
              {{ p.papel === 'entrega'
                ? 'Entregador sem chave Pix no perfil — combine o pagamento e anexe o comprovante.'
                : 'Produtor sem chave Pix na venda — combine o pagamento e anexe o comprovante.' }}
            </div>

            <!-- Enviar comprovante = registrar pagamento (num passo) -->
            <template v-if="podeGerenciar">
              <input
                type="file"
                accept="image/*,application/pdf"
                style="display: none;"
                :id="`pend-file-${chavePendencia(p)}`"
                @change="enviarComprovantePendencia(p, $event)"
              />
              <n-button
                class="btn-pagar"
                size="small"
                type="primary"
                :loading="enviando === chavePendencia(p)"
                style="margin-top: 8px;"
                @click="abrirSeletor(`pend-file-${chavePendencia(p)}`)"
              >
                📎 Enviar comprovante e registrar pagamento
              </n-button>
            </template>
          </div>

          <!-- Lotes já pagos do grupo — primeiro os que ainda devem comprovante
               à pessoa (registrados sem prova, ou com a prova recusada), que são
               a parte da gestora por fazer; depois os demais, do mais recente. -->
          <div v-for="l in lotesGrupoOrdenados" :id="`lote-${l.id}`" :key="l.id" class="repasse-card" :class="{ destacado: l.id === loteDestacado, 'repasse-card-deve-comprovante': precisaComprovante(l) }" data-test="lote">
            <div class="repasse-linha">
              <strong>
                {{ nomeLote(l) }}
                <n-tag v-if="l.pessoa?.sem_conta" size="tiny" round type="warning">sem conta</n-tag>
              </strong>
              <span class="repasse-valor">{{ formatBRL(l.valor) }}</span>
            </div>
            <div class="repasse-sub">
              Pago {{ formatData(l.pago_em) }} por {{ l.pago_por?.nome ?? '—' }} ·
              {{ l.compras.length }} venda{{ l.compras.length > 1 ? 's' : '' }}
              <n-tag v-if="l.confirmado_em" size="tiny" type="success" round>recebimento confirmado {{ formatData(l.confirmado_em) }}</n-tag>
              <!-- D53: comprovante recusado e nada confirmado — o quinhão voltou às pendências. -->
              <n-tag v-else-if="l.contestado" size="tiny" type="error" round data-test="lote-contestado">contestado — a pendência reabriu (não trava o grupo: o comprovante foi enviado); anexe um comprovante válido ou pague de novo</n-tag>
              <!-- Comprovante anexado = pago (2026-11-10), com ou sem conta: ninguém espera confirmação. -->
              <n-tag v-else-if="l.prazo_contestacao_encerrado" size="tiny" type="success" round data-test="lote-encerrado">pago — prazo para contestar encerrado</n-tag>
              <n-tag v-else-if="lotePago(l)" size="tiny" type="success" round data-test="lote-pago">pago — comprovante anexado</n-tag>
              <n-tag v-else size="tiny" type="warning" round data-test="lote-sem-comprovante">falta anexar o comprovante</n-tag>
            </div>

            <!-- Auditoria: o Pix usado neste pagamento, fechado até clicar. -->
            <PixUsado :codigo="l.copia_cola" :arquivo-url="`/auth/repasses-lote/${l.id}/qrcode/arquivo`" />
            <ComprovantesPix :comprovantes="l.comprovantes" :pago="!!l.confirmado_em" sem-confirmacao />

            <template v-if="podeGerenciar && !l.confirmado_em && !l.prazo_contestacao_encerrado">
              <input
                type="file"
                accept="image/*,application/pdf"
                style="display: none;"
                :id="`lote-file-${l.id}`"
                @change="enviarComprovanteLote(l.id, $event)"
              />
              <!-- Verde quando o comprovante ainda está por mandar: é a ação
                   que falta da gestora para o repasse contar como pago. -->
              <n-button
                size="small"
                :type="precisaComprovante(l) ? 'success' : 'default'"
                :loading="enviando === l.id"
                style="margin-top: 6px;"
                :data-test="precisaComprovante(l) ? 'btn-anexar-pendente' : 'btn-anexar'"
                @click="abrirSeletor(`lote-file-${l.id}`)"
              >
                📎 {{ l.comprovantes.length ? 'Anexar outro comprovante' : 'Anexar comprovante do Pix' }}
              </n-button>
            </template>
          </div>
        </template>
      </template>

      <!-- ─── MEUS REPASSES (lente pessoal do produtor) ──────────────────── -->
      <template v-else>
        <n-spin v-if="carregando" size="small" />
        <template v-else>
          <n-empty
            v-if="lotesMeusFiltrados.length === 0"
            :description="lotes.length === 0
              ? 'Você ainda não tem repasses de nenhum grupo.'
              : 'Nenhum repasse neste período.'"
            size="small"
          />
          <!-- `repasse-card-meu`: afasta um lote do outro (50px) só nesta face. -->
          <div v-for="l in lotesMeusFiltrados" :id="`lote-${l.id}`" :key="l.id" class="repasse-card repasse-card-meu" :class="{ destacado: l.id === loteDestacado }" data-test="lote-meu">
            <!-- Cabeçalho: título com a data do repasse e, abaixo, três linhas
                 alinhadas à esquerda em tamanho de texto — grupo, quantidade de
                 vendas e total a receber (este em verde, a cor dos recebimentos).
                 Rótulo em negrito, valor em peso normal. -->
            <div class="repasse-cabecalho">
              <h3 class="repasse-titulo">Repasse do dia {{ formatDataHora(l.pago_em) }}</h3>
              <dl class="repasse-dados">
                <div class="repasse-dado">
                  <dt>Grupo:</dt>
                  <dd>
                    {{ l.grupo?.nome ?? '—' }}
                    <n-tag v-if="l.papel === 'entrega'" size="tiny" round type="info">🛵 entrega</n-tag>
                  </dd>
                </div>
                <div class="repasse-dado">
                  <dt>{{ l.papel === 'entrega' ? 'Entregas' : 'Vendas' }}:</dt>
                  <dd>{{ l.compras.length }}</dd>
                </div>
                <div class="repasse-dado">
                  <dt>Total a receber:</dt>
                  <dd class="repasse-dado-valor">{{ formatBRL(l.valor) }}</dd>
                </div>
                <div class="repasse-dado">
                  <dt>Pago por:</dt>
                  <dd>{{ l.pago_por?.nome ?? '—' }}</dd>
                </div>
                <!-- A linha do tempo do lote, em ordem cronológica: cada envio
                     de comprovante pelo grupo, cada um que recusei e, se
                     houver, a confirmação do recebimento —
                     mesmas linhas de rótulo/valor. -->
                <div v-for="ev in eventosDoLote(l)" :key="ev.chave" class="repasse-dado" :data-test="`evento-${ev.tipo}`">
                  <dt>{{ ROTULO_EVENTO[ev.tipo] }}</dt>
                  <dd>{{ formatDataHora(ev.em) }}</dd>
                </div>
              </dl>
            </div>
            <!-- Em que pé está, quando ainda não confirmei. -->
            <div v-if="!l.confirmado_em" class="repasse-sub repasse-sub-centro">
              <n-tag v-if="l.contestado && comprovantesProprios(l).length > 0" size="tiny" type="error" round>você recusou o comprovante — o grupo voltou a dever este valor</n-tag>
              <n-tag v-else-if="l.contestado" size="tiny" type="error" round data-test="lote-nao-recebido">você disse que não recebeu — o grupo voltou a dever este valor</n-tag>
              <n-tag v-else-if="l.prazo_contestacao_encerrado" size="tiny" type="success" round data-test="meu-lote-encerrado">pago — prazo para contestar encerrado</n-tag>
              <n-tag v-else-if="lotePago(l)" size="tiny" type="success" round data-test="meu-lote-pago">pago — comprovante anexado</n-tag>
              <n-tag v-else size="tiny" type="warning" round data-test="meu-lote-sem-comprovante">aguardando o comprovante do grupo</n-tag>
            </div>

            <!-- Detalhe de cada venda: o que foi comprado e por quem, com a sua
                 parte destacada (o quinhão e as linhas que são deste produtor). -->
            <h4 v-if="l.compras.length > 0" class="repasse-secao-titulo">Clientes que compraram neste repasse</h4>
            <n-collapse class="repasse-vendas">
              <n-collapse-item v-for="v in l.compras" :key="v.compra_id">
                <template #header>
                  <div class="venda-header">
                    <span class="venda-comprador">
                      {{ nomeComprador(v.comprador) }}
                      <n-tag v-if="v.tipo === 'postagem'" size="tiny" round type="warning">reembolso da postagem</n-tag>
                    </span>
                    <span class="repasse-valor destaque">{{ formatBRL(v.valor) }}</span>
                  </div>
                </template>
                <!-- Entrega: o que se recebe aqui é o frete, não produto — só
                     diz que é entrega e aponta para o card da venda. -->
                <template v-if="l.papel === 'entrega'">
                  <div class="repasse-sub" data-test="venda-entrega">
                    {{ formatDataHora(v.data) }} ·
                    {{ v.tipo === 'postagem' ? 'Reembolso da postagem deste pedido nos Correios' : 'Entrega deste pedido — você recebe o frete' }}
                  </div>
                </template>
                <template v-else>
                  <div class="repasse-sub">
                    {{ formatDataHora(v.data) }}
                    · {{ itensMeus(v).length }} {{ itensMeus(v).length === 1 ? 'item seu' : 'itens seus' }}
                  </div>
                  <!-- Só os produtos DESTE produtor: o que os outros venderam
                       no mesmo pedido não é assunto do repasse dele. -->
                  <ul class="venda-itens">
                    <li v-for="(it, i) in itensMeus(v)" :key="i" class="venda-item meu" data-test="venda-item">
                      <span class="venda-item-nome">
                        {{ it.titulo || 'Item' }}<template v-if="it.rotulo"> · {{ it.rotulo }}</template>
                      </span>
                      <span class="venda-item-qtd">
                        {{ formatQuantidadeItem({ quantidade: it.quantidade, unidade: it.unidade, quantidade_por_unidade: it.quantidade_por_unidade }) }} · {{ formatBRL(it.preco_unitario) }} cada
                      </span>
                    </li>
                  </ul>
                </template>
                <div class="venda-link-linha">
                  <!-- Mesmo azul do botão Compartilhar do card de produto (info + quaternary). -->
                  <n-button type="info" quaternary size="small" class="venda-link" data-test="venda-link" @click="abrirVenda(v.compra_id, l.grupo?.id)">
                    Ver esta venda em Nossas Vendas ›
                  </n-button>
                </div>
              </n-collapse-item>
            </n-collapse>

            <!-- Aqui o comprovante é a prova do pagamento — a pessoa confere com
                 a própria conta —, então fica aberto e centralizado, não atrás
                 de um dropdown. -->
            <!-- Auditoria: o Pix usado neste pagamento, fechado até clicar. -->
            <PixUsado :codigo="l.copia_cola" :arquivo-url="`/auth/repasses-lote/${l.id}/qrcode/arquivo`" centralizado />
            <h4 v-if="l.comprovantes.length > 0" class="repasse-secao-titulo">Comprovante desse repasse</h4>
            <ComprovantesPix
              :comprovantes="l.comprovantes"
              :pago="!!l.confirmado_em"
              sem-confirmacao
              sem-dropdown
              centralizado
              com-hora
            />

            <!-- D91: passado o prazo de contestar, o lote está selado — não há ação. -->
            <div v-if="!l.confirmado_em && l.prazo_contestacao_encerrado" class="repasse-sub repasse-sub-centro" data-test="aviso-prazo-encerrado">
              O prazo para contestar este repasse terminou<template v-if="l.contestar_ate"> em {{ formatData(l.contestar_ate) }}</template>.
              Se o dinheiro não chegou, fale com o grupo.
            </div>
            <template v-else-if="!l.confirmado_em">
              <!-- Com comprovante anexado o repasse já conta como pago: não há
                   o que confirmar, só a saída de contestar. -->
              <div v-if="comprovanteAtivo(l)" class="repasse-sub repasse-sub-centro" data-test="aviso-sem-confirmacao">
                Se o Pix chegou na sua conta, não precisa fazer nada. Se não chegou, ou o comprovante não é
                deste repasse, avise o grupo pelo botão abaixo<template v-if="l.contestar_ate"> até <strong>{{ formatData(l.contestar_ate) }}</strong></template>.
              </div>
              <div class="repasse-acoes">
                <!-- Confirmar é opcional e só cabe no lote SEM comprovante em
                     avaliação (Pix combinado por fora: dá baixa sem a prova). -->
                <n-button
                  v-if="!comprovanteAtivo(l)"
                  size="small"
                  type="primary"
                  class="btn-acao"
                  :loading="confirmando === l.id"
                  :disabled="aguardandoNovoComprovante(l)"
                  @click="abrirConfirmacao(l)"
                >
                  ✓ Confirmar recebimento
                </n-button>

                <ConfirmarAntes titulo="Recusar comprovante?" positive-text="Recusar comprovante"
                  v-if="comprovanteAtivo(l)"
                  @positive-click="rejeitarComprovante(l, comprovanteAtivo(l)!)"
                >
                  <template #trigger>
                    <n-button size="small" type="error" class="btn-acao" :loading="rejeitando === comprovanteAtivo(l)?.id">
                      ✕ Não recebi / comprovante inválido
                    </n-button>
                  </template>
                  O repasse volta a ficar pendente. Vamos pedir ao grupo que envie o comprovante correto ou faça o pagamento.
                </ConfirmarAntes>

                <!-- Sem comprovante próprio não há o que recusar: a outra saída
                     é dizer que o dinheiro não caiu. -->
                <ConfirmarAntes titulo="Não recebeu o repasse?" positive-text="Avisar o grupo" v-else-if="podeDizerNaoRecebi(l)" @positive-click="contestarLote(l)">
                  <template #trigger>
                    <n-button size="small" type="error" class="btn-acao" :loading="contestando === l.id" data-test="btn-nao-recebi">
                      ✕ Não recebi
                    </n-button>
                  </template>
                  O valor volta a contar como dívida. Vamos pedir ao grupo que envie o comprovante ou faça o pagamento.
                </ConfirmarAntes>
              </div>
              <div v-if="l.contestado && comprovantesProprios(l).length === 0" class="repasse-sub repasse-sub-centro">
                Você disse que não recebeu — o grupo foi avisado. Se o dinheiro cair, confirme aqui; se chegar um
                comprovante, ele aparece acima para você avaliar.
              </div>
              <!-- Os recusados ficam no histórico logo acima (apagados, com a
                   data da recusa); aqui só o porquê de o botão estar travado. -->
              <div v-if="aguardandoNovoComprovante(l)" class="repasse-sub repasse-sub-centro">
                Comprovante marcado como inválido — o grupo foi avisado. Assim que anexarem outro,
                ele aparece aqui para você avaliar.
              </div>
            </template>
          </div>
        </template>
      </template>
    </div>

    <!-- O "i" da tabela Por pessoa. -->
    <n-modal v-model:show="colunasInfoShow" preset="card" title="O que cada coluna soma" class="colunas-info-modal" style="max-width: 460px;" data-test="por-pessoa-info-modal">
      <p><strong>Vendido</strong> e <strong>Quinhão</strong> contam todo pedido do grupo que o cliente já pagou, mesmo antes da entrega. Vendido é o valor dos itens da pessoa; Quinhão é a parte que cabe a ela, descontada a parte do grupo.</p>
      <p><strong>Pendente</strong> só começa a contar depois que o pedido é <strong>entregue</strong>. Se o pedido tem algum item não perecível, espera ainda os <strong>7 dias</strong> em que o cliente pode desistir da compra (Código de Defesa do Consumidor). Pedido só com perecíveis libera na hora da entrega.</p>
      <p><strong>Pago</strong> é o repasse já feito, com comprovante anexado.</p>
      <p>Por isso o Quinhão pode ser maior que Pago + Pendente: a diferença são pedidos pagos que ainda não foram entregues, ou que estão dentro dos 7 dias.</p>
    </n-modal>

    <!-- Confirmação do recebimento. Fecha no botão voltar do celular, como os
         outros modais do app. -->
    <n-modal :mask-closable="false"
      v-model:show="confirmarShow"
      preset="dialog"
      :negative-button-props="{ secondary: true, ghost: false }"
      type="success"
      title="Confirmar recebimento?"
      :content="textoConfirmacao"
      positive-text="Confirmar recebimento"
      negative-text="Cancelar"
      @positive-click="confirmarPeloModal"
    />

    <!-- Menu inferior — alterna entre as duas faces (só quando a lente de grupo
         está disponível; um produtor solo vê apenas "Meus repasses"). -->
    <Teleport v-if="podeVerLenteGrupo" to="#app-bottom-slot">
      <div class="bottom-action-bar" :class="{ 'lens-grupo': !!grupoContexto }">
        <!-- Porta visível: sem financeiro, tocar em "Repasses do grupo"
             explica e deixa pedir acesso em vez de trocar de face. -->
        <button class="bottom-action-btn" :class="{ active: modo === 'grupo' }" @click="setModo('grupo')">
          <n-icon :size="20">
            <svg viewBox="0 0 24 24"><path fill="currentColor" d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5s-3 1.34-3 3 1.34 3 3 3Zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5 5 6.34 5 8s1.34 3 3 3Zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5Zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5Z"/></svg>
          </n-icon>
          <span>Repasses do grupo</span>
        </button>
        <button class="bottom-action-btn" :class="{ active: modo === 'meus' }" @click="setModo('meus')">
          <n-icon :size="20">
            <svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4Zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4Z"/></svg>
          </n-icon>
          <span>Meus repasses</span>
        </button>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
/* All text in this tab is white; muted lines use reduced opacity, i.e. a white
   variant, rather than a different hue. */
.repasses { margin: 18px 0; color: #fff; }
.repasses, .repasses :deep(*) { color: #fff; }
/* The access tag keeps its own semantic colours (green / blue / RED for
   "sem acesso") — the white-everything rule above must not flatten it. */
.repasses :deep(.acesso-tag),
.repasses :deep(.acesso-tag *) { color: var(--n-text-color); }

/* Same width-cap as the other tabs so the content stays under the top menu. */
.container { width: 100vw; margin: auto; }
@media (min-width: 640px) { .container { width: 45rem; margin: auto; } }
@media (min-width: 900px) { .container { width: 45rem; margin: auto; } }

/* Filtro de período — mesmo idioma do histórico de entregas em Mercado. */
.hist-filtro { display: flex; flex-direction: column; gap: 8px; margin: 8px 0 12px; }
.repasse-resumo-topo { display: flex; justify-content: center; align-items: baseline; gap: 8px; flex-wrap: wrap; font-size: 0.9rem; opacity: 0.9; margin: 0 0 14px; }
.repasse-resumo-topo strong { font-size: 1.05rem; }
.resumo-sep { opacity: 0.5; }
.filtro-presets { display: flex; gap: 8px; justify-content: space-around; }
.filtro-datas { display: flex; align-items: center; gap: 8px; }
.filtro-sep { opacity: 0.6; }

.repasse-card { border-radius: 10px; padding: 12px; margin-bottom: 10px; background: rgba(127, 127, 127, 0.08); }
/* Meus repasses: 50px entre um lote e o seguinte (o primeiro fica colado ao
   filtro, como nas outras faces). */
.repasse-card-meu + .repasse-card-meu { margin-top: 50px; }
/* Lote que ainda deve comprovante (face do grupo): filete verde à esquerda, a
   cor da ação que falta. */
.repasse-card-deve-comprovante { border-left: 3px solid #7fe7c4; }
/* D53: o lote apontado pelo link do aviso. */
.repasse-card.destacado { outline: 2px solid #7fe7c4; outline-offset: 1px; }
.info-linha { display: flex; justify-content: center; margin: 6px 0 2px; }
.info-btn { font-size: 0.78rem; }
.info-i { display: inline-flex; width: 16px; height: 16px; border-radius: 50%; border: 1px solid currentColor; align-items: center; justify-content: center; font-weight: 700; font-style: italic; font-size: 0.7rem; margin-right: 4px; }
/* D42: tabela "Por pessoa" — <table> (2026-10-22): cabeçalho e linhas na mesma
   grade de colunas; o nome ocupa o que sobra, os números ficam à direita. */
.por-pessoa { margin: 0 0 14px; }
.por-pessoa-topo { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 6px; }
.por-pessoa-titulo { font-weight: 700; }
.por-pessoa-info { flex: none; }
.por-pessoa-info-i { font-weight: 700; font-style: italic; font-family: Georgia, serif; }
.por-pessoa-moeda { font-weight: 400; font-size: 11px; opacity: 0.7; }
/* Títulos compridos encurtam só no celular (a tabela tem de caber em ~360px). */
.th-curto { display: none; }
@media (max-width: 480px) {
  .th-longo { display: none; }
  .th-curto { display: inline; }
  .por-pessoa-tabela { font-size: 12px; }
  .por-pessoa-tabela th, .por-pessoa-tabela td { padding: 4px 2px; }
}
.por-pessoa-tabela { width: 100%; border-collapse: collapse; font-size: 12.5px; table-layout: auto; }
.por-pessoa-tabela th, .por-pessoa-tabela td { padding: 4px 3px; vertical-align: middle; }
.por-pessoa-cab th { opacity: 0.7; font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.03em; text-align: left; }
.por-pessoa-tabela .col-nome { width: 100%; text-align: left; }
.por-pessoa-tabela .col-num { text-align: right; white-space: nowrap; }
.por-pessoa-linha td { border-top: 1px solid rgba(255, 255, 255, 0.08); }
.por-pessoa-nome { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; font-weight: 600; }
.por-pessoa-pendente { font-weight: 700; }
.por-pessoa-aguardando { opacity: 0.85; font-style: italic; }
.por-pessoa-atrasada td { background: rgba(224, 80, 80, 0.10); }
.por-pessoa-atrasada td:first-child { border-radius: 4px 0 0 4px; }
.por-pessoa-atrasada td:last-child { border-radius: 0 4px 4px 0; }
/* De qual semana/mês é a pendência (2026-10-22). */
.repasse-semanas { margin: 2px 0 4px; }
.repasse-semana { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; font-size: 12px; opacity: 0.85; }
.repasse-semana-vencida { color: #f5b350; }
.por-pessoa-nota { font-size: 11px; opacity: 0.6; margin-top: 6px; line-height: 1.35; }
.repasse-atraso { margin: 0 0 14px; text-align: left; }
.repasse-atraso-acao { margin-top: 8px; }
.repasse-linha { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
.repasse-valor { font-weight: 700; }
.repasse-sub { font-size: 12px; opacity: 0.75; margin: 4px 0; display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.repasse-vendas { margin: 4px 0; }
/* Títulos das seções do lote em Meus repasses (clientes, comprovante):
   centralizados como o título do card, um degrau menores, 30px acima. */
.repasse-secao-titulo { margin: 30px 0 6px; font-size: 0.95rem; font-weight: 700; text-align: center; line-height: 1.3; }
.repasse-venda-linha { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; font-size: 13px; padding: 2px 0; }
.repasse-postagem-conferencia { flex-basis: 100%; display: flex; flex-wrap: wrap; align-items: center; gap: 6px; font-size: 12px; margin-top: -4px; }
.repasse-rejeitar { margin-top: 6px; }

/* Confirmar recebimento × comprovante inválido, lado a lado. */
.repasse-acoes {
  display: flex;
  justify-content: space-around;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin: 8px 0 4px;
}

/* Subtítulo do lote: linha única centralizada (o `.repasse-sub` base alinha à
   esquerda e continua assim nas outras telas). */
.repasse-sub-centro { justify-content: center; text-align: center; }

/* Cabeçalho do lote (Meus repasses): título "Repasse do dia dd/mm/yyyy" e as
   linhas de dados — grupo, vendas, total, quem pagou e as datas das minhas
   (não) confirmações. */
.repasse-cabecalho { margin-bottom: 8px; }
.repasse-titulo { margin: 0 0 8px; font-size: 1rem; font-weight: 700; text-align: center; line-height: 1.3; }
/* Grupo, data, vendas e total: uma por linha, à esquerda, afastadas da borda
   do card (o card já tem 12px de padding; aqui soma mais 8px). Tamanho de
   texto, não de título: rótulo em negrito, valor em peso normal. */
.repasse-dados { margin: 0 0 0 8px; padding: 0; text-align: left; display: flex; flex-direction: column; gap: 3px; }
.repasse-dado { display: flex; align-items: baseline; gap: 6px; font-size: 0.9rem; line-height: 1.35; }
.repasse-dado dt { font-weight: 700; margin: 0; }
.repasse-dado dd { margin: 0; font-weight: 400; }
/* Só o dinheiro a receber leva a cor dos recebimentos; dois níveis de
   seletor para vencer o `.repasses :deep(*) { color: #fff }`. */
.repasse-dado .repasse-dado-valor { color: #7fe7c4; }

/* Texto preto e em negrito nos dois botões de decisão — o fundo deles é
   colorido (verde e vermelho), então a regra branca geral não serve. */
.repasses :deep(.btn-acao),
.repasses :deep(.btn-acao *) { color: #000 !important; font-weight: 700; }

/* Sale-detail card (Meus Repasses): buyer + items, this producer's share and
   own lines highlighted. */
.venda-header { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; width: 100%; padding-right: 8px; }
.venda-comprador { font-weight: 600; }
/* O quinhão de cada venda não compete com o TOTAL do cabeçalho: mesma cor,
   peso normal. */
.repasse-valor.destaque { color: #7fe7c4; font-weight: 400; }
.venda-itens { list-style: none; margin: 6px 0 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
.venda-item { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 8px; font-size: 13px; padding: 4px 6px; border-radius: 6px; }
.venda-item.meu { background: rgba(127, 231, 196, 0.12); border-left: 3px solid #7fe7c4; }
.venda-item-nome { flex: 1 1 60%; font-weight: 500; }
.venda-link-linha { text-align: center; margin-top: 8px; }
/* O `.repasses :deep(*) { color: #fff }` lá em cima pinta TUDO de branco,
   inclusive o texto de dentro do botão. Aqui a cor volta a ser a do próprio
   botão (info = o azul do Compartilhar), nos três estados. Vale também
   para o "i" da tabela e para o botão do Pix usado (PixUsado.vue). */
.repasses :deep(.venda-link), .repasses :deep(.venda-link *),
.repasses :deep(.por-pessoa-info), .repasses :deep(.por-pessoa-info *),
.repasses :deep(.pix-usado-botao), .repasses :deep(.pix-usado-botao *) { color: var(--n-text-color); }
.repasses :deep(.venda-link:hover), .repasses :deep(.venda-link:hover *),
.repasses :deep(.por-pessoa-info:hover), .repasses :deep(.por-pessoa-info:hover *),
.repasses :deep(.pix-usado-botao:hover), .repasses :deep(.pix-usado-botao:hover *) { color: var(--n-text-color-hover); }
.repasses :deep(.venda-link:active), .repasses :deep(.venda-link:active *),
.repasses :deep(.por-pessoa-info:active), .repasses :deep(.por-pessoa-info:active *),
.repasses :deep(.pix-usado-botao:active), .repasses :deep(.pix-usado-botao:active *) { color: var(--n-text-color-pressed); }
.venda-item-qtd { color: #fff; opacity: 0.7; font-size: 12px; }

/* Pix QR + copia-e-cola block. */
.repasse-pix { display: flex; flex-direction: column; align-items: center; gap: 8px; margin: 8px 0; }
.pix-qr { width: 200px; max-width: 60vw; margin: 0 auto; border-radius: 8px; background: #fff; padding: 6px; }

/* The payment button keeps a black font on its coloured background. */
.repasses :deep(.btn-pagar),
.repasses :deep(.btn-pagar *) { color: #000 !important; }

/* Bottom menu — same shape as MinhasPlantas' bottom bar, as a two-option
   toggle (Mercado style: active gets a green accent + top edge line). */
.bottom-action-bar {
  width: 100%;
  background-color: rgb(24, 24, 28);
  border-top: 1px solid rgba(255, 255, 255, 0.1);
  display: flex;
  justify-content: space-evenly;
  align-items: stretch;
  height: 64px;
}
@media (min-width: 640px) { .bottom-action-bar { max-width: 45rem; margin: 0 auto; } }
.bottom-action-btn {
  position: relative;
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  background: none;
  border: none;
  cursor: pointer;
  color: rgba(255, 255, 255, 0.75);
  font-size: 0.72rem;
  font-family: inherit;
  padding: 0;
  transition: background-color 0.15s, color 0.15s;
}
.bottom-action-btn::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 2px;
  background-color: transparent;
  transition: background-color 0.15s;
}
.bottom-action-btn:hover { background-color: rgba(255, 255, 255, 0.06); color: #fff; }
.bottom-action-btn:active { background-color: rgba(255, 255, 255, 0.1); }
.bottom-action-btn.active { color: #7fe7c4; }
.bottom-action-btn.active::before { background-color: #7fe7c4; }

/* Sob a lente de grupo o acento vira o âmbar do topo, como no Mercado — esta
   tela é justamente uma das que se usa atuando como grupo. */
.bottom-action-bar.lens-grupo .bottom-action-btn.active { color: #e8a24a; }
.bottom-action-bar.lens-grupo .bottom-action-btn.active::before { background-color: #e8a24a; }
</style>
