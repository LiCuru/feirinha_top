<script setup lang="ts">
// Destino do SHARE TARGET: o comprador paga no app do banco, toca em
// "compartilhar comprovante" e escolhe a Feirinha na share sheet — o mesmo
// gesto de mandar para o WhatsApp. O service worker recebe o POST multipart,
// estaciona o arquivo no Cache API e redireciona para cá; esta página lê o
// arquivo, pergunta DE QUAL pedido é o comprovante (os pendentes do modo
// manual) e sobe pelo endpoint normal de anexo.
//
// Só Android/Chrome oferece web share target; no iOS o caminho continua sendo
// anexar pelo modal "Pagar com PIX". Visitas diretas (sem arquivo) mostram o
// estado vazio com a explicação de como usar.
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useMessage } from 'naive-ui'
import { api } from '../utils/api'
import { enviarComprovanteArquivo, ehTimeout } from '../utils/comprovante'

const SHARE_CACHE = 'comprovante-compartilhado'
const SHARE_KEY = '/comprovante-compartilhado/arquivo'

interface PedidoCandidato {
  id: string
  total: number
  criado_em: string
  vendedor?: { nome?: string | null; username_slug?: string | null } | null
  grupo_vendedor?: { nome?: string | null } | null
  pix?: { status?: string | null; comprovante?: unknown; split?: { modo?: string | null } | null } | null
  status: string
}

const router = useRouter()
const message = useMessage()

const arquivo = ref<File | null>(null)
const previewUrl = ref<string | null>(null)
const pdfCanvas = ref<HTMLCanvasElement | null>(null)
const pdfPreviewOk = ref(false)
const pedidos = ref<PedidoCandidato[]>([])
const carregando = ref(true)
const enviandoPara = ref<string | null>(null)

/**
 * O arquivo estacionado pelo service worker. NÃO é removido na leitura: um
 * reload, um desvio pelo login ou um crash no meio do caminho não podem
 * perder o comprovante — a limpeza acontece só depois do anexo dar certo
 * (e um novo compartilhamento sempre sobrescreve o anterior).
 */
async function lerArquivoCompartilhado(): Promise<File | null> {
  if (!('caches' in window)) return null
  try {
    const cache = await caches.open(SHARE_CACHE)
    const res = await cache.match(SHARE_KEY)
    if (!res) return null
    const blob = await res.blob()
    const nome = decodeURIComponent(res.headers.get('x-nome') ?? 'comprovante')
    return new File([blob], nome, { type: blob.type })
  } catch {
    return null
  }
}

async function limparArquivoCompartilhado(): Promise<void> {
  try {
    const cache = await caches.open(SHARE_CACHE)
    await cache.delete(SHARE_KEY)
  } catch { /* melhor um arquivo velho no cache do que quebrar o fluxo */ }
}

function nomeVendedor(c: PedidoCandidato): string {
  return c.grupo_vendedor?.nome ?? c.vendedor?.nome ?? c.vendedor?.username_slug ?? 'Vendedor'
}
function brl(v: number): string {
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}
function dataCurta(s: string): string {
  return s ? new Date(s).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : ''
}

/**
 * Primeira página do PDF num canvas (pdf.js, importado sob demanda — só quem
 * compartilha PDF paga o download do módulo). Canvas em vez de <iframe>
 * porque o Chrome do Android — o público do share target — não renderiza PDF
 * embutido em frame; falhou = cai no cartão com nome + link para abrir.
 */
async function renderizarPdf(file: File) {
  try {
    const pdfjs = await import('pdfjs-dist')
    const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default
    const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise
    const page = await pdf.getPage(1)
    const base = page.getViewport({ scale: 1 })
    const vp = page.getViewport({ scale: Math.min(2, 440 / base.width) })
    const canvas = pdfCanvas.value
    if (!canvas) return
    canvas.width = vp.width
    canvas.height = vp.height
    await page.render({ canvas, canvasContext: canvas.getContext('2d')!, viewport: vp }).promise
    pdfPreviewOk.value = true
  } catch {
    pdfPreviewOk.value = false
  }
}

onMounted(async () => {
  try {
    arquivo.value = await lerArquivoCompartilhado()
    if (arquivo.value && arquivo.value.type.startsWith('image/')) {
      previewUrl.value = URL.createObjectURL(arquivo.value)
    } else if (arquivo.value && arquivo.value.type === 'application/pdf') {
      previewUrl.value = URL.createObjectURL(arquivo.value)
      void renderizarPdf(arquivo.value)
    }
    // Candidatos: pedidos manuais aguardando pagamento — os únicos que aceitam
    // comprovante (o servidor recusa os demais de qualquer forma).
    const r = await api.get('/auth/compras/minhas')
    const todas: PedidoCandidato[] = r.ok ? await r.json() : []
    pedidos.value = todas.filter(
      (c) =>
        c.status === 'pending' &&
        c.pix?.status !== 'paid' &&
        (c.pix?.split?.modo == null || c.pix.split.modo === 'manual'),
    )
  } finally {
    carregando.value = false
  }
})

async function anexarNo(c: PedidoCandidato) {
  if (!arquivo.value || enviandoPara.value) return
  enviandoPara.value = c.id
  try {
    const res = await enviarComprovanteArquivo(c.id, arquivo.value)
    const body = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(body?.error ?? 'Falha ao enviar o comprovante')
      return
    }
    message.success('Comprovante anexado — aguardando a confirmação do vendedor')
    await limparArquivoCompartilhado()
    // Cai em Minhas Compras já com ESTE pedido aberto (deep link ?compra=).
    // `notificacoes=1`: a compra terminou aqui, então o Mercado oferece o
    // modal "Ative as notificações" (só com a permissão ainda por decidir).
    await router.push({ name: 'mercado', query: { compra: c.id, notificacoes: '1' } })
  } catch (err) {
    message.error(ehTimeout(err)
      ? 'O envio demorou demais e foi cancelado — verifique a conexão e tente de novo.'
      : 'Erro ao enviar o comprovante')
  } finally {
    enviandoPara.value = null
  }
}
</script>

<template>
  <div class="compartilhado">
    <h2>📎 Comprovante recebido</h2>
    <n-spin v-if="carregando" />
    <template v-else-if="arquivo">
      <div class="preview">
        <img v-if="arquivo.type.startsWith('image/') && previewUrl" :src="previewUrl" alt="Comprovante compartilhado" />
        <template v-else-if="arquivo.type === 'application/pdf'">
          <canvas v-show="pdfPreviewOk" ref="pdfCanvas" class="preview-canvas" />
          <div v-if="!pdfPreviewOk" class="preview-pdf">📄 {{ arquivo.name }}</div>
          <a v-if="previewUrl" class="preview-abrir" :href="previewUrl" target="_blank" rel="noopener">abrir o PDF</a>
        </template>
        <div v-else class="preview-pdf">📄 {{ arquivo.name }}</div>
      </div>

      <template v-if="pedidos.length > 0">
        <p class="pergunta">De qual pedido é este comprovante?</p>
        <n-button
          v-for="c in pedidos"
          :key="c.id"
          block
          type="primary"
          ghost
          style="margin-bottom: 8px;"
          :loading="enviandoPara === c.id"
          :disabled="enviandoPara !== null"
          @click="anexarNo(c)"
        >
          {{ nomeVendedor(c) }} — {{ brl(c.total) }} · {{ dataCurta(c.criado_em) }}
        </n-button>
      </template>
      <n-empty v-else description="Nenhum pedido aguardando pagamento — o comprovante não tem onde ser anexado." style="margin-top: 24px;">
        <template #extra>
          <n-button @click="router.push({ name: 'mercado', query: { aba: 'compras' } })">Ver minhas compras</n-button>
        </template>
      </n-empty>
    </template>
    <n-empty v-else description="Nenhum comprovante compartilhado." style="margin-top: 24px;">
      <template #extra>
        <div class="dica">
          Depois de pagar no app do banco, toque em <strong>compartilhar
          comprovante</strong> e escolha a <strong>Feirinha</strong> — o
          comprovante chega direto aqui. (Requer o app instalado, no Android.)
        </div>
        <n-button style="margin-top: 12px;" @click="router.push({ name: 'mercado', query: { aba: 'compras' } })">Ver minhas compras</n-button>
      </template>
    </n-empty>
  </div>
</template>

<style scoped>
/* Branco explícito: a rota não herda o texto claro do tema escuro (mesmo
   ajuste do DivisaoPagamento) — sem isto títulos e textos saem pretos. */
.compartilhado { max-width: 480px; margin: 0 auto; padding: 16px; color: #fff; }
.compartilhado h2 { font-size: 1.1rem; margin-bottom: 12px; }
.preview { margin-bottom: 16px; }
.preview img { max-width: 100%; max-height: 320px; border-radius: 8px; display: block; margin: 0 auto; }
.preview-pdf { padding: 16px; border: 1px dashed rgba(128, 128, 128, 0.4); border-radius: 8px; text-align: center; }
.preview-canvas { max-width: 100%; border-radius: 8px; display: block; margin: 0 auto; background: #fff; }
.preview-abrir { display: block; text-align: center; margin-top: 6px; font-size: 0.85rem; color: #63e2b7; }
.pergunta { font-weight: 600; margin-bottom: 10px; }
.dica { max-width: 320px; opacity: 0.85; font-size: 0.85rem; }
</style>
