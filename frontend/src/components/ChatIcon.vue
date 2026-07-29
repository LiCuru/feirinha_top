<template>
  <!--
    Chat-thread icon for the top menu (Phase 11b). Renders the speech-bubble
    with a live unread badge driven by ChatStore. Clicking opens a *centered
    modal* (was an `n-popover` anchored below the icon, but on mobile the
    icon sits at the far right of the iconsRow, so a 320px popover bottom-
    anchored to it clipped past the viewport edge — looked like nothing
    happened when the user tapped). `n-modal` centers in the viewport by
    default and scales cleanly to phone widths.

    Clicking a row deep-links to Mercado.vue with the order's compra_id so
    the per-thread chat modal opens over it. Lifecycle (realtime SSE +
    store init) lives in TopMenu — this component just renders.

    The click lives on a button wrapper rather than on the 20px `n-icon`: that
    glyph is a smaller target than a fingertip, and the unread bubble sits on
    top of its corner inside the badge root, so taps landing there hit nothing.
    `.topmenu-icon-hit` (style.css) grows the target to ~36px without changing
    the icon row's layout and makes the bubble click-through — same treatment
    the cart and notification icons get.
  -->
  <button
    type="button"
    class="topmenu-icon-hit"
    :title="`Conversas (${chatStore.unreadTotal} não lida(s))`"
    :aria-label="`Conversas, ${chatStore.unreadTotal} não lida(s)`"
    @click="popoverOpen = true"
  >
    <n-badge
      :value="chatStore.unreadTotal"
      :max="99"
      :show="chatStore.unreadTotal > 0"
      dot-type="error"
    >
      <n-icon :size="20" style="vertical-align: middle;">
        <svg viewBox="0 0 24 24"><path fill="currentColor" d="M20 2H4a2 2 0 0 0-2 2v18l4-4h14a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2Z"/></svg>
      </n-icon>
    </n-badge>
  </button>

  <n-modal
    v-model:show="popoverOpen"
    preset="card"
    title="Conversas"
    style="width: 92vw; max-width: 480px;"
    :close-on-esc="true"
    :mask-closable="true"
  >
    <template #header-extra>
      <!--
        Refresh icon replaces the "Atualizar" text label. `title` keeps the
        hover tooltip + screen-reader name (so the meaning isn't lost when
        the text is gone). Same circular-arrow glyph used in the
        notification modal below — both refresh affordances now read with
        the same icon, no per-modal text drift.
      -->
      <n-button size="tiny" text title="Atualizar" class="refresh-action" @click="chatStore.refreshConversas()">
        <template #icon>
          <n-icon>
            <svg viewBox="0 0 24 24"><path fill="currentColor" d="M17.65,6.35C16.2,4.9 14.21,4 12,4A8,8 0 0,0 4,12A8,8 0 0,0 12,20C15.73,20 18.84,17.45 19.73,14H17.65C16.83,16.33 14.61,18 12,18A6,6 0 0,1 6,12A6,6 0 0,1 12,6C13.66,6 15.14,6.69 16.22,7.78L13,11H20V4L17.65,6.35Z"/></svg>
          </n-icon>
        </template>
      </n-button>
    </template>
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
  </n-modal>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useChatStore, type Conversa } from '../stores/ChatStore'
import { useBackButtonClose } from '../utils/backButtonClose'

const router = useRouter()
const chatStore = useChatStore()

// Controlled visibility so the back-button helper can close it from the
// outside. Variable name kept as `popoverOpen` even though this is now an
// `n-modal` — renaming would touch the back-button-close contract and
// nothing else, so the cost-to-clarity ratio isn't worth it.
const popoverOpen = ref(false)
useBackButtonClose(popoverOpen)

// Refresh whenever the modal transitions to open — keeps badges + last
// message previews fresh even if the SSE stream missed an event.
watch(popoverOpen, (isOpen) => {
  if (isOpen) chatStore.refreshConversas()
})

function openConversa(c: Conversa) {
  // Open by conversa id so it works for BOTH order-bound chats and orderless
  // direct chats (the previous `compra_id`-only path silently did nothing for
  // direct conversations — you could see the message but not open the thread).
  // Close the list modal before navigating: (1) when the route change re-mounts
  // Mercado the per-thread ChatModal would overlap this one stacking-wise —
  // closing first keeps the z-index/mask clean; (2) if the user navigates back,
  // the list modal would otherwise still be open.
  popoverOpen.value = false
  router.push({ name: 'mercado', query: { conversaId: c.id } })
}
</script>

<style scoped>
/* `n-modal preset="card"` renders an "X" close button immediately after the
   `#header-extra` slot — the refresh icon used to kiss it. A small right-
   margin separates the two affordances so they don't read as a single
   touch target. */
.refresh-action { margin-right: 10px; }
.muted { color: #888; padding: 8px; font-size: 0.9em; text-align: center; }
.rows { display: flex; flex-direction: column; gap: 2px; max-height: 60vh; overflow-y: auto; }
.row { padding: 8px 6px; border-radius: 6px; cursor: pointer; transition: background-color 0.12s ease; }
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
