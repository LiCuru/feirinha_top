<template>
  <div class="detail-page">
    <n-button text size="small" class="back-btn" @click="goBack">← Voltar</n-button>

    <n-spin v-if="loading" size="large" style="margin-top: 24px;" />

    <n-empty v-else-if="!plantio" description="Plantio não encontrado" style="margin-top: 24px;">
      <template #extra>
        <n-button @click="goToPlantas">Ir para minhas plantas</n-button>
      </template>
    </n-empty>

    <n-card
      v-else
      class="detail-card"
      :title="title"
      :bordered="false"
      size="huge"
      :theme-overrides="{ color: themeVars.modalColor }"
    >
      <n-space vertical size="medium">
        <!-- Share + denunciado tag (privacy label removed). -->
        <n-space justify="space-between" align="center" style="gap: 8px; flex-wrap: wrap; width: 100%;">
          <n-tag v-if="plantio.denounced" type="error" size="small">Denunciado</n-tag>
          <n-button size="tiny" title="Compartilhar este plantio" @click="share">
            🔗 Compartilhar
          </n-button>
        </n-space>

        <div v-if="plantio.creator" style="font-size: 0.85rem;">
          Plantado por <UserChip :user="plantio.creator" :show-name="true" />
        </div>

        <!-- Description -->
        <div v-if="plantio.descricao" class="plantio-detail-desc">
          {{ plantio.descricao }}
        </div>

        <!-- ZARC planting-risk verdict — only shown when there's a real verdict
             (ok / out_of_window); other reasons mean ZARC couldn't evaluate. -->
        <template v-if="plantio.zarc && (plantio.zarc.reason === 'ok' || plantio.zarc.reason === 'out_of_window')">
          <n-divider style="margin: 4px 0;">ZARC — Risco Climático</n-divider>
          <n-alert
            :type="plantio.zarc.reason === 'ok' ? 'success' : 'warning'"
            :title="plantio.zarc.reason === 'ok'
              ? '✅ Dentro da janela de plantio ZARC'
              : '⚠️ Fora da janela de plantio ZARC'"
          >
            <div>
              Plantado no {{ plantio.zarc.decendio_label }} em
              {{ plantio.zarc.municipio_nome }}<span v-if="plantio.zarc.uf">/{{ plantio.zarc.uf }}</span>.
            </div>
            <div v-if="plantio.zarc.reason === 'ok'" style="margin-top: 4px;">
              Risco climático: <strong>{{ plantio.zarc.risco_pct }}%</strong>
              (safra {{ plantio.zarc.safra }}).
            </div>
            <div v-else style="margin-top: 4px;">
              Esta data não consta nas janelas recomendadas pelo ZARC para esta
              cultura, município e solo (safra {{ plantio.zarc.safra }}).
            </div>
          </n-alert>
        </template>

        <!-- Image carousel -->
        <n-divider style="margin: 4px 0;">Fotos</n-divider>
        <n-spin v-if="imagensLoading" />
        <template v-else>
          <div v-if="imagens.length > 0" class="plantio-detail-gallery">
            <n-carousel
              :show-dots="imagens.length > 1"
              :show-arrow="imagens.length > 1"
              :autoplay="false"
              class="plantio-detail-carousel"
            >
              <div v-for="img in imagens" :key="img.id" class="plantio-detail-slide">
                <img :src="img.imagem.imagem_url" alt="" />
                <div class="plantio-detail-slide-date">
                  {{ new Date(img.data_da_imagem ?? plantio.data_plantio ?? img.created_at)
                      .toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' }) }}
                  <div v-if="img.creator" class="plantio-detail-slide-author">
                    por <UserChip :user="img.creator" />
                  </div>
                </div>
              </div>
            </n-carousel>
          </div>
          <div v-else class="plantio-detail-photo-empty">🌱 Nenhuma foto ainda</div>
        </template>

        <!-- Comments (read-only) — placed before Colheitas. -->
        <n-divider style="margin: 4px 0;">Anotações</n-divider>
        <n-spin v-if="comentariosLoading" />
        <template v-else>
          <n-empty v-if="comentarios.length === 0" description="Nenhuma anotação ainda" size="small" />
          <div v-else class="plantio-comentarios-list">
            <div v-for="c in comentarios" :key="c.id" class="plantio-comentario-row">
              <div class="plantio-comentario-meta">
                <UserChip :user="c.creator" />
                <span v-if="c.data_do_comentario" class="plantio-comentario-date">
                  {{ new Date(c.data_do_comentario).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' }) }}
                </span>
                <span v-else class="plantio-comentario-date-empty">sem data</span>
              </div>
              <div class="plantio-comentario-text">{{ c.comentario }}</div>
            </div>
          </div>
        </template>

        <!-- Linked colheitas — at the bottom, privacy tag removed from each row. -->
        <n-divider style="margin: 4px 0;">Colheitas Vinculadas</n-divider>
        <n-spin v-if="colheitasLoading" />
        <template v-else>
          <n-empty v-if="colheitas.length === 0" description="Nenhuma colheita cadastrada" size="small" />
          <div v-else>
            <div class="plantios-list-header">
              <span>🌾 Colheitas Vinculadas ({{ colheitas.length }})</span>
            </div>
            <div
              v-for="c in colheitas"
              :key="c.id"
              class="plantio-row plantio-row-clickable"
              role="button"
              tabindex="0"
              @click="goToColheita(c.id)"
              @keyup.enter="goToColheita(c.id)"
            >
              <div class="plantio-row-thumb">
                <img v-if="c.imagem_url" :src="c.imagem_url" alt="" />
                <span v-else class="plantio-row-emoji">🌾</span>
              </div>
              <div class="plantio-row-body">
                <div class="plantio-row-meta">
                  <span class="plantio-row-date">
                    {{ c.data_colheita
                        ? new Date(c.data_colheita).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' })
                        : 'Data não informada' }}
                  </span>
                  <span v-if="c.quantidade_colhida !== null" class="colheita-qty">
                    {{ c.quantidade_colhida }}{{ c.unidade ? ` ${c.unidade.unidade}` : '' }}
                  </span>
                </div>
                <div v-if="c.descricao" class="plantio-row-desc">{{ c.descricao }}</div>
              </div>
            </div>
          </div>
        </template>
      </n-space>
    </n-card>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useMessage, useThemeVars } from 'naive-ui'
import { api } from '../utils/api'
import UserChip from '../components/UserChip.vue'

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
  imagem: { id: string; imagem_url: string }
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
}

const route = useRoute()
const router = useRouter()
const message = useMessage()
const themeVars = useThemeVars()

const loading = ref(true)
const plantio = ref<PlantioFull | null>(null)
const imagens = ref<PlantioImagemFull[]>([])
const imagensLoading = ref(false)
const colheitas = ref<ColheitaSummary[]>([])
const colheitasLoading = ref(false)
const comentarios = ref<PlantioComentarioItem[]>([])
const comentariosLoading = ref(false)

const title = computed(() => {
  if (!plantio.value) return 'Plantio'
  const date = plantio.value.data_plantio
    ? new Date(plantio.value.data_plantio).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' })
    : 'sem data'
  const especie = plantio.value.especie?.nome_cientifico
  return especie ? `🌱 Plantio · ${date} · ${especie}` : `🌱 Plantio · ${date}`
})

async function loadAll(plantioId: string) {
  loading.value = true
  plantio.value = null
  imagens.value = []
  comentarios.value = []
  colheitas.value = []
  try {
    const res = await api.get(`/auth/plantios/${plantioId}`)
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
    const res = await api.get(`/auth/plantios/${plantioId}/imagens`)
    if (res.ok) imagens.value = await res.json()
  } catch { /* silent */ }
  finally { imagensLoading.value = false }
}

async function loadComentarios(plantioId: string) {
  comentariosLoading.value = true
  try {
    const res = await api.get(`/auth/plantios/${plantioId}/comentarios`)
    if (res.ok) comentarios.value = await res.json()
  } catch { /* silent */ }
  finally { comentariosLoading.value = false }
}

async function loadColheitas(plantioId: string) {
  colheitasLoading.value = true
  try {
    const res = await api.get(`/auth/plantios/${plantioId}/colheitas`)
    if (res.ok) colheitas.value = await res.json()
  } catch { /* silent */ }
  finally { colheitasLoading.value = false }
}

function goBack() {
  if (window.history.length > 1) router.back()
  else router.push('/plantas')
}
function goToPlantas() { router.push('/plantas') }
function goToColheita(id: string) {
  router.push({ name: 'colheita-detail', params: { colheitaId: id } })
}

async function share() {
  if (!plantio.value) return
  const url = window.location.origin + router.resolve({
    name: 'plantio-detail', params: { plantioId: plantio.value.id },
  }).href
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try { await navigator.share({ title: 'Plantio', url }); return }
    catch (err) { if ((err as Error)?.name === 'AbortError') return }
  }
  try { await navigator.clipboard.writeText(url); message.success(`Link copiado: ${url}`) }
  catch { message.info(url, { duration: 8000 }) }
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

.detail-card
  width: 560px
  max-width: 95vw
  margin: 0 auto

.plantios-list-header
  display: flex
  justify-content: space-between
  align-items: center
  font-size: 0.8rem
  font-weight: bold
  color: rgba(255, 255, 255, 0.6)
  margin-bottom: 6px
  gap: 8px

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

.plantio-row-emoji
  font-size: 1.1rem
  opacity: 0.6

.plantio-row-body
  flex: 1
  min-width: 0

.plantio-row-meta
  display: flex
  align-items: center
  gap: 8px
  font-size: 0.85rem

.plantio-row-date
  font-weight: 500

.plantio-row-desc
  margin-top: 2px
  font-size: 0.8rem
  color: rgba(255, 255, 255, 0.6)
  white-space: pre-wrap
  word-wrap: break-word

.colheita-qty
  display: inline-block
  margin-left: 8px
  padding: 1px 6px
  border-radius: 3px
  background-color: rgba(255, 255, 255, 0.05)
  font-size: 0.8rem

.plantio-detail-desc
  font-size: 0.95rem
  white-space: pre-wrap
  word-wrap: break-word
  line-height: 1.5

.plantio-detail-photo-empty
  text-align: center
  font-size: 1rem
  opacity: 0.5
  padding: 2rem 0

.plantio-detail-gallery
  width: 100%
  border-radius: 6px
  overflow: hidden
  background-color: rgba(255, 255, 255, 0.05)

:deep(.plantio-detail-carousel)
  width: 100%
  height: 320px

.plantio-detail-slide
  width: 100%
  height: 320px
  position: relative
  display: flex
  align-items: center
  justify-content: center

  img
    max-width: 100%
    max-height: 320px
    object-fit: contain
    display: block

.plantio-detail-slide-date
  position: absolute
  top: 8px
  left: 8px
  background: rgba(0, 0, 0, 0.6)
  color: #fff
  font-size: 0.8rem
  padding: 4px 8px
  border-radius: 4px
  z-index: 1

.plantio-detail-slide-author
  margin-top: 2px
  font-size: 0.72rem
  opacity: 0.9

.plantio-comentarios-list
  display: flex
  flex-direction: column
  gap: 10px

.plantio-comentario-row
  background-color: rgba(255, 255, 255, 0.04)
  padding: 8px 10px
  border-radius: 4px

.plantio-comentario-meta
  display: flex
  justify-content: flex-start
  align-items: center
  gap: 6px
  margin-bottom: 4px
  flex-wrap: wrap

.plantio-comentario-date
  font-size: 0.8rem
  font-weight: 500

.plantio-comentario-date-empty
  font-size: 0.8rem
  color: rgba(255, 255, 255, 0.4)
  font-style: italic

.plantio-comentario-text
  font-size: 0.9rem
  white-space: pre-wrap
  word-wrap: break-word
  line-height: 1.4
</style>
