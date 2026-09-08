<script setup lang="ts">
// Detalhe de UMA atividade (plantio / colheita / fabricação) — o mesmo card no
// modal de MinhasPlantas.vue e na página compartilhável AtividadeDetail.vue.
//
// Autossuficiente: recebe só o id, carrega o registro, fotos, anotações,
// horas e derivadas, e — quando `editable` — traz os controles do dono
// (visibilidade, fotos/vídeo, campos, anotações, horas, origem, excluir).
// Deslogado (vitrine pública) usa os endpoints públicos GET /atividades/:id…,
// que o backend só abre para registros public.
//
// O pai só precisa reagir a `changed` (recarregar listas) e a
// `open-atividade` (navegar para origem/derivada). Finanças entram pelo slot
// #gastos — só o modal de MinhasPlantas fornece; a página pública não.
import { ref, computed, watch, onMounted, onBeforeUnmount, h } from 'vue'
import { useRouter } from 'vue-router'
import { useDialog, useMessage } from 'naive-ui'
import UserChip from './UserChip.vue'
import ImagemOuVideo from './ImagemOuVideo.vue'
import AdicionarVideoDoYoutube from './AdicionarVideoDoYoutube.vue'
import InputHorasMinutos from './InputHorasMinutos.vue'
import { api } from '../utils/api'
import { useAuthStore } from '../stores/AuthStore'
import { grupoContexto } from '../stores/GrupoContexto'
import API_BASE from '../environment/environment'
import { copyText, canWebShare } from '../utils/clipboard'
import { useBackButtonClose } from '../utils/backButtonClose'
import { compressImage } from '../utils/imageCompression'
import {
  type AtividadeTipo, type Visibility, type UserChipShape, type AtividadeResumo,
  TIPO_LABELS, TIPO_ICON_PATHS, SUBTIPO_SUGESTOES, VIS_LABELS, VIS_PATHS,
  atividadeRotulo, subtipoLabel, fmtDataAtividade as fmtDate, localISO,
} from '../utils/atividade'

interface ZarcAssessment {
  reason: string
  decendio_label: string | null
  municipio_nome: string | null
  uf: string | null
  risco_pct: number | null
  safra: string | null
}
interface AtividadeRef extends AtividadeResumo {}
interface RegistroHoras {
  id: string
  horas: number | string
  nota: string | null
  data_trabalho: string | null
  created_by?: string
}
export interface AtividadeFull extends AtividadeResumo {
  is_owner?: boolean
  visibility_creator?: UserChipShape | null
  zarc?: ZarcAssessment | null
  origem?: AtividadeRef | null
  planta?: { id: string; nome: string | null } | null
  produto_artesanal?: { id: string; nome: string } | null
  especie?: { id: string; nome_cientifico: string | null; nomes_populares?: { nome_popular: string }[] } | null
  variedade?: { id: string; nome: string | null } | null
  registros_horas?: RegistroHoras[]
}
interface ImagemShape {
  id: string
  data_da_imagem: string | null
  created_at: string
  imagem: { id: string; imagem_url: string; video_url?: string | null }
  creator: UserChipShape | null
}
interface ComentarioShape {
  id: string
  comentario: string
  data_do_comentario: string | null
  creator: UserChipShape | null
}
interface UnidadeOption { id: string; unidade: string }

const props = withDefaults(defineProps<{
  atividadeId: string
  /** Controles do dono (o pai já checou a permissão da lente). */
  editable?: boolean
  /** O modal mostra um X; a página não. */
  closable?: boolean
  /** Resumo da linha clicada — renderiza antes do GET terminar. */
  initial?: AtividadeResumo | null
}>(), { editable: false, closable: false, initial: null })

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'changed', atividade: AtividadeFull): void
  (e: 'deleted', id: string): void
  (e: 'open-atividade', id: string): void
  (e: 'create-derivada', atividade: AtividadeFull): void
  (e: 'not-found'): void
}>()

defineSlots<{
  /** Finanças — só o modal de MinhasPlantas fornece. */
  gastos?: (props: { atividade: AtividadeFull; podeEditar: boolean }) => unknown
  'not-found-extra'?: () => unknown
}>()

const router = useRouter()
const message = useMessage()
const dialog = useDialog()
const authStore = useAuthStore()

const VIS_DESCRIPTIONS: Record<Visibility, string> = {
  private: 'Só você (e o grupo, sob a lente) vê este registro.',
  public: 'Qualquer pessoa com o link passa a ver este registro.',
}

// ── Carregamento ─────────────────────────────────────────────────────────────
function getJson(path: string): Promise<Response> {
  return authStore.isAuthenticated ? api.get(`/auth${path}`) : fetch(`${API_BASE}${path}`)
}

const loading = ref(false)
const notFound = ref(false)
const atividade = ref<AtividadeFull | null>(props.initial ? { ...props.initial } : null)
const imagens = ref<ImagemShape[]>([])
const imagensLoading = ref(false)
const comentarios = ref<ComentarioShape[]>([])
const comentariosLoading = ref(false)
const derivadas = ref<AtividadeRef[]>([])
const derivadasLoading = ref(false)

// Só o dono edita — `editable` vem da lente; `is_owner` do backend fecha a porta
// para um registro alheio que apareça por visibilidade.
const podeEditar = computed(() => props.editable && atividade.value?.is_owner !== false)
const tipo = computed<AtividadeTipo>(() => atividade.value?.tipo ?? 'plantio')
const rotulo = computed(() => atividade.value ? atividadeRotulo(atividade.value) : 'Atividade')
const ehArtesanal = computed(() => !!atividade.value?.produto_artesanal_id)
/** Primeira letra maiúscula ("milho da horta" → "Milho da horta"). */
const capitalizar = (s: string | null | undefined): string | null =>
  s ? s.charAt(0).toLocaleUpperCase('pt-BR') + s.slice(1) : null

// Subtítulo do cabeçalho: nome da planta + variedade ("Milho da horta · Sol da Manhã")
// ou o nome do produto artesanal.
const paiLabel = computed(() => {
  const a = atividade.value
  if (!a) return null
  if (a.produto_artesanal?.nome) return capitalizar(a.produto_artesanal.nome)
  return [capitalizar(a.planta?.nome), a.variedade?.nome].filter(Boolean).join(' · ') || null
})
// Título do compartilhamento: "Plantio — Milho Crioulo Sol da Manhã" (nome
// popular da espécie + variedade; produto artesanal usa o nome do produto).
const tituloCompartilhar = computed(() => {
  const a = atividade.value
  if (!a) return rotulo.value
  const partes = ehArtesanal.value
    ? [capitalizar(a.produto_artesanal?.nome)]
    : [capitalizar(a.especie?.nomes_populares?.[0]?.nome_popular ?? a.planta?.nome), a.variedade?.nome]
  const nome = partes.filter(Boolean).join(' ')
  return nome ? `${rotulo.value} — ${nome}` : rotulo.value
})
const registrosHoras = computed(() => atividade.value?.registros_horas ?? [])
const totalHoras = computed(() => registrosHoras.value.reduce((s, r) => s + Number(r.horas || 0), 0))

async function loadAll() {
  const id = props.atividadeId
  loading.value = true
  notFound.value = false
  imagens.value = []
  comentarios.value = []
  derivadas.value = []
  try {
    const res = await getJson(`/atividades/${id}`)
    if (!res.ok) {
      if (res.status === 404) message.error('Atividade não encontrada')
      else if (res.status === 403) message.error('Você não tem permissão para ver esta atividade')
      else message.error('Erro ao carregar atividade')
      atividade.value = null
      notFound.value = true
      emit('not-found')
      return
    }
    atividade.value = await res.json()
    void Promise.all([loadImagens(), loadComentarios(), loadDerivadas()])
  } catch {
    message.error('Erro de conexão')
    notFound.value = true
  } finally {
    loading.value = false
  }
}
async function refetch() {
  try {
    const res = await getJson(`/atividades/${props.atividadeId}`)
    if (res.ok) {
      atividade.value = await res.json()
      emit('changed', atividade.value!)
    }
  } catch { /* silencioso */ }
}
async function loadImagens() {
  imagensLoading.value = true
  try {
    const res = await getJson(`/atividades/${props.atividadeId}/imagens`)
    if (res.ok) imagens.value = await res.json()
  } catch { /* silencioso */ }
  finally { imagensLoading.value = false }
}
async function loadComentarios() {
  comentariosLoading.value = true
  try {
    const res = await getJson(`/atividades/${props.atividadeId}/comentarios`)
    if (res.ok) comentarios.value = await res.json()
  } catch { /* silencioso */ }
  finally { comentariosLoading.value = false }
}
async function loadDerivadas() {
  derivadasLoading.value = true
  try {
    const res = await getJson(`/atividades/${props.atividadeId}/derivadas`)
    if (res.ok) derivadas.value = await res.json()
  } catch { /* silencioso */ }
  finally { derivadasLoading.value = false }
}

watch(() => props.atividadeId, (id, old) => {
  if (id && id !== old) {
    atividade.value = props.initial && props.initial.id === id ? { ...props.initial } : null
    editing.value = false
    clearFotos()
    loadAll()
  }
})
onMounted(loadAll)

// ── Compartilhar ─────────────────────────────────────────────────────────────
async function share() {
  if (!atividade.value) return
  const url = window.location.origin + router.resolve({
    name: 'atividade-detail', params: { atividadeId: atividade.value.id },
  }).href
  const titulo = tituloCompartilhar.value
  if (canWebShare()) {
    try { await navigator.share({ title: titulo, text: titulo, url }); return }
    catch (err) { if ((err as Error)?.name === 'AbortError') return }
  }
  const texto = `${titulo}\n${url}`
  if (await copyText(texto)) message.success('Link copiado!')
  else message.info(texto, { duration: 10000 })
}

// ── Visibilidade ─────────────────────────────────────────────────────────────
const visSaving = ref(false)
const visibilityMenuOptions = computed(() => {
  const current = atividade.value?.visibility
  return (['private', 'public'] as Visibility[]).map((level) => ({
    key: level,
    disabled: level === current,
    label: () => h('div', { style: 'display: flex; align-items: center; justify-content: space-between; gap: 16px;' }, [
      h('span', VIS_LABELS[level]),
      h('svg', { viewBox: '0 0 24 24', style: 'width: 14px; height: 14px; flex-shrink: 0;' }, [
        h('path', { fill: 'currentColor', d: VIS_PATHS[level] }),
      ]),
    ]),
  }))
})
function confirmar(title: string, content: string, positiveText = 'Confirmar'): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    dialog.warning({
      title, content, positiveText, negativeText: 'Cancelar',
      onPositiveClick: () => resolve(true), onNegativeClick: () => resolve(false), onClose: () => resolve(false),
    })
  })
}
async function changeVisibility(next: Visibility) {
  const a = atividade.value
  if (!a || next === a.visibility) return
  const current = a.visibility
  const abreMais = current === 'private' && next === 'public'
  if (abreMais) {
    const ok = await confirmar(
      `Mudar visibilidade para "${VIS_LABELS[next]}"?`,
      VIS_DESCRIPTIONS[next] + ' Você pode reverter a qualquer momento.',
    )
    if (!ok) return
  }
  visSaving.value = true
  try {
    const res = await api.put(`/auth/atividades/${a.id}/visibility`, { visibility: next })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(data?.error ?? 'Erro ao alterar visibilidade'); return }
    a.visibility = (data.visibility ?? next) as Visibility
    message.success(`${TIPO_LABELS[a.tipo]} agora é ${VIS_LABELS[a.visibility].toLowerCase()}`)
    await refetch()
  } catch { message.error('Erro de conexão') }
  finally { visSaving.value = false }
}

// ── Fotos ────────────────────────────────────────────────────────────────────
const fotoInputRef = ref<HTMLInputElement | null>(null)
const fotoFiles = ref<File[]>([])
const fotoPreviews = ref<string[]>([])
const fotoDate = ref<number | null>(null)
const fotoUploading = ref(false)
const imagemDeletingId = ref<string | null>(null)

// A seleção pendente é uma camada fechável pelo Voltar do celular — sem isso o
// Voltar fecharia o card inteiro e perderia as fotos escolhidas.
const fotoPendente = computed<boolean>({
  get: () => fotoFiles.value.length > 0,
  set: (v) => { if (!v) clearFotos() },
})
useBackButtonClose(fotoPendente)

function triggerFotoPicker() { fotoInputRef.value?.click() }
async function onFotoSelected(e: Event) {
  const target = e.target as HTMLInputElement
  // Snapshot: `target.files` é uma FileList viva no Chrome; o reset abaixo
  // (que permite escolher o mesmo arquivo de novo) a esvaziaria antes da leitura.
  const picked = Array.from(target.files ?? [])
  target.value = ''
  for (const f of picked) {
    try {
      const blob = await compressImage(f, { maxWidth: 1600, maxHeight: 1600, quality: 0.82 })
      const file = blob instanceof File ? blob : new File([blob], f.name.replace(/\.(heic|heif)$/i, '.jpg'), { type: blob.type || f.type })
      fotoFiles.value.push(file)
      fotoPreviews.value.push(URL.createObjectURL(file))
    } catch { message.error(`Erro ao processar "${f.name}"`) }
  }
}
function removeFotoAt(idx: number) {
  const url = fotoPreviews.value[idx]
  if (url) URL.revokeObjectURL(url)
  fotoFiles.value.splice(idx, 1)
  fotoPreviews.value.splice(idx, 1)
}
function clearFotos() {
  for (const url of fotoPreviews.value) URL.revokeObjectURL(url)
  fotoFiles.value = []
  fotoPreviews.value = []
  fotoDate.value = null
  if (fotoInputRef.value) fotoInputRef.value.value = ''
}
async function uploadOneImage(f: File): Promise<string> {
  const form = new FormData()
  form.append('file', f, f.name)
  const res = await api.postForm('/imagens', form)
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data?.error ?? `Falha ao enviar "${f.name}"`)
  const id = data?.imagem?.id
  if (!id) throw new Error('Resposta inesperada do servidor de imagens')
  return id
}
async function enviarFotos() {
  const a = atividade.value
  if (!a || fotoFiles.value.length === 0) return
  fotoUploading.value = true
  let added = 0
  try {
    for (const f of fotoFiles.value) {
      let imagemId: string
      try { imagemId = await uploadOneImage(f) }
      catch (err) { message.error(`"${f.name}": ${(err as Error).message ?? 'falha no envio'}`); continue }
      // Sem data escolhida, hoje — a foto está sendo adicionada agora.
      const body = { imagem_id: imagemId, data_da_imagem: localISO(fotoDate.value ?? Date.now()) }
      const link = await api.post(`/auth/atividades/${a.id}/imagens`, body)
      if (link.ok) added++
      else message.error(`"${f.name}": falha ao vincular à atividade`)
    }
    clearFotos()
    await loadImagens()
    if (added > 0) {
      message.success(`${added} ${added === 1 ? 'foto adicionada' : 'fotos adicionadas'}`)
      await refetch() // a miniatura da linha pode ter mudado
    }
  } catch { message.error('Erro de conexão') }
  finally { fotoUploading.value = false }
}
async function removeImagem(imagemId: string) {
  const a = atividade.value
  if (!a) return
  const ok = await confirmar('Excluir foto?', 'Esta foto será removida da atividade. Esta ação não pode ser desfeita.', 'Excluir')
  if (!ok) return
  imagemDeletingId.value = imagemId
  try {
    const res = await api.delete(`/auth/atividades/${a.id}/imagens/${imagemId}`)
    if (!res.ok) { message.error('Erro ao excluir foto'); return }
    imagens.value = imagens.value.filter((i) => i.id !== imagemId)
    message.success('Foto excluída')
    await refetch()
  } catch { message.error('Erro de conexão') }
  finally { imagemDeletingId.value = null }
}

// ── Campos (PUT /auth/atividades/:id — patch) ────────────────────────────────
const editing = ref(false)
const saving = ref(false)
const form = ref<{
  data: number | null; quantidade: string; unidadeId: string | null
  subtipo: string | null; lote: string; taxa: string; descricao: string
}>({ data: null, quantidade: '', unidadeId: null, subtipo: null, lote: '', taxa: '', descricao: '' })
const unidades = ref<UnidadeOption[]>([])
const unidadeOptions = computed(() => unidades.value.map((u) => ({ label: u.unidade, value: u.id })))
async function loadUnidades() {
  if (unidades.value.length > 0) return
  try {
    const res = await api.get('/auth/unidades')
    if (res.ok) unidades.value = await res.json()
  } catch { /* silencioso */ }
}
function startEdit() {
  const a = atividade.value
  if (!a) return
  form.value = {
    data: a.data ? Date.parse(a.data.slice(0, 10) + 'T00:00:00') : null,
    quantidade: a.quantidade == null ? '' : String(a.quantidade),
    unidadeId: a.unidade_id ?? a.unidade?.id ?? null,
    subtipo: a.subtipo ?? null,
    lote: a.lote ?? '',
    taxa: a.taxa_germinacao == null ? '' : String(a.taxa_germinacao),
    descricao: a.descricao ?? '',
  }
  editing.value = true
  if (a.tipo === 'colheita') loadUnidades()
}
function cancelEdit() { editing.value = false }
async function saveEdit() {
  const a = atividade.value
  if (!a) return
  const f = form.value
  const patch: Record<string, unknown> = {}
  patch.data = f.data ? localISO(f.data) : null
  patch.descricao = f.descricao.trim() || null
  if (a.tipo === 'colheita') {
    const q = f.quantidade.trim().replace(',', '.')
    if (q && !/^\d+(\.\d+)?$/.test(q)) { message.warning('Quantidade deve ser um número (ex: 1.5)'); return }
    patch.quantidade = q || null
    patch.unidade_id = f.unidadeId
  }
  if (a.tipo === 'fabricacao') {
    patch.subtipo = f.subtipo || null
    patch.lote = f.lote.trim() || null
    if (!ehArtesanal.value) {
      const t = f.taxa.trim().replace(',', '.')
      if (t && !/^\d+(\.\d+)?$/.test(t)) { message.warning('Taxa de germinação deve ser um número (ex: 95)'); return }
      patch.taxa_germinacao = t || null
    }
  }
  saving.value = true
  try {
    const res = await api.put(`/auth/atividades/${a.id}`, patch)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(data?.error ?? data?.details?.[0] ?? 'Erro ao salvar'); return }
    atividade.value = { ...a, ...data }
    editing.value = false
    message.success('Atividade atualizada')
    emit('changed', atividade.value!)
  } catch { message.error('Erro de conexão') }
  finally { saving.value = false }
}

// ── Anotações ────────────────────────────────────────────────────────────────
const showAnotacaoModal = ref(false)
useBackButtonClose(showAnotacaoModal)
const novaAnotacao = ref('')
const novaAnotacaoData = ref<number | null>(null)
const anotacaoPosting = ref(false)
const anotacaoDeletingId = ref<string | null>(null)
async function postAnotacao() {
  const a = atividade.value
  const text = novaAnotacao.value.trim()
  if (!a || !text) return
  anotacaoPosting.value = true
  try {
    const body: Record<string, unknown> = { comentario: text }
    if (novaAnotacaoData.value) body.data_do_comentario = localISO(novaAnotacaoData.value)
    const res = await api.post(`/auth/atividades/${a.id}/comentarios`, body)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(data?.error ?? 'Erro ao adicionar anotação'); return }
    comentarios.value = [...comentarios.value, data]
    novaAnotacao.value = ''
    novaAnotacaoData.value = null
    showAnotacaoModal.value = false
    message.success('Anotação adicionada')
  } catch { message.error('Erro de conexão') }
  finally { anotacaoPosting.value = false }
}
async function removeAnotacao(id: string) {
  const a = atividade.value
  if (!a) return
  anotacaoDeletingId.value = id
  try {
    const res = await api.delete(`/auth/atividades/${a.id}/comentarios/${id}`)
    if (!res.ok) { message.error('Erro ao excluir anotação'); return }
    comentarios.value = comentarios.value.filter((c) => c.id !== id)
    message.success('Anotação excluída')
  } catch { message.error('Erro de conexão') }
  finally { anotacaoDeletingId.value = null }
}

// ── Horas trabalhadas ────────────────────────────────────────────────────────
// Fonte única continua `trabalho_registro` (R$/h de Minhas finanças) — aqui só
// aparecem os registros ligados a esta atividade.
const horasFormAberto = ref(false)
const horasEditandoId = ref<string | null>(null)
const horasForm = ref<{ horas: number | null; nota: string; data: number | null }>({ horas: null, nota: '', data: null })
const horasSaving = ref(false)
const horasRemovingId = ref<string | null>(null)
function abrirHoras(r: RegistroHoras | null = null) {
  horasEditandoId.value = r?.id ?? null
  horasForm.value = {
    horas: r ? Number(r.horas) : null,
    nota: r?.nota ?? '',
    data: r?.data_trabalho ? Date.parse(r.data_trabalho.slice(0, 10) + 'T00:00:00') : null,
  }
  horasFormAberto.value = true
}
function fecharHoras() { horasFormAberto.value = false; horasEditandoId.value = null }
async function salvarHoras() {
  const a = atividade.value
  if (!a) return
  const horas = horasForm.value.horas
  if (horas == null || !(horas > 0)) { message.warning('Informe o tempo trabalhado (maior que zero)'); return }
  const body: Record<string, unknown> = { horas, nota: horasForm.value.nota.trim() || null }
  if (horasForm.value.data) body.data_trabalho = localISO(horasForm.value.data)
  horasSaving.value = true
  try {
    const res = horasEditandoId.value
      ? await api.put(`/auth/gastos/horas/${horasEditandoId.value}`, body)
      : await api.post(`/auth/atividades/${a.id}/horas`, body)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(data?.error ?? 'Erro ao salvar horas'); return }
    message.success(horasEditandoId.value ? 'Horas atualizadas' : 'Horas registradas')
    fecharHoras()
    await refetch()
  } catch { message.error('Erro de conexão') }
  finally { horasSaving.value = false }
}
async function removerHoras(r: RegistroHoras) {
  const ok = await confirmar('Remover registro de horas?', `${r.horas} h serão removidas desta atividade e das suas finanças.`, 'Remover')
  if (!ok) return
  horasRemovingId.value = r.id
  try {
    const res = await api.delete(`/auth/gastos/horas/${r.id}`)
    if (!res.ok) { message.error('Erro ao remover horas'); return }
    message.success('Horas removidas')
    await refetch()
  } catch { message.error('Erro de conexão') }
  finally { horasRemovingId.value = null }
}

// ── Origem (encadeamento) ────────────────────────────────────────────────────
const origemPickAberto = ref(false)
const origemCandidatas = ref<AtividadeRef[]>([])
const origemCandidatasLoading = ref(false)
const origemSelecionadaId = ref<string | null>(null)
const origemSaving = ref(false)
const origemCandidatasOptions = computed(() =>
  origemCandidatas.value.map((c) => ({ label: `${atividadeRotulo(c)} · ${fmtDate(c.data, 'sem data')}`, value: c.id })),
)
async function abrirOrigemPick() {
  const a = atividade.value
  if (!a) return
  origemPickAberto.value = true
  origemSelecionadaId.value = null
  origemCandidatasLoading.value = true
  try {
    // Candidatas: as atividades da mesma planta / do mesmo produto, exceto esta
    // e as que já descendem dela (evita ciclo).
    const path = a.planta_ou_semente_id
      ? `/auth/plantas/${a.planta_ou_semente_id}/atividades`
      : a.produto_artesanal_id ? `/auth/produtos-artesanais/${a.produto_artesanal_id}/atividades` : '/auth/atividades'
    const res = await api.get(path)
    const lista: AtividadeRef[] = res.ok ? await res.json() : []
    const filhas = new Set(derivadas.value.map((d) => d.id))
    origemCandidatas.value = lista.filter((c) => c.id !== a.id && !filhas.has(c.id))
  } catch { origemCandidatas.value = [] }
  finally { origemCandidatasLoading.value = false }
}
async function salvarOrigem() {
  const a = atividade.value
  if (!a || !origemSelecionadaId.value) return
  origemSaving.value = true
  try {
    const res = await api.put(`/auth/atividades/${a.id}/origem`, { origem_id: origemSelecionadaId.value })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(data?.error ?? 'Erro ao vincular origem'); return }
    message.success('Origem vinculada')
    origemPickAberto.value = false
    await refetch()
  } catch { message.error('Erro de conexão') }
  finally { origemSaving.value = false }
}
async function removerOrigem() {
  const a = atividade.value
  if (!a) return
  origemSaving.value = true
  try {
    const res = await api.delete(`/auth/atividades/${a.id}/origem`)
    if (!res.ok) { message.error('Erro ao desvincular origem'); return }
    message.success('Origem desvinculada')
    await refetch()
  } catch { message.error('Erro de conexão') }
  finally { origemSaving.value = false }
}

// ── Excluir (soft) ───────────────────────────────────────────────────────────
const deleting = ref(false)
async function excluir() {
  const a = atividade.value
  if (!a) return
  const ok = await confirmar(`Excluir ${TIPO_LABELS[a.tipo].toLowerCase()}?`, 'O registro vai para "excluídas" e pode ser restaurado depois.', 'Excluir')
  if (!ok) return
  deleting.value = true
  try {
    const res = await api.delete(`/auth/atividades/${a.id}`)
    if (!res.ok) { message.error('Erro ao excluir'); return }
    message.success(`${TIPO_LABELS[a.tipo]} excluída (pode ser restaurada)`)
    emit('deleted', a.id)
  } catch { message.error('Erro de conexão') }
  finally { deleting.value = false }
}

// ── Viewport (padding do card no celular, igual ao modal antigo) ────────────
const isMobileViewport = ref(typeof window !== 'undefined' && window.innerWidth <= 640)
const contentStyle = computed(() => isMobileViewport.value ? { padding: '10px' } : undefined)
const headerStyle = computed(() => isMobileViewport.value ? { padding: '8px 10px' } : undefined)
function syncViewport() { isMobileViewport.value = typeof window !== 'undefined' && window.innerWidth <= 640 }
onMounted(() => window.addEventListener('resize', syncViewport))
onBeforeUnmount(() => { window.removeEventListener('resize', syncViewport); clearFotos() })

const mostraTaxa = computed(() => {
  const a = atividade.value
  return !!a && a.tipo === 'fabricacao' && !ehArtesanal.value && a.taxa_germinacao != null && a.taxa_germinacao !== ''
})
</script>

<template>
  <n-card
    class="detail-modal-card"
    style="width: 560px; max-width: 100vw;"
    :bordered="false"
    size="huge"
    :content-style="contentStyle"
    :header-style="headerStyle"
    :closable="closable"
    @close="emit('close')"
  >
    <template #header>
      <div class="modal-title-header">
        <span class="modal-title-text" style="display: flex; align-items: center; gap: 8px;">
          <svg viewBox="0 0 24 24" style="width: 20px; height: 20px;"><path fill="currentColor" :d="TIPO_ICON_PATHS[tipo]" /></svg>
          <span>{{ rotulo }}</span>
        </span>
        <span v-if="paiLabel" class="modal-title-sub">{{ paiLabel }}</span>
        <div v-if="atividade?.creator" class="modal-creator-chip">
          <UserChip :user="atividade.creator" />
        </div>
      </div>
    </template>

    <n-spin v-if="loading && !atividade" size="large" style="margin: 24px auto; display: block;" />
    <n-empty v-else-if="!atividade" description="Atividade não encontrada" style="margin: 24px 0;">
      <template #extra><slot name="not-found-extra" /></template>
    </n-empty>

    <n-space v-else vertical size="medium">
      <!-- Visibilidade (dir.) — o Compartilhar fica logo abaixo da foto. -->
      <div class="visibility-share-row">
        <n-dropdown v-if="podeEditar" trigger="click" :options="visibilityMenuOptions" @select="(l: string) => changeVisibility(l as Visibility)">
          <n-button text size="small" :loading="visSaving" :title="VIS_LABELS[atividade.visibility]">
            <template #icon>
              <n-icon :size="16"><svg viewBox="0 0 24 24"><path style="fill: #FFC107;" :d="VIS_PATHS[atividade.visibility]" /></svg></n-icon>
            </template>
          </n-button>
        </n-dropdown>
        <n-icon v-else :size="16" :title="VIS_LABELS[atividade.visibility]">
          <svg viewBox="0 0 24 24"><path style="fill: #FFC107;" :d="VIS_PATHS[atividade.visibility]" /></svg>
        </n-icon>
      </div>
      <div v-if="atividade.visibility_creator" style="display: flex; justify-content: flex-end; margin-top: -4px;">
        <span class="visibility-creator-chip" title="Quem definiu a visibilidade atual">
          <UserChip :user="atividade.visibility_creator" />
        </span>
      </div>

      <n-tag v-if="atividade.denounced" type="error" size="small">Denunciada</n-tag>

      <div v-if="atividade.descricao && !editing" class="atividade-detail-desc">{{ atividade.descricao }}</div>

      <!-- Veredito ZARC (só plantio, só quando há veredito real). -->
      <n-alert
        v-if="atividade.tipo === 'plantio' && atividade.zarc && (atividade.zarc.reason === 'ok' || atividade.zarc.reason === 'out_of_window')"
        :type="atividade.zarc.reason === 'ok' ? 'success' : 'warning'"
        :title="atividade.zarc.reason === 'ok' ? '✅ Dentro da janela de plantio ZARC' : '⚠️ Fora da janela de plantio ZARC'"
      >
        <div>
          Plantado no {{ atividade.zarc.decendio_label }} em
          {{ atividade.zarc.municipio_nome }}<span v-if="atividade.zarc.uf">/{{ atividade.zarc.uf }}</span>.
        </div>
        <div v-if="atividade.zarc.reason === 'ok'" style="margin-top: 4px;">
          Risco climático: <strong>{{ atividade.zarc.risco_pct }}%</strong> (safra {{ atividade.zarc.safra }}).
        </div>
        <div v-else style="margin-top: 4px;">
          Esta data não consta nas janelas recomendadas pelo ZARC para esta cultura, município e solo (safra {{ atividade.zarc.safra }}).
        </div>
      </n-alert>

      <!-- Galeria -->
      <n-spin v-if="imagensLoading" />
      <template v-else>
        <div v-if="imagens.length > 0" class="atividade-detail-gallery" :style="isMobileViewport ? 'margin: 0 -10px; width: calc(100% + 20px); border-radius: 0;' : ''">
          <n-carousel :show-dots="imagens.length > 1" :show-arrow="imagens.length > 1" :autoplay="false" class="atividade-detail-carousel carousel-fit">
            <div v-for="img in imagens" :key="img.id" class="atividade-detail-slide">
              <ImagemOuVideo :imagem="img.imagem" />
              <div class="atividade-detail-slide-date">
                {{ fmtDate(img.data_da_imagem ?? atividade.data ?? img.created_at) }}
                <div v-if="img.creator" class="atividade-detail-slide-author"><UserChip :user="img.creator" /></div>
              </div>
              <n-button
                v-if="podeEditar" circle size="small" type="error" class="atividade-detail-slide-delete"
                :loading="imagemDeletingId === img.id" title="Excluir foto" @click="removeImagem(img.id)"
              >
                <template #icon><n-icon><svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z"/></svg></n-icon></template>
              </n-button>
            </div>
          </n-carousel>
        </div>
        <div v-else class="atividade-detail-photo-empty">
          {{ tipo === 'plantio' ? '🌱' : tipo === 'colheita' ? '🌾' : '🧪' }} Nenhuma foto ainda
        </div>
      </template>

      <!-- Compartilhar — logo abaixo da foto, à direita. -->
      <div class="share-row">
        <n-button text size="small" title="Compartilhar esta atividade" @click="share">
          <template #icon>
            <n-icon :size="16"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M18 16.08c-.76 0-1.44.3-1.96.77L8.91 12.7c.05-.23.09-.46.09-.7s-.04-.47-.09-.7l7.05-4.11c.54.5 1.25.81 2.04.81 1.66 0 3-1.34 3-3s-1.34-3-3-3-3 1.34-3 3c0 .24.04.47.09.7L8.04 9.81C7.5 9.31 6.79 9 6 9c-1.66 0-3 1.34-3 3s1.34 3 3 3c.79 0 1.5-.31 2.04-.81l7.12 4.16c-.05.21-.08.43-.08.65 0 1.61 1.31 2.92 2.92 2.92s2.92-1.31 2.92-2.92-1.31-2.92-2.92-2.92z"/></svg></n-icon>
          </template>
          Compartilhar
        </n-button>
      </div>

      <!-- + foto / + vídeo (dono) -->
      <template v-if="podeEditar">
        <input ref="fotoInputRef" type="file" accept="image/*" multiple style="display: none;" @change="onFotoSelected" />
        <div v-if="fotoFiles.length > 0" class="atividade-detail-add-photo">
          <div class="multi-photo-preview">
            <div v-for="(_, i) in fotoFiles" :key="i" class="multi-photo-thumb">
              <img :src="fotoPreviews[i]" alt="Pré-visualização" />
              <n-button circle size="tiny" type="error" :disabled="fotoUploading" class="multi-photo-remove" title="Remover" @click="removeFotoAt(i)">✕</n-button>
            </div>
            <n-button class="multi-photo-add" :disabled="fotoUploading" @click="triggerFotoPicker">+</n-button>
          </div>
          <n-space vertical size="small" style="margin-top: 8px;">
            <n-text depth="3" style="font-size: 0.8rem;">
              Data {{ fotoFiles.length === 1 ? 'da foto' : `das ${fotoFiles.length} fotos` }} (opcional)
            </n-text>
            <n-date-picker v-model:value="fotoDate" type="date" :disabled="fotoUploading" format="dd/MM/yyyy" clearable />
            <div class="foto-picker-acoes">
              <n-button size="small" :disabled="fotoUploading" @click="clearFotos">Cancelar</n-button>
              <n-button size="small" type="primary" :loading="fotoUploading" @click="enviarFotos">
                Enviar {{ fotoFiles.length === 1 ? 'foto' : `${fotoFiles.length} fotos` }}
              </n-button>
            </div>
          </n-space>
        </div>
        <div v-else style="display: flex; justify-content: center;">
          <n-button type="primary" :disabled="fotoUploading" @click="triggerFotoPicker">
            <n-icon style="vertical-align: middle;"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M4,4H7L9,2H15L17,4H20A2,2 0 0,1 22,6V18A2,2 0 0,1 20,20H4A2,2 0 0,1 2,18V6A2,2 0 0,1 4,4M12,7A5,5 0 0,0 7,12A5,5 0 0,0 12,17A5,5 0 0,0 17,12A5,5 0 0,0 12,7M12,9A3,3 0 0,1 15,12A3,3 0 0,1 12,15A3,3 0 0,1 9,12A3,3 0 0,1 12,9Z"/></svg></n-icon>
            <span style="font-weight: 700; margin-left: 6px;">+ foto</span>
          </n-button>
        </div>
        <AdicionarVideoDoYoutube :attach-url="`/auth/atividades/${atividade.id}/imagens`" :disabled="fotoUploading" @added="loadImagens(); refetch()" />
      </template>

      <!-- Campos: leitura (com lápis na linha da data, que sempre aparece) ou editor inline. -->
      <template v-if="!editing">
        <div class="modal-date-stamp" style="justify-content: flex-start;">
          <span class="modal-date-stamp-label">Data:</span>
          <span class="atividade-detail-value">{{ fmtDate(atividade.data) }}</span>
          <n-button v-if="podeEditar" text size="tiny" class="inline-edit-pencil" title="Editar" @click="startEdit">
            <template #icon><n-icon :size="14"><svg viewBox="0 0 24 24"><path fill="#FFC107" d="M20.71,7.04C21.1,6.65 21.1,6 20.71,5.63L18.37,3.29C18,2.9 17.35,2.9 16.96,3.29L15.12,5.12L18.87,8.87M3,17.25V21H6.75L17.81,9.93L14.06,6.18L3,17.25Z"/></svg></n-icon></template>
          </n-button>
        </div>
        <div v-if="atividade.tipo === 'colheita'" class="modal-date-stamp" style="justify-content: flex-start;">
          <span class="modal-date-stamp-label">Quantidade colhida:</span>
          <span class="atividade-detail-value">
            {{ atividade.quantidade ?? '—' }}<span v-if="atividade.unidade" style="margin-left: 4px;">{{ atividade.unidade.unidade }}</span>
          </span>
        </div>
        <template v-if="atividade.tipo === 'fabricacao'">
          <div v-if="atividade.subtipo" class="modal-date-stamp" style="justify-content: flex-start;">
            <span class="modal-date-stamp-label">Tipo:</span>
            <span class="atividade-detail-value">{{ subtipoLabel(atividade.subtipo) }}</span>
          </div>
          <!-- Cada linha some sozinha quando nunca foi preenchida — nada de "—". -->
          <div v-if="mostraTaxa" class="modal-date-stamp" style="justify-content: flex-start;">
            <span class="modal-date-stamp-label">Taxa de germinação:</span>
            <span class="atividade-detail-value">{{ atividade.taxa_germinacao }}%</span>
          </div>
          <div v-if="atividade.lote" class="modal-date-stamp" style="justify-content: flex-start;">
            <span class="modal-date-stamp-label">Lote:</span>
            <span class="atividade-detail-value">{{ atividade.lote }}</span>
          </div>
        </template>
        <div v-if="!grupoContexto && atividade.horas != null && Number(atividade.horas) > 0" class="modal-date-stamp" style="justify-content: flex-start;">
          <span class="modal-date-stamp-label">Horas trabalhadas:</span>
          <span class="atividade-detail-value">{{ atividade.horas }} h</span>
        </div>
      </template>
      <div v-else class="atividade-edit-form">
        <n-date-picker v-model:value="form.data" type="date" :disabled="saving" format="dd/MM/yyyy" clearable placeholder="Data" />
        <div v-if="atividade.tipo === 'colheita'" class="qty-row">
          <n-input v-model:value="form.quantidade" size="small" placeholder="Quantidade (ex: 1.5)" :disabled="saving" class="qty-input" />
          <n-select v-model:value="form.unidadeId" size="small" :options="unidadeOptions" :disabled="saving" placeholder="unidade" clearable filterable class="qty-unit-select" />
        </div>
        <template v-if="atividade.tipo === 'fabricacao'">
          <n-select v-model:value="form.subtipo" :options="SUBTIPO_SUGESTOES" size="small" placeholder="Tipo de fabricação" clearable filterable tag :disabled="saving" />
          <n-space :wrap="false" style="gap: 4px;">
            <n-input v-if="!ehArtesanal" v-model:value="form.taxa" size="small" placeholder="Germinação % (ex: 95)" :disabled="saving" />
            <n-input v-model:value="form.lote" size="small" placeholder="Lote" :disabled="saving" />
          </n-space>
        </template>
        <n-input v-model:value="form.descricao" type="textarea" size="small" placeholder="Descrição (opcional)" :disabled="saving" :autosize="{ minRows: 2, maxRows: 6 }" maxlength="5000" />
        <n-space justify="center" style="gap: 4px;">
          <n-button size="tiny" type="primary" :loading="saving" @click="saveEdit">Salvar</n-button>
          <n-button size="tiny" :disabled="saving" @click="cancelEdit">Cancelar</n-button>
        </n-space>
      </div>

      <!-- Anotações -->
      <div class="atividade-section-header">
        <span>
          <svg viewBox="0 0 24 24" style="width: 18px; height: 18px;"><path fill="currentColor" d="M20,2H4A2,2 0 0,0 2,4V22L6,18H20A2,2 0 0,0 22,16V4A2,2 0 0,0 20,2Z"/></svg>
          Anotações ({{ comentarios.length }})
        </span>
      </div>
      <n-spin v-if="comentariosLoading" />
      <template v-else>
        <n-empty v-if="comentarios.length === 0" description="Nenhuma anotação ainda" size="small" />
        <div v-else class="atividade-comentarios-list">
          <div v-for="c in comentarios" :key="c.id" class="atividade-comentario-row">
            <div class="atividade-comentario-meta">
              <UserChip :user="c.creator" />
              <span v-if="c.data_do_comentario" class="atividade-comentario-date">{{ fmtDate(c.data_do_comentario) }}</span>
              <span v-else class="atividade-comentario-date-empty">sem data</span>
              <n-button v-if="podeEditar" circle size="tiny" type="error" title="Excluir anotação" :loading="anotacaoDeletingId === c.id" @click="removeAnotacao(c.id)">
                <template #icon><n-icon><svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z"/></svg></n-icon></template>
              </n-button>
            </div>
            <div class="atividade-comentario-text">{{ c.comentario }}</div>
          </div>
        </div>
      </template>
      <div v-if="podeEditar" style="display: flex; justify-content: center; margin-top: 12px;">
        <n-button size="small" type="primary" @click="showAnotacaoModal = true">+ anotação</n-button>
      </div>

      <!-- Horas trabalhadas — só na lente pessoal (D42: o grupo não registra horas). -->
      <template v-if="!grupoContexto">
      <div class="atividade-section-header">
        <span>
          <svg viewBox="0 0 24 24" style="width: 18px; height: 18px;"><path fill="currentColor" d="M12,20A8,8 0 0,0 20,12A8,8 0 0,0 12,4A8,8 0 0,0 4,12A8,8 0 0,0 12,20M12,2A10,10 0 0,1 22,12A10,10 0 0,1 12,22C6.47,22 2,17.5 2,12A10,10 0 0,1 12,2M12.5,7V12.25L17,14.92L16.25,16.15L11,13V7H12.5Z"/></svg>
          Horas trabalhadas<template v-if="totalHoras > 0"> ({{ totalHoras }} h)</template>
        </span>
      </div>
      <n-empty v-if="registrosHoras.length === 0 && !horasFormAberto" description="Nenhuma hora registrada" size="small" />
      <div v-else-if="registrosHoras.length > 0" class="atividade-horas-list">
        <div v-for="r in registrosHoras" :key="r.id" class="atividade-horas-row">
          <span class="atividade-horas-qtd">{{ r.horas }} h</span>
          <span class="atividade-horas-data">{{ fmtDate(r.data_trabalho, 'sem data') }}</span>
          <span v-if="r.nota" class="atividade-horas-nota">{{ r.nota }}</span>
          <span v-if="podeEditar" class="atividade-horas-acoes">
            <n-button text size="tiny" title="Editar" @click="abrirHoras(r)">✎</n-button>
            <n-button text size="tiny" type="error" title="Remover" :loading="horasRemovingId === r.id" @click="removerHoras(r)">✕</n-button>
          </span>
        </div>
      </div>
      <div v-if="podeEditar && horasFormAberto" class="atividade-edit-form">
        <n-space :wrap="false" style="gap: 4px;">
          <InputHorasMinutos v-model:value="horasForm.horas" size="small" :disabled="horasSaving" style="max-width: 200px;" />
          <n-date-picker v-model:value="horasForm.data" type="date" size="small" :disabled="horasSaving" format="dd/MM/yyyy" clearable placeholder="Data" />
        </n-space>
        <n-input v-model:value="horasForm.nota" size="small" placeholder="Nota (opcional)" :disabled="horasSaving" maxlength="200" />
        <n-space justify="center" style="gap: 4px;">
          <n-button size="tiny" type="primary" :loading="horasSaving" @click="salvarHoras">Salvar</n-button>
          <n-button size="tiny" :disabled="horasSaving" @click="fecharHoras">Cancelar</n-button>
        </n-space>
      </div>
      <div v-else-if="podeEditar" style="display: flex; justify-content: center; margin-top: 8px;">
        <n-button size="small" type="primary" @click="abrirHoras()">+ horas</n-button>
      </div>
      </template>

      <!-- Finanças — só o modal fornece; a página compartilhável não. -->
      <slot name="gastos" :atividade="atividade" :pode-editar="podeEditar" />

      <!-- Origem -->
      <div class="atividade-section-header">
        <span>
          <svg viewBox="0 0 24 24" style="width: 18px; height: 18px;"><path fill="currentColor" d="M10.59,13.41C11,13.8 11,14.44 10.59,14.83C10.2,15.22 9.56,15.22 9.17,14.83C7.22,12.88 7.22,9.71 9.17,7.76V7.76L12.71,4.22C14.66,2.27 17.83,2.27 19.78,4.22C21.73,6.17 21.73,9.34 19.78,11.29L18.29,12.78C18.3,11.96 18.17,11.14 17.89,10.36L18.36,9.88C19.54,8.71 19.54,6.81 18.36,5.64C17.19,4.46 15.29,4.46 14.12,5.64L10.59,9.17C9.41,10.34 9.41,12.24 10.59,13.41M13.41,9.17C13.8,8.78 14.44,8.78 14.83,9.17C16.78,11.12 16.78,14.29 14.83,16.24V16.24L11.29,19.78C9.34,21.73 6.17,21.73 4.22,19.78C2.27,17.83 2.27,14.66 4.22,12.71L5.71,11.22C5.7,12.04 5.83,12.86 6.11,13.65L5.64,14.12C4.46,15.29 4.46,17.19 5.64,18.36C6.81,19.54 8.71,19.54 9.88,18.36L13.41,14.83C14.59,13.66 14.59,11.76 13.41,10.59C13,10.2 13,9.56 13.41,9.17Z"/></svg>
          Origem ({{ atividade.origem ? 1 : 0 }})
        </span>
      </div>
      <div v-if="atividade.origem" class="plantio-row plantio-row-clickable" role="button" tabindex="0" @click="emit('open-atividade', atividade.origem!.id)" @keyup.enter="emit('open-atividade', atividade.origem!.id)">
        <div class="plantio-row-thumb">
          <img v-if="atividade.origem.imagem_url" :src="atividade.origem.imagem_url" alt="" />
          <n-icon v-else :size="24" class="plantio-row-emoji-icon"><svg viewBox="0 0 24 24"><path fill="currentColor" :d="TIPO_ICON_PATHS[atividade.origem.tipo]" /></svg></n-icon>
        </div>
        <div class="plantio-row-body">
          <div class="plantio-row-meta">
            <n-tag size="tiny" :bordered="false">{{ atividadeRotulo(atividade.origem) }}</n-tag>
            <span class="plantio-row-date">{{ fmtDate(atividade.origem.data, 'Data não informada') }}</span>
            <UserChip v-if="atividade.origem.creator" :user="atividade.origem.creator" />
          </div>
          <div v-if="atividade.origem.descricao" class="plantio-row-desc">{{ atividade.origem.descricao }}</div>
        </div>
        <n-button v-if="podeEditar" circle size="tiny" type="error" class="plantio-row-action" title="Desvincular origem" :loading="origemSaving" @click.stop="removerOrigem">
          <template #icon><n-icon><svg viewBox="0 0 24 24"><path fill="#000" d="M19,6.41L17.59,5L12,10.59L6.41,5L5,6.41L10.59,12L5,17.59L6.41,19L12,13.41L17.59,19L19,17.59L13.41,12L19,6.41Z"/></svg></n-icon></template>
        </n-button>
      </div>
      <template v-else>
        <n-empty v-if="!origemPickAberto" description="Sem origem vinculada" size="small" />
        <div v-if="podeEditar && !origemPickAberto" style="display: flex; justify-content: center; margin-top: 8px;">
          <n-button size="small" type="primary" @click="abrirOrigemPick">vincular origem</n-button>
        </div>
        <div v-if="podeEditar && origemPickAberto" class="atividade-edit-form">
          <n-select v-model:value="origemSelecionadaId" :options="origemCandidatasOptions" :loading="origemCandidatasLoading" size="small" placeholder="Escolha a atividade de origem" filterable clearable />
          <n-space justify="center" style="gap: 4px;">
            <n-button size="tiny" type="primary" :disabled="!origemSelecionadaId" :loading="origemSaving" @click="salvarOrigem">Vincular</n-button>
            <n-button size="tiny" :disabled="origemSaving" @click="origemPickAberto = false">Cancelar</n-button>
          </n-space>
        </div>
      </template>

      <!-- Derivadas -->
      <div class="atividade-section-header">
        <span>
          <svg viewBox="0 0 24 24" style="width: 18px; height: 18px;"><path fill="currentColor" d="M13,3V9H21V3M13,21H21V11H13M3,21H11V15H3M3,13H11V3H3V13Z"/></svg>
          Derivadas ({{ derivadas.length }})
        </span>
      </div>
      <n-spin v-if="derivadasLoading" size="small" />
      <template v-else>
        <n-empty v-if="derivadas.length === 0" description="Nenhuma atividade derivada" size="small" />
        <div v-else>
          <div v-for="d in derivadas" :key="d.id" class="plantio-row plantio-row-clickable" role="button" tabindex="0" @click="emit('open-atividade', d.id)" @keyup.enter="emit('open-atividade', d.id)">
            <div class="plantio-row-thumb">
              <img v-if="d.imagem_url" :src="d.imagem_url" alt="" />
              <n-icon v-else :size="24" class="plantio-row-emoji-icon"><svg viewBox="0 0 24 24"><path fill="currentColor" :d="TIPO_ICON_PATHS[d.tipo]" /></svg></n-icon>
            </div>
            <div class="plantio-row-body">
              <div class="plantio-row-meta">
                <n-tag size="tiny" :bordered="false">{{ atividadeRotulo(d) }}</n-tag>
                <span class="plantio-row-date">{{ fmtDate(d.data, 'Data não informada') }}</span>
                <span v-if="d.tipo === 'colheita' && d.quantidade != null" class="colheita-qty">{{ d.quantidade }}{{ d.unidade ? ` ${d.unidade.unidade}` : '' }}</span>
                <UserChip v-if="d.creator" :user="d.creator" />
              </div>
              <div v-if="d.descricao" class="plantio-row-desc">{{ d.descricao }}</div>
            </div>
            <svg class="plantio-row-action" :title="VIS_LABELS[d.visibility]" viewBox="0 0 24 24" style="width: 14px; height: 14px; opacity: 0.6;">
              <path fill="currentColor" :d="VIS_PATHS[d.visibility]" />
            </svg>
          </div>
        </div>
        <div v-if="podeEditar" style="display: flex; justify-content: center; margin-top: 8px;">
          <n-button size="small" type="primary" @click="emit('create-derivada', atividade)">+ atividade derivada</n-button>
        </div>
      </template>

      <div v-if="podeEditar" style="display: flex; justify-content: center; margin-top: 12px;">
        <n-button size="small" type="error" tertiary :loading="deleting" @click="excluir">Excluir {{ TIPO_LABELS[tipo].toLowerCase() }}</n-button>
      </div>
    </n-space>

    <!-- + anotação -->
    <n-modal v-model:show="showAnotacaoModal" :mask-closable="!anotacaoPosting">
      <n-card style="width: 440px;" :bordered="false" size="huge" role="dialog" aria-modal="true">
        <template #header><span style="font-size: 1rem; font-weight: 600;">+ anotação</span></template>
        <template #header-extra>
          <n-button text :disabled="anotacaoPosting" @click="showAnotacaoModal = false">
            <span style="font-size: 2rem; line-height: 1; font-weight: 300;">✕</span>
          </n-button>
        </template>
        <n-space vertical size="medium">
          <n-date-picker v-model:value="novaAnotacaoData" type="date" :disabled="anotacaoPosting" format="dd/MM/yyyy" placeholder="Data da anotação (opcional)" clearable />
          <n-input v-model:value="novaAnotacao" type="textarea" placeholder="Escreva uma anotação sobre esta atividade..." :disabled="anotacaoPosting" :autosize="{ minRows: 3, maxRows: 8 }" maxlength="5000" show-count />
          <n-button type="primary" block :loading="anotacaoPosting" :disabled="!novaAnotacao.trim()" @click="postAnotacao">+ anotação</n-button>
        </n-space>
      </n-card>
    </n-modal>
  </n-card>
</template>

<style scoped lang="sass">
// Todo botão do card em negrito — inclusive os do slot #gastos, que rendem no
// escopo do pai mas vivem dentro desta raiz no DOM (:deep alcança).
.detail-modal-card :deep(.n-button)
  font-weight: 700

.detail-modal-card
  background-color: #101014 !important
  @media (max-width: 640px)
    border-radius: 0
    border: none
    box-shadow: none
    margin: 0
    max-width: 100vw
    width: 100vw

:deep(.detail-modal-card .n-card-header__main)
  font-weight: 700 !important
  font-size: 1.5rem !important

:deep(.detail-modal-card .n-card-header)
  @media (max-width: 640px)
    padding: 8px 10px

// Cabeçalho centralizado: tipo da atividade e nome da planta/produto, ambos
// como títulos em negrito.
.modal-title-header
  display: flex
  flex-direction: column
  align-items: center
  text-align: center
  width: 100%
  gap: 2px

.modal-title-text
  font-size: 1.25rem
  font-weight: 700
  justify-content: center

.modal-title-sub
  font-size: 1.1rem
  font-weight: 700
  color: rgba(255, 255, 255, 0.85)

.modal-creator-chip
  display: flex
  justify-content: center
  align-items: baseline
  margin-top: 4px

.visibility-share-row
  display: flex
  justify-content: flex-end
  align-items: center
  gap: 8px
  flex-wrap: wrap

.share-row
  display: flex
  justify-content: flex-end
  margin-top: -6px

.visibility-creator-chip
  display: inline-flex
  align-items: baseline

.modal-date-stamp
  display: flex
  justify-content: center
  align-items: baseline
  gap: 6px
  margin-top: 4px

.modal-date-stamp-label
  font-size: 14px
  font-weight: 700
  color: rgba(255, 255, 255, 0.82)

.atividade-detail-value
  font-weight: 400
  font-size: 0.95rem
  color: rgba(255, 255, 255, 0.7)

.inline-edit-pencil
  margin-left: 6px
  opacity: 0.6
  font-size: 0.85rem
  &:hover
    opacity: 1

.atividade-edit-form
  display: flex
  flex-direction: column
  gap: 6px

.qty-row
  display: flex
  gap: 8px
  align-items: stretch
.qty-input
  flex: 1 1 auto
  min-width: 0
.qty-unit-select
  flex: 0 0 140px

.atividade-section-header
  display: flex
  justify-content: space-between
  align-items: center
  font-size: 0.8rem
  font-weight: bold
  color: rgba(255, 255, 255, 0.6)
  margin-top: 40px
  margin-bottom: 6px
  gap: 8px
  border-top: 1px solid rgba(255, 255, 255, 0.1)
  padding-top: 14px
  > span
    display: flex
    align-items: center
    gap: 6px

.plantio-row
  display: flex
  gap: 10px
  align-items: flex-start
  padding: 6px 0
  border-bottom: 1px dashed rgba(255, 255, 255, 0.05)
  &:last-child
    border-bottom: none

.plantio-row-clickable
  cursor: pointer
  transition: background-color 0.15s ease
  border-radius: 4px
  padding: 6px 8px
  margin: 0 -8px
  &:hover
    background-color: rgba(255, 255, 255, 0.04)
  &:focus-visible
    outline: 2px solid rgba(64, 158, 255, 0.5)
    outline-offset: 1px

.plantio-row-thumb
  width: 40px
  height: 40px
  border-radius: 4px
  overflow: hidden
  background-color: rgba(255, 255, 255, 0.05)
  display: flex
  align-items: center
  justify-content: center
  flex-shrink: 0
  img
    width: 100%
    height: 100%
    object-fit: cover
    display: block

.plantio-row-emoji-icon
  opacity: 0.6

.plantio-row-body
  flex: 1
  min-width: 0

.plantio-row-meta
  display: flex
  align-items: center
  gap: 8px
  font-size: 0.85rem
  flex-wrap: wrap

.plantio-row-date
  font-weight: 500

.plantio-row-desc
  margin-top: 2px
  font-size: 0.8rem
  color: rgba(255, 255, 255, 0.6)
  white-space: pre-wrap
  word-wrap: break-word

.plantio-row-action
  align-self: center
  flex-shrink: 0

.colheita-qty
  display: inline-block
  padding: 1px 6px
  border-radius: 3px
  background-color: rgba(255, 255, 255, 0.05)
  font-size: 0.8rem

.atividade-detail-desc
  font-size: 0.95rem
  white-space: pre-wrap
  word-wrap: break-word
  line-height: 1.5

.atividade-detail-photo-empty
  text-align: center
  font-size: 1rem
  opacity: 0.5
  padding: 2rem 0

.atividade-detail-gallery
  width: 100%
  border-radius: 6px
  overflow: hidden
  background-color: rgba(255, 255, 255, 0.05)

// O carrossel assume a proporção da própria foto (.carousel-fit* em
// style.css); 320px é só a altura de descanso até a primeira foto medir.
:deep(.atividade-detail-carousel)
  width: 100%
  min-height: 320px

.atividade-detail-slide
  width: 100%
  position: relative
  :deep(.imagem-ou-video)
    height: auto
  :deep(img)
    display: block
    width: 100%
    height: auto
    max-width: 100%
    max-height: 70vh
    object-fit: contain
  // Embed do YouTube não tem tamanho intrínseco — mantém uma caixa real.
  :deep(.iov-frame)
    aspect-ratio: 16 / 9
    height: auto

.atividade-detail-slide-date
  position: absolute
  top: 8px
  left: 8px
  background: rgba(0, 0, 0, 0.6)
  color: #fff
  font-size: 0.8rem
  padding: 4px 8px
  border-radius: 4px
  z-index: 1

.atividade-detail-slide-author
  margin-top: 2px
  font-size: 0.72rem
  opacity: 0.9

.atividade-detail-slide-delete
  position: absolute
  top: 8px
  right: 8px
  z-index: 2
  opacity: 0.85
  &:hover
    opacity: 1

.atividade-detail-add-photo
  border: 1px dashed rgba(255, 255, 255, 0.15)
  border-radius: 6px
  padding: 10px
  background-color: rgba(255, 255, 255, 0.02)

.multi-photo-preview
  display: flex
  flex-wrap: wrap
  gap: 8px
  align-items: center

.multi-photo-thumb
  position: relative
  width: 72px
  height: 72px
  border-radius: 6px
  overflow: hidden
  img
    width: 100%
    height: 100%
    object-fit: cover
    display: block

.multi-photo-remove
  position: absolute
  top: 2px
  right: 2px

.multi-photo-add
  width: 72px
  height: 72px
  font-size: 1.5rem

// Rodapé do seletor "+ foto": flex simples para o space-around ocupar a
// largura toda; a margem afasta os botões do campo de data acima.
.foto-picker-acoes
  display: flex
  justify-content: space-around
  align-items: center
  gap: 8px
  width: 100%
  margin-top: 14px

.atividade-comentarios-list
  display: flex
  flex-direction: column
  gap: 10px

.atividade-comentario-row
  background-color: rgba(255, 255, 255, 0.04)
  padding: 8px 10px
  border-radius: 4px

.atividade-comentario-meta
  display: flex
  justify-content: flex-start
  align-items: center
  gap: 6px
  margin-bottom: 4px
  flex-wrap: wrap

.atividade-comentario-date
  font-size: 0.8rem
  font-weight: 500

.atividade-comentario-date-empty
  font-size: 0.8rem
  color: rgba(255, 255, 255, 0.4)
  font-style: italic

.atividade-comentario-text
  font-size: 0.9rem
  white-space: pre-wrap
  word-wrap: break-word
  line-height: 1.4

.atividade-horas-list
  display: flex
  flex-direction: column
  gap: 4px

.atividade-horas-row
  display: flex
  align-items: center
  gap: 8px
  font-size: 0.85rem
  padding: 4px 8px
  border-radius: 4px
  background-color: rgba(255, 255, 255, 0.04)
  flex-wrap: wrap

.atividade-horas-qtd
  font-weight: 600
  min-width: 48px

.atividade-horas-data
  color: rgba(255, 255, 255, 0.6)

.atividade-horas-nota
  flex: 1
  min-width: 0
  color: rgba(255, 255, 255, 0.75)
  white-space: pre-wrap
  word-wrap: break-word

.atividade-horas-acoes
  margin-left: auto
  display: inline-flex
  gap: 4px
</style>
