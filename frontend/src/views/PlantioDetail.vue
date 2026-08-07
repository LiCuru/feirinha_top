<template>
  <div class="detail-page">
    <n-button text size="small" class="back-btn" @click="goBack">← Voltar</n-button>

    <n-spin v-if="loading" size="large" style="margin-top: 24px;" />

    <n-empty v-else-if="!plantio" description="Plantio não encontrado" style="margin-top: 24px;">
      <template #extra>
        <n-button @click="goToPlantas">{{ authStore.isAuthenticated ? 'Ir para minhas plantas' : 'Ir para a feirinha' }}</n-button>
      </template>
    </n-empty>

    <!-- Read-only shareable view: the same component the MinhasPlantas modal uses,
         minus the owner-control slots and the #gastos slot (no finances here). -->
    <PlantioDetailView
      v-else
      class="detail-card"
      :plantio="plantio"
      :imagens="imagens"
      :imagens-loading="imagensLoading"
      :comentarios="comentarios"
      :comentarios-loading="comentariosLoading"
      :colheitas="colheitas"
      :colheitas-loading="colheitasLoading"
      @share="share"
      @open-colheita="(c) => goToColheita(c.id)"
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
import PlantioDetailView from '../components/PlantioDetailView.vue'

type Visibility = 'private' | 'public' | 'super_public'

interface UserChipShape { id: string; username_slug: string | null; nome: string | null }

/** ZARC planting-risk assessment attached to the plantio by the backend. */
interface ZarcAssessment {
  in_window: boolean | null
  risco_pct: number | null
  decendio_plantio: number | null
  decendio_label: string | null
  safra: string | null
  municipio_ibge: string | null
  municipio_nome: string | null
  uf: string | null
  reason: 'ok' | 'out_of_window' | 'no_data' | 'no_municipio'
    | 'no_crop_code' | 'no_solo' | 'no_date'
}

interface PlantioFull {
  id: string
  data_plantio: string | null
  descricao: string | null
  visibility: Visibility
  denounced: boolean
  created_by: string
  created_at: string
  especie: { id: string; nome_cientifico: string | null } | null
  creator: UserChipShape | null
  zarc: ZarcAssessment | null
}

interface PlantioImagemFull {
  id: string
  data_da_imagem: string | null
  created_at: string
  imagem: { id: string; imagem_url: string; video_url?: string | null }
  creator: UserChipShape | null
}

interface PlantioComentarioItem {
  id: string
  comentario: string
  data_do_comentario: string | null
  created_by: string
  created_at: string
  creator: UserChipShape | null
}

interface ColheitaSummary {
  id: string
  data_colheita: string | null
  quantidade_colhida: number | string | null
  descricao: string | null
  visibility: Visibility
  imagem_url: string | null
  unidade: { id: string; unidade: string } | null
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
const plantio = ref<PlantioFull | null>(null)
const imagens = ref<PlantioImagemFull[]>([])
const imagensLoading = ref(false)
const colheitas = ref<ColheitaSummary[]>([])
const colheitasLoading = ref(false)
const comentarios = ref<PlantioComentarioItem[]>([])
const comentariosLoading = ref(false)

async function loadAll(plantioId: string) {
  loading.value = true
  plantio.value = null
  imagens.value = []
  comentarios.value = []
  colheitas.value = []
  try {
    const res = await getJson(`/plantios/${plantioId}`)
    if (!res.ok) {
      if (res.status === 404) message.error('Plantio não encontrado')
      else if (res.status === 403) message.error('Você não tem permissão para ver este plantio')
      else message.error('Erro ao carregar plantio')
      return
    }
    plantio.value = await res.json()
    loadImagens(plantioId)
    loadComentarios(plantioId)
    loadColheitas(plantioId)
  } catch {
    message.error('Erro de conexão')
  } finally {
    loading.value = false
  }
}

async function loadImagens(plantioId: string) {
  imagensLoading.value = true
  try {
    const res = await getJson(`/plantios/${plantioId}/imagens`)
    if (res.ok) imagens.value = await res.json()
  } catch { /* silent */ }
  finally { imagensLoading.value = false }
}

async function loadComentarios(plantioId: string) {
  comentariosLoading.value = true
  try {
    const res = await getJson(`/plantios/${plantioId}/comentarios`)
    if (res.ok) comentarios.value = await res.json()
  } catch { /* silent */ }
  finally { comentariosLoading.value = false }
}

async function loadColheitas(plantioId: string) {
  colheitasLoading.value = true
  try {
    const res = await getJson(`/plantios/${plantioId}/colheitas`)
    if (res.ok) colheitas.value = await res.json()
  } catch { /* silent */ }
  finally { colheitasLoading.value = false }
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
function goToColheita(id: string) {
  router.push({ name: 'colheita-detail', params: { colheitaId: id } })
}

async function share() {
  if (!plantio.value) return
  const url = window.location.origin + router.resolve({
    name: 'plantio-detail', params: { plantioId: plantio.value.id },
  }).href
  if (canWebShare()) {
    try { await navigator.share({ title: 'Plantio', url }); return }
    catch (err) { if ((err as Error)?.name === 'AbortError') return }
  }
  if (await copyText(url)) message.success('Link copiado!')
  else message.info(url, { duration: 10000 })
}

watch(() => route.params.plantioId, (id) => {
  if (typeof id === 'string') loadAll(id)
})

onMounted(() => {
  const id = route.params.plantioId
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

// Centers the shared card; the card chrome itself lives in PlantioDetailView.
.detail-card
  width: 560px
  max-width: 95vw
  margin: 0 auto
  @media (max-width: 640px)
    width: 100vw
    max-width: 100vw
</style>
