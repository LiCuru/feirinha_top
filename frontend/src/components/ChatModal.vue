<template>
  <!--
    Phase 11b — chat modal for a single order's thread. Opened by the
    "Conversar" button on Mercado.vue order rows (and by the deep-links from
    the bell). Uses ChatStore as the single source of truth so the realtime
    handler updates the visible messages in place.
  -->
  <n-modal
    :show="show"
    @update:show="$emit('update:show', $event)"
    preset="card"
    style="width: 92vw; max-width: 520px;"
    :title="title"
    :close-on-esc="true"
    :mask-closable="true"
  >
    <div v-if="chatStore.loadingMensagens" class="muted">Carregando…</div>
    <div v-else class="thread" ref="threadEl">
      <div v-if="chatStore.currentMensagens.length === 0" class="muted">
        Nenhuma mensagem ainda. Diga algo!
      </div>
      <!--
        API returns newest-first; flex-direction column-reverse puts the newest
        at the bottom visually while keeping the natural scroll-to-bottom feel.
      -->
      <div v-else class="msg-list">
        <div
          v-for="m in chatStore.currentMensagens"
          :key="m.id"
          class="msg"
          :class="{ mine: isMine(m) }"
        >
          <div class="msg-corpo">{{ m.corpo }}</div>
          <div class="msg-meta">{{ formatRelativeTime(m.created_at) }}</div>
        </div>
      </div>
    </div>

    <template #footer>
      <div class="composer">
        <n-input
          v-model:value="rascunho"
          type="textarea"
          :autosize="{ minRows: 1, maxRows: 4 }"
          placeholder="Digite uma mensagem…"
          :disabled="chatStore.sending"
          @keydown="onKey"
        />
        <n-button type="primary" :loading="chatStore.sending" :disabled="!rascunho.trim()" @click="enviar">
          Enviar
        </n-button>
      </div>
    </template>
  </n-modal>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useChatStore, type Mensagem } from '../stores/ChatStore'
import { useAuthStore } from '../stores/AuthStore'
import { formatRelativeTime } from '../utils/formatTime'

defineProps<{ show: boolean }>()
defineEmits<{ (e: 'update:show', v: boolean): void }>()

const chatStore = useChatStore()
const authStore = useAuthStore()

const rascunho = ref('')
const threadEl = ref<HTMLElement | null>(null)

const title = computed(() => {
  const c = chatStore.currentConversa
  if (!c) return 'Conversa'
  return `Conversa com ${c.outro_participante?.nome || c.outro_participante?.username_slug || 'usuário'}`
})

function isMine(m: Mensagem): boolean {
  return m.remetente?.id === authStore.user?.id
}

async function enviar() {
  const ok = await chatStore.send(rascunho.value)
  if (ok) rascunho.value = ''
}

function onKey(e: KeyboardEvent) {
  // Enter sends, Shift+Enter inserts a newline (typical chat affordance).
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    enviar()
  }
}

// Reset the composer whenever a different thread is opened.
watch(() => chatStore.currentConversa?.id, () => { rascunho.value = '' })
</script>

<style scoped>
.thread {
  max-height: 50vh;
  overflow-y: auto;
  padding: 4px 2px;
}
.msg-list {
  display: flex;
  flex-direction: column-reverse;  /* newest-first array, newest-at-bottom view */
  gap: 6px;
}
.msg {
  align-self: flex-start;
  background: rgba(255, 255, 255, 0.05);
  border-radius: 10px;
  padding: 6px 10px;
  max-width: 80%;
}
.msg.mine {
  align-self: flex-end;
  background: rgba(98, 159, 255, 0.18);
}
.msg-corpo {
  white-space: pre-wrap;
  word-wrap: break-word;
}
.msg-meta {
  font-size: 0.7em;
  color: #888;
  margin-top: 2px;
}
.composer {
  display: flex;
  gap: 8px;
  align-items: flex-end;
}
.muted {
  color: #888;
  padding: 12px;
  text-align: center;
}
</style>
