<script setup lang="ts">
// Single source of truth for the "Processamento" detail display, shared by the
// modal in MinhasPlantas.vue (authoritative layout) and the shareable
// ProcessamentoDetail page. Presentational — data via props, owner-only controls
// via slots — so the shareable page omits the slots (and #gastos): no finances.
import { ref, onMounted, onBeforeUnmount } from 'vue'
import UserChip from './UserChip.vue'
import ImagemOuVideo from './ImagemOuVideo.vue'

type Visibility = 'private' | 'public' | 'super_public'
interface UserChipShape { id: string; username_slug: string | null; nome: string | null }
interface ColheitaRef {
  id: string
  data_colheita?: string | null
  descricao?: string | null
  visibility?: Visibility
  imagem_url?: string | null
  creator?: UserChipShape | null
}
interface ProcShape {
  id: string
  visibility: Visibility
  tipo?: string | null
  data_processamento?: string | null
  taxa_germinacao?: number | string | null
  lote?: string | null
  descricao?: string | null
  denounced?: boolean
  creator?: UserChipShape | null
  colheita?: ColheitaRef | null
}
interface ProcImagemShape {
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

const props = withDefaults(defineProps<{
  proc: ProcShape
  imagens?: ProcImagemShape[]
  imagensLoading?: boolean
  comentarios?: ComentarioShape[]
  comentariosLoading?: boolean
  closable?: boolean
  // Modal hides the read-only tipo/germ/lote block while its inline editor is open.
  hideFields?: boolean
  /** Hide seed-processing fields (taxa de germinação / lote) — artisanal fabricações. */
  esconderDadosSemente?: boolean
  // The shareable page shows the linked colheita; the modal doesn't.
  showColheitaVinculada?: boolean
}>(), {
  imagens: () => [],
  imagensLoading: false,
  comentarios: () => [],
  comentariosLoading: false,
  closable: false,
  hideFields: false,
  showColheitaVinculada: true,
})

const emit = defineEmits<{
  (e: 'share'): void
  (e: 'close'): void
  (e: 'open-colheita', id: string): void
}>()

const VIS_LABELS_M: Record<Visibility, string> = {
  private: 'Privado',
  public: 'Amigos',
  super_public: 'Público',
}
const TIPO_LABELS: Record<string, string> = {
  extracao: 'Extração', fermentacao: 'Fermentação', secagem: 'Secagem',
  limpeza: 'Limpeza', tratamento: 'Tratamento', armazenamento: 'Armazenamento', outro: 'Outro',
}
function tipoLabel(t: string | null | undefined): string { return t ? (TIPO_LABELS[t] ?? t) : (props.esconderDadosSemente ? 'Fabricação' : 'Processamento') }
function fmtDate(s: string | null | undefined, fallback = 'sem data'): string {
  if (!s) return fallback
  // Date-only fields (@db.Date) arrive as UTC midnight — format those in UTC or
  // the calendar day shifts back one in negative-offset timezones. Real
  // timestamps (created_at) keep formatting in local time.
  const dateOnly = /^\d{4}-\d{2}-\d{2}(T00:00:00(\.000)?Z)?$/.test(s)
  return new Date(s).toLocaleDateString('pt-BR', {
    day: '2-digit', month: '2-digit', year: '2-digit',
    ...(dateOnly ? { timeZone: 'UTC' } : {}),
  })
}

const isMobileViewport = ref(typeof window !== 'undefined' && window.innerWidth <= 640)
const detailModalContentStyle = ref<Record<string, string> | undefined>(undefined)
const detailModalHeaderStyle = ref<Record<string, string> | undefined>(undefined)
function syncViewport() {
  isMobileViewport.value = typeof window !== 'undefined' && window.innerWidth <= 640
  detailModalContentStyle.value = isMobileViewport.value ? { padding: '10px' } : undefined
  detailModalHeaderStyle.value = isMobileViewport.value ? { padding: '8px 10px' } : undefined
}
syncViewport()
onMounted(() => window.addEventListener('resize', syncViewport))
onBeforeUnmount(() => window.removeEventListener('resize', syncViewport))
</script>

<template>
  <n-card
    class="detail-modal-card"
    style="width: 560px; max-width: 100vw;"
    :bordered="false"
    size="huge"
    :content-style="detailModalContentStyle"
    :header-style="detailModalHeaderStyle"
    :closable="closable"
    @close="emit('close')"
  >
    <template #header>
      <div class="modal-title-header">
        <span class="modal-title-text" style="display: flex; align-items: center; gap: 8px;">
          <svg viewBox="0 0 24 24" style="width: 20px; height: 20px;"><path fill="currentColor" d="M5,19A1,1 0 0,0 6,20H18A1,1 0 0,0 19,19C19,18.79 18.93,18.59 18.82,18.43L13,8.35V4H11V8.35L5.18,18.43C5.07,18.59 5,18.79 5,19M6,22A3,3 0 0,1 3,19C3,18.4 3.18,17.84 3.5,17.37L9,7.81V6A1,1 0 0,1 8,5V4A2,2 0 0,1 10,2H14A2,2 0 0,1 16,4V5A1,1 0 0,1 15,6V7.81L20.5,17.37C20.82,17.84 21,18.4 21,19A3,3 0 0,1 18,22H6Z"/></svg>
          <span>{{ esconderDadosSemente ? 'Fabricação' : 'Processamento' }}</span>
        </span>
        <div v-if="proc.creator" class="modal-creator-chip">
          <UserChip :user="proc.creator" />
        </div>
      </div>
    </template>

    <n-space vertical size="medium">
      <div class="visibility-share-row">
        <n-button text size="small" :title="esconderDadosSemente ? 'Compartilhar esta fabricação' : 'Compartilhar este processamento'" @click="emit('share')">
          <template #icon>
            <n-icon :size="16"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M18 16.08c-.76 0-1.44.3-1.96.77L8.91 12.7c.05-.23.09-.46.09-.7s-.04-.47-.09-.7l7.05-4.11c.54.5 1.25.81 2.04.81 1.66 0 3-1.34 3-3s-1.34-3-3-3-3 1.34-3 3c0 .24.04.47.09.7L8.04 9.81C7.5 9.31 6.79 9 6 9c-1.66 0-3 1.34-3 3s1.34 3 3 3c.79 0 1.5-.31 2.04-.81l7.12 4.16c-.05.21-.08.43-.08.65 0 1.61 1.31 2.92 2.92 2.92s2.92-1.31 2.92-2.92-1.31-2.92-2.92-2.92z"/></svg></n-icon>
          </template>
          Compartilhar
        </n-button>
        <slot name="visibility-control">
          <n-icon :size="16" :title="VIS_LABELS_M[proc.visibility]">
            <svg v-if="proc.visibility === 'private'" viewBox="0 0 24 24"><path style="fill: #FFC107;" d="M12,1L3,5V11C3,16.55 6.84,21.74 12,23C17.16,21.74 21,16.55 21,11V5L12,1M12,7C13.4,7 14.8,8.1 14.8,9.5V11C15.4,11 16,11.6 16,12.3V15.8C16,16.4 15.4,17 14.7,17H9.2C8.6,17 8,16.4 8,15.7V12.2C8,11.6 8.6,11 9.2,11V9.5C9.2,8.1 10.6,7 12,7M12,8.2C11.2,8.2 10.5,8.7 10.5,9.5V11H13.5V9.5C13.5,8.7 12.8,8.2 12,8.2Z"/></svg>
            <svg v-else-if="proc.visibility === 'public'" viewBox="0 0 24 24"><path style="fill: #FFC107;" d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.89 1.97 2.45 1.97 4.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"/></svg>
            <svg v-else viewBox="0 0 24 24"><path style="fill: #FFC107;" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm0-13c-2.76 0-5 2.24-5 5s2.24 5 5 5 5-2.24 5-5-2.24-5-5-5z"/></svg>
          </n-icon>
        </slot>
      </div>

      <n-tag v-if="proc.denounced" type="error" size="small">Denunciado</n-tag>

      <div v-if="proc.descricao" class="plantio-detail-desc">{{ proc.descricao }}</div>

      <!-- Image carousel -->
      <n-spin v-if="imagensLoading" />
      <template v-else>
        <div v-if="imagens.length > 0" class="plantio-detail-gallery" :style="isMobileViewport ? 'margin: 0 -10px; width: calc(100% + 20px); border-radius: 0;' : ''">
          <n-carousel
            :show-dots="imagens.length > 1"
            :show-arrow="imagens.length > 1"
            :autoplay="false"
            class="plantio-detail-carousel carousel-fit"
          >
            <div v-for="img in imagens" :key="img.id" class="plantio-detail-slide">
              <ImagemOuVideo :imagem="img.imagem" />
              <div class="plantio-detail-slide-date">
                {{ fmtDate(img.data_da_imagem ?? proc.data_processamento ?? img.created_at) }}
                <div v-if="img.creator" class="plantio-detail-slide-author">
                  <UserChip :user="img.creator" />
                </div>
              </div>
              <slot name="image-extra" :img="img" />
            </div>
          </n-carousel>
        </div>
        <div v-else class="plantio-detail-photo-empty">🧪 Nenhuma foto ainda</div>
      </template>

      <slot name="after-gallery" />

      <!-- Tipo / germination / lote (read-only here; modal slots its inline editor). -->
      <template v-if="!hideFields">
        <div class="modal-date-stamp" style="justify-content: flex-start;">
          <span class="modal-date-stamp-label">Tipo:</span>
          <span class="colheita-detail-value">{{ tipoLabel(proc.tipo) }}</span>
          <!-- The edit pencil hangs off Tipo, the one row that always renders.
               It used to sit in the Lote row, which is fine while that row is
               unconditional — but the two rows below now disappear when empty,
               and a pencil inside one of them would vanish with it, leaving no
               way to ever fill the fields in. Still gated on the seed check:
               the inline editor only edits these two fields, so an artisanal
               fabricação has nothing to edit. -->
          <slot v-if="!esconderDadosSemente" name="fields-extra" />
        </div>
        <!-- Seed-processing data — hidden for an artisanal fabricação, and each
             row hidden on its own when the value was never filled in, rather
             than printing an empty "—" placeholder. -->
        <template v-if="!esconderDadosSemente">
          <div v-if="proc.taxa_germinacao != null && proc.taxa_germinacao !== ''" class="modal-date-stamp" style="justify-content: flex-start;">
            <span class="modal-date-stamp-label">Taxa de germinação:</span>
            <span class="colheita-detail-value">{{ proc.taxa_germinacao }}%</span>
          </div>
          <div v-if="proc.lote" class="modal-date-stamp" style="justify-content: flex-start;">
            <span class="modal-date-stamp-label">Lote:</span>
            <span class="colheita-detail-value">{{ proc.lote }}</span>
          </div>
        </template>
      </template>
      <slot name="fields-edit" />

      <div class="modal-date-stamp" style="justify-content: flex-start;">
        <span class="modal-date-stamp-label">{{ esconderDadosSemente ? 'Data da Fabricação:' : 'Data do Processamento:' }}</span>
        <span class="colheita-detail-value">{{ fmtDate(proc.data_processamento) }}</span>
      </div>

      <!-- Anotações -->
      <div class="plantios-list-header" style="margin-top: 85px; border-top: 1px solid rgba(255,255,255,0.1); padding-top: 14px;">
        <span style="display: flex; align-items: center; gap: 6px;">
          <svg viewBox="0 0 24 24" style="width: 18px; height: 18px;"><path fill="currentColor" d="M20,2H4A2,2 0 0,0 2,4V22L6,18H20A2,2 0 0,0 22,16V4A2,2 0 0,0 20,2Z"/></svg>
          Anotações ({{ comentarios.length }})
        </span>
      </div>
      <n-spin v-if="comentariosLoading" />
      <template v-else>
        <n-empty v-if="comentarios.length === 0" description="Nenhuma anotação ainda" size="small" />
        <div v-else class="plantio-comentarios-list">
          <div v-for="cm in comentarios" :key="cm.id" class="plantio-comentario-row">
            <div class="plantio-comentario-meta">
              <UserChip :user="cm.creator" />
              <span v-if="cm.data_do_comentario" class="plantio-comentario-date">{{ fmtDate(cm.data_do_comentario) }}</span>
              <span v-else class="plantio-comentario-date-empty">sem data</span>
              <slot name="comentario-extra" :comentario="cm" />
            </div>
            <div class="plantio-comentario-text">{{ cm.comentario }}</div>
          </div>
        </div>
      </template>

      <slot name="after-anotacoes" />

      <!-- Finances — modal only. -->
      <slot name="gastos" />

      <!-- Colheita vinculada (shareable page only). -->
      <template v-if="showColheitaVinculada">
        <div class="plantios-list-header" style="margin-top: 85px; border-top: 1px solid rgba(255,255,255,0.1); padding-top: 14px;">
          <span style="display: flex; align-items: center; gap: 6px;">
            <svg viewBox="0 0 128 128" style="width: 18px; height: 18px;"><path fill="currentColor" d="M0 0 C3.296875 0.53515625 3.296875 0.53515625 5.296875 2.53515625 C6.26689678 7.83420087 4.20562207 10.75519272 1.33789062 14.95898438 C0.54415039 16.07950195 0.54415039 16.07950195 -0.265625 17.22265625 C-1.31780329 18.72013369 -2.36125556 20.22379261 -3.39453125 21.734375 C-3.86060791 22.39268311 -4.32668457 23.05099121 -4.80688477 23.72924805 C-6.04367848 25.68849159 -6.04367848 25.68849159 -4.703125 28.53515625 C-0.47145016 28.66011485 3.75920673 28.75012102 7.9921875 28.80981445 C9.42759948 28.8347348 10.86288757 28.868685 12.29785156 28.91235352 C25.53128917 29.30455791 33.86228461 26.3863335 43.671875 17.34765625 C52.37477225 9.47315294 52.37477225 9.47315294 58.171875 9.66015625 C62.29874084 10.32478258 65.1506234 11.70352981 68.296875 14.53515625 C68.93335292 17.25013239 68.63727469 18.91913196 67.29101562 21.35546875 C65.85224102 23.50627926 64.34371888 25.58571743 62.796875 27.66015625 C62.24950684 28.41135742 61.70213867 29.16255859 61.13818359 29.93652344 C60.03897308 31.44369836 58.93535465 32.9476693 57.82714844 34.44824219 C56.50208242 36.25530414 55.20684312 38.07693263 53.9296875 39.91796875 C47.5956538 48.96306746 42.13234268 53.61030565 31.296875 56.53515625 C28.47085627 56.99695269 25.63923737 57.29300967 22.7890625 57.5625 C22.02224152 57.63509033 21.25542053 57.70768066 20.46536255 57.7824707 C18.86073154 57.93251733 17.25607604 58.08230234 15.65139771 58.23184204 C-0.74420368 59.82420245 -12.76137474 63.15726692 -26.88671875 71.8671875 C-29.86338268 73.61717112 -32.05640008 74.63217729 -35.4296875 75.55859375 C-40.95663784 73.83059734 -42.86770046 69.18356025 -45.640625 64.34765625 C-46.22908203 63.38794922 -46.81753906 62.42824219 -47.42382812 61.43945312 C-52.42343259 53.04871159 -52.42343259 53.04871159 -51.703125 48.53515625 C-50.26293945 46.92553711 -50.26293945 46.92553711 -48.25390625 45.5625 C-47.52123535 45.05702637 -46.78856445 44.55155273 -46.03369141 44.03076172 C-43.09937538 42.14770914 -40.13651605 40.31750478 -37.15844727 38.50463867 C-27.06440065 32.2421787 -21.0608848 25.4174582 -14.703125 15.53515625 C-12.82457551 12.69486755 -10.89912176 9.89200214 -8.953125 7.09765625 C-8.529104 6.44047607 -8.10508301 5.7832959 -7.66821289 5.10620117 C-5.2822736 1.67061477 -4.2163401 0.60932341 0 0 Z" transform="translate(55.703125,53.46484375)"/></svg>
            Colheita vinculada ({{ proc.colheita ? 1 : 0 }})
          </span>
        </div>
        <n-empty v-if="!proc.colheita" description="Nenhuma colheita vinculada" size="small" />
        <div v-else style="margin-bottom: 12px;">
          <div
            class="plantio-row plantio-row-clickable"
            role="button"
            tabindex="0"
            @click="emit('open-colheita', proc.colheita.id)"
            @keyup.enter="emit('open-colheita', proc.colheita.id)"
          >
            <div class="plantio-row-thumb">
              <img v-if="proc.colheita.imagem_url" :src="proc.colheita.imagem_url" alt="" />
              <n-icon v-else :size="32" class="plantio-row-emoji-icon"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2z"/></svg></n-icon>
            </div>
            <div class="plantio-row-body">
              <div class="plantio-row-meta">
                <span class="plantio-row-date">{{ fmtDate(proc.colheita.data_colheita, 'Data não informada') }}</span>
                <UserChip v-if="proc.colheita.creator" :user="proc.colheita.creator" />
              </div>
              <div v-if="proc.colheita.descricao" class="plantio-row-desc">{{ proc.colheita.descricao }}</div>
            </div>
            <svg v-if="proc.colheita.visibility" class="plantio-row-action" :title="VIS_LABELS_M[proc.colheita.visibility]" viewBox="0 0 24 24" style="width: 14px; height: 14px; opacity: 0.6;">
              <path v-if="proc.colheita.visibility === 'private'" fill="currentColor" d="M12,1L3,5V11C3,16.55 6.84,21.74 12,23C17.16,21.74 21,16.55 21,11V5L12,1M12,7C13.4,7 14.8,8.1 14.8,9.5V11C15.4,11 16,11.6 16,12.3V15.8C16,16.4 15.4,17 14.7,17H9.2C8.6,17 8,16.4 8,15.7V12.2C8,11.6 8.6,11 9.2,11V9.5C9.2,8.1 10.6,7 12,7M12,8.2C11.2,8.2 10.5,8.7 10.5,9.5V11H13.5V9.5C13.5,8.7 12.8,8.2 12,8.2Z"/>
              <path v-else-if="proc.colheita.visibility === 'public'" fill="currentColor" d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.89 1.97 2.45 1.97 4.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"/>
              <path v-else fill="currentColor" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm0-13c-2.76 0-5 2.24-5 5s2.24 5 5 5 5-2.24 5-5-2.24-5-5-5z"/>
            </svg>
          </div>
        </div>
      </template>

      <!-- Owner-only footer (modal: excluir processamento). -->
      <slot name="footer" />
    </n-space>
  </n-card>
</template>

<style scoped lang="sass">
// Every button on the card in bold — including slotted-in ones (+ anotação,
// + foto, + gasto, YouTube, excluir): slot content renders in the parent's
// scope but lives inside this root in the DOM, so :deep reaches it.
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

.modal-title-header
  display: flex
  flex-direction: column
  align-items: flex-start
  gap: 2px

.modal-title-text
  font-size: 16px
  font-weight: 600

.modal-creator-chip
  display: flex
  justify-content: flex-start
  align-items: baseline

.visibility-share-row
  display: flex
  justify-content: space-between
  align-items: center
  gap: 8px
  flex-wrap: wrap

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

// 320px used to be a hard landscape frame, so a portrait photo rendered at a
// fraction of the width with dead bars either side. `` gives the
// carousel the photo's own aspect ratio (the .carousel-fit* rules in style.css); 320px stays as
// the resting height until the first photo reports its size. The slide keeps
// its own flex centering because the image is nested inside ImagemOuVideo,
// out of reach of the global `.carousel-fit-slide > img` rule.
:deep(.plantio-detail-carousel)
  width: 100%
  min-height: 320px

// The photo sizes itself: full width in its own aspect ratio, so a portrait
// shot fills the view instead of shrinking inside the old fixed 320px landscape
// frame. `:deep` because the image lives inside ImagemOuVideo, out of reach of
// the global `.carousel-fit-slide > img` rule; that component sizes its own
// wrapper to fill whatever box it is given, so the height flows up from here.
.plantio-detail-slide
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

  // A playing YouTube embed has no intrinsic size, so it keeps a real box.
  :deep(.iov-frame)
    aspect-ratio: 16 / 9
    height: auto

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
