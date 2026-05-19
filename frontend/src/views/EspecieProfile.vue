<template>
  <div class="especie-profile">
    <n-button text size="small" class="back-btn" @click="goBack">← Voltar</n-button>

    <n-card class="profile-card" title="🌿 Perfil da espécie" :bordered="false" size="huge">
      <n-space vertical size="large">
        <p class="intro">
          Dados botânicos colaborativos. Busque uma espécie (e, opcionalmente, uma
          variedade) e contribua com o que você sabe — toda contribuição é
          registrada no histórico da espécie/variedade.
        </p>

        <div class="campo">
          <label class="campo-label">Espécie</label>
          <n-select
            v-model:value="selectedEspecieId"
            filterable
            remote
            clearable
            placeholder="Buscar pelo nome científico"
            :options="especieOptions"
            :loading="especieLoading"
            @search="onEspecieSearch"
          />
        </div>

        <div v-if="selectedEspecieId" class="campo">
          <label class="campo-label">Variedade (opcional)</label>
          <n-select
            v-model:value="selectedVariedadeId"
            clearable
            placeholder="Toda a espécie — selecione uma variedade para o nível de variedade"
            :options="variedadeOptions"
            @update:value="loadProfile"
          />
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
              </li>
            </ul>

            <!-- ── Add form (varies by category shape) ───────────────────── -->
            <div class="addform">
              <template v-if="cat.shape === 'ref'">
                <n-select
                  v-model:value="forms[cat.key].ref"
                  filterable
                  tag
                  clearable
                  class="grow"
                  placeholder="Selecione uma opção ou digite uma nova"
                  :options="opcoes[cat.key] ?? []"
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
      </n-space>
    </n-card>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, watch, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useMessage } from 'naive-ui'
import { api } from '../utils/api'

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
}
interface Categoria {
  key: string
  label: string
  shape: Shape
  entries: Entry[]
}
interface Profile {
  especie: { id: string; nome_cientifico: string | null; genero: string | null; familia: string | null }
  variedade_id: string | null
  categorias: Categoria[]
}
interface Opcao { label: string; value: string }

const route = useRoute()
const router = useRouter()
const message = useMessage()

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
const MES_OPTIONS = MESES.map((m, i) => ({ label: m, value: i + 1 }))
const TIPO_EVENTO_OPTIONS = [
  { label: 'Floração', value: 'floracao' },
  { label: 'Frutificação', value: 'frutificacao' },
]

const selectedEspecieId = ref<string | null>(null)
const selectedVariedadeId = ref<string | null>(null)
const especieOptions = ref<Opcao[]>([])
const especieLoading = ref(false)
const variedadeOptions = ref<Opcao[]>([])
const profile = ref<Profile | null>(null)
const loading = ref(false)
/** Per-category add-form models, reference-option caches and submitting flags. */
const forms = reactive<Record<string, any>>({})
const opcoes = reactive<Record<string, Opcao[]>>({})
const submitting = reactive<Record<string, boolean>>({})

const escopoVariedade = computed(() =>
  variedadeOptions.value.find((v) => v.value === selectedVariedadeId.value)?.label ?? null,
)

function blankForm() {
  return { ref: null, texto: '', tipo: null, mes: null, dias_min: null, dias_max: null, parte: null }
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

async function onEspecieSearch(query: string) {
  if (query.trim().length < 2) return
  especieLoading.value = true
  try {
    const res = await api.get(`/auth/especies/search?q=${encodeURIComponent(query.trim())}`)
    if (!res.ok) return
    const data = await res.json()
    especieOptions.value = (data ?? []).map((e: any) => ({
      label: e.nome_cientifico ?? '(espécie sem nome científico)',
      value: e.id,
    }))
  } catch {
    /* ignore — the select just shows no options */
  } finally {
    especieLoading.value = false
  }
}

async function loadVariedades(especieId: string) {
  variedadeOptions.value = []
  try {
    const res = await api.get(`/auth/especies/${especieId}/variedades`)
    if (!res.ok) return
    const data = await res.json()
    variedadeOptions.value = (data ?? []).map((v: any) => ({
      label: v.nome ?? '(variedade sem nome)',
      value: v.id,
    }))
  } catch {
    /* ignore */
  }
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
    opcoes[key] = (data ?? []).map((o: any) => ({ label: o.nome, value: o.id }))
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

function goBack() {
  if (window.history.length > 1) router.back()
  else router.push('/plantas')
}

// Changing the species resets the variety scope and reloads everything.
watch(selectedEspecieId, async (id) => {
  selectedVariedadeId.value = null
  variedadeOptions.value = []
  if (!id) { profile.value = null; return }
  router.replace({ name: 'perfil-especie', params: { especieId: id } })
  await loadVariedades(id)
  await loadProfile()
})

onMounted(() => {
  const id = route.params.especieId
  if (typeof id === 'string' && id) selectedEspecieId.value = id
})
</script>

<style scoped lang="sass">
.especie-profile
  padding: 12px 0

.back-btn
  margin-bottom: 8px

.profile-card
  width: 720px
  max-width: 95vw
  margin: 0 auto

.intro
  font-size: 0.9rem
  line-height: 1.5
  color: rgba(255, 255, 255, 0.75)
  margin: 0

.campo
  display: flex
  flex-direction: column
  gap: 6px

.campo-label
  font-size: 0.85rem
  font-weight: 500
  color: rgba(255, 255, 255, 0.7)

.escopo
  font-size: 0.85rem
  color: rgba(255, 255, 255, 0.7)
  margin: 0

.categoria
  padding-bottom: 12px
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
  align-items: baseline
  gap: 8px
  font-size: 0.9rem

.entry-valor
  font-weight: 600

.entry-desc
  font-size: 0.78rem
  color: rgba(255, 255, 255, 0.55)

.addform
  display: flex
  flex-wrap: wrap
  align-items: center
  gap: 8px
  margin-top: 4px

.grow
  flex: 1
  min-width: 200px
</style>
