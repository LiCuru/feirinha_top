<!--
  "Add a YouTube video" control for an atividade (plantio / colheita / fabricação).

  Clicking reveals an input to paste a link. On submit it creates a video-backed
  `imagem` row (POST /imagens/video) and attaches it to the post via `attachUrl`
  (the same { imagem_id } endpoint photos use), then emits `added` so the parent
  reloads its carousel. The pasted link shows up as a video item in the carousel.
-->
<template>
  <div class="add-video">
    <n-button type="primary" :disabled="disabled" @click="open = true">
      <template #icon>
        <n-icon><svg viewBox="0 0 24 24"><path fill="currentColor" d="M10 15l5.19-3L10 9v6m11.56-7.83c.13.47.22 1.1.28 1.9.07.8.1 1.49.1 2.09L22 12c0 2.19-.16 3.8-.44 4.83-.25.9-.83 1.48-1.73 1.73-.47.13-1.33.22-2.65.28-1.3.07-2.49.1-3.59.1L12 19c-4.19 0-6.8-.16-7.83-.44-.9-.25-1.48-.83-1.73-1.73-.13-.47-.22-1.1-.28-1.9-.07-.8-.1-1.49-.1-2.09L2 12c0-2.19.16-3.8.44-4.83.25-.9.83-1.48 1.73-1.73.47-.13 1.33-.22 2.65-.28 1.3-.07 2.49-.1 3.59-.1L12 5c4.19 0 6.8.16 7.83.44.9.25 1.48.83 1.73 1.73z"/></svg></n-icon>
      </template>
      Adicionar vídeo do YouTube
    </n-button>

    <!-- Modal form (was an inline expansion). `open` keeps its
         useBackButtonClose registration, so the mobile back button closes the
         modal first and only then the detail card underneath. -->
    <n-modal
      v-model:show="open"
      preset="card"
      title="Adicionar vídeo do YouTube"
      style="width: min(92vw, 420px);"
      size="small"
      :bordered="false"
      :mask-closable="!saving"
      :close-on-esc="!saving"
      @after-leave="link = ''"
    >
      <div class="add-video-form">
        <n-input
          v-model:value="link"
          placeholder="Cole o link do YouTube"
          :disabled="saving"
          clearable
          @keyup.enter="submit"
        />
        <n-space justify="end" size="small">
          <n-button size="small" :disabled="saving" @click="cancel">Cancelar</n-button>
          <n-button size="small" type="primary" :loading="saving" @click="submit">Adicionar vídeo</n-button>
        </n-space>
      </div>
    </n-modal>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useBackButtonClose } from '../utils/backButtonClose'
import { useMessage } from 'naive-ui'
import { api } from '../utils/api'
import { isYoutubeUrl } from '../utils/youtube'

const props = defineProps<{
  /** Endpoint that links an imagem_id to the post, e.g. /auth/atividades/<id>/imagens */
  attachUrl: string
  disabled?: boolean
}>()
const emit = defineEmits<{ (e: 'added'): void }>()

const message = useMessage()
const open = ref(false)
// Mobile back dismisses the pasted-link form before anything underneath it.
useBackButtonClose(open)
const link = ref('')
const saving = ref(false)

function cancel() {
  open.value = false
  link.value = ''
}

async function submit() {
  const url = link.value.trim()
  if (!url) { message.warning('Cole um link do YouTube'); return }
  if (!isYoutubeUrl(url)) { message.error('O vídeo deve ser um link válido do YouTube'); return }
  saving.value = true
  try {
    // 1) Create the video-backed image row.
    const res = await api.post('/imagens/video', { video_url: url })
    const data = await res.json().catch(() => null)
    if (!res.ok || !data?.imagem?.id) {
      message.error(data?.error ?? 'Não foi possível adicionar o vídeo'); return
    }
    // 2) Attach it to the post like any other image.
    const linkRes = await api.post(props.attachUrl, { imagem_id: data.imagem.id })
    if (!linkRes.ok) {
      const err = await linkRes.json().catch(() => null)
      message.error(err?.error ?? 'Não foi possível anexar o vídeo'); return
    }
    message.success('Vídeo adicionado')
    cancel()
    emit('added')
  } catch {
    message.error('Erro de conexão')
  } finally {
    saving.value = false
  }
}
</script>

<style scoped lang="sass">
.add-video
  display: flex
  justify-content: center
  margin-top: 8px
.add-video-form
  width: 100%
  display: flex
  flex-direction: column
  gap: 8px
</style>
