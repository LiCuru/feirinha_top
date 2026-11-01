<template>
  <!--
    "47 visitas nos últimos 30 dias" — o botão que a dona (ou quem gere o
    grupo) vê na própria vitrine, à esquerda do Compartilhar e com a mesma
    cara dele (azul quaternário, sem fundo). Serve a UMA decisão: onde mandar
    o link. Tocar abre o detalhe: gráfico das visitas no tempo (uma linha por
    origem, mesma montagem ECharts do Risco ZARC), o filtro de período de
    Minhas finanças (Hoje / 7 / 30 dias / Tudo + início → fim), uma tabela por
    dia e outra por origem na janela escolhida. Janela de um dia só (Hoje, ou
    Início = Fim) vira hora a hora: o gráfico e a tabela mostram as visitas
    conforme as horas passam. Sem comparação com outras vitrines, sem meta
    (POSICIONAMENTO §3). Some para quem não pode ver (o servidor responde 403)
    e enquanto não há resposta.
  -->
  <n-button
    v-if="resumo"
    type="info"
    quaternary
    size="small"
    class="visitas-linha"
    :title="`Visitas à vitrine nos últimos ${resumo.periodo_dias} dias — toque para ver de onde vieram`"
    @click="abrir"
  >
    <template #icon>
      <!-- Olho (Material visibility): "quem olhou a vitrine". -->
      <n-icon><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12,9A3,3 0 0,0 9,12A3,3 0 0,0 12,15A3,3 0 0,0 15,12A3,3 0 0,0 12,9M12,17A5,5 0 0,1 7,12A5,5 0 0,1 12,7A5,5 0 0,1 17,12A5,5 0 0,1 12,17M12,4.5C7,4.5 2.73,7.61 1,12C2.73,16.39 7,19.5 12,19.5C17,19.5 21.27,16.39 23,12C21.27,7.61 17,4.5 12,4.5Z"/></svg></n-icon>
    </template>
    {{ resumo.total }} {{ resumo.total === 1 ? 'visita' : 'visitas' }} nos últimos {{ resumo.periodo_dias }} dias
  </n-button>

  <n-modal :mask-closable="false"
    v-model:show="aberto"
    preset="card"
    title="Visitas à vitrine"
    style="width: 92vw; max-width: 560px;"
  >
    <!-- Filtro de período: mesmo cabeçalho de Minhas finanças (presets +
         intervalo personalizado). Fica sempre montado enquanto o modal
         está aberto — fora do v-if de loading, senão o date-picker desmonta
         no meio de uma seleção. -->
    <div class="gastos-filtro">
      <div class="filtro-presets">
        <n-button size="small" :type="preset === '1' ? 'primary' : 'default'" @click="applyPreset(1)">Hoje</n-button>
        <n-button size="small" :type="preset === '7' ? 'primary' : 'default'" @click="applyPreset(7)">7 dias</n-button>
        <n-button size="small" :type="preset === '30' ? 'primary' : 'default'" @click="applyPreset(30)">30 dias</n-button>
        <n-button size="small" :type="preset === 'all' ? 'primary' : 'default'" @click="applyPreset('all')">Tudo</n-button>
      </div>
      <div class="filtro-datas">
        <n-date-picker
          v-model:value="fromDate"
          type="date"
          size="small"
          clearable
          input-readonly
          format="dd/MM/yyyy"
          placeholder="Início"
          style="flex: 1;"
          @update:value="onDateChange"
        />
        <span class="filtro-sep">→</span>
        <n-date-picker
          v-model:value="toDate"
          type="date"
          size="small"
          clearable
          input-readonly
          format="dd/MM/yyyy"
          placeholder="Fim"
          style="flex: 1;"
          @update:value="onDateChange"
        />
      </div>
    </div>

    <n-spin v-if="carregando && !serie" />
    <template v-else-if="serie">
      <div class="serie-total">
        <strong>{{ serie.total }}</strong> {{ serie.total === 1 ? 'visita' : 'visitas' }}
        <span class="serie-periodo">{{ descricaoJanela }}</span>
      </div>

      <n-empty v-if="serie.total === 0" description="Nenhuma visita neste período" size="small" />
      <template v-else>
        <!-- Gráfico: uma linha por origem, cor fixa por origem (a mesma em
             todo gráfico e nas duas tabelas), legenda em cima. notMerge:
             sem ele o ECharts FUNDE a opção nova na antiga e as linhas de
             origens que saíram da janela ficam no gráfico até fechar o modal
             — era o "gráfico não atualiza" ao trocar o período. -->
        <v-chart class="grafico" :option="chartOption" :update-options="{ notMerge: true }" autoresize />

        <!-- Tabela por origem na janela: quantas visitas cada canal trouxe. -->
        <h3 class="serie-titulo">Por origem</h3>
        <n-table size="small" :single-line="false" class="serie-tabela">
          <thead>
            <tr><th>Origem</th><th class="num">Visitas</th><th class="num">%</th></tr>
          </thead>
          <tbody>
            <tr v-for="o in origensPresentes" :key="o">
              <td><span class="origem-cor" :style="{ background: corDe(o) }" />{{ rotulo(o) }}</td>
              <td class="num">{{ totalDe(o) }}</td>
              <td class="num">{{ pct(totalDe(o)) }}</td>
            </tr>
            <tr class="linha-total">
              <td>Total</td>
              <td class="num">{{ serie.total }}</td>
              <td class="num">100%</td>
            </tr>
          </tbody>
        </n-table>

        <!-- Tabela por dia — ou por hora, na janela de um dia — (mais
             recente primeiro): total e cada origem. -->
        <h3 class="serie-titulo">{{ porHora ? 'Por hora' : 'Por dia' }}</h3>
        <div class="serie-tabela-rolagem">
          <n-table size="small" :single-line="false" class="serie-tabela">
            <thead>
              <tr>
                <th>{{ porHora ? 'Hora' : 'Dia' }}</th>
                <th class="num">Total</th>
                <th v-for="o in origensPresentes" :key="o" class="num">
                  <span class="origem-cor" :style="{ background: corDe(o) }" />{{ rotulo(o) }}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="d in pontosComVisita" :key="d.chave">
                <td>{{ d.rotulo }}</td>
                <td class="num"><strong>{{ d.total }}</strong></td>
                <td v-for="o in origensPresentes" :key="o" class="num" :class="{ zero: !d.origens[o] }">{{ d.origens[o] ?? 0 }}</td>
              </tr>
            </tbody>
          </n-table>
        </div>
        <p v-if="pontosSemVisita > 0" class="serie-nota">
          {{ pontosSemVisita }}
          {{ porHora
            ? (pontosSemVisita === 1 ? 'hora sem visita não aparece' : 'horas sem visita não aparecem')
            : (pontosSemVisita === 1 ? 'dia sem visita não aparece' : 'dias sem visita não aparecem') }}
          na tabela (aparecem no gráfico, em zero).
        </p>
      </template>
    </template>
    <n-empty v-else-if="!carregando" description="Não foi possível carregar as visitas" size="small" />
  </n-modal>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue'
import { api } from '../utils/api'
import { useBackButtonClose } from '../utils/backButtonClose'
import { inicioDoDia } from '../utils/dia'

import { use } from 'echarts/core'
import { LineChart } from 'echarts/charts'
import { GridComponent, TooltipComponent, LegendComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import VChart from 'vue-echarts'
import type { EChartsOption } from 'echarts'

use([LineChart, GridComponent, TooltipComponent, LegendComponent, CanvasRenderer])

const props = defineProps<{ tipo: 'usuario' | 'grupo'; slug: string }>()

// ── A linha (botão) ────────────────────────────────────────────────────────
interface Resumo { periodo_dias: number; total: number; por_origem: { origem: string; total: number }[] }
const resumo = ref<Resumo | null>(null)

async function carregar() {
  if (!props.slug) { resumo.value = null; return }
  try {
    const r = await api.get(`/auth/vitrines/${props.tipo}/${encodeURIComponent(props.slug)}/visitas?dias=30`)
    resumo.value = r.ok ? ((await r.json()) as Resumo) : null
  } catch { resumo.value = null }
}

onMounted(carregar)
watch(() => props.slug, carregar)

// ── Origens: rótulo e cor fixos ────────────────────────────────────────────
// Ordem fixa: a cor segue a origem, nunca a posição — trocar a janela não
// repinta as linhas que ficaram. Paleta validada para o fundo escuro do app
// (daltonismo e contraste); "outro" é o balde neutro, em cinza.
const ORIGENS: { origem: string; rotulo: string; cor: string }[] = [
  { origem: 'facebook', rotulo: 'Facebook', cor: '#3987e5' },
  { origem: 'instagram', rotulo: 'Instagram', cor: '#d95926' },
  { origem: 'telegram', rotulo: 'Telegram', cor: '#199e70' },
  { origem: 'google', rotulo: 'Google', cor: '#c98500' },
  { origem: 'tiktok', rotulo: 'TikTok', cor: '#d55181' },
  { origem: 'whatsapp', rotulo: 'WhatsApp', cor: '#008300' },
  { origem: 'interno', rotulo: 'pelo app', cor: '#9085e9' },
  { origem: 'direto', rotulo: 'link direto', cor: '#e66767' },
  { origem: 'outro', rotulo: 'outros', cor: '#9a9a92' },
]
const POR_ORIGEM = new Map(ORIGENS.map((o) => [o.origem, o]))
const rotulo = (o: string) => POR_ORIGEM.get(o)?.rotulo ?? o
const corDe = (o: string) => POR_ORIGEM.get(o)?.cor ?? '#9a9a92'

// ── Detalhe (modal) ────────────────────────────────────────────────────────
interface Ponto { total: number; origens: Record<string, number> }
interface Serie {
  desde: string
  ate: string
  // 'hora' quando a janela é de um dia só: aí vem `por_hora`, da 0h até a
  // hora de agora (ou 23h num dia passado), e o gráfico desenha ela.
  granularidade: 'dia' | 'hora'
  total: number
  por_origem: { origem: string; total: number }[]
  por_dia: ({ dia: string } & Ponto)[]
  por_hora?: ({ hora: string } & Ponto)[]
}
const aberto = ref(false)
// Botão voltar do celular (Android / gesto) fecha o modal em vez de sair da
// vitrine — mesmo helper dos outros modais do app.
useBackButtonClose(aberto)
const carregando = ref(false)
const serie = ref<Serie | null>(null)

function abrir() {
  aberto.value = true
  void carregarSerie()
}

// Filtro de período: mesma lógica de Minhas finanças (GastosResumo) —
// presets rápidos + dois seletores simples (Início / Fim). Padrão: 30 dias.
// "Hoje" (1 dia) é a janela hora a hora.
type Preset = '1' | '7' | '30' | 'all' | 'custom'
const preset = ref<Preset>('30')
const _fim30 = new Date(); _fim30.setHours(0, 0, 0, 0)
const _ini30 = new Date(); _ini30.setHours(0, 0, 0, 0); _ini30.setDate(_ini30.getDate() - 29)
const fromDate = ref<number | null>(_ini30.getTime())
const toDate = ref<number | null>(_fim30.getTime())

function applyPreset(p: 1 | 7 | 30 | 'all') {
  if (p === 'all') {
    preset.value = 'all'
    fromDate.value = null
    toDate.value = null
  } else {
    preset.value = String(p) as Preset
    const end = new Date(); end.setHours(0, 0, 0, 0)
    const start = new Date(); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - (p - 1))
    fromDate.value = start.getTime()
    toDate.value = end.getTime()
  }
  void carregarSerie()
}

function onDateChange() {
  fromDate.value = inicioDoDia(fromDate.value)
  toDate.value = inicioDoDia(toDate.value)
  preset.value = (fromDate.value || toDate.value) ? 'custom' : 'all'
  void carregarSerie()
}

// `desde`/`ate` vão como instantes exatos (ms): o início do dia de Início e
// o fim do dia de Fim — o servidor não precisa adivinhar fuso.
// Cada pedido leva um número; só a resposta do ÚLTIMO pedido entra na tela.
// Sem isso, tocar "7 dias" e logo "Tudo" podia terminar mostrando a
// resposta de 7 dias (a mais lenta chegava por último).
const DIA_MS = 24 * 3600_000
let pedidoAtual = 0
async function carregarSerie() {
  if (!props.slug) return
  const meuPedido = ++pedidoAtual
  carregando.value = true
  try {
    const params = new URLSearchParams()
    if (fromDate.value) params.set('desde', String(fromDate.value))
    if (toDate.value) params.set('ate', String(toDate.value + DIA_MS - 1))
    const q = params.toString()
    const r = await api.get(`/auth/vitrines/${props.tipo}/${encodeURIComponent(props.slug)}/visitas/serie${q ? `?${q}` : ''}`)
    const dados = r.ok ? ((await r.json()) as Serie) : null
    if (meuPedido !== pedidoAtual) return
    serie.value = dados
  } catch { if (meuPedido === pedidoAtual) serie.value = null }
  finally { if (meuPedido === pedidoAtual) carregando.value = false }
}

/** "AAAA-MM-DD" → "dd/mm/aa". */
function fmtDia(dia: string): string {
  const [y, m, d] = dia.split('-')
  return `${d}/${m}/${y.slice(2)}`
}
function fmtDiaCurto(dia: string): string {
  const [, m, d] = dia.split('-')
  return `${d}/${m}`
}
/** "AAAA-MM-DDTHH" → "08h". */
function fmtHora(hora: string): string {
  return `${hora.slice(11, 13)}h`
}
/** "AAAA-MM-DDTHH" → "08h–09h" (a faixa que a barra da hora cobre). */
function fmtFaixaHora(hora: string): string {
  const h = Number(hora.slice(11, 13))
  return `${String(h).padStart(2, '0')}h–${String((h + 1) % 24).padStart(2, '0')}h`
}

const porHora = computed(() => serie.value?.granularidade === 'hora' && !!serie.value.por_hora)

// Os pontos do gráfico e da tabela, já com rótulo: horas na janela de um
// dia, dias nas demais. `chave` é única na lista; `curto` vai no eixo X.
interface PontoRotulado extends Ponto { chave: string; rotulo: string; curto: string }
const pontos = computed<PontoRotulado[]>(() => {
  if (!serie.value) return []
  if (porHora.value) {
    return (serie.value.por_hora ?? []).map((h) => ({ ...h, chave: h.hora, rotulo: fmtFaixaHora(h.hora), curto: fmtHora(h.hora) }))
  }
  return serie.value.por_dia.map((d) => ({ ...d, chave: d.dia, rotulo: fmtDia(d.dia), curto: fmtDiaCurto(d.dia) }))
})

const descricaoJanela = computed(() => {
  if (!serie.value) return ''
  const dias = serie.value.por_dia
  if (dias.length === 0) return ''
  if (preset.value === '1') return 'hoje'
  if (preset.value === '7' || preset.value === '30') return `nos últimos ${preset.value} dias`
  const a = fmtDia(dias[0].dia)
  const b = fmtDia(dias[dias.length - 1].dia)
  return a === b ? `em ${a}` : `de ${a} a ${b}`
})

// Origens que apareceram na janela, na ordem fixa da paleta.
const origensPresentes = computed(() => {
  const presentes = new Set((serie.value?.por_origem ?? []).map((o) => o.origem))
  const conhecidas = ORIGENS.map((o) => o.origem).filter((o) => presentes.has(o))
  const outras = [...presentes].filter((o) => !POR_ORIGEM.has(o)).sort()
  return [...conhecidas, ...outras]
})
const totalDe = (o: string) => serie.value?.por_origem.find((x) => x.origem === o)?.total ?? 0
function pct(n: number): string {
  const t = serie.value?.total ?? 0
  return t ? `${Math.round((n / t) * 100)}%` : '0%'
}
const pontosComVisita = computed(() => [...pontos.value].filter((d) => d.total > 0).reverse())
const pontosSemVisita = computed(() => pontos.value.filter((d) => d.total === 0).length)

// ── Opção do ECharts (mesma montagem do gráfico do Risco ZARC) ─────────────
const chartOption = computed<EChartsOption>(() => {
  const dias = pontos.value
  const origens = origensPresentes.value
  const axis = 'rgba(255,255,255,0.55)'
  const split = 'rgba(255,255,255,0.08)'
  // Com muitos pontos, um rótulo a cada tantos para não amontoar.
  const passo = Math.max(1, Math.ceil(dias.length / 8))

  return {
    backgroundColor: 'transparent',
    color: origens.map(corDe),
    legend: {
      top: 0,
      textStyle: { color: axis, fontSize: 11 },
      data: origens.map(rotulo),
    },
    grid: { left: 40, right: 16, top: origens.length > 4 ? 56 : 40, bottom: 32 },
    tooltip: {
      trigger: 'axis',
      formatter: (params: any) => {
        const arr = Array.isArray(params) ? params : [params]
        if (arr.length === 0) return ''
        const idx = arr[0].dataIndex
        const head = dias[idx] ? dias[idx].rotulo : ''
        const lines = arr
          .filter((p: any) => Number(p.value) > 0)
          .map((p: any) => `${p.marker} ${p.seriesName}: ${p.value}`)
        return [head, ...(lines.length ? lines : ['sem visitas'])].join('<br/>')
      },
    },
    xAxis: {
      type: 'category',
      data: dias.map((d) => d.curto),
      boundaryGap: false,
      axisLabel: {
        color: axis,
        interval: passo - 1,
      },
      axisLine: { lineStyle: { color: split } },
      axisTick: { show: false },
    },
    yAxis: {
      type: 'value',
      minInterval: 1,
      axisLabel: { color: axis },
      splitLine: { lineStyle: { color: split } },
    },
    series: origens.map((o) => ({
      name: rotulo(o),
      type: 'line',
      data: dias.map((d) => d.origens[o] ?? 0),
      smooth: false,
      symbol: 'circle',
      symbolSize: dias.length > 45 ? 4 : 6,
      lineStyle: { width: 2 },
    })),
  }
})
</script>

<style scoped lang="sass">
// O botão herda o azul quaternário do Compartilhar; só encosta à esquerda.
.visitas-linha
  margin: 0
  min-width: 0

// ── Filtro (mesmas classes e medidas de GastosResumo) ──
.gastos-filtro
  display: flex
  flex-direction: column
  gap: 8px
  margin: 0 0 16px

.filtro-presets
  display: flex
  gap: 8px
  justify-content: space-around
  margin: 4px 0 10px

.filtro-datas
  display: flex
  align-items: center
  gap: 8px

.filtro-sep
  opacity: 0.5
  flex-shrink: 0

.serie-total
  text-align: center
  font-size: 0.95rem
  color: rgba(255, 255, 255, 0.8)
  margin-bottom: 6px
  strong
    font-size: 1.35rem
    margin-right: 4px
    color: rgba(255, 255, 255, 0.95)

.serie-periodo
  display: block
  font-size: 0.7rem
  text-transform: uppercase
  letter-spacing: 0.04em
  opacity: 0.5

.grafico
  width: 100%
  height: 260px

.serie-titulo
  font-size: 0.95rem
  font-weight: 600
  margin: 18px 0 8px
  opacity: 0.9

.serie-tabela
  :deep(th), :deep(td)
    white-space: nowrap
  .num
    text-align: right
    font-variant-numeric: tabular-nums
  .zero
    opacity: 0.35
  .linha-total td
    font-weight: 600

// Tabela por dia pode ter muitas colunas (uma por origem): rola na horizontal.
.serie-tabela-rolagem
  overflow-x: auto

.origem-cor
  display: inline-block
  width: 10px
  height: 10px
  border-radius: 50%
  margin-right: 6px
  vertical-align: middle

.serie-nota
  font-size: 0.75rem
  color: rgba(255, 255, 255, 0.5)
  margin: 8px 0 0
</style>
