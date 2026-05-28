<template>
  <!--
    Phase 11a/b/c — bell (notifications) + speech-bubble (chat threads),
    both with live unread badges. The component owns the realtime SSE
    lifecycle for the session: ensureConnection on mount, disconnect on
    unmount. It is mounted in TopMenu, which only renders for auth'd users,
    so the token is always present here.
  -->
  <div class="bell-wrap">
    <!-- Chat icon -->
    <n-popover trigger="click" placement="bottom-end" :show-arrow="false" :width="320" :on-update:show="onChatPopover">
      <template #trigger>
        <n-badge :value="chatStore.unreadTotal" :max="99" :show="chatStore.unreadTotal > 0" dot-type="error">
          <n-button text style="color: #fff;" :title="`Conversas (${chatStore.unreadTotal} não lida(s))`">
            <template #icon>
              <n-icon><svg viewBox="0 0 24 24"><path fill="currentColor" d="M20 2H4a2 2 0 0 0-2 2v18l4-4h14a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2Z"/></svg></n-icon>
            </template>
          </n-button>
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

    <!-- Bell icon -->
    <n-popover trigger="click" placement="bottom-end" :show-arrow="false" :width="340" :on-update:show="onBellPopover">
      <template #trigger>
        <n-badge :value="notif.unread" :max="99" :show="notif.unread > 0" dot-type="error">
          <n-button text style="color: #fff;" :title="`Notificações (${notif.unread} não lida(s))`">
            <template #icon>
              <n-icon><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 22a2 2 0 0 0 2-2h-4a2 2 0 0 0 2 2Zm6-6V11a6 6 0 1 0-12 0v5l-2 2v1h16v-1Z"/></svg></n-icon>
            </template>
          </n-button>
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
  </div>
</template>

<script setup lang="ts">
import { onMounted, onBeforeUnmount, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useNotificacoesStore, type Notificacao } from '../stores/NotificacoesStore'
import { useChatStore, type Conversa } from '../stores/ChatStore'
import { useAuthStore } from '../stores/AuthStore'
import { ensureConnection, disconnect } from '../utils/realtime'

const router = useRouter()
const authStore = useAuthStore()
const notif = useNotificacoesStore()
const chatStore = useChatStore()

// Single source of truth: the realtime singleton stays in sync with the auth
// store's token (open on login, close on logout, switch on re-login).
watch(
  () => authStore.sessionToken,
  (token) => {
    if (token) {
      ensureConnection(token)
    } else {
      disconnect()
      notif.reset()
      chatStore.reset()
    }
  },
  { immediate: false },
)

onMounted(async () => {
  notif.init()
  chatStore.init()
  if (authStore.sessionToken) {
    ensureConnection(authStore.sessionToken)
    await Promise.all([notif.refreshCount(), chatStore.refreshUnread()])
  }
})

onBeforeUnmount(() => {
  // Don't disconnect here — TopMenu stays mounted across the app; logout
  // handles disconnect via the watcher above.
})

async function onBellPopover(show: boolean) {
  if (show) await notif.refreshList()
}

async function onChatPopover(show: boolean) {
  if (show) await chatStore.refreshConversas()
}

async function onNotif(n: Notificacao) {
  if (!n.lida) await notif.markRead(n.id)
  // Deep-link via ref_tipo/ref_id.
  if (n.ref_tipo === 'compra' && n.ref_id) {
    router.push({ name: 'mercado', query: { compra: n.ref_id } })
  } else if (n.ref_tipo === 'conversa' && n.ref_id) {
    // Open the order behind the conversation, if known.
    const compraId = n.dados?.compra_id
    if (compraId) router.push({ name: 'mercado', query: { conversa: compraId } })
    else router.push({ name: 'mercado' })
  }
}

function openConversa(c: Conversa) {
  if (c.compra_id) router.push({ name: 'mercado', query: { conversa: c.compra_id } })
}

function formatTime(iso: string): string {
  const d = new Date(iso)
  const now = Date.now()
  const diffMin = Math.round((now - d.getTime()) / 60000)
  if (diffMin < 1) return 'agora'
  if (diffMin < 60) return `${diffMin}m`
  if (diffMin < 60 * 24) return `${Math.round(diffMin / 60)}h`
  return d.toLocaleDateString('pt-BR')
}
</script>

<style scoped>
.bell-wrap {
  display: flex;
  gap: 8px;
  align-items: center;
}
.popover-body {
  max-height: 60vh;
  overflow: auto;
  padding: 4px;
}
.popover-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 4px 6px 8px;
}
.muted {
  color: #888;
  padding: 8px;
  font-size: 0.9em;
}
.rows {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.row {
  padding: 8px 6px;
  border-radius: 6px;
  cursor: pointer;
}
.row:hover { background: rgba(255, 255, 255, 0.06); }
.row.unread { background: rgba(98, 159, 255, 0.08); }
.row-main {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 8px;
}
.row-sub {
  font-size: 0.85em;
  color: #aaa;
  margin-top: 2px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.ts {
  font-size: 0.75em;
  color: #888;
}
</style>
