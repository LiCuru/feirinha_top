<script setup lang="ts">
// "Digite a sua senha de novo" (revisão de segurança 2026-12-21, A04-1).
// O servidor recusa com SENHA_EXIGIDA a troca de uma chave Pix que já recebe;
// a tela abre esta janela e repete o pedido com a senha. A janela só fecha
// quando o servidor aceita ou a pessoa desiste.
import { ref } from 'vue'

type Resultado = { ok: boolean; erro?: string }

defineProps<{ texto: string }>()

const aberto = ref(false)
const senha = ref('')
const erro = ref<string | null>(null)
const enviando = ref(false)
let enviar: ((senha: string) => Promise<Resultado>) | null = null
let aoDesistir: (() => void) | null = null

function pedir(fn: (senha: string) => Promise<Resultado>, desistir?: () => void) {
  enviar = fn
  aoDesistir = desistir ?? null
  senha.value = ''
  erro.value = null
  aberto.value = true
}
function fechar() {
  aberto.value = false
  senha.value = ''
  erro.value = null
  enviar = null
  aoDesistir = null
}
async function confirmar() {
  if (!senha.value || enviando.value || !enviar) return
  enviando.value = true
  try {
    const r = await enviar(senha.value)
    if (r.ok) fechar()
    else { erro.value = r.erro ?? 'Não foi possível confirmar a senha'; senha.value = '' }
  } catch {
    erro.value = 'Erro de conexão'
  } finally {
    enviando.value = false
  }
}
function cancelar() {
  if (enviando.value) return
  aoDesistir?.()
  fechar()
}

defineExpose({ pedir })
</script>

<template>
  <n-modal
    :show="aberto"
    preset="card"
    title="Confirme a sua senha"
    style="width: 92vw; max-width: 400px;"
    :mask-closable="false"
    :closable="false"
    data-test="confirmar-senha"
  >
    <n-space vertical size="large">
      <n-text>{{ texto }}</n-text>
      <n-input
        v-model:value="senha"
        type="password"
        show-password-on="click"
        placeholder="Sua senha"
        :maxlength="128"
        :disabled="enviando"
        :input-props="{ autocomplete: 'current-password' }"
        data-test="confirmar-senha-campo"
        @keydown.enter.prevent="confirmar"
      />
      <n-alert v-if="erro" type="error" :title="erro" data-test="confirmar-senha-erro" />
      <n-space justify="end">
        <n-button :disabled="enviando" data-test="confirmar-senha-cancelar" @click="cancelar">Cancelar</n-button>
        <n-button type="primary" :loading="enviando" :disabled="!senha" data-test="confirmar-senha-ok" @click="confirmar">Confirmar</n-button>
      </n-space>
    </n-space>
  </n-modal>
</template>
