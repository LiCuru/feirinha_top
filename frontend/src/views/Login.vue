<template>
  <div class="login-container" :class="{ 'tab-produtos': tab !== 'entrar' }">
    <!-- Tabs: sign in, browse the public storefront (Feirinha), or browse the
         public user directory before signing up. Same dark n-tabs strip used
         by TopMenu so the app reads consistently. -->
    <!--
      Full-bleed sticky bar so the strip stays pinned to the top of #app-scroll
      (App.vue's single scroll surface) while the Feirinha / Usuários grids
      scroll under it. Sticky rather than fixed for the same reason the
      logged-in shell avoids fixed: mobile dynamic toolbars mis-pin fixed
      layers.

      This div must be the DIRECT child of `.login-container` — n-config-provider
      renders a real wrapping <div>, and a sticky element can only travel within
      its parent's box. Nested inside the provider, its range was the height of
      the tabs themselves (i.e. none) and it scrolled straight off.
    -->
    <!-- A barra se recolhe ao rolar para baixo e volta ao rolar para cima —
         o mesmo gesto do TopMenu logado (useMenuRecolhivel). -->
    <div class="login-topbar" :class="{ recolhido: topbarRecolhida }">
      <div class="login-topbar-recolhivel" :aria-hidden="topbarRecolhida ? 'true' : undefined">
        <div ref="topbarEl" class="login-topbar-inner">
          <n-config-provider :theme="darkTheme">
            <div class="login-navtabs">
              <n-tabs
                :value="tab"
                type="line"
                justify-content="space-evenly"
                @update:value="(v: string | number) => tab = v as LoginTab"
              >
                <n-tab-pane name="entrar" tab="Entrar" />
                <n-tab-pane name="produtos">
                  <template #tab>
                    <!-- Marca do app (a mesma da aba Mercado do TopMenu logado)
                         ao lado do nome — a vitrine é a cara da Feirinha Top. -->
                    <span class="aba-marca"><IconeAba nome="mercado" /> Feirinha Top</span>
                  </template>
                </n-tab-pane>
                <n-tab-pane name="usuarios" tab="Usuários" />
              </n-tabs>
            </div>
          </n-config-provider>
        </div>
      </div>
    </div>

    <PublicProdutos v-if="tab === 'produtos'" @comprar="onComprarPublic" />
    <PublicUsuarios v-if="tab === 'usuarios'" />

    <div v-show="tab === 'entrar'">
    <!-- Anúncio tocado antes de entrar: fica guardado e vai para o carrinho
         assim que a pessoa entra ou cria a conta. -->
    <n-alert v-if="intencao" type="info" :show-icon="false" closable class="intencao-aviso" data-test="intencao-aviso" @close="esquecerIntencao">
      <strong>Guardamos "{{ intencao.titulo ?? 'o produto' }}" para você.</strong>
      Entre ou crie a sua conta e ele vai direto para o seu carrinho.
    </n-alert>
    <n-card class="login-card" title="Fazer Login" size="large">
      <template #cover>
        <img src="/logo.png" alt="Feirinha de Sementes" class="site-logo" />
      </template>
      <n-form
        ref="formRef"
        :model="formData"
        :rules="rules"
        @submit.prevent="handleLogin"
      >
        <!-- Entrar com Google vem PRIMEIRO (2026-10-10): no celular ele caía
             abaixo da dobra, atrás do captcha e do botão Entrar. É o caminho
             de menor atrito — um toque, sem captcha — e cria a conta se não
             existir (e-mail já chega verificado). Só aparece com
             VITE_GOOGLE_CLIENT_ID. -->
        <n-form-item>
          <GoogleLoginButton :disabled="authStore.isLoading" @credential="handleGoogle" />
        </n-form-item>

        <n-divider>ou</n-divider>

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
          <!-- No cf-turnstile class to prevent automatic rendering -->
          <div 
            ref="captchaRef"
            class="captcha-container"
          ></div>
        </n-form-item>

        <n-form-item>
          <!-- Azul `info`, o mesmo do "Entrar para comprar" das vitrines. -->
          <!-- Mesmo esquema do "Pagar com PIX" do carrinho: fundo preto, letras
               e borda azuis (info ghost), largura do texto, centrado. -->
          <n-button
            type="info"
            ghost
            size="large"
            class="cta-entrar"
            :loading="authStore.isLoading"
            :disabled="!captchaToken"
            @click="handleLogin"
          >
            Entrar
          </n-button>
        </n-form-item>

        <n-space justify="end" style="margin-top:-8px; margin-bottom: 8px">
          <!-- Azul info, a mesma cor do botão Entrar (2026-10-11). -->
          <n-button text type="info" size="small" @click="showForgot = true">Esqueceu sua senha?</n-button>
        </n-space>

        <n-form-item>
          <!-- Mesmo estilo do botão Entrar (2026-10-11): info ghost, fundo
               preto, largura do texto, centrado. -->
          <n-button
            type="info"
            ghost
            size="large"
            class="cta-entrar"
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
        >
          <!-- Perdeu o link de 24 h? Aqui é a saída — sem isso a pessoa fica
               presa entre "não verificado" no login e "já está em uso" no cadastro. -->
          <template v-if="authStore.emailNaoVerificado">
            <n-button size="small" secondary :loading="reenviando" style="margin-top: 6px;" @click="reenviarLink">
              Reenviar e-mail de verificação
            </n-button>
            <p v-if="reenvioMsg" class="modal-sub" style="margin: 6px 0 0;">{{ reenvioMsg }}</p>
          </template>
        </n-alert>
      </n-form>
      <!-- Páginas públicas (sem login) — exigidas pela LGPD e pela tela de consentimento do Google. -->
      <!-- Links em azul info, a mesma cor do botão Entrar (2026-10-11). -->
      <div class="legal-links" :style="estiloLinkInfo">
        <router-link :to="{ name: 'privacidade' }">Política de privacidade</router-link>
        <span>·</span>
        <router-link :to="{ name: 'termos-de-uso' }">Termos de uso</router-link>
      </div>
    </n-card>
    </div>

    <!-- Forgot Password Modal -->
    <n-modal :mask-closable="false" v-model:show="showForgot" @after-leave="forgotCleanup">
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
          <n-result status="success" title="Email enviado" description="Se o email existir, você receberá um link para redefinir a senha. Verifique sua caixa de entrada e também a caixa de spam." />
          <n-space justify="end">
            <n-button type="primary" @click="showForgot = false">Fechar</n-button>
          </n-space>
        </template>
      </n-card>
    </n-modal>

    <!-- Registration Modal -->
    <n-modal :mask-closable="false" v-model:show="showRegister">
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
        <!-- Criar conta com o Google: mesmo botão do login — a conta nasce já
             com o e-mail verificado, sem senha nem link de 24 h. -->
        <n-divider>ou</n-divider>
        <GoogleLoginButton texto="signup_with" :disabled="authStore.isLoading" @credential="handleGoogleCadastro" />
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
        style="width: 420px"
        title="Verificação em duas etapas"
        :bordered="false"
        size="huge"
        role="dialog"
        aria-modal="true"
      >
        <n-space vertical size="large">

          <!-- Step 1: pick method (only shown when both are available) -->
          <template v-if="twoFactorStep === 'pick'">
            <n-text depth="3">
              Esta conta tem dois métodos de verificação disponíveis. Escolha como deseja receber o código:
            </n-text>
            <n-space vertical size="medium">
              <n-button block type="primary" size="large" @click="chooseMobile">
                📱 Usar aplicativo autenticador (celular)
              </n-button>
              <n-button block secondary size="large" :loading="emailOtpSending" @click="chooseEmail">
                📧 Receber código por email
              </n-button>
            </n-space>
            <n-alert v-if="emailOtpError" type="error" :title="emailOtpError" closable @close="emailOtpError = null" />
            <n-space justify="end">
              <n-button :disabled="emailOtpSending" @click="cancelTwoFactor">Cancelar</n-button>
            </n-space>
          </template>

          <!-- Step 2: enter code -->
          <template v-else>
            <!-- Mobile authenticator -->
            <template v-if="twoFactorMethod === 'mobile'">
              <n-text depth="3">
                Digite o código de 6 dígitos do seu aplicativo autenticador, ou um código de backup de 8 caracteres.
              </n-text>
              <n-form ref="twoFactorFormRef" :model="twoFactorData" :rules="twoFactorRules" @submit.prevent="handleVerify2FA">
                <n-form-item label="Código do aplicativo ou código de backup" path="token">
                  <n-input
                    v-model:value="twoFactorData.token"
                    placeholder="000000 ou XXXXXXXX"
                    maxlength="8"
                    :disabled="authStore.isLoading"
                    @keyup.enter="handleVerify2FA"
                  />
                </n-form-item>
              </n-form>
            </template>

            <!-- Email OTP -->
            <template v-else>
              <n-alert type="success" :show-icon="false" style="margin-bottom:4px">
                Um código de 6 dígitos foi enviado para o email da sua conta.
              </n-alert>
              <n-text depth="3">O código expira em 10 minutos.</n-text>
              <n-form ref="twoFactorFormRef" :model="twoFactorData" :rules="twoFactorEmailRules" @submit.prevent="handleVerify2FA">
                <n-form-item label="Código recebido por email" path="token">
                  <n-input
                    v-model:value="twoFactorData.token"
                    placeholder="000000"
                    maxlength="6"
                    :disabled="authStore.isLoading"
                    @keyup.enter="handleVerify2FA"
                  />
                </n-form-item>
              </n-form>
              <n-button text size="small" :loading="emailOtpSending" @click="resendEmailOtp">
                Reenviar código
              </n-button>
              <n-alert v-if="emailOtpError" type="error" :title="emailOtpError" closable @close="emailOtpError = null" style="margin-top:4px" />
            </template>

            <n-alert v-if="authStore.error" type="error" :title="authStore.error" closable @close="authStore.clearError" />
            <n-space justify="space-between" align="center">
              <n-space>
                <n-button
                  v-if="authStore.pendingTwoFactorMethods.length > 1"
                  text size="small"
                  :disabled="authStore.isLoading"
                  @click="twoFactorStep = 'pick'; twoFactorData.token = ''; authStore.clearError()"
                >
                  ← Voltar
                </n-button>
                <n-button
                  v-if="twoFactorMethod === 'mobile'"
                  text type="default" size="small"
                  @click="openRecovery"
                >
                  Não consigo acessar
                </n-button>
              </n-space>
              <n-space>
                <n-button :disabled="authStore.isLoading" @click="cancelTwoFactor">Cancelar</n-button>
                <n-button type="primary" :loading="authStore.isLoading" @click="handleVerify2FA">Verificar</n-button>
              </n-space>
            </n-space>
          </template>

        </n-space>
      </n-card>
    </n-modal>

    <!-- 2FA Recovery Request Modal -->
    <n-modal v-model:show="showRecovery" :mask-closable="false" :closable="false">
      <n-card
        style="width: 420px"
        title="Recuperar acesso 2FA"
        :bordered="false"
        size="huge"
        role="dialog"
        aria-modal="true"
      >
        <n-space vertical size="large">
          <template v-if="!recoveryEmailSent">
            <n-alert type="warning" :show-icon="true">
              Use esta opção apenas se você perdeu acesso ao seu aplicativo autenticador
              <strong>e</strong> a todos os seus códigos de backup.
              Um link de recuperação será enviado para o seu email cadastrado.
            </n-alert>
            <n-text depth="3">
              Informe o email da sua conta para receber o link de recuperação.
            </n-text>
            <n-form ref="recoveryFormRef" :model="recoveryData" :rules="recoveryRules" @submit.prevent="handleRequestRecovery">
              <n-form-item label="Email" path="email">
                <n-input
                  v-model:value="recoveryData.email"
                  type="email"
                  placeholder="seu@email.com"
                  :disabled="recoveryLoading"
                  @keyup.enter="handleRequestRecovery"
                />
              </n-form-item>
            </n-form>
            <n-alert v-if="recoveryError" type="error" :title="recoveryError" closable @close="recoveryError = null" />
            <n-space justify="end">
              <n-button :disabled="recoveryLoading" @click="closeRecovery">Cancelar</n-button>
              <n-button type="warning" :loading="recoveryLoading" @click="handleRequestRecovery">Enviar link de recuperação</n-button>
            </n-space>
          </template>
          <template v-else>
            <n-alert type="success" :show-icon="true">
              Se uma conta com 2FA ativo existir para este email, um link de recuperação foi enviado.
              Verifique sua caixa de entrada (e o spam).
            </n-alert>
            <n-text depth="3">
              O link expira em 1 hora. Ao clicar nele, você precisará confirmar sua senha para desativar o 2FA.
            </n-text>
            <n-space justify="end">
              <n-button type="primary" @click="closeRecovery">Fechar</n-button>
            </n-space>
          </template>
        </n-space>
      </n-card>
    </n-modal>

    <!-- Forced 2FA Setup Modal — shown when two_factor_required=true but 2FA not yet configured -->
    <n-modal v-model:show="showForcedSetup" :mask-closable="false" :closable="false">
      <n-card
        style="width: 480px"
        title="Configuração obrigatória do 2FA"
        :bordered="false"
        size="huge"
        role="dialog"
        aria-modal="true"
      >
        <n-space vertical size="large">
          <n-alert type="warning" :show-icon="true">
            O administrador exige que esta conta use autenticação em dois fatores.
            Você precisa configurar o 2FA antes de continuar.
          </n-alert>

          <!-- Step: loading -->
          <n-spin v-if="forcedSetupLoading && forcedSetupStep === 'loading'" style="display:flex;justify-content:center;padding:24px;" />

          <!-- Step: QR code -->
          <template v-if="forcedSetupStep === 'qr'">
            <n-text>Escaneie o QR code com seu aplicativo autenticador (Google Authenticator, Authy, etc.).</n-text>
            <div style="display:flex;justify-content:center;">
              <img :src="forcedSetupQrUrl" alt="QR Code 2FA" style="width:200px;height:200px;border-radius:8px;" />
            </div>
            <n-collapse>
              <n-collapse-item title="Não consigo escanear o QR code">
                <n-text depth="3" style="word-break:break-all;font-family:monospace;">{{ forcedSetupSecret }}</n-text>
                <br /><n-text depth="3">Insira esta chave manualmente no seu aplicativo.</n-text>
              </n-collapse-item>
            </n-collapse>
            <n-space justify="end">
              <n-button type="primary" @click="forcedSetupStep = 'verify'">Já escaneei — verificar código</n-button>
            </n-space>
          </template>

          <!-- Step: verify TOTP -->
          <template v-if="forcedSetupStep === 'verify'">
            <n-text>Digite o código de 6 dígitos do seu aplicativo para ativar o 2FA.</n-text>
            <n-form ref="forcedSetupFormRef" :model="forcedSetupVerifyData" :rules="forcedSetupRules" @submit.prevent="confirmForcedSetup">
              <n-form-item label="Código do aplicativo" path="code">
                <n-input
                  v-model:value="forcedSetupVerifyData.code"
                  placeholder="000000"
                  maxlength="6"
                  :disabled="forcedSetupLoading"
                  @keyup.enter="confirmForcedSetup"
                />
              </n-form-item>
            </n-form>
            <n-alert v-if="forcedSetupError" type="error" :title="forcedSetupError" closable @close="forcedSetupError = null" />
            <n-space justify="end">
              <n-button @click="forcedSetupStep = 'qr'">Voltar</n-button>
              <n-button type="primary" :loading="forcedSetupLoading" @click="confirmForcedSetup">Ativar 2FA</n-button>
            </n-space>
          </template>

          <!-- Step: done — show backup codes -->
          <template v-if="forcedSetupStep === 'done'">
            <n-result status="success" title="2FA ativado!" />
            <n-alert type="warning" title="Salve seus códigos de backup agora">
              Se você perder acesso ao aplicativo autenticador, precisará destes códigos.
              Guarde-os em local seguro — <strong>não serão exibidos novamente</strong>.
            </n-alert>
            <n-card size="small" style="background:#1a1a2e;">
              <n-grid :cols="2" :x-gap="8" :y-gap="4">
                <n-gi v-for="code in forcedSetupBackupCodes" :key="code">
                  <n-text style="font-family:monospace;font-size:0.9rem;">{{ code }}</n-text>
                </n-gi>
              </n-grid>
            </n-card>
            <n-button block @click="copyForcedBackupCodes">Copiar códigos de backup</n-button>
            <n-space justify="end">
              <n-button type="primary" @click="completeForcedSetup">Já salvei meus códigos — entrar</n-button>
            </n-space>
          </template>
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
    <n-modal :mask-closable="false" v-model:show="showRegistrationSuccess">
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
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useBackButtonClose } from '../utils/backButtonClose'
import { useMenuRecolhivel } from '../utils/useMenuRecolhivel'
import { useRoute, useRouter } from 'vue-router'
import { redirectSeguro } from '../router';
import { lerIntencaoDeCompra, limparIntencaoDeCompra, type IntencaoDeCompra } from '../utils/intencaoDeCompra';
import { useMessage, darkTheme, useThemeVars } from 'naive-ui'
import type { FormInst, FormRules } from 'naive-ui'
import { useAuthStore } from '../stores/AuthStore'
import { api } from '../utils/api'
import PublicProdutos from '../components/PublicProdutos.vue'
import PublicUsuarios from '../components/PublicUsuarios.vue'
import IconeAba from '../components/IconeAba.vue'
import GoogleLoginButton from '../components/GoogleLoginButton.vue'

// Cloudflare Turnstile type declaration
declare global {
  interface Window {
    turnstile?: {
      render: (element: HTMLElement | string, options: any) => string;
      reset: (widgetId: string) => void;
      remove: (widgetId: string) => void;
    };
    onCaptchaSuccess?: (token: string) => void;
    onCaptchaError?: (error: any) => void;
  }
}

// Component name for multi-word requirement
defineOptions({
  name: 'LoginPage'
})

// Cloudflare Turnstile site key from environment
// In production builds, this MUST be set via Docker ENV
// For local development, fallback to test key only if explicitly in dev mode
let rawKey = import.meta.env.VITE_TURNSTILE_SITE_KEY;

// CRITICAL: Force to string type (Vite sometimes returns objects)
const turnstileSiteKey = String(rawKey || (import.meta.env.DEV ? '1x00000000000000000000AA' : ''));

console.log('🔑 [Turnstile] Type:', typeof turnstileSiteKey, 'Value:', turnstileSiteKey.substring(0, 20) + '...');

if (!turnstileSiteKey || turnstileSiteKey === 'undefined') {
  console.error('⚠️ VITE_TURNSTILE_SITE_KEY not set during build! Captcha will not work.')
} else if (turnstileSiteKey === '1x00000000000000000000AA' && !import.meta.env.DEV) {
  console.warn('⚠️ Using test Turnstile key in production build!')
}

const authStore = useAuthStore();
const message = useMessage();
// Cor info do tema para os links do rodapé (mesmo azul do botão Entrar).
const themeVars = useThemeVars()
const estiloLinkInfo = computed(() => ({ color: themeVars.value.infoColor }))

// Login screen tab: 'entrar' (the form), 'produtos' (public storefront —
// labeled "Feirinha") or 'usuarios' (public user directory). The storefront is
// the landing tab — a logged-out visitor sees the Feirinha first; the form is
// one tap away (and visits with sign-in intent land on it directly, see the
// deep-link block below).
type LoginTab = 'entrar' | 'produtos' | 'usuarios';
const tab = ref<LoginTab>('produtos');
// Anúncio tocado antes de entrar (utils/intencaoDeCompra): o aviso na aba
// Entrar diz que ele está guardado. Relido a cada troca de aba, porque a
// pessoa pode tocar outro anúncio na aba Produtos desta mesma tela.
const intencao = ref<IntencaoDeCompra | null>(lerIntencaoDeCompra());
watch(tab, () => { intencao.value = lerIntencaoDeCompra() });
function esquecerIntencao() { limparIntencaoDeCompra(); intencao.value = null; }
// Barra Entrar / Feirinha / Usuários: recolhe com o scroll, como o TopMenu
// logado; trocar de aba começa com ela à vista.
const topbarEl = ref<HTMLElement | null>(null)
const { recolhido: topbarRecolhida, mostrar: mostrarTopbar } = useMenuRecolhivel(topbarEl)
watch(tab, () => mostrarTopbar())

// Abrir a aba Entrar começa no topo (2026-10-10). A rolagem vive em
// #app-scroll (App.vue) e NÃO é zerada ao trocar de aba nem de rota: quem
// tocava "Entrar para comprar" no fundo da Feirinha (desta tela ou de uma
// vitrine pública) chegava ao formulário já rolado e não via o botão do
// Google, que é o primeiro item do card.
function rolarParaTopo() {
  const el = document.getElementById('app-scroll')
  if (el) el.scrollTo({ top: 0 })
  else window.scrollTo({ top: 0 })
}
watch(tab, (t) => { if (t === 'entrar') rolarParaTopo() })

// ── Swipe between the Entrar/Feirinha/Usuários tabs ────────────────────────
// Mirrors TopMenu's horizontal-swipe navigation so the logged-out screen feels
// the same: drag left to advance to the next tab, right to go back. The tabs
// lay out as a flat strip [entrar | produtos | usuarios]; each qualifying
// swipe steps ±1 along it.
const LOGIN_TABS = ['entrar', 'produtos', 'usuarios'] as const;
let swipeStartX = 0;
let swipeStartY = 0;
let swipeBlocked = false;

function hasHorizontalScroll(el: Element | null): boolean {
  while (el && el !== document.body) {
    const { overflowX } = getComputedStyle(el);
    if ((overflowX === 'auto' || overflowX === 'scroll') && el.scrollWidth > el.clientWidth) return true;
    el = el.parentElement;
  }
  return false;
}

// n-carousel swipes via transforms, not scroll, so block tab-swipe there too.
function startedInsideCarousel(el: Element | null): boolean {
  while (el && el !== document.body) {
    if (el.classList && el.classList.contains('n-carousel')) return true;
    el = el.parentElement;
  }
  return false;
}

function onSwipeStart(e: TouchEvent) {
  const t = e.touches[0];
  if (!t) return;
  swipeStartX = t.clientX;
  swipeStartY = t.clientY;
  const target = e.target as Element;
  swipeBlocked = hasHorizontalScroll(target)
    || startedInsideCarousel(target)
    || !!document.querySelector('.n-modal-mask');
}

function onSwipeEnd(e: TouchEvent) {
  if (swipeBlocked) return;
  const t = e.changedTouches[0];
  if (!t) return;
  const dx = t.clientX - swipeStartX;
  const dy = t.clientY - swipeStartY;
  if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy)) return;
  const idx = LOGIN_TABS.indexOf(tab.value);
  if (idx === -1) return;
  const next = dx < 0 && idx < LOGIN_TABS.length - 1 ? LOGIN_TABS[idx + 1] : dx > 0 && idx > 0 ? LOGIN_TABS[idx - 1] : undefined;
  if (next) tab.value = next;
}
// A logged-out visitor tapped "buy" on a public product → switch to the login
// form and remember the destination, so after authenticating goAfterLogin sends
// them straight to that product's page.
// `redirect` vem da feirinha pública: a vitrine de quem vende, rolada até o
// anúncio (ou a página do anúncio quando não há vitrine pública).
function onComprarPublic(_id: string, redirect: string) {
  // Aba e destino numa navegação só. Trocar a aba pelo ref logo depois do
  // replace fazia o espelho da aba na URL (watch(tab), abaixo) rodar com a
  // query ANTIGA e apagar o ?redirect= — a pessoa entrava e não chegava à
  // vitrine do anúncio. O watch de route.query.tab troca a aba.
  router.replace({ name: 'login', query: { tab: 'entrar', redirect } });
  message.info('Entre ou cadastre-se para concluir a compra.');
}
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
const twoFactorStep = ref<'pick' | 'code'>('code');
const twoFactorMethod = ref<'mobile' | 'email'>('mobile');
const emailOtpSending = ref(false);
const emailOtpError = ref<string | null>(null);

// Captcha state
const captchaRef = ref<HTMLElement | null>(null);
const captchaToken = ref<string | null>(null);
let turnstileWidgetId: string | null = null;
// Auto-recovery for transient Turnstile failures. The 6xxxxx codes (e.g.
// 600010 "challenge failed to execute") are documented by Cloudflare as
// retriable — they fire on flaky networks, browser quirks, or with DevTools
// open. Instead of dead-ending the user, we reset the widget and let it try
// again, capped so a genuinely broken environment doesn't loop forever.
let captchaRetries = 0;
const MAX_CAPTCHA_RETRIES = 3;

const showRecovery = ref(false);
const recoveryFormRef = ref<FormInst | null>(null);
const recoveryData = ref({ email: '' });
const recoveryLoading = ref(false);
const recoveryError = ref<string | null>(null);
const recoveryEmailSent = ref(false);
const recoveryRules: FormRules = {
  email: [
    { required: true, message: 'Email é obrigatório', trigger: 'blur' },
    { type: 'email', message: 'Email inválido', trigger: 'blur' },
  ],
};
const twoFactorRules: FormRules = {
  token: [
    { required: true, message: 'Código é obrigatório', trigger: 'blur' },
    {
      validator: (_rule, value: string) => {
        if (/^\d{6}$/.test(value)) return true;           // TOTP: 6 digits
        if (/^[A-Z0-9]{8}$/i.test(value)) return true;   // backup code: 8 alphanumeric
        return new Error('Digite um código de 6 dígitos ou um código de backup de 8 caracteres');
      },
      trigger: ['blur', 'input'],
    },
  ]
};
const twoFactorEmailRules: FormRules = {
  token: [
    { required: true, message: 'Código é obrigatório', trigger: 'blur' },
    { pattern: /^\d{6}$/, message: 'O código deve ter 6 dígitos numéricos', trigger: ['blur', 'input'] },
  ]
};
const showTrustDevice = ref(false);

// ── Forced 2FA setup (two_factor_required=true, not yet enabled) ──────────────
const showForcedSetup = ref(false);
const forcedSetupStep = ref<'loading' | 'qr' | 'verify' | 'done'>('loading');
const forcedSetupLoading = ref(false);
const forcedSetupError = ref<string | null>(null);
const forcedSetupQrUrl = ref('');
const forcedSetupSecret = ref('');
const forcedSetupBackupCodes = ref<string[]>([]);
const forcedSetupFormRef = ref<FormInst | null>(null);
const forcedSetupVerifyData = ref({ code: '' });
const forcedSetupRules: FormRules = {
  code: [
    { required: true, message: 'Código é obrigatório', trigger: 'blur' },
    { len: 6, message: 'O código deve ter 6 dígitos', trigger: 'blur' },
    { pattern: /^\d{6}$/, message: 'Apenas dígitos', trigger: ['blur', 'input'] },
  ],
};
// Password used at login — passed to setup2FA so the user isn't asked again
let forcedSetupPassword = '';
const trustDeviceLoading = ref(false);
const trustDeviceError = ref<string | null>(null);
const forceChangeFormRef = ref<FormInst | null>(null);
const forceChangeData = ref({ novaSenha: '', confirmar: '' });
const forceChangeLoading = ref(false);
const forceChangeError = ref<string | null>(null);
const openedViaExpiredLink = ref(false);
const route = useRoute();
const router = useRouter();

// Allow deep-linking straight to any tab (e.g. from the nav on a logged-out
// profile page). Visits with sign-in intent — a `redirect` bounce off a
// protected route, or the forgot-password re-entry link — land on the form
// even without an explicit ?tab.
if (route.query.tab === 'entrar' || route.query.tab === 'produtos' || route.query.tab === 'usuarios') tab.value = route.query.tab;
else if (route.query.redirect || route.query.forgot) tab.value = 'entrar';

// Espelha a aba ativa na URL (replace — não empilha histórico): é o que faz o
// botão Voltar do celular FECHAR uma atividade (produção) aberta da
// vitrine e devolver à MESMA aba (Feirinha/Usuários), em vez de aterrissar no
// formulário de login. Sem isso a aba vivia só num ref local e o histórico só
// conhecia /login.
//
// A Feirinha é a aba padrão e por isso fica fora da URL — MENOS quando a URL
// carrega um destino pós-login (?redirect=) ou ?forgot: sozinhos eles abrem o
// formulário (bloco acima), então quem tocou "Entrar para comprar", desistiu,
// voltou à Feirinha e abriu um anúncio caía no formulário ao apertar Voltar.
// Com a aba explícita, o Voltar devolve à Feirinha.
watch(tab, (t) => {
  const abreNoFormulario = !!(route.query.redirect || route.query.forgot);
  const query = { ...route.query, tab: t === 'produtos' && !abreNoFormulario ? undefined : t };
  router.replace({ query });
});
// E o caminho inverso: já em /login, um push para ?tab=entrar (o stepper de um
// card da vitrine, deslogado, manda para cá) tem que trocar a aba — o ref só é
// lido da query no setup.
watch(() => route.query.tab, (t) => {
  if (t === 'entrar' || t === 'produtos' || t === 'usuarios') tab.value = t;
});

// After login, send user to the consent gate (/termos) when they haven't
// signed the current Termos / Política, otherwise to the Feirinha shelf (the
// same default `/` redirects to — see HOME in router.ts).
async function goAfterLogin() {
  // Conta com exclusão pedida (carência de 30 dias): antes de qualquer coisa,
  // a tela que mostra a data e deixa cancelar.
  if (authStore.exclusaoPendente) {
    router.push({ name: 'conta-em-exclusao' });
    return;
  }
  await authStore.refreshConsentStatus();
  const cs = authStore.consentStatus;
  // Só caminho interno absoluto (ver redirectSeguro): um ?redirect= forjado
  // não manda a pessoa para fora do app.
  const redirect = redirectSeguro(route.query.redirect);
  // O Voltar depois de entrar tem que cair na vitrine geral (o feed da
  // Feirinha), nunca no login: logada, a guarda de /login reenviaria ao mesmo
  // ?redirect= e a pessoa ficava presa no destino.
  if (cs && cs.consentRequired) {
    // Termos pendentes: a tela de Termos recebe o destino e, depois do aceite,
    // TROCA a si mesma por ele (replace) — o feed continua logo atrás.
    loginViraHomeNoHistorico();
    router.push({ name: 'termos', query: redirect ? { redirect } : {} });
    return;
  }
  // Honor a post-login redirect (e.g. a product the user tried to buy while
  // logged out → the seller's storefront scrolled to it).
  if (redirect) {
    loginViraHomeNoHistorico();
    router.push(redirect);
    return;
  }
  // Default post-login destination: Mercado's "Sementes & Produtos" view.
  // Mercado's deep-link handler maps ?aba=produtos → modo='comprar' +
  // comprarView='produtos' (the "Sementes & Produtos" tab). Replace: o feed
  // toma o lugar do login no histórico em vez de empilhar sobre ele.
  router.replace({ name: 'mercado', query: { aba: 'produtos' } });
}
// A entrada do login no histórico vira a HOME antes de empilhar o destino.
// Direto no history (e não router.replace) para o Mercado não montar e piscar
// no meio do caminho; `current` é o que o vue-router regrava nesta entrada ao
// empilhar a próxima, e a URL é o que ele lê quando o Voltar chega aqui.
function loginViraHomeNoHistorico() {
  const home = router.resolve({ name: 'mercado', query: { aba: 'produtos' } }).fullPath;
  window.history.replaceState({ ...window.history.state, current: home }, '', home);
}
const formData = ref({
  email: '',
  senha: ''
});
const registerData = ref({
  email: '',
  senha: '',
  confirmarSenha: ''
});
const forgotData = ref({ email: '' });
const forgotSuccess = ref(false);
const reenviando = ref(false);
const reenvioMsg = ref<string | null>(null);
async function reenviarLink() {
  const email = authStore.emailNaoVerificado || formData.value.email;
  if (!email) return;
  reenviando.value = true;
  try { reenvioMsg.value = await authStore.reenviarVerificacao(email); } finally { reenviando.value = false; }
}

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

/**
 * O que fazer com a resposta do login — comum à senha e ao Google: 2FA
 * pendente, configuração forçada de 2FA, troca de senha ou entrar.
 */
async function tratarResultadoLogin(result: Awaited<ReturnType<typeof authStore.login>>, senha: string) {
    if (result.requiresTwoFactor) {
      twoFactorData.value.token = '';
      emailOtpError.value = null;
      const methods = authStore.pendingTwoFactorMethods;
      if (methods.length > 1) {
        // Both methods available — let user pick; OTP sent only when they choose email
        twoFactorStep.value = 'pick';
        showTwoFactor.value = true;
      } else if (methods[0] === 'email') {
        // Email is the only method — send OTP immediately, then show code entry
        twoFactorMethod.value = 'email';
        twoFactorStep.value = 'code';
        showTwoFactor.value = true;
        emailOtpSending.value = true;
        const otpResult = await authStore.requestEmailOtp();
        emailOtpSending.value = false;
        if (!otpResult.ok) {
          emailOtpError.value = otpResult.error ?? 'Erro ao enviar código por email';
        }
      } else {
        // Mobile (TOTP) only
        twoFactorMethod.value = 'mobile';
        twoFactorStep.value = 'code';
        showTwoFactor.value = true;
      }
    } else if (result.requiresTwoFactorSetup) {
      forcedSetupPassword = senha;
      await startForcedSetup();
    } else if (result.requiresPasswordChange) {
      showForceChange.value = true;
    } else {
      message.success('Login realizado com sucesso!');
      goAfterLogin();
    }
}

/** Criar conta pelo modal de cadastro: é o mesmo login — a API cria se não existir. */
async function handleGoogleCadastro(credential: string) {
  showRegister.value = false;
  await handleGoogle(credential);
}

/** Entrar com Google: o botão devolveu o ID token; a API faz o resto. */
async function handleGoogle(credential: string) {
  const result = await authStore.loginComGoogle(credential);
  if (result.success) {
    await tratarResultadoLogin(result, '');
  } else {
    message.error(result.error || 'Não foi possível entrar com o Google');
  }
}

const handleLogin = async () => {
  if (!formRef.value) return;
  
  console.log('🔵 [handleLogin] Starting login attempt');
  console.log('🔵 [handleLogin] captchaToken.value:', captchaToken.value ? 'SET (' + captchaToken.value.substring(0, 20) + '...)' : 'NULL');
  
  if (!captchaToken.value) {
    console.error('❌ [handleLogin] No captcha token!');
    message.error('Por favor, complete a verificação de segurança');
    return;
  }
  
  // Capture the token now to avoid race conditions
  const tokenToSend = captchaToken.value;
  console.log('🔵 [handleLogin] Token captured for sending:', tokenToSend.substring(0, 20) + '...');
  
  try {
    await formRef.value.validate();
    console.log('🔵 [handleLogin] Form validated, calling authStore.login');
    const result = await authStore.login(
      formData.value.email, 
      formData.value.senha,
      tokenToSend
    );
    
    console.log('🔵 [handleLogin] Login result:', result.success ? 'SUCCESS' : 'FAILED');
    
    if (result.success) {
      await tratarResultadoLogin(result, formData.value.senha);
      // Reset captcha for next attempt
      resetCaptcha();
    } else {
      message.error(result.error || 'Erro ao fazer login');
      // Reset captcha on error
      resetCaptcha();
    }
  } catch (error) {
    // Form validation failed
    console.log('Validation failed:', error);
    resetCaptcha();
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
      // No auto-close: the success text now asks the person to check the spam
      // folder, and 2.5s wasn't enough to read it. The "Fechar" button closes.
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
  const result = await authStore.verify2FA(twoFactorData.value.token, twoFactorMethod.value);
  if (result.success) {
    showTwoFactor.value = false;
    twoFactorData.value.token = '';
    if (result.deviceAlreadyTrusted) {
      // Device is already trusted — commit session and enter the app directly
      authStore.commitPendingSession();
      message.success('Login realizado com sucesso!');
      goAfterLogin();
    } else {
      showTrustDevice.value = true;
    }
  }
}

function cancelTwoFactor() {
  showTwoFactor.value = false;
  twoFactorData.value.token = '';
  twoFactorStep.value = 'code';
  twoFactorMethod.value = 'mobile';
  emailOtpError.value = null;
  authStore.clearError();
}

async function chooseMobile() {
  twoFactorMethod.value = 'mobile';
  twoFactorStep.value = 'code';
  twoFactorData.value.token = '';
  authStore.clearError();
}

async function chooseEmail() {
  emailOtpSending.value = true;
  emailOtpError.value = null;
  const result = await authStore.requestEmailOtp();
  emailOtpSending.value = false;
  if (!result.ok) {
    emailOtpError.value = result.error ?? 'Erro ao enviar código por email';
    return;
  }
  twoFactorMethod.value = 'email';
  twoFactorStep.value = 'code';
  twoFactorData.value.token = '';
  authStore.clearError();
}

async function resendEmailOtp() {
  emailOtpSending.value = true;
  emailOtpError.value = null;
  const result = await authStore.requestEmailOtp();
  emailOtpSending.value = false;
  if (!result.ok) {
    emailOtpError.value = result.error ?? 'Erro ao reenviar código';
  } else {
    message.success('Código reenviado!');
  }
}

// ── Forced 2FA setup handlers ────────────────────────────────────────────────

async function startForcedSetup() {
  forcedSetupStep.value = 'loading';
  forcedSetupLoading.value = true;
  forcedSetupError.value = null;
  showForcedSetup.value = true;

  // Pass the pending token directly so setup2FA can make authenticated requests
  // without calling commitPendingSession(), which would set isAuthenticated=true
  // and unmount this component before the modal is shown.
  const result = await authStore.setup2FA(forcedSetupPassword, authStore.pendingSessionToken ?? undefined);
  forcedSetupLoading.value = false;

  if (!result.ok) {
    forcedSetupError.value = result.error ?? 'Erro ao iniciar configuração do 2FA';
    forcedSetupStep.value = 'verify';
    return;
  }
  forcedSetupQrUrl.value = result.qrCodeUrl!;
  forcedSetupSecret.value = result.secret!;
  forcedSetupBackupCodes.value = result.backupCodes!;
  forcedSetupStep.value = 'qr';
}

async function confirmForcedSetup() {
  if (!forcedSetupFormRef.value) return;
  try { await forcedSetupFormRef.value.validate(); } catch { return; }
  forcedSetupLoading.value = true;
  forcedSetupError.value = null;

  const result = await authStore.verifySetup2FA(forcedSetupVerifyData.value.code, authStore.pendingSessionToken ?? undefined);
  forcedSetupLoading.value = false;

  if (!result.ok) {
    forcedSetupError.value = result.error ?? 'Código inválido';
    return;
  }
  forcedSetupStep.value = 'done';
}

async function copyForcedBackupCodes() {
  try {
    await navigator.clipboard.writeText(forcedSetupBackupCodes.value.join('\n'));
    message.success('Códigos copiados!');
  } catch {
    message.error('Não foi possível copiar');
  }
}

function completeForcedSetup() {
  showForcedSetup.value = false;
  forcedSetupVerifyData.value.code = '';
  forcedSetupPassword = '';
  authStore.commitPendingSession();
  message.success('2FA ativado! Login realizado com sucesso.');
  goAfterLogin();
}

function openRecovery() {
  recoveryData.value.email = authStore.pendingTwoFactorEmail ?? '';
  recoveryError.value = null;
  recoveryEmailSent.value = false;
  showRecovery.value = true;
}

function closeRecovery() {
  showRecovery.value = false;
  recoveryData.value.email = '';
  recoveryError.value = null;
  recoveryEmailSent.value = false;
}

async function handleRequestRecovery() {
  if (!recoveryFormRef.value) return;
  try { await recoveryFormRef.value.validate(); } catch { return; }
  recoveryLoading.value = true;
  recoveryError.value = null;
  await authStore.request2FARecovery(recoveryData.value.email);
  recoveryLoading.value = false;
  // Always show success (server returns success regardless to prevent enumeration)
  recoveryEmailSent.value = true;
}

async function handleTrustConfirm() {
  trustDeviceLoading.value = true;
  trustDeviceError.value = null;
  // Commit the session first so the trustDevice API call is authenticated
  authStore.commitPendingSession();
  const result = await authStore.trustDevice();
  trustDeviceLoading.value = false;
  if (!result.ok) {
    trustDeviceError.value = result.error ?? 'Erro ao registrar confiança no dispositivo';
    return;
  }
  showTrustDevice.value = false;
  message.success('Login realizado com sucesso!');
  goAfterLogin();
}

function handleTrustDecline() {
  authStore.commitPendingSession();
  showTrustDevice.value = false;
  message.success('Login realizado com sucesso!');
  goAfterLogin();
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
      registerData.value.email,
      registerData.value.senha
    );

    if (result.success) {
      // Clear registration form
      registerData.value = { email: '', senha: '', confirmarSenha: '' };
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

// Captcha functions
function initCaptcha() {
  // Make callbacks globally available
  window.onCaptchaSuccess = (token: string) => {
    console.log('✅ Captcha token received:', token ? token.substring(0, 20) + '...' : 'EMPTY');
    captchaToken.value = token;
    captchaRetries = 0; // a success clears the transient-failure budget
  };

  window.onCaptchaError = (error: any) => {
    console.error('❌ Captcha error:', error);
    captchaToken.value = null;
    // The 6xxxxx family is retriable. Auto-reset the widget a few times before
    // giving up, so transient failures (flaky network, DevTools open) recover
    // without the user being stuck unable to log in.
    const code = String(error ?? '');
    const retriable = code.startsWith('6') || code.startsWith('3');
    if (retriable && captchaRetries < MAX_CAPTCHA_RETRIES) {
      captchaRetries += 1;
      console.warn(`🔄 Turnstile ${code} — auto-retry ${captchaRetries}/${MAX_CAPTCHA_RETRIES}`);
      setTimeout(() => resetCaptcha(), 800);
    } else if (captchaRetries >= MAX_CAPTCHA_RETRIES) {
      message.error('A verificação de segurança falhou repetidamente. Desative extensões/AdBlock ou feche o DevTools e recarregue a página.');
    }
  };

  // Check if script is already loaded
  if (window.turnstile) {
    renderTurnstile();
    return;
  }

  // Load Turnstile script
  const script = document.createElement('script');
  script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?onload=onTurnstileLoad';
  script.async = true;
  script.defer = true;
  
  // Global callback for Turnstile load
  (window as any).onTurnstileLoad = () => {
    console.log('🔄 Turnstile script loaded via callback');
    renderTurnstile();
  };
  
  script.onload = () => {
    console.log('🔄 Turnstile script loaded via onload');
    if (!window.turnstile) {
      console.error('⚠️ Script loaded but window.turnstile not available');
    } else if (!(window as any).onTurnstileLoad) {
      renderTurnstile();
    }
  };
  
  script.onerror = () => {
    console.error('❌ Failed to load Turnstile script');
  };
  
  document.head.appendChild(script);
}

function renderTurnstile() {
  if (!captchaRef.value || !window.turnstile) {
    console.warn('⚠️ Cannot render Turnstile: ref or API not available');
    return;
  }

  // Validate sitekey
  if (!turnstileSiteKey || typeof turnstileSiteKey !== 'string') {
    console.error('❌ Invalid sitekey:', typeof turnstileSiteKey, turnstileSiteKey);
    return;
  }

  try {
    // Remove existing widget if any
    if (turnstileWidgetId) {
      try {
        window.turnstile.remove(turnstileWidgetId);
        turnstileWidgetId = null;
      } catch (e) {
        console.warn('⚠️ Could not remove existing widget:', e);
      }
    }

    // Clear the container
    if (captchaRef.value) {
      captchaRef.value.innerHTML = '';
    }

    // Render the widget explicitly with validated string sitekey
    turnstileWidgetId = window.turnstile.render(captchaRef.value, {
      sitekey: String(turnstileSiteKey), // Force string type
      callback: (token: string) => {
        console.log('✅ [CALLBACK] Turnstile success! Token length:', token?.length);
        if (window.onCaptchaSuccess) {
          window.onCaptchaSuccess(token);
        }
      },
      'error-callback': (error: any) => {
        console.error('❌ [CALLBACK] Turnstile error:', error);
        if (window.onCaptchaError) {
          window.onCaptchaError(error);
        }
      },
      theme: 'dark',
      size: 'flexible', // Responsive sizing for mobile
    });
    
    console.log('✅ Turnstile widget rendered with ID:', turnstileWidgetId);
    console.log('✅ Callbacks registered as functions (not strings)');
  } catch (error) {
    console.error('❌ Error rendering Turnstile:', error);
    console.error('❌ Sitekey type:', typeof turnstileSiteKey, 'Value:', turnstileSiteKey);
  }
}

function resetCaptcha() {
  console.log('🔄 Resetting captcha');
  captchaToken.value = null;
  if (window.turnstile && turnstileWidgetId) {
    try {
      window.turnstile.reset(turnstileWidgetId);
      console.log('✅ Captcha reset successful');
    } catch (e) {
      console.warn('⚠️ Failed to reset captcha, re-rendering:', e);
      // If reset fails, try re-rendering
      renderTurnstile();
    }
  }
}

// Clear any existing errors when component mounts
onMounted(() => {
  authStore.clearError();
  initCaptcha();
  // Chegou de outra página já na aba Entrar (?tab=entrar / ?redirect=…):
  // o watch acima não dispara porque a aba foi lida da query no setup.
  if (tab.value === 'entrar') rolarParaTopo();
  document.addEventListener('touchstart', onSwipeStart, { passive: true });
  document.addEventListener('touchend', onSwipeEnd, { passive: true });
  
  // If coming from reset page with forgot=1, open the forgot modal
  if (route.query.forgot === '1') {
    showForgot.value = true
    openedViaExpiredLink.value = true
    // remove the query to avoid reopening on refresh
    router.replace({ query: { ...route.query, forgot: undefined } })
  }
});

onUnmounted(() => {
  document.removeEventListener('touchstart', onSwipeStart);
  document.removeEventListener('touchend', onSwipeEnd);
  // Cleanup
  if (window.turnstile && turnstileWidgetId) {
    try {
      window.turnstile.remove(turnstileWidgetId);
    } catch (e) {
      console.warn('Failed to remove captcha:', e);
    }
  }
  delete window.onCaptchaSuccess;
  delete window.onCaptchaError;
});

// Phone/browser Back closes these modals instead of navigating away.
useBackButtonClose(showForceChange)
useBackButtonClose(showForcedSetup)
useBackButtonClose(showForgot)
useBackButtonClose(showRecovery)
useBackButtonClose(showRegister)
useBackButtonClose(showRegistrationSuccess)
useBackButtonClose(showTrustDevice)
useBackButtonClose(showTwoFactor)
</script>

<style scoped lang="sass">
// Botões Entrar e Criar Nova Conta no esquema dos CTAs do Mercado (.cta-pix):
// fundo preto, borda e letras na cor info, largura do texto, centrado.
.cta-entrar
  display: flex
  margin: 0 auto
  width: max-content
  min-width: 160px
  background-color: rgb(24, 24, 28)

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
  flex-direction: column
  align-items: center
  justify-content: center
  background: #101014
  padding: 2rem
  // On the browse tabs (Feirinha/Usuários) the grid can be taller than the
  // viewport, so top-align it (centering would clip the top and break
  // scrolling).
  &.tab-produtos
    justify-content: flex-start

// Sticky full-bleed bar hosting the nav tabs. `align-self: stretch` overrides
// the container's `align-items: center` so it spans the full width, and the
// negative margins cancel `.login-container`'s 2rem padding so the opaque
// background reaches the viewport edges — otherwise content would scroll
// visibly through the gutters beside the tabs.
.login-topbar
  position: sticky
  top: 0
  z-index: 100
  align-self: stretch
  margin: -2rem -2rem 12px
  background: #101014

// Recolhimento: grid-template-rows 1fr→0fr anima até zero sem saber a altura;
// o inner (com o padding da barra) encolhe junto.
.login-topbar-recolhivel
  display: grid
  grid-template-rows: 1fr
  transition: grid-template-rows 0.25s ease
  @media (prefers-reduced-motion: reduce)
    transition: none
  .login-topbar.recolhido &
    grid-template-rows: 0fr

// Sem padding aqui: com 0fr o padding ainda ocuparia altura. Ele fica no
// bloco das abas, que encolhe junto.
.login-topbar-inner
  min-height: 0
  overflow: hidden

.login-navtabs
  width: 100%
  max-width: 400px
  margin: 0 auto
  padding: 0.75rem 2rem
  box-sizing: content-box

  // Space the "Entrar" / "Feirinha Top" / "Usuários" tabs apart so they
  // don't read as crowded — mas sem estourar os 400px com o rótulo + ícone.
  :deep(.n-tabs-tab)
    padding-left: 18px
    padding-right: 18px

  // Ícone da marca ao lado de "Feirinha Top": segue a cor e o tamanho do rótulo.
  .aba-marca
    display: inline-flex
    align-items: center
    gap: 0.35em
    .icone-aba
      font-size: 1.25em

.site-logo
  display: block
  width: 100%
  padding: 1.25rem 1.25rem 0

.intencao-aviso
  max-width: 420px
  margin: 0 auto 12px

.login-card
  width: 100%
  max-width: 400px
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.3)

.error-alert
  margin-top: 1rem

.cf-turnstile
  display: flex
  justify-content: center
  align-items: center
  min-height: 65px

// Captcha container - responsive sizing
.captcha-container
  width: 100%
  max-width: 100%
  overflow: hidden
  display: flex
  justify-content: center
  align-items: center
  min-height: 65px

// Ensure Turnstile iframe fits within container
:deep(.captcha-container iframe)
  max-width: 100% !important
  width: 100% !important

@media (max-width: 640px)
  .login-container
    padding: 1rem

  .login-card
    max-width: none
  
  // On mobile, ensure captcha doesn't overflow
  .captcha-container
    padding: 0
    margin: 0 auto

// Links públicos (política / termos) no rodapé do card de login.
// A cor vem de `estiloLinkInfo` (info do tema, igual ao botão Entrar).
.legal-links
  display: flex
  justify-content: center
  gap: 8px
  margin-top: 10px
  font-size: 0.8rem
  a
    color: inherit
</style>
