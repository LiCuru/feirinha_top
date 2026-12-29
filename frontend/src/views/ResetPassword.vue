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

        <!-- 2026-10-13: o link prova posse do e-mail, não da conta. Com 2FA
             ativo, a senha nova só entra com o código — os métodos vêm de
             /auth/reset-password/etapa, os mesmos que o login aceita. -->
        <template v-if="metodos.length > 0">
          <n-divider style="margin: 8px 0 16px;">Verificação em duas etapas</n-divider>
          <n-radio-group v-if="metodos.length > 1" v-model:value="metodo" style="margin-bottom: 12px;" @update:value="onMetodoChange">
            <n-space>
              <n-radio value="mobile">Aplicativo autenticador</n-radio>
              <n-radio value="email">Código por email</n-radio>
            </n-space>
          </n-radio-group>
          <template v-if="metodo === 'mobile'">
            <n-text depth="3" style="display:block; margin-bottom: 8px;">
              Esta conta tem 2FA pelo aplicativo. Digite o código de 6 dígitos do seu aplicativo autenticador, ou um código de backup de 8 caracteres.
            </n-text>
            <n-form-item label="Código do aplicativo ou código de backup" path="codigo">
              <n-input v-model:value="form.codigo" placeholder="000000 ou XXXXXXXX" maxlength="8" />
            </n-form-item>
          </template>
          <template v-else>
            <n-alert v-if="otpEnviado" type="success" :show-icon="false" style="margin-bottom: 8px;">
              Um código de 6 dígitos foi enviado para o email da sua conta. Ele expira em 10 minutos.
            </n-alert>
            <n-button v-else size="small" :loading="otpEnviando" style="margin-bottom: 12px;" @click="enviarOtp">Enviar código para o meu email</n-button>
            <n-form-item label="Código recebido por email" path="codigo">
              <n-input v-model:value="form.codigo" placeholder="000000" maxlength="6" :input-props="{ inputmode: 'numeric', autocomplete: 'one-time-code' }" />
            </n-form-item>
            <n-button v-if="otpEnviado" text size="small" :loading="otpEnviando" style="margin-bottom: 12px;" @click="enviarOtp">Reenviar código</n-button>
          </template>
        </template>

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
import { ref, onMounted } from 'vue'
import { useBackButtonClose } from '../utils/backButtonClose'
import { useRoute, useRouter } from 'vue-router'
import type { FormInst, FormRules } from 'naive-ui'
import { useAuthStore } from '../stores/AuthStore'

const authStore = useAuthStore()
const route = useRoute()
const router = useRouter()

const token = String(route.query.token || '')

const formRef = ref<FormInst | null>(null)
const form = ref({ novaSenha: '', confirmar: '', codigo: '' })

// ── 2º fator da redefinição (2026-10-13) ─────────────────────────────────────
type Metodo2FA = 'mobile' | 'email'
const metodos = ref<Metodo2FA[]>([])
const metodo = ref<Metodo2FA>('mobile')
const otpEnviado = ref(false)
const otpEnviando = ref(false)

async function carregarEtapa() {
  if (!token) return
  try {
    const resp = await fetch(`${authStore.apiBase}/auth/reset-password/etapa`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    })
    const data: { valid?: boolean; metodos?: Metodo2FA[]; error?: string } = await resp.json().catch(() => ({}))
    if (!resp.ok || !data.valid) {
      pageError.value = data.error || 'Link inválido ou expirado. Solicite um novo email de recuperação.'
      return
    }
    metodos.value = data.metodos ?? []
    metodo.value = metodos.value.includes('mobile') ? 'mobile' : 'email'
  } catch {
    /* sem rede: o envio avisa */
  }
}
onMounted(carregarEtapa)

function onMetodoChange() {
  form.value.codigo = ''
  otpEnviado.value = false
}

async function enviarOtp() {
  otpEnviando.value = true
  try {
    const resp = await fetch(`${authStore.apiBase}/auth/reset-password/request-email-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    })
    const data: { error?: string } = await resp.json().catch(() => ({}))
    if (!resp.ok) { pageError.value = data.error || 'Não foi possível enviar o código.'; return }
    pageError.value = null
    otpEnviado.value = true
  } catch {
    pageError.value = 'Erro de conexão ao enviar o código.'
  } finally {
    otpEnviando.value = false
  }
}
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
  ],
  codigo: [
    {
      validator: (_rule, value: string) => {
        if (metodos.value.length === 0) return true
        const v = (value ?? '').trim()
        if (!v) return new Error('Código é obrigatório')
        if (/^\d{6}$/.test(v)) return true
        if (metodo.value === 'mobile' && /^[A-Z0-9]{8}$/i.test(v)) return true
        return new Error(metodo.value === 'mobile'
          ? 'Digite um código de 6 dígitos ou um código de backup de 8 caracteres'
          : 'O código deve ter 6 dígitos numéricos')
      },
      trigger: ['blur', 'input'],
    },
  ],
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
      body: JSON.stringify({
        token,
        novaSenha: form.value.novaSenha,
        ...(metodos.value.length > 0 ? { metodo: metodo.value, codigo: form.value.codigo.trim() } : {}),
      })
    })
    
    const isJson = resp.headers.get('content-type')?.includes('application/json')
    const data: { error?: string; message?: string; code?: string; metodos?: Metodo2FA[] } = isJson ? await resp.json().catch(() => ({})) : {}
    
    // A conta tem 2FA e a tela ainda não sabia (etapa não carregou): mostra
    // o passo do código em vez do modal de erro.
    if (!resp.ok && data.code === 'TWO_FACTOR_REQUIRED' && data.metodos?.length) {
      metodos.value = data.metodos
      metodo.value = metodos.value.includes('mobile') ? 'mobile' : 'email'
      pageError.value = data.error ?? null
      return
    }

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
