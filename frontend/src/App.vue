<template>
<n-config-provider :theme="darkTheme">
  <n-message-provider>
  <!-- Verification hash route (no router): show verification view if URL hash matches -->
  <VerifyEmail v-if="showVerify" />
  <!-- Routed pages like ResetPassword -->
  <RouterView v-else-if="routeMatches" />
  <!-- Public (unauthenticated) area: show Mercado/Login tabs when not on a routed page -->
  <PublicTabs v-else-if="!authStore.isAuthenticated && !isCheckingAuth" />
    
    <!-- Show loading spinner while checking authentication -->
    <div v-else-if="isCheckingAuth" class="loading-container">
      <n-spin size="large" />
      <p>Verificando autenticação...</p>
    </div>
    
    <!-- Authenticated area -->
    <div v-else>
      <TopMenu/>
      <div class='filler'></div>
      <div class="telaPrincipal">
        <MeusProdutos v-if="topMenuStore.telaPrincipal == 'Meus Produtos'"/>
        <EditarProduto v-if="topMenuStore.telaPrincipal.startsWith('update')" />
        <AdicionarProduto v-if="topMenuStore.telaPrincipal == 'Adicionar Produto'"/>
        <ProdutosDoMercado v-if="topMenuStore.telaPrincipal == 'Posts'"/>
        <AtualizarPerfil v-if="topMenuStore.telaPrincipal == 'Perfil'"/>
        <SecurityDashboard v-if="topMenuStore.telaPrincipal == 'Segurança' && authStore.isAdmin"/>
      </div>
    </div>
  </n-message-provider>
</n-config-provider>
</template>

<script setup lang="ts">
import { ref, onMounted, computed } from 'vue'
import { RouterView, useRoute } from 'vue-router'
import TopMenu from './components/TopMenu.vue'
import PublicTabs from './components/PublicTabs.vue'
import { useTelaPrincipalStore } from './stores/TelaPrincipalStore';
import { useAuthStore } from './stores/AuthStore';
import MeusProdutos from './views/MeusProdutos.vue';
import EditarProduto from './views/EditarProduto.vue';
import AdicionarProduto from './views/AdicionarProduto.vue';
import ProdutosDoMercado from './views/ProdutosDoMercado.vue';
import AtualizarPerfil from './views/AtualizarPerfil.vue';
import VerifyEmail from './views/VerifyEmail.vue';
import SecurityDashboard from './views/SecurityDashboard.vue';
// LoginPage now rendered inside PublicTabs
import { darkTheme } from 'naive-ui'

const topMenuStore = useTelaPrincipalStore()
const authStore = useAuthStore()
const isCheckingAuth = ref(true)
const showVerify = ref(false)
// Reactively determine if the current route is handled by the router
const route = useRoute()
const routeMatches = computed(() => !!route.matched.length)

// Check authentication on app load
onMounted(async () => {
  // Hash-based pseudo-route for email verification: #/verify-email
  const evaluateHash = () => {
    const h = window.location.hash || ''
    showVerify.value = h.startsWith('#/verify-email')
  }
  evaluateHash()
  window.addEventListener('hashchange', evaluateHash)
  await authStore.checkAuth()
  isCheckingAuth.value = false
})
</script>

<style scoped lang="sass">
.loading-container
  min-height: 100vh
  display: flex
  flex-direction: column
  align-items: center
  justify-content: center
  gap: 1rem
  
  p
    color: white
    font-size: 1.1rem

.filler
  height: 8rem

h1
  color: white

$tablet: 640px
$desktop: 900px

//phone
@media (max-width: $tablet)
    .telaPrincipal
        width: 100vw

//tablet
@media (min-width: $tablet)
    .telaPrincipal
        width: 90vw
        margin: auto

//desktop
@media (min-width: $desktop)
    .telaPrincipal
        width: 80vw
        margin: auto
</style>
