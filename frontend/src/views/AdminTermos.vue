<template>
  <div class="dashboard">
    <h1 class="page-title">Termos de Uso e Política de Privacidade</h1>

    <n-tabs v-model:value="activeTab" type="card" size="large" animated>
      <n-tab-pane name="termos" tab="📄 Termos de Uso">
        <DocSection
          doc-label="Termos de Uso"
          publish-endpoint="/admin/terms/termos"
          history-endpoint="/admin/terms/termos/history"
        />
      </n-tab-pane>

      <n-tab-pane name="politica" tab="🔒 Política de Privacidade">
        <DocSection
          doc-label="Política de Privacidade"
          publish-endpoint="/admin/terms/politica"
          history-endpoint="/admin/terms/politica/history"
        />
      </n-tab-pane>
    </n-tabs>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import DocSection from '../components/AdminTermos/DocSection.vue'

const activeTab = ref<'termos' | 'politica'>('termos')
</script>

<style scoped>
.dashboard {
  padding: 1.5rem;
  max-width: 1100px;
  margin: 0 auto;
}
.page-title {
  font-size: 1.5rem;
  margin-bottom: 1rem;
}
</style>
