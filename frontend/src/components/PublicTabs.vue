<template>
  <div class="public-tabs-wrapper">
    <n-card class="public-tabs-card" size="small" :bordered="false">
      <n-tabs class="container" v-model:value="activeTab" type="line" animated>
        <n-tab-pane name="posts" tab="Posts">
          <div class="tab-pane">
            <ProdutosDoMercado />
          </div>
        </n-tab-pane>
        <n-tab-pane name="login" tab="Login">
          <div class="tab-pane">
            <LoginPage />
          </div>
        </n-tab-pane>
      </n-tabs>
    </n-card>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import ProdutosDoMercado from '../views/ProdutosDoMercado.vue'
import LoginPage from '../views/Login.vue'

// Default to Posts tab for unauthenticated visitors
const activeTab = ref<'posts' | 'login'>('posts')
</script>

<style scoped lang="sass">
$tablet: 640px
$desktop: 900px

.public-tabs-wrapper
  min-height: 100vh
  display: flex
  flex-direction: column
  padding: 1rem

.public-tabs-card
  flex: 1
  background: transparent

// The class assigned directly to <n-tabs>
.container
  margin: 0 auto
  justify-content: space-between

// Deep selectors to reach internal naive-ui generated structure under scoped styles
:deep(.n-tabs)
  margin: 0 auto !important

:deep(.n-tabs-wrapper)
  margin: 0 auto !important
  max-width: 85rem
  width: 100%
  display: flex
  justify-content: center
  gap: 1.25rem

:deep(.n-tabs-nav)
  justify-content: center

// Center each tab pane content
:deep(.n-tab-pane)
  display: flex
  flex-direction: column
  align-items: stretch

:deep(.tab-pane)
  margin: 0 !important


// Inner wrapper we control
.tab-pane
  width: 100%
  max-width: 70rem
  margin: 0 auto
  display: flex
  flex-direction: column
  align-items: center

.descricao
  text-align: center

//phone
@media (max-width: $tablet)
  .container
    margin: 0 auto
  .tab-pane
    max-width: 100%

//tablet
@media (min-width: $tablet)
  .container
    width: 45rem
    margin: 0 auto

//desktop
@media (min-width: $desktop)
  .container
    width: 85rem
    margin: 0 auto
</style>
