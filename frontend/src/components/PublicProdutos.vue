<script setup lang="ts">
// Logged-out storefront shown on the login screen's "Feirinha" tab. Renders the
// SAME ProdutoCard the logged-in Mercado shelf and public profiles use (single
// source of truth), so the card here matches the logged Feirinha: seller header
// with grupo credit, photo/provenance carousel, pack-labelled price, entrega
// selo, reviews. The card's own cart/denúncia affordances already guard for
// logged-out visitors with a "Faça login" message; the footer CTA keeps the
// explicit path in — Login turns `comprar` into a post-login redirect to the
// product's dedicated page.
import { ref, onMounted, nextTick } from 'vue'
import { darkTheme, useMessage } from 'naive-ui'
import { useRouter } from 'vue-router'
import API_BASE from '../environment/environment'
import ProdutoCard from './ProdutoCard.vue'

interface UserRef { id: string; username_slug: string | null; nome: string | null; avatar_url: string | null }
interface Img { id: string; imagem_url: string | null; principal: boolean }
interface Variante {
  id: string; unidade: string | null; quantidade_por_unidade: number | null;
  rotulo: string | null; preco: number | null; disponivel: number; ativo: boolean;
}
interface GrupoRef { id: string; nome: string | null; username_slug: string | null }
interface ProvenanciaRef { id: string; especie_nome?: string | null; imagem_url?: string | null }
interface PublicProduto {
  id: string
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
  plantio?: ProvenanciaRef | null
  colheita?: ProvenanciaRef | null
  processamento?: ProvenanciaRef | null
}

const emit = defineEmits<{ comprar: [id: string] }>()
const router = useRouter()
const message = useMessage()
const produtos = ref<PublicProduto[]>([])
const loading = ref(true)
const erro = ref(false)

// ── Voltar para o card de origem ─────────────────────────────────────────────
// Mesmo padrão do Mercado logado: abrir proveniência/perfil é troca de rota e
// este componente remonta na volta — a lista voltava ao topo. Guarda o produto
// de origem (sessionStorage: sobrevive ao teardown) e rola de volta até ele.
const VOLTAR_KEY = 'feirinha-publica:voltarParaProduto'
type ProvKind = 'plantio' | 'colheita' | 'processamento'
interface VoltarAlvo { id: string; kind?: ProvKind }
function lembrar(produtoId: string, kind?: ProvKind) {
  try { sessionStorage.setItem(VOLTAR_KEY, JSON.stringify({ id: produtoId, kind })) } catch { /* sem storage — só não restaura */ }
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

/**
 * Slide inicial do card na volta: no card de origem, o slide de proveniência
 * que foi tocado (fotos primeiro, depois plantio/colheita/processamento — a
 * mesma ordem do ProdutoCard). Nos demais cards, a primeira foto.
 */
function slideInicialDe(p: PublicProduto): number {
  if (!voltarAlvo || voltarAlvo.id !== p.id || !voltarAlvo.kind) return 0
  const provKinds: ProvKind[] = []
  if (p.plantio) provKinds.push('plantio')
  if (p.colheita) provKinds.push('colheita')
  if (p.processamento) provKinds.push('processamento')
  const idx = provKinds.indexOf(voltarAlvo.kind)
  return idx === -1 ? 0 : (p.imagens?.length ?? 0) + idx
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

function comprar(produtoId: string) {
  lembrar(produtoId)
  emit('comprar', produtoId)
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
// Chat requires an account — same message the logged-out public profile shows.
function conversar() { message.info('Faça login para mandar mensagem') }
// Provenance detail pages are public for super_public records (everything
// linked to a listing is promoted on link), so the tap opens the record
// directly — same visual as the logged-in area, read-only.
function verProvenancia(payload: { kind: ProvKind; id: string }, produtoId: string) {
  lembrar(produtoId, payload.kind)
  if (payload.kind === 'plantio') router.push({ name: 'plantio-detail', params: { plantioId: payload.id } })
  else if (payload.kind === 'colheita') router.push({ name: 'colheita-detail', params: { colheitaId: payload.id } })
  else router.push({ name: 'processamento-detail', params: { processamentoId: payload.id } })
}

onMounted(async () => {
  try {
    const r = await fetch(`${API_BASE}/produtos`)
    if (!r.ok) { erro.value = true; return }
    const d = await r.json()
    produtos.value = (d.items ?? d ?? []) as PublicProduto[]
    void restaurar()
  } catch { erro.value = true } finally { loading.value = false }
})
</script>

<template>
  <n-config-provider :theme="darkTheme">
    <div class="storefront">
      <p class="storefront-hint">Veja o que a feirinha tem. Entre ou cadastre-se para comprar.</p>
      <n-spin v-if="loading" />
      <n-empty v-else-if="erro || produtos.length === 0" description="Nenhum produto disponível no momento" />
      <div v-else class="grid">
        <ProdutoCard
          v-for="p in produtos"
          :key="p.id"
          :data-produto-id="p.id"
          :produto="p"
          :initial-slide="slideInicialDe(p)"
          @ver-produto="comprar"
          @ver-provenancia="(payload) => verProvenancia(payload, p.id)"
          @go-vendedor="(u) => verVendedor(u, p.id)"
          @go-grupo="(g) => verGrupo(g, p.id)"
          @conversar="conversar"
        >
          <template #footer>
            <n-button size="small" type="primary" block class="cta-entrar" @click="comprar(p.id)">
              Entrar para comprar
            </n-button>
          </template>
        </ProdutoCard>
      </div>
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
  margin: 0 auto

.storefront-hint
  text-align: center
  color: rgba(255, 255, 255, 0.75)
  margin: 8px 0 16px

// Match Mercado's grid exactly: two products per line, one per line on mobile.
.grid
  display: grid
  grid-template-columns: repeat(2, 1fr)
  gap: 12px
  @media (max-width: $tablet)
    grid-template-columns: 1fr

.cta-entrar
  margin-top: 10px
</style>
