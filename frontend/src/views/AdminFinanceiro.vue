<template>
  <!--
    Admin financeiro — comissão da plataforma. Rota gated por
    requiresFinanceiro (grant financeiro/gerenciar); o backend revalida em
    GET/PUT /auth/financeiro/comissao. Append-only: cada alteração vira uma
    linha nova no histórico; vendas passadas nunca são reescritas (a divisão
    é congelada em pagamento_pix.splits na compra).
  -->
  <div class="financeiro-page">
    <Teleport to="#topmenu-actions-slot">
      <div class="financeiro-titulo-slot">
        <span class="financeiro-titulo-text">Financeiro</span>
      </div>
    </Teleport>

    <div class="container">
      <n-card size="small" class="fin-card">
        <h3 class="fin-subtitulo">Comissão da plataforma</h3>
        <p class="fin-explicacao">
          Percentual que a plataforma retém de cada venda (sobre o subtotal dos
          produtos — o frete fica fora e vai inteiro ao produtor). Numa venda
          com marca de grupo, a comissão do grupo incide sobre o restante.
          Alterações valem só para vendas novas.
        </p>
        <n-spin v-if="loading" />
        <template v-else>
          <n-space align="center" style="margin-bottom: 12px;">
            <n-input-number
              v-model:value="percentual"
              :min="0"
              :max="100"
              :step="0.5"
              :disabled="salvando"
              style="width: 140px;"
            >
              <template #suffix>%</template>
            </n-input-number>
            <n-tag :type="fonte === 'tabela' ? 'success' : 'warning'" size="small">
              {{ fonte === 'tabela' ? 'definido aqui' : 'fallback do servidor (env)' }}
            </n-tag>
            <n-button
              type="primary"
              :loading="salvando"
              :disabled="percentual == null || percentual === atual"
              @click="salvar"
            >
              Salvar
            </n-button>
          </n-space>

          <h4 class="fin-subtitulo" v-if="historico.length">Histórico</h4>
          <div v-for="(h, i) in historico" :key="i" class="fin-historico-linha">
            <strong>{{ h.percentual_plataforma }}%</strong>
            · {{ formatDate(h.alterado_em) }}
            · por {{ h.alterado_por?.nome ?? h.alterado_por?.username_slug ?? '—' }}
          </div>
        </template>
      </n-card>

      <!-- ══════════════ ASSINATURAS (D35) ══════════════ -->
      <AdminAssinaturas />

      <!-- ══════════════ REPASSES ══════════════ -->
      <n-card size="small" class="fin-card">
        <h3 class="fin-subtitulo">
          Repasses aos vendedores
          <n-tag v-if="repSimulado" type="warning" size="tiny" style="margin-left: 6px;">modo simulado</n-tag>
        </h3>
        <p class="fin-explicacao">
          Um pedido entra na fila quando está <strong>pago</strong>,
          <strong>entregue</strong> e a janela de arrependimento venceu
          (perecíveis liberam na entrega; pedidos com item não perecível
          liberam 7 dias depois — CDC art. 49). Reembolsos dentro da janela
          saem da fila sozinhos, porque o dinheiro nunca foi repassado.
        </p>
        <n-spin v-if="repLoading" />
        <template v-else>
          <n-empty v-if="repLiberados.length === 0" description="Nenhum repasse liberado no momento" style="margin-bottom: 10px;" />
          <div v-for="r in repLiberados" :key="r.compra_id + r.favorecido_tipo + r.favorecido_id" class="rep-linha">
            <div class="rep-info">
              <strong>{{ r.favorecido_nome ?? (r.favorecido_tipo === 'grupo' ? 'Grupo' : 'Produtor') }}</strong>
              <n-tag size="tiny" :type="r.favorecido_tipo === 'grupo' ? 'info' : 'default'">{{ r.favorecido_tipo }}</n-tag>
              <span class="rep-valor">{{ brl(r.valor) }}</span>
            </div>
            <div class="rep-meta">
              pedido {{ r.compra_id.slice(0, 8) }} · liberado {{ formatDate(String(r.liberado_em)) }}
              · Pix: <code>{{ r.pix_key ?? 'sem chave!' }}</code>
            </div>
            <n-space size="small">
              <n-button
                v-if="repEnvioAutomatico"
                size="tiny"
                type="primary"
                :loading="repPagando === r.compra_id + r.favorecido_tipo + r.favorecido_id"
                :disabled="!r.pix_key"
                @click="pagarRepasse(r, true)"
              >
                💸 Pagar via Pix{{ repSimulado ? ' (simulado)' : '' }}
              </n-button>
              <n-button
                size="tiny"
                tertiary
                :loading="repPagando === r.compra_id + r.favorecido_tipo + r.favorecido_id"
                @click="pagarRepasse(r, false)"
              >
                Marcar pago manualmente
              </n-button>
            </n-space>
          </div>

          <template v-if="repAguardando.length > 0">
            <h4 class="fin-subtitulo" style="margin-top: 12px;">Aguardando janela do CDC</h4>
            <div v-for="r in repAguardando" :key="'w' + r.compra_id + r.favorecido_tipo + r.favorecido_id" class="fin-historico-linha">
              {{ r.favorecido_nome ?? r.favorecido_tipo }} · {{ brl(r.valor) }}
              · libera {{ formatDate(String(r.liberado_em)) }}
            </div>
          </template>

          <template v-if="repHistorico.length > 0">
            <h4 class="fin-subtitulo" style="margin-top: 12px;">Repasses executados</h4>
            <div v-for="h in repHistorico" :key="h.id" class="fin-historico-linha">
              {{ h.favorecido }} · {{ brl(h.valor ?? 0) }} · {{ metodoLabel(h.metodo) }}
              · {{ formatDate(String(h.pago_em)) }} · por {{ h.pago_por ?? '—' }}
            </div>
          </template>
        </template>
      </n-card>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useMessage } from 'naive-ui'
import { api } from '../utils/api'
import AdminAssinaturas from '../components/AdminAssinaturas.vue'

interface HistoricoLinha {
  percentual_plataforma: number
  alterado_em: string
  alterado_por: { nome: string | null; username_slug: string | null } | null
}

const message = useMessage()
const loading = ref(true)
const salvando = ref(false)
const percentual = ref<number | null>(0)
const atual = ref<number>(0)
const fonte = ref<'tabela' | 'env'>('env')
const historico = ref<HistoricoLinha[]>([])

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString('pt-BR')
}

function aplicar(data: any) {
  atual.value = Number(data.percentual_plataforma ?? 0)
  percentual.value = atual.value
  fonte.value = data.fonte === 'tabela' ? 'tabela' : 'env'
  historico.value = Array.isArray(data.historico) ? data.historico : []
}

async function carregar() {
  loading.value = true
  try {
    const r = await api.get('/auth/financeiro/comissao')
    if (r.ok) aplicar(await r.json())
    else if (r.status === 403) message.error('Você não tem acesso ao financeiro')
    else message.error('Falha ao carregar a comissão')
  } catch { message.error('Erro de conexão') }
  finally { loading.value = false }
}

async function salvar() {
  if (percentual.value == null) return
  salvando.value = true
  try {
    const r = await api.put('/auth/financeiro/comissao', { percentual_plataforma: percentual.value })
    const data = await r.json().catch(() => ({}))
    if (!r.ok) { message.error(data?.error ?? 'Falha ao salvar'); return }
    aplicar(data)
    message.success('Comissão da plataforma atualizada')
  } catch { message.error('Erro de conexão') }
  finally { salvando.value = false }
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
    } else if (r.status !== 403) message.error('Falha ao carregar repasses')
  } catch { message.error('Erro de conexão') }
  finally { repLoading.value = false }
}

async function pagarRepasse(r: RepItem, automatico: boolean) {
  repPagando.value = r.compra_id + r.favorecido_tipo + r.favorecido_id
  try {
    // favorecido_id desambigua o produtor numa compra de grupo com VÁRIOS
    // produtores (uma linha de repasse por produtor na mesma compra).
    const resp = await api.post('/auth/financeiro/repasses/pagar', {
      compra_id: r.compra_id,
      favorecido_tipo: r.favorecido_tipo,
      favorecido_id: r.favorecido_id,
      automatico,
    })
    const data = await resp.json().catch(() => ({}))
    if (!resp.ok) { message.error(data?.error ?? 'Falha ao pagar repasse'); return }
    message.success(automatico ? `Pix de ${brl(r.valor)} enviado` : 'Repasse registrado como pago')
    await carregarRepasses()
  } catch { message.error('Erro de conexão') }
  finally { repPagando.value = null }
}

onMounted(() => { void carregar(); void carregarRepasses() })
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
