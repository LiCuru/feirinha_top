<template>
  <n-config-provider :theme="darkTheme">
    <n-message-provider>
      <n-dialog-provider>
        <!--
          App shell as a flex column that fills the viewport (100dvh). The menus
          are NORMAL flex children (NOT position:fixed) and only the middle
          (#app-scroll) scrolls. Mobile browsers shift/repaint `position: fixed`
          layers when their dynamic toolbar collapses (Firefox for Android keeps
          them mis-pinned) — making the bars plain flex children sidesteps that
          entirely: the shell tracks the visual viewport, so the bars always sit
          flush at the top and bottom edges.

          TopMenu renders at the top; per-view bottom bars teleport into
          #app-bottom-slot so they live OUTSIDE the scroll area (and so each
          view keeps owning its own bar's markup + handlers).
        -->
        <div class="app-shell">
          <div v-if="showShell" class="app-top">
            <TopMenu />
          </div>
          <div id="app-scroll" class="app-scroll">
            <div :class="{ telaPrincipal: showShell }">
              <RouterView />
            </div>
          </div>
          <div id="app-bottom-slot" class="app-bottom-slot" />
        </div>
      </n-dialog-provider>
    </n-message-provider>
  </n-config-provider>
</template>

<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, RouterView } from 'vue-router'
import TopMenu from './components/TopMenu.vue'
import { darkTheme } from 'naive-ui'
import { useAuthStore } from './stores/AuthStore'

const authStore = useAuthStore()
const route = useRoute()
// Logged in AND not on a guest route (login). Keeps the menu off the login page
// even in the brief authenticated-but-not-yet-redirected window after sign-in.
const showShell = computed(() => authStore.isAuthenticated && !route.meta.requiresGuest)

// Pin the app-shell height to the visually-visible viewport. visualViewport
// reports the real visible area (excluding the collapsing browser toolbar, the
// system nav bar, and any open keyboard); CSS 100dvh/100vh can transiently
// overshoot it on Chrome for Android, which clipped the bottom bar. Kept in
// sync on the events that change that height.
function syncViewportHeight() {
  const h = window.visualViewport?.height ?? window.innerHeight
  document.documentElement.style.setProperty('--app-vh', `${h}px`)
}

const vv = typeof window !== 'undefined' ? window.visualViewport : null

onMounted(() => {
  syncViewportHeight()
  vv?.addEventListener('resize', syncViewportHeight)
  window.addEventListener('resize', syncViewportHeight)
  window.addEventListener('orientationchange', syncViewportHeight)
})

onBeforeUnmount(() => {
  vv?.removeEventListener('resize', syncViewportHeight)
  window.removeEventListener('resize', syncViewportHeight)
  window.removeEventListener('orientationchange', syncViewportHeight)
})
</script>

<style scoped lang="sass">
.app-shell
  display: flex
  flex-direction: column
  // `--app-vh` is set from window.visualViewport.height (see script) so the
  // shell matches the *actually-visible* area. Chrome for Android reports
  // 100dvh/100vh taller than the visible viewport during toolbar/system-bar
  // transitions; with `overflow: hidden` that pushed the last flex child (the
  // teleported bottom bar) below the fold and clipped it — the intermittent
  // "hidden bottom menu". 100vh/100dvh remain as fallbacks before the script
  // runs or where visualViewport is unavailable.
  height: 100vh
  height: 100dvh
  height: var(--app-vh, 100dvh)
  overflow: hidden

// TopMenu wrapper — fixed-height top of the shell.
.app-top
  flex: 0 0 auto

// The single scroll surface. `min-height: 0` lets it shrink within the flex
// column so its own overflow scrolls (instead of the column overflowing).
.app-scroll
  flex: 1 1 auto
  min-height: 0
  overflow-y: auto
  overflow-x: hidden
  -webkit-overflow-scrolling: touch

// Teleport landing zone for per-view bottom bars. Zero height when empty.
.app-bottom-slot
  flex: 0 0 auto

$tablet: 640px
$desktop: 900px

@media (max-width: $tablet)
  .telaPrincipal
    width: 100vw

@media (min-width: $tablet)
  .telaPrincipal
    width: 90vw
    margin: auto

@media (min-width: $desktop)
  .telaPrincipal
    width: 80vw
    margin: auto
</style>
