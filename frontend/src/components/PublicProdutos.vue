<script setup lang="ts">
// Logged-out storefront shown on the login screen's "Feirinha" tab. Renders the
// SAME ProdutoCard the logged-in Mercado shelf and public profiles use (single
// source of truth), so the card here matches the logged Feirinha: seller header
// with grupo credit, photo/provenance carousel, pack-labelled price, entrega
// selo, reviews. O stepper do card põe o produto no carrinho de visitante
// (utils/carrinhoVisitante.ts) e "Ir para o carrinho" abre a prévia — a
// pessoa só entra na hora de concluir a compra.
import { ref, computed, onMounted, nextTick } from 'vue'
import { darkTheme } from 'naive-ui'
import { useRouter } from 'vue-router'
import API_BASE from '../environment/environment'
import ProdutoCard from './ProdutoCard.vue'
import CartaoFederado, { type ItemFederado } from './CartaoFederado.vue'
import LocalizacaoComprador from './LocalizacaoComprador.vue'
import FiltroEtiquetas, { type EtiquetaDaFeira } from './FiltroEtiquetas.vue'
import { useLocalizacaoComprador } from '../stores/LocalizacaoCompradorStore'
import { useVoltarAoTopoDoFeed } from '../utils/voltarAoTopoDoFeed'

interface UserRef { id: string; username_slug: string | null; nome: string | null; avatar_url: string | null }
interface Img { id: string; imagem_url: string | null; principal: boolean }
interface Variante {
  id: string; unidade: string | null; quantidade_por_unidade: number | null;
  rotulo: string | null; preco: number | null; disponivel: number; ativo: boolean;
}
interface GrupoRef { id: string; nome: string | null; username_slug: string | null }
interface AtividadeRef { id: string; tipo: 'producao'; subtipo?: string | null; data?: string | null; imagem_url?: string | null }
interface PublicProduto {
  id: string
  /** Federação (D116): presente só nos anúncios de outra feirinha. */
  federado?: ItemFederado['federado']
  titulo: string | null
  descricao: string | null
  preco: number | null
  preco_min: number | null
  unidade: string | null
  quantidade_disponivel: number
  imagens: Img[]
  variantes: Variante[]
  vendedor: UserRef | null
  grupo_vendedor?: GrupoRef | null
  avaliacao_media: number | null
  avaliacao_count: number
  enviavel_correios?: boolean | null
  entrega_correios_disponivel?: boolean | null
  entrega_local_disponivel?: boolean | null
  entrega_retirada_disponivel?: boolean | null
  entrega_local_confirmada?: boolean | null
  atividade_ids?: string[]
  atividades?: AtividadeRef[]
}

// Feed rolado: o Voltar do celular sobe ao topo (filtros e etiquetas) antes de sair.
useVoltarAoTopoDoFeed(() => true)
const router = useRouter()
const produtos = ref<PublicProduto[]>([])
const loading = ref(true)
const erro = ref(false)
// Quantos anúncios o backend escondeu por não chegarem na cidade pinada —
// muda a mensagem da lista vazia ("nenhum vendedor atende X ainda").
const produtosOcultos = ref(0)
// Páginas (2026-12-06): a API entrega 24 anúncios por vez. Sem isto a vitrine
// deslogada mostrava só os 24 primeiros, e com os anúncios de outras
// feirinhas na mesma lista os demais ficavam sem ter como ser vistos. Mesmo
// paginador do Mercado logado.
const PAGE_SIZE = 24
const page = ref(1)
const produtosTotal = ref(0)
const totalPaginas = computed(() => Math.max(1, Math.ceil(produtosTotal.value / PAGE_SIZE)))
function mudarPagina(delta: number) {
  page.value = Math.min(Math.max(1, page.value + delta), totalPaginas.value)
  void carregar().then(() => window.scrollTo({ top: 0 }))
  document.getElementById('app-scroll')?.scrollTo({ top: 0 })
}
// Filtro por etiqueta (2026-11-19): os botões vêm do próprio feed.
const etiquetas = ref<EtiquetaDaFeira[]>([])
const etiqueta = ref<string | null>(null)
function filtrarPorEtiqueta(chave: string | null) {
  etiqueta.value = chave
  page.value = 1
  void carregar()
}
// Toque na etiqueta do card (2026-11-28): o card já perguntou; aqui só filtra
// e sobe ao topo, onde o botão da etiqueta aparece marcado. A chave é a mesma
// da API: espaços normalizados, minúsculas.
function filtrarPelaEtiquetaDoCard(nome: string) {
  filtrarPorEtiqueta(nome.trim().replace(/\s+/g, ' ').toLowerCase())
  window.scrollTo({ top: 0, behavior: 'smooth' })
}
// Mesma regra do Mercado logado: entrega e retirada dependem da região que o
// vendedor atende, então sem a cidade do comprador a vitrine não tem o que
// prometer. O pin fica no localStorage e vale também depois do login.
const localizacao = useLocalizacaoComprador()

// ── Voltar para o card de origem ─────────────────────────────────────────────
// Mesmo padrão do Mercado logado: abrir proveniência/perfil é troca de rota e
// este componente remonta na volta — a lista voltava ao topo. Guarda o produto
// de origem (sessionStorage: sobrevive ao teardown) e rola de volta até ele.
const VOLTAR_KEY = 'feirinha-publica:voltarParaProduto'
type ProvKind = 'producao'
interface VoltarAlvo { id: string; kind?: ProvKind; page?: number }
function lembrar(produtoId: string, kind?: ProvKind) {
  try { sessionStorage.setItem(VOLTAR_KEY, JSON.stringify({ id: produtoId, kind, page: page.value })) } catch { /* sem storage — só não restaura */ }
}
// Lido (e consumido) no SETUP, antes dos cards montarem: o slide inicial do
// carrossel é um default-index, então o alvo precisa existir quando o card
// renderiza — não dá para escolhê-lo depois.
const voltarAlvo: VoltarAlvo | null = (() => {
  try {
    const raw = sessionStorage.getItem(VOLTAR_KEY)
    if (!raw) return null
    sessionStorage.removeItem(VOLTAR_KEY)
    return JSON.parse(raw) as VoltarAlvo
  } catch { return null }
})()
// O card de origem pode estar numa página adiante: reabre nela.
if (voltarAlvo?.page && voltarAlvo.page > 1) page.value = Math.floor(voltarAlvo.page)

/**
 * Slide inicial do card na volta: no card de origem, o slide de proveniência
 * que foi tocado (fotos primeiro, depois a atividade vinculada — a mesma
 * ordem do ProdutoCard). Nos demais cards, a primeira foto.
 */
function slideInicialDe(p: PublicProduto): number {
  if (!voltarAlvo || voltarAlvo.id !== p.id || !voltarAlvo.kind) return 0
  // N:N: o slide é o da atividade tocada (mesma ordem do ProdutoCard: fotos, depois cada vínculo).
  const idx = (p.atividades ?? []).filter((a) => !!a.imagem_url).findIndex((a) => a.tipo === voltarAlvo!.kind)
  if (idx < 0) return 0
  return (p.imagens?.length ?? 0) + idx
}

// A lista carrega async e as fotos reflowam o layout ao decodificar, então
// espera o card existir em vez de assumir o primeiro paint; desiste em silêncio
// se ele não voltar (anúncio removido, por exemplo).
async function restaurar(): Promise<void> {
  if (!voltarAlvo) return
  for (let tentativa = 0; tentativa < 20; tentativa++) {
    await nextTick()
    const el = document.querySelector(`[data-produto-id="${CSS.escape(voltarAlvo.id)}"]`)
    if (el) {
      // `auto`, não `smooth`: é restauração, não gesto.
      el.scrollIntoView({ block: 'center', behavior: 'auto' })
      return
    }
    await new Promise((r) => setTimeout(r, 100))
  }
}

/** Título do card → página pública do anúncio (/produto/:id). */
function verProdutoPublico(id: string) {
  lembrar(id)
  router.push({ name: 'produto', params: { id } })
}
function verVendedor(u: UserRef | null, produtoId: string) {
  if (!u?.username_slug) return
  lembrar(produtoId)
  router.push({ name: 'user-profile', params: { slug: u.username_slug } })
}
function verGrupo(g: GrupoRef | null, produtoId: string) {
  if (!g?.username_slug) return
  lembrar(produtoId)
  router.push({ name: 'grupo-publico', params: { slug: g.username_slug } })
}
// Provenance detail pages are public for `public` records (everything
// linked to a listing is promoted on link), so the tap opens the record
// directly — same visual as the logged-in area, read-only.
function verProvenancia(payload: { kind: ProvKind; id: string }, produtoId: string) {
  lembrar(produtoId, payload.kind)
  // Uma rota para os três tipos — /atividades/:id é pública (o vínculo promove a atividade).
  router.push(`/atividades/${payload.id}`)
}

async function carregar() {
  // Sem pin a vitrine não busca nada — o template mostra só o convite.
  if (!localizacao.temPin) { produtos.value = []; produtosOcultos.value = 0; etiquetas.value = []; loading.value = false; return }
  loading.value = true
  erro.value = false
  try {
    // Mesmos parâmetros de cidade do Mercado logado; o endpoint público já os
    // lê e decide, por anúncio, se entrega local / retirada valem para lá.
    const params = new URLSearchParams()
    localizacao.aplicarParams(params)
    if (etiqueta.value) params.set('etiqueta', etiqueta.value)
    params.set('page', String(page.value))
    params.set('page_size', String(PAGE_SIZE))
    const r = await fetch(`${API_BASE}/produtos?${params.toString()}`)
    if (!r.ok) { erro.value = true; return }
    const d = await r.json()
    produtos.value = (d.items ?? d ?? []) as PublicProduto[]
    produtosOcultos.value = Number(d.ocultos_fora_da_area ?? 0)
    produtosTotal.value = Number(d.total ?? produtos.value.length)
    // A página pedida deixou de existir (anúncios saíram): volta para a última.
    if (produtos.value.length === 0 && page.value > 1) { page.value = Math.min(page.value - 1, totalPaginas.value); void carregar(); return }
    etiquetas.value = Array.isArray(d.etiquetas) ? d.etiquetas : []
    if (etiqueta.value && typeof d.etiqueta_chave === 'string') etiqueta.value = d.etiqueta_chave
    // A etiqueta escolhida deixou de existir nesta cidade (trocou o pin, o
    // anúncio esgotou): volta para "Todas" em vez de mostrar um feed vazio.
    if (etiqueta.value && !etiquetas.value.some((e) => e.chave === etiqueta.value)) { etiqueta.value = null; void carregar(); return }
    void restaurar()
  } catch { erro.value = true } finally { loading.value = false }
}

onMounted(carregar)
</script>

<template>
  <n-config-provider :theme="darkTheme">
    <div class="storefront">
      <!-- Cidade do comprador: o mesmo convite / chip do Mercado logado. Sem
           pin só ele aparece; com pin, a grade filtrada pela cidade. -->
      <LocalizacaoComprador @mudou="carregar" />
      <template v-if="localizacao.temPin">
      <FiltroEtiquetas :etiquetas="etiquetas" :model-value="etiqueta" @update:model-value="filtrarPorEtiqueta" />
      <n-spin v-if="loading" />
      <n-empty
        v-else-if="erro || produtos.length === 0"
        :description="erro
          ? 'Não foi possível carregar os produtos'
          : produtosOcultos > 0
            ? `Nenhum vendedor atende ${localizacao.rotulo} ainda`
            : 'Nenhum produto disponível no momento'"
      />
      <div v-else class="grid">
        <!-- Federação (D116): anúncios de outras feirinhas na mesma lista e
             ordem; o cartão leva à feirinha de origem. -->
        <template v-for="p in produtos" :key="p.id">
        <CartaoFederado
          v-if="p.federado"
          :data-produto-id="p.id"
          :item="(p as unknown as ItemFederado)"
          etiquetas-filtram
          @filtrar-etiqueta="filtrarPelaEtiquetaDoCard"
        />
        <ProdutoCard
          v-else
          :data-produto-id="p.id"
          :produto="p"
          :initial-slide="slideInicialDe(p)"
          show-compartilhar
          compartilhar-pagina
          etiquetas-filtram
          @filtrar-etiqueta="filtrarPelaEtiquetaDoCard"
          @ver-produto="verProdutoPublico"
          @ver-provenancia="(payload) => verProvenancia(payload, p.id)"
          @go-vendedor="(u) => verVendedor(u, p.id)"
          @go-grupo="(g) => verGrupo(g, p.id)"
        />
        </template>
      </div>
      <div v-if="!loading && produtosTotal > PAGE_SIZE" class="pager" data-test="vitrine-pager">
        <n-button size="small" :disabled="page <= 1" @click="mudarPagina(-1)">Anterior</n-button>
        <span class="pager-info">{{ page }} / {{ totalPaginas }}</span>
        <n-button size="small" :disabled="page >= totalPaginas" @click="mudarPagina(1)">Próxima</n-button>
      </div>
      <p v-if="!loading && produtos.length > 0 && produtosOcultos > 0" class="fora-da-area">
        {{ produtosOcultos }} {{ produtosOcultos === 1 ? 'anúncio oculto' : 'anúncios ocultos' }} —
        não chegam em {{ localizacao.rotulo }}.
      </p>
      </template>
    </div>
  </n-config-provider>
</template>

<style scoped lang="sass">
$tablet: 640px

// Same width as Mercado's shelf container so the cards read at the size the
// logged Feirinha shows them.
.storefront
  width: 100%
  max-width: 45rem
  // The grid used to sit below an intro hint line — keep its breathing room
  // from the sticky tab strip now that the hint is gone.
  margin: 12px auto 0

// Match Mercado's grid exactly: two products per line, one per line on mobile.
// Mesma nota do Mercado: quantos anúncios ficaram fora por não chegarem na cidade.
.fora-da-area
  margin: 14px 0 0
  text-align: center
  font-size: 0.82rem
  color: rgba(255, 255, 255, 0.55)

.pager
  display: flex
  align-items: center
  justify-content: center
  gap: 14px
  margin-top: 14px
.pager-info
  font-size: 0.85rem
  color: rgba(255, 255, 255, 0.6)

.grid
  display: grid
  grid-template-columns: repeat(2, 1fr)
  gap: 12px
  @media (max-width: $tablet)
    grid-template-columns: 1fr
</style>
