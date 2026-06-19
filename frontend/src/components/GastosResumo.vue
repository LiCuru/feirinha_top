<template>
    <div class="container gastos-resumo">
        <h1 class="titulo">Meus gastos</h1>

        <n-spin v-if="loading" style="display: block; margin: 40px auto;" />

        <template v-else>
            <n-empty
                v-if="!data || data.por_processo.length === 0"
                description="Você ainda não registrou nenhum gasto. Abra um plantio, colheita ou processamento e use o botão “+ gasto”."
                style="margin-top: 40px;"
            />

            <template v-else>
                <div class="resumo-total">
                    <span>Total geral</span>
                    <strong>{{ brl(data.total_geral) }}</strong>
                </div>

                <!-- Por espécie -->
                <h2 class="secao-titulo">Por espécie</h2>
                <div class="especie-list">
                    <div v-for="e in data.por_especie" :key="e.especie_id ?? 'sem'" class="especie-row">
                        <div class="especie-bar-track">
                            <div class="especie-bar-fill" :style="{ width: pct(e.total) + '%' }" />
                        </div>
                        <div class="especie-line">
                            <span class="especie-nome">{{ e.especie_nome || 'Sem espécie' }}</span>
                            <span class="especie-meta">
                                <span class="especie-count">{{ e.count }} {{ e.count === 1 ? 'gasto' : 'gastos' }}</span>
                                <span class="especie-total">{{ brl(e.total) }}</span>
                            </span>
                        </div>
                    </div>
                </div>

                <!-- Por processo -->
                <h2 class="secao-titulo">Por processo</h2>
                <n-collapse>
                    <n-collapse-item v-for="p in data.por_processo" :key="p.tipo + ':' + p.alvo_id" :name="p.tipo + ':' + p.alvo_id">
                        <template #header>
                            <div class="proc-header">
                                <span class="proc-badge" :class="'proc-' + p.tipo">{{ rotuloTipo(p.tipo) }}</span>
                                <span class="proc-rotulo">{{ p.rotulo }}</span>
                                <span v-if="p.especie_nome" class="proc-especie">{{ p.especie_nome }}</span>
                                <span v-if="p.data" class="proc-data">{{ fmtDate(p.data) }}</span>
                            </div>
                        </template>
                        <template #header-extra>
                            <strong class="proc-total">{{ brl(p.total) }}</strong>
                        </template>
                        <div class="proc-itens">
                            <div v-for="it in p.itens" :key="it.id" class="proc-item">
                                <div class="proc-item-main">
                                    <span class="proc-item-nome">{{ it.nome }}</span>
                                    <span v-if="it.data_gasto" class="proc-item-data">{{ fmtDate(it.data_gasto) }}</span>
                                    <span class="proc-item-valor">{{ brl(it.valor) }}</span>
                                </div>
                                <div v-if="it.descricao" class="proc-item-descricao">{{ it.descricao }}</div>
                            </div>
                        </div>
                    </n-collapse-item>
                </n-collapse>
            </template>
        </template>
    </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { api } from '../utils/api'

interface GastoItem { id: string; nome: string; valor: number; descricao: string | null; data_gasto: string | null }
interface PorEspecie { especie_id: string | null; especie_nome: string | null; total: number; count: number }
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
interface Resumo { total_geral: number; por_especie: PorEspecie[]; por_processo: PorProcesso[] }

const loading = ref(true)
const data = ref<Resumo | null>(null)

const brlFmt = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
function brl(n: number): string { return brlFmt.format(Number(n) || 0) }
function fmtDate(d: string): string {
    return new Date(d).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' })
}
function rotuloTipo(t: string): string {
    return { plantio: 'Plantio', colheita: 'Colheita', processamento: 'Processamento', planta: 'Planta' }[t] ?? t
}

// Widest species total → 100% reference for the inline bars.
const maxEspecie = computed(() => Math.max(1, ...(data.value?.por_especie ?? []).map((e) => e.total)))
function pct(v: number): number {
    return Math.max(2, Math.round((v / maxEspecie.value) * 100))
}

async function load() {
    loading.value = true
    try {
        const res = await api.get('/auth/gastos/resumo')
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
    max-width: 760px;
    margin: 0 auto;
    padding-bottom: 40px;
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
    color: #63e2b7;
    font-variant-numeric: tabular-nums;
}
.secao-titulo {
    font-size: 1.05rem;
    font-weight: 600;
    margin: 22px 0 12px;
    opacity: 0.9;
}
.especie-list {
    display: flex;
    flex-direction: column;
    gap: 12px;
}
.especie-row {
    display: flex;
    flex-direction: column;
    gap: 4px;
}
.especie-bar-track {
    height: 8px;
    border-radius: 4px;
    background: rgba(255, 255, 255, 0.06);
    overflow: hidden;
}
.especie-bar-fill {
    height: 100%;
    border-radius: 4px;
    background: linear-gradient(90deg, #36ad6a, #63e2b7);
    transition: width 0.3s ease;
}
.especie-line {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
}
.especie-nome {
    font-style: italic;
    opacity: 0.92;
}
.especie-meta {
    display: flex;
    align-items: baseline;
    gap: 12px;
}
.especie-count {
    font-size: 0.8em;
    opacity: 0.6;
}
.especie-total {
    font-variant-numeric: tabular-nums;
    color: #63e2b7;
}
.proc-header {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
}
.proc-badge {
    font-size: 0.72em;
    padding: 1px 7px;
    border-radius: 10px;
    background: rgba(255, 255, 255, 0.1);
    white-space: nowrap;
}
.proc-plantio { background: rgba(54, 173, 106, 0.25); }
.proc-colheita { background: rgba(230, 126, 34, 0.25); }
.proc-processamento { background: rgba(91, 141, 239, 0.25); }
.proc-rotulo { font-weight: 600; }
.proc-especie { font-style: italic; opacity: 0.75; font-size: 0.88em; }
.proc-data { opacity: 0.55; font-size: 0.82em; }
.proc-total {
    color: #63e2b7;
    font-variant-numeric: tabular-nums;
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
    align-items: center;
    gap: 8px;
}
.proc-item-nome { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.proc-item-data { font-size: 0.8em; opacity: 0.6; }
.proc-item-valor { font-variant-numeric: tabular-nums; color: #63e2b7; }
.proc-item-descricao { margin-top: 4px; font-size: 0.86em; opacity: 0.78; white-space: pre-wrap; }

/* Mobile tuning (matches the app's 640px breakpoint). */
@media (max-width: 640px) {
    .gastos-resumo { padding-bottom: 24px; }

    .resumo-total { padding: 12px 14px; margin-bottom: 18px; }
    .resumo-total strong { font-size: 1.2rem; }
    .secao-titulo { font-size: 1rem; margin: 18px 0 10px; }

    /* Species row: scientific names are long — stack the name above the
       count + total instead of squeezing them onto one line. */
    .especie-line { flex-direction: column; align-items: stretch; gap: 2px; }
    .especie-nome { white-space: normal; }
    .especie-meta { justify-content: space-between; }

    /* Collapse header chips wrap tighter; the total (header-extra) stays put. */
    .proc-header { gap: 4px 6px; }

    /* Line items: full-width name on top, data + valor below with valor right. */
    .proc-item-main { flex-wrap: wrap; gap: 2px 8px; }
    .proc-item-nome { flex: 1 1 100%; white-space: normal; overflow: visible; }
    .proc-item-valor { margin-left: auto; }
}
</style>
