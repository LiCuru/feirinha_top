<template>
  <n-config-provider :theme="darkTheme">
    <div class="containerDoContainer">
      <div class="container">
        <n-card title="" style="border-style: none; position: relative;" :content-style="{ padding: '0' }">
          <!--
            Logout stays absolutely positioned in the top-right corner. The chat
            and notification icons moved into the tab strip's `#prefix` slot so
            they live as part of the menu itself rather than floating next to
            logout. Clicking logout opens a confirmation modal instead of
            triggering the logout immediately.
          -->
          <div style="position: absolute; top: 6px; right: 8px; z-index: 1;">
            <n-button
              text
              style="color: #fff;"
              title="Sair"
              @click="showLogoutConfirm = true"
              :loading="authStore.isLoading"
            >
              <template #icon>
                <n-icon>
                  <svg viewBox="0 0 24 24"><path fill="currentColor" d="M16 17v-3H9v-4h7V7l5 5-5 5M14 2a2 2 0 0 1 2 2v2h-2V4H4v16h10v-2h2v2a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h10Z"/></svg>
                </n-icon>
              </template>
            </n-button>
          </div>
          <n-tabs
            :value="activeTab"
            justify-content="space-evenly"
            type="line"
            @update:value="handleTabChange"
          >
            <n-tab-pane name="perfil">
              <template #tab>
                <n-icon :size="20" title="Perfil" style="vertical-align: middle;">
                  <svg viewBox="0 0 24 24">
                    <path fill="currentColor" d="M12,4A4,4 0 0,1 16,8A4,4 0 0,1 12,12A4,4 0 0,1 8,8A4,4 0 0,1 12,4M12,14C16.42,14 20,15.79 20,18V20H4V18C4,15.79 7.58,14 12,14Z" />
                  </svg>
                </n-icon>
              </template>
            </n-tab-pane>
            <!--
              Grupos no longer lives as a top-level tab — it's now a
              sub-tab inside AtualizarPerfil (see AtualizarPerfil.vue's
              Teleport into #topmenu-actions-slot). Deep-links to `/grupos`
              and `/grupos/:grupoId` still work; they open the Perfil
              top-tab with the *grupos* sub-tab pre-selected.
            -->
            <n-tab-pane name="plantas">
              <template #tab>
                <n-icon :size="20" title="Minhas plantas" style="vertical-align: middle;">
                  <span class="planta-solo-icon" />
                </n-icon>
              </template>
            </n-tab-pane>
            <!--
              Perfil-da-espécie no longer lives as a top-level tab — it's
              now a sub-tab inside MinhasPlantas (see MinhasPlantas.vue's
              Teleport into #topmenu-actions-slot). Deep-links to
              `/perfil-especie/:especieId?` still work; they just open
              MinhasPlantas with the perfil-especie sub-tab selected.
            -->
            <n-tab-pane name="mercado">
              <template #tab>
                <n-icon :size="20" title="Mercado" style="vertical-align: middle;">
                  <!--
                    Storefront glyph — same one Mercado's "Produtos" sub-tab
                    uses. Replaces the previous shopping-cart icon so this
                    tab doesn't compete visually with the dedicated `CartIcon`
                    component sitting two columns to the right in the
                    iconsRow (both glyphs used to be carts, which read as a
                    duplicate target). "Stall / marketplace" is also a more
                    accurate metaphor for the whole tab than "cart".
                  -->
                  <svg viewBox="0 0 24 24">
                    <path fill="currentColor" d="M21.9,8.89L20.85,4.52C20.63,3.62 19.85,3 18.94,3H5.05C4.15,3 3.36,3.63 3.15,4.52L2.1,8.89C1.86,9.91 2.08,10.95 2.71,11.76C2.79,11.87 2.9,11.95 3,12.05V19A2,2 0 0,0 5,21H19A2,2 0 0,0 21,19V12.05C21.1,11.96 21.21,11.87 21.29,11.77C21.92,10.96 22.15,9.91 21.9,8.89M13,5H14.96L15.5,9.52C15.55,9.91 15.42,10.31 15.16,10.6C14.94,10.85 14.63,11 14.22,11C13.55,11 13,10.41 13,9.69V5M8.49,9.52L9.04,5H11V9.69C11,10.41 10.45,11 9.71,11C9.37,11 9.06,10.85 8.83,10.6C8.58,10.31 8.45,9.91 8.49,9.52M4.04,9.36L5.05,5H7.02L6.44,9.86C6.36,10.51 5.84,11 5.23,11C4.74,11 4.43,10.69 4.3,10.52C4.03,10.2 3.94,9.78 4.04,9.36M5,19V12.97C5.08,12.98 5.15,13 5.23,13C6.1,13 6.89,12.64 7.47,12.05C8.07,12.65 8.86,13 9.76,13C10.62,13 11.39,12.64 11.97,12.07C12.56,12.64 13.35,13 14.24,13C15.07,13 15.87,12.65 16.47,12.05C17.05,12.64 17.84,13 18.71,13C18.79,13 18.86,12.98 18.94,12.97V19H5M18.91,4.99L19.96,9.36C20.06,9.78 19.97,10.19 19.71,10.52C19.57,10.69 19.27,11 18.77,11C18.16,11 17.63,10.51 17.56,9.86L16.98,5L18.91,4.99Z" />
                  </svg>
                </n-icon>
              </template>
            </n-tab-pane>
            <n-tab-pane v-if="authStore.hasLegalAccess" name="admin-termos">
              <template #tab>
                <n-icon :size="20" title="Termos (Admin)" style="vertical-align: middle;">
                  <svg viewBox="0 0 24 24">
                    <path fill="currentColor" d="M14,2H6A2,2 0 0,0 4,4V20A2,2 0 0,0 6,22H18A2,2 0 0,0 20,20V8L14,2M18,20H6V4H13V9H18V20M10,19L12,15H9V10H15V15L13,19H10Z" />
                  </svg>
                </n-icon>
              </template>
            </n-tab-pane>
            <n-tab-pane v-if="authStore.isAdmin" name="seguranca">
              <template #tab>
                <n-icon :size="20" title="Segurança" style="vertical-align: middle;">
                  <svg viewBox="0 0 24 24">
                    <path fill="currentColor" d="M12,1L3,5V11C3,16.55 6.84,21.74 12,23C17.16,21.74 21,16.55 21,11V5L12,1M12,7C13.4,7 14.8,8.1 14.8,9.5V11C15.4,11 16,11.6 16,12.3V15.8C16,16.4 15.4,17 14.7,17H9.2C8.6,17 8,16.4 8,15.7V12.2C8,11.6 8.6,11 9.2,11V9.5C9.2,8.1 10.6,7 12,7M12,8.2C11.2,8.2 10.5,8.7 10.5,9.5V11H13.5V9.5C13.5,8.7 12.8,8.2 12,8.2Z" />
                  </svg>
                </n-icon>
              </template>
            </n-tab-pane>
            <n-tab-pane v-if="authStore.hasPlantaAdminAccess" name="planta-admin">
              <template #tab>
                <n-icon :size="20" title="Admin de plantas" style="vertical-align: middle;">
                  <span class="clipboard-icon" />
                </n-icon>
              </template>
            </n-tab-pane>
            <!--
              Moderação tab — visible only to users with the `moderacao /
              gerenciar` grant (mirrors how `seguranca` gates the security
              dashboard tab above). Same gavel/justice-scale glyph that
              signals "judging/review queue" in moderation UIs.
            -->
            <n-tab-pane v-if="authStore.hasModerationAccess" name="moderacao">
              <template #tab>
                <n-icon :size="20" title="Moderação" style="vertical-align: middle;">
                  <svg viewBox="0 0 24 24">
                    <path fill="currentColor" d="M12,3L2,12H5V20H10V14H14V20H19V12H22L12,3Z" style="display:none" />
                    <path fill="currentColor" d="M12,1L9,9L12,8L15,9L12,1M3.5,11L1,21H8L5.5,11H3.5M18.5,11L16,21H23L20.5,11H18.5M11,9V22H13V9H11Z" />
                  </svg>
                </n-icon>
              </template>
            </n-tab-pane>
          </n-tabs>
        </n-card>
        <!--
          Chat + notification icons live in their own row directly under the tab
          strip, inside `.containerDoContainer` — which is the in-flow top of the
          App.vue flex shell, so the whole menu stays at the top of the viewport
          without scrolling away. They are *not* tab-panes — clicking just opens
          their popover.

          The leading `#topmenu-actions-slot` is a Teleport target. Per-view
          components (Mercado.vue at the moment) teleport their own sub-tab
          strip into it, so view-specific navigation lands in the *remaining
          space to the left of the icons* instead of taking its own row
          beneath the bar. Empty target is fine: it just consumes no width
          when no view is teleporting.
        -->
        <div v-if="authStore.isAuthenticated" class="iconsRow">
          <div id="topmenu-actions-slot" class="topmenu-actions-slot"></div>
          <CartIcon />
          <ChatIcon />
          <NotificacoesIcon />
        </div>
      </div>
    </div>

    <!--
      Logout confirmation. The dialog preset handles the confirm/cancel buttons
      and closes automatically on either click; we wire the positive click to
      the actual logout so a stray tap on the icon can't sign the user out by
      accident. The button is painted in the error palette so the destructive
      action reads as destructive.
    -->
    <n-modal
      v-model:show="showLogoutConfirm"
      preset="dialog"
      type="warning"
      title="Sair da conta"
      content="Tem certeza que deseja sair? Você precisará entrar novamente para acessar sua conta."
      positive-text="Sair"
      negative-text="Cancelar"
      :positive-button-props="{ type: 'error', loading: authStore.isLoading }"
      :mask-closable="!authStore.isLoading"
      :close-on-esc="!authStore.isLoading"
      @positive-click="performLogout"
    />
  </n-config-provider>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue'
import { darkTheme, useMessage } from 'naive-ui'
import { useRouter, useRoute } from 'vue-router'
import { useAuthStore } from '../stores/AuthStore'
import { useNotificacoesStore } from '../stores/NotificacoesStore'
import { useChatStore } from '../stores/ChatStore'
import { useCartStore } from '../stores/CartStore'
import { ensureConnection, disconnect } from '../utils/realtime'
import ChatIcon from './ChatIcon.vue'
import NotificacoesIcon from './NotificacoesIcon.vue'
import CartIcon from './CartIcon.vue'

// Phase 11 UX — confirm-before-logout. The dialog is gated by this ref; the
// icon now opens the dialog, and the dialog's positive button calls performLogout.
const showLogoutConfirm = ref(false)

// Realtime lifecycle (Phase 11c) — owned by TopMenu now that the bell + chat
// are split into two tab-pane icons. TopMenu is the natural owner because it
// is mounted whenever the user is authenticated; the original NotificacoesBell
// held this for the same reason.
const notifStore = useNotificacoesStore()
const chatStore = useChatStore()
const cartStore = useCartStore()

const router = useRouter()
const route = useRoute()
const authStore = useAuthStore()
const message = useMessage()

// True when the viewer is looking at *their own* /u/:slug profile.
const ehDonoDoPerfil = computed(() =>
  route.name === 'user-profile'
  && !!authStore.user?.username_slug
  && route.params.slug === authStore.user.username_slug,
)

const activeTab = computed(() => {
  if (route.name === 'seguranca') return 'seguranca'
  if (route.name === 'moderacao') return 'moderacao'
  if (route.name === 'admin-termos') return 'admin-termos'
  if (route.name === 'planta-admin') return 'planta-admin'
  // `perfil-especie` and `gastos` (Finanças) are sub-tabs inside MinhasPlantas,
  // so the top-level tab that highlights for `/plantas`, `/perfil-especie/*`
  // and `/gastos` is the same: "plantas".
  if (route.name === 'plantas' || route.name === 'atualizar-planta'
      || route.name === 'perfil-especie' || route.name === 'gastos') return 'plantas'
  // Your own profile lives under the Perfil cluster (reached via the "Meu
  // perfil" bottom-menu option), so the Perfil tab highlights there. Other
  // sellers' profiles and single-product pages are part of the marketplace.
  if (route.name === 'user-profile') return ehDonoDoPerfil.value ? 'perfil' : 'mercado'
  if (route.name === 'mercado' || route.name === 'produto') return 'mercado'
  // `grupos` / `atualizar-grupo` are sub-tabs of AtualizarPerfil, so the
  // top-level highlight is "perfil" for the whole Perfil-tab cluster.
  return 'perfil'
})

const visibleTabs = computed(() => {
  const tabs = ['perfil', 'plantas', 'mercado']
  if (authStore.hasLegalAccess) tabs.push('admin-termos')
  if (authStore.isAdmin) tabs.push('seguranca')
  if (authStore.hasPlantaAdminAccess) tabs.push('planta-admin')
  if (authStore.hasModerationAccess) tabs.push('moderacao')
  return tabs
})

function handleTabChange(name: string) {
  router.push({ name })
}

async function performLogout() {
  try {
    await authStore.logout()
    showLogoutConfirm.value = false
    router.push({ name: 'login' })
    message.success('Logout realizado com sucesso!')
  } catch {
    // Leave the modal open on failure so the user can retry without re-confirming.
    message.error('Erro ao fazer logout')
  }
}

// ── Swipe between tabs ─────────────────────────────────────────────────────
let swipeStartX = 0
let swipeStartY = 0
let swipeBlocked = false

function hasHorizontalScroll(el: Element | null): boolean {
  while (el && el !== document.body) {
    const { overflowX } = getComputedStyle(el)
    if ((overflowX === 'auto' || overflowX === 'scroll') && el.scrollWidth > el.clientWidth) return true
    el = el.parentElement
  }
  return false
}

// Naive UI's n-carousel handles its own horizontal swipe via transforms, not
// scroll — so `hasHorizontalScroll` can't see it. Walk up the ancestor chain
// looking for an n-carousel and block the tab-swipe there so the user's
// finger gesture goes to the carousel instead of the route navigation.
function startedInsideCarousel(el: Element | null): boolean {
  while (el && el !== document.body) {
    if (el.classList && el.classList.contains('n-carousel')) return true
    el = el.parentElement
  }
  return false
}

function onSwipeStart(e: TouchEvent) {
  swipeStartX = e.touches[0].clientX
  swipeStartY = e.touches[0].clientY
  const target = e.target as Element
  swipeBlocked = hasHorizontalScroll(target)
    || startedInsideCarousel(target)
    || !!document.querySelector('.n-modal-mask')
}

// Per top-tab: the rightmost sub-route within that tab's host view. Used on
// *backward* swipes (right swipe, new view enters from the left edge). The
// app's hosts + sub-tabs lay out as one flat strip:
//
//   [Perfil | Grupos] [Plantas | Perfil-especie] [Mercado]
//
// and the user expects each swipe to step ±1 position along that strip,
// crossing host boundaries seamlessly. The composable in each host already
// handles within-host steps; at a host edge the swipe propagates here, so
// TopMenu owns the *cross-host* step.
//
// Forward swipes (left swipe, new page enters from the right) already land
// on the next host's leftmost sub-route via `router.push({ name: nextTab })`
// — every host's top-tab name happens to be its leftmost sub-route, so no
// symmetric map is needed. Backward swipes need this map to find the
// previous host's rightmost sub.
//
// Tabs without sub-routes (mercado, admin tabs) aren't in the map and fall
// through to their own name via the `??` below.
const SUB_RIGHTMOST: Record<string, string> = {
  perfil: 'grupos',
  plantas: 'gastos',
}

function onSwipeEnd(e: TouchEvent) {
  if (swipeBlocked) return
  const dx = e.changedTouches[0].clientX - swipeStartX
  const dy = e.changedTouches[0].clientY - swipeStartY
  if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy)) return
  const tabs = visibleTabs.value
  const idx = tabs.indexOf(activeTab.value)
  if (idx === -1) return
  if (dx < 0 && idx < tabs.length - 1) {
    // Forward swipe — page enters from the right; next host's leftmost
    // (= the tab's own name).
    router.push({ name: tabs[idx + 1] })
  } else if (dx > 0 && idx > 0) {
    // Backward swipe — page enters from the left; previous host's
    // rightmost sub (`SUB_RIGHTMOST` lookup). Tabs not in the map fall
    // back to the tab's own name (e.g. mercado, admin tabs).
    const prev = tabs[idx - 1]
    router.push({ name: SUB_RIGHTMOST[prev] ?? prev })
  }
}

// Realtime: open the SSE connection while we have a token, tear it down when
// the user logs out. Same contract the old NotificacoesBell had — moved here
// because the icons are now two separate components and one of them shouldn't
// be the lifecycle owner over the other.
watch(
  () => authStore.sessionToken,
  (token) => {
    if (token) {
      ensureConnection(token)
      // Force a re-hydrate on every token flip so a login switch picks up
      // the new user's persistent cart instead of carrying over stale items.
      cartStore.hydrate(true)
    } else {
      disconnect()
      notifStore.reset()
      chatStore.reset()
      cartStore.reset()
    }
  },
  { immediate: false },
)

onMounted(async () => {
  document.addEventListener('touchstart', onSwipeStart, { passive: true })
  document.addEventListener('touchend', onSwipeEnd, { passive: true })

  // Idempotent — `init()` wires the realtime handlers exactly once per store.
  notifStore.init()
  chatStore.init()
  if (authStore.sessionToken) {
    ensureConnection(authStore.sessionToken)
    await Promise.all([notifStore.refreshCount(), chatStore.refreshUnread(), cartStore.hydrate()])
  }
})

onBeforeUnmount(() => {
  document.removeEventListener('touchstart', onSwipeStart)
  document.removeEventListener('touchend', onSwipeEnd)
})
</script>

<style scoped lang="sass">
$tablet: 640px
$desktop: 900px

// clipboard.svg rendered as a mask so it picks up the tab's currentColor,
// matching the other top-menu icons (including the active/inactive states).
.clipboard-icon
  display: inline-block
  width: 100%
  height: 100%
  background-color: currentColor
  -webkit-mask: url('/clipboard.svg') no-repeat center / contain
  mask: url('/clipboard.svg') no-repeat center / contain

// `.planta-especie-icon` lived here for the "Perfil da espécie" top-tab
// that was removed when perfil-especie became a sub-tab inside
// MinhasPlantas. The matching rule was moved to MinhasPlantas.vue's
// scoped block where it now drives the sub-tab icon.

// Plain plant icon for the "Minhas plantas" tab — same mask technique so the
// stroke colour follows the active/inactive tab state.
.planta-solo-icon
  display: inline-block
  width: 100%
  height: 100%
  background-color: currentColor
  -webkit-mask: url('/planta_solo.svg') no-repeat center / contain
  mask: url('/planta_solo.svg') no-repeat center / contain

.containerDoContainer
  // A normal in-flow block at the top of the App.vue flex shell (NOT fixed) —
  // see App.vue. Being a real flex child means the mobile dynamic toolbar can't
  // shift it the way it shifts position:fixed layers in Firefox for Android.
  z-index: 1000
  width: 100%
  background-color: rgb(24, 24, 28)

.container
  width: 50%
  margin: auto

// Phase 11 — chat + bell live in a fixed bar directly under the tab strip.
// Hosted by `.containerDoContainer` (already fixed, full-width, dark), so the
// row inherits the menu's geometry and pins to the top of the viewport. No
// separator — visually flows straight from the tab strip into this row. The
// SVG icons fill with `currentColor`, so setting a color here propagates to
// them; rgba(255, 255, 255, 0.82) is the Naive UI dark-theme inactive-tab
// text color, matching the look of the icons in `<n-tabs>` above.
.iconsRow
  display: flex
  align-items: center
  gap: 18px
  padding: 6px 12px
  color: rgba(255, 255, 255, 0.82)

// Teleport landing zone for view-specific sub-tabs (Mercado's
// Produtos/Minhas-compras and Meus-anúncios/Minhas-vendas strips). Grows to
// consume whatever width is left after the icons pack on the right; this is
// what pushes the icons to flex-end without needing `justify-content`. When
// nothing teleports in, the slot is empty and contributes zero visual
// weight — same as before the slot existed.
.topmenu-actions-slot
  flex: 1
  min-width: 0  // allow n-tabs inside to shrink instead of overflowing
  display: flex
  align-items: center
  overflow: hidden

@media (max-width: $tablet)
  .container
    width: 100vw
    margin: auto

@media (min-width: $tablet)
  .container
    width: 45rem
    margin: auto

@media (min-width: $desktop)
  .container
    width: 45rem
    margin: auto
</style>
