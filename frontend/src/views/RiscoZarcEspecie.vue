<template>
  <div class="detail-page">
    <n-button text size="small" class="back-btn" @click="goBack">← Voltar</n-button>

    <n-card
      class="detail-card"
      title="📈 Risco ZARC ao longo do ano"
      :bordered="false"
      size="huge"
      :theme-overrides="{ color: themeVars.modalColor }"
    >
      <n-space vertical size="large">
        <p class="intro">
          Escolha uma <strong>espécie</strong> e um <strong>município</strong> para
          ver como o <strong>risco climático do ZARC</strong> varia ao longo do ano —
          quanto menor o risco (%), mais segura é a janela de plantio.
        </p>

        <!--
          Cultura picker — reads `zarc_recomendacao.cultura_nome` directly via
          /auth/zarc/culturas, so every ZARC-imported culture is searchable
          *as-is* (including multi-variant entries like "Banana Cavendish
          Implantação" / "Banana Prata Produção"). Was an espécie picker that
          went through the `especie` table + `especie.zarc_crop_code` bridge;
          that path silently dropped ~50 of the 80 imported variants because
          the bridge only maps one zarc_crop_code per species.
        -->
        <div class="campo">
          <label class="campo-label">Cultura</label>
          <n-select
            v-model:value="cropCode"
            class="especie-select"
            :menu-props="{ class: 'especie-menu' }"
            filterable
            remote
            clearable
            placeholder="Busque pelo nome da cultura (ex.: banana, café, abacaxi)"
            :options="culturaOptions"
            :loading="culturaLoading"
            :clear-filter-after-select="false"
            :filter="alwaysShow"
            @search="onCulturaSearch"
          />
        </div>

        <!-- ── Localização: município OU geolocalização ───────────────── -->
        <div class="campo">
          <label class="campo-label">Município</label>
          <n-select
            v-model:value="municipioCode"
            filterable
            remote
            clearable
            placeholder="Busque pelo nome do município"
            :options="municipioOptions"
            :loading="municipioLoading"
            :clear-filter-after-select="false"
            @update:value="onMunicipioPick"
            @search="onMunicipioSearch"
          />
          <n-button
            :type="temLocal ? 'success' : 'tertiary'"
            :loading="geoLoading"
            size="small"
            class="geo-btn"
            style="width: max-content; margin-top: 6px;"
            @click="usarMinhaLocalizacao"
          >
            📍 {{ temLocal ? 'Localização capturada — tocar para atualizar' : 'Usar minha localização' }}
          </n-button>
          <div v-if="temLocal" class="campo-hint">
            lat {{ lat!.toFixed(4) }}, lon {{ lon!.toFixed(4) }}
          </div>
        </div>

        <!-- ── Safra ──────────────────────────────────────────────────── -->
        <div class="campo" v-if="safraOptions.length > 0">
          <label class="campo-label">Safra</label>
          <n-select v-model:value="safra" :options="safraOptions" />
        </div>

        <!-- ── Combinações solo × manejo (uma linha cada) ─────────────── -->
        <div class="campo">
          <label class="campo-label">Combinações (solo × manejo)</label>
          <n-checkbox-group v-model:value="combosVisiveis">
            <div class="combos-grid">
              <n-checkbox
                v-for="c in COMBOS"
                :key="c.key"
                :value="c.key"
              >
                <span class="combo-item">
                  <span class="combo-swatch" :style="{ backgroundColor: COMBO_COLORS[c.key] }" />
                  {{ c.label }}
                </span>
              </n-checkbox>
            </div>
          </n-checkbox-group>
          <div v-if="combosSemDados.length > 0" class="campo-hint">
            Sem dados ZARC para esta seleção: {{ combosSemDados.join(', ') }}
          </div>
        </div>

        <n-button
          type="primary"
          size="large"
          block
          :loading="loading"
          :disabled="!cropCode || (!municipioCode && !temLocal)"
          @click="buscar"
        >
          Ver gráfico
        </n-button>

        <!-- ── Resultado ──────────────────────────────────────────────── -->
        <n-spin v-if="loading" />

        <template v-else-if="resultado">
          <n-divider style="margin: 4px 0;" />

          <n-alert
            v-if="resultado.reason === 'no_crop_code'"
            type="warning"
            title="Espécie sem cultura ZARC"
          >
            Esta espécie ainda não está associada a uma cultura do ZARC
            (<code>especie.zarc_crop_code</code> vazio). Rode
            <code>npm run map:zarc</code> na API para associar as espécies às
            culturas do catálogo ZARC.
          </n-alert>

          <n-alert
            v-else-if="resultado.reason === 'no_municipio'"
            type="warning"
            title="Município não encontrado"
          >
            Não consegui identificar o município. Ao usar a localização, é preciso
            ter o <code>LOCATIONIQ_API_KEY</code> configurado na API; ou escolha o
            município na lista.
          </n-alert>

          <n-empty
            v-else-if="resultado.reason === 'no_data'"
            description="Sem dados ZARC para esta combinação"
          >
            <template #extra>
              <p class="empty-hint">
                Não há zoneamento ZARC publicado para
                <strong>{{ resultado.cultura_nome ?? 'esta cultura' }}</strong>
                em <strong>{{ municipioLabelAtual }}</strong>. Tente outro município.
              </p>
            </template>
          </n-empty>

          <template v-else>
            <div class="resultado-cabecalho">
              <div class="resultado-titulo">
                {{ resultado.cultura_nome ?? resultado.zarc_crop_code }}
                <span class="resultado-local">
                  · 📍 {{ resultado.municipio_nome }}<span v-if="resultado.uf">/{{ resultado.uf }}</span>
                </span>
              </div>
              <div class="resultado-sub">
                safra {{ resultado.safra }} · arraste a barra abaixo do gráfico para
                escolher o período do ano
              </div>
            </div>

            <v-chart class="grafico" :option="chartOption" autoresize />

            <p class="rodape-nota">
              Cada ponto é um <strong>decêndio</strong> (~10 dias; 3 por mês). Cada
              linha é uma combinação de solo e manejo — onde a linha some, não há
              janela recomendada. O risco (%) é a chance de perda por clima; plantar
              dentro da janela ZARC é exigido para crédito e seguro rural.
            </p>
          </template>
        </template>

        <n-empty
          v-else
          description="Escolha uma espécie e um município para ver o gráfico"
        />
      </n-space>
    </n-card>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useMessage, useThemeVars, type SelectOption } from 'naive-ui'
import { api } from '../utils/api'

import { use } from 'echarts/core'
import { LineChart } from 'echarts/charts'
import {
  GridComponent,
  TooltipComponent,
  LegendComponent,
  DataZoomComponent,
} from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import VChart from 'vue-echarts'
import type { EChartsOption } from 'echarts'

use([LineChart, GridComponent, TooltipComponent, LegendComponent, DataZoomComponent, CanvasRenderer])

// ── Tipos do backend ──────────────────────────────────────────────────────
interface CulturaOption {
  zarc_crop_code: string
  cultura_nome: string
}
interface MunicipioOption {
  geocodigo: string
  nome: string
  uf: string
}
interface RiscoPonto {
  decendio: number
  decendio_label: string
  risco_pct: number | null
}
interface ComboSerie {
  solo_tipo: number
  solo_label: string
  manejo: string
  manejo_label: string
  combo_key: string
  serie: RiscoPonto[]
}
interface RiscoAnualResult {
  especie_id: string | null
  zarc_crop_code: string | null
  cultura_nome: string | null
  municipio_ibge: string | null
  municipio_nome: string | null
  uf: string | null
  safra: string | null
  safras_disponiveis: string[]
  combos: ComboSerie[]
  reason: 'ok' | 'no_crop_code' | 'no_municipio' | 'no_data'
}

const router = useRouter()
const message = useMessage()
const themeVars = useThemeVars()

const MESES_CURTOS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']

// The 6 soil×management combos, each with its own line colour.
const COMBOS = [
  { key: '1-sequeiro', label: 'Arenoso · Sequeiro' },
  { key: '1-irrigado', label: 'Arenoso · Irrigado' },
  { key: '2-sequeiro', label: 'Médio · Sequeiro' },
  { key: '2-irrigado', label: 'Médio · Irrigado' },
  { key: '3-sequeiro', label: 'Argiloso · Sequeiro' },
  { key: '3-irrigado', label: 'Argiloso · Irrigado' },
]
const COMBO_COLORS: Record<string, string> = {
  '1-sequeiro': '#f0a020', // arenoso  — âmbar
  '1-irrigado': '#f5c869',
  '2-sequeiro': '#36ad6a', // médio    — verde
  '2-irrigado': '#7fd4a0',
  '3-sequeiro': '#4098fc', // argiloso — azul
  '3-irrigado': '#9ec9fd',
}

// ── Estado ────────────────────────────────────────────────────────────────
// `cropCode` is the slugified ZARC `cultura_nome` (e.g. "banana-prata-producao")
// — same shape `zarc_recomendacao.zarc_crop_code` stores. Passed straight to
// `/auth/zarc/risco-anual?crop=` without going through `especie`.
const cropCode = ref<string | null>(null)
const culturaResults = ref<CulturaOption[]>([])
const culturaLoading = ref(false)

const municipioCode = ref<string | null>(null)
const municipioResults = ref<MunicipioOption[]>([])
const municipioLoading = ref(false)

const lat = ref<number | null>(null)
const lon = ref<number | null>(null)
const geoLoading = ref(false)
const temLocal = computed(() => lat.value !== null && lon.value !== null)

const safra = ref<string | null>(null)
const combosVisiveis = ref<string[]>(COMBOS.map((c) => c.key))

const resultado = ref<RiscoAnualResult | null>(null)
const loading = ref(false)

// ── Opções dos seletores ──────────────────────────────────────────────────
// The select stores `zarc_crop_code` as the v-model value (cropCode). The
// visible label is the ZARC `cultura_nome` — exactly as the official MAPA
// catalog publishes it, including multi-variant entries like "Banana
// Cavendish Implantação" / "Banana Prata Produção".
const culturaOptions = computed<SelectOption[]>(() =>
  culturaResults.value.map((c) => ({
    label: c.cultura_nome,
    value: c.zarc_crop_code,
  })),
)

// `n-select` with `remote: true` still runs its built-in client-side filter
// against the option's `label` text. The backend already filtered server-
// side (`ZarcService.searchCulturas`) by case-insensitive substring on
// `cultura_nome`, so the parent's filter is the authoritative one — return
// `true` for every option to disable the client-side re-filter.
function alwaysShow(): boolean {
  return true
}
const municipioOptions = computed<SelectOption[]>(() =>
  municipioResults.value.map((m) => ({ label: `${m.nome}/${m.uf}`, value: m.geocodigo })),
)
const safraOptions = computed(() =>
  (resultado.value?.safras_disponiveis ?? []).map((s) => ({ label: s, value: s })),
)
const combosComDados = computed(
  () => new Set((resultado.value?.combos ?? []).map((c) => c.combo_key)),
)
// Ticked combos that the ZARC data has no window for — surfaced as a hint so a
// missing line is explained rather than silently absent.
const combosSemDados = computed(() => {
  if (!resultado.value || resultado.value.reason !== 'ok') return []
  return COMBOS
    .filter((c) => combosVisiveis.value.includes(c.key) && !combosComDados.value.has(c.key))
    .map((c) => c.label)
})
const municipioLabelAtual = computed(() => {
  if (resultado.value?.municipio_nome) {
    return `${resultado.value.municipio_nome}${resultado.value.uf ? `/${resultado.value.uf}` : ''}`
  }
  return municipioOptions.value.find((o) => o.value === municipioCode.value)?.label ?? 'esse município'
})

// ── Busca remota (debounced) ──────────────────────────────────────────────
// `renderEspecieLabel` was removed along with the two-line popular/scientific
// layout — culture options are a single line of text from MAPA's catalog,
// so the default n-select renderer is exactly what we want.
let culturaTimer: ReturnType<typeof setTimeout> | null = null
function onCulturaSearch(q: string) {
  if (culturaTimer) clearTimeout(culturaTimer)
  if (q.trim().length < 2) { culturaResults.value = []; return }
  culturaLoading.value = true
  culturaTimer = setTimeout(async () => {
    try {
      const res = await api.get(`/auth/zarc/culturas?q=${encodeURIComponent(q.trim())}`)
      culturaResults.value = res.ok ? await res.json() : []
    } catch { culturaResults.value = [] } finally { culturaLoading.value = false }
  }, 300)
}

let municipioTimer: ReturnType<typeof setTimeout> | null = null
function onMunicipioSearch(q: string) {
  if (municipioTimer) clearTimeout(municipioTimer)
  if (q.trim().length < 2) { municipioResults.value = []; return }
  municipioLoading.value = true
  municipioTimer = setTimeout(async () => {
    try {
      const res = await api.get(`/auth/zarc/municipios?q=${encodeURIComponent(q.trim())}`)
      municipioResults.value = res.ok ? await res.json() : []
    } catch { municipioResults.value = [] } finally { municipioLoading.value = false }
  }, 300)
}

// Picking a município overrides any captured GPS location, and vice-versa.
function onMunicipioPick() {
  lat.value = null
  lon.value = null
}
function usarMinhaLocalizacao() {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    message.error('Geolocalização não é suportada neste navegador')
    return
  }
  geoLoading.value = true
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      municipioCode.value = null
      lat.value = pos.coords.latitude
      lon.value = pos.coords.longitude
      geoLoading.value = false
      message.success('Localização capturada')
    },
    () => {
      geoLoading.value = false
      message.error('Não foi possível obter sua localização. Permita o acesso.')
    },
    { enableHighAccuracy: true, timeout: 10000 },
  )
}

// ── Consulta ──────────────────────────────────────────────────────────────
async function buscar() {
  if (!cropCode.value || (!municipioCode.value && !temLocal.value)) {
    resultado.value = null
    return
  }
  loading.value = true
  try {
    // `crop` is the existing query param the backend already accepts (see
    // `getZarcRiscoAnual` → `ZarcService.riskOverYear({ zarcCropCode })`).
    const params = new URLSearchParams({ crop: cropCode.value })
    if (municipioCode.value) params.set('municipio', municipioCode.value)
    else { params.set('lat', String(lat.value)); params.set('lon', String(lon.value)) }
    if (safra.value) params.set('safra', safra.value)

    const res = await api.get(`/auth/zarc/risco-anual?${params.toString()}`)
    if (!res.ok) {
      const detalhe = await res.text().catch(() => '')
      console.error('ZARC risco-anual falhou:', res.status, detalhe)
      message.error(`Erro ao consultar o ZARC (HTTP ${res.status})`)
      return
    }
    resultado.value = await res.json()
    if (resultado.value?.safra) safra.value = resultado.value.safra
  } catch {
    message.error('Erro de conexão')
  } finally {
    loading.value = false
  }
}

// The "Ver gráfico" button is the explicit trigger for a new species/location.
// Only the safra re-fetches on its own, and only once a graph is already shown.
// (combosVisiveis just toggles which lines are drawn — never a fetch.)
watch(safra, () => { if (resultado.value) buscar() })

// ── Opção do ECharts ──────────────────────────────────────────────────────
const chartOption = computed<EChartsOption>(() => {
  // Every ticked combo gets a series — those with no data render as an empty
  // (all-null) line so they still appear in the legend, making "selected but no
  // window" explicit instead of silently dropping the checkbox.
  const dataByKey = new Map((resultado.value?.combos ?? []).map((c) => [c.combo_key, c]))
  const ticked = COMBOS.filter((c) => combosVisiveis.value.includes(c.key))
  const labels = resultado.value?.combos?.[0]?.serie ?? []
  const axis = 'rgba(255,255,255,0.55)'
  const split = 'rgba(255,255,255,0.08)'

  return {
    backgroundColor: 'transparent',
    color: ticked.map((c) => COMBO_COLORS[c.key]),
    legend: {
      top: 0,
      textStyle: { color: axis, fontSize: 11 },
      data: ticked.map((c) => c.label),
    },
    grid: { left: 48, right: 16, top: 40, bottom: 56 },
    tooltip: {
      trigger: 'axis',
      formatter: (params: any) => {
        const arr = Array.isArray(params) ? params : [params]
        if (arr.length === 0) return ''
        const idx = arr[0].dataIndex
        const head = labels[idx]?.decendio_label ?? ''
        const lines = arr.map((p: any) => {
          const v = p.value == null ? 'sem janela' : `${p.value}%`
          return `${p.marker} ${p.seriesName}: ${v}`
        })
        return [head, ...lines].join('<br/>')
      },
    },
    xAxis: {
      type: 'category',
      data: Array.from({ length: 36 }, (_, i) => String(i + 1)),
      boundaryGap: false,
      axisLabel: {
        color: axis,
        interval: 0,
        formatter: (val: string) => {
          const d = Number(val)
          return (d - 1) % 3 === 0 ? MESES_CURTOS[(d - 1) / 3] : ''
        },
      },
      axisLine: { lineStyle: { color: split } },
      axisTick: { show: false },
    },
    yAxis: {
      type: 'value',
      name: 'risco (%)',
      nameTextStyle: { color: axis, align: 'left' },
      min: 0,
      max: 45,
      interval: 10,
      axisLabel: { color: axis, formatter: '{value}%' },
      splitLine: { lineStyle: { color: split } },
    },
    dataZoom: [
      { type: 'inside', xAxisIndex: 0 },
      { type: 'slider', xAxisIndex: 0, height: 16, bottom: 6, borderColor: split },
    ],
    series: ticked.map((c) => {
      const d = dataByKey.get(c.key)
      return {
        name: c.label,
        type: 'line',
        data: d ? d.serie.map((p) => p.risco_pct) : new Array<number | null>(36).fill(null),
        connectNulls: false,
        smooth: false,
        symbol: 'circle',
        symbolSize: 6,
        lineStyle: { width: 2 },
      }
    }),
  }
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
  width: 660px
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

// Espécie picker control: 1/3 taller than the default (34px → ~45px) to give
// the two-line popular/scientific label room.
.especie-select
  :deep(.n-base-selection)
    --n-height: 45px !important

.campo-hint
  font-size: 0.78rem
  color: rgba(255, 255, 255, 0.5)

.combos-grid
  display: grid
  grid-template-columns: repeat(2, minmax(0, 1fr))
  gap: 30px

// On phones, stack the combos one per row so each gets the full screen width.
@media (max-width: 640px)
  .combos-grid
    grid-template-columns: 1fr
  // Center the "Usar minha localização" button (it's a max-content flex item).
  .geo-btn
    align-self: center

.combo-item
  display: inline-flex
  align-items: center
  gap: 6px

.combo-swatch
  display: inline-block
  width: 12px
  height: 12px
  border-radius: 3px
  flex-shrink: 0

.empty-hint
  font-size: 0.82rem
  line-height: 1.5
  color: rgba(255, 255, 255, 0.6)
  max-width: 440px
  margin: 0 auto

.resultado-cabecalho
  margin-bottom: 4px

.resultado-titulo
  font-size: 1rem
  font-weight: bold

.resultado-local
  font-weight: normal
  color: rgba(255, 255, 255, 0.7)

.resultado-sub
  font-size: 0.82rem
  color: rgba(255, 255, 255, 0.6)
  margin-top: 2px

.grafico
  width: 100%
  height: 360px

.rodape-nota
  font-size: 0.78rem
  line-height: 1.45
  color: rgba(255, 255, 255, 0.5)
  margin: 12px 0 0
</style>

<!-- Global: the select menu is teleported to <body>, so scoped CSS can't reach
     it. Scoped to .especie-menu (set via :menu-props) so only this picker's
     options get the extra spacing/divider. -->
<style>
.especie-menu .n-base-select-option {
  padding-top: 15px;
  padding-bottom: 15px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.12);
}
.especie-menu .n-base-select-option:last-child {
  border-bottom: none;
}
</style>
