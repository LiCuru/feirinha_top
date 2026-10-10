<template>
  <div class="dashboard">
    <n-tabs v-model:value="activeTab" type="card" size="large" animated>
      <n-tab-pane name="termos" tab="📄 Termos de Uso">
        <DocSection
          doc-label="Termos de Uso"
          publish-endpoint="/admin/terms/termos"
          history-endpoint="/admin/terms/termos/history"
          :draft-text="TEXTO_TERMOS_DE_USO"
          :draft-date="DATA_REDACAO"
        />
      </n-tab-pane>

      <n-tab-pane name="politica" tab="🔒 Política de Privacidade">
        <DocSection
          doc-label="Política de Privacidade"
          publish-endpoint="/admin/terms/politica"
          history-endpoint="/admin/terms/politica/history"
          :draft-text="TEXTO_POLITICA_DE_PRIVACIDADE"
          :draft-date="DATA_REDACAO"
        />
      </n-tab-pane>
    </n-tabs>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import DocSection from '../components/AdminTermos/DocSection.vue'
import { TEXTO_TERMOS_DE_USO, TEXTO_POLITICA_DE_PRIVACIDADE, DATA_REDACAO } from '../legal'

const activeTab = ref<'termos' | 'politica'>('termos')
</script>

<style scoped>
.dashboard {
  padding: 1.5rem;
  max-width: 1100px;
  margin: 0 auto;
}
</style>
