<template>
  <section class="situacao" :class="{ 'com-formulario': comFormulario }" :data-test="teste">
    <div class="resumo">
      <DocumentTextOutline v-if="pediuDocumento" aria-hidden="true" />
      <TimeOutline v-else aria-hidden="true" />
      <div v-if="pediuDocumento">
        <h3>{{ pedido.documento_pedido }}</h3>
        <span>{{ comFormulario ? 'Documento solicitado' : venda }}</span>
      </div>
      <div v-else>
        <h3>{{ comFormulario ? 'Pedido em análise' : venda }}</h3>
        <span>Na fila da moderação</span>
      </div>
    </div>

    <template v-if="pediuDocumento">
      <div v-if="pedido.documento_pedido_mensagem" class="mensagem">
        <strong>Mensagem da moderação</strong>
        <p :data-test="teste + '-mensagem'">{{ pedido.documento_pedido_mensagem }}</p>
      </div>
      <template v-if="podeEnviar">
        <p>Anexe até {{ MAX_FOTOS_DOCUMENTO }} arquivos (fotos nítidas ou PDFs). Após o envio, a moderação retoma a análise do pedido.</p>
        <input ref="arquivo" type="file" accept="image/*,application/pdf" multiple hidden :data-test="teste + '-arquivo'" @change="escolher" />
        <n-button class="acao" type="primary" block size="large" :loading="enviando" :disabled="enviando" :data-test="teste + '-enviar'" @click="arquivo?.click()">
          <template #icon><AttachOutline aria-hidden="true" /></template>
          Escolher fotos ou PDF
        </n-button>
      </template>
      <p v-else>Quem administra o grupo envia o documento.</p>
    </template>

    <template v-else>
      <p>
        {{ grupo ? 'Vocês receberão' : 'Você receberá' }} um aviso quando sair o resultado.
        <template v-if="comFormulario"> Enquanto isso, dá para completar os dados abaixo.</template>
      </p>
      <slot>
        <n-button v-if="!comFormulario" class="acao" type="primary" block size="large" :data-test="teste + '-ok'" @click="emit('fechar')">Entendi</n-button>
      </slot>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { AttachOutline, DocumentTextOutline, TimeOutline } from '@vicons/ionicons5'
import { MAX_FOTOS_DOCUMENTO } from '../utils/enviarDocumentoPedido'
import { NOME_DA_FEIRINHA } from '../utils/nomeDaFeirinha'

const props = defineProps<{
  pedido: { status: string; documento_pedido?: string | null; documento_pedido_mensagem?: string | null }
  grupo?: boolean
  grupoNome?: string | null
  comFormulario: boolean
  podeEnviar: boolean
  enviando: boolean
}>()
const emit = defineEmits<{
  escolher: [files: File[], accept: string]
  fechar: []
}>()
const pediuDocumento = computed(() => props.pedido.status === 'aguardando_documento')
const venda = computed(() => props.grupo
  ? `Venda pelo grupo ${props.grupoNome ?? ''}`.trim()
  : `Venda na ${NOME_DA_FEIRINHA}`)
const teste = computed(() => {
  if (pediuDocumento.value) return props.grupo ? 'grupo-doc-pedido' : 'doc-pedido'
  return props.grupo ? 'grupo-pendente' : 'onboarding-ja-pediu'
})

const arquivo = ref<HTMLInputElement | null>(null)
function escolher(event: Event) {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  input.value = ''
  if (files.length) emit('escolher', files, input.accept)
}
</script>

<style scoped lang="sass">
.situacao
  display: grid
  gap: 16px
  padding-top: 16px
  text-align: left
  overflow-wrap: anywhere
  color: #c3cad0
  font-size: .91rem
  line-height: 1.5
  &.com-formulario
    padding-bottom: 20px
    margin-bottom: 20px
    border-bottom: 1px solid var(--janela-borda)
  p
    margin: 0

.resumo
  display: flex
  align-items: center
  gap: 12px
  svg
    flex: none
    width: 46px
    height: 46px
    padding: 10px
    border-radius: 10px
    color: var(--janela-destaque)
    background: color-mix(in srgb, currentColor 10%, transparent)
  h3
    margin: 0
    text-wrap: balance
    font-size: 1.1rem
    font-weight: 600
    line-height: 1.3
    color: #edf1ef

.mensagem
  padding: 12px 14px
  border-left: 3px solid var(--janela-destaque)
  border-radius: 0 7px 7px 0
  background: var(--janela-rodape)
  color: #edf1ef
  strong
    display: block
    margin-bottom: 4px
    color: var(--janela-destaque)
    font-size: .84rem
  p
    white-space: pre-wrap

.acao
  height: auto
  min-height: 44px
  padding: 10px
  white-space: normal
  line-height: 1.25
  font-weight: 600
</style>
