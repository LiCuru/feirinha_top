<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { api } from '../utils/api'

// Histórico APPEND-ONLY dos comprovantes do Pix manual — comprador e vendedor
// veem a mesma lista, mais recente primeiro (ordem do servidor). Depois da
// baixa o servidor marca com `conferido` tudo o que já existia na hora da
// confirmação: o mais recente desses é o que respaldou a baixa e ganha a tag
// verde; anexos posteriores (ex.: o comprovante oficial do banco depois de
// uma confirmação via print) aparecem datados como "após a confirmação".
//
// `imagem_url` não é mais uma URL pública: comprovante é documento bancário e
// o servidor manda o caminho de um proxy AUTENTICADO (/auth/...). Um <img src>
// puro não carrega Authorization, então cada arquivo é baixado via api (blob)
// e vira um object URL local. Data-URIs (seed) continuam diretos.
interface ComprovanteItem {
  imagem_url: string | null
  enviado_em: string
  is_pdf?: boolean
  conferido?: boolean
}
const props = defineProps<{ comprovantes: ComprovanteItem[]; pago: boolean }>()

function formatData(s: string): string {
  return s ? new Date(s).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }) : ''
}
const titulo = computed(() =>
  props.comprovantes.length === 1
    ? `📎 Comprovante enviado ${formatData(props.comprovantes[0].enviado_em)}`
    : `📎 Comprovantes (${props.comprovantes.length})`,
)
/** O comprovante que respaldou a baixa: o mais recente entre os conferidos. */
const idxConferido = computed(() => props.comprovantes.findIndex((c) => c.conferido))

// url resolvida por índice: data-URI passa direto; caminho /auth vira blob.
const resolvidas = ref<Record<number, string | null>>({})
let objectUrls: string[] = []
let geracao = 0

async function resolver() {
  const g = ++geracao
  objectUrls.forEach((u) => URL.revokeObjectURL(u))
  objectUrls = []
  resolvidas.value = {}
  await Promise.all(props.comprovantes.map(async (cp, i) => {
    const url = cp.imagem_url
    if (!url) return
    if (url.startsWith('data:')) {
      if (g === geracao) resolvidas.value[i] = url
      return
    }
    try {
      const resp = await api.get(url)
      if (!resp.ok) throw new Error(String(resp.status))
      const blob = await resp.blob()
      const obj = URL.createObjectURL(blob)
      if (g === geracao) { objectUrls.push(obj); resolvidas.value[i] = obj }
      else URL.revokeObjectURL(obj)
    } catch {
      if (g === geracao) resolvidas.value[i] = null
    }
  }))
}
watch(() => props.comprovantes, resolver, { immediate: true, deep: true })
onBeforeUnmount(() => { objectUrls.forEach((u) => URL.revokeObjectURL(u)) })
</script>

<template>
  <n-collapse v-if="comprovantes.length > 0" style="margin: 6px 0;" @click.stop>
    <n-collapse-item :title="titulo" name="comprovantes">
      <div v-for="(cp, i) in comprovantes" :key="`${cp.enviado_em}-${i}`" class="cp-item">
        <div class="cp-meta">
          {{ formatData(cp.enviado_em) }}
          <n-tag v-if="i === idxConferido" size="tiny" type="success" round>conferido na baixa</n-tag>
          <n-tag v-else-if="pago && !cp.conferido" size="tiny" round>após a confirmação</n-tag>
        </div>
        <n-button
          v-if="cp.is_pdf && resolvidas[i]"
          size="small"
          tag="a"
          :href="resolvidas[i] ?? undefined"
          download="comprovante.pdf"
        >
          ⬇️ Baixar comprovante (PDF)
        </n-button>
        <img
          v-else-if="!cp.is_pdf && resolvidas[i]"
          :src="resolvidas[i] ?? undefined"
          alt="Comprovante do Pix"
          class="cp-img"
        />
        <span v-else-if="cp.imagem_url && resolvidas[i] === undefined" class="cp-meta">Carregando…</span>
        <span v-else class="cp-meta">Comprovante indisponível</span>
      </div>
    </n-collapse-item>
  </n-collapse>
</template>

<style scoped>
.cp-item { margin-bottom: 12px; }
.cp-item:last-child { margin-bottom: 0; }
.cp-meta { font-size: 12px; opacity: 0.75; margin-bottom: 4px; display: flex; align-items: center; gap: 6px; }
.cp-img { max-width: 100%; border-radius: 6px; }
</style>
