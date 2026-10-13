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
        same plant-sprout icon the "Risco ZARC das espécies" entry button
        in MinhasPlantas uses — the page-title icon echoes the button the user
        just tapped to get here. Naive UI still wraps the slot content in
        `.n-card-header__main`, so the existing centered/bold/white rule
        applies unchanged.
      -->
      <template #header>
        <n-icon class="titulo-icon">
          <svg viewBox="0 0 15 15" fill="none">
            <path d="M7.5 15V7M7.5 7.5V10.5M7.5 7.5C7.5 5.29086 5.70914 3.5 3.5 3.5H0.5V6.5C0.5 8.70914 2.29086 10.5 4.5 10.5H7.5M7.5 7.5H10.5C12.7091 7.5 14.5 5.70914 14.5 3.5V0.5H11.5C9.29086 0.5 7.5 2.29086 7.5 4.5V7.5ZM7.5 7.5L11.5 3.5M7.5 10.5L3.5 6.5" stroke="currentColor" />
          </svg>
        </n-icon>
        Risco ZARC das espécies
      </template>
      <n-space vertical size="large">
        <p class="intro">
          Esta é a lista de culturas com janela ZARC
          aberta para a data escolhida — a janela é sazonal, então mude a data
          acima para ver as opções de outras épocas do ano.
          O risco (%) é a chance de perda da safra por clima — quanto menor,
          mais segura é a janela. Plantar dentro da janela ZARC é exigido para
          crédito e seguro rural (Proagro Mais).
        </p>

        <!-- ── Formulário ─────────────────────────────────────────────── -->
        <div class="campo">
          <label class="campo-label">Quando?</label>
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
          <div class="campo-hint" style="margin-top: 6px;">ou escolha o município:</div>
          <n-select
            v-model:value="municipioIbge"
            filterable
            remote
            clearable
            :loading="municipioLoading"
            :options="municipioOptions"
            placeholder="Digite o nome do município"
            data-test="municipio-select"
            @search="buscarMunicipios"
          />
        </div>

        <!-- Solo e manejo no mesmo layout das combinações do "Risco ZARC X
             tempo" (RiscoZarcEspecie): uma opção por linha, com a cor do
             solo ao lado — em vez de dois dropdowns. Escolha única; o
             "Qualquer" (valor nulo no filtro) usa um sentinela no rádio. -->
        <div class="campo">
          <label class="campo-label">Tipo de solo (opcional)</label>
          <n-radio-group :value="soloTipo ?? 0" class="radios-azuis" @update:value="(v: number) => soloTipo = v === 0 ? null : v">
            <div class="combos-grid">
              <n-radio v-for="o in soloOptions" :key="String(o.value)" :value="o.value ?? 0">
                <span class="combo-item">
                  <span v-if="o.cor" class="combo-swatch" :style="{ backgroundColor: o.cor }" />
                  {{ o.label }}
                </span>
              </n-radio>
            </div>
          </n-radio-group>
        </div>
        <div class="campo">
          <label class="campo-label">Manejo (opcional)</label>
          <n-radio-group :value="manejo ?? ''" class="radios-azuis" @update:value="(v: string) => manejo = v || null">
            <div class="combos-grid">
              <n-radio v-for="o in manejoOptions" :key="String(o.value)" :value="o.value ?? ''">
                <span class="combo-item">{{ o.label }}</span>
              </n-radio>
            </div>
          </n-radio-group>
        </div>

        <n-button
          type="primary"
          size="large"
          block
          :loading="loading"
          :disabled="!temLocal && !municipioIbge"
          @click="buscar"
        >
          <template #icon>
            <n-icon>
              <svg viewBox="0 0 15 15" fill="none">
                <path d="M7.5 15V7M7.5 7.5V10.5M7.5 7.5C7.5 5.29086 5.70914 3.5 3.5 3.5H0.5V6.5C0.5 8.70914 2.29086 10.5 4.5 10.5H7.5M7.5 7.5H10.5C12.7091 7.5 14.5 5.70914 14.5 3.5V0.5H11.5C9.29086 0.5 7.5 2.29086 7.5 4.5V7.5ZM7.5 7.5L11.5 3.5M7.5 10.5L3.5 6.5" stroke="currentColor" />
              </svg>
            </n-icon>
          </template>
          Risco ZARC das espécies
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
              Com base no <strong>ZARC</strong> (Zoneamento Agrícola de Risco Climático,
              do Ministério da Agricultura), veja quais culturas têm janela de plantio
              aberta no seu município para a data escolhida.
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
import { useVoltarPara } from '../utils/voltarPara'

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
// Back do celular e "← Voltar": de volta ao hub do ZARC (a tela que escolhe
// entre "Risco ZARC X tempo" e "Risco ZARC das espécies").
useVoltarPara({ name: 'zarc' })
const message = useMessage()
const themeVars = useThemeVars()

const dataTs = ref<number>(Date.now())
const lat = ref<number | null>(null)
const lon = ref<number | null>(null)
// Alternativa ao GPS: o município (código IBGE) — o backend aceita
// `municipio=` em vez de lat/lon.
const municipioIbge = ref<string | null>(null)
const municipioLoading = ref(false)
const municipioOptions = ref<Array<{ label: string; value: string }>>([])
let municipioTimer: ReturnType<typeof setTimeout> | null = null
function buscarMunicipios(q: string) {
  if (municipioTimer) clearTimeout(municipioTimer)
  if (q.trim().length < 2) { municipioOptions.value = []; return }
  municipioTimer = setTimeout(async () => {
    municipioLoading.value = true
    try {
      const res = await api.get(`/auth/zarc/municipios?q=${encodeURIComponent(q.trim())}`)
      const rows: Array<{ geocodigo: string; nome: string; uf: string }> = res.ok ? await res.json() : []
      municipioOptions.value = rows.map((m) => ({ label: `${m.nome}/${m.uf}`, value: m.geocodigo }))
    } catch { municipioOptions.value = [] }
    finally { municipioLoading.value = false }
  }, 250)
}
const soloTipo = ref<number | null>(null)
const manejo = ref<string | null>(null)
const geoLoading = ref(false)
const loading = ref(false)
const resultado = ref<ZarcRecommendResult | null>(null)
/** Date (DD/MM/YYYY) the currently displayed result was queried for. */
const dataConsultada = ref('')

const temLocal = computed(() => lat.value !== null && lon.value !== null)

// Cores dos solos = as das linhas do gráfico "Risco ZARC X tempo" (âmbar,
// verde, azul), para a mesma textura ler igual nas duas telas.
const soloOptions: Array<{ label: string; value: number | null; cor?: string }> = [
  { label: 'Qualquer', value: null },
  { label: 'Arenoso (textura leve)', value: 1, cor: '#f0a020' },
  { label: 'Médio (textura média)', value: 2, cor: '#36ad6a' },
  { label: 'Argiloso (textura pesada)', value: 3, cor: '#4098fc' },
]
const manejoOptions: Array<{ label: string; value: string | null }> = [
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
  if (!temLocal.value && !municipioIbge.value) {
    message.warning('Use sua localização ou escolha o município')
    return
  }
  loading.value = true
  resultado.value = null
  dataConsultada.value = new Date(dataTs.value).toLocaleDateString('pt-BR', {
    day: '2-digit', month: '2-digit', year: 'numeric',
  })
  try {
    const params = new URLSearchParams({ data: isoDate.value })
    // GPS tem prioridade (é mais preciso); sem ele, vai o município.
    if (temLocal.value) { params.set('lat', String(lat.value)); params.set('lon', String(lon.value)) }
    else params.set('municipio', municipioIbge.value as string)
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
watch([dataTs, soloTipo, manejo, municipioIbge], () => {
  if (resultado.value && (temLocal.value || municipioIbge.value) && !loading.value) buscar()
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
  width: 560px
  max-width: 95vw
  margin: 0 auto

  // Mirror RiscoZarcEspecie.vue: override Naive UI's default n-card-header
  // style (left-aligned, semi-bold) so the page title reads as the same
  // bold-white-centered heading the rest of the app uses (RiscoZarcEspecie,
  // MeusGrupos, MinhasPlantas, AtualizarPlanta). `:deep()` is required because
  // `.n-card-header__main` is rendered by n-card and lives behind its scope.
  :deep(.n-card-header__main)
    text-align: center
    font-size: 1.3rem
    font-weight: bold
    color: white

// Plant-sprout icon next to the title text. Same nudge RiscoZarcEspecie uses:
// n-icon's default vertical-align sits low against the 1.3rem bold title; bumping
// it to middle + a small right gap puts it on the title's optical centerline,
// matching how it reads on the MinhasPlantas entry button.
.titulo-icon
  vertical-align: middle
  margin-right: 6px

.intro
  font-size: 0.9rem
  line-height: 1.5
  color: rgba(255, 255, 255, 0.75)
  margin: 0

// Each form section (Quando?, Onde?, Tipo de solo, Manejo) is constrained
// and centered — same pattern RiscoZarcEspecie uses. Capping at 400px keeps
// inputs from feeling like wide bars across a desktop card; `margin: 0 auto`
// centers the block so Naive UI's consistent-menu-width also reads as
// centered (menu width = trigger width ⇒ centered trigger gives centered menu).
.campo
  display: flex
  flex-direction: column
  gap: 6px
  width: 100%
  max-width: 400px
  margin: 0 auto

// Labels are visual section titles (was small-grey body text). White, bold,
// slightly larger, centered above the input — same role the page h1 plays,
// one rung down. `margin-top: 1rem` adds breathing room above every section
// heading on top of the n-space's `size="large"` gap.
.campo-label
  font-size: 1.1rem
  font-weight: bold
  color: white
  text-align: center
  margin-top: 1rem

.campo-hint
  font-size: 0.78rem
  color: rgba(255, 255, 255, 0.5)

// Opções de solo e manejo — mesmo layout das combinações do Risco ZARC X
// tempo (RiscoZarcEspecie.vue): grade de duas colunas no desktop, uma por
// linha no celular, cor do solo numa amostra ao lado do rótulo.
.combos-grid
  display: grid
  grid-template-columns: repeat(2, minmax(0, 1fr))
  gap: 10px

@media (max-width: 640px)
  .combos-grid
    grid-template-columns: 1fr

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

// Bullet marcado em azul (--cor-link), como nos rádios do Mercado: o Naive
// injeta as cores do radio inline, então miramos o círculo em si.
.radios-azuis
  :deep(.n-radio:hover .n-radio__dot),
  :deep(.n-radio__dot.n-radio__dot--checked)
    box-shadow: inset 0 0 0 1px var(--cor-link)
  :deep(.n-radio--focus:not(:active) .n-radio__dot)
    box-shadow: inset 0 0 0 1px var(--cor-link), 0 0 0 2px rgba(112, 192, 232, 0.3)
  :deep(.n-radio__dot.n-radio__dot--checked::before)
    background: var(--cor-link)

// Let the button label wrap to multiple lines on small/mobile screens instead
// of overflowing — n-button is single-line / fixed-height by default.
.btn-mobile-wrap
  height: auto
  min-height: var(--n-height)
  :deep(.n-button__content)
    white-space: normal
    text-align: center
    padding: 5px 0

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
