<template>
  <!--
    Admin financeiro — caixa da plataforma. Rota gated por requiresFinanceiro
    (grant financeiro/gerenciar); o backend revalida em /auth/financeiro/*.
    D40 (2026-08-23): a feirinha NÃO retém comissão por venda — a receita é a
    MENSALIDADE de quem vende (AdminAssinaturas). O que entra por venda vai
    integralmente ao produtor (e ao grupo, na parte que o próprio grupo define
    para si); esta tela só registra mensalidades e paga os repasses.
  -->
  <div class="financeiro-page">
    <Teleport to="#topmenu-actions-slot">
      <div class="financeiro-titulo-slot">
        <span class="financeiro-titulo-text">Financeiro</span>
      </div>
    </Teleport>

    <div class="container">
      <n-card size="small" class="fin-card fin-modelo">
        <h3 class="fin-subtitulo">Como a plataforma se sustenta</h3>
        <p class="fin-explicacao">
          A feirinha <strong>não cobra comissão sobre as vendas</strong>. Quem
          vende paga uma <strong>mensalidade</strong> (Pix manual para a
          plataforma), registrada logo abaixo. Numa venda, o valor dos produtos
          vai inteiro ao produtor — numa venda com marca de grupo, o grupo
          separa para si a parte que os próprios gestores do grupo definirem —
          e o frete vai a quem organiza a entrega.
        </p>
      </n-card>

      <!-- ══════════════ ASSINATURAS (D35/D40) ══════════════ -->
      <AdminAssinaturas />

      <!-- ══════════════ REPASSES ══════════════ -->
      <n-card size="small" class="fin-card">
        <h3 class="fin-subtitulo">
          Repasses aos vendedores
          <n-tag v-if="repSimulado" type="warning" size="tiny" style="margin-left: 6px;">modo simulado</n-tag>
          <n-button size="tiny" tertiary style="margin-left: auto;" :loading="repLoading" data-test="rep-recarregar" @click="carregarRepasses">Recarregar</n-button>
        </h3>
        <p class="fin-explicacao">
          O que o comprador pagou é repassado <strong>por inteiro</strong> —
          produtos ao produtor, frete a quem entrega, e a parte do grupo (se o
          grupo definiu uma) ao grupo; a plataforma não retém nada.
          Um pedido entra na fila quando está <strong>pago</strong>,
          <strong>entregue</strong> e a janela de arrependimento venceu
          (perecíveis liberam na entrega; pedidos com item não perecível
          liberam 7 dias depois — CDC art. 49). Reembolsos dentro da janela
          saem da fila sozinhos, porque o dinheiro nunca foi repassado.
        </p>
        <n-spin v-if="repLoading" />
        <template v-else>
          <!-- Totalizadores + filtro (B1): o admin vê o tamanho da fila antes da lista. -->
          <div class="fin-totais" data-test="rep-totais">
            <div class="fin-total"><span>Liberado</span><strong>{{ brl(totalLiberado) }}</strong><small>{{ repLiberados.length }} repasse(s)</small></div>
            <div class="fin-total"><span>Aguardando CDC</span><strong>{{ brl(totalAguardando) }}</strong><small>{{ repAguardando.length }}</small></div>
            <div class="fin-total"><span>Pago no período</span><strong>{{ brl(totalPagoPeriodo) }}</strong><small>{{ historicoFiltrado.length }}</small></div>
          </div>
          <div class="fin-filtros">
            <n-input v-model:value="filtroTexto" size="small" clearable placeholder="Favorecido ou nº do pedido" style="max-width: 240px;" />
            <n-date-picker v-model:value="filtroPeriodo" type="daterange" size="small" format="dd/MM/yyyy" clearable style="max-width: 280px;" />
          </div>
          <n-empty v-if="liberadosFiltrados.length === 0" description="Nenhum repasse liberado no momento" style="margin-bottom: 10px;" />
          <div v-for="r in liberadosFiltrados" :key="r.compra_id + r.favorecido_tipo + r.favorecido_id" class="rep-linha">
            <div class="rep-info">
              <strong>{{ r.favorecido_nome ?? (r.favorecido_tipo === 'grupo' ? 'Grupo' : 'Produtor') }}</strong>
              <n-tag size="tiny" :type="r.favorecido_tipo === 'grupo' ? 'info' : 'default'">{{ r.favorecido_tipo }}</n-tag>
              <span class="rep-valor">{{ brl(r.valor) }}</span>
            </div>
            <div class="rep-meta">
              pedido {{ r.compra_id.slice(0, 8) }} · liberado {{ formatDate(String(r.liberado_em)) }}
              · Pix: <code v-if="r.pix_key">{{ r.pix_key }}</code>
              <n-tag v-else size="tiny" type="warning" data-test="sem-chave">favorecido sem chave Pix — só pagamento manual</n-tag>
            </div>
            <n-space size="small">
              <n-button
                v-if="repEnvioAutomatico"
                size="tiny"
                type="primary"
                :loading="repPagando === r.compra_id + r.favorecido_tipo + r.favorecido_id"
                :disabled="!r.pix_key"
                :title="r.pix_key ? '' : 'Sem chave Pix cadastrada'"
                @click="pagarRepasse(r, true)"
              >
                💸 Pagar via Pix{{ repSimulado ? ' (simulado)' : '' }}
              </n-button>
              <n-button
                size="tiny"
                tertiary
                :loading="repPagando === r.compra_id + r.favorecido_tipo + r.favorecido_id"
                data-test="rep-manual"
                @click="abrirPagamentoManual(r)"
              >
                Marcar pago manualmente
              </n-button>
            </n-space>
          </div>

          <template v-if="repAguardando.length > 0">
            <h4 class="fin-subtitulo" style="margin-top: 12px;">Aguardando janela do CDC</h4>
            <div v-for="r in aguardandoFiltrados" :key="'w' + r.compra_id + r.favorecido_tipo + r.favorecido_id" class="fin-historico-linha">
              {{ r.favorecido_nome ?? r.favorecido_tipo }} · {{ brl(r.valor) }}
              · libera {{ formatDate(String(r.liberado_em)) }}
            </div>
          </template>

          <template v-if="historicoFiltrado.length > 0">
            <h4 class="fin-subtitulo" style="margin-top: 12px;">Repasses executados</h4>
            <div v-for="h in historicoFiltrado" :key="h.id" class="fin-historico-linha">
              {{ h.favorecido }} · {{ brl(h.valor ?? 0) }} · {{ metodoLabel(h.metodo) }}
              · {{ formatDate(String(h.pago_em)) }} · por {{ h.pago_por ?? '—' }}
              <span v-if="h.e2e_id"> · E2E <code>{{ h.e2e_id }}</code></span>
            </div>
          </template>
        </template>
      </n-card>

      <!-- Pagamento manual: E2E (opcional) + observação, para o histórico ter rastro. -->
      <n-modal v-model:show="showManual" preset="card" title="Registrar repasse pago por fora" style="width: 92vw; max-width: 460px;">
        <p class="fin-explicacao" v-if="manualAlvo">
          {{ manualAlvo.favorecido_nome ?? manualAlvo.favorecido_tipo }} · {{ brl(manualAlvo.valor) }} · pedido {{ manualAlvo.compra_id.slice(0, 8) }}
        </p>
        <n-input v-model:value="manualE2e" placeholder="E2E do Pix (opcional, ex.: E1234…)" :maxlength="64" style="margin-bottom: 8px;" />
        <n-input v-model:value="manualObs" type="textarea" :rows="3" :maxlength="500" show-count placeholder="Observação (como/quando foi pago)" />
        <n-space justify="end" style="margin-top: 12px;">
          <n-button @click="showManual = false">Cancelar</n-button>
          <n-button type="primary" :loading="!!repPagando" data-test="rep-manual-confirmar" @click="confirmarPagamentoManual">Registrar como pago</n-button>
        </n-space>
      </n-modal>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useMessage } from 'naive-ui'
import { api } from '../utils/api'
import AdminAssinaturas from '../components/AdminAssinaturas.vue'

const message = useMessage()

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString('pt-BR')
}

// ── Repasses ────────────────────────────────────────────────────────────────
interface RepItem {
  compra_id: string
  favorecido_tipo: 'produtor' | 'grupo'
  favorecido_id: string
  favorecido_nome: string | null
  pix_key: string | null
  valor: number
  entregue_em: string | null
  liberado_em: string
}
interface RepHist {
  id: string; compra_id: string; favorecido: string; valor: number | null
  pix_key: string | null; metodo: string; e2e_id: string | null; pago_em: string; pago_por: string | null
}

const repLoading = ref(true)
const repLiberados = ref<RepItem[]>([])
const repAguardando = ref<RepItem[]>([])
const repHistorico = ref<RepHist[]>([])
const repEnvioAutomatico = ref(false)
const repSimulado = ref(false)
const repPagando = ref<string | null>(null)

// ── Filtros / totais (B1) ──
const filtroTexto = ref('')
const filtroPeriodo = ref<[number, number] | null>(null)
function bate(texto: string, ...campos: Array<string | null | undefined>): boolean {
  const q = texto.trim().toLowerCase()
  if (!q) return true
  return campos.some((c) => (c ?? '').toLowerCase().includes(q))
}
function noPeriodo(iso: string | null | undefined): boolean {
  if (!filtroPeriodo.value || !iso) return true
  const t = new Date(iso).getTime()
  const [a, b] = filtroPeriodo.value
  return t >= a && t <= b + 86_399_999
}
const liberadosFiltrados = computed(() => repLiberados.value.filter((r) => bate(filtroTexto.value, r.favorecido_nome, r.compra_id)))
const aguardandoFiltrados = computed(() => repAguardando.value.filter((r) => bate(filtroTexto.value, r.favorecido_nome, r.compra_id)))
const historicoFiltrado = computed(() => repHistorico.value.filter((h) => bate(filtroTexto.value, h.favorecido, h.compra_id) && noPeriodo(h.pago_em)))
const totalLiberado = computed(() => repLiberados.value.reduce((s, r) => s + Number(r.valor), 0))
const totalAguardando = computed(() => repAguardando.value.reduce((s, r) => s + Number(r.valor), 0))
const totalPagoPeriodo = computed(() => historicoFiltrado.value.reduce((s, h) => s + Number(h.valor ?? 0), 0))

// ── Pagamento manual com E2E/observação ──
const showManual = ref(false)
const manualAlvo = ref<RepItem | null>(null)
const manualE2e = ref('')
const manualObs = ref('')
function abrirPagamentoManual(r: RepItem) {
  manualAlvo.value = r; manualE2e.value = ''; manualObs.value = ''; showManual.value = true
}
async function confirmarPagamentoManual() {
  if (!manualAlvo.value) return
  const ok = await pagarRepasse(manualAlvo.value, false, { e2e_id: manualE2e.value.trim() || null, observacao: manualObs.value.trim() || null })
  if (ok) showManual.value = false
}

function brl(v: number): string {
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}
function metodoLabel(m: string): string {
  if (m === 'efi_envio') return 'Pix automático (Efí)'
  if (m === 'simulado') return 'Pix simulado (dev)'
  return 'pago manualmente'
}

async function carregarRepasses() {
  repLoading.value = true
  try {
    const r = await api.get('/auth/financeiro/repasses')
    if (r.ok) {
      const d = await r.json()
      repLiberados.value = d.liberados ?? []
      repAguardando.value = d.aguardando ?? []
      repHistorico.value = d.historico ?? []
      repEnvioAutomatico.value = d.envio_automatico === true
      repSimulado.value = d.simulado === true
    } else if (r.status === 403) message.error('Você não tem acesso ao financeiro')
    else message.error('Falha ao carregar repasses')
  } catch (e: any) { message.error(`Erro de conexão${e?.message ? ` — ${e.message}` : ''}`) }
  finally { repLoading.value = false }
}

async function pagarRepasse(r: RepItem, automatico: boolean, extra: { e2e_id?: string | null; observacao?: string | null } = {}): Promise<boolean> {
  repPagando.value = r.compra_id + r.favorecido_tipo + r.favorecido_id
  try {
    // favorecido_id desambigua o produtor numa compra de grupo com VÁRIOS
    // produtores (uma linha de repasse por produtor na mesma compra).
    const resp = await api.post('/auth/financeiro/repasses/pagar', {
      compra_id: r.compra_id,
      favorecido_tipo: r.favorecido_tipo,
      favorecido_id: r.favorecido_id,
      automatico,
      ...extra,
    })
    const data = await resp.json().catch(() => ({}))
    if (!resp.ok) {
      // O código (EFI_ENVIO_DISABLED, EFI_CERT_MISSING…) diz o que falta no ambiente.
      message.error(data?.code ? `${data.error ?? 'Falha ao pagar repasse'} (${data.code})` : (data?.error ?? 'Falha ao pagar repasse'))
      return false
    }
    message.success(automatico ? `Pix de ${brl(r.valor)} enviado` : 'Repasse registrado como pago')
    await carregarRepasses()
    return true
  } catch { message.error('Erro de conexão'); return false }
  finally { repPagando.value = null }
}

onMounted(() => { void carregarRepasses() })
</script>

<style scoped lang="sass">
$tablet: 640px
$desktop: 1024px

.financeiro-titulo-slot
  display: flex
  align-items: center
  height: 100%

.financeiro-titulo-text
  font-weight: 800
  font-size: 1.05rem

.fin-card
  margin-top: 1rem

.fin-subtitulo
  margin: 0 0 6px
  display: flex
  align-items: center
  gap: 6px

.fin-totais
  display: grid
  grid-template-columns: repeat(3, 1fr)
  gap: 8px
  margin-bottom: 10px

.fin-total
  display: flex
  flex-direction: column
  padding: 8px
  border-radius: 8px
  background: rgba(128, 128, 128, 0.08)
  span
    font-size: 0.75rem
    opacity: 0.7
  strong
    font-size: 1rem
  small
    font-size: 0.72rem
    opacity: 0.6

.fin-filtros
  display: flex
  gap: 8px
  flex-wrap: wrap
  margin-bottom: 10px

.fin-explicacao
  font-size: 0.88rem
  opacity: 0.8
  margin: 0 0 12px

.fin-historico-linha
  font-size: 0.85rem
  opacity: 0.85
  padding: 2px 0

.rep-linha
  padding: 8px 0
  border-bottom: 1px solid rgba(128, 128, 128, 0.15)

.rep-info
  display: flex
  align-items: center
  gap: 8px

.rep-valor
  margin-left: auto
  font-weight: 700

.rep-meta
  font-size: 0.78rem
  opacity: 0.7
  margin: 2px 0 6px

  code
    font-size: 0.75rem

@media (max-width: $tablet)
  .container
    width: 100vw

@media (min-width: $tablet)
  .container
    width: 90vw
    margin: auto

@media (min-width: $desktop)
  .container
    width: 50vw
    margin: auto
</style>
