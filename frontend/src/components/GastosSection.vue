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
                <template v-if="!loading && filteredGastos.length">
                    <span class="gastos-total-cap">total</span>
                    <span class="gastos-total">{{ brl(total) }}</span>
                </template>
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
                        <div class="gasto-actions">
                            <n-button
                                text size="tiny" class="inline-edit-pencil" title="Editar gasto"
                                @click="openEdit(g)"
                            >
                                <template #icon>
                                    <n-icon :size="14">
                                        <svg viewBox="0 0 24 24">
                                            <path fill="#FFC107" d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25z M20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z" />
                                        </svg>
                                    </n-icon>
                                </template>
                            </n-button>
                            <n-button
                                text size="small" type="error" title="Excluir gasto"
                                :loading="deletingId === g.id"
                                @click="confirmRemove(g)"
                            >
                                <template #icon>
                                    <n-icon :size="16">
                                        <svg viewBox="0 0 24 24">
                                            <path fill="currentColor" d="M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z" />
                                        </svg>
                                    </n-icon>
                                </template>
                            </n-button>
                        </div>
                    </div>
                    <div v-if="g.descricao" class="gasto-descricao">{{ g.descricao }}</div>
                    <!-- Comprovante (2026-10-13): miniaturas quando há foto; sob a
                         lente do grupo, a falta fica marcada. -->
                    <div v-if="g.imagens?.length || grupoContexto" class="gasto-comprovante" :class="{ 'sem-comprovante': !g.imagens?.length }">
                        <template v-if="g.imagens?.length">
                            <n-image v-for="f in g.imagens" :key="f.id" :src="f.url" width="34" height="34" object-fit="cover" class="gasto-comprovante-thumb" />
                            <span>comprovante</span>
                        </template>
                        <span v-else>⚠ sem comprovante</span>
                    </div>
                </div>
            </div>
        </template>
        </div>

        <div style="display: flex; justify-content: center; margin-top: 12px;">
            <!-- Red like GastosResumo's "+ Gasto" (type=error secondary). -->
            <n-button size="small" type="error" secondary @click="openAdd">+ gasto</n-button>
        </div>

        <n-modal v-model:show="showAdd" :mask-closable="!posting">
            <n-card style="max-width: 420px; width: 90vw;" :title="editingId ? 'Editar gasto' : 'Registrar gasto'" :bordered="false" size="huge" role="dialog">
                <template #header-extra>
                    <n-button text :disabled="posting" @click="showAdd = false">✕</n-button>
                </template>
                <n-space vertical>
                    <!-- Comprovante, sempre opcional: na criação as fotos sobem antes e
                         vão junto (imagem_ids); na edição anexar/remover grava na hora. -->
                    <div v-if="form.fotos.length" class="gasto-fotos">
                        <div v-for="(f, i) in form.fotos" :key="f.id" class="gasto-foto">
                            <img :src="f.url" alt="" />
                            <button type="button" class="gasto-foto-remove" title="Remover foto" :disabled="fotoOcupada || posting" @click="removerFoto(i)">×</button>
                        </div>
                    </div>
                    <div style="display: flex; justify-content: center;">
                        <label class="gasto-foto-add">
                            <input type="file" accept="image/*" multiple hidden :disabled="fotoOcupada || posting" @change="onFoto" />
                            <span>{{ fotoOcupada ? '…' : (form.fotos.length ? '+ foto' : '+ comprovante (opcional)') }}</span>
                        </label>
                    </div>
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

        <!-- Confirmação de exclusão — ref-driven n-modal (not dialog.warning)
             so the mobile/system Back button closes it via useBackButtonClose. -->
        <n-modal
            v-model:show="showConfirmRemove"
            preset="dialog"
            type="warning"
            title="Excluir gasto"
            :content="removeTarget ? `Remover “${removeTarget.nome}” (${brl(removeTarget.valor)})? Dá para recuperá-lo depois em Minhas finanças → ver excluídos.` : ''"
            positive-text="Excluir"
            negative-text="Cancelar"
            :positive-button-props="{ type: 'error', loading: deletingId !== null }"
            @positive-click="remove"
        />
    </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, watch, onMounted } from 'vue'
import { useBackButtonClose } from '../utils/backButtonClose'
import { useMessage } from 'naive-ui'
import { api, getDeviceInfo } from '../utils/api'
import ENDERECO_DE_REDE_DA_API from '../environment/environment'
import { useAuthStore } from '../stores/AuthStore'
import { grupoContexto } from '../stores/GrupoContexto'

interface Gasto {
    id: string
    nome: string
    valor: number
    descricao: string | null
    data_gasto: string | null
    created_at: string
    imagens?: { id: string; url: string }[]
}

const props = withDefaults(defineProps<{
    tipo: 'atividade' | 'planta'
    alvoId: string
    title?: string
}>(), { title: 'Gastos' })

const emit = defineEmits<{ (e: 'changed'): void }>()

const message = useMessage()

// Route segment for each target type.
const SEGMENT: Record<string, string> = {
    atividade: 'atividades',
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
// Default: os últimos 7 dias já selecionados — 'Tudo' continua a um toque.
const preset = ref<Preset>('7')
const _fim7 = new Date(); _fim7.setHours(0, 0, 0, 0)
const _ini7 = new Date(); _ini7.setHours(0, 0, 0, 0); _ini7.setDate(_ini7.getDate() - 6)
const fromDate = ref<number | null>(_ini7.getTime())
const toDate = ref<number | null>(_fim7.getTime())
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
// Set while the modal is editing an existing gasto (submit PUTs instead of POSTing).
const editingId = ref<string | null>(null)
const form = reactive<{ nome: string; valor: number | null; data: number | null; descricao: string; fotos: { id: string; url: string }[] }>({
    nome: '', valor: null, data: null, descricao: '', fotos: [],
})

// ── Comprovante (2026-10-13) ─────────────────────────────────────────────────
const fotoOcupada = ref(false)
async function uploadFoto(file: File): Promise<{ id: string; url: string }> {
    const authStore = useAuthStore()
    const fd = new FormData()
    fd.append('file', file, file.name)
    const di = getDeviceInfo()
    const res = await fetch(`${ENDERECO_DE_REDE_DA_API}/imagens`, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${authStore.sessionToken}`,
            'x-device-info': JSON.stringify({
                user_agent: di.user_agent, device_type: di.device_type,
                screen_resolution: di.screen_resolution,
                screen_color_depth: di.screen_color_depth, pixel_ratio: di.pixel_ratio,
            }),
        },
        body: fd,
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data?.imagem?.id) throw new Error(data?.error ?? `Falha ao enviar "${file.name}"`)
    return { id: data.imagem.id, url: data.imagem.imagem_url ?? '' }
}
async function onFoto(e: Event) {
    const input = e.target as HTMLInputElement
    const files = Array.from(input.files ?? [])
    input.value = ''
    if (!files.length) return
    fotoOcupada.value = true
    try {
        for (const file of files) {
            try {
                const enviada = await uploadFoto(file)
                if (editingId.value) {
                    const res = await api.post(`${baseUrl.value}/${editingId.value}/imagens`, { imagem_id: enviada.id })
                    const link = await res.json().catch(() => ({}))
                    if (!res.ok) { message.error(link?.error ?? 'Falha ao anexar o comprovante'); continue }
                    form.fotos.push({ id: link.id, url: link.url ?? enviada.url })
                } else {
                    form.fotos.push(enviada)
                }
            } catch (err) { message.error((err as Error).message) }
        }
        if (editingId.value) {
            const g = gastos.value.find((x) => x.id === editingId.value)
            if (g) g.imagens = [...form.fotos]
        }
    } finally { fotoOcupada.value = false }
}
async function removerFoto(i: number) {
    const foto = form.fotos[i]
    if (!foto) return
    if (!editingId.value) { form.fotos.splice(i, 1); return }
    fotoOcupada.value = true
    try {
        const res = await api.delete(`${baseUrl.value}/${editingId.value}/imagens/${foto.id}`)
        if (!res.ok && res.status !== 204) { message.error('Falha ao remover a foto'); return }
        form.fotos.splice(i, 1)
        const g = gastos.value.find((x) => x.id === editingId.value)
        if (g) g.imagens = [...form.fotos]
    } catch { message.error('Erro de conexão') }
    finally { fotoOcupada.value = false }
}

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
    editingId.value = null
    form.nome = ''; form.valor = null; form.data = null; form.descricao = ''; form.fotos = []
    showAdd.value = true
}

// Epoch ms of the day named by an ISO date string, in LOCAL time — Date.parse
// would read "YYYY-MM-DD..." as UTC midnight, showing the previous day in UTC-3.
function dateMs(d: string): number {
    const [y = 0, m = 1, day = 1] = d.slice(0, 10).split('-').map(Number)
    return new Date(y, m - 1, day).getTime()
}

function openEdit(g: Gasto) {
    editingId.value = g.id
    form.nome = g.nome
    form.valor = g.valor
    form.data = g.data_gasto ? dateMs(g.data_gasto) : null
    form.descricao = g.descricao ?? ''
    form.fotos = [...(g.imagens ?? [])]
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
        // n-date-picker yields an epoch ms timestamp — send as ISO date (YYYY-MM-DD).
        let res: Response
        if (editingId.value) {
            // Edits always send descricao/data_gasto so clearing them sticks.
            body.descricao = form.descricao.trim() || null
            body.data_gasto = form.data ? localISO(form.data) : null
            res = await api.put(`${baseUrl.value}/${editingId.value}`, body)
        } else {
            if (form.descricao.trim()) body.descricao = form.descricao.trim()
            if (form.data) body.data_gasto = localISO(form.data)
            if (form.fotos.length) body.imagem_ids = form.fotos.map((f) => f.id)
            res = await api.post(baseUrl.value, body)
        }
        if (res.ok) {
            showAdd.value = false
            message.success(editingId.value ? 'Gasto atualizado' : 'Gasto registrado')
            editingId.value = null
            await load()
            emit('changed')
        } else {
            const err = await res.json().catch(() => ({}))
            message.error(err?.error || 'Não foi possível salvar o gasto')
        }
    } catch {
        message.error('Erro ao salvar o gasto')
    } finally {
        posting.value = false
    }
}

// Ref-driven confirm (an n-modal instead of the imperative dialog.warning) so
// useBackButtonClose can close it with the mobile/system Back button.
const showConfirmRemove = ref(false)
const removeTarget = ref<Gasto | null>(null)

function confirmRemove(g: Gasto) {
    removeTarget.value = g
    showConfirmRemove.value = true
}

// Returning false keeps the dialog open (Naive UI contract) so a failed
// request can be retried without reopening it.
async function remove(): Promise<boolean | void> {
    const id = removeTarget.value?.id
    if (!id) return
    deletingId.value = id
    try {
        const res = await api.delete(`${baseUrl.value}/${id}`)
        if (res.ok) {
            gastos.value = gastos.value.filter((g) => g.id !== id)
            showConfirmRemove.value = false
            removeTarget.value = null
            emit('changed')
        } else {
            message.error('Não foi possível excluir o gasto')
            return false
        }
    } catch {
        message.error('Erro ao excluir o gasto')
        return false
    } finally {
        deletingId.value = null
    }
}

watch(() => [props.tipo, props.alvoId], load)
onMounted(load)

// Phone/browser Back closes these modals instead of navigating away.
useBackButtonClose(showAdd)
useBackButtonClose(showConfirmRemove)
useBackButtonClose(showConfirmRemove)
</script>

<style scoped>
/* Comprovante: miniaturas na linha, faixa de fotos no modal. */
.gasto-comprovante { display: flex; align-items: center; gap: 6px; margin-top: 4px; font-size: 0.78rem; color: rgba(255, 255, 255, 0.6); }
.gasto-comprovante.sem-comprovante { color: #e8a24a; }
.gasto-comprovante-thumb { border-radius: 4px; overflow: hidden; }
.gasto-fotos { display: flex; gap: 8px; flex-wrap: wrap; justify-content: center; }
.gasto-foto { position: relative; width: 72px; height: 72px; border-radius: 6px; overflow: hidden; }
.gasto-foto img { width: 100%; height: 100%; object-fit: cover; display: block; }
.gasto-foto-remove {
    position: absolute; top: 2px; right: 2px; width: 20px; height: 20px; border: none; border-radius: 50%;
    background: rgba(0, 0, 0, 0.6); color: #fff; cursor: pointer; line-height: 20px; padding: 0;
}
.gasto-foto-add {
    display: inline-block; padding: 4px 12px; border: 1px dashed rgba(255, 255, 255, 0.35); border-radius: 6px;
    font-size: 0.85rem; color: rgba(255, 255, 255, 0.8); cursor: pointer;
}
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
/* Caption for the header figure, so the amount is not a bare number whose
   meaning has to be inferred. Muted and uppercase like GastosResumo's
   .totais-cap, and deliberately NOT red — the label is not itself an amount. */
.gastos-total-cap {
    font-size: 0.7rem;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    font-weight: normal;
    opacity: 0.7;
}
.gastos-total {
    /* Expenditures red — same semantic #ff7a7a GastosResumo uses (val-gasto). */
    color: #ff7a7a;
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
/* Stack the fields (nome / valor / data) vertically and pin the edit/delete
   buttons to the row's top-right corner so nothing competes for horizontal
   space. */
.gasto-main {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 2px;
    padding-right: 58px;
}
.gasto-nome {
    width: 100%;
    white-space: normal;
    word-break: break-word;
}
.gasto-actions {
    position: absolute;
    top: 6px;
    right: 6px;
    display: flex;
    align-items: center;
    gap: 10px;
}
/* Same yellow-pencil edit affordance as the planta cards in MinhasPlantas. */
.inline-edit-pencil {
    opacity: 0.6;
}
.inline-edit-pencil:hover {
    opacity: 1;
}
.gasto-valor {
    font-variant-numeric: tabular-nums;
    /* Expenditures red — same semantic #ff7a7a GastosResumo uses (val-gasto). */
    color: #ff7a7a;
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
