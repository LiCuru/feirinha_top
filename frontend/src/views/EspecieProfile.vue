<template>
  <div class="especie-profile">
    <div class="container">
      <h1 class="titulo">Perfil da espécie</h1>
    </div>
    <n-card class="profile-card" :bordered="false" size="huge">
      <div class="rows">
        <p class="intro">
          Dados botânicos colaborativos. Busque uma espécie (e, opcionalmente, uma
          variedade) e contribua com o que você sabe — toda contribuição é
          registrada no histórico da espécie/variedade.
        </p>

        <div class="campo">
          <label class="campo-label">Espécie</label>

          <!-- Chip when selected. -->
          <div v-if="selectedEspecie" class="picker-chip">
            <div class="picker-chip-body">
              <div class="picker-chip-primary">
                {{ selectedEspecie.nome_popular ?? selectedEspecie.nome_cientifico ?? 'Espécie selecionada' }}
              </div>
              <div class="picker-chip-secondary">
                <i>{{ selectedEspecie.nome_cientifico }}</i>
                <span v-if="selectedEspecie.familia"> · {{ selectedEspecie.familia }}</span>
              </div>
            </div>
            <n-button text title="Trocar espécie" @click="clearSelectedEspecie">
              <template #icon>
                <n-icon>
                  <svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,6.41L17.59,5L12,10.59L6.41,5L5,6.41L10.59,12L5,17.59L6.41,19L12,13.41L17.59,19L19,17.59L13.41,12L19,6.41Z"/></svg>
                </n-icon>
              </template>
            </n-button>
          </div>

          <!-- Search input + custom dropdown otherwise. -->
          <div v-else ref="especieWrapRef" class="picker-input-wrap">
            <n-input
              :value="especieSearch"
              placeholder="Buscar por nome popular ou científico"
              @update:value="onEspecieSearchInput"
              @focus="especieDropdownOpen = true"
            />
            <div
              v-if="especieDropdownOpen && (especieSearch.trim().length >= 2 || especieSearchResults.length > 0)"
              class="picker-dropdown"
            >
              <div v-if="especieSearchLoading" class="picker-empty">Buscando…</div>
              <template v-else>
                <div
                  v-for="e in especieSearchResults"
                  :key="e.id"
                  class="plantio-row plantio-row-clickable"
                  style="padding: 10px 12px;"
                  @click="selectEspecie(e)"
                >
                  <div class="plantio-row-body">
                    <div style="font-weight: 600;">
                      {{ e.nome_popular ?? e.nome_cientifico ?? 'Sem nome' }}
                    </div>
                    <div style="font-size: 0.78rem; color: rgba(255,255,255,0.55);">
                      <i>{{ e.nome_cientifico }}</i>
                      <span v-if="e.familia"> · {{ e.familia }}</span>
                    </div>
                  </div>
                </div>
                <div v-if="especieSearchResults.length === 0 && especieSearch.trim().length >= 2" class="picker-empty">
                  Nenhuma espécie encontrada.
                </div>
                <!-- + Cadastrar nova espécie — always at the bottom of the dropdown -->
                <div
                  class="plantio-row plantio-row-clickable picker-create-row"
                  style="flex-direction: column; align-items: center; justify-content: center; gap: 4px; color: #7fe7c4; border-top: 1px dashed rgba(255,255,255,0.1); padding: 10px 0; margin-top: 6px;"
                  @click="openNovaEspecieModal"
                >
                  <n-icon :size="20" style="color: #7fe7c4;">
                    <svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,13H13V19H11V13H5V11H11V5H13V11H19V13Z"/></svg>
                  </n-icon>
                  <span style="font-size: 0.78rem;">cadastrar nova espécie</span>
                </div>
              </template>
            </div>
          </div>
        </div>

        <div v-if="selectedEspecieId" class="campo">
          <label class="campo-label">Variedade (opcional)</label>

          <div v-if="selectedVariedade" class="picker-chip">
            <div class="picker-chip-body">
              <div class="picker-chip-primary">
                {{ selectedVariedade.nome ?? 'Variedade sem nome' }}
                <span v-if="selectedVariedade.is_crioula" style="color: #7fe7c4; font-size: 0.72rem; margin-left: 6px;">crioula</span>
              </div>
            </div>
            <n-button text title="Remover variedade" @click="selectVariedade(null)">
              <template #icon>
                <n-icon>
                  <svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,6.41L17.59,5L12,10.59L6.41,5L5,6.41L10.59,12L5,17.59L6.41,19L12,13.41L17.59,19L19,17.59L13.41,12L19,6.41Z"/></svg>
                </n-icon>
              </template>
            </n-button>
          </div>

          <div v-else ref="variedadeWrapRef" class="picker-input-wrap">
            <n-input
              :value="variedadeSearch"
              placeholder="Toda a espécie — selecione uma variedade para o nível de variedade"
              @update:value="onVariedadeSearchInput"
              @focus="openVariedadeDropdown"
            />
            <div v-if="variedadeDropdownOpen" class="picker-dropdown">
              <div v-if="variedadeSearchLoading" class="picker-empty">Buscando…</div>
              <template v-else>
                <div
                  v-for="v in variedadeSearchResults"
                  :key="v.id"
                  class="plantio-row plantio-row-clickable"
                  style="padding: 10px 12px;"
                  @click="selectVariedade(v)"
                >
                  <div class="plantio-row-body">
                    <div style="font-weight: 600;">
                      {{ v.nome ?? 'Variedade sem nome' }}
                      <span v-if="v.is_crioula" style="color: #7fe7c4; font-size: 0.72rem; margin-left: 6px;">crioula</span>
                    </div>
                  </div>
                </div>
                <div v-if="variedadeSearchResults.length === 0" class="picker-empty">
                  Nenhuma variedade cadastrada para esta espécie.
                </div>
                <div
                  class="plantio-row plantio-row-clickable picker-create-row"
                  style="flex-direction: column; align-items: center; justify-content: center; gap: 4px; color: #7fe7c4; border-top: 1px dashed rgba(255,255,255,0.1); padding: 10px 0; margin-top: 6px;"
                  @click="openNovaVariedadeModal"
                >
                  <n-icon :size="20" style="color: #7fe7c4;">
                    <svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,13H13V19H11V13H5V11H11V5H13V11H19V13Z"/></svg>
                  </n-icon>
                  <span style="font-size: 0.78rem;">cadastrar nova variedade</span>
                </div>
              </template>
            </div>
          </div>
        </div>

        <div v-if="fotos.length > 0" class="campo">
          <label class="campo-label">Fotos públicas desta espécie</label>
          <n-carousel
            class="fotos-carousel"
            :show-dots="fotos.length > 1"
            :show-arrow="fotos.length > 1"
            :autoplay="fotos.length > 1"
            :interval="4000"
          >
            <div v-for="(url, i) in fotos" :key="i" class="foto-slide">
              <img :src="url" alt="Foto pública contribuída para esta espécie" />
            </div>
          </n-carousel>
        </div>

        <n-spin v-if="loading" />

        <template v-else-if="profile">
          <n-divider style="margin: 0;" />
          <p class="escopo">
            Contribuindo para:
            <strong>{{ profile.especie.nome_cientifico ?? 'espécie sem nome' }}</strong>
            <span v-if="escopoVariedade"> · variedade <strong>{{ escopoVariedade }}</strong></span>
            <span v-else> · nível da espécie</span>
          </p>

          <div v-for="cat in profile.categorias" :key="cat.key" class="categoria">
            <div class="categoria-titulo">{{ cat.label }}</div>

            <n-empty
              v-if="cat.entries.length === 0"
              size="small"
              description="Nenhum dado ainda — seja o primeiro a contribuir."
            />
            <ul v-else class="entry-list">
              <li v-for="e in cat.entries" :key="e.id" class="entry">
                <span class="entry-valor">{{ entryLabel(cat, e) }}</span>
                <span v-if="e.descricao" class="entry-desc">{{ e.descricao }}</span>
                <n-tag v-if="e.expert_data" size="tiny" type="success" round>expert</n-tag>
                <span class="entry-author">por <UserChip :user="e.creator ?? null" /></span>
                <n-button
                  v-if="e.creator && currentUserId === e.creator.id"
                  text
                  size="tiny"
                  type="error"
                  class="entry-delete"
                  title="Remover esta contribuição"
                  @click="deleteEntry(cat, e)"
                >
                  <template #icon>
                    <n-icon :size="14">
                      <svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z"/></svg>
                    </n-icon>
                  </template>
                </n-button>
              </li>
            </ul>

            <!-- ── Add form (varies by category shape) ───────────────────── -->
            <div class="addform">
              <div class="addform-inputs">
                <template v-if="cat.shape === 'ref'">
                  <n-select
                    v-model:value="forms[cat.key].ref"
                    filterable
                    tag
                    clearable
                    class="grow"
                    placeholder="Selecione uma opção ou digite uma nova"
                    :options="opcoes[cat.key] ?? []"
                    :render-label="renderOpcaoLabel"
                    @focus="loadOpcoes(cat.key)"
                  />
                </template>

                <template v-else-if="cat.shape === 'texto'">
                  <n-input
                    v-model:value="forms[cat.key].texto"
                    class="grow"
                    placeholder="Descreva a preferência de solo"
                    maxlength="500"
                  />
                </template>

                <template v-else-if="cat.shape === 'mes_evento'">
                  <n-select
                    v-model:value="forms[cat.key].tipo"
                    :options="TIPO_EVENTO_OPTIONS"
                    placeholder="Evento"
                    style="width: 150px;"
                  />
                  <n-select
                    v-model:value="forms[cat.key].mes"
                    :options="MES_OPTIONS"
                    placeholder="Mês"
                    style="width: 140px;"
                  />
                </template>

                <template v-else>
                  <n-input-number
                    v-model:value="forms[cat.key].dias_min"
                    :min="0"
                    placeholder="dias mín."
                    style="width: 120px;"
                  />
                  <n-input-number
                    v-model:value="forms[cat.key].dias_max"
                    :min="0"
                    placeholder="dias máx."
                    style="width: 120px;"
                  />
                  <n-select
                    v-model:value="forms[cat.key].parte"
                    :options="opcoes[cat.key] ?? []"
                    clearable
                    placeholder="Parte da planta (opcional)"
                    style="width: 200px;"
                    @focus="loadOpcoes(cat.key)"
                  />
                </template>
              </div>

              <n-button
                type="primary"
                size="small"
                :loading="submitting[cat.key]"
                @click="submitEntry(cat)"
              >
                Adicionar
              </n-button>
            </div>
          </div>
        </template>
      </div>
    </n-card>

    <!-- ── Cadastrar nova espécie modal ────────────────────────────────── -->
    <n-modal v-model:show="showNovaEspecieModal" :mask-closable="!novaEspecieCreating">
      <n-card style="width: 460px" title="Cadastrar nova espécie" :bordered="false" size="huge" role="dialog" aria-modal="true">
        <n-space vertical size="medium">
          <div style="font-size: 0.78rem; color: rgba(255,255,255,0.65); line-height: 1.4;">
            Você está contribuindo com o banco compartilhado. Verifique se a
            espécie já existe antes de cadastrar — dados incorretos afetam
            outros usuários.
            <a href="https://specieslink.net/search/" target="_blank" rel="noopener noreferrer"
               style="color: #7fe7c4; text-decoration: none; display: inline-block; margin-top: 4px;">
              🔗 Buscar em SpeciesLink
            </a>
          </div>

          <div>
            <label class="campo-label">Nome popular *</label>
            <n-input
              v-model:value="novaEspecieForm.nome_popular"
              placeholder="ex: Tomate, Alface, Mandioca"
              :disabled="novaEspecieCreating"
              maxlength="255"
            />
          </div>
          <div>
            <label class="campo-label">Nome científico *</label>
            <n-input
              v-model:value="novaEspecieForm.nome_cientifico"
              placeholder="Gênero espécie (ex: Solanum lycopersicum)"
              :disabled="novaEspecieCreating"
              maxlength="255"
            />
          </div>
          <div>
            <label class="campo-label">Família (opcional)</label>
            <n-input
              v-model:value="novaEspecieForm.familia"
              placeholder="ex: Solanaceae"
              :disabled="novaEspecieCreating"
              maxlength="100"
            />
          </div>
          <div>
            <label class="campo-label">Gênero (opcional)</label>
            <n-input
              v-model:value="novaEspecieForm.genero"
              placeholder="ex: Solanum"
              :disabled="novaEspecieCreating"
              maxlength="100"
            />
          </div>

          <n-space justify="end">
            <n-button :disabled="novaEspecieCreating" @click="cancelNovaEspecie">Cancelar</n-button>
            <n-button
              type="primary"
              :loading="novaEspecieCreating"
              :disabled="novaEspecieForm.nome_cientifico.trim().length < 3 || novaEspecieForm.nome_popular.trim().length < 2"
              @click="handleCreateEspecie"
            >
              Cadastrar e usar
            </n-button>
          </n-space>
        </n-space>
      </n-card>
    </n-modal>

    <!-- ── Cadastrar nova variedade modal ──────────────────────────────── -->
    <n-modal v-model:show="showNovaVariedadeModal" :mask-closable="!novaVariedadeCreating">
      <n-card style="width: 420px" title="Cadastrar nova variedade" :bordered="false" size="huge" role="dialog" aria-modal="true">
        <n-space vertical size="medium">
          <div style="font-size: 0.78rem; color: rgba(255,255,255,0.65); line-height: 1.4;">
            A variedade ficará vinculada à espécie atualmente selecionada.
          </div>

          <div>
            <label class="campo-label">Nome da variedade *</label>
            <n-input
              v-model:value="novaVariedadeForm.nome"
              placeholder="ex: Cereja, Italiano, Roxa"
              :disabled="novaVariedadeCreating"
              maxlength="255"
            />
          </div>
          <div>
            <n-checkbox
              v-model:checked="novaVariedadeForm.is_crioula"
              :disabled="novaVariedadeCreating"
            >
              Variedade crioula
            </n-checkbox>
          </div>

          <n-space justify="end">
            <n-button :disabled="novaVariedadeCreating" @click="cancelNovaVariedade">Cancelar</n-button>
            <n-button
              type="primary"
              :loading="novaVariedadeCreating"
              :disabled="novaVariedadeForm.nome.trim().length < 1"
              @click="handleCreateVariedade"
            >
              Cadastrar e usar
            </n-button>
          </n-space>
        </n-space>
      </n-card>
    </n-modal>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, watch, onMounted, onBeforeUnmount, h } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useMessage, useDialog } from 'naive-ui'
import type { SelectOption } from 'naive-ui'
import { api } from '../utils/api'
import { useAuthStore } from '../stores/AuthStore'
import UserChip from '../components/UserChip.vue'

type Shape = 'ref' | 'texto' | 'mes_evento' | 'dias'

interface Entry {
  id: string
  expert_data?: boolean
  valor?: string | null
  descricao?: string | null
  tipo_evento?: string
  mes?: number
  dias_min?: number | null
  dias_max?: number | null
  parte?: string | null
  /** Public profile of whoever contributed this entry — drives the UserChip. */
  creator?: { id: string; username_slug: string | null; nome: string | null } | null
}
interface Categoria {
  key: string
  label: string
  shape: Shape
  entries: Entry[]
}
interface Profile {
  especie: {
    id: string
    nome_cientifico: string | null
    nome_popular: string | null
    genero: string | null
    familia: string | null
  }
  variedade_id: string | null
  categorias: Categoria[]
}
interface Opcao {
  label: string
  value: string
  /** Reference-vocabulary description (polinização, habitat, etc.). */
  descricao?: string | null
  /** Espécie option fields — feed the two-line render-label (Cadastrar-Planta style). */
  nome_popular?: string | null
  nome_cientifico?: string | null
  familia?: string | null
}

const route = useRoute()
const router = useRouter()
const message = useMessage()
const dialog = useDialog()
const authStore = useAuthStore()
const currentUserId = computed(() => authStore.user?.id ?? null)

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
const MES_OPTIONS = MESES.map((m, i) => ({ label: m, value: i + 1 }))
const TIPO_EVENTO_OPTIONS = [
  { label: 'Floração', value: 'floracao' },
  { label: 'Frutificação', value: 'frutificacao' },
]

// ── Picker state (Cadastrar-Planta-style: chip when selected, otherwise a
// search input + custom dropdown). `selectedEspecieId` / `selectedVariedadeId`
// are still the canonical IDs used by loadProfile/loadFotos/loadVariedades —
// the chip objects below carry the display fields for the picker UI.
interface EspecieOption {
  id: string
  nome_cientifico: string | null
  nome_popular: string | null
  familia: string | null
}
interface VariedadeOption {
  id: string
  nome: string | null
  is_crioula?: boolean
}

const selectedEspecieId = ref<string | null>(null)
const selectedVariedadeId = ref<string | null>(null)

const selectedEspecie = ref<EspecieOption | null>(null)
const especieSearch = ref('')
const especieDropdownOpen = ref(false)
const especieSearchResults = ref<EspecieOption[]>([])
const especieSearchLoading = ref(false)
let especieSearchTimer: ReturnType<typeof setTimeout> | null = null
const especieWrapRef = ref<HTMLElement | null>(null)

const selectedVariedade = ref<VariedadeOption | null>(null)
const variedadeSearch = ref('')
const variedadeDropdownOpen = ref(false)
const variedadeSearchResults = ref<VariedadeOption[]>([])
const variedadeSearchLoading = ref(false)
let variedadeSearchTimer: ReturnType<typeof setTimeout> | null = null
const variedadeWrapRef = ref<HTMLElement | null>(null)

const profile = ref<Profile | null>(null)
const loading = ref(false)
/** Up to 7 random public-plant pictures for the selected species. */
const fotos = ref<string[]>([])

// ── Nova-espécie / nova-variedade modals (mirror MinhasPlantas.vue) ─────────
const showNovaEspecieModal = ref(false)
const novaEspecieCreating = ref(false)
const novaEspecieForm = ref({ nome_cientifico: '', nome_popular: '', familia: '', genero: '' })

const showNovaVariedadeModal = ref(false)
const novaVariedadeCreating = ref(false)
const novaVariedadeForm = ref({ nome: '', is_crioula: false })
/** Per-category add-form models, reference-option caches and submitting flags. */
const forms = reactive<Record<string, any>>({})
const opcoes = reactive<Record<string, Opcao[]>>({})
const submitting = reactive<Record<string, boolean>>({})

const escopoVariedade = computed(() => selectedVariedade.value?.nome ?? null)

function blankForm() {
  return { ref: null, texto: '', tipo: null, mes: null, dias_min: null, dias_max: null, parte: null }
}

/** Combined species label: popular name + scientific name when both exist. */
function especieLabel(popular: string | null | undefined, cientifico: string | null | undefined): string {
  const p = popular?.trim()
  const c = cientifico?.trim()
  if (p && c) return `${p} — ${c}`
  return p || c || 'Espécie sem nome'
}

/** Human-readable text for one entry, by category shape. */
function entryLabel(cat: Categoria, e: Entry): string {
  if (cat.shape === 'mes_evento') {
    const tipo = e.tipo_evento === 'floracao' ? 'Floração' : 'Frutificação'
    return `${tipo} — ${MESES[(e.mes ?? 1) - 1] ?? '?'}`
  }
  if (cat.shape === 'dias') {
    const faixa = `${e.dias_min ?? '?'}–${e.dias_max ?? '?'} dias`
    return e.parte ? `${faixa} (${e.parte})` : faixa
  }
  return e.valor ?? '—'
}

// Inline styles for render-label outputs. We use h() instead of templates so
// Vue's scoped-CSS attribute (`data-v-…`) is NOT applied to these nodes —
// any scoped stylesheet rule misses them. Inline styles always apply.
const OPT_WRAP_STYLE
  = 'display: flex; flex-direction: column; gap: 4px;'
  + ' padding: 18px 10px;'
  + ' border-bottom: 1px solid rgba(255, 255, 255, 0.08);'
const OPT_PRIMARY_STYLE = 'font-weight: 600; line-height: 1.25;'
const OPT_SECONDARY_STYLE
  = 'font-size: 0.8rem; color: rgba(255, 255, 255, 0.6);'
  + ' line-height: 1.4; white-space: normal;'

/**
 * Espécie option renderer — matches the two-line layout used by Cadastrar
 * Planta: popular name in bold on top, scientific name italicised with
 * optional family in a dimmer second line.
 */
function renderEspecieLabel(option: SelectOption) {
  const o = option as Opcao
  const primary = o.nome_popular?.trim() || o.nome_cientifico?.trim() || 'Sem nome'
  const secondary: (string | ReturnType<typeof h>)[] = []
  if (o.nome_cientifico) secondary.push(h('i', null, o.nome_cientifico))
  if (o.familia) secondary.push(` · ${o.familia}`)
  return h('div', { style: OPT_WRAP_STYLE }, [
    h('div', { style: OPT_PRIMARY_STYLE }, primary),
    secondary.length ? h('div', { style: OPT_SECONDARY_STYLE }, secondary) : null,
  ])
}

/**
 * Reference-option renderer (polinização, habitat, etc.): the (often
 * technical) term on top, plain-language description below it, so
 * contributors know what each one means.
 */
function renderOpcaoLabel(option: SelectOption) {
  const descricao = (option as Opcao).descricao
  if (!descricao) return String(option.label ?? '')
  return h('div', { style: OPT_WRAP_STYLE }, [
    h('div', { style: OPT_PRIMARY_STYLE }, String(option.label ?? '')),
    h('div', { style: OPT_SECONDARY_STYLE }, descricao),
  ])
}

// ── Espécie picker (Cadastrar-Planta-style) ────────────────────────────────
function onEspecieSearchInput(value: string) {
  especieSearch.value = value
  especieDropdownOpen.value = true
  if (especieSearchTimer) clearTimeout(especieSearchTimer)
  especieSearchTimer = setTimeout(() => runEspecieSearch(value), 250)
}

async function runEspecieSearch(q: string) {
  if (q.trim().length < 2) { especieSearchResults.value = []; return }
  especieSearchLoading.value = true
  try {
    const res = await api.get(`/auth/especies/search?q=${encodeURIComponent(q.trim())}`)
    if (!res.ok) { especieSearchResults.value = []; return }
    const data = await res.json()
    especieSearchResults.value = (data ?? []).map((e: any) => ({
      id: e.id,
      nome_cientifico: e.nome_cientifico ?? null,
      nome_popular: e.nomes_populares?.[0] ?? null,
      familia: e.familia ?? null,
    }))
  } catch {
    especieSearchResults.value = []
  } finally {
    especieSearchLoading.value = false
  }
}

function selectEspecie(e: EspecieOption) {
  selectedEspecie.value = e
  especieSearch.value = ''
  especieSearchResults.value = []
  especieDropdownOpen.value = false
  // Mutating selectedEspecieId triggers the watch → loadVariedades/Fotos/Profile.
  selectedEspecieId.value = e.id
}

function clearSelectedEspecie() {
  selectedEspecie.value = null
  selectedVariedade.value = null
  selectedEspecieId.value = null   // triggers watch → clears everything
}

/** Random sample of public plant pictures from this species (up to 7). */
async function loadFotos(especieId: string) {
  fotos.value = []
  try {
    const res = await api.get(`/auth/especies/${especieId}/profile/fotos`)
    if (!res.ok) return
    const data = await res.json()
    if (Array.isArray(data)) fotos.value = data
  } catch {
    /* ignore — carousel just stays hidden */
  }
}

async function loadVariedades(especieId: string) {
  variedadeSearchResults.value = []
  try {
    const res = await api.get(`/auth/especies/${especieId}/variedades`)
    if (!res.ok) return
    const data = await res.json()
    variedadeSearchResults.value = (data ?? []).map((v: any) => ({
      id: v.id,
      nome: v.nome ?? null,
      is_crioula: !!v.is_crioula,
    }))
  } catch {
    /* ignore */
  }
}

// ── Variedade picker (Cadastrar-Planta-style) ──────────────────────────────
function onVariedadeSearchInput(value: string) {
  variedadeSearch.value = value
  variedadeDropdownOpen.value = true
  if (variedadeSearchTimer) clearTimeout(variedadeSearchTimer)
  variedadeSearchTimer = setTimeout(() => runVariedadeSearch(value), 250)
}

async function runVariedadeSearch(q: string) {
  const especieId = selectedEspecieId.value
  if (!especieId) { variedadeSearchResults.value = []; return }
  variedadeSearchLoading.value = true
  try {
    const url = `/auth/especies/${especieId}/variedades${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`
    const res = await api.get(url)
    if (!res.ok) { variedadeSearchResults.value = []; return }
    const data = await res.json()
    variedadeSearchResults.value = (data ?? []).map((v: any) => ({
      id: v.id, nome: v.nome ?? null, is_crioula: !!v.is_crioula,
    }))
  } catch {
    variedadeSearchResults.value = []
  } finally {
    variedadeSearchLoading.value = false
  }
}

function openVariedadeDropdown() {
  if (!selectedEspecieId.value) return
  variedadeDropdownOpen.value = true
  // Pre-fill with full list on first focus so the user sees what's available.
  if (variedadeSearchResults.value.length === 0) runVariedadeSearch('')
}

function selectVariedade(v: VariedadeOption | null) {
  selectedVariedade.value = v
  variedadeDropdownOpen.value = false
  variedadeSearch.value = ''
  selectedVariedadeId.value = v?.id ?? null
  // The n-select v-model previously rescoped via @update:value; do it manually.
  if (selectedEspecieId.value) loadProfile()
}

/** Load the profile for the current species + variety scope. */
async function loadProfile() {
  const eid = selectedEspecieId.value
  if (!eid) { profile.value = null; return }
  loading.value = true
  profile.value = null
  try {
    const vid = selectedVariedadeId.value
    const url = vid
      ? `/auth/especies/${eid}/profile?variedade_id=${encodeURIComponent(vid)}`
      : `/auth/especies/${eid}/profile`
    const res = await api.get(url)
    if (!res.ok) {
      message.error('Erro ao carregar o perfil da espécie')
      return
    }
    const data: Profile = await res.json()
    for (const cat of data.categorias) forms[cat.key] = blankForm()
    profile.value = data
    // Hydrate the picker chip from the authoritative API record. Lets a fresh
    // page load (via route param) immediately show a populated chip instead of
    // the bare search input.
    selectedEspecie.value = {
      id: data.especie.id,
      nome_popular: data.especie.nome_popular,
      nome_cientifico: data.especie.nome_cientifico,
      familia: data.especie.familia,
    }
  } catch {
    message.error('Erro de conexão')
  } finally {
    loading.value = false
  }
}

async function loadOpcoes(key: string) {
  if (opcoes[key]) return
  try {
    const res = await api.get(`/auth/especies/profile/${key}/opcoes`)
    if (!res.ok) return
    const data = await res.json()
    opcoes[key] = (data ?? []).map((o: any) => ({
      label: o.nome, value: o.id, descricao: o.descricao ?? null,
    }))
  } catch {
    /* ignore */
  }
}

/** Build the request payload for one category from its form model. */
function buildPayload(cat: Categoria): Record<string, unknown> | null {
  const f = forms[cat.key]
  const base: Record<string, unknown> = { variedade_id: selectedVariedadeId.value }
  if (cat.shape === 'ref') {
    if (!f.ref) { message.warning('Selecione ou digite um valor'); return null }
    const known = (opcoes[cat.key] ?? []).some((o) => o.value === f.ref)
    return { ...base, ...(known ? { ref_id: f.ref } : { novo_nome: f.ref }) }
  }
  if (cat.shape === 'texto') {
    if (!f.texto.trim()) { message.warning('Preencha o campo'); return null }
    return { ...base, texto: f.texto.trim() }
  }
  if (cat.shape === 'mes_evento') {
    if (!f.tipo || !f.mes) { message.warning('Escolha o evento e o mês'); return null }
    return { ...base, tipo_evento: f.tipo, mes: f.mes }
  }
  if (f.dias_min == null && f.dias_max == null) {
    message.warning('Informe os dias mínimo e/ou máximo'); return null
  }
  return { ...base, dias_min: f.dias_min, dias_max: f.dias_max, parte_da_planta_id: f.parte }
}

/**
 * Delete one crowdsourced entry. The backend rejects requests from anyone
 * who isn't the row's creator, but we also hide the delete button client-side
 * for the same case so users don't see an action they can't perform.
 */
function deleteEntry(cat: Categoria, e: Entry) {
  if (!profile.value) return
  const especieId = profile.value.especie.id
  dialog.warning({
    title: 'Remover este registro?',
    content: 'A informação será excluída do banco compartilhado.',
    positiveText: 'Remover',
    negativeText: 'Cancelar',
    onPositiveClick: async () => {
      try {
        const res = await api.delete(`/auth/especies/${especieId}/profile/${cat.key}/${e.id}`)
        if (!res.ok) {
          const data = await res.json().catch(() => ({}))
          message.error(data?.error ?? 'Erro ao remover o registro')
          return
        }
        message.success('Registro removido')
        await loadProfile()
      } catch {
        message.error('Erro de conexão')
      }
    },
  })
}

async function submitEntry(cat: Categoria) {
  if (!profile.value) return
  const payload = buildPayload(cat)
  if (!payload) return

  submitting[cat.key] = true
  try {
    const res = await api.post(
      `/auth/especies/${profile.value.especie.id}/profile/${cat.key}`,
      payload,
    )
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(data?.error ?? 'Erro ao adicionar o dado')
      return
    }
    message.success('Contribuição adicionada')
    await loadProfile()
  } catch {
    message.error('Erro de conexão')
  } finally {
    submitting[cat.key] = false
  }
}

// ── Nova-espécie modal handlers ────────────────────────────────────────────
function openNovaEspecieModal() {
  novaEspecieForm.value = { nome_cientifico: '', nome_popular: '', familia: '', genero: '' }
  showNovaEspecieModal.value = true
}

function cancelNovaEspecie() {
  if (novaEspecieCreating.value) return
  showNovaEspecieModal.value = false
  novaEspecieForm.value = { nome_cientifico: '', nome_popular: '', familia: '', genero: '' }
}

async function handleCreateEspecie() {
  const nc = novaEspecieForm.value.nome_cientifico.trim()
  const np = novaEspecieForm.value.nome_popular.trim()
  if (nc.length < 3 || np.length < 2) {
    message.warning('Preencha o nome científico e ao menos um nome popular')
    return
  }
  novaEspecieCreating.value = true
  try {
    const body: Record<string, unknown> = { nome_cientifico: nc, nome_popular: np }
    const fam = novaEspecieForm.value.familia.trim()
    const gen = novaEspecieForm.value.genero.trim()
    if (fam) body.familia = fam
    if (gen) body.genero  = gen
    const res = await api.post('/auth/especies', body)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(data?.error ?? 'Erro ao cadastrar espécie')
      return
    }
    // Hydrate the picker chip immediately so the user sees the new species
    // selected (loadProfile inside the watch will refresh from the API).
    selectedEspecie.value = {
      id: data.id,
      nome_popular: np,
      nome_cientifico: nc,
      familia: fam || null,
    }
    // Switching to a different id triggers the watch which does loadVariedades
    // + loadFotos + loadProfile. When the create endpoint resolved to an
    // already-selected id (it dedupes by nome_cientifico) the watch wouldn't
    // fire — do the work explicitly so the user still sees a refresh.
    const sameAsCurrent = selectedEspecieId.value === data.id
    selectedEspecieId.value = data.id
    if (sameAsCurrent) {
      await Promise.all([
        loadVariedades(data.id),
        loadFotos(data.id),
        loadProfile(),
      ])
    }
    message.success('Espécie cadastrada e selecionada')
    showNovaEspecieModal.value = false
    novaEspecieForm.value = { nome_cientifico: '', nome_popular: '', familia: '', genero: '' }
  } catch {
    message.error('Erro de conexão')
  } finally {
    novaEspecieCreating.value = false
  }
}

// ── Nova-variedade modal handlers ──────────────────────────────────────────
function openNovaVariedadeModal() {
  if (!selectedEspecieId.value) {
    message.warning('Selecione uma espécie antes de cadastrar uma variedade')
    return
  }
  novaVariedadeForm.value = { nome: '', is_crioula: false }
  showNovaVariedadeModal.value = true
}

function cancelNovaVariedade() {
  if (novaVariedadeCreating.value) return
  showNovaVariedadeModal.value = false
  novaVariedadeForm.value = { nome: '', is_crioula: false }
}

async function handleCreateVariedade() {
  const especieId = selectedEspecieId.value
  if (!especieId) return
  const nm = novaVariedadeForm.value.nome.trim()
  if (nm.length < 1) {
    message.warning('Informe o nome da variedade')
    return
  }
  novaVariedadeCreating.value = true
  try {
    const res = await api.post(`/auth/especies/${especieId}/variedades`, {
      nome: nm,
      is_crioula: novaVariedadeForm.value.is_crioula,
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(data?.error ?? 'Erro ao cadastrar variedade')
      return
    }
    // Append to the local list and select it immediately.
    const created: VariedadeOption = {
      id: data.id, nome: nm, is_crioula: novaVariedadeForm.value.is_crioula,
    }
    variedadeSearchResults.value = [...variedadeSearchResults.value, created]
    selectedVariedade.value = created
    selectedVariedadeId.value = data.id
    await loadProfile()
    message.success('Variedade cadastrada e selecionada')
    showNovaVariedadeModal.value = false
    novaVariedadeForm.value = { nome: '', is_crioula: false }
  } catch {
    message.error('Erro de conexão')
  } finally {
    novaVariedadeCreating.value = false
  }
}

/** Sync URL to the current (especie, variedade) selection. */
function syncRouteToSelection() {
  const eid = selectedEspecieId.value
  if (!eid) return
  const vid = selectedVariedadeId.value
  router.replace({
    name: 'perfil-especie',
    params: { especieId: eid },
    query: vid ? { variedade_id: vid } : {},
  })
}

// Changing the species resets the variety scope and reloads everything.
watch(selectedEspecieId, async (id) => {
  selectedVariedadeId.value = null
  selectedVariedade.value = null
  variedadeSearchResults.value = []
  variedadeSearch.value = ''
  if (!id) {
    selectedEspecie.value = null
    profile.value = null
    fotos.value = []
    return
  }
  syncRouteToSelection()
  // Varieties, photos and profile are independent — fetch in parallel.
  await Promise.all([loadVariedades(id), loadFotos(id), loadProfile()])
})

// Keep `?variedade_id=` in the URL in sync with the variety scope so a fresh
// reload restores the same view (and a newly-created variedade survives F5).
watch(selectedVariedadeId, () => {
  if (selectedEspecieId.value) syncRouteToSelection()
})

// Close picker dropdowns when the user clicks anywhere outside their wrappers.
function onDocumentMousedown(e: MouseEvent) {
  const t = e.target as Node
  if (especieDropdownOpen.value
      && especieWrapRef.value && !especieWrapRef.value.contains(t)) {
    especieDropdownOpen.value = false
  }
  if (variedadeDropdownOpen.value
      && variedadeWrapRef.value && !variedadeWrapRef.value.contains(t)) {
    variedadeDropdownOpen.value = false
  }
}

onMounted(() => {
  document.addEventListener('mousedown', onDocumentMousedown)
  const id = route.params.especieId
  if (typeof id !== 'string' || !id) return
  selectedEspecieId.value = id
  // Restore the variety scope from `?variedade_id=` once the watch has loaded
  // the species' variedades. The setTimeout(0) defers past the watcher's
  // initial async chain so loadProfile re-runs with the variety applied.
  const qVid = route.query.variedade_id
  if (typeof qVid === 'string' && qVid) {
    setTimeout(() => {
      if (selectedEspecieId.value !== id) return // user switched away meanwhile
      const match = variedadeSearchResults.value.find((v) => v.id === qVid)
      if (match) selectedVariedade.value = match
      selectedVariedadeId.value = qVid
      loadProfile()
    }, 0)
  }
})

onBeforeUnmount(() => {
  document.removeEventListener('mousedown', onDocumentMousedown)
})
</script>

<style scoped lang="sass">
.especie-profile
  // 20px breathing room around the whole view so the card/title don't run
  // flush against the screen edges on mobile widths.
  padding: 20px

  // Input click-targets are enlarged for easier tapping — was 3× the Naive
  // default (102px), now reduced by ~1/3 (≈68px ⇒ 2× the default). Only the
  // click-target itself grows — dropdown option rows are untouched (their
  // padding/height is managed via the inline render-label styles).
  :deep(.n-base-selection)
    --n-height: 68px !important
  :deep(.n-input)
    --n-height: 68px !important
  :deep(.n-input-number)
    --n-height: 68px !important

// Title row — mirrors MinhasPlantas: a centered h1.titulo wrapped in a
// flex .container.
h1
  color: white
  text-align: center
  font-weight: bold
  font-size: 1.3rem
  margin-top: 0.5rem
  margin-bottom: 0.22rem

.container
  display: flex
  justify-content: center

// Same effective max-width as MinhasPlantas's .plantas-card (600px) so both
// views feel the same width across breakpoints.
.profile-card
  width: 100%
  max-width: 600px
  margin: 0 auto

  // Naive UI's n-card sets its padding via inline CSS vars on the card root,
  // which outweigh class-selector overrides. Target the padded children
  // directly with :deep so both header and content sit flush.
  :deep(.n-card__content)
    padding: 0
  :deep(.n-card-header)
    padding: 0

// The .rows wrapper carries display/flex/gap inline (see template) so child
// `margin: 0` rules can't undo it. Nothing else needed here for layout.

// Forced bottom margin on every child of .rows — !important so they cannot
// be defeated by later `margin: 0` rules of equal specificity (Vue scoped
// styles inherit source-order ties).
.intro,
.campo,
.escopo,
.categoria
  margin-bottom: 48px !important

.intro
  font-size: 0.9rem
  line-height: 1.5
  color: rgba(255, 255, 255, 0.75)
  margin-top: 0

.campo
  display: flex
  flex-direction: column
  gap: 6px

.campo-label
  font-size: 0.85rem
  font-weight: 500
  color: rgba(255, 255, 255, 0.7)

// Picker UI — ported from MinhasPlantas (Cadastrar Planta) so this view's
// Espécie/Variedade pickers behave identically: a chip when something is
// selected, otherwise an input with a custom dropdown that includes a
// "+ cadastrar nova …" row at the bottom.
.picker-chip
  display: flex
  align-items: center
  gap: 8px
  padding: 8px 10px
  background-color: rgba(127, 231, 196, 0.08)
  border: 1px solid rgba(127, 231, 196, 0.3)
  border-radius: 4px

.picker-chip-body
  flex: 1
  min-width: 0
  overflow: hidden

.picker-chip-primary
  font-weight: 600
  font-size: 0.95rem
  color: rgba(255, 255, 255, 0.92)

.picker-chip-secondary
  font-size: 0.78rem
  color: rgba(255, 255, 255, 0.55)
  margin-top: 2px

.picker-input-wrap
  position: relative

.picker-dropdown
  position: absolute
  top: calc(100% + 4px)
  left: 0
  right: 0
  z-index: 10
  max-height: min(60vh, 600px)
  overflow-y: auto
  background-color: #18181c
  border: 1px solid rgba(255, 255, 255, 0.1)
  border-radius: 4px
  padding: 4px
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45)

.picker-empty
  padding: 12px
  text-align: center
  font-size: 0.85rem
  color: rgba(255, 255, 255, 0.5)

.picker-create-row
  &:hover
    background-color: rgba(127, 231, 196, 0.08) !important

.plantio-row
  display: flex
  gap: 10px
  align-items: flex-start
  padding: 6px 0
  border-bottom: 1px dashed rgba(255, 255, 255, 0.05)

  &:last-child
    border-bottom: none

.plantio-row-clickable
  cursor: pointer
  transition: background-color 0.15s ease
  border-radius: 4px

  &:hover
    background-color: rgba(255, 255, 255, 0.04)

.plantio-row-body
  flex: 1
  min-width: 0

.escopo
  font-size: 0.85rem
  color: rgba(255, 255, 255, 0.7)
  margin-top: 0

.categoria
  padding-bottom: 28px
  border-bottom: 1px solid rgba(255, 255, 255, 0.08)

.categoria-titulo
  font-size: 1rem
  font-weight: 600
  margin-bottom: 6px

.entry-list
  list-style: none
  margin: 0 0 8px
  padding: 0
  display: flex
  flex-direction: column
  gap: 4px

.entry
  display: flex
  align-items: center
  gap: 8px
  font-size: 0.9rem

.entry-valor
  font-weight: 600

.entry-desc
  font-size: 0.78rem
  color: rgba(255, 255, 255, 0.55)

.entry-author
  font-size: 0.72rem
  color: rgba(255, 255, 255, 0.45)
  margin-left: auto

.entry-delete
  margin-left: 4px

.addform
  display: flex
  flex-direction: column
  align-items: center
  gap: 16px
  margin-top: 14px

.addform-inputs
  display: flex
  flex-wrap: wrap
  justify-content: center
  align-items: center
  gap: 14px
  width: 100%

.grow
  flex: 1
  min-width: 200px

// Padding inside each rendered option pushes the option rows taller, which
// is the only reliable lever — `.n-base-select-option` is teleported to body
// so scoped/`:deep` rules from this card can't reach it. Generous vertical
// padding plus a hairline separator stops `.opcao-desc` from blending into
// the next option's name.
.esp-opt
  display: flex
  flex-direction: column
  gap: 4px
  padding: 18px 8px
  border-bottom: 1px solid rgba(255, 255, 255, 0.06)

.esp-opt-primary
  font-weight: 600
  line-height: 1.2

.esp-opt-secondary
  font-size: 0.78rem
  color: rgba(255, 255, 255, 0.55)
  line-height: 1.2

.opcao-label
  display: flex
  flex-direction: column
  gap: 4px
  padding: 18px 8px
  border-bottom: 1px solid rgba(255, 255, 255, 0.06)

.opcao-nome
  font-weight: 500
  line-height: 1.25

.opcao-desc
  font-size: 0.78rem
  color: rgba(255, 255, 255, 0.55)
  line-height: 1.45
  white-space: normal
  padding-bottom: 4px

.fotos-carousel
  width: 100%
  border-radius: 6px
  overflow: hidden

.foto-slide
  display: flex
  align-items: center
  justify-content: center
  height: 280px
  background: rgba(0, 0, 0, 0.25)

  img
    max-width: 100%
    max-height: 100%
    object-fit: contain
</style>

<!--
  Global (unscoped) overrides for Naive UI's teleported select menu — the
  dropdown lives directly under <body>, so it cannot be reached from a scoped
  block. Affects every n-select dropdown in the app: a roomier popup and a
  little more inner padding around the option list.
-->
<style>
.n-base-select-menu {
  /* Scale with viewport so the popup is genuinely tall on any screen,
     with a generous floor for very tall monitors. */
  max-height: min(80vh, 800px) !important;
  min-width: 320px;
}

.n-base-select-menu .n-base-select-option {
  padding: 0 !important; /* let our render-label inline padding own spacing */
}

/* Naive renders options inside a virtual list whose own max-height caps the
   visible area — bump it too, otherwise the outer menu has room but the
   scroller inside still shows only ~3–4 rows. */
.n-base-select-menu .n-virtual-list,
.n-base-select-menu .n-scrollbar,
.n-base-select-menu .n-scrollbar-container,
.n-base-select-menu .n-scrollbar-content {
  max-height: min(80vh, 800px) !important;
}
</style>

