<template>
  <div class="detail-page">
    <!-- Chegou por um cartão "De outra feirinha": Voltar leva ao feed daqui. -->
    <VoltarParaOFeed v-if="chegouDeFora" @voltar="irAoFeed" />
    <n-button v-else text size="small" class="back-btn" @click="goBack">← Voltar</n-button>

    <!-- Página compartilhável de uma atividade (produção).
         Mesmo card do modal de MinhasPlantas; logado, o dono edita aqui também.
         Sem o slot #gastos — finanças nunca aparecem fora de Minhas plantas. -->
    <AtividadeDetailView
      v-if="atividadeId"
      class="detail-card"
      :atividade-id="atividadeId"
      :editable="authStore.isAuthenticated"
      @deleted="goToPlantas"
    >
      <template #not-found-extra>
        <n-button @click="goToPlantas">{{ authStore.isAuthenticated ? 'Ir para minhas plantas' : 'Ir para a feirinha' }}</n-button>
      </template>
    </AtividadeDetailView>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '../stores/AuthStore'
import AtividadeDetailView from '../components/AtividadeDetailView.vue'
import VoltarParaOFeed from '../components/VoltarParaOFeed.vue'
import { useChegadaDeOutraFeirinha } from '../utils/chegadaDeOutraFeirinha'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()

const { chegou: chegouDeFora, irAoFeed } = useChegadaDeOutraFeirinha()

const atividadeId = computed(() => {
  const id = route.params.atividadeId
  return typeof id === 'string' ? id : null
})

function goBack() {
  if (window.history.length > 1) router.back()
  else goToPlantas()
}
// Deslogado não tem "minhas plantas" — o lar é a aba Feirinha da vitrine.
function goToPlantas() {
  if (authStore.isAuthenticated) router.push('/plantas')
  else router.push({ name: 'login', query: { tab: 'produtos' } })
}
</script>

<style scoped lang="sass">
.detail-page
  padding: 12px 0

.back-btn
  margin-bottom: 8px
  @media (max-width: 640px)
    display: none

// Centraliza o card; o visual do card mora em AtividadeDetailView.
.detail-card
  width: 560px
  max-width: 95vw
  margin: 0 auto
  @media (max-width: 640px)
    width: 100vw
    max-width: 100vw
</style>
