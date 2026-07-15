<template>
  <div class="reset-container">
    <div class="reset-stack">
    <img src="/logo.png" alt="Feirinha de Sementes" class="site-logo" />
    <n-card class="reset-card" title="Redefinir Senha" size="large">
      <n-alert v-if="!token" type="error" title="Link inválido" class="error-alert">
        Token ausente ou link inválido. Solicite um novo email de recuperação.
        <div style="margin-top: 8px;">
          <n-button tertiary size="small" @click="requestNewLink">Solicitar novo link</n-button>
        </div>
      </n-alert>
      <n-alert v-if="pageError" type="error" :title="pageError" class="error-alert" />
      <n-form ref="formRef" :model="form" :rules="rules" @submit.prevent="onSubmit">
        <n-form-item label="Nova Senha" path="novaSenha">
          <n-input v-model:value="form.novaSenha" type="password" show-password-on="click" placeholder="Mínimo 8 caracteres, 1 maiúscula, 1 número, 1 especial" />
        </n-form-item>
        <n-form-item label="Confirmar" path="confirmar">
          <n-input v-model:value="form.confirmar" type="password" show-password-on="click" placeholder="Repita a nova senha" />
        </n-form-item>
        <n-space>
          <n-button @click="goHome">Cancelar</n-button>
          <n-button type="primary" :disabled="!token" :loading="isSubmitting" @click="onSubmit">Salvar nova senha</n-button>
        </n-space>
        <n-alert v-if="authStore.error" type="error" :title="authStore.error" closable @close="authStore.clearError" class="error-alert" />
      </n-form>
    </n-card>
    </div>

    <!-- Success/Error Modal -->
    <n-modal v-model:show="showResultModal" :mask-closable="false">
      <n-card
        :style="{ width: '400px' }"
        :title="resetSuccess ? 'Senha Redefinida!' : 'Erro ao Redefinir Senha'"
        :bordered="false"
        size="large"
        role="dialog"
        aria-modal="true"
      >
        <div style="text-align: center; padding: 1rem 0;">
          <n-icon v-if="resetSuccess" size="64" color="#18a058">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
              <path fill="currentColor" d="M256 48C141.31 48 48 141.31 48 256s93.31 208 208 208 208-93.31 208-208S370.69 48 256 48zm108.25 138.29l-134.4 160a16 16 0 01-12 5.71h-.27a16 16 0 01-11.89-5.3l-57.6-64a16 16 0 1123.78-21.4l45.29 50.32 122.59-145.91a16 16 0 0124.5 20.58z"/>
            </svg>
          </n-icon>
          <n-icon v-else size="64" color="#d03050">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
              <path fill="currentColor" d="M256 48C141.31 48 48 141.31 48 256s93.31 208 208 208 208-93.31 208-208S370.69 48 256 48zm75.31 260.69a16 16 0 11-22.62 22.62L256 278.63l-52.69 52.68a16 16 0 01-22.62-22.62L233.37 256l-52.68-52.69a16 16 0 0122.62-22.62L256 233.37l52.69-52.68a16 16 0 0122.62 22.62L278.63 256z"/>
            </svg>
          </n-icon>
          <p style="margin-top: 1rem; font-size: 1rem;">
            {{ modalMessage }}
          </p>
        </div>
        <template #footer>
          <div style="display: flex; justify-content: center;">
            <n-button v-if="resetSuccess" type="primary" @click="handleModalClose">
              Ir para Login
            </n-button>
            <n-button v-else @click="showResultModal = false">
              Fechar
            </n-button>
          </div>
        </template>
      </n-card>
    </n-modal>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useBackButtonClose } from '../utils/backButtonClose'
import { useRoute, useRouter } from 'vue-router'
import type { FormInst, FormRules } from 'naive-ui'
import { useAuthStore } from '../stores/AuthStore'

const authStore = useAuthStore()
const route = useRoute()
const router = useRouter()

const token = String(route.query.token || '')

const formRef = ref<FormInst | null>(null)
const form = ref({ novaSenha: '', confirmar: '' })
const pageError = ref<string | null>(null)
const isSubmitting = ref(false)
const showResultModal = ref(false)
const resetSuccess = ref(false)
const modalMessage = ref('')

const rules: FormRules = {
  novaSenha: [
    { required: true, message: 'Nova senha é obrigatória', trigger: 'blur' },
    { min: 8, message: 'Mínimo 8 caracteres', trigger: 'blur' },
    { pattern: /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]+$/, message: 'Deve conter 1 minúscula, 1 maiúscula, 1 número e 1 especial', trigger: 'blur' }
  ],
  confirmar: [
    { required: true, message: 'Confirme a senha', trigger: 'blur' },
    { validator: () => form.value.confirmar === form.value.novaSenha || new Error('As senhas não coincidem'), trigger: ['blur','input'] }
  ]
}

async function onSubmit() {
  if (!formRef.value) return
  if (!token) {
    pageError.value = 'Token ausente ou inválido.'
    return
  }
  try {
    await formRef.value.validate()
    pageError.value = null
    isSubmitting.value = true
    
    const resp = await fetch(`${authStore.apiBase}/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, novaSenha: form.value.novaSenha })
    })
    
    const isJson = resp.headers.get('content-type')?.includes('application/json')
    const data: { error?: string; message?: string } = isJson ? await resp.json().catch(() => ({})) : {}
    
    if (resp.ok) {
      resetSuccess.value = true
      modalMessage.value = 'Sua senha foi redefinida com sucesso! Você já pode fazer login com a nova senha.'
      showResultModal.value = true
    } else {
      resetSuccess.value = false
      const errorMsg = data?.error || 'Falha ao redefinir senha. O link pode estar expirado ou inválido.'
      modalMessage.value = errorMsg
      showResultModal.value = true
      
      console.error('Reset failed', data)
      pageError.value = errorMsg
    }
  } catch (err) {
    // validation error - don't show modal for validation failures
    console.error('Validation error:', err)
  } finally {
    isSubmitting.value = false
  }
}

function handleModalClose() {
  showResultModal.value = false
  if (resetSuccess.value) {
    router.push('/')
  }
}

function goHome() { router.push('/') }

function requestNewLink() {
  router.push({ path: '/', query: { forgot: '1' } })
}

// Phone/browser Back closes these modals instead of navigating away.
useBackButtonClose(showResultModal)
</script>

<style scoped>
.reset-container { min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 2rem; }
.reset-stack { display: flex; flex-direction: column; align-items: center; width: 100%; max-width: 420px; gap: 1.25rem; }
.site-logo { max-width: 260px; width: 100%; }
.reset-card { width: 100%; }
.error-alert { margin-bottom: 1rem; }
</style>
