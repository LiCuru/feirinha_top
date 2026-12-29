<template>
  <!--
    Correção de CPF de quem vende (D106, 2026-11-27). Com pedido de venda em
    análise ou aprovado, o CPF não muda direto no campo: a pessoa pede aqui e
    a moderação aprova ou recusa. Para quem só compra este bloco não aparece
    (o campo continua editável). Avisa a tela de fora pelo evento `travado`.
  -->
  <div v-if="situacao?.travado" class="cpf-correcao" data-test="cpf-correcao">
    <template v-if="situacao.pendente">
      <AvisoConfiguracao data-test="cpf-correcao-pendente">
        Correção para <strong>{{ situacao.pendente.cpf_novo }}</strong> em análise desde {{ dia(situacao.pendente.created_at) }}. Vamos avisar quando terminar.
      </AvisoConfiguracao>
      <n-button size="small" :loading="enviando" data-test="cpf-correcao-desistir" @click="desistir">Desistir do pedido</n-button>
    </template>
    <template v-else>
      <AvisoConfiguracao v-if="situacao.ultima?.status === 'recusada'" tipo="alerta" tom="atencao" data-test="cpf-correcao-recusada">
        Correção de {{ dia(situacao.ultima.created_at) }} recusada. {{ situacao.ultima.motivo_recusa }}
      </AvisoConfiguracao>
      <n-button v-if="!aberto" size="small" type="info" text data-test="cpf-correcao-abrir" @click="aberto = true">
        Pedir correção do CPF
      </n-button>
      <div v-else class="cc-form">
        <p class="cc-texto" data-test="cpf-correcao-travado">A moderação vai conferir o novo CPF antes da troca.</p>
        <InputCpf
          :value="cpfNovo"
          placeholder="CPF certo — 000.000.000-00"
          :disabled="enviando"
          data-test="cpf-correcao-cpf"
          @update:value="(v: string) => { cpfNovo = v; erro = null }"
        />
        <n-input
          v-model:value="motivo"
          type="textarea"
          :autosize="{ minRows: 2, maxRows: 4 }"
          :maxlength="500"
          placeholder="O que aconteceu? Ex.: digitei um número errado (opcional)"
          :disabled="enviando"
          data-test="cpf-correcao-motivo"
        />
        <p v-if="erro" class="cc-texto cc-erro" data-test="cpf-correcao-erro">{{ erro }}</p>
        <div class="cc-acoes">
          <n-button strong size="small" type="primary" :loading="enviando" data-test="cpf-correcao-enviar" @click="enviar">Enviar pedido</n-button>
          <n-button size="small" :disabled="enviando" @click="fechar">Cancelar</n-button>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import AvisoConfiguracao from './AvisoConfiguracao.vue'
import { ref, onMounted } from 'vue'
import { useMessage } from 'naive-ui'
import { api } from '../utils/api'
import InputCpf from './InputCpf.vue'
import { isValidCpf, somenteDigitos } from '../utils/documentosFiscais'

interface Correcao { id: string; cpf_anterior: string | null; cpf_novo: string; motivo: string | null; status: string; created_at: string; decidido_em: string | null; motivo_recusa: string | null }
interface Situacao { travado: boolean; pendente: Correcao | null; ultima: Correcao | null }

const emit = defineEmits<{ (e: 'travado', v: boolean): void }>()
const message = useMessage()

const situacao = ref<Situacao | null>(null)
const aberto = ref(false)
const cpfNovo = ref('')
const motivo = ref('')
const erro = ref<string | null>(null)
const enviando = ref(false)

const dia = (iso: string) => new Date(iso).toLocaleDateString('pt-BR')

async function carregar() {
  try {
    const r = await api.get('/auth/profile/cpf-correcao')
    if (!r.ok) return
    situacao.value = await r.json()
    emit('travado', !!situacao.value?.travado)
  } catch { /* sem rede: o campo fica como estava; o servidor recusa a troca se for o caso */ }
}
onMounted(carregar)

function fechar() {
  aberto.value = false
  cpfNovo.value = ''
  motivo.value = ''
  erro.value = null
}

async function enviar() {
  const d = somenteDigitos(cpfNovo.value)
  if (!isValidCpf(d)) { erro.value = 'CPF inválido (confira os dígitos)'; return }
  enviando.value = true
  erro.value = null
  try {
    const r = await api.post('/auth/profile/cpf-correcao', { cpf: d, motivo: motivo.value.trim() || null })
    const b = await r.json().catch(() => ({}))
    if (!r.ok) { erro.value = b?.error ?? 'Não foi possível enviar o pedido'; return }
    message.success('Pedido enviado para a moderação')
    fechar()
    await carregar()
  } catch { erro.value = 'Erro de conexão' } finally { enviando.value = false }
}

async function desistir() {
  enviando.value = true
  try {
    const r = await api.delete('/auth/profile/cpf-correcao')
    if (!r.ok) { const b = await r.json().catch(() => ({})); message.error(b?.error ?? 'Não foi possível desistir do pedido'); }
    else message.success('Pedido de correção retirado')
    await carregar()
  } catch { message.error('Erro de conexão') } finally { enviando.value = false }
}

defineExpose({ carregar })
</script>

<style scoped>
.cpf-correcao { display: flex; flex-direction: column; gap: 8px; align-items: flex-start; }
.cc-texto { margin: 0; font-size: 0.85rem; color: #c1cbd1; }
.cc-erro { color: #ffa5a7; }
.cc-form { display: flex; flex-direction: column; gap: 8px; width: 100%; max-width: 360px; }
.cc-acoes { display: flex; gap: 8px; }
</style>
