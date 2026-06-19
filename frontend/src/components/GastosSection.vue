<template>
    <div class="gastos-section">
        <div class="gastos-header">
            <span class="gastos-header-title">
                <svg viewBox="0 0 24 24" style="width: 18px; height: 18px;">
                    <path fill="currentColor" d="M11.8 10.9c-2.27-.59-3-1.2-3-2.15 0-1.09 1.01-1.85 2.7-1.85 1.78 0 2.44.85 2.5 2.1h2.21c-.07-1.72-1.12-3.3-3.21-3.81V3h-3v2.16c-1.94.42-3.5 1.68-3.5 3.61 0 2.31 1.91 3.46 4.7 4.13 2.5.6 3 1.48 3 2.41 0 .69-.49 1.79-2.7 1.79-2.06 0-2.87-.92-2.98-2.1h-2.2c.12 2.19 1.76 3.42 3.68 3.83V21h3v-2.15c1.95-.37 3.5-1.5 3.5-3.55 0-2.84-2.43-3.81-4.7-4.4Z"/>
                </svg>
                {{ title }} ({{ gastos.length }})
            </span>
            <span v-if="!loading && gastos.length" class="gastos-total">{{ brl(total) }}</span>
        </div>

        <n-spin v-if="loading" />
        <template v-else>
            <n-empty v-if="gastos.length === 0" description="Nenhum gasto registrado" size="small" />
            <div v-else class="gastos-list">
                <div v-for="g in gastos" :key="g.id" class="gasto-row">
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
const total = computed(() => gastos.value.reduce((s, g) => s + Number(g.valor), 0))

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
        if (form.data) body.data_gasto = new Date(form.data).toISOString().slice(0, 10)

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
}
.gastos-header-title {
    display: flex;
    align-items: center;
    gap: 6px;
}
.gastos-total {
    color: #63e2b7;
    font-variant-numeric: tabular-nums;
}
.gastos-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
}
.gasto-row {
    background: rgba(255, 255, 255, 0.04);
    border-radius: 8px;
    padding: 8px 10px;
}
.gasto-main {
    display: flex;
    align-items: center;
    gap: 8px;
}
.gasto-nome {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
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

/* Mobile: a single cramped row (nome + valor + data + lixeira) doesn't fit on
   narrow screens, so let the name take the full first line (wrapping in full,
   not truncated) and drop valor + data + delete onto a second line, with the
   delete button pinned to the right. */
@media (max-width: 640px) {
    .gasto-main {
        flex-wrap: wrap;
        gap: 4px 8px;
    }
    .gasto-nome {
        flex: 1 1 100%;
        white-space: normal;
    }
    .gasto-main :deep(.n-button) {
        margin-left: auto;
    }
}
</style>
