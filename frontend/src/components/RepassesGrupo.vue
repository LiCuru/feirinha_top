<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useMessage } from 'naive-ui'
import { api } from '../utils/api'
import { useBackButtonClose } from '../utils/backButtonClose'
import { enviarComprovanteRepasseArquivo } from '../utils/comprovante'
import { confirmarArquivo } from '../utils/confirmarArquivo'
import { grupoContexto } from '../stores/GrupoContexto'
import { acessoDe, podeVer, permissoesProntas } from '../stores/GrupoPermissoes'
import AcessoTag from './AcessoTag.vue'
import GrupoAcessoPainel from './GrupoAcessoPainel.vue'
import ComprovantesPix from './ComprovantesPix.vue'
import TituloSticky from './TituloSticky.vue'

// Rateio grupo→produtor do Pix manual — duas faces num componente só, agora
// alternadas por um menu inferior (estilo Mercado):
//  • REPASSES DO GRUPO (lente de grupo, admin com financeiro): pendências por
//    produtor (splits congelados, só compras com a janela do CDC vencida) e
//    lotes já pagos. O admin paga escaneando o QR / copiando o Pix e ENVIA o
//    comprovante — isso registra o pagamento e muda o status num passo só.
//  • MEUS REPASSES (lente pessoal do produtor): lotes recebidos, onde ele
//    confirma o recebimento OU marca um comprovante como inválido.

interface PendenciaCompra {
  compra_id: string
  valor: number
  entregue_em?: string | null
  liberado_em?: string | null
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
}
interface VendaItem {
  titulo: string | null
  rotulo: string | null
  unidade: string | null
  quantidade: number
  preco_unitario: number
  meu: boolean            // pertence a este produtor (destaque)
}
interface Venda {
  compra_id: string
  valor: number           // quinhão deste produtor nesta venda (destaque)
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
  /** 'entrega' = frete das entregas que você fez, não o que você produziu. */
  papel?: 'produtor' | 'entrega'
  compras: Venda[]
  comprovantes: Comprovante[]
}

type Modo = 'grupo' | 'meus'

/** D42 — "Repasses por pessoa": uma linha por favorecido no recorte. */
interface PorPessoaLinha {
  favorecido: { pessoa_id: string | null; usuario_id: string | null; nome: string | null; username_slug: string | null; sem_conta: boolean }
  vendido: number
  quinhao: number
  /** Ledger (Pix registrado pela gestora) = confirmado + aguardando_confirmacao. */
  repassado: number
  /** Pago de verdade: quem recebeu confirmou no lote. */
  confirmado?: number
  /** Lote pago sem a confirmação do favorecido (pessoa sem conta nunca confirma). */
  aguardando_confirmacao?: number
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
  /** Só a parcela liberada há mais de `limite_dias` — o mínimo que destrava. */
  total_atrasado: number
  favorecidos: Array<{ pessoa_id: string | null; usuario_id: string | null; nome: string | null; sem_conta: boolean; total: number; atrasado: number; dias: number }>
}

const message = useMessage()
const podeVerLenteGrupo = computed(() => !!grupoContexto.value?.id)
const modo = ref<Modo>(podeVerLenteGrupo.value ? 'grupo' : 'meus')
const ehLenteGrupo = computed(() => modo.value === 'grupo')
const podeGerenciar = computed(() => acessoDe('financeiro') === 'gerenciar')
/** Under the lens with no financeiro grant at all — the tag says so. */
const semAcessoFinanceiro = computed(() => !!grupoContexto.value && permissoesProntas.value && !podeVer('financeiro'))

const pendencias = ref<Pendencia[]>([])
const lotes = ref<Lote[]>([])
const porPessoa = ref<PorPessoaLinha[]>([])
const atraso = ref<Atraso | null>(null)
/** Nome do favorecido de uma pendência/lote: pessoa (com ou sem conta) ou conta. */
function nomeFavorecido(x: { nome?: string | null; produtor?: { nome: string | null } | null; papel?: string }): string {
  return x.nome ?? x.produtor?.nome ?? (x.papel === 'entrega' ? 'Entregador' : 'Produtor')
}
function nomeLote(l: Lote): string {
  return l.favorecido_nome ?? l.pessoa?.nome ?? l.produtor?.nome ?? 'Produtor'
}
// ── Resumo do topo (lente do grupo) ─────────────────────────────────────────
/** O que o grupo ainda deve no recorte: soma das pendências não pagas. */
const valorPendente = computed(() => Math.round(pendencias.value.reduce((s, p) => s + p.total, 0) * 100) / 100)
/** Um lote "tem comprovante" quando existe ao menos um não recusado. */
function temComprovanteValido(l: Lote): boolean {
  return l.comprovantes.some((c) => !c.rejeitado_em)
}
/** Membros ainda sem comprovante nas mãos: pendência não paga, ou lote pago
 *  e não confirmado cujo(s) comprovante(s) faltam ou foram recusados. */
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

function formatBRL(v: number): string {
  return `R$ ${v.toFixed(2).replace('.', ',')}`
}
function formatData(s: string | null | undefined): string {
  return s ? new Date(s).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }) : ''
}
function nomeComprador(c: { nome: string | null } | null): string {
  return c?.nome ?? 'Comprador'
}

// ── Recorte por período (só a lente de grupo) ───────────────────────────────
// Enviado ao servidor como epoch em ms, que é o que os seletores produzem —
// assim o total e o Pix do lote saem do mesmo recorte que está na tela.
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
  carregar()
}
function onPeriodoManual() {
  periodoPreset.value = (periodoDe.value || periodoAte.value) ? 'custom' : 'all'
  carregar()
}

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
}
onMounted(carregar)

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
    const lote = await resp.json()
    const up = await enviarComprovanteRepasseArquivo(lote.id, file)
    if (!up.ok) {
      const body = await up.json().catch(() => ({}))
      message.error(body.error ?? 'Pagamento registrado, mas falhou anexar o comprovante — anexe pela lista de lotes abaixo.')
    } else {
      message.success(p.sem_conta
        ? 'Pagamento registrado e comprovante enviado — pessoa sem conta, sem aviso nem confirmação.'
        : 'Pagamento registrado e comprovante enviado — o produtor foi avisado.')
    }
    await carregar()
  } catch {
    message.error('Falha ao registrar o pagamento')
  } finally { enviando.value = null }
}

// Anexar mais um comprovante a um lote já existente (admin).
async function enviarComprovanteLote(loteId: string, ev: Event) {
  const input = ev.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  if (!(await confirmarArquivo(file, { titulo: 'Anexar este comprovante ao repasse?', confirmar: 'É este, anexar' }))) return
  enviando.value = loteId
  try {
    const resp = await enviarComprovanteRepasseArquivo(loteId, file)
    if (!resp.ok) {
      const body = await resp.json().catch(() => ({}))
      message.error(body.error ?? 'Falha ao enviar o comprovante')
      return
    }
    message.success('Comprovante anexado — o produtor foi avisado.')
    await carregar()
  } catch {
    message.error('Falha ao enviar o comprovante')
  } finally { enviando.value = null }
}

// Confirmar recebimento é irreversível e diz ao grupo "o dinheiro caiu" — vale
// um passo a mais antes. A flag do modal é separada do payload: derivar o
// `show` do payload esvazia o conteúdo no meio da animação de saída e parece um
// segundo diálogo (mesmo problema já corrigido no diálogo de pagamento).
const confirmarShow = ref(false)
const loteParaConfirmar = ref<Lote | null>(null)
useBackButtonClose(confirmarShow)

const textoConfirmacao = computed(() => {
  const l = loteParaConfirmar.value
  if (!l) return ''
  return `Confirme só depois de ver ${formatBRL(l.valor)} de ${l.grupo?.nome ?? 'o grupo'} na sua conta.`
    + ' O grupo será avisado de que o repasse chegou, e isso não pode ser desfeito.'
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
  return l.comprovantes.find((c) => !c.rejeitado_em) ?? null
}

/**
 * Recusou o comprovante e ainda não chegou outro → não dá para confirmar: quem
 * disse que a prova não serve não pode, no toque seguinte, dá-la por boa. Lote
 * sem comprovante nenhum segue confirmável (Pix combinado por fora). O servidor
 * aplica a mesma regra — aqui é só para explicar antes de o toque falhar.
 */
function aguardandoNovoComprovante(l: Lote): boolean {
  return l.comprovantes.length > 0 && !comprovanteAtivo(l)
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
           "Meus repasses" é da pessoa (todo membro), então não leva etiqueta;
           "Repasses do grupo" diz o nível ou "sem acesso" (com o painel). -->
      <AcessoTag
        v-if="ehLenteGrupo"
        :nivel="acessoDe('financeiro')"
        :sem-acesso="semAcessoFinanceiro"
      />
      <TituloSticky :texto="ehLenteGrupo ? 'Repasses do grupo' : 'Meus repasses'" />
    </div>

    <div class="container">
      <!-- ─── REPASSES DO GRUPO (lente de grupo) ─────────────────────────── -->
      <template v-if="ehLenteGrupo">
        <!-- Recorte por data de liberação. Fica fora do v-if de carregamento
             para o seletor de data não desmontar no meio de uma escolha. O
             filtro é do SERVIDOR: o total, o copia-e-cola e o QR vêm do mesmo
             recorte, então o que está na tela é exatamente o que se paga.
             Some na porta trancada (sem financeiro): o painel é o conteúdo. -->
        <div v-if="!semAcessoFinanceiro" class="hist-filtro">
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

        <!-- ATRASO: quinhão liberado há mais de um mês sem repasse. Não é
             lembrete — é a dívida do grupo com quem produziu, e enquanto
             existir o grupo não publica anúncio novo. -->
        <n-alert
          v-if="!carregando && !semAcesso && !semAcessoFinanceiro && atraso?.atrasado"
          type="error"
          class="repasse-atraso"
          data-test="repasse-atraso"
          :title="`Repasse atrasado há ${atraso.dias} dias — o grupo precisa pagar`"
        >
          O grupo está há mais de {{ atraso.limite_dias }} dias sem repassar <strong>{{ formatBRL(atraso.total_atrasado) }}</strong> a
          {{ atraso.favorecidos.length }} pessoa{{ atraso.favorecidos.length === 1 ? '' : 's' }}<template v-if="atraso.total > atraso.total_atrasado"> ({{ formatBRL(atraso.total) }} devidos no total)</template>:
          <span v-for="(f, i) in atraso.favorecidos" :key="f.pessoa_id ?? f.usuario_id ?? i">
            <strong>{{ f.nome ?? 'Produtor' }}</strong> ({{ formatBRL(f.atrasado) }} há {{ f.dias }} dias){{ i < atraso.favorecidos.length - 1 ? ', ' : '.' }}
          </span>
          Enquanto não pagar, o grupo não publica anúncio novo. Pague pelas pendências abaixo — quem recebeu confirma por aqui, e a moderação foi avisada.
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
          <div class="por-pessoa-titulo">Por pessoa</div>
          <div class="por-pessoa-tabela">
            <div class="por-pessoa-cab">
              <span>Pessoa</span><span>Vendido</span><span>Quinhão</span>
              <span title="Quem recebeu confirmou o recebimento do lote">Confirmado</span>
              <span title="Lote pago pela gestora, ainda sem a confirmação de quem recebe">Aguardando</span>
              <span>Pendente</span>
            </div>
            <div v-for="l in porPessoa" :key="l.favorecido.pessoa_id ?? l.favorecido.usuario_id ?? ''" class="por-pessoa-linha" :class="{ 'por-pessoa-atrasada': l.atrasado }" data-test="por-pessoa-linha">
              <span class="por-pessoa-nome">
                {{ l.favorecido.nome ?? 'Produtor' }}
                <n-tag v-if="l.favorecido.sem_conta" size="tiny" round type="warning">sem conta</n-tag>
                <n-tag v-if="l.atrasado" size="tiny" round type="error" data-test="por-pessoa-atraso">{{ l.atraso_dias }} dias</n-tag>
              </span>
              <span>{{ formatBRL(l.vendido) }}</span>
              <span>{{ formatBRL(l.quinhao) }}</span>
              <span data-test="por-pessoa-confirmado">{{ formatBRL(l.confirmado ?? 0) }}</span>
              <span
                :class="{ 'por-pessoa-aguardando': (l.aguardando_confirmacao ?? 0) > 0 }"
                :title="l.favorecido.sem_conta && (l.aguardando_confirmacao ?? 0) > 0 ? 'Pessoa sem conta não confirma pelo app — a prova é o comprovante do lote' : undefined"
                data-test="por-pessoa-aguardando"
              >{{ formatBRL(l.aguardando_confirmacao ?? 0) }}</span>
              <span :class="{ 'por-pessoa-pendente': l.pendente > 0 }">{{ formatBRL(l.pendente) }}</span>
            </div>
          </div>
          <div class="por-pessoa-nota">
            Confirmado = quem recebeu disse que recebeu. Aguardando = a gestora registrou o Pix, mas a pessoa ainda não confirmou
            (quem não tem conta não confirma — vale o comprovante). Pendente = liberado e ainda sem repasse.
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
              : 'Nenhum repasse pendente neste período.'"
            size="small"
          />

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

            <!-- O que está sendo pago, num dropdown -->
            <n-collapse class="repasse-vendas">
              <n-collapse-item
                :title="p.papel === 'entrega'
                  ? `${p.compras.length} entrega${p.compras.length > 1 ? 's' : ''} na cidade`
                  : `${p.compras.length} venda${p.compras.length > 1 ? 's' : ''} liberada${p.compras.length > 1 ? 's' : ''}`"
              >
                <div v-for="(c, i) in p.compras" :key="c.compra_id" class="repasse-venda-linha">
                  <span>
                    {{ p.papel === 'entrega' ? 'Entrega' : 'Venda' }} {{ i + 1 }}<template v-if="c.liberado_em"> · liberada {{ formatData(c.liberado_em) }}</template>
                  </span>
                  <span class="repasse-valor">{{ formatBRL(c.valor) }}</span>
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

          <!-- Lotes já pagos do grupo -->
          <div v-for="l in lotes" :key="l.id" class="repasse-card" data-test="lote">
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
              <!-- Pessoa sem conta não confirma no app: o comprovante anexado é o registro. -->
              <n-tag v-else-if="l.pessoa?.sem_conta" size="tiny" type="info" round>pago — sem confirmação no app (pessoa sem conta)</n-tag>
              <n-tag v-else size="tiny" type="warning" round>aguardando confirmação do produtor</n-tag>
            </div>

            <ComprovantesPix :comprovantes="l.comprovantes" :pago="!!l.confirmado_em" />

            <template v-if="podeGerenciar && !l.confirmado_em">
              <input
                type="file"
                accept="image/*,application/pdf"
                style="display: none;"
                :id="`lote-file-${l.id}`"
                @change="enviarComprovanteLote(l.id, $event)"
              />
              <n-button
                size="small"
                :loading="enviando === l.id"
                style="margin-top: 6px;"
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
            v-if="lotes.length === 0"
            description="Você ainda não tem repasses de nenhum grupo."
            size="small"
          />
          <div v-for="l in lotes" :key="l.id" class="repasse-card">
            <!-- Cabeçalho centralizado: de quem veio e quando caiu, com o total
                 logo abaixo. A data mora aqui, não na linha de baixo. -->
            <div class="repasse-cabecalho">
              <div class="repasse-titulo">
                {{ l.grupo?.nome ?? 'Grupo' }} · {{ formatData(l.pago_em) }}
                <n-tag v-if="l.papel === 'entrega'" size="tiny" round type="info">🛵 entrega</n-tag>
              </div>
              <div class="repasse-total">
                <span class="repasse-contagem">{{ l.compras.length }} venda{{ l.compras.length > 1 ? 's' : '' }}</span>
                <span class="total-rotulo">TOTAL</span> {{ formatBRL(l.valor) }}
              </div>
            </div>
            <!-- Quem pagou e em que pé está, na mesma linha, centralizados. -->
            <div class="repasse-sub repasse-sub-centro">
              <span class="pago-info">Pago por {{ l.pago_por?.nome ?? '—' }}</span>
              <n-tag v-if="l.confirmado_em" size="tiny" type="success" round>você confirmou {{ formatData(l.confirmado_em) }}</n-tag>
              <n-tag v-else size="tiny" type="warning" round>aguardando confirmação</n-tag>
            </div>

            <!-- Detalhe de cada venda: o que foi comprado e por quem, com a sua
                 parte destacada (o quinhão e as linhas que são deste produtor). -->
            <n-collapse class="repasse-vendas">
              <n-collapse-item v-for="v in l.compras" :key="v.compra_id">
                <template #header>
                  <div class="venda-header">
                    <span class="venda-comprador">{{ nomeComprador(v.comprador) }}</span>
                    <span class="repasse-valor destaque">{{ formatBRL(v.valor) }}</span>
                  </div>
                </template>
                <div class="repasse-sub">
                  {{ formatData(v.data) }}
                  <template v-if="v.total != null"> · pedido {{ formatBRL(v.total) }}</template>
                  · {{ v.itens.length }} {{ v.itens.length === 1 ? 'item' : 'itens' }}
                </div>
                <ul class="venda-itens">
                  <li
                    v-for="(it, i) in v.itens"
                    :key="i"
                    class="venda-item"
                    :class="{ meu: it.meu }"
                  >
                    <span class="venda-item-nome">
                      {{ it.titulo || 'Item' }}<template v-if="it.rotulo"> · {{ it.rotulo }}</template>
                    </span>
                    <span class="venda-item-qtd">
                      {{ it.quantidade }}{{ it.unidade ? ' ' + it.unidade : '' }} × {{ formatBRL(it.preco_unitario) }}
                    </span>
                    <n-tag v-if="it.meu" size="tiny" type="success" round>seu</n-tag>
                  </li>
                </ul>
              </n-collapse-item>
            </n-collapse>

            <!-- Aqui o comprovante é a prova que se olha ANTES de confirmar, então
                 fica aberto e centralizado — não atrás de um dropdown. -->
            <ComprovantesPix
              :comprovantes="l.comprovantes"
              :pago="!!l.confirmado_em"
              sem-dropdown
              centralizado
            />

            <template v-if="!l.confirmado_em">
              <!-- As duas saídas possíveis lado a lado: recebi, ou o comprovante
                   não presta. -->
              <div class="repasse-acoes">
                <n-button
                  size="small"
                  type="primary"
                  class="btn-acao"
                  :loading="confirmando === l.id"
                  :disabled="aguardandoNovoComprovante(l)"
                  @click="abrirConfirmacao(l)"
                >
                  ✓ Confirmar recebimento
                </n-button>

                <n-popconfirm
                  v-if="comprovanteAtivo(l)"
                  @positive-click="rejeitarComprovante(l, comprovanteAtivo(l)!)"
                >
                  <template #trigger>
                    <n-button size="small" type="error" class="btn-acao" :loading="rejeitando === comprovanteAtivo(l)?.id">
                      ✕ Comprovante inválido
                    </n-button>
                  </template>
                  Marcar este comprovante como inválido? O grupo será avisado para anexar um correto.
                </n-popconfirm>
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

    <!-- Confirmação do recebimento. Fecha no botão voltar do celular, como os
         outros modais do app. -->
    <n-modal
      v-model:show="confirmarShow"
      preset="dialog"
      type="success"
      title="Confirmar recebimento?"
      :content="textoConfirmacao"
      positive-text="Já recebi, confirmar"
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
/* D42: tabela "Por pessoa" — grade de 5 colunas, nome com largura livre. */
.por-pessoa { margin: 0 0 14px; }
.por-pessoa-titulo { font-weight: 700; margin-bottom: 6px; }
.por-pessoa-tabela { display: flex; flex-direction: column; gap: 4px; font-size: 12.5px; }
.por-pessoa-cab, .por-pessoa-linha { display: grid; grid-template-columns: 1.6fr 1fr 1fr 1fr 1fr 1fr; gap: 6px; align-items: center; }
.por-pessoa-cab { opacity: 0.7; font-size: 11px; text-transform: uppercase; letter-spacing: 0.03em; }
.por-pessoa-linha { padding: 4px 0; border-top: 1px solid rgba(255, 255, 255, 0.08); }
.por-pessoa-nome { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; font-weight: 600; }
.por-pessoa-pendente { font-weight: 700; }
.por-pessoa-aguardando { opacity: 0.85; font-style: italic; }
.por-pessoa-atrasada { background: rgba(224, 80, 80, 0.10); border-radius: 4px; }
.por-pessoa-nota { font-size: 11px; opacity: 0.6; margin-top: 6px; line-height: 1.35; }
.repasse-atraso { margin: 0 0 14px; text-align: left; }
.repasse-linha { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
.repasse-valor { font-weight: 700; }
.repasse-sub { font-size: 12px; opacity: 0.75; margin: 4px 0; display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.repasse-vendas { margin: 4px 0; }
.repasse-venda-linha { display: flex; justify-content: space-between; gap: 8px; font-size: 13px; padding: 2px 0; }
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

/* "Pago …" em verde: é a informação de que o dinheiro saiu do grupo. Precisa de
   dois níveis de seletor para vencer o `.repasses :deep(*) { color: #fff }`. */
.repasse-sub .pago-info { color: #7fe7c4; }

/* Subtítulo do lote: linha única centralizada (o `.repasse-sub` base alinha à
   esquerda e continua assim nas outras telas). */
.repasse-sub-centro { justify-content: center; text-align: center; }

/* Cabeçalho do lote (Meus repasses): quem pagou e quando, com o TOTAL embaixo. */
.repasse-cabecalho { text-align: center; margin-bottom: 8px; }
.repasse-cabecalho .repasse-titulo { font-size: 1.15rem; font-weight: 700; line-height: 1.3; }
/* A contagem abre a linha do TOTAL, em branco e peso normal — grande o
   bastante para se ler junto, sem disputar com o valor. O afastamento é
   margem, não espaços: HTML colapsa espaços repetidos num só. */
.repasse-cabecalho .repasse-contagem { color: #fff; font-size: 15.6px; font-weight: 400; opacity: 0.75; margin-right: 3rem; }
.repasse-cabecalho .repasse-total { color: #7fe7c4; font-size: 1.05rem; font-weight: 700; margin-top: 2px; }
.repasse-cabecalho .total-rotulo { font-size: 0.72rem; letter-spacing: 0.08em; opacity: 0.8; margin-right: 4px; }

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
