<template>
  <n-config-provider :theme="darkTheme">
    <div class="containerDoContainer">
      <div class="container">
        <n-card title="" style="margin-bottom: 16px; border-style: none;">
          <div class="menu-header">
            <div class="user-info">
              <n-text style="color: #fff; font-size: 0.9rem;">
                {{ authStore.user?.nome }}!
              </n-text>
            </div>
            <n-button
              text
              style="color: #fff;"
              @click="handleLogout"
              :loading="authStore.isLoading"
            >
              <template #icon>
                <n-icon>
                  <svg viewBox="0 0 24 24"><path fill="currentColor" d="M16 17v-3H9v-4h7V7l5 5-5 5M14 2a2 2 0 0 1 2 2v2h-2V4H4v16h10v-2h2v2a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h10Z"/></svg>
                </n-icon>
              </template>
              Sair
            </n-button>
          </div>
          <n-tabs
            :value="activeTab"
            justify-content="space-evenly"
            type="line"
            @update:value="handleTabChange"
          >
            <n-tab-pane name="perfil" tab="Perfil" />
            <n-tab-pane name="grupos" tab="Grupos" />
            <n-tab-pane v-if="authStore.hasLegalAccess" name="admin-termos" tab="📄 Termos (Admin)" />
            <n-tab-pane v-if="authStore.isAdmin" name="seguranca" tab="🔐 Segurança" />
          </n-tabs>
        </n-card>
      </div>
    </div>
  </n-config-provider>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { darkTheme, useMessage } from 'naive-ui'
import { useRouter, useRoute } from 'vue-router'
import { useAuthStore } from '../stores/AuthStore'

const router = useRouter()
const route = useRoute()
const authStore = useAuthStore()
const message = useMessage()

const activeTab = computed(() => {
  if (route.name === 'seguranca') return 'seguranca'
  if (route.name === 'admin-termos') return 'admin-termos'
  if (route.name === 'grupos' || route.name === 'atualizar-grupo') return 'grupos'
  return 'perfil'
})

function handleTabChange(name: string) {
  router.push({ name })
}

async function handleLogout() {
  try {
    await authStore.logout()
    router.push({ name: 'login' })
    message.success('Logout realizado com sucesso!')
  } catch {
    message.error('Erro ao fazer logout')
  }
}
</script>

<style scoped lang="sass">
$tablet: 640px
$desktop: 900px

.containerDoContainer
  position: fixed
  z-index: 1000
  width: 100%
  background-color: rgb(24, 24, 28)

.container
  width: 50%
  margin: auto

@media (max-width: $tablet)
  .container
    width: 100vw
    margin: auto

@media (min-width: $tablet)
  .container
    width: 45rem
    margin: auto

@media (min-width: $desktop)
  .container
    width: 45rem
    margin: auto
</style>
