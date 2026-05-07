<template>
  <n-config-provider :theme="darkTheme">
    <n-message-provider>
      <template v-if="route.meta.requiresAuth">
        <TopMenu />
        <div class="filler" />
      </template>
      <div :class="{ telaPrincipal: route.meta.requiresAuth }">
        <RouterView />
      </div>
      <ConsentModal
        :show="showConsentModal"
        @accepted="handleConsentAccepted"
      />
    </n-message-provider>
  </n-config-provider>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, RouterView } from 'vue-router'
import TopMenu from './components/TopMenu.vue'
import ConsentModal from './components/ConsentModal.vue'
import { darkTheme } from 'naive-ui'
import { useAuthStore } from './stores/AuthStore'

const route = useRoute()
const authStore = useAuthStore()

const showConsentModal = computed(() =>
  authStore.isAuthenticated &&
  (authStore.consentStatus?.consentRequired ?? false)
)

function handleConsentAccepted() {
  authStore.refreshConsentStatus()
}
</script>

<style scoped lang="sass">
.filler
  height: 8rem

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
