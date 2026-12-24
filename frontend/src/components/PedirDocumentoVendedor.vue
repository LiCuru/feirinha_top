<template>
  <!--
    D95 (2026-11-18) — "Pedir documento" no card de uma solicitação de
    vendedor, na fila da moderação. Em vez de rejeitar (e a pessoa refazer
    tudo), a moderação diz QUAL documento falta e escreve a mensagem que a
    pessoa vai ler. A solicitação fica esperando; quando a foto chega, volta
    para a fila.

    D136 (2026-12-13): o mesmo para o pedido de venda de um GRUPO (`alvo="grupo"`).
  -->
  <div class="pedir-doc">
    <n-button type="info" ghost size="small" :disabled="disabled || enviando" :aria-expanded="aberto" data-test="pedir-doc-abrir" @click="aberto = !aberto">
      {{ aberto ? 'Fechar formulário' : jaPedido ? 'Pedir outro documento' : 'Pedir documento' }}
    </n-button>
    <div v-if="aberto" class="pedir-doc-form" data-test="pedir-doc-form">
      <span v-if="jaPedido">O novo pedido substitui o anterior.</span>
      <label class="pedir-doc-campo">
        <span>Qual documento falta?</span>
        <n-input :disabled="enviando || disabled" v-model:value="documento" size="small" maxlength="120" placeholder="Ex.: foto do CPF" data-test="pedir-doc-documento" />
      </label>
      <label class="pedir-doc-campo">
        <span>{{ alvo === 'grupo' ? 'Mensagem para o grupo (quem administra vai ler)' : 'Mensagem para a pessoa (ela vai ler)' }}</span>
        <n-input :disabled="enviando || disabled" v-model:value="mensagem" type="textarea" size="small" :rows="3" maxlength="1000" show-count placeholder="Ex.: o RG enviado não mostra o CPF. Mande uma foto do cartão do CPF ou da CNH." data-test="pedir-doc-mensagem" />
      </label>
      <n-button type="info" ghost size="small" :loading="enviando" :disabled="disabled || enviando || !documento.trim() || !mensagem.trim()" data-test="pedir-doc-enviar" @click="enviar">
        Enviar pedido
      </n-button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { NButton, NInput, useMessage } from 'naive-ui'
import { api } from '../utils/api'

const props = defineProps<{
  /** Id da solicitação (usuario_vendedor_autorizacao, ou grupo_vendedor_autorizacao com `alvo="grupo"`). */
  autorizacaoId: string
  /** De quem é o pedido de venda: da pessoa (padrão) ou do grupo. */
  alvo?: 'pessoa' | 'grupo'
  /** Já há um pedido em aberto: pedir de novo troca o anterior. */
  jaPedido?: boolean
  disabled?: boolean
}>()
const emit = defineEmits<{ (e: 'pedido'): void }>()
const message = useMessage()

const aberto = ref(false)
const documento = ref('')
const mensagem = ref('')
const enviando = ref(false)

async function enviar() {
  if (props.disabled || !documento.value.trim() || !mensagem.value.trim() || enviando.value) return
  enviando.value = true
  try {
    const base = props.alvo === 'grupo' ? '/auth/grupo-vendedor/autorizacao' : '/auth/vendedor/autorizacao'
    const r = await api.post(`${base}/${props.autorizacaoId}/pedir-documento`, {
      documento: documento.value.trim(), mensagem: mensagem.value.trim(),
    })
    const d = await r.json().catch(() => ({}))
    if (!r.ok) { message.error(d?.error ?? 'Não foi possível enviar o pedido'); return }
    message.success(props.alvo === 'grupo' ? 'Pedido enviado. O grupo foi avisado e a solicitação fica esperando o documento.' : 'Pedido enviado. A pessoa foi avisada e a solicitação fica esperando o documento.')
    aberto.value = false
    documento.value = ''
    mensagem.value = ''
    emit('pedido')
  } catch { message.error('Erro de conexão') } finally { enviando.value = false }
}
</script>

<style scoped>
.pedir-doc { display: contents; }
.pedir-doc-form { width: 100%; min-width: 0; display: flex; flex-direction: column; gap: 12px; margin-top: 8px; text-align: left; }
.pedir-doc-campo { display: flex; flex-direction: column; gap: 4px; font-size: 0.85rem; }
</style>
