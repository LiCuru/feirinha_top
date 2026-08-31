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
      <!--
        The trigger is a button wrapping the badge, not the bare 20px `n-icon`:
        `.topmenu-icon-hit` (style.css) grows it to a ~36px touch target without
        changing the icon row's layout — same treatment the cart and chat icons
        get. No `@click` here on purpose: n-popover appends its own toggle
        handler to the first vnode of this slot, which is now the button, so the
        whole padded area opens the list.
      -->
      <button
        type="button"
        class="topmenu-icon-hit"
        :title="`Notificações (${notif.unread} não lida(s))`"
        :aria-label="`Notificações, ${notif.unread} não lida(s)`"
      >
        <n-badge
          :value="notif.unread"
          :max="99"
          :show="notif.unread > 0"
          dot-type="error"
        >
          <n-icon :size="20" style="vertical-align: middle;">
            <svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 22a2 2 0 0 0 2-2h-4a2 2 0 0 0 2 2Zm6-6V11a6 6 0 1 0-12 0v5l-2 2v1h16v-1Z"/></svg>
          </n-icon>
        </n-badge>
      </button>
    </template>
    <div class="popover-body">
      <div class="popover-head">
        <strong>Notificações</strong>
        <!--
          Flex wrapper gives the two actions visible breathing room — the
          previous plain `<div>` placed "Ler todas" flush against the
          refresh icon with no gap, so on a phone they read as one touch
          target.
        -->
        <div class="popover-actions">
          <n-button size="tiny" text @click="notif.markAllRead()" :disabled="notif.unread === 0">Ler todas</n-button>
          <!--
            Refresh icon replaces the "Atualizar" text label. Same circular-
            arrow glyph used in ChatIcon.vue's modal header, so both refresh
            affordances stay visually identical. `title` preserves the hover
            tooltip + screen-reader name now that the visible text is gone.
          -->
          <n-button size="tiny" text title="Atualizar" @click="notif.refreshList()">
            <template #icon>
              <n-icon>
                <svg viewBox="0 0 24 24"><path fill="currentColor" d="M17.65,6.35C16.2,4.9 14.21,4 12,4A8,8 0 0,0 4,12A8,8 0 0,0 12,20C15.73,20 18.84,17.45 19.73,14H17.65C16.83,16.33 14.61,18 12,18A6,6 0 0,1 6,12A6,6 0 0,1 12,6C13.66,6 15.14,6.69 16.22,7.78L13,11H20V4L17.65,6.35Z"/></svg>
              </n-icon>
            </template>
          </n-button>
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
  if (n.ref_tipo === 'compra' && n.ref_id && ['comprovante_recebido', 'pagamento_recebido', 'reembolso_confirmado'].includes(n.tipo)) {
    // Avisos que só o VENDEDOR recebe → Vendas feitas com o pedido aberto
    // (mesmo deep-link do push).
    router.push({ name: 'mercado', query: { venda: n.ref_id } })
  } else if (n.ref_tipo === 'compra' && n.ref_id) {
    // Mudanças de status do pedido levam o tipo junto: o Mercado abre o
    // pedido e explica num modal o que aconteceu (mesmo link do push).
    const evento = n.tipo.startsWith('pedido_') || n.tipo === 'reembolso_comprovante' ? n.tipo : undefined
    router.push({ name: 'mercado', query: { compra: n.ref_id, ...(evento ? { evento } : {}) } })
  } else if (n.ref_tipo === 'conversa' && n.ref_id) {
    // `conversaId` abre a conversa direto (pedido ou chat direto) — mesmo
    // link do push. `compra_id` continua no `dados` para quem precisar.
    router.push({ name: 'mercado', query: { conversaId: n.ref_id } })
  } else if (n.ref_tipo === 'grupo_convite') {
    // Invitation → Perfil → Meus grupos, where the Convites section lives.
    router.push({ name: 'grupos' })
  } else if (n.ref_tipo === 'grupo' && n.ref_id) {
    // Grant/revoke/membership events → the grupo's own page (it switches the
    // lens on arrival if needed).
    router.push({ name: 'atualizar-grupo', params: { grupoId: n.ref_id } })
  } else if (n.ref_tipo === 'produto_venda' && n.ref_id) {
    // Anúncio aguardando aprovação / aprovado / reprovado → Mercado (Vender).
    router.push({ name: 'mercado', query: { anuncio: n.ref_id } })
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
/* Inline-flex with a gap so "Ler todas" and the refresh icon don't sit
   flush against each other — they're two distinct actions and now read
   as such. */
.popover-actions { display: inline-flex; align-items: center; gap: 10px; }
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
