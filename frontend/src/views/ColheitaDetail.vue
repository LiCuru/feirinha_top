<template>
  <div class="detail-page">
    <n-button text size="small" class="back-btn" @click="goBack">← Voltar</n-button>

    <n-spin v-if="loading" size="large" style="margin-top: 24px;" />

    <n-empty v-else-if="!colheita" description="Colheita não encontrada" style="margin-top: 24px;">
      <template #extra>
        <n-button @click="goToPlantas">{{ authStore.isAuthenticated ? 'Ir para minhas plantas' : 'Ir para a feirinha' }}</n-button>
      </template>
    </n-empty>

    <!-- Read-only shareable view: same component the MinhasPlantas modal uses,
         minus the owner-control slots and the #gastos slot (no finances here). -->
    <ColheitaDetailView
      v-else
      class="detail-card"
      :colheita="colheita"
      :imagens="imagens"
      :imagens-loading="imagensLoading"
      :comentarios="comentarios"
      :comentarios-loading="comentariosLoading"
      :processamentos="processamentos"
      :processamentos-loading="processamentosLoading"
      @share="share"
      @open-plantio="(id) => goToPlantio(id)"
      @open-processamento="(pr) => goToProcessamento(pr.id)"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useMessage } from 'naive-ui'
import { api } from '../utils/api'
import { useAuthStore } from '../stores/AuthStore'
import API_BASE from '../environment/environment'
import { copyText, canWebShare } from '../utils/clipboard'
import ColheitaDetailView from '../components/ColheitaDetailView.vue'

type Visibility = 'private' | 'public' | 'super_public'

interface UnidadeOption { id: string; unidade: string }
interface UserChipShape { id: string; username_slug: string | null; nome: string | null }

interface ColheitaFull {
  id: string
  data_colheita: string | null
  quantidade_colhida: number | string | null
  unidade_id: string | null
  descricao: string | null
  visibility: Visibility
  denounced: boolean
  created_by: string
  is_owner: boolean
  plantio: {
    id: string
    data_plantio: string | null
    descricao: string | null
    visibility?: Visibility
    imagem_url?: string | null
    creator: UserChipShape | null
  } | null
  unidade: UnidadeOption | null
  creator: UserChipShape | null
}

interface ColheitaImagemFull {
  id: string
  data_da_imagem: string | null
  created_at: string
  imagem: { id: string; imagem_url: string; video_url?: string | null }
  creator: UserChipShape | null
}

interface ColheitaComentarioItem {
  id: string
  comentario: string
  data_do_comentario: string | null
  created_by: string
  created_at: string
  creator: UserChipShape | null
}

interface ProcessamentoSummary {
  id: string
  tipo: string | null
  data_processamento: string | null
  taxa_germinacao: number | string | null
  lote: string | null
  descricao: string | null
  visibility: Visibility
  imagem_url: string | null
  creator: UserChipShape | null
}

const route = useRoute()
const router = useRouter()
const message = useMessage()
const authStore = useAuthStore()

// Deslogado (vitrine pública), busca os endpoints públicos — o backend abre só
// registros super_public (os linkados em anúncios). Logado, os /auth/ normais.
function getJson(path: string): Promise<Response> {
  return authStore.isAuthenticated
    ? api.get(`/auth${path}`)
    : fetch(`${API_BASE}${path}`)
}

const loading = ref(true)
const colheita = ref<ColheitaFull | null>(null)
const imagens = ref<ColheitaImagemFull[]>([])
const imagensLoading = ref(false)
const comentarios = ref<ColheitaComentarioItem[]>([])
const comentariosLoading = ref(false)
const processamentos = ref<ProcessamentoSummary[]>([])
const processamentosLoading = ref(false)

async function loadAll(colheitaId: string) {
  loading.value = true
  colheita.value = null
  imagens.value = []
  comentarios.value = []
  try {
    const res = await getJson(`/colheitas/${colheitaId}`)
    if (!res.ok) {
      if (res.status === 404) message.error('Colheita não encontrada')
      else if (res.status === 403) message.error('Você não tem permissão para ver esta colheita')
      else message.error('Erro ao carregar colheita')
      return
    }
    colheita.value = await res.json()
    loadImagens(colheitaId)
    loadComentarios(colheitaId)
    loadProcessamentos(colheitaId)
  } catch {
    message.error('Erro de conexão')
  } finally {
    loading.value = false
  }
}

async function loadProcessamentos(colheitaId: string) {
  processamentosLoading.value = true
  try {
    const res = await getJson(`/colheitas/${colheitaId}/processamentos`)
    if (res.ok) processamentos.value = await res.json()
  } catch { /* silent */ }
  finally { processamentosLoading.value = false }
}

async function loadImagens(colheitaId: string) {
  imagensLoading.value = true
  try {
    const res = await getJson(`/colheitas/${colheitaId}/imagens`)
    if (res.ok) imagens.value = await res.json()
  } catch { /* silent */ }
  finally { imagensLoading.value = false }
}

async function loadComentarios(colheitaId: string) {
  comentariosLoading.value = true
  try {
    const res = await getJson(`/colheitas/${colheitaId}/comentarios`)
    if (res.ok) comentarios.value = await res.json()
  } catch { /* silent */ }
  finally { comentariosLoading.value = false }
}

function goBack() {
  if (window.history.length > 1) router.back()
  else goToPlantas()
}
// Deslogado não tem "minhas plantas" — o lar é a aba Feirinha da vitrine.
function goToPlantas() {
  if (authStore.isAuthenticated) router.push('/plantas')
  else router.push({ name: 'login', query: { tab: 'produtos' } })
}
function goToPlantio(id: string) {
  router.push({ name: 'plantio-detail', params: { plantioId: id } })
}
function goToProcessamento(id: string) {
  router.push({ name: 'processamento-detail', params: { processamentoId: id } })
}

async function share() {
  if (!colheita.value) return
  const url = window.location.origin + router.resolve({
    name: 'colheita-detail', params: { colheitaId: colheita.value.id },
  }).href
  if (canWebShare()) {
    try { await navigator.share({ title: 'Colheita', url }); return }
    catch (err) { if ((err as Error)?.name === 'AbortError') return }
  }
  if (await copyText(url)) message.success('Link copiado!')
  else message.info(url, { duration: 10000 })
}

watch(() => route.params.colheitaId, (id) => {
  if (typeof id === 'string') loadAll(id)
})

onMounted(() => {
  const id = route.params.colheitaId
  if (typeof id === 'string') loadAll(id)
})
</script>

<style scoped lang="sass">
.detail-page
  padding: 12px 0

.back-btn
  margin-bottom: 8px
  @media (max-width: 640px)
    display: none

.detail-card
  width: 560px
  max-width: 95vw
  margin: 0 auto
  @media (max-width: 640px)
    width: 100vw
    max-width: 100vw
</style>
