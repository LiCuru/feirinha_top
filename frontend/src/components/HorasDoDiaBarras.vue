<template>
    <!--
      Horas trabalhadas por dia (2026-10-23): uma barra por data, lado a lado.
      Cada barra é o dia inteiro — meia-noite em cima, meia-noite embaixo — e
      os trechos preenchidos são os horários em que a pessoa trabalhou
      (hora_inicio → hora_fim do registro). Dia sem trabalho = barra vazia.
      Registro sem horário (só a duração) não tem onde ser desenhado: conta no
      total do dia e ganha um ponto embaixo da barra.
    -->
    <div class="hdb" data-test="horas-barras">
        <div class="hdb-topo">
            <span class="hdb-titulo">⏱ Horas trabalhadas por dia</span>
            <span class="hdb-total">{{ fmtHoras(totalPeriodo) }}</span>
        </div>
        <div v-if="cortado" class="hdb-aviso">mostrando os últimos {{ MAX_DIAS }} dias do período</div>

        <n-spin v-if="carregando" size="small" style="display: block; margin: 24px auto;" />
        <template v-else>
            <div class="hdb-grafico">
                <!-- Régua das horas: 0h em cima, 24h embaixo. -->
                <div class="hdb-eixo" aria-hidden="true">
                    <span v-for="h in MARCAS" :key="h" :style="{ top: (h / 24) * 100 + '%' }">{{ h }}h</span>
                </div>
                <div ref="rolagem" class="hdb-rolagem">
                    <div class="hdb-colunas">
                        <button
                            v-for="d in dias"
                            :key="d.iso"
                            type="button"
                            class="hdb-coluna"
                            :class="{ ativo: diaAberto === d.iso, hoje: d.iso === hojeIso }"
                            :title="`${d.rotulo} · ${fmtHoras(d.total)}`"
                            data-test="horas-barra-dia"
                            @click="diaAberto = diaAberto === d.iso ? null : d.iso"
                        >
                            <span class="hdb-barra">
                                <span v-for="h in MARCAS.slice(1, -1)" :key="h" class="hdb-guia" :style="{ top: (h / 24) * 100 + '%' }" />
                                <span
                                    v-for="t in d.trechos"
                                    :key="t.id"
                                    class="hdb-trecho"
                                    :style="{ top: (t.ini / 1440) * 100 + '%', height: ((t.fim - t.ini) / 1440) * 100 + '%' }"
                                    data-test="horas-trecho"
                                />
                            </span>
                            <span class="hdb-dia">{{ d.diaMes }}</span>
                            <span class="hdb-semana">{{ d.semana }}</span>
                            <span class="hdb-ponto" :class="{ visivel: d.semHorario > 0 }" />
                        </button>
                    </div>
                </div>
            </div>

            <div v-if="totalSemHorario > 0 && !diaAberto" class="hdb-nota">
                • {{ fmtHoras(totalSemHorario) }} sem horário — ficam fora da barra. Edite o registro e informe início e fim para ver quando foi.
            </div>

            <!-- Detalhe do dia tocado: cada registro, com horário e card. -->
            <div v-if="detalhe" class="hdb-detalhe" data-test="horas-barras-detalhe">
                <div class="hdb-detalhe-topo">
                    <strong>{{ detalhe.rotulo }}</strong>
                    <span>{{ fmtHoras(detalhe.total) }}</span>
                </div>
                <div v-if="!detalhe.registros.length" class="hdb-vazio">Nenhuma hora registrada neste dia.</div>
                <div v-for="r in detalhe.registros" :key="r.id" class="hdb-reg">
                    <span class="hdb-reg-hora">{{ r.hora_inicio && r.hora_fim ? `${r.hora_inicio}–${r.hora_fim}` : 'sem horário' }}</span>
                    <span class="hdb-reg-card">{{ r.card }}<template v-if="r.nota"> · {{ r.nota }}</template></span>
                    <span class="hdb-reg-dur">{{ fmtHoras(r.horas) }}</span>
                </div>
            </div>
        </template>
    </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, nextTick } from 'vue'
import { NSpin } from 'naive-ui'
import { api } from '../utils/api'

const props = defineProps<{
    /** Início e fim do filtro de período (ms do dia local); null = em aberto. */
    de: number | null
    ate: number | null
    /** Muda quando a tela recarrega (horas salvas/apagadas) — busca de novo. */
    versao?: number
}>()

interface RegistroHoras {
    id: string
    horas: number
    nota: string | null
    dia: string
    hora_inicio: string | null
    hora_fim: string | null
    card: string
}

// O endpoint aceita até 62 dias; "Tudo" (sem datas) vira os últimos 30.
const MAX_DIAS = 62
const MARCAS = [0, 6, 12, 18, 24]
const SEMANA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']

const carregando = ref(false)
const registros = ref<RegistroHoras[]>([])
const diaAberto = ref<string | null>(null)
const rolagem = ref<HTMLElement | null>(null)

function hoje(): number { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime() }
function iso(ms: number): string {
    const d = new Date(ms)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
function somaDias(ms: number, n: number): number { const d = new Date(ms); d.setDate(d.getDate() + n); return d.getTime() }
function minutos(hhmm: string | null): number | null {
    if (!hhmm) return null
    const [h = 0, m = 0] = hhmm.split(':').map(Number)
    return h * 60 + m
}
function fmtHoras(h: number): string {
    const total = Math.round(h * 60)
    const hh = Math.floor(total / 60)
    const mm = total % 60
    return mm ? `${hh}h${String(mm).padStart(2, '0')}` : `${hh}h`
}

const hojeIso = iso(hoje())

/** Janela efetiva: o filtro, limitado a MAX_DIAS contando do fim. */
const janela = computed(() => {
    const ate = props.ate ?? hoje()
    let de = props.de ?? somaDias(ate, -29)
    let cortado = false
    if (de > ate) de = ate
    const minimo = somaDias(ate, -(MAX_DIAS - 1))
    if (de < minimo) { de = minimo; cortado = true }
    return { de, ate, cortado }
})
const cortado = computed(() => janela.value.cortado)

const dias = computed(() => {
    const porDia = new Map<string, RegistroHoras[]>()
    for (const r of registros.value) {
        const l = porDia.get(r.dia) ?? []
        l.push(r)
        porDia.set(r.dia, l)
    }
    const out = []
    for (let ms = janela.value.de; ms <= janela.value.ate; ms = somaDias(ms, 1)) {
        const d = new Date(ms)
        const chave = iso(ms)
        const regs = porDia.get(chave) ?? []
        const trechos = regs
            .map((r) => ({ id: r.id, ini: minutos(r.hora_inicio), fim: minutos(r.hora_fim) }))
            .filter((t): t is { id: string; ini: number; fim: number } => t.ini != null && t.fim != null)
        out.push({
            iso: chave,
            diaMes: String(d.getDate()),
            semana: SEMANA[d.getDay()],
            rotulo: d.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' }),
            registros: regs,
            trechos,
            total: regs.reduce((t, r) => t + r.horas, 0),
            semHorario: regs.filter((r) => !r.hora_inicio || !r.hora_fim).reduce((t, r) => t + r.horas, 0),
        })
    }
    return out
})
const totalPeriodo = computed(() => dias.value.reduce((t, d) => t + d.total, 0))
const totalSemHorario = computed(() => dias.value.reduce((t, d) => t + d.semHorario, 0))
const detalhe = computed(() => dias.value.find((d) => d.iso === diaAberto.value) ?? null)

async function carregar() {
    carregando.value = true
    try {
        const { de, ate } = janela.value
        const res = await api.get(`/auth/gastos/horas/periodo?de=${iso(de)}&ate=${iso(ate)}`)
        registros.value = res.ok ? await res.json() : []
    } catch {
        registros.value = []
    } finally {
        carregando.value = false
    }
    if (diaAberto.value && !dias.value.some((d) => d.iso === diaAberto.value)) diaAberto.value = null
    // Os dias mais recentes ficam à direita: começa rolado até o fim.
    await nextTick()
    if (rolagem.value) rolagem.value.scrollLeft = rolagem.value.scrollWidth
}

watch(() => [janela.value.de, janela.value.ate, props.versao], carregar, { immediate: true })
</script>

<style scoped>
.hdb {
    margin: 14px 0 18px;
    padding: 12px 12px 10px;
    border: 1px solid rgba(255, 255, 255, 0.09);
    border-radius: 10px;
    background: rgba(255, 255, 255, 0.02);
}
.hdb-topo {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 8px;
}
.hdb-titulo { font-weight: 600; font-size: 0.95rem; }
.hdb-total { font-variant-numeric: tabular-nums; color: #63e2b7; font-weight: 600; }
.hdb-aviso { font-size: 0.78rem; opacity: 0.6; margin-top: 2px; }

.hdb-grafico {
    display: flex;
    gap: 6px;
    margin-top: 10px;
}
/* A régua tem a altura da barra (não da coluna inteira com os rótulos). */
.hdb-eixo {
    position: relative;
    flex: 0 0 26px;
    height: 168px;
    font-size: 0.68rem;
    opacity: 0.55;
    font-variant-numeric: tabular-nums;
}
.hdb-eixo span {
    position: absolute;
    right: 0;
    transform: translateY(-50%);
    line-height: 1;
}
.hdb-rolagem {
    flex: 1;
    min-width: 0;
    overflow-x: auto;
    overscroll-behavior-x: contain;
    scrollbar-width: thin;
    padding-bottom: 2px;
}
.hdb-colunas {
    display: flex;
    gap: 3px;
    min-width: 100%;
}
.hdb-coluna {
    flex: 1 0 14px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    cursor: pointer;
}
.hdb-barra {
    position: relative;
    width: 100%;
    max-width: 28px;
    height: 168px;
    border-radius: 4px;
    background: rgba(255, 255, 255, 0.06);
    overflow: hidden;
}
.hdb-coluna.ativo .hdb-barra { outline: 2px solid #70c0e8; outline-offset: 1px; }
.hdb-guia {
    position: absolute;
    left: 0;
    right: 0;
    height: 1px;
    background: rgba(255, 255, 255, 0.07);
}
.hdb-trecho {
    position: absolute;
    left: 0;
    right: 0;
    min-height: 2px;
    background: #63e2b7;
    opacity: 0.85;
}
.hdb-dia { font-size: 0.7rem; font-variant-numeric: tabular-nums; line-height: 1.1; margin-top: 2px; }
.hdb-semana { font-size: 0.62rem; opacity: 0.5; line-height: 1; }
.hdb-coluna.hoje .hdb-dia { color: #70c0e8; font-weight: 700; }
.hdb-ponto {
    width: 4px;
    height: 4px;
    border-radius: 50%;
    background: transparent;
}
.hdb-ponto.visivel { background: #f2c97d; }

.hdb-nota { font-size: 0.78rem; opacity: 0.7; margin-top: 8px; }
.hdb-nota::first-letter { color: #f2c97d; }

.hdb-detalhe {
    margin-top: 10px;
    padding-top: 8px;
    border-top: 1px solid rgba(255, 255, 255, 0.08);
    font-size: 0.85rem;
}
.hdb-detalhe-topo {
    display: flex;
    justify-content: space-between;
    margin-bottom: 4px;
    text-transform: capitalize;
}
.hdb-vazio { opacity: 0.6; }
.hdb-reg {
    display: flex;
    gap: 8px;
    align-items: baseline;
    padding: 3px 0;
}
.hdb-reg-hora { flex: 0 0 auto; font-variant-numeric: tabular-nums; color: #63e2b7; min-width: 86px; }
.hdb-reg-card { flex: 1; min-width: 0; overflow-wrap: anywhere; opacity: 0.85; }
.hdb-reg-dur { flex: 0 0 auto; font-variant-numeric: tabular-nums; }
</style>
