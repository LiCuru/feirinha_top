<template>
  <div class="verify-container">
    <div class="verify-stack">
    <img src="/logo.png" alt="Feirinha de Sementes" class="site-logo" />
    <n-card class="verify-card" title="Verificação de Email" size="large">
      <div v-if="status === 'idle' || status === 'loading'" class="center">
        <n-spin size="large" />
        <p>Verificando seu email...</p>
      </div>
      <div v-else-if="status === 'success'" class="center">
        <n-result status="success" title="Email verificado!" description="Seu email foi verificado com sucesso. Você já pode entrar." />
        <n-button type="primary" @click="goToLogin">Ir para o login</n-button>
      </div>
      <div v-else class="center">
        <n-result status="error" title="Falha na verificação" :description="errorMsg || 'Token inválido ou expirado'" />
        <n-button @click="goToLogin">Voltar</n-button>
      </div>
    </n-card>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useMessage } from 'naive-ui'
import ENDERECO_DE_REDE_DA_API from '../environment/environment'

const route = useRoute()
const router = useRouter()
const message = useMessage()

const status = ref<'idle' | 'loading' | 'success' | 'error'>('idle')
const errorMsg = ref<string>('')

function goToLogin() {
  // Straight to the sign-in form — the visitor just verified their e-mail to
  // log in, so skip the default Feirinha landing tab.
  router.push({ name: 'login', query: { tab: 'entrar' } })
}

onMounted(async () => {
  status.value = 'loading'
  const token = route.query.token as string | undefined
  if (!token) {
    status.value = 'error'
    errorMsg.value = 'Token ausente'
    return
  }
  try {
    const res = await fetch(`${ENDERECO_DE_REDE_DA_API}/auth/verify-email?token=${encodeURIComponent(token)}`)
    const data = await res.json().catch(() => ({}))
    if (res.ok) {
      status.value = 'success'
      message.success('Email verificado com sucesso!')
    } else {
      status.value = 'error'
      errorMsg.value = data?.error || 'Token inválido ou expirado'
    }
  } catch {
    status.value = 'error'
    errorMsg.value = 'Erro de rede'
  }
})
</script>

<style scoped>
.verify-container { min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 2rem; }
.verify-stack { display: flex; flex-direction: column; align-items: center; width: 100%; max-width: 480px; gap: 1.25rem; }
.site-logo { max-width: 260px; width: 100%; }
.verify-card { width: 100%; }
.center { display: flex; flex-direction: column; align-items: center; gap: 12px; }
</style>
