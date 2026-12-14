<template>
  <div class="verify-container">
    <div class="verify-stack">
    <img src="/logo.png" alt="Feirinha de Sementes" class="site-logo" />
    <n-card class="verify-card" title="Verificação de Email" size="large">
      <div v-if="status === 'idle' || status === 'loading'" class="center">
        <n-spin size="large" />
        <p>Verificando seu email...</p>
      </div>
      <!-- Link aberto em outro navegador/aparelho que não o do cadastro: a
           confirmação pede a senha criada no cadastro. É o que impede alguém
           de cadastrar o e-mail de outra pessoa com a própria senha e ficar
           esperando a dona clicar no link. -->
      <form v-else-if="status === 'senha'" class="center" @submit.prevent="confirmarComSenha">
        <p style="text-align: center;">Para confirmar, digite a senha que você criou no cadastro.</p>
        <n-input
          v-model:value="senha"
          type="password"
          show-password-on="click"
          placeholder="sua senha"
          :input-props="{ autocomplete: 'current-password' }"
          style="max-width: 320px;"
          data-test="verify-senha"
        />
        <p v-if="errorMsg" class="erro">{{ errorMsg }}</p>
        <n-button type="primary" attr-type="submit" :loading="confirmando" :disabled="!senha">Confirmar e-mail</n-button>
        <p class="dica">Não foi você quem fez este cadastro? Então não confirme: é só fechar esta página.</p>
      </form>
      <div v-else-if="status === 'success'" class="center">
        <n-result status="success" title="Email verificado!" :description="destinoEntregador ? 'Agora entre na sua conta para continuar o cadastro de entregador.' : 'Seu email foi verificado com sucesso. Você já pode entrar.'" />
        <n-button type="primary" data-test="verify-continuar" @click="goToLogin">{{ destinoEntregador ? 'Entrar e continuar o cadastro' : 'Ir para o login' }}</n-button>
      </div>
      <div v-else class="center">
        <n-result status="error" title="Link inválido ou vencido" description="O link de verificação vale 24 horas. Peça um novo: é só informar o e-mail do cadastro." />
        <n-input v-model:value="emailReenvio" placeholder="seu e-mail" style="max-width: 320px; margin: 8px auto;" />
        <n-button type="primary" :loading="reenviando" :disabled="!emailReenvio" @click="reenviar">Enviar link novo</n-button>
        <p v-if="reenvioMsg" style="margin-top: 8px;">{{ reenvioMsg }}</p>
        <n-button quaternary style="margin-top: 8px;" @click="goToLogin">Voltar</n-button>
      </div>
    </n-card>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { redirectSeguro } from '../router'
import { useMessage } from 'naive-ui'
import ENDERECO_DE_REDE_DA_API from '../environment/environment'

const route = useRoute()
const router = useRouter()
const message = useMessage()

const status = ref<'idle' | 'loading' | 'senha' | 'success' | 'error'>('idle')
const errorMsg = ref<string>('')
const senha = ref('')
const confirmando = ref(false)
const emailReenvio = ref('')
const reenviando = ref(false)
const reenvioMsg = ref<string | null>(null)
// O link do e-mail traz o destino de quem criou a conta a partir do cadastro
// de entregador ou de um link de corrida (D125). Segue para o login, que o
// leva pelo aceite dos termos até a página.
const destino = computed(() => redirectSeguro(route.query.redirect))
const destinoEntregador = computed(() => !!destino.value && (destino.value === '/entregador' || destino.value.startsWith('/corrida/')))
async function reenviar() {
  reenviando.value = true
  try {
    const r = await fetch(`${ENDERECO_DE_REDE_DA_API}/auth/resend-verification`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(destino.value ? { email: emailReenvio.value.trim(), destino: destino.value } : { email: emailReenvio.value.trim() }),
    })
    const d = await r.json().catch(() => ({}))
    reenvioMsg.value = d.message || 'Se esse e-mail tiver um cadastro aguardando verificação, enviamos um link novo.'
  } catch { reenvioMsg.value = 'Sem conexão — tente de novo.' }
  finally { reenviando.value = false }
}

function goToLogin() {
  // Straight to the sign-in form — the visitor just verified their e-mail to
  // log in, so skip the default Feirinha landing tab.
  // replace: o Voltar não devolve a pessoa a um link de verificação já usado.
  router.replace({ name: 'login', query: destino.value ? { tab: 'entrar', redirect: destino.value } : { tab: 'entrar' } })
}

/**
 * Confirma o e-mail. Sem senha, vale o cookie que o cadastro deixou neste
 * navegador (por isso `credentials: 'include'`); se o servidor não o
 * reconhecer, responde 401 SENHA_NECESSARIA e a tela pede a senha.
 */
async function confirmar(senhaDigitada: string | null) {
  const token = route.query.token as string | undefined
  if (!token) {
    status.value = 'error'
    errorMsg.value = 'Token ausente'
    return
  }
  try {
    const res = await fetch(`${ENDERECO_DE_REDE_DA_API}/auth/verify-email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(senhaDigitada ? { token, senha: senhaDigitada } : { token }),
    })
    const data = await res.json().catch(() => ({}))
    if (res.ok) {
      // Deu certo: vai direto para a tela de entrar, com o aviso por cima
      // (2026-12-11). A tela de sucesso com botão fica só de reserva, para o
      // caso de a navegação falhar.
      status.value = 'success'
      message.success(destinoEntregador.value
        ? 'E-mail confirmado! Entre na sua conta para continuar o cadastro de entregador.'
        : 'E-mail confirmado! Agora é só entrar na sua conta.', { duration: 8000 })
      goToLogin()
    } else if (data?.code === 'SENHA_NECESSARIA' || data?.code === 'SENHA_INCORRETA') {
      status.value = 'senha'
      errorMsg.value = data.code === 'SENHA_INCORRETA' ? (data.error || 'Senha incorreta') : ''
    } else if (res.status === 429) {
      status.value = senhaDigitada ? 'senha' : 'error'
      errorMsg.value = 'Muitas tentativas. Aguarde alguns minutos e tente de novo.'
    } else {
      status.value = 'error'
      errorMsg.value = data?.error || 'Token inválido ou expirado'
    }
  } catch {
    status.value = senhaDigitada ? 'senha' : 'error'
    errorMsg.value = 'Erro de rede'
  }
}

async function confirmarComSenha() {
  if (!senha.value) return
  confirmando.value = true
  try { await confirmar(senha.value) } finally { confirmando.value = false }
}

onMounted(async () => {
  status.value = 'loading'
  await confirmar(null)
})
</script>

<style scoped>
.verify-container { min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 2rem; }
.verify-stack { display: flex; flex-direction: column; align-items: center; width: 100%; max-width: 480px; gap: 1.25rem; }
.site-logo { max-width: 260px; width: 100%; }
.verify-card { width: 100%; }
.center { display: flex; flex-direction: column; align-items: center; gap: 12px; }
.erro { color: #d03050; margin: 0; }
.dica { font-size: 0.85rem; opacity: 0.7; text-align: center; margin: 0; }
</style>
