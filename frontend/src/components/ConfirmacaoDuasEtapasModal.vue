<script setup lang="ts">
// D166: o apiRequest só repete a ação original quando a confirmação termina com sucesso.
import { computed, nextTick, ref, watch } from 'vue'
import { NModal, NCard, NButton, NInput, type InputInst } from 'naive-ui'
import { MailOutline, PhonePortraitOutline, ShieldCheckmarkOutline } from '@vicons/ionicons5'
import { apiRequest } from '../utils/api'
import { confirmacaoPendente as pedido, concluirConfirmacao } from '../utils/confirmacaoDuasEtapas'
import { useBackButtonClose } from '../utils/backButtonClose'

const metodo = ref<'app' | 'email'>('email')
const codigo = ref('')
const senha = ref('')
const erro = ref('')
const aviso = ref('')
const enviando = ref(false)
const conferindo = ref(false)
const campoCodigo = ref<InputInst | null>(null)
const campoSenha = ref<InputInst | null>(null)
const aberto = computed(() => pedido.value !== null)
const porEmail = computed(() => metodo.value === 'email')

/** Sem o interceptador: estas duas chamadas não podem abrir a própria janela. */
const chamar = (caminho: string, corpo: unknown) =>
  apiRequest(caminho, { method: 'POST', body: JSON.stringify(corpo), semConfirmacao: true })

async function mandarCodigo() {
  const atual = pedido.value
  if (!atual || enviando.value || conferindo.value) return
  const reenvio = !!aviso.value
  enviando.value = true
  erro.value = ''
  try {
    const r = await chamar('/auth/confirmacao/codigo-por-email', { so_email: atual.so_email })
    const d = await r.json().catch(() => ({}))
    // O envio pode terminar após cancelar e abrir outra confirmação.
    if (pedido.value !== atual) return
    if (r.ok) {
      aviso.value = reenvio ? 'Use o código mais recente.' : 'Enviamos o código para seu e-mail.'
      if (atual.toda_vez && !reenvio) aviso.value = 'Código enviado. Vale por 10 minutos.'
      if (reenvio && porEmail.value) {
        codigo.value = ''
        campoCodigo.value?.focus()
      }
    } else if (porEmail.value) erro.value = d?.error ?? 'Não foi possível enviar o código.'
  } catch {
    if (pedido.value === atual && porEmail.value) erro.value = 'Confira sua conexão e tente novamente.'
  } finally {
    if (pedido.value === atual) enviando.value = false
  }
}

watch(pedido, (p) => {
  codigo.value = ''
  senha.value = ''
  erro.value = ''
  aviso.value = ''
  enviando.value = false
  if (!p) return
  metodo.value = p.metodos.includes('app') ? 'app' : 'email'
  if (porEmail.value) void mandarCodigo()
  void nextTick(() => campoCodigo.value?.focus())
}, { immediate: true })

function trocarMetodo(m: 'app' | 'email') {
  if (metodo.value === m || conferindo.value) return
  metodo.value = m
  codigo.value = ''
  erro.value = ''
  if (porEmail.value && !aviso.value) void mandarCodigo()
  void nextTick(() => campoCodigo.value?.focus())
}

// O aplicativo também aceita códigos de reserva com letras.
function digitarCodigo(valor: string) {
  codigo.value = porEmail.value ? valor.replace(/\D/g, '').slice(0, 6) : valor
}

const codigoPronto = computed(() => porEmail.value ? codigo.value.length === 6 : codigo.value.trim().length >= 6)
const podeConfirmar = computed(() => codigoPronto.value && !(porEmail.value && enviando.value)
  && (!pedido.value?.pede_senha || senha.value.length > 0))

function avancar() {
  if (codigoPronto.value && pedido.value?.pede_senha && !senha.value) campoSenha.value?.focus()
  else void confirmar()
}

async function confirmar() {
  if (conferindo.value || !pedido.value || !podeConfirmar.value) return
  conferindo.value = true
  erro.value = ''
  try {
    const r = await chamar('/auth/confirmacao', {
      metodo: metodo.value, codigo: codigo.value.trim(), so_email: pedido.value.so_email,
      ...(pedido.value.pede_senha ? { senhaAtual: senha.value } : {}),
    })
    const d = await r.json().catch(() => ({}))
    if (r.ok) { concluirConfirmacao(true); return }
    erro.value = d?.error ?? 'Confira os dados e tente novamente.'
  } catch { erro.value = 'Confira sua conexão e tente novamente.' }
  finally { conferindo.value = false }
}

function fechar() {
  if (!conferindo.value) concluirConfirmacao(false)
}
useBackButtonClose(computed({ get: () => aberto.value, set: (v) => { if (!v) fechar() } }))
</script>

<template>
  <n-modal :show="aberto" :mask-closable="false" :close-on-esc="!conferindo" @update:show="(v: boolean) => { if (!v) fechar() }">
    <n-card
      title="Confirme que é você" size="small" :closable="!conferindo"
      role="dialog" aria-modal="true" aria-label="Confirme que é você" aria-describedby="acao-confirmacao"
      style="width: min(440px, 94vw)" data-test="confirmacao-duas-etapas" @close="fechar"
    >
      <div v-if="pedido" class="confirmacao">
        <p id="acao-confirmacao" class="acao">
          <ShieldCheckmarkOutline aria-hidden="true" />
          <span>Para {{ pedido.o_que }}, digite o código{{ pedido.pede_senha ? ' e sua senha' : '' }}.</span>
        </p>

        <div v-if="pedido.metodos.length > 1" class="metodos" role="group" aria-label="Como receber o código">
          <button type="button" :aria-pressed="!porEmail" :disabled="conferindo" @click="trocarMetodo('app')">
            <PhonePortraitOutline aria-hidden="true" /> Aplicativo
          </button>
          <button type="button" :aria-pressed="porEmail" :disabled="conferindo" @click="trocarMetodo('email')">
            <MailOutline aria-hidden="true" /> E-mail
          </button>
        </div>

        <div class="campo">
          <div class="rotulo">
            <label for="codigo-confirmacao">{{ porEmail ? 'Código por e-mail' : 'Código do autenticador' }}</label>
            <n-button v-if="porEmail" text type="primary" :disabled="conferindo || enviando"
              data-test="confirmacao-reenviar" @click="mandarCodigo">Reenviar</n-button>
          </div>
          <n-input
            ref="campoCodigo" :value="codigo" size="large" placeholder="6 dígitos"
            :input-props="{
              id: 'codigo-confirmacao', autocomplete: 'one-time-code', 'aria-describedby': 'ajuda-codigo',
              inputmode: porEmail ? 'numeric' : undefined, enterkeyhint: pedido.pede_senha ? 'next' : 'done',
            }"
            :maxlength="64" :disabled="conferindo" data-test="confirmacao-codigo"
            @update:value="digitarCodigo" @keyup.enter="avancar"
          />
          <p id="ajuda-codigo" class="ajuda" role="status">
            {{ porEmail ? (enviando ? 'Enviando código…' : aviso) : 'Também aceitamos códigos de reserva.' }}
          </p>
        </div>

        <div v-if="pedido.pede_senha" class="campo">
          <label for="senha-confirmacao">Sua senha</label>
          <n-input
            ref="campoSenha" v-model:value="senha" type="password" size="large" show-password-on="click"
            placeholder="Senha da sua conta" :input-props="{ id: 'senha-confirmacao', autocomplete: 'current-password' }"
            :maxlength="128" :disabled="conferindo" data-test="confirmacao-senha" @keyup.enter="confirmar"
          />
        </div>

        <p v-if="erro" role="alert" class="erro" data-test="confirmacao-erro">{{ erro }}</p>
        <p v-if="!pedido.toda_vez" class="ajuda">A confirmação vale por 10 minutos.</p>
      </div>
      <template #action>
        <div class="acoes-confirmacao">
          <n-button secondary :disabled="conferindo" @click="fechar">Cancelar</n-button>
          <n-button type="primary" :loading="conferindo" :disabled="!podeConfirmar" data-test="confirmacao-confirmar" @click="confirmar">Confirmar</n-button>
        </div>
      </template>
    </n-card>
  </n-modal>
</template>

<style scoped>
.confirmacao, .campo { display: grid; grid-template-columns: minmax(0, 1fr); gap: 15px; }
.campo { gap: 6px; }
.confirmacao p { margin: 0; line-height: 1.45; overflow-wrap: anywhere; }
.acao, .rotulo, .metodos button { display: flex; align-items: center; gap: 8px; }
.acao { color: #dae1e2; padding-top: 10px; }
.acao svg { flex: 0 0 22px; height: 22px; color: var(--janela-destaque); }
.metodos {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
  padding: 4px;
  border-radius: 12px;
  background: #101215;
}
.metodos button {
  min-height: 40px;
  justify-content: center;
  color: #c4ccd1;
  font-weight: 600;
  border-radius: 9px;
  cursor: pointer;
}
.metodos button:focus-visible { outline: 2px solid var(--janela-destaque); }
.metodos button[aria-pressed="true"] {
  background: color-mix(in srgb, var(--janela-destaque) 13%, transparent);
  color: var(--janela-destaque);
}
.metodos svg { width: 18px; height: 18px; }
.rotulo { justify-content: space-between; flex-wrap: wrap; }
.rotulo .n-button { min-height: 34px; margin-block: -6px; }
label { font-weight: 600; }
.ajuda { font-size: .81rem; color: #b9c4cb; }
.ajuda:empty { display: none; }
.erro {
  color: #ffb6b6;
  font-size: .85rem;
  background: #ff737312;
  border-radius: 9px;
  padding: 9px 12px;
}
</style>
