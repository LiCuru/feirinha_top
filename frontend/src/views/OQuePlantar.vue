<template>
  <div class="detail-page">
    <n-button text size="small" class="back-btn" @click="goBack">← Voltar</n-button>

    <n-card
      class="detail-card"
      title="🌱 Risco ZARC para plantio"
      :bordered="false"
      size="huge"
      :theme-overrides="{ color: themeVars.modalColor }"
    >
      <n-space vertical size="large">
        <p class="intro">
          Com base no <strong>ZARC</strong> (Zoneamento Agrícola de Risco Climático,
          do Ministério da Agricultura), veja quais culturas têm janela de plantio
          aberta no seu município para a data escolhida.
        </p>

        <n-button
          tertiary
          type="primary"
          class="btn-mobile-wrap"
          style="width: max-content; max-width: 100%;"
          @click="router.push({ name: 'risco-zarc-especie' })"
        >
          📈 Risco ZARC ao longo do ano (por espécie)
        </n-button>

        <!-- ── Formulário ─────────────────────────────────────────────── -->
        <div class="campo">
          <label class="campo-label">Quando você quer plantar?</label>
          <n-date-picker
            v-model:value="dataTs"
            type="date"
            format="dd/MM/yyyy"
            style="width: 100%;"
          />
        </div>

        <div class="campo">
          <label class="campo-label">Onde?</label>
          <n-button
            :type="temLocal ? 'success' : 'primary'"
            :loading="geoLoading"
            block
            class="btn-mobile-wrap"
            @click="detectarLocalizacao"
          >
            📍 {{ temLocal ? 'Localização capturada — tocar para atualizar' : 'Usar minha localização' }}
          </n-button>
          <div v-if="temLocal" class="campo-hint">
            lat {{ lat!.toFixed(4) }}, lon {{ lon!.toFixed(4) }}
          </div>
        </div>

        <div class="campo-linha">
          <div class="campo">
            <label class="campo-label">Tipo de solo (opcional)</label>
            <n-select v-model:value="soloTipo" :options="soloOptions" />
          </div>
          <div class="campo">
            <label class="campo-label">Manejo (opcional)</label>
            <n-select v-model:value="manejo" :options="manejoOptions" />
          </div>
        </div>

        <n-button
          type="primary"
          size="large"
          block
          :loading="loading"
          :disabled="!temLocal"
          @click="buscar"
        >
          Ver recomendações
        </n-button>

        <!-- ── Resultado ──────────────────────────────────────────────── -->
        <template v-if="resultado">
          <n-divider style="margin: 4px 0;" />

          <n-alert
            v-if="resultado.reason === 'no_municipio'"
            type="warning"
            title="Município não identificado"
          >
            Não foi possível identificar o município dessa localização. Verifique
            se o serviço de geocodificação (LocationIQ) está configurado.
          </n-alert>

          <n-empty
            v-else-if="resultado.reason === 'no_data' || resultado.culturas.length === 0"
            description="Nenhuma cultura com janela ZARC aberta para essa data"
          >
            <template #extra>
              <p class="empty-hint">
                Não há cultura com janela de plantio aberta em
                <strong>{{ resultado.municipio_nome ?? 'seu município' }}</strong>
                para <strong>{{ dataConsultada }}</strong>.
                As janelas ZARC são sazonais e o zoneamento é publicado por safra —
                experimente uma data na época de plantio da sua região
                (a primavera/verão concentra a maioria das culturas).
              </p>
            </template>
          </n-empty>

          <template v-else>
            <div class="resultado-cabecalho">
              <div class="resultado-local">
                📍 {{ resultado.municipio_nome }}<span v-if="resultado.uf">/{{ resultado.uf }}</span>
              </div>
              <div class="resultado-periodo">
                Plantio em {{ dataConsultada }} · {{ resultado.decendio_label }} · safra {{ resultado.safra }}
              </div>
              <div class="resultado-contagem">
                {{ resultado.culturas.length }}
                {{ resultado.culturas.length === 1 ? 'cultura' : 'culturas' }}
                com janela de plantio aberta
              </div>
            </div>

            <div class="culturas-lista">
              <div v-for="c in resultado.culturas" :key="c.zarc_crop_code" class="cultura-row">
                <div class="cultura-topo">
                  <span class="cultura-nome">{{ c.cultura_nome ?? c.zarc_crop_code }}</span>
                  <n-tag :type="riscoType(c.melhor_risco_pct)" size="small" round>
                    risco {{ c.melhor_risco_pct }}%
                  </n-tag>
                </div>
                <div class="cultura-opcoes">
                  <span
                    v-for="(o, i) in resumoOpcoes(c)"
                    :key="i"
                    class="opcao-chip"
                  >
                    {{ o.risco }}% · solo {{ o.solo }} · {{ o.manejo }}
                  </span>
                </div>
              </div>
            </div>

            <p class="rodape-nota">
              Esta é a lista <strong>completa</strong> de culturas com janela ZARC
              aberta para a data escolhida — a janela é sazonal, então mude a data
              acima para ver as opções de outras épocas do ano.
              O risco (%) é a chance de perda da safra por clima — quanto menor,
              mais segura é a janela. Plantar dentro da janela ZARC é exigido para
              crédito e seguro rural (Proagro Mais).
            </p>
          </template>
        </template>
      </n-space>
    </n-card>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useMessage, useThemeVars } from 'naive-ui'
import { api } from '../utils/api'

interface ZarcCropOption {
  risco_pct: number
  solo_tipo: number
  ciclo_grupo: string
  manejo: string
}
interface ZarcCropRecommendation {
  zarc_crop_code: string
  cultura_nome: string | null
  melhor_risco_pct: number
  opcoes: ZarcCropOption[]
}
interface ZarcRecommendResult {
  municipio_ibge: string | null
  municipio_nome: string | null
  uf: string | null
  decendio: number | null
  decendio_label: string | null
  safra: string | null
  culturas: ZarcCropRecommendation[]
  reason: 'ok' | 'no_data' | 'no_municipio' | 'no_date'
}

const router = useRouter()
const message = useMessage()
const themeVars = useThemeVars()

const dataTs = ref<number>(Date.now())
const lat = ref<number | null>(null)
const lon = ref<number | null>(null)
const soloTipo = ref<number | null>(null)
const manejo = ref<string | null>(null)
const geoLoading = ref(false)
const loading = ref(false)
const resultado = ref<ZarcRecommendResult | null>(null)
/** Date (DD/MM/YYYY) the currently displayed result was queried for. */
const dataConsultada = ref('')

const temLocal = computed(() => lat.value !== null && lon.value !== null)

const soloOptions = [
  { label: 'Qualquer', value: null },
  { label: 'Arenoso (textura leve)', value: 1 },
  { label: 'Médio (textura média)', value: 2 },
  { label: 'Argiloso (textura pesada)', value: 3 },
]
const manejoOptions = [
  { label: 'Qualquer', value: null },
  { label: 'Sequeiro (chuva)', value: 'sequeiro' },
  { label: 'Irrigado', value: 'irrigado' },
]

/** ISO YYYY-MM-DD from the date-picker timestamp (local calendar day). */
const isoDate = computed(() => {
  const d = new Date(dataTs.value)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
})

/** ZARC textural class of a raw soil code -> human label. */
function soloLabel(tipo: number): string {
  if ([1, 11, 12].includes(tipo)) return 'arenoso'
  if ([2, 13, 14].includes(tipo)) return 'médio'
  if ([3, 15, 16].includes(tipo)) return 'argiloso'
  return `tipo ${tipo}`
}

/** Naive tag colour for a risk level: lower risk = safer = greener. */
function riscoType(risco: number): 'success' | 'warning' | 'error' {
  if (risco <= 20) return 'success'
  if (risco <= 30) return 'warning'
  return 'error'
}

/** De-duplicated, readable summary of a crop's planting options. */
function resumoOpcoes(crop: ZarcCropRecommendation) {
  const seen = new Set<string>()
  const out: { risco: number; solo: string; manejo: string }[] = []
  for (const o of crop.opcoes) {
    const solo = soloLabel(o.solo_tipo)
    const man = o.manejo.charAt(0).toUpperCase() + o.manejo.slice(1)
    const key = `${o.risco_pct}-${solo}-${man}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push({ risco: o.risco_pct, solo, manejo: man })
  }
  return out.sort((a, b) => a.risco - b.risco)
}

function detectarLocalizacao() {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    message.error('Geolocalização não é suportada neste navegador')
    return
  }
  geoLoading.value = true
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      lat.value = pos.coords.latitude
      lon.value = pos.coords.longitude
      geoLoading.value = false
      message.success('Localização capturada')
    },
    () => {
      geoLoading.value = false
      message.error('Não foi possível obter sua localização. Permita o acesso à localização.')
    },
    { enableHighAccuracy: true, timeout: 10000 },
  )
}

async function buscar() {
  if (!temLocal.value) {
    message.warning('Defina sua localização primeiro')
    return
  }
  loading.value = true
  resultado.value = null
  dataConsultada.value = new Date(dataTs.value).toLocaleDateString('pt-BR', {
    day: '2-digit', month: '2-digit', year: 'numeric',
  })
  try {
    const params = new URLSearchParams({
      data: isoDate.value,
      lat: String(lat.value),
      lon: String(lon.value),
    })
    if (soloTipo.value != null) params.set('solo_tipo', String(soloTipo.value))
    if (manejo.value) params.set('manejo', manejo.value)

    const res = await api.get(`/auth/zarc/o-que-plantar?${params.toString()}`)
    if (!res.ok) {
      const detalhe = await res.text().catch(() => '')
      console.error('ZARC consulta falhou:', res.status, detalhe)
      message.error(`Erro ao consultar o ZARC (HTTP ${res.status})`)
      return
    }
    resultado.value = await res.json()
  } catch {
    message.error('Erro de conexão')
  } finally {
    loading.value = false
  }
}

// After the first search, changing the date (or the soil/manejo filters)
// re-fetches automatically — so the list always reflects the chosen day.
watch([dataTs, soloTipo, manejo], () => {
  if (resultado.value && temLocal.value && !loading.value) buscar()
})

function goBack() {
  if (window.history.length > 1) router.back()
  else router.push('/plantas')
}
</script>

<style scoped lang="sass">
.detail-page
  padding: 12px 0

.back-btn
  margin-bottom: 8px

.detail-card
  width: 560px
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
  flex: 1
  min-width: 0

.campo-label
  font-size: 0.85rem
  font-weight: 500
  color: rgba(255, 255, 255, 0.7)

.campo-hint
  font-size: 0.78rem
  color: rgba(255, 255, 255, 0.5)

// Let the button label wrap to multiple lines on small/mobile screens instead
// of overflowing — n-button is single-line / fixed-height by default.
.btn-mobile-wrap
  height: auto
  min-height: var(--n-height)
  :deep(.n-button__content)
    white-space: normal
    text-align: center
    padding: 5px 0

.campo-linha
  display: flex
  gap: 12px
  flex-wrap: wrap

// On phones, stack 'Tipo de solo' and 'Manejo' so each spans the full width.
@media (max-width: 640px)
  .campo-linha
    flex-direction: column

.empty-hint
  font-size: 0.82rem
  line-height: 1.5
  color: rgba(255, 255, 255, 0.6)
  max-width: 420px
  margin: 0 auto

.resultado-cabecalho
  margin-bottom: 10px

.resultado-local
  font-size: 1rem
  font-weight: bold

.resultado-periodo
  font-size: 0.85rem
  color: rgba(255, 255, 255, 0.6)

.resultado-contagem
  margin-top: 4px
  font-size: 0.8rem
  font-weight: 600
  color: rgba(255, 255, 255, 0.85)

.culturas-lista
  display: flex
  flex-direction: column
  gap: 8px

.cultura-row
  background-color: rgba(255, 255, 255, 0.04)
  border-radius: 6px
  padding: 10px 12px

.cultura-topo
  display: flex
  justify-content: space-between
  align-items: center
  gap: 8px

.cultura-nome
  font-size: 0.95rem
  font-weight: 600

.cultura-opcoes
  display: flex
  flex-wrap: wrap
  gap: 6px
  margin-top: 8px

.opcao-chip
  font-size: 0.75rem
  padding: 2px 8px
  border-radius: 10px
  background-color: rgba(255, 255, 255, 0.06)
  color: rgba(255, 255, 255, 0.75)

.rodape-nota
  font-size: 0.78rem
  line-height: 1.45
  color: rgba(255, 255, 255, 0.5)
  margin: 12px 0 0
</style>
