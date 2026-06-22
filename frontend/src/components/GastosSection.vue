<template>
    <div class="gastos-section">
        <div class="gastos-header" role="button" tabindex="0" @click="expanded = !expanded" @keydown.enter="expanded = !expanded">
            <span class="gastos-header-title">
                <svg viewBox="0 0 24 24" style="width: 18px; height: 18px;">
                    <path fill="currentColor" d="M11.8 10.9c-2.27-.59-3-1.2-3-2.15 0-1.09 1.01-1.85 2.7-1.85 1.78 0 2.44.85 2.5 2.1h2.21c-.07-1.72-1.12-3.3-3.21-3.81V3h-3v2.16c-1.94.42-3.5 1.68-3.5 3.61 0 2.31 1.91 3.46 4.7 4.13 2.5.6 3 1.48 3 2.41 0 .69-.49 1.79-2.7 1.79-2.06 0-2.87-.92-2.98-2.1h-2.2c.12 2.19 1.76 3.42 3.68 3.83V21h3v-2.15c1.95-.37 3.5-1.5 3.5-3.55 0-2.84-2.43-3.81-4.7-4.4Z"/>
                </svg>
                {{ title }} ({{ filteredGastos.length }})
            </span>
            <span class="gastos-header-right">
                <span v-if="!loading && filteredGastos.length" class="gastos-total">{{ brl(total) }}</span>
                <n-icon class="gastos-chevron" :class="{ open: expanded }" :size="16">
                    <svg viewBox="0 0 24 24"><path fill="currentColor" d="M7.41,8.58L12,13.17L16.59,8.58L18,10L12,16L6,10L7.41,8.58Z"/></svg>
                </n-icon>
            </span>
        </div>

        <div v-show="expanded">
        <!-- Filtro de período (sobre a lista já carregada) -->
        <div v-if="!loading && gastos.length" class="gastos-filtro">
            <div class="filtro-presets">
                <n-button size="tiny" :type="preset === '7' ? 'primary' : 'default'" @click="applyPreset(7)">7 dias</n-button>
                <n-button size="tiny" :type="preset === '30' ? 'primary' : 'default'" @click="applyPreset(30)">30 dias</n-button>
                <n-button size="tiny" :type="preset === 'all' ? 'primary' : 'default'" @click="applyPreset('all')">Tudo</n-button>
            </div>
            <div class="filtro-datas">
                <n-date-picker
                    v-model:value="fromDate"
                    type="date"
                    size="tiny"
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
                    size="tiny"
                    clearable
                    input-readonly
                    format="dd/MM/yyyy"
                    placeholder="Fim"
                    style="flex: 1;"
                    @update:value="onDateChange"
                />
            </div>
        </div>

        <n-spin v-if="loading" />
        <template v-else>
            <n-empty
                v-if="filteredGastos.length === 0"
                :description="gastos.length ? 'Nenhum gasto no período' : 'Nenhum gasto registrado'"
                size="small"
            />
            <div v-else class="gastos-list">
                <div v-for="g in filteredGastos" :key="g.id" class="gasto-row">
                    <div class="gasto-main">
                        <span class="gasto-nome">{{ g.nome }}</span>
                        <span class="gasto-valor">{{ brl(g.valor) }}</span>
                        <span v-if="g.data_gasto" class="gasto-date">
                            {{ fmtDate(g.data_gasto) }}
                        </span>
                        <span v-else class="gasto-date-empty">sem data</span>
                        <n-button
                            circle size="tiny" type="error" title="Excluir gasto"
                            :loading="deletingId === g.id"
                            @click="confirmRemove(g)"
                        >
                            <template #icon>
                                <n-icon>
                                    <svg viewBox="0 0 24 24">
                                        <path fill="currentColor" d="M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z" />
                                    </svg>
                                </n-icon>
                            </template>
                        </n-button>
                    </div>
                    <div v-if="g.descricao" class="gasto-descricao">{{ g.descricao }}</div>
                </div>
            </div>
        </template>
        </div>

        <div style="display: flex; justify-content: center; margin-top: 12px;">
            <n-button size="small" type="primary" @click="openAdd">+ gasto</n-button>
        </div>

        <n-modal v-model:show="showAdd" :mask-closable="!posting">
            <n-card style="max-width: 420px; width: 90vw;" title="Registrar gasto" :bordered="false" size="huge" role="dialog">
                <template #header-extra>
                    <n-button text :disabled="posting" @click="showAdd = false">✕</n-button>
                </template>
                <n-space vertical>
                    <n-input
                        v-model:value="form.nome"
                        placeholder="Em que foi gasto (ex.: sementes, adubo, frete)"
                        maxlength="255"
                        :disabled="posting"
                    />
                    <n-input-number
                        v-model:value="form.valor"
                        placeholder="Valor (R$)"
                        :min="0.01"
                        :precision="2"
                        :step="0.5"
                        :disabled="posting"
                        style="width: 100%;"
                    >
                        <template #prefix>R$</template>
                    </n-input-number>
                    <n-date-picker
                        v-model:value="form.data"
                        type="date"
                        placeholder="Data do gasto (opcional)"
                        clearable
                        :disabled="posting"
                        style="width: 100%;"
                    />
                    <n-input
                        v-model:value="form.descricao"
                        type="textarea"
                        placeholder="Detalhes (opcional)"
                        :autosize="{ minRows: 2, maxRows: 4 }"
                        maxlength="2000"
                        :disabled="posting"
                    />
                </n-space>
                <template #footer>
                    <div style="display: flex; justify-content: flex-end; gap: 8px;">
                        <n-button :disabled="posting" @click="showAdd = false">Cancelar</n-button>
                        <n-button
                            type="primary"
                            :loading="posting"
                            :disabled="!form.nome.trim() || !form.valor || form.valor <= 0"
                            @click="submit"
                        >
                            Salvar
                        </n-button>
                    </div>
                </template>
            </n-card>
        </n-modal>
    </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, watch, onMounted } from 'vue'
import { useMessage, useDialog } from 'naive-ui'
import { api } from '../utils/api'

interface Gasto {
    id: string
    nome: string
    valor: number
    descricao: string | null
    data_gasto: string | null
    created_at: string
}

const props = withDefaults(defineProps<{
    tipo: 'plantio' | 'colheita' | 'processamento' | 'planta'
    alvoId: string
    title?: string
}>(), { title: 'Gastos' })

const emit = defineEmits<{ (e: 'changed'): void }>()

const message = useMessage()
const dialog = useDialog()

// Route segment for each target type.
const SEGMENT: Record<string, string> = {
    plantio: 'plantios',
    colheita: 'colheitas',
    processamento: 'processamentos',
    planta: 'plantas',
}
const baseUrl = computed(() => `/auth/${SEGMENT[props.tipo]}/${props.alvoId}/gastos`)

const gastos = ref<Gasto[]>([])
const loading = ref(false)
const deletingId = ref<string | null>(null)
const expanded = ref(true) // whole list collapses under the header

// Period filter — client-side over the already-loaded list. Effective date of an
// expense is its data_gasto when set, else its created_at.
// Two independent single date pickers (Início / Fim) instead of a daterange
// panel — the daterange's selecting-state machine collapsed both ends onto the
// first picked date. Mirrors GastosResumo.vue.
type Preset = '7' | '30' | 'all' | 'custom'
const preset = ref<Preset>('all')
const fromDate = ref<number | null>(null)
const toDate = ref<number | null>(null)
const filteredGastos = computed(() => {
    if (fromDate.value == null && toDate.value == null) return gastos.value
    // Inclusive day bounds: Início at 00:00, Fim at 23:59:59.999.
    const from = fromDate.value != null ? new Date(fromDate.value).setHours(0, 0, 0, 0) : -Infinity
    const to = toDate.value != null ? new Date(toDate.value).setHours(23, 59, 59, 999) : Infinity
    return gastos.value.filter((g) => {
        const eff = new Date(g.data_gasto ?? g.created_at).getTime()
        return eff >= from && eff <= to
    })
})
const total = computed(() => filteredGastos.value.reduce((s, g) => s + Number(g.valor), 0))

function applyPreset(p: 7 | 30 | 'all') {
    if (p === 'all') { preset.value = 'all'; fromDate.value = null; toDate.value = null; return }
    preset.value = String(p) as Preset
    const end = new Date(); end.setHours(0, 0, 0, 0)
    const start = new Date(); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - (p - 1))
    fromDate.value = start.getTime()
    toDate.value = end.getTime()
}
// Each single picker emits once per pick — just reclassify the preset label.
function onDateChange() {
    preset.value = (fromDate.value || toDate.value) ? 'custom' : 'all'
}

const showAdd = ref(false)
const posting = ref(false)
const form = reactive<{ nome: string; valor: number | null; data: number | null; descricao: string }>({
    nome: '', valor: null, data: null, descricao: '',
})

const brlFmt = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
function brl(n: number): string { return brlFmt.format(Number(n) || 0) }
function fmtDate(d: string): string {
    return new Date(d).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' })
}
// Build YYYY-MM-DD from LOCAL components — toISOString() (UTC) shifts the day.
function localISO(ms: number): string {
    const d = new Date(ms)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

async function load() {
    if (!props.alvoId) return
    loading.value = true
    try {
        const res = await api.get(baseUrl.value)
        if (res.ok) gastos.value = await res.json()
    } catch {
        /* silent */
    } finally {
        loading.value = false
    }
}

function openAdd() {
    form.nome = ''; form.valor = null; form.data = null; form.descricao = ''
    showAdd.value = true
}

async function submit() {
    if (!form.nome.trim() || !form.valor || form.valor <= 0) return
    posting.value = true
    try {
        const body: Record<string, unknown> = {
            nome: form.nome.trim(),
            valor: form.valor,
        }
        if (form.descricao.trim()) body.descricao = form.descricao.trim()
        // n-date-picker yields an epoch ms timestamp — send as ISO date (YYYY-MM-DD).
        if (form.data) body.data_gasto = localISO(form.data)

        const res = await api.post(baseUrl.value, body)
        if (res.ok) {
            showAdd.value = false
            message.success('Gasto registrado')
            await load()
            emit('changed')
        } else {
            const err = await res.json().catch(() => ({}))
            message.error(err?.error || 'Não foi possível registrar o gasto')
        }
    } catch {
        message.error('Erro ao registrar o gasto')
    } finally {
        posting.value = false
    }
}

function confirmRemove(g: Gasto) {
    dialog.warning({
        title: 'Excluir gasto',
        content: `Remover "${g.nome}" (${brl(g.valor)})?`,
        positiveText: 'Excluir',
        negativeText: 'Cancelar',
        onPositiveClick: () => remove(g.id),
    })
}

async function remove(id: string) {
    deletingId.value = id
    try {
        const res = await api.delete(`${baseUrl.value}/${id}`)
        if (res.ok) {
            gastos.value = gastos.value.filter((g) => g.id !== id)
            emit('changed')
        } else {
            message.error('Não foi possível excluir o gasto')
        }
    } catch {
        message.error('Erro ao excluir o gasto')
    } finally {
        deletingId.value = null
    }
}

watch(() => [props.tipo, props.alvoId], load)
onMounted(load)
</script>

<style scoped>
.gastos-section {
    margin-top: 18px;
    border-top: 1px solid rgba(255, 255, 255, 0.1);
    padding-top: 14px;
    /* Light base text so the list reads on the dark surface regardless of where
       this section is mounted (Naive's theme only colors its own components). */
    color: rgba(255, 255, 255, 0.9);
}
/* Match the in-modal section headers ("Anotações", "Plantio vinculado") in
   MinhasPlantas.vue — .plantios-list-header: small, bold, muted white. */
.gastos-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 6px;
    gap: 8px;
    font-size: 0.8rem;
    font-weight: bold;
    color: rgba(255, 255, 255, 0.6);
    cursor: pointer;
    user-select: none;
}
.gastos-header-title {
    display: flex;
    align-items: center;
    gap: 6px;
}
.gastos-header-right {
    display: flex;
    align-items: center;
    gap: 6px;
}
.gastos-chevron {
    transition: transform 0.2s ease;
    opacity: 0.7;
}
.gastos-chevron.open {
    transform: rotate(180deg);
}
.gastos-total {
    color: #63e2b7;
    font-variant-numeric: tabular-nums;
}
.gastos-filtro {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin: 4px 0 12px;
}
.filtro-presets {
    display: flex;
    gap: 6px;
    justify-content: space-around;
}
.filtro-datas {
    display: flex;
    align-items: center;
    gap: 6px;
}
.filtro-sep {
    opacity: 0.5;
    flex-shrink: 0;
}
.gastos-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
}
.gasto-row {
    position: relative;
    background: rgba(255, 255, 255, 0.04);
    border-radius: 8px;
    padding: 8px 10px;
}
/* Stack the fields (nome / valor / data) vertically and pin the delete button
   to the row's top-right corner so nothing competes for horizontal space. */
.gasto-main {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 2px;
    padding-right: 30px;
}
.gasto-nome {
    width: 100%;
    white-space: normal;
    word-break: break-word;
}
.gasto-main :deep(.n-button) {
    position: absolute;
    top: 6px;
    right: 6px;
}
.gasto-valor {
    font-variant-numeric: tabular-nums;
    color: #63e2b7;
}
.gasto-date {
    font-size: 0.8em;
    opacity: 0.7;
}
.gasto-date-empty {
    font-size: 0.8em;
    opacity: 0.4;
    font-style: italic;
}
.gasto-descricao {
    margin-top: 4px;
    font-size: 0.88em;
    opacity: 0.8;
    white-space: pre-wrap;
}
</style>
