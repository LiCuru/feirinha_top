<template>
  <div class="detail-page">
    <n-button text size="small" class="back-btn" @click="goBack">← Voltar</n-button>

    <n-spin v-if="loading" size="large" style="margin-top: 24px;" />

    <n-empty v-else-if="!proc" description="Processamento não encontrado" style="margin-top: 24px;">
      <template #extra>
        <n-button @click="goToPlantas">{{ authStore.isAuthenticated ? 'Ir para minhas plantas' : 'Ir para a feirinha' }}</n-button>
      </template>
    </n-empty>

    <!-- Read-only shareable view: same component the MinhasPlantas modal uses,
         minus the owner-control slots and the #gastos slot (no finances here). -->
    <ProcessamentoDetailView
      v-else
      class="detail-card"
      :proc="proc"
      :esconder-dados-semente="ehFabricacao"
      :imagens="imagens"
      :imagens-loading="imagensLoading"
      :comentarios="comentarios"
      :comentarios-loading="comentariosLoading"
      @share="share"
      @open-colheita="(id) => goToColheita(id)"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useMessage } from 'naive-ui'
import { api } from '../utils/api'
import { useAuthStore } from '../stores/AuthStore'
import API_BASE from '../environment/environment'
import { copyText, canWebShare } from '../utils/clipboard'
import ProcessamentoDetailView from '../components/ProcessamentoDetailView.vue'

type Visibility = 'private' | 'public' | 'super_public'

interface UserChipShape { id: string; username_slug: string | null; nome: string | null }

interface ProcessamentoFull {
  produto_artesanal_id?: string | null
  id: string
  tipo: string | null
  data_processamento: string | null
  taxa_germinacao: number | string | null
  lote: string | null
  descricao: string | null
  visibility: Visibility
  denounced: boolean
  created_by: string
  is_owner: boolean
  colheita: {
    id: string
    data_colheita: string | null
    descricao: string | null
    visibility?: Visibility
    imagem_url?: string | null
    creator: UserChipShape | null
  } | null
  creator: UserChipShape | null
}

interface ProcessamentoImagemFull {
  id: string
  data_da_imagem: string | null
  created_at: string
  imagem: { id: string; imagem_url: string; video_url?: string | null }
  creator: UserChipShape | null
}

interface ProcessamentoComentarioItem {
  id: string
  comentario: string
  data_do_comentario: string | null
  created_by: string
  created_at: string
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
const proc = ref<ProcessamentoFull | null>(null)
// A processamento hanging off a produto artesanal reads as a "fabricação":
// seed fields hidden and every label renamed (see ProcessamentoDetailView).
const ehFabricacao = computed(() => !!proc.value?.produto_artesanal_id)
const imagens = ref<ProcessamentoImagemFull[]>([])
const imagensLoading = ref(false)
const comentarios = ref<ProcessamentoComentarioItem[]>([])
const comentariosLoading = ref(false)

async function loadAll(processamentoId: string) {
  loading.value = true
  proc.value = null
  imagens.value = []
  comentarios.value = []
  try {
    const res = await getJson(`/processamentos/${processamentoId}`)
    if (!res.ok) {
      if (res.status === 404) message.error('Processamento não encontrado')
      else if (res.status === 403) message.error('Você não tem permissão para ver este processamento')
      else message.error('Erro ao carregar processamento')
      return
    }
    proc.value = await res.json()
    loadImagens(processamentoId)
    loadComentarios(processamentoId)
  } catch {
    message.error('Erro de conexão')
  } finally {
    loading.value = false
  }
}

async function loadImagens(processamentoId: string) {
  imagensLoading.value = true
  try {
    const res = await getJson(`/processamentos/${processamentoId}/imagens`)
    if (res.ok) imagens.value = await res.json()
  } catch { /* silent */ }
  finally { imagensLoading.value = false }
}

async function loadComentarios(processamentoId: string) {
  comentariosLoading.value = true
  try {
    const res = await getJson(`/processamentos/${processamentoId}/comentarios`)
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
function goToColheita(id: string) {
  router.push({ name: 'colheita-detail', params: { colheitaId: id } })
}

async function share() {
  if (!proc.value) return
  const url = window.location.origin + router.resolve({
    name: 'processamento-detail', params: { processamentoId: proc.value.id },
  }).href
  if (canWebShare()) {
    try { await navigator.share({ title: ehFabricacao.value ? 'Fabricação' : 'Processamento', url }); return }
    catch (err) { if ((err as Error)?.name === 'AbortError') return }
  }
  if (await copyText(url)) message.success('Link copiado!')
  else message.info(url, { duration: 10000 })
}

watch(() => route.params.processamentoId, (id) => {
  if (typeof id === 'string') loadAll(id)
})

onMounted(() => {
  const id = route.params.processamentoId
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
