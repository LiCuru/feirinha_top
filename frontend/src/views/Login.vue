<template>
  <div class="login-container">
    <n-card class="login-card" title="Fazer Login" size="large">
      <n-form 
        ref="formRef"
        :model="formData"
        :rules="rules"
        @submit.prevent="handleLogin"
      >
        <n-form-item label="Email" path="email">
          <n-input
            v-model:value="formData.email"
            type="email"
            placeholder="Digite seu email"
            :disabled="authStore.isLoading"
            @keyup.enter="handleLogin"
          />
        </n-form-item>

        <n-form-item label="Senha" path="senha">
          <n-input
            v-model:value="formData.senha"
            type="password"
            placeholder="Digite sua senha"
            show-password-on="click"
            :disabled="authStore.isLoading"
            @keyup.enter="handleLogin"
          />
        </n-form-item>

        

        <n-form-item>
          <n-button
            type="primary"
            size="large"
            block
            :loading="authStore.isLoading"
            @click="handleLogin"
          >
            Entrar
          </n-button>
        </n-form-item>

        <n-space justify="end" style="margin-top:-8px; margin-bottom: 8px">
          <n-button text size="small" @click="showForgot = true">Esqueceu sua senha?</n-button>
        </n-space>

        <n-divider>ou</n-divider>

        <n-form-item>
          <n-button
            size="large"
            block
            :disabled="authStore.isLoading"
            @click="showRegister = true"
          >
            Criar Nova Conta
          </n-button>
        </n-form-item>

        <n-alert 
          v-if="authStore.error" 
          type="error" 
          :title="authStore.error"
          closable
          @close="authStore.clearError"
          class="error-alert"
        />
      </n-form>
    </n-card>

    <!-- Forgot Password Modal -->
    <n-modal v-model:show="showForgot" @after-leave="forgotCleanup">
      <n-card style="width: 420px" title="Recuperar senha" :bordered="false" size="huge" role="dialog" aria-modal="true">
        <template v-if="!forgotSuccess">
          <n-alert v-if="openedViaExpiredLink" type="info" title="Seu link expirou, solicite um novo abaixo." style="margin-bottom: 12px" />
          <n-form ref="forgotFormRef" :model="forgotData" :rules="forgotRules" @submit.prevent="handleForgot">
            <n-form-item label="Email" path="email">
              <n-input v-model:value="forgotData.email" type="email" placeholder="Seu email cadastrado" :disabled="authStore.isLoading" />
            </n-form-item>
            <n-space justify="end">
              <n-button @click="showForgot = false" :disabled="authStore.isLoading">Cancelar</n-button>
              <n-button type="primary" :loading="authStore.isLoading" @click="handleForgot">Enviar link</n-button>
            </n-space>
          </n-form>
        </template>
        <template v-else>
          <n-result status="success" title="Email enviado" description="Se o email existir, você receberá um link para redefinir a senha." />
          <n-space justify="end">
            <n-button type="primary" @click="showForgot = false">Fechar</n-button>
          </n-space>
        </template>
      </n-card>
    </n-modal>

    <!-- Registration Modal -->
    <n-modal v-model:show="showRegister">
      <n-card
        style="width: 400px"
        title="Criar Nova Conta"
        :bordered="false"
        size="huge"
        role="dialog"
        aria-modal="true"
      >
        <n-form
          ref="registerFormRef"
          :model="registerData"
          :rules="registerRules"
          @submit.prevent="handleRegister"
        >
          <n-form-item label="Nome" path="nome">
            <n-input
              v-model:value="registerData.nome"
              placeholder="Digite seu nome completo"
              :disabled="authStore.isLoading"
            />
          </n-form-item>

          <n-form-item label="Email" path="email">
            <n-input
              v-model:value="registerData.email"
              type="email"
              placeholder="Digite seu email"
              :disabled="authStore.isLoading"
            />
          </n-form-item>

          <n-form-item label="Senha" path="senha">
            <n-input
              v-model:value="registerData.senha"
              type="password"
              placeholder="Mínimo 8 caracteres, 1 maiúscula, 1 número, 1 especial"
              show-password-on="click"
              :disabled="authStore.isLoading"
            />
          </n-form-item>

          <n-form-item label="Confirmar Senha" path="confirmarSenha">
            <n-input
              v-model:value="registerData.confirmarSenha"
              type="password"
              placeholder="Repita a senha"
              show-password-on="click"
              :disabled="authStore.isLoading"
            />
          </n-form-item>

          <n-space justify="end">
            <n-button @click="showRegister = false" :disabled="authStore.isLoading">
              Cancelar
            </n-button>
            <n-button
              type="primary"
              :loading="authStore.isLoading"
              @click="handleRegister"
            >
              Registrar
            </n-button>
          </n-space>
        </n-form>
      </n-card>
    </n-modal>

    <!-- Force Change Password Modal -->
    <n-modal v-model:show="showForceChange" :mask-closable="false" :closable="false">
      <n-card
        style="width: 440px"
        title="Alterar senha obrigatória"
        :bordered="false"
        size="huge"
        role="dialog"
        aria-modal="true"
      >
        <n-alert type="warning" title="Senha temporária detectada" style="margin-bottom: 16px">
          Você está usando uma senha temporária gerada por um administrador. Defina uma nova senha para continuar.
        </n-alert>
        <n-form ref="forceChangeFormRef" :model="forceChangeData" :rules="forceChangeRules" @submit.prevent="handleForceChange">
          <n-form-item label="Nova senha" path="novaSenha">
            <n-input
              v-model:value="forceChangeData.novaSenha"
              type="password"
              show-password-on="click"
              placeholder="Mínimo 8 caracteres, 1 maiúscula, 1 número, 1 especial"
              :disabled="forceChangeLoading"
            />
          </n-form-item>
          <n-form-item label="Confirmar" path="confirmar">
            <n-input
              v-model:value="forceChangeData.confirmar"
              type="password"
              show-password-on="click"
              placeholder="Repita a nova senha"
              :disabled="forceChangeLoading"
            />
          </n-form-item>
          <n-alert v-if="forceChangeError" type="error" :title="forceChangeError" closable @close="forceChangeError = null" style="margin-bottom: 8px" />
          <n-space justify="end">
            <n-button type="primary" :loading="forceChangeLoading" @click="handleForceChange">Salvar nova senha</n-button>
          </n-space>
        </n-form>
      </n-card>
    </n-modal>

    <!-- 2FA Verification Modal -->
    <n-modal v-model:show="showTwoFactor" :mask-closable="false" :closable="false">
      <n-card
        style="width: 400px"
        title="Verificação em duas etapas"
        :bordered="false"
        size="huge"
        role="dialog"
        aria-modal="true"
      >
        <n-space vertical size="large">
          <n-text depth="3">
            Digite o código de 6 dígitos do seu aplicativo autenticador.
          </n-text>
          <n-form ref="twoFactorFormRef" :model="twoFactorData" :rules="twoFactorRules" @submit.prevent="handleVerify2FA">
            <n-form-item label="Código 2FA" path="token">
              <n-input
                v-model:value="twoFactorData.token"
                placeholder="000000"
                maxlength="6"
                :disabled="authStore.isLoading"
                @keyup.enter="handleVerify2FA"
              />
            </n-form-item>
          </n-form>
          <n-alert v-if="authStore.error" type="error" :title="authStore.error" closable @close="authStore.clearError" />
          <n-space justify="end">
            <n-button :disabled="authStore.isLoading" @click="cancelTwoFactor">Cancelar</n-button>
            <n-button type="primary" :loading="authStore.isLoading" @click="handleVerify2FA">Verificar</n-button>
          </n-space>
        </n-space>
      </n-card>
    </n-modal>

    <!-- Trust Device Modal — shown only after 2FA login -->
    <n-modal v-model:show="showTrustDevice" :mask-closable="false" :closable="false">
      <n-card
        style="width: 420px"
        title="Confiar neste dispositivo?"
        :bordered="false"
        size="huge"
        role="dialog"
        aria-modal="true"
      >
        <n-space vertical size="large">
          <n-alert type="info" :show-icon="true">
            <n-text>
              Dispositivos confiáveis ficam isentos de verificações de mudança de IP, podendo
              se conectar de diferentes redes sem ser desconectado automaticamente.
            </n-text>
          </n-alert>
          <n-alert type="warning" :show-icon="true">
            <n-text>
              Só confirme em dispositivos <n-text strong>pessoais e de uso exclusivo</n-text>.
              Não confie em computadores públicos, compartilhados ou de terceiros.
            </n-text>
          </n-alert>
          <n-alert v-if="trustDeviceError" type="error" :title="trustDeviceError" closable @close="trustDeviceError = null" />
          <n-space justify="end">
            <n-button :disabled="trustDeviceLoading" @click="handleTrustDecline">
              Não confiar
            </n-button>
            <n-button type="primary" :loading="trustDeviceLoading" @click="handleTrustConfirm">
              Confiar neste dispositivo
            </n-button>
          </n-space>
        </n-space>
      </n-card>
    </n-modal>

    <!-- Registration Success Modal -->
    <n-modal v-model:show="showRegistrationSuccess">
      <n-card
        style="width: 500px"
        title="Conta Criada com Sucesso!"
        :bordered="false"
        size="huge"
        role="dialog"
        aria-modal="true"
      >
        <n-result status="success" title="Bem-vindo!">
          <template #footer>
            <n-space vertical size="large">
              <n-alert type="info" title="Ação Necessária">
                <n-space vertical>
                  <n-text>
                    Para ativar sua conta, você precisa validar:
                  </n-text>
                  <n-ul>
                    <n-li>
                      <n-text strong>📧 Email:</n-text> Clique no link enviado para seu email
                    </n-li>
                  </n-ul>
                  <n-text depth="3">
                    Verifique sua caixa de entrada (e spam) para encontrar o link de validação.
                  </n-text>
                </n-space>
              </n-alert>
              
              <n-space justify="center">
                <n-button type="primary" @click="showRegistrationSuccess = false">
                  Entendi
                </n-button>
              </n-space>
            </n-space>
          </template>
        </n-result>
      </n-card>
    </n-modal>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useMessage } from 'naive-ui'
import type { FormInst, FormRules } from 'naive-ui'
import { useAuthStore } from '../stores/AuthStore'
import { api } from '../utils/api'

// Component name for multi-word requirement
defineOptions({
  name: 'LoginPage'
})

const authStore = useAuthStore();
const message = useMessage();
const formRef = ref<FormInst | null>(null);
const registerFormRef = ref<FormInst | null>(null);
const forgotFormRef = ref<FormInst | null>(null);
const showRegister = ref(false);
const showRegistrationSuccess = ref(false);
const showForgot = ref(false);
const showForceChange = ref(false);
const showTwoFactor = ref(false);
const twoFactorFormRef = ref<FormInst | null>(null);
const twoFactorData = ref({ token: '' });
const twoFactorRules: FormRules = {
  token: [
    { required: true, message: 'Código é obrigatório', trigger: 'blur' },
    { len: 6, message: 'O código deve ter 6 dígitos', trigger: ['blur', 'input'] },
    { pattern: /^\d{6}$/, message: 'Apenas dígitos', trigger: ['blur', 'input'] },
  ]
};
const showTrustDevice = ref(false);
const trustDeviceLoading = ref(false);
const trustDeviceError = ref<string | null>(null);
const forceChangeFormRef = ref<FormInst | null>(null);
const forceChangeData = ref({ novaSenha: '', confirmar: '' });
const forceChangeLoading = ref(false);
const forceChangeError = ref<string | null>(null);
const openedViaExpiredLink = ref(false);
const route = useRoute();
const router = useRouter();
const formData = ref({
  email: '',
  senha: ''
});
const registerData = ref({
  nome: '',
  email: '',
  senha: '',
  confirmarSenha: ''
});
const forgotData = ref({ email: '' });
const forgotSuccess = ref(false);

const forceChangeRules: FormRules = {
  novaSenha: [
    { required: true, message: 'Nova senha é obrigatória', trigger: 'blur' },
    { min: 8, message: 'Mínimo 8 caracteres', trigger: 'blur' },
    {
      pattern: /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/,
      message: 'Deve conter 1 minúscula, 1 maiúscula, 1 número e 1 especial',
      trigger: 'blur'
    }
  ],
  confirmar: [
    { required: true, message: 'Confirme a senha', trigger: 'blur' },
    {
      validator: () => forceChangeData.value.confirmar === forceChangeData.value.novaSenha || new Error('As senhas não coincidem'),
      trigger: ['blur', 'input']
    }
  ]
};

// Login form validation rules
const rules: FormRules = {
  email: [
    { required: true, message: 'Email é obrigatório', trigger: 'blur' },
    { type: 'email', message: 'Email deve ter um formato válido', trigger: 'blur' }
  ],
  senha: [
    { required: true, message: 'Senha é obrigatória', trigger: 'blur' },
    { min: 8, message: 'Senha deve ter pelo menos 8 caracteres', trigger: 'blur' }
  ]
};

const forgotRules: FormRules = {
  email: [
    { required: true, message: 'Email é obrigatório', trigger: 'blur' },
    { type: 'email', message: 'Email deve ter um formato válido', trigger: 'blur' }
  ]
}

// Registration form validation rules
const registerRules: FormRules = {
  nome: [
    { required: true, message: 'Nome é obrigatório', trigger: 'blur' },
    { min: 2, message: 'Nome deve ter pelo menos 2 caracteres', trigger: 'blur' },
    { max: 100, message: 'Nome deve ter no máximo 100 caracteres', trigger: 'blur' }
  ],
  email: [
    { required: true, message: 'Email é obrigatório', trigger: 'blur' },
    { type: 'email', message: 'Email deve ter um formato válido', trigger: 'blur' }
  ],
  senha: [
    { required: true, message: 'Senha é obrigatória', trigger: 'blur' },
    { min: 8, message: 'Senha deve ter pelo menos 8 caracteres', trigger: 'blur' },
    {
      pattern: /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/,
      message: 'Senha deve conter: 1 minúscula, 1 maiúscula, 1 número e 1 especial',
      trigger: 'blur'
    }
  ],
  confirmarSenha: [
    { required: true, message: 'Confirmação de senha é obrigatória', trigger: 'blur' },
    {
      validator: (_rule, value: string) => {
        if (!value) return new Error('Confirmação de senha é obrigatória');
        return value === registerData.value.senha || new Error('As senhas não coincidem');
      },
      trigger: ['blur', 'input']
    }
  ]
};

const handleLogin = async () => {
  if (!formRef.value) return;
  
  try {
    await formRef.value.validate();
    const result = await authStore.login(formData.value.email, formData.value.senha);
    
    if (result.success) {
      if (result.requiresTwoFactor) {
        showTwoFactor.value = true;
      } else if (result.requiresPasswordChange) {
        showForceChange.value = true;
      } else {
        message.success('Login realizado com sucesso!');
      }
    } else {
      message.error(result.error || 'Erro ao fazer login');
    }
  } catch (error) {
    // Form validation failed
    console.log('Validation failed:', error);
  }
};

const handleForceChange = async () => {
  if (!forceChangeFormRef.value) return;
  try {
    await forceChangeFormRef.value.validate();
    forceChangeError.value = null;
    forceChangeLoading.value = true;
    const token = authStore.pendingSessionToken;
    const resp = await api.post(
      '/auth/force-change-password',
      { novaSenha: forceChangeData.value.novaSenha },
      { headers: token ? { Authorization: `Bearer ${token}` } : {} },
    );
    const data = await resp.json().catch(() => ({}));
    if (resp.ok) {
      showForceChange.value = false;
      forceChangeData.value = { novaSenha: '', confirmar: '' };
      authStore.commitPendingSession();
      showTrustDevice.value = true;
    } else {
      forceChangeError.value = data?.error || 'Erro ao alterar a senha';
    }
  } catch {
    // validation error
  } finally {
    forceChangeLoading.value = false;
  }
};

const handleForgot = async () => {
  if (!forgotFormRef.value) return;
  try {
    await forgotFormRef.value.validate();
    const ok = await authStore.requestPasswordReset(forgotData.value.email);
    if (ok) {
      forgotSuccess.value = true;
      // optional: auto-close after a short delay
      setTimeout(() => { showForgot.value = false }, 2500);
    }
  } catch {
    // ignore validation error
  }
};

function forgotCleanup() {
  forgotData.value.email = ''
  forgotSuccess.value = false
}

async function handleVerify2FA() {
  if (!twoFactorFormRef.value) return;
  try {
    await twoFactorFormRef.value.validate();
  } catch {
    return;
  }
  const result = await authStore.verify2FA(twoFactorData.value.token);
  if (result.success) {
    showTwoFactor.value = false;
    twoFactorData.value.token = '';
    showTrustDevice.value = true;
  }
}

function cancelTwoFactor() {
  showTwoFactor.value = false;
  twoFactorData.value.token = '';
  authStore.clearError();
}

async function handleTrustConfirm() {
  trustDeviceLoading.value = true;
  trustDeviceError.value = null;
  const result = await authStore.trustDevice();
  trustDeviceLoading.value = false;
  if (!result.ok) {
    trustDeviceError.value = result.error ?? 'Erro ao registrar confiança no dispositivo';
    return;
  }
  showTrustDevice.value = false;
  message.success('Login realizado com sucesso!');
}

function handleTrustDecline() {
  showTrustDevice.value = false;
  message.success('Login realizado com sucesso!');
}

const handleRegister = async () => {
  if (!registerFormRef.value) return;
  
  try {
    await registerFormRef.value.validate();
    // Extra guard to ensure passwords match before sending
    if (registerData.value.senha !== registerData.value.confirmarSenha) {
      message.error('As senhas não coincidem');
      return;
    }
    const result = await authStore.register(
      registerData.value.nome,
      registerData.value.email,
      registerData.value.senha
    );
    
    if (result.success) {
      // Clear registration form
      registerData.value = { nome: '', email: '', senha: '', confirmarSenha: '' };
      showRegister.value = false;
      // Show success modal with validation instructions
      showRegistrationSuccess.value = true;
    } else {
      message.error(result.error || 'Erro ao registrar');
    }
  } catch (error) {
    // Form validation failed
    console.log('Validation failed:', error);
  }
};

// Clear any existing errors when component mounts
onMounted(() => {
  authStore.clearError();
  // If coming from reset page with forgot=1, open the forgot modal
  if (route.query.forgot === '1') {
    showForgot.value = true
    openedViaExpiredLink.value = true
    // remove the query to avoid reopening on refresh
    router.replace({ query: { ...route.query, forgot: undefined } })
  }
});
</script>

<style scoped lang="sass">
.tab-pane :deep(.tab-pane)
  max-width: 100% !important

:deep(.n-tab-pane)
  max-width: 100% !important
  width: 100% !important

:deep(.n-tabs .n-tab-pane)
  max-width: 100% !important
  width: 100% !important

// Target the specific structure shown in the HTML
:deep(.n-tab-pane .tab-pane)
  max-width: 100% !important
  width: 100% !important

// Target tab-pane regardless of data attributes - more robust approach
:deep(div.tab-pane)
  max-width: 100% !important
  width: 100% !important

// Use attribute selector to target any tab-pane with scoped data attribute
:deep(.tab-pane[class*="data-v"])
  max-width: 100% !important
  width: 100% !important

// Universal override for any element with tab-pane class
:deep([class*="tab-pane"])
  max-width: 100% !important
  width: 100% !important

// Global override using higher specificity
:global(.tab-pane)
  max-width: 100% !important
  width: 100% !important

.login-container
  min-height: 100vh
  width: 100%
  display: flex
  align-items: center
  justify-content: center
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%)
  padding: 2rem

.login-card
  width: 100%
  max-width: 400px
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.3)

.error-alert
  margin-top: 1rem

@media (max-width: 640px)
  .login-container
    padding: 1rem
    
  .login-card
    max-width: none
</style>
