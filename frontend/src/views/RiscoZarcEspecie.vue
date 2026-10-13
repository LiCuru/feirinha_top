<template>
  <div class="detail-page">
    <n-button text size="small" class="back-btn" @click="goBack">← Voltar</n-button>

    <n-card
      class="detail-card"
      :bordered="false"
      size="huge"
      :theme-overrides="{ color: themeVars.modalColor }"
    >
      <!--
        Header slot (instead of the `title` prop) so the title can carry the
        same plant-sprout icon the "Risco ZARC X tempo" entry button in
        MinhasPlantas uses — the page-title icon echoes the button the user
        just tapped to get here, signaling "yes, this is that feature".
        Naive UI still wraps the slot content in `.n-card-header__main`, so
        the existing centered/bold/white styling below applies unchanged.
      -->
      <template #header>
        <n-icon class="titulo-icon">
          <svg viewBox="0 0 15 15" fill="none">
            <path d="M7.5 15V7M7.5 7.5V10.5M7.5 7.5C7.5 5.29086 5.70914 3.5 3.5 3.5H0.5V6.5C0.5 8.70914 2.29086 10.5 4.5 10.5H7.5M7.5 7.5H10.5C12.7091 7.5 14.5 5.70914 14.5 3.5V0.5H11.5C9.29086 0.5 7.5 2.29086 7.5 4.5V7.5ZM7.5 7.5L11.5 3.5M7.5 10.5L3.5 6.5" stroke="currentColor" />
          </svg>
        </n-icon>
        Risco ZARC X tempo
      </template>
      <n-space vertical size="large">
        <p class="intro">
          Escolha uma <strong>espécie</strong> e capture sua <strong>localização</strong>
          para ver como o <strong>risco climático do ZARC</strong> varia ao longo do ano —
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
          <label class="campo-label">Espécie</label>
          <n-select
            v-model:value="cropCode"
            class="especie-select"
            :menu-props="{ class: 'especie-menu' }"
            :show="especieAberta"
            filterable
            remote
            clearable
            placeholder="Busque pelo nome da cultura (ex.: banana, café, abacaxi)"
            :options="culturaOptions"
            :loading="culturaLoading"
            :clear-filter-after-select="false"
            :filter="alwaysShow"
            @search="onCulturaSearch"
            @update:show="(v: boolean) => especieAberta = v"
          />
        </div>

        <!-- ── Localização (geolocalização) ──────────────────────────── -->
        <div class="campo">
          <label class="campo-label">Onde?</label>
          <n-button
            :type="temLocal ? 'success' : 'primary'"
            :loading="geoLoading"
            block
            class="btn-mobile-wrap"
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
          <n-select v-model:value="safra" :options="safraOptions" :show="safraAberta" @update:show="(v: boolean) => safraAberta = v" />
        </div>

        <!-- ── Solo, depois manejo (2026-10-12) — mesmo desenho de "Risco
             ZARC das espécies" (OQuePlantar): duas listas de escolha única,
             bullets azuis, cor do solo ao lado. "Qualquer" desenha todas as
             linhas daquela dimensão; as combinações que vão ao gráfico são o
             produto solo × manejo. ─────────────────────────────────────── -->
        <div class="campo">
          <label class="campo-label">Tipo de solo</label>
          <n-radio-group :value="soloSel ?? 0" class="radios-azuis" @update:value="(v: number) => soloSel = v === 0 ? null : v">
            <div class="combos-grid">
              <n-radio v-for="o in SOLO_OPCOES" :key="String(o.value)" :value="o.value ?? 0">
                <span class="combo-item">
                  <span v-if="o.cor" class="combo-swatch" :style="{ backgroundColor: o.cor }" />
                  {{ o.label }}
                </span>
              </n-radio>
            </div>
          </n-radio-group>
        </div>
        <div class="campo">
          <label class="campo-label">Manejo</label>
          <n-radio-group :value="manejoSel ?? ''" class="radios-azuis" @update:value="(v: string) => manejoSel = v || null">
            <div class="combos-grid">
              <n-radio v-for="o in MANEJO_OPCOES" :key="String(o.value)" :value="o.value ?? ''">
                <span class="combo-item">{{ o.label }}</span>
              </n-radio>
            </div>
          </n-radio-group>
          <div v-if="combosSemDados.length > 0" class="campo-hint">
            Sem dados ZARC para esta seleção: {{ combosSemDados.join(', ') }}
          </div>
        </div>

        <n-button
          type="primary"
          size="large"
          block
          :loading="loading"
          :disabled="!cropCode || !temLocal"
          @click="buscar"
        >
          <template #icon>
            <n-icon>
              <svg viewBox="0 0 15 15" fill="none">
                <path d="M7.5 15V7M7.5 7.5V10.5M7.5 7.5C7.5 5.29086 5.70914 3.5 3.5 3.5H0.5V6.5C0.5 8.70914 2.29086 10.5 4.5 10.5H7.5M7.5 7.5H10.5C12.7091 7.5 14.5 5.70914 14.5 3.5V0.5H11.5C9.29086 0.5 7.5 2.29086 7.5 4.5V7.5ZM7.5 7.5L11.5 3.5M7.5 10.5L3.5 6.5" stroke="currentColor" />
              </svg>
            </n-icon>
          </template>
          Risco ZARC X tempo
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
            Não consegui identificar o município dessa localização. Verifique
            se o serviço de geocodificação (<code>LOCATIONIQ_API_KEY</code>) está
            configurado na API.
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
          description="Escolha uma espécie e capture sua localização para ver o gráfico"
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
import { useBackButtonClose } from '../utils/backButtonClose'
import { useVoltarPara } from '../utils/voltarPara'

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
// Back do celular (com nenhum dropdown aberto) e "← Voltar": de volta ao hub
// do ZARC, a tela que escolhe entre "X tempo" e "das espécies".
useVoltarPara({ name: 'zarc' })

const MESES_CURTOS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']

// The 6 soil×management combos, each with its own line colour.
const COMBOS = [
  { key: '1-sequeiro', label: 'Arenoso · Sequeiro (chuva)' },
  { key: '1-irrigado', label: 'Arenoso · Irrigado' },
  { key: '2-sequeiro', label: 'Médio · Sequeiro (chuva)' },
  { key: '2-irrigado', label: 'Médio · Irrigado' },
  { key: '3-sequeiro', label: 'Argiloso · Sequeiro (chuva)' },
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

const lat = ref<number | null>(null)
const lon = ref<number | null>(null)
const geoLoading = ref(false)
const temLocal = computed(() => lat.value !== null && lon.value !== null)

const safra = ref<string | null>(null)
// Dropdowns (espécie, safra) fecham com o Back do celular em vez de sair da
// tela — o `show` do n-select é controlado e entra na pilha do Back.
const especieAberta = ref(false)
const safraAberta = ref(false)
useBackButtonClose(especieAberta)
useBackButtonClose(safraAberta)
// Solo e manejo escolhidos um de cada vez (mesmo desenho de "Risco ZARC das
// espécies"); `null` = qualquer. As combinações desenhadas são o produto das
// duas escolhas — "Qualquer" nos dois desenha as seis linhas.
const SOLO_OPCOES: Array<{ label: string; value: number | null; cor?: string }> = [
  { label: 'Qualquer', value: null },
  { label: 'Arenoso (textura leve)', value: 1, cor: '#f0a020' },
  { label: 'Médio (textura média)', value: 2, cor: '#36ad6a' },
  { label: 'Argiloso (textura pesada)', value: 3, cor: '#4098fc' },
]
const MANEJO_OPCOES: Array<{ label: string; value: string | null }> = [
  { label: 'Qualquer', value: null },
  { label: 'Sequeiro (chuva)', value: 'sequeiro' },
  { label: 'Irrigado', value: 'irrigado' },
]
const soloSel = ref<number | null>(null)
const manejoSel = ref<string | null>(null)
const combosVisiveis = computed<string[]>(() =>
  COMBOS
    .filter((c) => {
      const [solo, manejo] = c.key.split('-')
      return (soloSel.value == null || String(soloSel.value) === solo)
        && (manejoSel.value == null || manejoSel.value === manejo)
    })
    .map((c) => c.key),
)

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
  return 'esse município'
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

function usarMinhaLocalizacao() {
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
      message.error('Não foi possível obter sua localização. Permita o acesso.')
    },
    { enableHighAccuracy: true, timeout: 10000 },
  )
}

// ── Consulta ──────────────────────────────────────────────────────────────
async function buscar() {
  if (!cropCode.value || !temLocal.value) {
    resultado.value = null
    return
  }
  loading.value = true
  try {
    // `crop` is the existing query param the backend already accepts (see
    // `getZarcRiscoAnual` → `ZarcService.riskOverYear({ zarcCropCode })`).
    // Município is always resolved server-side from lat/lon now that the
    // free-text município picker is gone.
    const params = new URLSearchParams({ crop: cropCode.value })
    params.set('lat', String(lat.value))
    params.set('lon', String(lon.value))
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

// ── Default chart window: past 1 month + next 5 months ─────────────────────
// The ZARC chart's x-axis is 36 decêndios (3 per month, Jan→Dec). The user
// almost always cares about "what can I plant *now-ish*" — so on first
// render we zoom the chart to a 6-month window centered slightly behind
// today (1 month past + 5 months future). Past edge clamps to January, end
// edge clamps to December, so the window may be shorter than 6 months near
// the year boundaries.
//
// Returned as `{ start, end }` percentages of the 36-decêndio total,
// because that's what ECharts's `dataZoom` accepts. Computed at chartOption
// evaluation time (not at module load) so a long-running session that
// crosses midnight on the 1st of a new month picks up the new defaults
// next time the chart re-renders.
function defaultZarcZoomWindow(): { start: number; end: number } {
    const now = new Date()
    const currentMonth = now.getMonth() + 1  // 1..12
    const pastMonth = Math.max(1, currentMonth - 1)        // past month, clamped
    const endMonth = Math.min(12, currentMonth + 5)        // 5 future months, clamped
    const startDec = (pastMonth - 1) * 3 + 1               // first decêndio of pastMonth
    const endDec = (endMonth - 1) * 3 + 3                  // last decêndio of endMonth
    return {
        start: ((startDec - 1) / 36) * 100,
        end: (endDec / 36) * 100,
    }
}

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
    color: ticked.map((c) => COMBO_COLORS[c.key] ?? '#888'),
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
          return (d - 1) % 3 === 0 ? (MESES_CURTOS[(d - 1) / 3] ?? '') : ''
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
    dataZoom: (() => {
      // Both controls share the same start/end window so the slider's
      // initial position matches what the chart actually shows. `inside`
      // alone enables pinch/scroll-zoom; `slider` adds the draggable bar
      // the user can grab to widen the window beyond the default 6 months.
      const { start, end } = defaultZarcZoomWindow()
      return [
        { type: 'inside', xAxisIndex: 0, start, end },
        { type: 'slider', xAxisIndex: 0, height: 16, bottom: 6, borderColor: split, start, end },
      ]
    })(),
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
  router.replace({ name: 'zarc' })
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

  // Override Naive UI's default n-card-header style (left-aligned, semi-
  // bold) so the page title "Risco ZARC X tempo" reads as the same
  // bold-white-centered heading the rest of the app uses on its h1
  // (MeusGrupos, MinhasPlantas, OQuePlantar). `:deep()` is required
  // because `.n-card-header__main` is rendered by the n-card component
  // itself and lives behind that component's scope.
  :deep(.n-card-header__main)
    text-align: center
    font-size: 1.3rem
    font-weight: bold
    color: white

// Plant-sprout icon next to the title text. n-icon's default inline-block /
// vertical-align: baseline sits slightly low against the 1.3rem bold title;
// nudging it to middle + a tiny right gap puts it on the title's optical
// centerline, same way it reads on the entry button in MinhasPlantas.
.titulo-icon
  vertical-align: middle
  margin-right: 6px

.intro
  font-size: 0.9rem
  line-height: 1.5
  color: rgba(255, 255, 255, 0.75)
  margin: 0

// Each form section (Espécie, Município, Combinações) is now constrained
// and centered in the card. Capping at 400px keeps the inputs from feeling
// like wide bars across a desktop card, and `margin: 0 auto` centers the
// whole block so the n-select dropdown that pops up below it also reads as
// centered (Naive UI's consistent-menu-width makes the menu match the
// trigger width, and a centered trigger ⇒ centered menu).
.campo
  display: flex
  flex-direction: column
  gap: 6px
  width: 100%
  max-width: 400px
  margin: 0 auto

// Labels are now visual *section titles* (was small-grey body text). White,
// bold, slightly larger, centered above the input — same role the page h1
// plays, just one rung down in the hierarchy. `margin-top: 1rem` adds
// breathing room above every section heading on top of the n-space's
// `size="large"` gap, so the form reads as a stack of distinct sections
// instead of one continuous list of inputs.
.campo-label
  font-size: 1.1rem
  font-weight: bold
  color: white
  text-align: center
  margin-top: 1rem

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
  // Reduced from 30px → 10px (kept 1/3, dropped 2/3) — the six combo
  // checkboxes now sit closer together so the group reads as one
  // compact control rather than scattered tick boxes.
  gap: 10px

// On phones, stack the combos one per row so each gets the full screen width.
@media (max-width: 640px)
  .combos-grid
    grid-template-columns: 1fr

// Bullet marcado em azul (--cor-link), como nos rádios do Mercado e de "Risco
// ZARC das espécies": o Naive injeta as cores do radio inline, então miramos
// o círculo em si.
.radios-azuis
  :deep(.n-radio:hover .n-radio__dot),
  :deep(.n-radio__dot.n-radio__dot--checked)
    box-shadow: inset 0 0 0 1px var(--cor-link)
  :deep(.n-radio--focus:not(:active) .n-radio__dot)
    box-shadow: inset 0 0 0 1px var(--cor-link), 0 0 0 2px rgba(112, 192, 232, 0.3)
  :deep(.n-radio__dot.n-radio__dot--checked::before)
    background: var(--cor-link)

// Let the geolocation button's label wrap on small screens instead of overflowing
// — mirrors the same pattern OQuePlantar.vue uses on its "Onde?" button.
.btn-mobile-wrap
  height: auto
  min-height: var(--n-height)
  :deep(.n-button__content)
    white-space: normal
    text-align: center
    padding: 5px 0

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
     it. Scoped to .especie-menu / .municipio-menu (set via :menu-props) so
     only these two pickers get the rules. -->
<style>
.especie-menu .n-base-select-option {
  padding-top: 15px;
  padding-bottom: 15px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.12);
}
.especie-menu .n-base-select-option:last-child {
  border-bottom: none;
}

/*
 * Keep Naive UI's `consistent-menu-width` behavior (menu width = trigger
 * width) so the dropdown sits exactly under the centered 400px input, even
 * if some other view leaks an unscoped `.n-base-select-menu` min-width.
 * (The view that used to leak one was removed on 2026-10-12.)
 */
.especie-menu {
  min-width: 0 !important;
}
</style>
