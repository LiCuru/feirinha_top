<template>
    <div class="gastos-resumo">
        <h1 class="titulo">Minhas finanças</h1>

        <!-- Filtro de período: presets rápidos + intervalo personalizado.
             Fica SEMPRE montado (fora do v-if de loading) — senão o date-picker
             desmonta no meio de uma seleção de intervalo, perdendo a 1ª data. -->
        <div class="gastos-filtro">
            <div class="filtro-presets">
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

        <n-spin v-if="loading" style="display: block; margin: 40px auto;" />

        <template v-else>
            <n-empty
                v-if="!data || data.por_especie.length === 0"
                :description="preset === 'all'
                    ? 'Você ainda não registrou nenhum gasto. Abra um plantio, colheita ou processamento e use o botão “+ gasto”.'
                    : 'Nenhum gasto neste período.'"
                style="margin-top: 30px;"
            />

            <template v-else>
                <div class="resumo-total">
                    <span class="resumo-col">
                        <span class="resumo-cap">Gastos{{ preset === 'all' ? '' : ' (período)' }}</span>
                        <strong class="val-gasto">{{ brl(data.total_geral) }}</strong>
                    </span>
                    <span class="resumo-col resumo-col-right">
                        <span class="resumo-cap">Ganhos{{ preset === 'all' ? '' : ' (período)' }}</span>
                        <strong class="val-earn">{{ brl(data.total_earned) }}</strong>
                    </span>
                </div>

                <!-- Por espécie — barras (gastos em vermelho, ganhos em verde) + drawers -->
                <div class="especie-list">
                    <div v-for="e in data.por_especie" :key="e.especie_id ?? 'sem'" class="especie-row">
                        <!-- Nome popular como título, científico como subtítulo abaixo -->
                        <div class="especie-nome">
                            <div class="especie-titulo">{{ e.especie_nome_popular || e.especie_nome || 'outros produtos' }}</div>
                            <div v-if="e.especie_nome_popular && e.especie_nome" class="especie-sci">{{ e.especie_nome }}</div>
                        </div>

                        <!-- Duas barras empilhadas: gasto (vermelho) sobre ganho (verde) -->
                        <div class="especie-bars">
                            <div class="bar-track"><div class="bar-fill bar-gasto" :style="{ width: pct(e.total) + '%' }" /></div>
                            <div class="bar-track"><div class="bar-fill bar-earn" :style="{ width: pct(e.earned) + '%' }" /></div>
                        </div>

                        <!-- Gasto à esquerda (vermelho), ganho à direita (verde) -->
                        <div class="especie-totais">
                            <span class="val-gasto">{{ brl(e.total) }}</span>
                            <span class="val-earn">{{ brl(e.earned) }}</span>
                        </div>

                        <!-- Processos (gastos) + vendas (ganhos) — grupo colapsável -->
                        <n-collapse v-if="e.processos.length || e.vendas.length" class="especie-processos-wrap">
                            <n-collapse-item :name="'det-' + (e.especie_id ?? 'sem')">
                                <template #header>
                                    <span class="processos-toggle">
                                        Detalhes ({{ e.processos.length }} {{ e.processos.length === 1 ? 'processo' : 'processos' }}<template v-if="e.vendas.length"> · {{ e.vendas.length }} {{ e.vendas.length === 1 ? 'venda' : 'vendas' }}</template>)
                                    </span>
                                </template>
                                <n-collapse class="especie-processos">
                                    <!-- Drawers de gastos -->
                                    <n-collapse-item
                                        v-for="p in e.processos"
                                        :key="p.tipo + ':' + p.alvo_id"
                                        :name="p.tipo + ':' + p.alvo_id"
                                    >
                                        <template #header>
                                            <div class="proc-header">
                                                <span class="proc-badge" :class="'proc-' + p.tipo">{{ rotuloTipo(p.tipo) }}</span>
                                                <span class="proc-rotulo">{{ p.rotulo }}</span>
                                                <span v-if="p.data" class="proc-data">{{ fmtDate(p.data) }}</span>
                                            </div>
                                        </template>
                                        <template #header-extra>
                                            <strong class="proc-total val-gasto">{{ brl(p.total) }}</strong>
                                        </template>
                                        <div class="proc-itens">
                                            <div v-for="it in p.itens" :key="it.id" class="proc-item">
                                                <div class="proc-item-main">
                                                    <span class="proc-item-nome">{{ it.nome }}</span>
                                                    <div class="proc-item-line">
                                                        <span v-if="it.data_gasto" class="proc-item-data">{{ fmtDate(it.data_gasto) }}</span>
                                                        <span class="proc-item-valor val-gasto">{{ brl(it.valor) }}</span>
                                                    </div>
                                                </div>
                                                <div v-if="it.descricao" class="proc-item-descricao">{{ it.descricao }}</div>
                                            </div>
                                        </div>
                                    </n-collapse-item>

                                    <!-- Drawer de vendas (um por produto vendido) -->
                                    <n-collapse-item
                                        v-for="v in e.vendas"
                                        :key="'venda:' + v.produto_id"
                                        :name="'venda:' + v.produto_id"
                                    >
                                        <template #header>
                                            <div class="proc-header">
                                                <span class="proc-badge proc-venda">vendas</span>
                                                <span class="proc-rotulo">{{ v.titulo }}</span>
                                            </div>
                                        </template>
                                        <template #header-extra>
                                            <strong class="proc-total val-earn">{{ brl(v.receita) }}</strong>
                                        </template>
                                        <div class="proc-itens">
                                            <div class="proc-item">
                                                <div class="venda-line"><span>Unidades vendidas</span><span class="val-earn">{{ v.unidades }}</span></div>
                                                <div class="venda-line"><span>Preço médio</span><span class="val-earn">{{ brl(v.receita / v.unidades) }}</span></div>
                                                <div class="venda-line"><span>Total recebido</span><span class="val-earn">{{ brl(v.receita) }}</span></div>
                                            </div>
                                        </div>
                                    </n-collapse-item>
                                </n-collapse>
                            </n-collapse-item>
                        </n-collapse>
                    </div>
                </div>
            </template>
        </template>
    </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { api } from '../utils/api'

interface GastoItem { id: string; nome: string; valor: number; descricao: string | null; data_gasto: string | null }
interface PorProcesso {
    tipo: 'plantio' | 'colheita' | 'processamento' | 'planta'
    alvo_id: string
    especie_id: string | null
    especie_nome: string | null
    data: string | null
    rotulo: string
    total: number
    itens: GastoItem[]
}
interface VendaItem { produto_id: string; titulo: string; unidades: number; receita: number }
interface PorEspecie {
    especie_id: string | null
    especie_nome: string | null
    especie_nome_popular: string | null
    total: number
    count: number
    earned: number
    processos: PorProcesso[]
    vendas: VendaItem[]
}
interface Resumo { total_geral: number; total_earned: number; from: string | null; to: string | null; por_especie: PorEspecie[] }

const loading = ref(true)
const data = ref<Resumo | null>(null)

// Period filter: quick presets ('7' | '30' | 'all') plus two independent single
// date pickers (Início / Fim). Two single pickers sidestep the daterange panel's
// fragile selecting-state machine that collapsed both ends onto one date.
type Preset = '7' | '30' | 'all' | 'custom'
const preset = ref<Preset>('all')
const fromDate = ref<number | null>(null)
const toDate = ref<number | null>(null)

function localISO(ms: number): string {
    const d = new Date(ms)
    const y = d.getFullYear()
    const m = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    return `${y}-${m}-${day}`
}

function applyPreset(p: 7 | 30 | 'all') {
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
    load()
}

// Each single picker emits once per pick — safe to reload immediately.
function onDateChange() {
    preset.value = (fromDate.value || toDate.value) ? 'custom' : 'all'
    load()
}

const brlFmt = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
function brl(n: number): string { return brlFmt.format(Number(n) || 0) }
function fmtDate(d: string): string {
    return new Date(d).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' })
}
function rotuloTipo(t: string): string {
    return { plantio: 'Plantio', colheita: 'Colheita', processamento: 'Processamento', planta: 'Planta' }[t] ?? t
}

// Widest value across BOTH gastos and ganhos → shared 100% reference so the
// red (expenditure) and green (earnings) bars are visually comparable.
const maxValor = computed(() => Math.max(
    1,
    ...(data.value?.por_especie ?? []).flatMap((e) => [e.total, e.earned]),
))
function pct(v: number): number {
    if (v <= 0) return 0
    return Math.max(2, Math.round((v / maxValor.value) * 100))
}

async function load() {
    loading.value = true
    try {
        const params = new URLSearchParams()
        if (fromDate.value) params.set('from', localISO(fromDate.value))
        if (toDate.value) params.set('to', localISO(toDate.value))
        const qs = params.toString()
        const res = await api.get(`/auth/gastos/resumo${qs ? `?${qs}` : ''}`)
        if (res.ok) data.value = await res.json()
    } catch {
        /* silent */
    } finally {
        loading.value = false
    }
}

onMounted(load)
</script>

<style scoped>
.gastos-resumo {
    display: block;
    box-sizing: border-box;
    max-width: 760px;
    margin: 0 auto;
    padding: 0 14px 40px;
    /* Naive's darkTheme only colors its own components; plain HTML here would
       inherit the browser default (black) on the dark page. Set a light base
       so every descendant span/div/heading reads against the dark background. */
    color: rgba(255, 255, 255, 0.9);
}
.titulo {
    color: #fff;
    text-align: center;
    font-weight: bold;
    font-size: 1.3rem;
    margin-top: 2.5rem;
}
.resumo-total {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    padding: 14px 16px;
    background: rgba(99, 226, 183, 0.08);
    border: 1px solid rgba(99, 226, 183, 0.25);
    border-radius: 10px;
    margin-bottom: 24px;
}
.resumo-total strong {
    font-size: 1.4rem;
    font-variant-numeric: tabular-nums;
}
.resumo-col {
    display: flex;
    flex-direction: column;
    gap: 2px;
}
.resumo-col-right {
    align-items: flex-end;
    text-align: right;
}
.resumo-cap {
    font-size: 0.7rem;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    opacity: 0.6;
}
/* Shared semantic colors: expenditures red, earnings green. */
.val-gasto { color: #ff7a7a; font-variant-numeric: tabular-nums; }
.val-earn { color: #63e2b7; font-variant-numeric: tabular-nums; }
.secao-titulo {
    font-size: 1.05rem;
    font-weight: 600;
    margin: 22px 0 12px;
    opacity: 0.9;
}
.gastos-filtro {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin: 8px 0 22px;
}
.filtro-presets {
    display: flex;
    gap: 8px;
    justify-content: space-around;
}
.filtro-datas {
    display: flex;
    align-items: center;
    gap: 8px;
}
.filtro-sep {
    opacity: 0.5;
    flex-shrink: 0;
}
.especie-list {
    display: flex;
    flex-direction: column;
    gap: 20px;
}
.especie-row {
    display: flex;
    flex-direction: column;
    margin-bottom: 20px;
}
/* Processes nested under their species. */
.especie-processos {
    margin-top: 8px;
    padding-left: 10px;
}
/* Drop Naive's default indent on the inner (nested) collapse items. */
.especie-processos-wrap :deep(.n-collapse-item .n-collapse-item) {
    margin-left: 0;
}
.especie-bars {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin: 2px 0 4px;
}
.bar-track {
    height: 8px;
    border-radius: 4px;
    background: rgba(255, 255, 255, 0.06);
    overflow: hidden;
}
.bar-fill {
    height: 100%;
    border-radius: 4px;
    transition: width 0.3s ease;
}
.bar-gasto { background: linear-gradient(90deg, #b34040, #ff7a7a); }
.bar-earn { background: linear-gradient(90deg, #36ad6a, #63e2b7); }
.especie-nome {
    display: flex;
    flex-direction: column;
    gap: 1px;
    word-break: break-word;
}
.especie-titulo {
    font-size: 1.05rem;
    font-weight: 600;
    opacity: 0.95;
}
.especie-sci {
    font-style: italic;
    opacity: 0.62;
}
.especie-totais {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 8px;
}
.processos-toggle {
    font-size: 0.82rem;
    font-weight: 600;
    opacity: 0.85;
}
.proc-header {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 3px;
}
.proc-badge {
    align-self: flex-start;
    font-size: 0.72em;
    padding: 1px 7px;
    border-radius: 10px;
    background: rgba(255, 255, 255, 0.1);
    white-space: nowrap;
}
.proc-plantio { background: rgba(54, 173, 106, 0.25); }
.proc-colheita { background: rgba(230, 126, 34, 0.25); }
.proc-processamento { background: rgba(91, 141, 239, 0.25); }
.proc-venda { background: rgba(99, 226, 183, 0.3); }
.proc-rotulo { font-weight: 600; }
.proc-especie { font-style: italic; opacity: 0.75; font-size: 0.88em; }
.proc-data { opacity: 0.55; font-size: 0.82em; }
.proc-total {
    font-variant-numeric: tabular-nums;
}
.venda-line {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    padding: 1px 0;
}
.proc-itens {
    display: flex;
    flex-direction: column;
    gap: 8px;
}
.proc-item {
    background: rgba(255, 255, 255, 0.04);
    border-radius: 8px;
    padding: 8px 10px;
}
.proc-item-main {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 2px;
}
.proc-item-nome { width: 100%; white-space: normal; word-break: break-word; }
.proc-item-line {
    display: flex;
    align-items: baseline;
    gap: 8px;
    width: 100%;
}
.proc-item-data { font-size: 0.8em; opacity: 0.6; }
.proc-item-valor { font-variant-numeric: tabular-nums; margin-left: auto; }
.proc-item-descricao { margin-top: 4px; font-size: 0.86em; opacity: 0.78; white-space: pre-wrap; }

/* Mobile tuning (matches the app's 640px breakpoint). The row stacking above is
   unconditional; here we only trim spacing/sizes for small screens. */
@media (max-width: 640px) {
    .gastos-resumo { padding-bottom: 24px; }

    .resumo-total { padding: 12px 14px; margin-bottom: 18px; }
    .resumo-total strong { font-size: 1.2rem; }
    .secao-titulo { font-size: 1rem; margin: 18px 0 10px; }
}
</style>
