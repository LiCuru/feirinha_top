<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { NCollapse, NCollapseItem } from 'naive-ui'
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
  /** Repasses: o produtor recusou este comprovante (errado/ilegível).
   *  Pix do comprador (D37): o vendedor marcou "não confere". */
  rejeitado_em?: string | null
  motivo?: string | null
  nota?: string | null
  /** Identificador Pix (E2E) informado por quem pagou — o outro lado procura no extrato. */
  e2e_id?: string | null
}
const MOTIVO_ROTULO: Record<string, string> = {
  valor_diferente: 'valor diferente',
  favorecido_errado: 'favorecido errado',
  nao_esta_no_extrato: 'não está no extrato',
  ilegivel: 'ilegível',
  outro: 'outro',
}
function motivoTexto(cp: ComprovanteItem): string {
  const m = cp.motivo ? MOTIVO_ROTULO[cp.motivo] ?? cp.motivo : ''
  return [m, cp.nota].filter(Boolean).join(' — ')
}
const props = defineProps<{
  comprovantes: ComprovanteItem[]
  pago: boolean
  /**
   * Mostra os comprovantes já abertos, sem o dropdown. Em Meus repasses o
   * comprovante é a prova que a pessoa precisa olhar ANTES de confirmar que o
   * dinheiro caiu — esconder atrás de um toque a mais convida a confirmar sem
   * ver. Nas telas de pedido ele segue recolhido (é anexo, não decisão).
   */
  semDropdown?: boolean
  /** Centraliza o comprovante (imagem, título e metadados). */
  centralizado?: boolean
  /**
   * O que este comprovante é, no título e no alt — por padrão o Pix. O
   * Histórico de entregas reaproveita o componente para o recibo da postagem
   * nos Correios (mesmo proxy privado, mesma leitura imagem × PDF).
   */
  rotulo?: string
}>()

function formatData(s: string): string {
  return s ? new Date(s).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }) : ''
}
const nome = computed(() => props.rotulo ?? 'Comprovante')
const titulo = computed(() =>
  props.comprovantes.length === 1
    ? `📎 ${nome.value} enviado ${formatData(props.comprovantes[0]?.enviado_em ?? '')}`
    : `📎 ${nome.value}s (${props.comprovantes.length})`,
)
/** O comprovante que respaldou a baixa: o mais recente entre os conferidos. */
const idxConferido = computed(() => props.comprovantes.findIndex((c) => c.conferido))
/**
 * O que está em avaliação: o mais recente ainda não recusado (a lista vem do
 * servidor do mais novo para o mais velho). Recusar um faz o próximo enviado
 * assumir esse lugar — os recusados ficam abaixo, como histórico.
 */
const idxEmAvaliacao = computed(() => props.comprovantes.findIndex((c) => !c.rejeitado_em))

/**
 * Ordem de exibição. No modo aberto a lista é invertida (o servidor manda do
 * mais novo para o mais velho): o histórico recusado fica em cima e o que está
 * em avaliação por último — encostado nos botões de confirmar/recusar, que são
 * exatamente a decisão sobre ele. Cada item leva o índice ORIGINAL junto,
 * porque é por ele que as urls resolvidas e as tags são endereçadas.
 */
const lista = computed(() => {
  const itens = props.comprovantes.map((cp, i) => ({ cp, i }))
  return props.semDropdown ? itens.reverse() : itens
})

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
  <div
    v-if="comprovantes.length > 0"
    class="cp-raiz"
    :class="{ 'cp-centro': centralizado, 'cp-aberto': semDropdown }"
    @click.stop
  >
    <!-- Sem dropdown não há cabeçalho: o comprovante fala por si, e cada item
         já diz a data do envio. Os dois caminhos compartilham o mesmo `v-for`
         — o container é que muda (div solto ou collapse). -->
    <component :is="semDropdown ? 'div' : NCollapse">
      <component
        :is="semDropdown ? 'div' : NCollapseItem"
        v-bind="semDropdown ? {} : { title: titulo, name: 'comprovantes' }"
      >
      <div
        v-for="{ cp, i } in lista"
        :key="`${cp.enviado_em}-${i}`"
        class="cp-item"
        :class="{ 'cp-rejeitado': !!cp.rejeitado_em }"
      >
        <div class="cp-meta">
          {{ semDropdown ? `Data do envio ${formatData(cp.enviado_em)}` : formatData(cp.enviado_em) }}
          <n-tag v-if="i === idxConferido" size="tiny" type="success" round>conferido na baixa</n-tag>
          <n-tag v-else-if="pago && !cp.conferido && !cp.rejeitado_em" size="tiny" round>após a confirmação</n-tag>
          <n-tag v-else-if="!semDropdown && cp.rejeitado_em" size="tiny" type="error" round>não confere</n-tag>
        </div>
        <!-- Recusa (D37): motivo objetivo, sem acusação — fica no histórico. -->
        <div v-if="cp.rejeitado_em && motivoTexto(cp)" class="cp-meta cp-motivo">
          Recusado {{ formatData(cp.rejeitado_em) }}: {{ motivoTexto(cp) }}
        </div>
        <div v-if="cp.e2e_id" class="cp-meta cp-e2e">
          Identificador Pix: <code>{{ cp.e2e_id }}</code>
        </div>
        <!-- O wrapper encolhe até o tamanho do comprovante (inline-block), para
             a etiqueta de estado pousar no canto da IMAGEM e não da coluna. -->
        <div class="cp-midia">
          <n-tag v-if="semDropdown && cp.rejeitado_em" size="small" type="error" round class="cp-tag-estado">
            inválido em {{ formatData(cp.rejeitado_em) }}
          </n-tag>
          <n-tag
            v-else-if="semDropdown && i === idxEmAvaliacao && !pago"
            size="small"
            type="warning"
            round
            class="cp-tag-estado"
          >
            aguardando confirmação
          </n-tag>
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
            :alt="rotulo ?? 'Comprovante do Pix'"
            class="cp-img"
          />
          <span v-else-if="cp.imagem_url && resolvidas[i] === undefined" class="cp-meta">Carregando…</span>
          <span v-else class="cp-meta">{{ nome }} indisponível</span>
        </div>
      </div>
      </component>
    </component>
  </div>
</template>

<style scoped>
.cp-item { margin-bottom: 12px; }
.cp-item:last-child { margin-bottom: 0; }
.cp-meta { font-size: 12px; opacity: 0.75; margin-bottom: 4px; display: flex; align-items: center; gap: 6px; }
.cp-img { max-width: 100%; border-radius: 6px; display: block; margin: 0 auto; }
.cp-motivo { opacity: 0.9; color: #c0392b; }
.cp-e2e code { font-size: 11px; word-break: break-all; }

/* Moldura do comprovante — é ela que a etiqueta de estado ancora pelo canto
   superior direito. Largura DEFINIDA de propósito: com `inline-block` a caixa
   encolhe para caber no conteúdo, e aí o `max-width: 100%` da imagem resolve
   contra uma largura que ainda não existe — as duas colapsam para zero e o
   comprovante some. Com 100% (limitado no modo aberto) a conta fecha. */
.cp-midia { position: relative; display: block; width: 100%; }
.cp-tag-estado {
  position: absolute;
  top: 6px;
  right: 6px;
  z-index: 1;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.45);
}

/* Recusado continua visível (é histórico: prova do que o grupo mandou e do que
   foi recusado), mas apagado e menor, para o que está em avaliação ficar na
   frente. O que encolhe é a MOLDURA, senão a etiqueta descolaria da imagem. */
.cp-rejeitado { opacity: 0.5; }
.cp-rejeitado .cp-img { filter: grayscale(1); }
.cp-aberto .cp-rejeitado .cp-midia { max-width: 180px; }

.cp-raiz { margin: 6px 0; }

/* Modo aberto (sem dropdown): o comprovante ganha ar em volta — 40px acima
   para separá-lo do bloco de vendas, 20px abaixo para descolar dos botões de
   confirmar/recusar, que decidem sobre ele. */
.cp-aberto { margin: 40px 0 20px; }

/* Centralizado: imagem, título e metadados no eixo da coluna. */
.cp-centro { text-align: center; }
.cp-centro .cp-meta { justify-content: center; }

/* No modo aberto a data fica numa linha e a tag de estado logo abaixo dela,
   coladas em cima do comprovante — a etiqueta pertence à imagem, não à data. */
.cp-aberto .cp-meta { flex-direction: column; gap: 4px; }
/* Um teto para o comprovante não ocupar a tela inteira; a moldura fica com a
   largura da imagem, que é onde a etiqueta se ancora. */
.cp-aberto .cp-midia { max-width: 320px; margin: 0 auto; }
.cp-centro .cp-img { display: block; margin-left: auto; margin-right: auto; }
</style>
