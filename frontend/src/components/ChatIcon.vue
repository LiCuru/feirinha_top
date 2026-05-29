<template>
  <!--
    Chat-thread icon for the top menu (Phase 11b). Renders the speech-bubble
    with a live unread badge driven by ChatStore. Clicking opens a popover
    listing the user's conversations; clicking a row deep-links to Mercado.vue
    with the order's compra_id so the chat modal opens over it.
    Lifecycle (realtime SSE + store init) lives in TopMenu — this component
    just renders.
  -->
  <n-popover v-model:show="popoverOpen" trigger="click" placement="bottom" :show-arrow="false" :width="320">
    <template #trigger>
      <n-badge
        :value="chatStore.unreadTotal"
        :max="99"
        :show="chatStore.unreadTotal > 0"
        dot-type="error"
      >
        <n-icon
          :size="20"
          :title="`Conversas (${chatStore.unreadTotal} não lida(s))`"
          style="vertical-align: middle; cursor: pointer;"
        >
          <svg viewBox="0 0 24 24"><path fill="currentColor" d="M20 2H4a2 2 0 0 0-2 2v18l4-4h14a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2Z"/></svg>
        </n-icon>
      </n-badge>
    </template>
    <div class="popover-body">
      <div class="popover-head">
        <strong>Conversas</strong>
        <n-button size="tiny" text @click="chatStore.refreshConversas()">Atualizar</n-button>
      </div>
      <div v-if="chatStore.loadingConversas" class="muted">Carregando…</div>
      <div v-else-if="chatStore.conversas.length === 0" class="muted">Sem conversas.</div>
      <div v-else class="rows">
        <div v-for="c in chatStore.conversas" :key="c.id" class="row" @click="openConversa(c)">
          <div class="row-main">
            <strong>{{ c.outro_participante?.nome || c.outro_participante?.username_slug || 'Usuário' }}</strong>
            <n-badge v-if="(c.nao_lidas ?? 0) > 0" :value="c.nao_lidas" type="error" />
          </div>
          <div class="row-sub">{{ c.ultima_mensagem?.corpo ?? '—' }}</div>
        </div>
      </div>
    </div>
  </n-popover>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useChatStore, type Conversa } from '../stores/ChatStore'
import { useBackButtonClose } from '../utils/backButtonClose'

const router = useRouter()
const chatStore = useChatStore()

// Controlled popover so the back-button helper can close it from the outside.
const popoverOpen = ref(false)
useBackButtonClose(popoverOpen)

// Refresh whenever the popover transitions to open — keeps badges + last
// message previews fresh even if the SSE stream missed an event.
watch(popoverOpen, (isOpen) => {
  if (isOpen) chatStore.refreshConversas()
})

function openConversa(c: Conversa) {
  if (c.compra_id) router.push({ name: 'mercado', query: { conversa: c.compra_id } })
}
</script>

<style scoped>
.popover-body { max-height: 60vh; overflow: auto; padding: 4px; }
.popover-head { display: flex; justify-content: space-between; align-items: center; padding: 4px 6px 8px; }
.muted { color: #888; padding: 8px; font-size: 0.9em; }
.rows { display: flex; flex-direction: column; gap: 2px; }
.row { padding: 8px 6px; border-radius: 6px; cursor: pointer; }
.row:hover { background: rgba(255, 255, 255, 0.06); }
.row-main { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
.row-sub {
  font-size: 0.85em;
  color: #aaa;
  margin-top: 2px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
</style>
