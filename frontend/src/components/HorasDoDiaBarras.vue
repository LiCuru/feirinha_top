<template>
    <!--
      Horas trabalhadas por dia (2026-10-23): uma barra por data, lado a lado.
      Semana a semana (2026-10-24, pedido da operadora): sete colunas, de
      segunda a domingo, com ‹ › para paginar; abre na semana do fim do filtro.
      Cada barra é o dia inteiro — 0h embaixo (na origem), 24h em cima — e
      os trechos preenchidos são os horários em que a pessoa trabalhou
      (hora_inicio → hora_fim do registro). Dia sem trabalho = barra vazia.
      Registro sem horário (só a duração) não tem onde ser desenhado: conta no
      total do dia e ganha um ponto embaixo da barra.
    -->
    <div class="hdb" data-test="horas-barras">
        <div class="hdb-topo">
            <span class="hdb-titulo">⏱ Horas trabalhadas na semana</span>
            <!-- 2026-10-24: o total é só da semana mostrada — o título diz isso. -->
            <span class="hdb-total" data-test="horas-total-semana">{{ fmtHoras(totalPeriodo) }}</span>
        </div>
        <!-- Card em destaque (2026-10-24): as horas dele ficam acesas, as outras apagadas. -->
        <div v-if="destaque" class="hdb-destaque" data-test="horas-destaque">
            Destacando <strong>{{ destaqueNome }}</strong> · {{ fmtHoras(totalDestaque) }} na semana
            <button type="button" class="hdb-card-link" data-test="horas-destaque-limpar" @click="destaque = null">mostrar todos</button>
        </div>
        <!-- Paginação por semana. -->
        <div class="hdb-semana-nav">
            <button type="button" class="hdb-nav" aria-label="Semana anterior" data-test="semana-anterior" @click="trocarSemana(-1)">‹</button>
            <span class="hdb-semana-rotulo" data-test="semana-rotulo">{{ rotuloSemana }}</span>
            <button type="button" class="hdb-nav" aria-label="Próxima semana" data-test="semana-proxima" @click="trocarSemana(1)">›</button>
            <button v-if="!ehSemanaAtual" type="button" class="hdb-hoje" data-test="semana-atual" @click="irParaHoje">esta semana</button>
        </div>

        <n-spin v-if="carregando" size="small" style="display: block; margin: 24px auto;" />
        <template v-else>
            <!-- 2026-10-27: arrastar o gráfico para o lado troca a semana
                 (para a esquerda = próxima, para a direita = anterior),
                 além dos botões ‹ ›. `data-no-swipe` tira o gesto do motor
                 de arrastar entre abas (utils/swipePager.ts), que captura
                 todo arrasto horizontal da página e engolia o nosso. -->
            <div
                class="hdb-grafico"
                data-no-swipe
                data-test="horas-grafico"
                @touchstart.passive="onToqueInicio"
                @touchmove.passive="onToqueMove"
                @touchend="onToqueFim"
                @touchcancel="onToqueCancel"
                @pointerdown="onPonteiroInicio"
                @pointermove="onPonteiroMove"
                @pointerup="onPonteiroFim"
                @pointercancel="onToqueCancel"
            >
                <!-- Régua das horas: 0h embaixo (origem), 24h em cima. -->
                <div class="hdb-eixo" aria-hidden="true">
                    <span v-for="h in MARCAS" :key="h" :style="{ top: (1 - h / 24) * 100 + '%' }">{{ h }}h</span>
                </div>
                <div ref="rolagemEl" class="hdb-rolagem">
                    <!-- As colunas seguem o dedo e, ao soltar, deslizam para
                         fora enquanto a semana nova entra pelo outro lado. -->
                    <div
                        class="hdb-colunas"
                        :class="{ animando }"
                        :style="{ transform: `translateX(${deslocamento}px)`, opacity: opacidade }"
                        data-test="horas-colunas"
                    >
                        <button
                            v-for="d in dias"
                            :key="d.iso"
                            type="button"
                            class="hdb-coluna"
                            :class="{ ativo: diaAberto === d.iso, hoje: d.iso === hojeIso }"
                            :title="`${d.rotulo} · ${fmtHoras(d.total)}`"
                            data-test="horas-barra-dia"
                            @click="escolherDia(d.iso)"
                        >
                            <span class="hdb-barra">
                                <span v-for="h in MARCAS.slice(1, -1)" :key="h" class="hdb-guia" :style="{ top: (h / 24) * 100 + '%' }" />
                                <span
                                    v-for="t in d.trechos"
                                    :key="t.id"
                                    class="hdb-trecho"
                                    :class="{ destacado: destaque === t.chave, apagado: !!destaque && destaque !== t.chave }"
                                    :title="t.titulo"
                                    :style="{ bottom: (t.ini / 1440) * 100 + '%', height: ((t.fim - t.ini) / 1440) * 100 + '%' }"
                                    data-test="horas-trecho"
                                />
                            </span>
                            <span class="hdb-semana">{{ d.semana }}</span>
                            <span class="hdb-dia">{{ d.diaMes }}</span>
                            <span class="hdb-dia-total">{{ d.total ? fmtHoras(d.total) : '' }}</span>
                            <span class="hdb-ponto" :class="{ visivel: d.semHorario > 0 }" />
                        </button>
                    </div>
                </div>
            </div>

            <!-- D79: no escopo do grupo, quanto cada pessoa trabalhou na semana. -->
            <!-- Tocar numa pessoa deixa só as horas dela no gráfico; tocar de novo volta ao grupo. -->
            <div v-if="porPessoa.length" class="hdb-pessoas" data-test="horas-pessoas">
                <button
                    v-for="p in porPessoa"
                    :key="p.chave"
                    type="button"
                    class="hdb-pessoa"
                    :class="{ ativo: pessoaSelecionada === p.chave, apagado: !!pessoaSelecionada && pessoaSelecionada !== p.chave }"
                    :title="pessoaSelecionada === p.chave ? 'Mostrar todo o grupo' : `Só as horas de ${p.nome}`"
                    data-test="horas-pessoa"
                    @click="alternarPessoa(p.chave)"
                >{{ p.nome }} <strong>{{ fmtHoras(p.total) }}</strong></button>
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
                    <span v-if="r.autor" class="hdb-reg-autor" data-test="horas-reg-autor">{{ nomeAutor(r) }}</span>
                    <!-- 2026-10-24: o nome do card é azul clicável — destaca as horas dele na semana. -->
                    <span class="hdb-reg-card">
                        <button type="button" class="hdb-card-link" :class="{ ativo: destaque === r.card_chave }" data-test="horas-card-link" @click="alternarDestaque(r)">{{ r.card }}</button><template v-if="r.nota"> · {{ r.nota }}</template>
                    </span>
                    <span class="hdb-reg-dur">{{ fmtHoras(r.horas) }}</span>
                    <!-- 2026-10-27: lápis e lixeira iguais aos da lista de horas de
                         Finanças; quem recebe abre o formulário / o modal de confirmação. -->
                    <span v-if="editavel" class="hdb-reg-acoes">
                        <button type="button" class="hdb-icone" title="Editar horas" aria-label="Editar horas" data-test="horas-reg-editar" @click="emit('editar', r)">
                            <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="#FFC107" d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25z M20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z" /></svg>
                        </button>
                        <button type="button" class="hdb-icone hdb-icone-apagar" title="Apagar este registro de horas" aria-label="Apagar este registro de horas" data-test="horas-reg-apagar" @click="emit('apagar', r)">
                            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z" /></svg>
                        </button>
                    </span>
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
    /** Mostra "editar" em cada registro do dia; quem recebe abre o formulário. */
    editavel?: boolean
    /** D79: 'grupo' = as horas de todo o grupo da lente (face do grupo e consulta). */
    escopo?: 'grupo'
}>()
const emit = defineEmits<{
    (e: 'editar', registro: RegistroHoras): void
    (e: 'apagar', registro: RegistroHoras): void
    /** 2026-10-27: o dia tocado no gráfico ("AAAA-MM-DD"), ou null ao destocar — o pai leva para o filtro e para a data das horas novas. */
    (e: 'dia', iso: string | null): void
    /** 2026-11-01: a semana mostrada mudou (‹ ›, hoje ou arrasto) — o filtro do cabeçalho a segue. */
    (e: 'semana', janela: { de: number; ate: number }): void
}>()

interface RegistroHoras {
    id: string
    horas: number
    nota: string | null
    dia: string
    hora_inicio: string | null
    hora_fim: string | null
    card: string
    /** Qual card (pv:/pa:/esp:/atv:id) — o destaque compara por aqui. */
    card_chave?: string
    /** D79: de quem é a hora — só no escopo do grupo (prestação de contas). */
    autor?: { id: string; nome: string | null; username_slug: string | null; avatar_url?: string | null } | null
    /** 2026-10-27: o que o formulário de edição precisa. */
    data_trabalho?: string | null
    especie_id?: string | null
    produto_artesanal_id?: string | null
    produto_venda_id?: string | null
}
export type { RegistroHoras }

const MARCAS = [0, 6, 12, 18, 24]
const SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

const carregando = ref(false)
const registros = ref<RegistroHoras[]>([])
const diaAberto = ref<string | null>(null)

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

/** Segunda-feira da semana de `ms`. */
function segundaDe(ms: number): number {
    const d = new Date(ms); d.setHours(0, 0, 0, 0)
    const recuo = (d.getDay() + 6) % 7
    d.setDate(d.getDate() - recuo)
    return d.getTime()
}
/** Semana mostrada: abre na do fim do filtro (ou de hoje) e pagina de 7 em 7. */
const semanaInicio = ref(segundaDe(props.ate ?? hoje()))
// Filtro de um dia só (Início = Fim): esse dia já abre tocado no gráfico —
// é o caminho de volta de `escolherDia`, que leva o dia tocado ao filtro.
function diaUnicoDoFiltro(): string | null {
    return props.de != null && props.ate != null && props.de === props.ate ? iso(props.ate) : null
}
watch(() => [props.de, props.ate], () => {
    semanaInicio.value = segundaDe(props.ate ?? hoje())
    diaAberto.value = diaUnicoDoFiltro()
})
if (diaAberto.value === null) diaAberto.value = diaUnicoDoFiltro()
function escolherDia(isoDia: string) {
    diaAberto.value = diaAberto.value === isoDia ? null : isoDia
    emit('dia', diaAberto.value)
}
function mudarSemana(n: number) { semanaInicio.value = somaDias(semanaInicio.value, 7 * n); diaAberto.value = null; avisarSemana() }
function irParaHoje() { semanaInicio.value = segundaDe(hoje()); diaAberto.value = null; avisarSemana() }
/** A semana mostrada vira o período do cabeçalho (2026-11-01). */
function avisarSemana() { emit('semana', { de: semanaInicio.value, ate: somaDias(semanaInicio.value, 6) }) }
// ── Arrastar para o lado = trocar de semana (2026-10-27) ─────────────────
// Toque (celular) ou ponteiro (mouse). As colunas SEGUEM O DEDO enquanto o
// arrasto é horizontal; ao soltar além de 40px, deslizam para fora e a
// semana nova entra pelo outro lado; aquém disso, voltam de mola. Tocar
// numa barra continua abrindo o dia. Para a esquerda avança a semana; para
// a direita volta. Sem animação para quem pediu movimento reduzido (e nos
// testes, onde não há largura).
const LIMIAR_ARRASTO = 40
const rolagemEl = ref<HTMLElement | null>(null)
const deslocamento = ref(0)
const opacidade = ref(1)
const animando = ref(false)
let arrastoInicio: { x: number; y: number } | null = null
let trava: 'nenhuma' | 'horizontal' | 'vertical' = 'nenhuma'
let emTroca = false
function larguraGrafico(): number { return rolagemEl.value?.clientWidth ?? 0 }
function movimentoReduzido(): boolean {
    return typeof window === 'undefined' || typeof window.matchMedia !== 'function'
        || window.matchMedia('(prefers-reduced-motion: reduce)').matches
}
function esperar(ms: number): Promise<void> { return new Promise((r) => setTimeout(r, ms)) }
function registrarInicio(x: number, y: number) {
    if (emTroca) return
    arrastoInicio = { x, y }; trava = 'nenhuma'; animando.value = false
}
function moverArrasto(x: number, y: number) {
    if (!arrastoInicio || emTroca) return
    const dx = x - arrastoInicio.x
    const dy = y - arrastoInicio.y
    if (trava === 'nenhuma' && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) trava = Math.abs(dx) > Math.abs(dy) ? 'horizontal' : 'vertical'
    if (trava !== 'horizontal') return
    // Segue o dedo com um pouco de resistência; some aos poucos conforme sai.
    deslocamento.value = dx * 0.85
    const w = larguraGrafico()
    opacidade.value = w ? Math.max(0.35, 1 - Math.abs(dx) / (w * 1.4)) : 1
}
async function concluirArrasto(x: number, y: number) {
    if (!arrastoInicio) return
    const dx = x - arrastoInicio.x
    const dy = y - arrastoInicio.y
    arrastoInicio = null
    const foiArrasto = Math.abs(dx) >= LIMIAR_ARRASTO && Math.abs(dx) > Math.abs(dy)
    if (foiArrasto) { await trocarSemana(dx < 0 ? 1 : -1); return }
    await voltarDeMola()
}
async function voltarDeMola() {
    if (deslocamento.value === 0 && opacidade.value === 1) return
    animando.value = true
    deslocamento.value = 0; opacidade.value = 1
    await esperar(220)
    animando.value = false
}
/** Troca a semana com a animação: sai pelo lado do arrasto, entra pelo outro. */
async function trocarSemana(dir: 1 | -1) {
    if (emTroca) return
    const w = larguraGrafico()
    if (!w || movimentoReduzido()) { deslocamento.value = 0; opacidade.value = 1; mudarSemana(dir); return }
    emTroca = true
    try {
        animando.value = true
        deslocamento.value = -dir * w; opacidade.value = 0.2
        await esperar(180)
        mudarSemana(dir)
        // Posiciona a semana nova do outro lado sem transição, e então desliza até o lugar.
        animando.value = false
        deslocamento.value = dir * w; opacidade.value = 0.2
        await nextTick()
        void rolagemEl.value?.offsetWidth // força o navegador a aplicar a posição inicial
        animando.value = true
        deslocamento.value = 0; opacidade.value = 1
        await esperar(260)
        animando.value = false
    } finally { emTroca = false }
}
function onToqueInicio(ev: TouchEvent) { const t = ev.touches[0]; if (t) registrarInicio(t.clientX, t.clientY) }
function onToqueMove(ev: TouchEvent) { const t = ev.touches[0]; if (t) moverArrasto(t.clientX, t.clientY) }
function onToqueFim(ev: TouchEvent) { const t = ev.changedTouches[0]; if (t) void concluirArrasto(t.clientX, t.clientY) }
function onToqueCancel() { arrastoInicio = null; void voltarDeMola() }
function onPonteiroInicio(ev: PointerEvent) { if (ev.pointerType !== 'touch') registrarInicio(ev.clientX, ev.clientY) }
function onPonteiroMove(ev: PointerEvent) { if (ev.pointerType !== 'touch' && ev.buttons) moverArrasto(ev.clientX, ev.clientY) }
function onPonteiroFim(ev: PointerEvent) { if (ev.pointerType !== 'touch') void concluirArrasto(ev.clientX, ev.clientY) }
const ehSemanaAtual = computed(() => semanaInicio.value === segundaDe(hoje()))
const janela = computed(() => ({ de: semanaInicio.value, ate: somaDias(semanaInicio.value, 6) }))
const rotuloSemana = computed(() => {
    const a = new Date(janela.value.de); const b = new Date(janela.value.ate)
    const ini = a.getMonth() === b.getMonth() ? String(a.getDate()) : `${a.getDate()} ${MESES[a.getMonth()]}`
    const ano = b.getFullYear() !== new Date().getFullYear() ? ` ${b.getFullYear()}` : ''
    return `${ini}–${b.getDate()} ${MESES[b.getMonth()]}${ano}`
})

/** D79: pessoa selecionada na linha de totais — o gráfico mostra só as horas dela. */
const pessoaSelecionada = ref<string | null>(null)
function alternarPessoa(id: string) { pessoaSelecionada.value = pessoaSelecionada.value === id ? null : id }
const registrosVisiveis = computed(() => pessoaSelecionada.value
    ? registros.value.filter((r) => r.autor?.id === pessoaSelecionada.value)
    : registros.value)
const dias = computed(() => {
    const porDia = new Map<string, RegistroHoras[]>()
    for (const r of registrosVisiveis.value) {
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
            .map((r) => ({ id: r.id, chave: chaveDe(r), ini: minutos(r.hora_inicio), fim: minutos(r.hora_fim), titulo: `${r.hora_inicio}–${r.hora_fim} · ${r.card} · ${fmtHoras(r.horas)}` }))
            .filter((t): t is { id: string; chave: string; ini: number; fim: number; titulo: string } => t.ini != null && t.fim != null)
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
// ── Destaque de um card (2026-10-24) ─────────────────────────────────────
// Tocar no nome do card (azul) acende as horas dele na semana e apaga as
// outras; tocar de novo, ou em "mostrar todos", volta ao normal. Vale ao
// paginar as semanas, para seguir o mesmo card.
const destaque = ref<string | null>(null)
const destaqueNome = ref('')
function chaveDe(r: RegistroHoras): string { return r.card_chave ?? `nome:${r.card}` }
function alternarDestaque(r: RegistroHoras) {
    const k = chaveDe(r)
    if (destaque.value === k) { destaque.value = null; return }
    destaque.value = k
    destaqueNome.value = r.card
}
const totalDestaque = computed(() => registros.value.filter((r) => chaveDe(r) === destaque.value).reduce((t, r) => t + r.horas, 0))
const totalPeriodo = computed(() => dias.value.reduce((t, d) => t + d.total, 0))
const totalSemHorario = computed(() => dias.value.reduce((t, d) => t + d.semHorario, 0))
/** D79: nome de quem fez a hora (escopo do grupo). */
function nomeAutor(r: RegistroHoras): string {
    return r.autor?.nome || (r.autor?.username_slug ? `@${r.autor.username_slug}` : 'alguém do grupo')
}
/** D79: total da semana por pessoa, da maior para a menor — só quando os registros trazem autor. */
const porPessoa = computed(() => {
    const m = new Map<string, { chave: string; nome: string; total: number }>()
    const dentro = new Set(dias.value.map((d) => d.iso))
    for (const r of registros.value) {
        if (!r.autor || !dentro.has(r.dia)) continue
        const chave = r.autor.id
        const atual = m.get(chave) ?? { chave, nome: nomeAutor(r), total: 0 }
        atual.total += r.horas
        m.set(chave, atual)
    }
    return [...m.values()].sort((a, b) => b.total - a.total)
})
const detalhe = computed(() => dias.value.find((d) => d.iso === diaAberto.value) ?? null)

async function carregar() {
    carregando.value = true
    try {
        const { de, ate } = janela.value
        const res = await api.get(`/auth/gastos/horas/periodo?de=${iso(de)}&ate=${iso(ate)}${props.escopo === 'grupo' ? '&escopo=grupo' : ''}`)
        registros.value = res.ok ? await res.json() : []
    } catch {
        registros.value = []
    } finally {
        carregando.value = false
    }
    if (diaAberto.value && !dias.value.some((d) => d.iso === diaAberto.value)) diaAberto.value = null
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
.hdb-semana-nav { display: flex; align-items: center; gap: 6px; margin-top: 8px; }
.hdb-nav {
    width: 32px; height: 32px; border-radius: 6px;
    border: 1px solid rgba(112, 192, 232, 0.5); background: none; color: #70c0e8;
    font-size: 1.2rem; line-height: 1; cursor: pointer;
}
.hdb-semana-rotulo { font-variant-numeric: tabular-nums; min-width: 96px; text-align: center; }
.hdb-hoje { border: 0; background: none; color: #70c0e8; font: inherit; font-size: 0.82rem; cursor: pointer; text-decoration: underline; }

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
    /* As colunas deslizam para fora da janela na troca de semana: cortar.
       3px de folga em cima e nos lados para a borda azul do dia tocado
       (outline 2px + 1px de afastamento) não ser cortada. */
    overflow: hidden;
    padding: 3px 3px 2px;
}
.hdb-eixo { margin-top: 3px; }
.hdb-colunas {
    display: flex;
    gap: 3px;
    min-width: 100%;
    will-change: transform, opacity;
}
/* Ligada só nas fases animadas (saída, entrada, mola); durante o arrasto as
   colunas seguem o dedo sem transição. */
.hdb-colunas.animando {
    transition: transform 240ms cubic-bezier(0.22, 0.9, 0.3, 1), opacity 240ms ease;
}
@media (prefers-reduced-motion: reduce) {
    .hdb-colunas.animando { transition: none; }
}
.hdb-coluna {
    flex: 1 1 0;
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
    max-width: 36px;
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
.hdb-dia { font-size: 0.7rem; font-variant-numeric: tabular-nums; line-height: 1.1; }
.hdb-semana { font-size: 0.66rem; opacity: 0.6; line-height: 1; margin-top: 3px; }
.hdb-dia-total { font-size: 0.62rem; opacity: 0.75; font-variant-numeric: tabular-nums; min-height: 0.8em; }
.hdb-coluna.hoje .hdb-dia { color: #70c0e8; font-weight: 700; }
.hdb-ponto {
    width: 4px;
    height: 4px;
    border-radius: 50%;
    background: transparent;
}
.hdb-ponto.visivel { background: #f2c97d; }

.hdb-pessoas { display: flex; flex-wrap: wrap; gap: 6px 10px; margin-top: 8px; font-size: 0.82rem; }

.hdb-pessoa { background: none; border: 1px solid rgba(255, 255, 255, 0.18); border-radius: 999px; padding: 2px 10px; color: inherit; cursor: pointer; font: inherit; font-size: 0.82rem; }

.hdb-pessoa.ativo { border-color: #70c0e8; color: #70c0e8; }

.hdb-pessoa.apagado { opacity: 0.45; }

.hdb-pessoa strong { margin-left: 2px; }

.hdb-reg-autor { opacity: 0.8; margin-right: 6px; }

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
.hdb-reg-card { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.hdb-card-link {
    border: 0; background: none; padding: 0; font: inherit; color: #70c0e8;
    cursor: pointer; text-align: left; text-decoration: underline; text-underline-offset: 2px;
}
.hdb-card-link.ativo { font-weight: 700; }
.hdb-trecho.destacado { background: #70c0e8; opacity: 1; box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.6) inset; }
.hdb-trecho.apagado { opacity: 0.2; }
.hdb-destaque { margin-top: 8px; font-size: 0.82rem; display: flex; flex-wrap: wrap; gap: 6px; align-items: baseline; }
.hdb-reg-dur { flex: 0 0 auto; font-variant-numeric: tabular-nums; }
.hdb-reg-acoes { flex: 0 0 auto; display: inline-flex; align-items: center; gap: 2px; }
.hdb-icone {
    display: inline-flex; align-items: center; justify-content: center;
    width: 26px; height: 26px; border: 0; border-radius: 6px; background: none;
    color: inherit; cursor: pointer; padding: 0;
}
.hdb-icone:hover { background: rgba(255, 255, 255, 0.08); }
.hdb-icone-apagar { color: #e88080; }
/* O arrasto horizontal é nosso; o vertical continua rolando a página. */
.hdb-grafico { touch-action: pan-y; }
</style>
