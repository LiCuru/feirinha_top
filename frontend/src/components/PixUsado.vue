<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { useMessage } from 'naive-ui'
import { api } from '../utils/api'

// O Pix que foi usado num pagamento, para auditoria: o código copia-e-cola e
// o QR Code exatamente como foram gerados na hora. Fica FECHADO — é registro
// para consultar depois, não ação —, e só busca a imagem quando a pessoa abre.
// Usado acima do comprovante: repasses do grupo (as duas faces) e pedidos
// (compras e vendas).
const props = defineProps<{
  /** O copia-e-cola (BR Code) guardado no banco. Sem ele o bloco não aparece. */
  codigo: string | null | undefined
  /** Caminho do proxy autenticado que devolve o PNG do QR (arquivado ou regenerado do código). */
  arquivoUrl?: string | null
  /** QR já pronto no payload (data-URI) — usado se não houver proxy ou se ele falhar. */
  qrDataUri?: string | null
  /** Centraliza, para combinar com o comprovante aberto logo abaixo. */
  centralizado?: boolean
}>()

const message = useMessage()
const aberto = ref(false)
const carregando = ref(false)
const qrSrc = ref<string | null>(null)
const semImagem = ref(false)
let objectUrl: string | null = null

async function carregarQr() {
  if (qrSrc.value || carregando.value) return
  carregando.value = true
  semImagem.value = false
  try {
    if (props.arquivoUrl) {
      const resp = await api.get(props.arquivoUrl)
      if (resp.ok) {
        objectUrl = URL.createObjectURL(await resp.blob())
        qrSrc.value = objectUrl
        return
      }
    }
    if (props.qrDataUri) qrSrc.value = props.qrDataUri
    else semImagem.value = true
  } catch {
    if (props.qrDataUri) qrSrc.value = props.qrDataUri
    else semImagem.value = true
  } finally { carregando.value = false }
}

function alternar() {
  aberto.value = !aberto.value
  if (aberto.value) void carregarQr()
}

async function copiar() {
  try { await navigator.clipboard.writeText(props.codigo ?? ''); message.success('Código copiado') }
  catch { message.error('Não foi possível copiar') }
}

onBeforeUnmount(() => { if (objectUrl) URL.revokeObjectURL(objectUrl) })
</script>

<template>
  <div v-if="codigo" class="pix-usado" :class="{ 'pix-usado-centro': centralizado }" data-test="pix-usado">
    <n-button text type="info" size="small" class="pix-usado-botao" data-test="pix-usado-abrir" :aria-expanded="aberto" @click="alternar">
      {{ aberto ? '▾' : '▸' }} Código Pix e QR Code usados neste pagamento
    </n-button>
    <div v-if="aberto" class="pix-usado-corpo" data-test="pix-usado-corpo">
      <n-spin v-if="carregando" size="small" />
      <img v-else-if="qrSrc" :src="qrSrc" class="pix-usado-qr" alt="QR Code Pix usado neste pagamento" data-test="pix-usado-qr" />
      <div v-else-if="semImagem" class="pix-usado-nota">Não foi possível carregar a imagem do QR Code; o código abaixo é o mesmo Pix.</div>
      <n-input :value="codigo" type="textarea" readonly :autosize="{ minRows: 2, maxRows: 4 }" class="pix-usado-codigo" data-test="pix-usado-codigo" />
      <n-button size="small" tertiary @click="copiar">Copiar código</n-button>
      <div class="pix-usado-nota">Registro do Pix gerado na hora do pagamento, guardado para conferência.</div>
    </div>
  </div>
</template>

<style scoped>
.pix-usado { margin: 6px 0; }
.pix-usado-centro { text-align: center; }
.pix-usado-corpo { display: flex; flex-direction: column; gap: 6px; margin-top: 6px; align-items: flex-start; }
.pix-usado-centro .pix-usado-corpo { align-items: center; }
.pix-usado-qr { width: 200px; max-width: 60vw; border-radius: 8px; background: #fff; padding: 6px; }
.pix-usado-codigo { width: 100%; max-width: 420px; font-family: monospace; font-size: 0.75rem; }
.pix-usado-nota { font-size: 0.75rem; opacity: 0.7; }
</style>
