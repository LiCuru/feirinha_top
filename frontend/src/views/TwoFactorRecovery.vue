<template>
  <div class="recovery-container">
    <div class="recovery-stack">
    <img src="/logo.png" alt="Feirinha de Sementes" class="site-logo" />
    <n-card class="recovery-card" title="Recuperar acesso 2FA" size="large">
      <n-alert v-if="!token" type="error" title="Link inválido" class="alert-gap">
        Token ausente ou link inválido. Solicite um novo email de recuperação na tela de login.
        <div style="margin-top: 8px;">
          <n-button tertiary size="small" @click="goHome">Voltar ao login</n-button>
        </div>
      </n-alert>

      <template v-if="token && !success">
        <n-alert type="warning" :show-icon="true" class="alert-gap">
          Esta operação irá <strong>desativar o 2FA</strong> da sua conta e encerrar todas as sessões ativas.
          Você precisará confirmar sua senha para prosseguir.
        </n-alert>

        <n-form ref="formRef" :model="form" :rules="rules" @submit.prevent="onSubmit">
          <n-form-item label="Senha atual" path="senha">
            <n-input
              v-model:value="form.senha"
              type="password"
              show-password-on="click"
              placeholder="Digite sua senha"
              :disabled="isSubmitting"
            />
          </n-form-item>
          <n-space>
            <n-button @click="goHome">Cancelar</n-button>
            <n-button type="error" :loading="isSubmitting" @click="onSubmit">Desativar 2FA e recuperar acesso</n-button>
          </n-space>
        </n-form>

        <n-alert v-if="pageError" type="error" :title="pageError" class="alert-gap" closable @close="pageError = null" />
      </template>

      <template v-if="success">
        <n-alert type="success" :show-icon="true" class="alert-gap">
          <strong>2FA desativado com sucesso.</strong><br />
          Por segurança, todas as suas sessões foram encerradas. Faça login novamente com sua senha.
        </n-alert>
        <n-button type="primary" block @click="goHome">Ir para o login</n-button>
      </template>
    </n-card>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { FormInst, FormRules } from 'naive-ui'
import { useAuthStore } from '../stores/AuthStore'

const authStore = useAuthStore()
const route = useRoute()
const router = useRouter()

const token = String(route.query.token || '')

const formRef = ref<FormInst | null>(null)
const form = ref({ senha: '' })
const pageError = ref<string | null>(null)
const isSubmitting = ref(false)
const success = ref(false)

const rules: FormRules = {
  senha: [{ required: true, message: 'Senha é obrigatória', trigger: 'blur' }],
}

async function onSubmit() {
  if (!formRef.value) return
  try { await formRef.value.validate() } catch { return }

  isSubmitting.value = true
  pageError.value = null

  const result = await authStore.verify2FARecovery(token, form.value.senha)
  isSubmitting.value = false

  if (result.ok) {
    success.value = true
    // Clear any existing session since all sessions are now revoked
    authStore.logout?.()
  } else {
    pageError.value = result.error ?? 'Erro ao verificar recuperação'
  }
}

function goHome() { router.push('/') }
</script>

<style scoped>
.recovery-container { min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 2rem; }
.recovery-stack { display: flex; flex-direction: column; align-items: center; width: 100%; max-width: 460px; gap: 1.25rem; }
.site-logo { max-width: 260px; width: 100%; }
.recovery-card { width: 100%; }
.alert-gap { margin-bottom: 1rem; }
</style>
