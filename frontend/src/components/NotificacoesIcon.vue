<template>
  <!--
    Notification bell for the top menu (Phase 11a/c). Unread badge + popover
    list driven by NotificacoesStore. Clicking a notification marks it read
    and deep-links via its ref_tipo/ref_id (compra → mercado?compra=, conversa
    → mercado?conversa=). Realtime SSE wiring lives in TopMenu — this is a
    pure render component.
  -->
  <n-popover v-model:show="popoverOpen" trigger="click" placement="bottom" :show-arrow="false" :width="340">
    <template #trigger>
      <n-badge
        :value="notif.unread"
        :max="99"
        :show="notif.unread > 0"
        dot-type="error"
      >
        <n-icon
          :size="20"
          :title="`Notificações (${notif.unread} não lida(s))`"
          style="vertical-align: middle; cursor: pointer;"
        >
          <svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 22a2 2 0 0 0 2-2h-4a2 2 0 0 0 2 2Zm6-6V11a6 6 0 1 0-12 0v5l-2 2v1h16v-1Z"/></svg>
        </n-icon>
      </n-badge>
    </template>
    <div class="popover-body">
      <div class="popover-head">
        <strong>Notificações</strong>
        <div>
          <n-button size="tiny" text @click="notif.markAllRead()" :disabled="notif.unread === 0">Ler todas</n-button>
          <n-button size="tiny" text @click="notif.refreshList()">Atualizar</n-button>
        </div>
      </div>
      <div v-if="notif.loading" class="muted">Carregando…</div>
      <div v-else-if="notif.items.length === 0" class="muted">Sem notificações.</div>
      <div v-else class="rows">
        <div
          v-for="n in notif.items" :key="n.id"
          class="row"
          :class="{ unread: !n.lida }"
          @click="onNotif(n)"
        >
          <div class="row-main">
            <strong>{{ n.titulo }}</strong>
            <span class="ts">{{ formatTime(n.created_at) }}</span>
          </div>
          <div v-if="n.corpo" class="row-sub">{{ n.corpo }}</div>
        </div>
      </div>
    </div>
  </n-popover>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useNotificacoesStore, type Notificacao } from '../stores/NotificacoesStore'
import { useBackButtonClose } from '../utils/backButtonClose'
import { formatRelativeTime } from '../utils/formatTime'

const router = useRouter()
const notif = useNotificacoesStore()

const popoverOpen = ref(false)
useBackButtonClose(popoverOpen)

watch(popoverOpen, (isOpen) => {
  if (isOpen) notif.refreshList()
})

async function onNotif(n: Notificacao) {
  if (!n.lida) await notif.markRead(n.id)
  // Deep-link by ref_tipo/ref_id — same contract as the original bell.
  if (n.ref_tipo === 'compra' && n.ref_id) {
    router.push({ name: 'mercado', query: { compra: n.ref_id } })
  } else if (n.ref_tipo === 'conversa' && n.ref_id) {
    const compraId = (n.dados as any)?.compra_id
    if (compraId) router.push({ name: 'mercado', query: { conversa: compraId } })
    else router.push({ name: 'mercado' })
  }
}

// `formatTime` is the template-level alias for the shared util, so the
// template stays the same shape `formatTime(...)` while the implementation
// lives in one place.
const formatTime = formatRelativeTime
</script>

<style scoped>
.popover-body { max-height: 60vh; overflow: auto; padding: 4px; }
.popover-head { display: flex; justify-content: space-between; align-items: center; padding: 4px 6px 8px; }
.muted { color: #888; padding: 8px; font-size: 0.9em; }
.rows { display: flex; flex-direction: column; gap: 2px; }
.row { padding: 8px 6px; border-radius: 6px; cursor: pointer; }
.row:hover { background: rgba(255, 255, 255, 0.06); }
.row.unread { background: rgba(98, 159, 255, 0.08); }
.row-main { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
.row-sub {
  font-size: 0.85em;
  color: #aaa;
  margin-top: 2px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.ts { font-size: 0.75em; color: #888; }
</style>
