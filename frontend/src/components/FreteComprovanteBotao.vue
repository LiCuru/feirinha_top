<template>
  <!--
    Recibo da postagem nos Correios — o botão de anexar. Vive em três lugares:
    o confirm da fila de Nossas entregas, o confirm do workflow de Vendas
    (etapa "Entregue" no método correios) e o card do Histórico de entregas
    (quem esqueceu de anexar na hora). O upload acontece no ato da escolha e
    já fica preso ao pedido (POST /auth/compras/:id/frete-comprovante/arquivo,
    bucket privado); confirmar a entrega depois não precisa levar id nenhum.
    Um por pedido no frete — escolher outro substitui; no reembolso cada envio
    é uma linha nova do histórico (o anterior fica visível). No Correios a baixa EXIGE o
    recibo (o servidor recusa sem), por isso os confirms seguram o botão de
    confirmar até ele estar no pedido — desta sessão ou de antes (`jaAnexado`).
    Com `tipo="reembolso"` o mesmo botão anexa o COMPROVANTE DO REEMBOLSO
    (Pix devolvido por fora, modo manual) — outro endpoint, mesma mecânica.
  -->
  <div class="fc-bloco">
    <!-- Reembolso: identificador Pix (E2E) opcional, informado ANTES de
         escolher o arquivo — vai junto no mesmo envio. O comprador confere
         este código no extrato dele; o servidor só valida formato e reuso. -->
    <n-input
      v-if="tipo === 'reembolso'"
      v-model:value="e2eId"
      size="small"
      :maxlength="32"
      placeholder="Identificador Pix (E2E) — opcional"
      :disabled="disabled || uploading"
      class="fc-e2e"
    />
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
      📎 {{ anexado || jaAnexado ? rotuloTrocar : rotulo }}
    </n-button>
    <span v-if="anexado" class="fc-ok">✓ {{ anexado }}</span>
    <span v-else-if="jaAnexado" class="fc-ok">✓ Comprovante já anexado a este pedido</span>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { useMessage } from 'naive-ui'
import { enviarComprovanteFreteArquivo, enviarComprovanteReembolsoArquivo, ehTimeout } from '../utils/comprovante'
import { confirmarArquivo } from '../utils/confirmarArquivo'

export interface FreteComprovante { imagem_url: string; enviado_em: string; is_pdf: boolean; e2e_id?: string | null; por?: { id: string; nome?: string | null; username_slug?: string | null } | null }

const props = withDefaults(defineProps<{
  compraId: string
  disabled?: boolean
  /** Qual comprovante: recibo da postagem (frete) ou prova do reembolso. */
  tipo?: 'frete' | 'reembolso'
  rotulo?: string
  /** O pedido já tem um recibo (de uma sessão anterior): o botão vira "trocar". */
  jaAnexado?: boolean
}>(), { disabled: false, tipo: 'frete', rotulo: undefined, jaAnexado: false })

const emit = defineEmits<{
  (e: 'anexado', comprovante: FreteComprovante): void
  (e: 'update:uploading', v: boolean): void
}>()

const message = useMessage()
const uploading = ref(false)
/** E2E do Pix (só tipo reembolso); normalizado no servidor. */
const e2eId = ref('')
/** Nome do arquivo anexado NESTA sessão — o feedback de "foi". */
const anexado = ref<string | null>(null)
const inputId = computed(() => `${props.tipo}-comprovante-${props.compraId}`)
const nomeDoc = computed(() => props.tipo === 'reembolso' ? 'comprovante do reembolso' : 'comprovante dos Correios')
const rotulo = computed(() => props.rotulo ?? `Anexar ${nomeDoc.value}`)
// Reembolso é histórico (o anterior fica): "enviar outro", não "trocar".
const rotuloTrocar = computed(() => props.tipo === 'reembolso' ? `Enviar outro ${nomeDoc.value}` : `Trocar o ${nomeDoc.value}`)

async function onPick(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  if (!(await confirmarArquivo(file, { titulo: `Enviar este ${nomeDoc.value}?` }))) { input.value = ''; return }
  uploading.value = true
  emit('update:uploading', true)
  try {
    const r = props.tipo === 'reembolso'
      ? await enviarComprovanteReembolsoArquivo(props.compraId, file, e2eId.value)
      : await enviarComprovanteFreteArquivo(props.compraId, file)
    const data = await r.json().catch(() => ({}))
    if (!r.ok) { message.error(data?.error ?? 'Não foi possível enviar o comprovante'); return }
    anexado.value = file.name
    emit('anexado', data as FreteComprovante)
    message.success(props.tipo === 'reembolso' ? 'Comprovante do reembolso anexado — o comprador foi avisado' : 'Comprovante dos Correios anexado')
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
.fc-e2e { flex-basis: 100%; }
.fc-ok { font-size: 12px; opacity: 0.8; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
</style>
