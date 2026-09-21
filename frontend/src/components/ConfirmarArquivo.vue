<!--
  Modal único de "é este arquivo mesmo?" — ver utils/confirmarArquivo.ts.
  Montado uma vez no App; tudo acontece no navegador (o arquivo só sobe depois
  do "confirmar").
-->
<template>
  <n-modal
    :show="confirmacaoAberta"
    preset="card"
    style="width: 92vw; max-width: 480px;"
    :title="opcoesDaConfirmacao.titulo ?? 'Enviar este arquivo?'"
    :mask-closable="false"
    @update:show="(v: boolean) => { if (!v) responderConfirmacao(false) }"
  >
    <div v-if="arquivo" class="ca-preview">
      <img v-if="ehImagem && previewUrl" :src="previewUrl" alt="Arquivo escolhido" />
      <template v-else-if="ehPdf">
        <canvas v-show="pdfPreviewOk" ref="pdfCanvas" class="ca-canvas" />
        <div v-if="!pdfPreviewOk" class="ca-cartao">📄 {{ arquivo.name }}</div>
        <a v-if="previewUrl" class="ca-abrir" :href="previewUrl" target="_blank" rel="noopener">abrir o PDF</a>
      </template>
      <div v-else class="ca-cartao">📄 {{ arquivo.name }}</div>
      <p class="ca-nome">{{ arquivo.name }} · {{ tamanho }}</p>
    </div>
    <template #footer>
      <n-space justify="end">
        <n-button @click="responderConfirmacao(false)">Escolher outro</n-button>
        <n-button type="primary" @click="responderConfirmacao(true)">
          {{ opcoesDaConfirmacao.confirmar ?? 'É este, enviar' }}
        </n-button>
      </n-space>
    </template>
  </n-modal>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { NModal, NButton, NSpace } from 'naive-ui'
import { arquivoEmConfirmacao as arquivo, opcoesDaConfirmacao, confirmacaoAberta, responderConfirmacao } from '../utils/confirmarArquivo'

const previewUrl = ref<string | null>(null)
const pdfCanvas = ref<HTMLCanvasElement | null>(null)
const pdfPreviewOk = ref(false)

const ehImagem = computed(() => arquivo.value?.type.startsWith('image/') ?? false)
const ehPdf = computed(() => arquivo.value?.type === 'application/pdf')
const tamanho = computed(() => {
  const b = arquivo.value?.size ?? 0
  return b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`
})

/** Primeira página do PDF num canvas — mesma técnica (e mesmo motivo: o Chrome
 *  do Android não renderiza PDF em frame) da tela de comprovante compartilhado. */
async function renderizarPdf(file: File) {
  try {
    const pdfjs = await import('pdfjs-dist')
    const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default
    const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise
    const page = await pdf.getPage(1)
    const base = page.getViewport({ scale: 1 })
    const vp = page.getViewport({ scale: Math.min(2, 440 / base.width) })
    await nextTick()
    const canvas = pdfCanvas.value
    // Trocaram o arquivo enquanto o pdf.js carregava: este render já não vale.
    if (!canvas || arquivo.value !== file) return
    canvas.width = vp.width
    canvas.height = vp.height
    await page.render({ canvas, canvasContext: canvas.getContext('2d')!, viewport: vp }).promise
    pdfPreviewOk.value = true
  } catch {
    pdfPreviewOk.value = false
  }
}

watch(arquivo, (file) => {
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value)
  previewUrl.value = null
  pdfPreviewOk.value = false
  if (!file) return
  if (ehImagem.value || ehPdf.value) previewUrl.value = URL.createObjectURL(file)
  if (ehPdf.value) void renderizarPdf(file)
})
</script>

<style scoped>
.ca-preview { display: flex; flex-direction: column; align-items: center; gap: 8px; }
.ca-preview img, .ca-canvas { max-width: 100%; max-height: 60vh; object-fit: contain; border-radius: 6px; }
.ca-cartao { padding: 24px 12px; border: 1px dashed rgba(255, 255, 255, 0.25); border-radius: 8px; width: 100%; text-align: center; word-break: break-all; }
.ca-abrir { font-size: 0.85rem; }
.ca-nome { margin: 0; font-size: 12px; opacity: 0.75; word-break: break-all; text-align: center; }
</style>
