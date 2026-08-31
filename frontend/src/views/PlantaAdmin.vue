<template>
  <n-dialog-provider>
    <div class="container">
      <h1 class="titulo">Administração de plantas</h1>
    </div>

    <!-- ── Unificar espécies duplicadas ── -->
    <div class="container">
      <n-card class="admin-card" size="small" title="Unificar espécies duplicadas">
        <n-space vertical size="large">
          <n-text depth="3" style="font-size: 0.85rem; line-height: 1.5;">
            Quando duas espécies são, na verdade, a mesma planta (por exemplo, um
            erro de digitação no nome científico), unifique-as. Todos os registros
            da espécie duplicada passam a apontar para a espécie correta. A ação é
            registrada no histórico abaixo.
          </n-text>

          <div class="picker-block">
            <label class="picker-label">Espécie duplicada (será removida)</label>
            <template v-if="dup.selected">
              <div class="selected-chip">
                <div>
                  <div class="chip-primary">{{ especieLabel(dup.selected) }}</div>
                  <div class="chip-secondary"><i>{{ dup.selected.nome_cientifico ?? 'sem nome científico' }}</i></div>
                </div>
                <n-button text @click="dup.selected = null">trocar</n-button>
              </div>
            </template>
            <template v-else>
              <n-input
                :value="dup.search"
                placeholder="Buscar a espécie duplicada"
                @update:value="(v: string) => onInput(dup, v)"
                @focus="dup.open = true"
              />
              <div v-if="dup.open && dup.search.trim().length >= 2" class="picker-dropdown">
                <div v-if="dup.loading" class="picker-empty">Buscando…</div>
                <template v-else>
                  <div
                    v-for="e in dup.results"
                    :key="e.id"
                    class="picker-row"
                    @click="pick(dup, e)"
                  >
                    <div class="chip-primary">{{ especieLabel(e) }}</div>
                    <div class="chip-secondary"><i>{{ e.nome_cientifico ?? 'sem nome científico' }}</i></div>
                  </div>
                  <div v-if="dup.results.length === 0" class="picker-empty">Nenhuma espécie encontrada.</div>
                </template>
              </div>
            </template>
          </div>

          <div class="picker-block">
            <label class="picker-label">Espécie correta (será mantida)</label>
            <template v-if="can.selected">
              <div class="selected-chip">
                <div>
                  <div class="chip-primary">{{ especieLabel(can.selected) }}</div>
                  <div class="chip-secondary"><i>{{ can.selected.nome_cientifico ?? 'sem nome científico' }}</i></div>
                </div>
                <n-button text @click="can.selected = null">trocar</n-button>
              </div>
            </template>
            <template v-else>
              <n-input
                :value="can.search"
                placeholder="Buscar a espécie correta"
                @update:value="(v: string) => onInput(can, v)"
                @focus="can.open = true"
              />
              <div v-if="can.open && can.search.trim().length >= 2" class="picker-dropdown">
                <div v-if="can.loading" class="picker-empty">Buscando…</div>
                <template v-else>
                  <div
                    v-for="e in can.results"
                    :key="e.id"
                    class="picker-row"
                    @click="pick(can, e)"
                  >
                    <div class="chip-primary">{{ especieLabel(e) }}</div>
                    <div class="chip-secondary"><i>{{ e.nome_cientifico ?? 'sem nome científico' }}</i></div>
                  </div>
                  <div v-if="can.results.length === 0" class="picker-empty">Nenhuma espécie encontrada.</div>
                </template>
              </div>
            </template>
          </div>

          <n-input
            v-model:value="motivo"
            type="textarea"
            placeholder="Motivo da unificação (opcional)"
            :autosize="{ minRows: 2, maxRows: 4 }"
            maxlength="2000"
          />

          <n-alert v-if="sameSelected" type="warning" :show-icon="false">
            A espécie duplicada e a correta devem ser diferentes.
          </n-alert>

          <n-button
            type="primary"
            :disabled="!canMerge"
            :loading="merging"
            @click="confirmMerge"
          >
            Unificar espécies
          </n-button>
        </n-space>
      </n-card>
    </div>

    <!-- ── Histórico ── -->
    <div class="container">
      <n-card class="admin-card" size="small" title="Histórico de unificações">
        <n-spin v-if="historyLoading" />
        <template v-else>
          <n-empty v-if="history.length === 0" description="Nenhuma unificação registrada" />
          <n-space v-else vertical size="small">
            <n-input v-model:value="historyFiltro" size="small" clearable placeholder="Filtrar por nome científico" />
            <n-card v-for="u in historyFiltrado" :key="u.id" size="small" :bordered="true">
              <n-space justify="space-between" align="start" style="flex-wrap: wrap; gap: 12px;">
                <div style="flex: 1; min-width: 220px;">
                  <div class="chip-primary">
                    <i>{{ u.nome_cientifico_duplicado ?? 'sem nome' }}</i>
                    &nbsp;→&nbsp;
                    <i>{{ u.nome_cientifico_canonico ?? 'sem nome' }}</i>
                  </div>
                  <div class="chip-secondary">
                    {{ u.unifier?.email ?? 'desconhecido' }} · {{ formatDate(u.unified_at) }}
                  </div>
                  <div v-if="u.motivo" class="chip-secondary" style="margin-top: 4px;">{{ u.motivo }}</div>
                  <div v-if="u.desfeita_em" class="chip-secondary" style="margin-top: 4px; color: #e0a030;">
                    Desfeita por {{ u.desfazedor?.email ?? 'desconhecido' }} · {{ formatDate(u.desfeita_em) }}
                  </div>
                </div>
                <n-tag v-if="u.desfeita_em" type="warning" size="small">desfeita</n-tag>
                <n-popconfirm
                  v-else
                  @positive-click="confirmUndo(u)"
                  positive-text="Desfazer"
                  negative-text="Cancelar"
                >
                  <template #trigger>
                    <n-button
                      size="small"
                      type="warning"
                      ghost
                      :loading="undoingId === u.id"
                      :disabled="undoingId !== null"
                    >
                      Desfazer
                    </n-button>
                  </template>
                  Desfazer reverte todos os registros para a espécie duplicada e a
                  reativa no catálogo. Continuar?
                </n-popconfirm>
              </n-space>
          <n-button v-if="historyHasMore" size="small" tertiary block style="margin-top: 8px;" :loading="historyLoading" @click="loadHistory(true)">Carregar mais</n-button>
            </n-card>
          </n-space>
        </template>
      </n-card>
    </div>
  </n-dialog-provider>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted } from 'vue'
import { useMessage } from 'naive-ui'
import { api } from '../utils/api'

interface EspecieOption {
  id: string
  nome_cientifico: string | null
  familia: string | null
  genero: string | null
  nomes_populares: string[]
  planta_count: number
  has_observations: boolean
}

interface Unificacao {
  id: string
  nome_cientifico_duplicado: string | null
  nome_cientifico_canonico: string | null
  motivo: string | null
  unified_at: string
  unifier: { id: string; email: string } | null
  desfeita_em: string | null
  desfazedor: { id: string; email: string } | null
}

interface PickerState {
  search: string
  results: EspecieOption[]
  loading: boolean
  open: boolean
  selected: EspecieOption | null
}

const message = useMessage()

const dup = reactive<PickerState>({ search: '', results: [], loading: false, open: false, selected: null })
const can = reactive<PickerState>({ search: '', results: [], loading: false, open: false, selected: null })
const motivo = ref('')
const merging = ref(false)

const dupTimer = ref<ReturnType<typeof setTimeout> | null>(null)
const canTimer = ref<ReturnType<typeof setTimeout> | null>(null)

function especieLabel(e: EspecieOption): string {
  return e.nomes_populares?.[0] ?? e.nome_cientifico ?? 'Sem nome'
}

function onInput(p: PickerState, value: string) {
  p.search = value
  p.open = true
  const timerRef = p === dup ? dupTimer : canTimer
  if (timerRef.value) clearTimeout(timerRef.value)
  timerRef.value = setTimeout(() => runSearch(p, value), 250)
}

async function runSearch(p: PickerState, q: string) {
  const term = q.trim()
  if (term.length < 2) { p.results = []; p.loading = false; return }
  p.loading = true
  try {
    const res = await api.get(`/auth/especies/search?q=${encodeURIComponent(term)}`)
    if (!res.ok) { p.results = []; message.error(`Falha ao buscar espécies (HTTP ${res.status})`); return }
    p.results = await res.json()
  } catch {
    p.results = []
    message.error('Erro de conexão ao buscar espécies')
  } finally {
    p.loading = false
  }
}

function pick(p: PickerState, e: EspecieOption) {
  p.selected = e
  p.open = false
  p.search = ''
  p.results = []
}

const sameSelected = computed(
  () => !!dup.selected && !!can.selected && dup.selected.id === can.selected.id,
)
const canMerge = computed(
  () => !!dup.selected && !!can.selected && !sameSelected.value && !merging.value,
)

async function confirmMerge() {
  if (!canMerge.value || !dup.selected || !can.selected) return
  merging.value = true
  try {
    const res = await api.post('/admin/especies/unificar', {
      especie_duplicada_id: dup.selected.id,
      especie_canonica_id: can.selected.id,
      motivo: motivo.value.trim() || undefined,
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(data?.error ?? 'Erro ao unificar espécies')
      return
    }
    message.success('Espécies unificadas com sucesso')
    dup.selected = null
    can.selected = null
    motivo.value = ''
    await loadHistory()
  } catch {
    message.error('Erro de conexão')
  } finally {
    merging.value = false
  }
}

// ── Histórico ──
const history = ref<Unificacao[]>([])
const historyLoading = ref(true)
const historyFiltro = ref('')
const historyFiltrado = computed(() => {
  const q = historyFiltro.value.trim().toLowerCase()
  if (!q) return history.value
  return history.value.filter((u) => (u.nome_cientifico_duplicado ?? '').toLowerCase().includes(q) || (u.nome_cientifico_canonico ?? '').toLowerCase().includes(q))
})
const undoingId = ref<string | null>(null)

async function confirmUndo(u: Unificacao) {
  undoingId.value = u.id
  try {
    const res = await api.post(`/admin/especies/unificacoes/${u.id}/desfazer`, {})
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(data?.error ?? 'Erro ao desfazer a unificação')
      return
    }
    message.success('Unificação desfeita com sucesso')
    await loadHistory()
  } catch {
    message.error('Erro de conexão')
  } finally {
    undoingId.value = null
  }
}

function formatDate(iso: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString('pt-BR')
}

const HISTORY_PAGE = 30
const historyHasMore = ref(false)
async function loadHistory(append = false) {
  historyLoading.value = true
  try {
    const offset = append ? history.value.length : 0
    const res = await api.get(`/admin/especies/unificacoes?limit=${HISTORY_PAGE}&offset=${offset}`)
    if (!res.ok) { message.error(`Falha ao carregar histórico (HTTP ${res.status})`); return }
    const page: Unificacao[] = await res.json()
    history.value = append ? [...history.value, ...page] : page
    historyHasMore.value = page.length === HISTORY_PAGE
  } catch {
    message.error('Erro de conexão ao carregar histórico')
  } finally {
    historyLoading.value = false
  }
}

onMounted(loadHistory)
</script>

<style scoped lang="sass">
$tablet: 640px
$desktop: 900px

.titulo
  color: white
  text-align: center
  font-weight: bold
  font-size: 1.3rem
  margin-top: 2.5rem

.container
  display: flex
  justify-content: center

.admin-card
  width: 100%
  max-width: 600px

.picker-block
  position: relative

.picker-label
  display: block
  font-size: 0.8rem
  color: rgba(255, 255, 255, 0.7)
  margin-bottom: 4px

.picker-dropdown
  position: absolute
  z-index: 10
  left: 0
  right: 0
  background: rgb(32, 32, 38)
  border: 1px solid rgba(255, 255, 255, 0.12)
  border-radius: 4px
  margin-top: 2px
  max-height: 260px
  overflow-y: auto

.picker-row
  padding: 8px 10px
  cursor: pointer

  &:hover
    background: rgba(255, 255, 255, 0.06)

.picker-empty
  padding: 10px
  font-size: 0.82rem
  color: rgba(255, 255, 255, 0.45)
  text-align: center

.selected-chip
  display: flex
  justify-content: space-between
  align-items: center
  gap: 12px
  padding: 8px 10px
  background: rgba(255, 255, 255, 0.05)
  border-radius: 4px

.chip-primary
  font-weight: 600
  color: white

.chip-secondary
  font-size: 0.78rem
  color: rgba(255, 255, 255, 0.55)

@media (max-width: $tablet)
  .container
    width: 100vw
    margin-bottom: 1rem

@media (min-width: $tablet)
  .container
    width: 90vw
    margin: auto
    margin-bottom: 2rem

@media (min-width: $desktop)
  .container
    width: 50vw
    margin: auto
    margin-bottom: 2rem
</style>
