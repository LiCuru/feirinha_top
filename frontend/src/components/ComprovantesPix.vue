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
  /** Ausente em foto recém-anexada a um gasto (a data só vem na próxima carga). */
  enviado_em?: string | null
  is_pdf?: boolean
  conferido?: boolean
  /** Repasses: o produtor recusou este comprovante (errado/ilegível).
   *  Pix do comprador (D37): o vendedor marcou "não confere". */
  rejeitado_em?: string | null
  motivo?: string | null
  nota?: string | null
  /** Identificador Pix (E2E) informado por quem pagou — o outro lado procura no extrato. */
  e2e_id?: string | null
  /** Repasses: herdado de um lote que este substituiu (pagamento anterior, contestado). */
  herdado_de?: string | null
  herdado_pago_em?: string | null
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
  /**
   * Nome de cada item na linha numerada do modo aberto ("Documento 1"). Sem
   * a prop continua "Comprovante N", como sempre foi, seja qual for o `rotulo`.
   */
  rotuloItem?: string
  /** Carimbos com data E hora ("dd/mm/yyyy às HH:mm") — Meus repasses mostra assim. */
  comHora?: boolean
  /**
   * Título centralizado acima da lista, no modo aberto — diz QUAL comprovante
   * é este quando há mais de um tipo no mesmo card (compra × reembolso). O
   * modo com dropdown já tem o título do próprio collapse.
   */
  titulo?: string
  /**
   * Sem a linha "Estado:" nem a etiqueta sobre a imagem. O recibo da postagem
   * nos Correios não passa por conferência/recusa — mostrar "aguardando
   * confirmação" nele seria mentira; só a data do envio importa.
   */
  semEstado?: boolean
  /**
   * Sem "aguardando confirmação" no comprovante ainda não recusado. Nos
   * repasses do grupo o comprovante anexado já vale como pago (2026-11-10):
   * ninguém está esperando confirmação. Recusado/conferido seguem aparecendo.
   */
  semConfirmacao?: boolean
  /**
   * Modo aberto no desenho de lista dos cards de pedido ("Itens do pedido"):
   * cada comprovante vira uma linha — "Comprovante N" em cima, a data do envio
   * à esquerda e o estado à direita — com a imagem logo abaixo. Minhas compras
   * usa assim (2026-11-23); sem a prop, valem as linhas rótulo/valor.
   */
  emLista?: boolean
  /**
   * As urls são públicas (foto comum do app, não documento bancário atrás do
   * proxy autenticado): vão direto no <img>, sem baixar via api. O
   * comprovante de gasto usou isto de 04/12 a 12/12/2026; hoje mora no cofre
   * e vem como caminho /auth. Um endereço http antigo é tratado como público
   * mesmo sem esta prop.
   */
  publico?: boolean
}>()

function formatData(s?: string | null): string {
  if (!s) return ''
  const d = new Date(s)
  const data = d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })
  if (!props.comHora) return data
  return `${data} às ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
}
const nome = computed(() => props.rotulo ?? 'Comprovante')
const nomeDoItem = computed(() => props.rotuloItem ?? 'Comprovante')
// Cabeçalho do collapse (modo com dropdown). Nome distinto da prop `titulo`:
// no <script setup> um binding local com o mesmo nome esconde a prop no
// template, e o título do modo aberto saía "📎 Comprovante enviado dd/mm".
const tituloCollapse = computed(() =>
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
/** Número do comprovante na história deste repasse: 1 = o primeiro enviado (a lista do servidor vem do mais novo para o mais velho). */
function numeroDe(i: number): number {
  return props.comprovantes.length - i
}

/**
 * Estado do comprovante em texto, para a linha "Estado:" do modo aberto — a
 * mesma leitura que as etiquetas fazem: conferido na baixa, anexado depois da
 * confirmação, inválido (com a data da recusa) ou em avaliação.
 */
function estadoDe(cp: ComprovanteItem, i: number): string | null {
  if (i === idxConferido.value) return 'conferido na baixa'
  if (cp.rejeitado_em) return `inválido em ${formatData(cp.rejeitado_em)}`
  if (props.pago && !cp.conferido) return 'após a confirmação'
  if (i === idxEmAvaliacao.value && !props.pago && !props.semConfirmacao) return 'aguardando confirmação'
  return null
}

// url resolvida por índice: data-URI passa direto; caminho /auth vira blob.
const resolvidas = ref<Record<number, string | null>>({})
// Documentos da moderação chegam sem `is_pdf`: quem diz é o próprio arquivo.
const pdfPeloArquivo = ref<Record<number, boolean>>({})
let objectUrls: string[] = []
let geracao = 0

async function resolver() {
  const g = ++geracao
  objectUrls.forEach((u) => URL.revokeObjectURL(u))
  objectUrls = []
  resolvidas.value = {}
  pdfPeloArquivo.value = {}
  await Promise.all(props.comprovantes.map(async (cp, i) => {
    const url = cp.imagem_url
    if (!url) return
    // Endereço completo (http) é foto pública antiga; só o caminho /auth passa pelo proxy.
    if (props.publico || url.startsWith('data:') || /^https?:/i.test(url)) {
      if (g === geracao) resolvidas.value[i] = url
      return
    }
    try {
      const resp = await api.get(url)
      if (!resp.ok) throw new Error(String(resp.status))
      const blob = await resp.blob()
      const obj = URL.createObjectURL(blob)
      if (g === geracao) { objectUrls.push(obj); pdfPeloArquivo.value[i] = blob.type === 'application/pdf'; resolvidas.value[i] = obj }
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
    <!-- Sem dropdown não há cabeçalho do collapse: o comprovante fala por si,
         e cada item já diz a data do envio — salvo o `titulo` opcional,
         centralizado, que nomeia o tipo (compra × reembolso). Os dois caminhos
         compartilham o mesmo `v-for` — o container é que muda (div solto ou
         collapse). -->
    <div v-if="semDropdown && props.titulo" class="cp-titulo" data-test="cp-titulo">{{ props.titulo }}</div>
    <component :is="semDropdown ? 'div' : NCollapse">
      <component
        :is="semDropdown ? 'div' : NCollapseItem"
        v-bind="semDropdown ? {} : { title: tituloCollapse, name: 'comprovantes' }"
      >
      <div
        v-for="{ cp, i } in lista"
        :key="`${cp.enviado_em}-${i}`"
        class="cp-item"
        :class="{ 'cp-rejeitado': !!cp.rejeitado_em }"
      >
        <!-- Modo aberto (Meus repasses): data do envio e estado nas mesmas
             linhas rótulo/valor do cabeçalho do card. -->
        <div v-if="semDropdown && emLista" class="cp-linha" data-test="cp-linha">
          <span class="cp-linha-nome" data-test="cp-numero">{{ nomeDoItem }} {{ numeroDe(i) }}</span>
          <span class="cp-linha-det">
            <template v-if="cp.enviado_em">enviado em {{ formatData(cp.enviado_em) }}</template><template v-if="cp.herdado_de"> · pagamento anterior<template v-if="cp.herdado_pago_em"> de {{ formatData(cp.herdado_pago_em) }}</template></template>
          </span>
          <span v-if="!semEstado && estadoDe(cp, i)" class="cp-linha-estado" data-test="cp-linha-estado">{{ estadoDe(cp, i) }}</span>
        </div>
        <dl v-else-if="semDropdown" class="cp-dados">
          <div class="cp-dado cp-numero" data-test="cp-numero">
            <dt>{{ nomeDoItem }} {{ numeroDe(i) }}</dt>
          </div>
          <div class="cp-dado">
            <dt>Data do envio:</dt>
            <dd>{{ formatData(cp.enviado_em) }}</dd>
          </div>
          <div v-if="!semEstado && estadoDe(cp, i)" class="cp-dado">
            <dt>Estado:</dt>
            <dd>{{ estadoDe(cp, i) }}</dd>
          </div>
          <div v-if="cp.herdado_de" class="cp-dado" data-test="cp-herdado">
            <dt>Origem:</dt>
            <dd>pagamento anterior<template v-if="cp.herdado_pago_em"> de {{ formatData(cp.herdado_pago_em) }}</template></dd>
          </div>
        </dl>
        <div v-else class="cp-meta">
          <strong data-test="cp-numero">{{ nomeDoItem }} {{ numeroDe(i) }}</strong> · {{ formatData(cp.enviado_em) }}
          <n-tag v-if="cp.herdado_de" size="tiny" round data-test="cp-herdado">pagamento anterior</n-tag>
          <n-tag v-if="i === idxConferido" size="tiny" type="success" round>conferido na baixa</n-tag>
          <n-tag v-else-if="pago && !cp.conferido && !cp.rejeitado_em" size="tiny" round>após a confirmação</n-tag>
          <n-tag v-else-if="cp.rejeitado_em" size="tiny" type="error" round>não confere</n-tag>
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
          <n-tag v-if="semDropdown && !semEstado && cp.rejeitado_em" size="small" type="error" round class="cp-tag-estado">
            inválido em {{ formatData(cp.rejeitado_em) }}
          </n-tag>
          <n-tag
            v-else-if="semDropdown && !semEstado && !semConfirmacao && i === idxEmAvaliacao && !pago"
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
          <n-button
            v-else-if="pdfPeloArquivo[i] && resolvidas[i]"
            size="small"
            tag="a"
            :href="resolvidas[i] ?? undefined"
            target="_blank"
            rel="noopener"
            data-test="cp-abrir-pdf"
          >
            📄 Abrir {{ nomeDoItem.toLowerCase() }} (PDF)
          </n-button>
          <!-- Toque na imagem abre o comprovante em tela cheia no lightbox do
               app (FotoLightbox, via data-lightbox): fecha no botão voltar do
               celular, como as outras fotos. -->
          <img
            v-else-if="!cp.is_pdf && resolvidas[i]"
            :src="resolvidas[i] ?? undefined"
            :alt="rotulo ?? 'Comprovante do Pix'"
            class="cp-img"
            title="Toque para ampliar"
            data-lightbox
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
.cp-img { max-width: 100%; border-radius: 6px; display: block; margin: 0 auto; cursor: zoom-in; }
/* "Comprovante N": título do item, um degrau acima das linhas de dados. */
.cp-numero { margin-bottom: 2px; }
.cp-numero dt { font-size: 0.95rem; }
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
/* Título do bloco no modo aberto: centrado, em negrito, um degrau acima dos
   itens ("Comprovante 1", "Comprovante 2"). */
/* 35px de respiro acima do título: cada bloco de comprovante (pagamento,
   reembolso) começa descolado do que vem antes no card. */
.cp-titulo { text-align: center; font-weight: 700; font-size: 0.95rem; margin: 35px 0 8px; }

/* Modo aberto (sem dropdown): colado ao título "Comprovante desse repasse"
   logo acima (o ar vem do título); 20px abaixo para descolar dos botões de
   confirmar/recusar, que decidem sobre ele. */
.cp-aberto { margin: 0 0 20px; }

/* Linhas rótulo/valor do modo aberto — o mesmo desenho do cabeçalho do card em
   Meus repasses (`.repasse-dado`): à esquerda, afastadas 8px da borda, rótulo
   em negrito e valor em peso normal. */
.cp-dados { margin: 0 0 6px 8px; padding: 0; text-align: left; display: flex; flex-direction: column; gap: 3px; }
.cp-dado { display: flex; align-items: baseline; gap: 6px; font-size: 0.9rem; line-height: 1.35; }
.cp-dado dt { font-weight: 700; margin: 0; }
.cp-dado dd { margin: 0; font-weight: 400; }

/* Modo lista (`emLista`): as mesmas medidas de `.batch-item` do Mercado — nome
   na linha de cima, detalhe cinza à esquerda e o estado encostado à direita. */
.cp-linha {
  display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 8px;
  margin: 0 0 8px; text-align: left;
  font-size: 0.85rem; color: rgba(255, 255, 255, 0.82);
}
.cp-linha-nome { flex: 0 0 100%; font-weight: 500; overflow-wrap: anywhere; }
.cp-linha-det { color: rgba(255, 255, 255, 0.6); font-size: 0.8rem; }
.cp-linha-estado { margin-left: auto; }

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
