<template>
  <n-config-provider :theme="darkTheme">
    <n-message-provider>
      <n-dialog-provider>
        <template v-if="route.meta.requiresAuth">
          <TopMenu />
          <div class="filler" />
        </template>
        <div :class="{ telaPrincipal: route.meta.requiresAuth }">
          <RouterView />
        </div>
        <div v-if="route.meta.requiresAuth" class="bottom-filler" />
      </n-dialog-provider>
    </n-message-provider>
  </n-config-provider>
</template>

<script setup lang="ts">
import { useRoute, RouterView } from 'vue-router'
import TopMenu from './components/TopMenu.vue'
import { darkTheme } from 'naive-ui'

const route = useRoute()
</script>

<style scoped lang="sass">
.filler
  height: 3rem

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
