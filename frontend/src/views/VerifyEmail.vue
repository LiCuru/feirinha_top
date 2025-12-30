<template>
  <div class="verify-container">
    <n-card class="verify-card" title="Verificação de Email" size="large">
      <div v-if="status==='idle' || status==='loading'" class="center">
        <n-spin size="large" />
        <p>Verificando seu email...</p>
      </div>
      <div v-else-if="status==='success'" class="center">
        <n-result status="success" title="Email verificado!" description="Seu email foi verificado com sucesso. Você já pode entrar."/>
        <n-button type="primary" @click="goToLogin">Ir para o login</n-button>
      </div>
      <div v-else class="center">
        <n-result status="error" title="Falha na verificação" :description="errorMsg || 'Token inválido ou expirado'"/>
        <n-button @click="goToLogin">Voltar</n-button>
      </div>
    </n-card>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useMessage } from 'naive-ui'
import ENDERECO_DE_REDE_DA_API from '../environment/environment'

const status = ref<'idle'|'loading'|'success'|'error'>('idle')
const errorMsg = ref<string>('')
const message = useMessage()

function getTokenFromHash(): string | null {
  try {
    const hash = window.location.hash || ''
    const qIndex = hash.indexOf('?')
    if (qIndex === -1) return null
    const query = new URLSearchParams(hash.substring(qIndex + 1))
    return query.get('token')
  } catch {
    return null
  }
}

function goToLogin() {
  // Clear hash and return to default public view
  window.location.hash = ''
}

onMounted(async () => {
  status.value = 'loading'
  const token = getTokenFromHash()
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
.verify-card { width: 100%; max-width: 480px; }
.center { display: flex; flex-direction: column; align-items: center; gap: 12px; }
</style>
