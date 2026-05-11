<template>
  <div class="detail-page">
    <n-button text size="small" class="back-btn" @click="goBack">← Voltar</n-button>

    <n-spin v-if="loading" size="large" style="margin-top: 24px;" />

    <n-empty v-else-if="!colheita" description="Colheita não encontrada" style="margin-top: 24px;">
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
        <!-- Share + denunciada tag (privacy label removed). -->
        <n-space justify="space-between" align="center" style="gap: 8px; flex-wrap: wrap; width: 100%;">
          <n-tag v-if="colheita.denounced" type="error" size="small">Denunciada</n-tag>
          <n-button size="tiny" title="Compartilhar esta colheita" @click="share">
            🔗 Compartilhar
          </n-button>
        </n-space>

        <!-- Quantity + unidade (read-only) -->
        <div class="colheita-qty-display">
          <div class="colheita-detail-label">Quantidade colhida:</div>
          <div class="colheita-detail-value">
            {{ colheita.quantidade_colhida ?? '—' }}
            <span v-if="colheita.unidade" style="margin-left: 4px;">
              {{ colheita.unidade.unidade }}
            </span>
          </div>
        </div>

        <!-- Description -->
        <div v-if="colheita.descricao" class="plantio-detail-desc">
          {{ colheita.descricao }}
        </div>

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
                  {{ new Date(img.data_da_imagem ?? colheita.data_colheita ?? img.created_at)
                      .toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' }) }}
                  <div v-if="img.creator" class="plantio-detail-slide-author">
                    por <UserChip :user="img.creator" />
                  </div>
                </div>
              </div>
            </n-carousel>
          </div>
          <div v-else class="plantio-detail-photo-empty">🌾 Nenhuma foto ainda</div>
        </template>

        <!-- Comments (read-only) -->
        <n-divider style="margin: 4px 0;">Anotações</n-divider>
        <n-spin v-if="comentariosLoading" />
        <template v-else>
          <n-empty v-if="comentarios.length === 0" description="Nenhuma anotação ainda" size="small" />
          <div v-else class="plantio-comentarios-list">
            <div v-for="cm in comentarios" :key="cm.id" class="plantio-comentario-row">
              <div class="plantio-comentario-meta">
                <UserChip :user="cm.creator" />
                <span v-if="cm.data_do_comentario" class="plantio-comentario-date">
                  {{ new Date(cm.data_do_comentario).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' }) }}
                </span>
                <span v-else class="plantio-comentario-date-empty">sem data</span>
              </div>
              <div class="plantio-comentario-text">{{ cm.comentario }}</div>
            </div>
          </div>
        </template>

        <!-- Linked plantios — same row pattern as "Colheitas Vinculadas" in PlantioDetail. -->
        <n-divider style="margin: 4px 0;">Plantios Vinculados</n-divider>
        <n-empty v-if="!colheita.plantio" description="Nenhum plantio vinculado" size="small" />
        <div v-else>
          <div class="plantios-list-header">
            <span>🌱 Plantios Vinculados (1)</span>
          </div>
          <div
            class="plantio-row plantio-row-clickable"
            role="button"
            tabindex="0"
            @click="goToPlantio(colheita.plantio.id)"
            @keyup.enter="goToPlantio(colheita.plantio.id)"
          >
            <div class="plantio-row-thumb">
              <span class="plantio-row-emoji">🌱</span>
            </div>
            <div class="plantio-row-body">
              <div class="plantio-row-meta">
                <span class="plantio-row-date">
                  {{ colheita.plantio.data_plantio
                      ? new Date(colheita.plantio.data_plantio).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' })
                      : 'Data não informada' }}
                </span>
                <UserChip v-if="colheita.plantio.creator" :user="colheita.plantio.creator" />
              </div>
              <div v-if="colheita.plantio.descricao" class="plantio-row-desc">
                {{ colheita.plantio.descricao }}
              </div>
            </div>
          </div>
        </div>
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
    creator: UserChipShape | null
  } | null
  unidade: UnidadeOption | null
  creator: UserChipShape | null
}

interface ColheitaImagemFull {
  id: string
  data_da_imagem: string | null
  created_at: string
  imagem: { id: string; imagem_url: string }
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

const VIS_LABELS: Record<Visibility, string> = {
  private:      '🔒 Privada',
  public:       '👥 Amigos',
  super_public: '🌍 Pública',
}
const VIS_TAG_TYPE: Record<Visibility, 'default' | 'info' | 'success'> = {
  private: 'default', public: 'info', super_public: 'success',
}

const route = useRoute()
const router = useRouter()
const message = useMessage()
const themeVars = useThemeVars()

const loading = ref(true)
const colheita = ref<ColheitaFull | null>(null)
const imagens = ref<ColheitaImagemFull[]>([])
const imagensLoading = ref(false)
const comentarios = ref<ColheitaComentarioItem[]>([])
const comentariosLoading = ref(false)

const title = computed(() => {
  if (!colheita.value) return 'Colheita'
  const date = colheita.value.data_colheita
    ? new Date(colheita.value.data_colheita).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' })
    : 'sem data'
  return `🌾 Colheita · ${date}`
})

async function loadAll(colheitaId: string) {
  loading.value = true
  colheita.value = null
  imagens.value = []
  comentarios.value = []
  try {
    const res = await api.get(`/auth/colheitas/${colheitaId}`)
    if (!res.ok) {
      if (res.status === 404) message.error('Colheita não encontrada')
      else if (res.status === 403) message.error('Você não tem permissão para ver esta colheita')
      else message.error('Erro ao carregar colheita')
      return
    }
    colheita.value = await res.json()
    loadImagens(colheitaId)
    loadComentarios(colheitaId)
  } catch {
    message.error('Erro de conexão')
  } finally {
    loading.value = false
  }
}

async function loadImagens(colheitaId: string) {
  imagensLoading.value = true
  try {
    const res = await api.get(`/auth/colheitas/${colheitaId}/imagens`)
    if (res.ok) imagens.value = await res.json()
  } catch { /* silent */ }
  finally { imagensLoading.value = false }
}

async function loadComentarios(colheitaId: string) {
  comentariosLoading.value = true
  try {
    const res = await api.get(`/auth/colheitas/${colheitaId}/comentarios`)
    if (res.ok) comentarios.value = await res.json()
  } catch { /* silent */ }
  finally { comentariosLoading.value = false }
}

function goBack() {
  if (window.history.length > 1) router.back()
  else router.push('/plantas')
}
function goToPlantas() { router.push('/plantas') }
function goToPlantio(id: string) {
  router.push({ name: 'plantio-detail', params: { plantioId: id } })
}

async function share() {
  if (!colheita.value) return
  const url = window.location.origin + router.resolve({
    name: 'colheita-detail', params: { colheitaId: colheita.value.id },
  }).href
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try { await navigator.share({ title: 'Colheita', url }); return }
    catch (err) { if ((err as Error)?.name === 'AbortError') return }
  }
  try { await navigator.clipboard.writeText(url); message.success(`Link copiado: ${url}`) }
  catch { message.info(url, { duration: 8000 }) }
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

.detail-card
  width: 560px
  max-width: 95vw
  margin: 0 auto

.colheita-qty-display
  font-size: 0.95rem
  padding: 4px 0

.colheita-detail-label
  font-weight: 700
  font-size: 1.05rem

.colheita-detail-value
  font-weight: 400
  font-size: 0.95rem
  color: rgba(255, 255, 255, 0.7)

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
