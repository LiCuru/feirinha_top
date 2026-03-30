<template>
    <n-dialog-provider>
        <div class='container'>
            <h1 class='titulo'>Alterar Nome</h1>
        </div>
        <div class='container'>
            <InputSimples tipo='Nome'/>
        </div>
        <div class='container'>
            <BotaoDeAlterarNome/>
        </div>

        <div class='container'>
            <h1 class='titulo'>Alterar Senha</h1>
        </div>
        <div class='container'>
            <InputPassword placeholder='Senha Atual'/>
        </div>
        <div class='container'>
            <InputPassword placeholder='Senha nova'/>
        </div>
        <div class='container'>
            <InputPassword placeholder='Confirme sua senha nova'/>
        </div>
        <div class='container'>
            <BotaoDeAlterarSenha/>
        </div>

        <!-- ── Autenticação em dois fatores ── -->
        <div class='container'>
            <h1 class='titulo'>Autenticação em dois fatores (2FA)</h1>
        </div>

        <div class='container'>
            <n-card class="twofa-card" size="small">
                <n-spin v-if="statusLoading" />

                <template v-else>
                    <!-- Status row -->
                    <n-space align="center" justify="space-between" style="flex-wrap: wrap; gap: 12px;">
                        <n-space align="center">
                            <n-tag :type="twoFAEnabled ? 'success' : 'warning'" size="large">
                                {{ twoFAEnabled ? '2FA ativado' : '2FA desativado' }}
                            </n-tag>
                            <n-text v-if="twoFAEnabled" depth="3">
                                {{ backupCodesCount }} código(s) de backup restante(s)
                            </n-text>
                        </n-space>
                        <n-space>
                            <n-button
                                v-if="!twoFAEnabled"
                                type="primary"
                                size="small"
                                :loading="actionLoading"
                                @click="startSetup"
                            >
                                Ativar 2FA
                            </n-button>
                            <template v-else>
                                <n-button
                                    size="small"
                                    :loading="actionLoading"
                                    @click="startRegenBackup"
                                >
                                    Gerar novos códigos de backup
                                </n-button>
                                <n-button
                                    type="error"
                                    size="small"
                                    :loading="actionLoading"
                                    @click="startDisable"
                                >
                                    Desativar 2FA
                                </n-button>
                            </template>
                        </n-space>
                    </n-space>

                    <n-alert v-if="twoFAEnabled" type="info" style="margin-top: 14px" :show-icon="false">
                        <n-text>
                            O 2FA protege sua conta mesmo que sua senha seja comprometida.
                            Guarde seus códigos de backup em local seguro — eles permitem acesso de emergência caso perca o dispositivo autenticador.
                        </n-text>
                    </n-alert>
                </template>
            </n-card>
        </div>

        <!-- ── Modal: Confirmar senha antes de ativar 2FA ── -->
        <n-modal v-model:show="showSetupPasswordModal" :mask-closable="false" :closable="false">
            <n-card style="width: 400px" title="Confirmar identidade" :bordered="false" size="huge" role="dialog" aria-modal="true">
                <n-space vertical size="large">
                    <n-text depth="3">Confirme sua senha para começar a configuração do 2FA.</n-text>
                    <n-form ref="setupPasswordFormRef" :model="setupPasswordData" :rules="setupPasswordRules" @submit.prevent="confirmSetupPassword">
                        <n-form-item label="Sua senha" path="senha">
                            <n-input
                                v-model:value="setupPasswordData.senha"
                                type="password"
                                show-password-on="click"
                                placeholder="Digite sua senha atual"
                                @keyup.enter="confirmSetupPassword"
                            />
                        </n-form-item>
                    </n-form>
                    <n-alert v-if="setupPasswordError" type="error" :title="setupPasswordError" closable @close="setupPasswordError = null" />
                    <n-space justify="end">
                        <n-button :disabled="setupPasswordLoading" @click="showSetupPasswordModal = false; setupPasswordData.senha = ''; setupPasswordError = null">Cancelar</n-button>
                        <n-button type="primary" :loading="setupPasswordLoading" @click="confirmSetupPassword">Continuar</n-button>
                    </n-space>
                </n-space>
            </n-card>
        </n-modal>

        <!-- ── Modal: Ativar 2FA — passo 1: QR code ── -->
        <n-modal v-model:show="showSetupModal" :mask-closable="false" :closable="false">
            <n-card style="width: 480px" title="Ativar autenticação em dois fatores" :bordered="false" size="huge" role="dialog" aria-modal="true">
                <n-spin v-if="setupLoading" style="display: flex; justify-content: center; padding: 24px;" />

                <template v-else-if="setupStep === 'qr'">
                    <n-space vertical size="large">
                        <n-text>
                            Escaneie o QR code abaixo com o seu aplicativo autenticador
                            (Google Authenticator, Authy, etc.).
                        </n-text>

                        <div style="display: flex; justify-content: center;">
                            <img :src="qrCodeUrl" alt="QR Code 2FA" style="width: 200px; height: 200px; border-radius: 8px;" />
                        </div>

                        <n-collapse>
                            <n-collapse-item title="Não consigo escanear o QR code">
                                <n-text depth="3" style="word-break: break-all; font-family: monospace;">
                                    {{ twoFASecret }}
                                </n-text>
                                <br />
                                <n-text depth="3">Insira esta chave manualmente no seu aplicativo.</n-text>
                            </n-collapse-item>
                        </n-collapse>

                        <n-space justify="end">
                            <n-button :disabled="setupLoading" @click="cancelSetup">Cancelar</n-button>
                            <n-button type="primary" @click="setupStep = 'verify'">
                                Já escaneei — verificar código
                            </n-button>
                        </n-space>
                    </n-space>
                </template>

                <template v-else-if="setupStep === 'verify'">
                    <n-space vertical size="large">
                        <n-text>
                            Digite o código de 6 dígitos exibido no seu aplicativo para confirmar que o 2FA foi configurado corretamente.
                        </n-text>
                        <n-form ref="verifyFormRef" :model="verifyData" :rules="codeRules" @submit.prevent="confirmSetup">
                            <n-form-item label="Código do aplicativo" path="code">
                                <n-input
                                    v-model:value="verifyData.code"
                                    placeholder="000000"
                                    maxlength="6"
                                    @keyup.enter="confirmSetup"
                                />
                            </n-form-item>
                        </n-form>
                        <n-alert v-if="setupError" type="error" :title="setupError" closable @close="setupError = null" />
                        <n-space justify="end">
                            <n-button @click="setupStep = 'qr'">Voltar</n-button>
                            <n-button type="primary" :loading="setupLoading" @click="confirmSetup">Ativar 2FA</n-button>
                        </n-space>
                    </n-space>
                </template>

                <template v-else-if="setupStep === 'done'">
                    <n-space vertical size="large">
                        <n-result status="success" title="2FA ativado com sucesso!" />

                        <n-alert type="warning" title="Salve seus códigos de backup agora">
                            <n-text>
                                Se você perder acesso ao seu aplicativo autenticador, precisará desses códigos para entrar na sua conta.
                                Guarde-os em local seguro — eles <n-text strong>não serão exibidos novamente</n-text>.
                            </n-text>
                        </n-alert>

                        <n-card size="small" style="background: #1a1a2e;">
                            <n-grid :cols="2" :x-gap="8" :y-gap="4">
                                <n-gi v-for="code in setupBackupCodes" :key="code">
                                    <n-text style="font-family: monospace; font-size: 0.9rem;">{{ code }}</n-text>
                                </n-gi>
                            </n-grid>
                        </n-card>

                        <n-button block @click="copyBackupCodes">
                            Copiar códigos de backup
                        </n-button>

                        <n-space justify="end">
                            <n-button type="primary" @click="closeSetup">Já salvei meus códigos — fechar</n-button>
                        </n-space>
                    </n-space>
                </template>
            </n-card>
        </n-modal>

        <!-- ── Modal: Desativar 2FA ── -->
        <n-modal v-model:show="showDisableModal" :mask-closable="false" :closable="false">
            <n-card style="width: 400px" title="Desativar autenticação em dois fatores" :bordered="false" size="huge" role="dialog" aria-modal="true">
                <n-space vertical size="large">
                    <n-alert type="warning" title="Atenção">
                        Desativar o 2FA reduz a segurança da sua conta.
                        Confirme sua senha para continuar.
                    </n-alert>
                    <n-form ref="disableFormRef" :model="disableData" :rules="disableRules" @submit.prevent="confirmDisable">
                        <n-form-item label="Sua senha" path="senha">
                            <n-input
                                v-model:value="disableData.senha"
                                type="password"
                                show-password-on="click"
                                placeholder="Digite sua senha atual"
                                @keyup.enter="confirmDisable"
                            />
                        </n-form-item>
                    </n-form>
                    <n-alert v-if="disableError" type="error" :title="disableError" closable @close="disableError = null" />
                    <n-space justify="end">
                        <n-button :disabled="disableLoading" @click="showDisableModal = false; disableData.senha = ''; disableError = null">Cancelar</n-button>
                        <n-button type="error" :loading="disableLoading" @click="confirmDisable">Desativar 2FA</n-button>
                    </n-space>
                </n-space>
            </n-card>
        </n-modal>

        <!-- ── Modal: Confirmar senha para novos códigos de backup ── -->
        <n-modal v-model:show="showBackupConfirmModal" :mask-closable="false" :closable="false">
            <n-card style="width: 400px" title="Confirmar identidade" :bordered="false" size="huge" role="dialog" aria-modal="true">
                <n-space vertical size="large">
                    <n-alert type="warning" :show-icon="true">
                        Gerar novos códigos <n-text strong>invalida todos os códigos anteriores</n-text>.
                        Confirme sua senha para continuar.
                    </n-alert>
                    <n-form ref="regenFormRef" :model="regenData" :rules="regenRules" @submit.prevent="confirmRegen">
                        <n-form-item label="Sua senha" path="senha">
                            <n-input
                                v-model:value="regenData.senha"
                                type="password"
                                show-password-on="click"
                                placeholder="Digite sua senha atual"
                                @keyup.enter="confirmRegen"
                            />
                        </n-form-item>
                    </n-form>
                    <n-alert v-if="regenError" type="error" :title="regenError" closable @close="regenError = null" />
                    <n-space justify="end">
                        <n-button :disabled="regenLoading" @click="showBackupConfirmModal = false; regenData.senha = ''; regenError = null">Cancelar</n-button>
                        <n-button type="primary" :loading="regenLoading" @click="confirmRegen">Gerar novos códigos</n-button>
                    </n-space>
                </n-space>
            </n-card>
        </n-modal>

        <!-- ── Modal: Novos códigos de backup ── -->
        <n-modal v-model:show="showBackupModal" :mask-closable="false" :closable="false">
            <n-card style="width: 440px" title="Novos códigos de backup" :bordered="false" size="huge" role="dialog" aria-modal="true">
                <n-space vertical size="large">
                    <n-alert type="warning" title="Os códigos anteriores foram invalidados">
                        Guarde estes novos códigos em local seguro.
                        Eles <n-text strong>não serão exibidos novamente</n-text>.
                    </n-alert>
                    <n-card size="small" style="background: #1a1a2e;">
                        <n-grid :cols="2" :x-gap="8" :y-gap="4">
                            <n-gi v-for="code in newBackupCodes" :key="code">
                                <n-text style="font-family: monospace; font-size: 0.9rem;">{{ code }}</n-text>
                            </n-gi>
                        </n-grid>
                    </n-card>
                    <n-button block @click="copyNewBackupCodes">Copiar códigos</n-button>
                    <n-space justify="end">
                        <n-button type="primary" @click="showBackupModal = false; refreshStatus()">Fechar</n-button>
                    </n-space>
                </n-space>
            </n-card>
        </n-modal>
    </n-dialog-provider>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useMessage } from 'naive-ui'
import type { FormInst, FormRules } from 'naive-ui'
import InputSimples from '../components/InputSimples.vue'
import BotaoDeAlterarNome from '../components/BotaoDeAlterarNome.vue'
import InputPassword from '../components/InputPassword.vue'
import BotaoDeAlterarSenha from '../components/BotaoDeAlterarSenha.vue'
import { useAuthStore } from '../stores/AuthStore'

const authStore = useAuthStore()
const message = useMessage()

// ── 2FA state ────────────────────────────────────────────────────────────────
const statusLoading   = ref(true)
const actionLoading   = ref(false)
const twoFAEnabled    = ref(false)
const backupCodesCount = ref(0)

// Setup password-confirm modal
const showSetupPasswordModal  = ref(false)
const setupPasswordLoading    = ref(false)
const setupPasswordError      = ref<string | null>(null)
const setupPasswordFormRef    = ref<FormInst | null>(null)
const setupPasswordData       = ref({ senha: '' })
const setupPasswordRules: FormRules = {
  senha: [{ required: true, message: 'Senha é obrigatória', trigger: 'blur' }],
}

// Setup QR/verify modal
const showSetupModal  = ref(false)
const setupLoading    = ref(false)
const setupStep       = ref<'qr' | 'verify' | 'done'>('qr')
const qrCodeUrl       = ref('')
const twoFASecret     = ref('')
const setupBackupCodes = ref<string[]>([])
const setupError      = ref<string | null>(null)
const verifyFormRef   = ref<FormInst | null>(null)
const verifyData      = ref({ code: '' })

// Disable modal
const showDisableModal = ref(false)
const disableLoading   = ref(false)
const disableError     = ref<string | null>(null)
const disableFormRef   = ref<FormInst | null>(null)
const disableData      = ref({ senha: '' })

// Backup codes password-confirm modal
const showBackupConfirmModal = ref(false)
const regenLoading           = ref(false)
const regenError             = ref<string | null>(null)
const regenFormRef           = ref<FormInst | null>(null)
const regenData              = ref({ senha: '' })
const regenRules: FormRules  = {
  senha: [{ required: true, message: 'Senha é obrigatória', trigger: 'blur' }],
}

// Backup codes result modal
const showBackupModal  = ref(false)
const newBackupCodes   = ref<string[]>([])

const codeRules: FormRules = {
  code: [
    { required: true, message: 'Código é obrigatório', trigger: 'blur' },
    { pattern: /^\d{6}$/, message: 'O código deve ter 6 dígitos numéricos', trigger: ['blur', 'input'] },
  ],
}

const disableRules: FormRules = {
  senha: [
    { required: true, message: 'Senha é obrigatória', trigger: 'blur' },
  ],
}

async function refreshStatus() {
  statusLoading.value = true
  const status = await authStore.get2FAStatus()
  if (status) {
    twoFAEnabled.value    = status.enabled
    backupCodesCount.value = status.backupCodesCount
  }
  statusLoading.value = false
}

onMounted(refreshStatus)

// ── Enable flow ───────────────────────────────────────────────────────────────

function startSetup() {
  setupPasswordData.value.senha = ''
  setupPasswordError.value      = null
  showSetupPasswordModal.value  = true
}

async function confirmSetupPassword() {
  if (!setupPasswordFormRef.value) return
  try { await setupPasswordFormRef.value.validate() } catch { return }
  setupPasswordLoading.value = true
  setupPasswordError.value   = null
  const result = await authStore.setup2FA(setupPasswordData.value.senha)
  setupPasswordLoading.value = false
  if (!result.ok) {
    setupPasswordError.value = result.error ?? 'Erro ao iniciar configuração do 2FA'
    return
  }
  showSetupPasswordModal.value  = false
  setupPasswordData.value.senha = ''
  qrCodeUrl.value               = result.qrCodeUrl!
  twoFASecret.value             = result.secret!
  setupBackupCodes.value        = result.backupCodes!
  setupError.value              = null
  verifyData.value.code         = ''
  setupStep.value               = 'qr'
  showSetupModal.value          = true
}

async function confirmSetup() {
  if (!verifyFormRef.value) return
  try { await verifyFormRef.value.validate() } catch { return }
  setupLoading.value = true
  setupError.value   = null
  const result = await authStore.verifySetup2FA(verifyData.value.code)
  setupLoading.value = false
  if (!result.ok) {
    setupError.value = result.error ?? 'Código inválido'
    return
  }
  setupStep.value  = 'done'
  twoFAEnabled.value = true
  backupCodesCount.value = setupBackupCodes.value.length
}

function cancelSetup() {
  showSetupModal.value   = false
  setupBackupCodes.value = []
  qrCodeUrl.value        = ''
  twoFASecret.value      = ''
  verifyData.value.code  = ''
  setupError.value       = null
}

function closeSetup() {
  showSetupModal.value = false
  refreshStatus()
}

function copyBackupCodes() {
  navigator.clipboard.writeText(setupBackupCodes.value.join('\n'))
  message.success('Códigos copiados!')
}

// ── Disable flow ──────────────────────────────────────────────────────────────

function startDisable() {
  disableData.value.senha = ''
  disableError.value      = null
  showDisableModal.value  = true
}

async function confirmDisable() {
  if (!disableFormRef.value) return
  try { await disableFormRef.value.validate() } catch { return }
  disableLoading.value = true
  disableError.value   = null
  const result = await authStore.disable2FA(disableData.value.senha)
  disableLoading.value = false
  if (!result.ok) {
    disableError.value = result.error ?? 'Erro ao desativar 2FA'
    return
  }
  showDisableModal.value  = false
  disableData.value.senha = ''
  twoFAEnabled.value      = false
  backupCodesCount.value  = 0
  message.success('2FA desativado com sucesso')
}

// ── Regenerate backup codes ───────────────────────────────────────────────────

function startRegenBackup() {
  regenData.value.senha = ''
  regenError.value      = null
  showBackupConfirmModal.value = true
}

async function confirmRegen() {
  if (!regenFormRef.value) return
  try { await regenFormRef.value.validate() } catch { return }
  regenLoading.value = true
  regenError.value   = null
  const result = await authStore.regenerateBackupCodes(regenData.value.senha)
  regenLoading.value = false
  if (!result.ok) {
    regenError.value = result.error ?? 'Erro ao gerar códigos de backup'
    return
  }
  showBackupConfirmModal.value = false
  regenData.value.senha        = ''
  newBackupCodes.value         = result.backupCodes!
  showBackupModal.value        = true
}

function copyNewBackupCodes() {
  navigator.clipboard.writeText(newBackupCodes.value.join('\n'))
  message.success('Códigos copiados!')
}
</script>

<style scoped lang="sass">
h1
    color: white
    text-align: center
    font-weight: bold
    font-size: 1.3rem
    margin-top: 2.5rem

$tablet: 640px
$desktop: 900px

.container
    display: flex
    justify-content: center

.twofa-card
    width: 100%
    max-width: 600px

//phone
@media (max-width: $tablet)
    .container
        width: 100vw
        margin-bottom: 1rem

//tablet
@media (min-width: $tablet)
    .container
        width: 90vw
        margin: auto
        margin-bottom: 3rem

//desktop
@media (min-width: $desktop)
    .container
        width: 50vw
        margin: auto
        margin-bottom: 3rem
</style>
