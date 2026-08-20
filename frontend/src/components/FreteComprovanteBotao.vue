<template>
  <!--
    Recibo da postagem nos Correios — o botão de anexar. Vive em três lugares:
    o confirm da fila de Nossas entregas, o confirm do workflow de Vendas
    (etapa "Entregue" no método correios) e o card do Histórico de entregas
    (quem esqueceu de anexar na hora). O upload acontece no ato da escolha e
    já fica preso ao pedido (POST /auth/compras/:id/frete-comprovante/arquivo,
    bucket privado); confirmar a entrega depois não precisa levar id nenhum.
    Um por pedido — escolher outro substitui. No Correios a baixa EXIGE o
    recibo (o servidor recusa sem), por isso os confirms seguram o botão de
    confirmar até ele estar no pedido — desta sessão ou de antes (`jaAnexado`).
  -->
  <div class="fc-bloco">
    <input
      :id="inputId"
      type="file"
      accept="image/*,application/pdf"
      style="display: none"
      :disabled="disabled || uploading"
      @change="onPick"
    />
    <n-button
      size="small"
      tertiary
      tag="label"
      :for="inputId"
      :loading="uploading"
      :disabled="disabled || uploading"
    >
      📎 {{ anexado || jaAnexado ? 'Trocar o comprovante dos Correios' : rotulo }}
    </n-button>
    <span v-if="anexado" class="fc-ok">✓ {{ anexado }}</span>
    <span v-else-if="jaAnexado" class="fc-ok">✓ Comprovante já anexado a este pedido</span>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { useMessage } from 'naive-ui'
import { enviarComprovanteFreteArquivo, ehTimeout } from '../utils/comprovante'

export interface FreteComprovante { imagem_url: string; enviado_em: string; is_pdf: boolean }

const props = withDefaults(defineProps<{
  compraId: string
  disabled?: boolean
  rotulo?: string
  /** O pedido já tem um recibo (de uma sessão anterior): o botão vira "trocar". */
  jaAnexado?: boolean
}>(), { disabled: false, rotulo: 'Anexar comprovante dos Correios', jaAnexado: false })

const emit = defineEmits<{
  (e: 'anexado', comprovante: FreteComprovante): void
  (e: 'update:uploading', v: boolean): void
}>()

const message = useMessage()
const uploading = ref(false)
/** Nome do arquivo anexado NESTA sessão — o feedback de "foi". */
const anexado = ref<string | null>(null)
const inputId = computed(() => `frete-comprovante-${props.compraId}`)

async function onPick(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  uploading.value = true
  emit('update:uploading', true)
  try {
    const r = await enviarComprovanteFreteArquivo(props.compraId, file)
    const data = await r.json().catch(() => ({}))
    if (!r.ok) { message.error(data?.error ?? 'Não foi possível enviar o comprovante'); return }
    anexado.value = file.name
    emit('anexado', data as FreteComprovante)
    message.success('Comprovante dos Correios anexado')
  } catch (err) {
    message.error(ehTimeout(err) ? 'O envio demorou demais — tente de novo' : 'Erro ao enviar o comprovante')
  } finally {
    uploading.value = false
    emit('update:uploading', false)
    input.value = ''
  }
}
</script>

<style scoped>
.fc-bloco { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.fc-ok { font-size: 12px; opacity: 0.8; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
</style>
