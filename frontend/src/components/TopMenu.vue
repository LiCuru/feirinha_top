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
            <n-tab-pane name="grupos">
              <template #tab>
                <n-icon :size="20" title="Grupos" style="vertical-align: middle;">
                  <svg viewBox="0 0 24 24">
                    <path fill="currentColor" d="M16,13C15.71,13 15.38,13 15.03,13.05C16.19,13.89 17,15 17,16.5V19H23V16.5C23,14.17 18.33,13 16,13M8,13C5.67,13 1,14.17 1,16.5V19H15V16.5C15,14.17 10.33,13 8,13M8,11A3,3 0 0,0 11,8A3,3 0 0,0 8,5A3,3 0 0,0 5,8A3,3 0 0,0 8,11M16,11A3,3 0 0,0 19,8A3,3 0 0,0 16,5A3,3 0 0,0 13,8A3,3 0 0,0 16,11Z" />
                  </svg>
                </n-icon>
              </template>
            </n-tab-pane>
            <n-tab-pane name="plantas">
              <template #tab>
                <n-icon :size="20" title="Minhas plantas" style="vertical-align: middle;">
                  <span class="planta-solo-icon" />
                </n-icon>
              </template>
            </n-tab-pane>
            <n-tab-pane name="perfil-especie">
              <template #tab>
                <n-icon :size="20" title="Perfil da espécie" style="vertical-align: middle;">
                  <span class="planta-especie-icon" />
                </n-icon>
              </template>
            </n-tab-pane>
            <n-tab-pane name="mercado">
              <template #tab>
                <n-icon :size="20" title="Mercado" style="vertical-align: middle;">
                  <svg viewBox="0 0 24 24">
                    <path fill="currentColor" d="M17,18A2,2 0 0,1 19,20A2,2 0 0,1 17,22A2,2 0 0,1 15,20A2,2 0 0,1 17,18M1,2H4.27L5.21,4H20A1,1 0 0,1 21,5C21,5.17 20.95,5.34 20.88,5.5L17.3,11.97C16.96,12.58 16.3,13 15.55,13H8.1L7.2,14.63L7.17,14.75A0.25,0.25 0 0,0 7.42,15H19V17H7C5.9,17 5,16.1 5,15C5,14.65 5.09,14.32 5.24,14.04L6.6,11.59L3,4H1V2M7,18A2,2 0 0,1 9,20A2,2 0 0,1 7,22A2,2 0 0,1 5,20A2,2 0 0,1 7,18Z" />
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
          </n-tabs>
        </n-card>
        <!--
          Chat + notification icons live in their own fixed bar directly under
          the tab strip. They sit inside `.containerDoContainer` (which is
          already `position: fixed`), so the bar pins to the top of the
          viewport beneath the tabs and never scrolls away. They are *not*
          tab-panes — clicking just opens their popover.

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

const activeTab = computed(() => {
  if (route.name === 'seguranca') return 'seguranca'
  if (route.name === 'admin-termos') return 'admin-termos'
  if (route.name === 'planta-admin') return 'planta-admin'
  if (route.name === 'grupos' || route.name === 'atualizar-grupo') return 'grupos'
  if (route.name === 'plantas' || route.name === 'atualizar-planta') return 'plantas'
  if (route.name === 'perfil-especie') return 'perfil-especie'
  if (route.name === 'mercado') return 'mercado'
  return 'perfil'
})

const visibleTabs = computed(() => {
  const tabs = ['perfil', 'grupos', 'plantas', 'perfil-especie', 'mercado']
  if (authStore.hasLegalAccess) tabs.push('admin-termos')
  if (authStore.isAdmin) tabs.push('seguranca')
  if (authStore.hasPlantaAdminAccess) tabs.push('planta-admin')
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

function onSwipeEnd(e: TouchEvent) {
  if (swipeBlocked) return
  const dx = e.changedTouches[0].clientX - swipeStartX
  const dy = e.changedTouches[0].clientY - swipeStartY
  if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy)) return
  const tabs = visibleTabs.value
  const idx = tabs.indexOf(activeTab.value)
  if (idx === -1) return
  if (dx < 0 && idx < tabs.length - 1) router.push({ name: tabs[idx + 1] })
  else if (dx > 0 && idx > 0) router.push({ name: tabs[idx - 1] })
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

// planta_especie.svg rendered the same way so the "Perfil da espécie" tab
// icon tracks the active/inactive tab colour like the others.
.planta-especie-icon
  display: inline-block
  width: 100%
  height: 100%
  background-color: currentColor
  -webkit-mask: url('/planta_especie.svg') no-repeat center / contain
  mask: url('/planta_especie.svg') no-repeat center / contain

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
  position: fixed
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
