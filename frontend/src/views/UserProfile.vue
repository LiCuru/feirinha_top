<template>
  <div class="user-profile-page">
    <n-button text size="small" class="back-btn" @click="goBack">← Voltar</n-button>

    <n-card class="profile-card" :bordered="false" size="huge">
      <h1 class="profile-handle">@{{ slug }}</h1>
      <n-text depth="3" style="font-size: 0.9rem;">
        Página de perfil pública. (Conteúdo público — plantas, plantios e colheitas
        com visibilidade pública — será listado aqui em uma próxima iteração.)
      </n-text>
    </n-card>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'

const route = useRoute()
const router = useRouter()

const slug = computed(() => {
  const v = route.params.slug
  return typeof v === 'string' ? v : ''
})

function goBack() {
  if (window.history.length > 1) router.back()
  else router.push('/plantas')
}
</script>

<style scoped>
.user-profile-page { padding: 12px 0; }
.back-btn { margin-bottom: 8px; }
.profile-card { width: 560px; max-width: 95vw; margin: 0 auto; }
.profile-handle { margin: 0 0 8px 0; font-size: 1.6rem; }
</style>
