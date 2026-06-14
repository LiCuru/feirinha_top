<template>
  <n-config-provider :theme="darkTheme">
    <n-message-provider>
      <n-dialog-provider>
        <!--
          Show the app shell (TopMenu + spacing) whenever the user is logged in,
          rather than keying off `route.meta.requiresAuth`. Some authed-relevant
          routes are intentionally public (e.g. /u/:slug, viewable logged-out);
          gating on auth keeps the menu present for logged-in users there while
          logged-out visitors still get the bare public view.
        -->
        <template v-if="authStore.isAuthenticated">
          <TopMenu />
          <div class="filler" />
        </template>
        <div :class="{ telaPrincipal: authStore.isAuthenticated }">
          <RouterView />
        </div>
        <div v-if="authStore.isAuthenticated" class="bottom-filler" />
      </n-dialog-provider>
    </n-message-provider>
  </n-config-provider>
</template>

<script setup lang="ts">
import { RouterView } from 'vue-router'
import TopMenu from './components/TopMenu.vue'
import { darkTheme } from 'naive-ui'
import { useAuthStore } from './stores/AuthStore'

const authStore = useAuthStore()
</script>

<style scoped lang="sass">
// Spacer that pushes the routed view below TopMenu's fixed
// `.containerDoContainer`. The bar now has *two* stacked rows: the
// `<n-card>` carrying the app-nav `<n-tabs>` (~50px) and the `.iconsRow`
// carrying the cart/chat/notification icons + Mercado's teleported
// sub-tabs (~32–40px). The old 3rem (48px) only covered the tab row and
// left view titles in MinhasPlantas / UserProfile / MeusGrupos / Mercado
// sitting visually behind the iconsRow. 5.5rem (~88px) clears both rows
// with a hair of breathing room.
.filler
  height: 5.5rem

.bottom-filler
  height: 4rem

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
