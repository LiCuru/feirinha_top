<script setup lang="ts">
// Dedicated, shareable page for a single marketplace listing (/produto/:id).
// Replaces the in-grid "abrirProduto" modal so each product has its own URL
// that can be linked and shared. Reuses the existing single-product API
// (GET /auth/produtos/:id), the cart store, and the compras/PIX endpoint.
import { ref, computed, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useMessage } from 'naive-ui'
import { api } from '../utils/api'
import { useCartStore } from '../stores/CartStore'

interface UserRef { id: string; username_slug: string | null; nome: string | null; avatar_url: string | null }
interface ProdutoImg { id: string; imagem_url: string | null; principal: boolean }
interface ProdutoVariante {
  id: string; unidade: string | null; quantidade_por_unidade: number | null;
  rotulo: string | null; preco: number | null; disponivel: number; ativo: boolean;
}
interface Produto {
  id: string; titulo: string | null; descricao: string | null;
  variantes: ProdutoVariante[];
  preco_min: number | null; preco_max: number | null;
  preco: number | null; unidade: string | null; quantidade_disponivel: number;
  ativo: boolean; vendedor: UserRef | null; imagens: ProdutoImg[];
  avaliacao_media: number | null; avaliacao_count: number;
  vendedor_avaliacao_media: number | null; vendedor_avaliacao_count: number;
  // Provenance links to the plantio/colheita/processamento this seed came from.
  plantio_id: string | null; colheita_id: string | null; processamento_id: string | null;
  plantio: ProvenanciaRef | null; colheita: ProvenanciaRef | null; processamento: ProvenanciaRef | null;
}
interface ProvenanciaRef {
  id: string; especie_nome: string | null;
  data_plantio?: string | null; data_colheita?: string | null; data_processamento?: string | null
}
interface PixInfo { status: string; copia_cola: string | null; valor: number | null }
interface AvalComentario { id: string; comentario: string; autor: UserRef | null; created_at: string }
interface AvalItem { id: string; nota: number; autor: UserRef | null; comentarios: AvalComentario[] }
interface Avaliacoes { media: number | null; total: number; avaliacoes: AvalItem[] }

const route = useRoute()
const router = useRouter()
const message = useMessage()
const cartStore = useCartStore()

// Cart stepper updates only via the +/- buttons. `readonly` on the native input
// suppresses the mobile soft-keyboard (and free typing) while keeping the
// component's own `readonly` prop false so the buttons stay live.
const noKeyboardInput = { readonly: true, inputmode: 'none' } as const

const produto = ref<Produto | null>(null)
const avaliacoes = ref<Avaliacoes | null>(null)
const loading = ref(true)
const notFound = ref(false)
const variantSelId = ref<string | null>(null)
const comprando = ref(false)
const pix = ref<PixInfo | null>(null)

function formatBRL(v: number | null | undefined): string {
  return v == null ? '—' : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}
function nomeUser(u: UserRef | null): string { return u?.nome ?? u?.username_slug ?? 'usuário' }
function initials(u: UserRef | null): string {
  const name = u?.nome ?? u?.username_slug ?? ''
  if (!name) return '?'
  const parts = name.trim().split(/\s+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || '?'
}
function verVendedor(u: UserRef | null) {
  if (u?.username_slug) router.push({ name: 'user-profile', params: { slug: u.username_slug } })
}
function formatData(s: string | null | undefined): string {
  return s ? new Date(s).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }) : ''
}
function verPlantio(id: string) { router.push({ name: 'plantio-detail', params: { plantioId: id } }) }
function verColheita(id: string) { router.push({ name: 'colheita-detail', params: { colheitaId: id } }) }
function verProcessamento(id: string) { router.push({ name: 'processamento-detail', params: { processamentoId: id } }) }

const variantSel = computed<ProdutoVariante | null>(() => {
  const vs = produto.value?.variantes ?? []
  return vs.find((v) => v.id === variantSelId.value) ?? vs[0] ?? null
})
const estoque = computed(() => variantSel.value?.disponivel ?? produto.value?.quantidade_disponivel ?? 0)
const precoUnit = computed(() => variantSel.value?.preco ?? produto.value?.preco ?? 0)
// The cart stepper's value IS the selected variant's cart quantity (Mercado's
// model — +/- updates the cart live). Buy-now uses at least 1.
const cartQty = computed(() => (variantSel.value ? cartStore.quantityOf(variantSel.value.id) : 0))
const buyQty = computed(() => Math.max(1, cartQty.value))
async function setCartQty(v: number | null) {
  const p = produto.value; const variante = variantSel.value
  if (!p || !variante) return
  const anterior = cartStore.quantityOf(variante.id)
  const res = await cartStore.setQuantity(
    { id: p.id, titulo: p.titulo, vendedor: p.vendedor },
    { id: variante.id, unidade: variante.unidade, quantidade_por_unidade: variante.quantidade_por_unidade, rotulo: variante.rotulo, preco: variante.preco, disponivel: variante.disponivel },
    v,
  )
  if (!res.ok) { message.error(res.error ?? 'Não foi possível atualizar o carrinho'); return }
  if (typeof v === 'number' && Number.isFinite(v) && v > anterior) {
    message.success(`"${p.titulo ?? 'Item'}" adicionado ao carrinho`)
  }
}

async function carregar(id: string) {
  loading.value = true
  notFound.value = false
  pix.value = null
  try {
    const r = await api.get(`/auth/produtos/${id}`)
    if (!r.ok) { notFound.value = true; return }
    const p = await r.json() as Produto
    produto.value = p
    // Default to the cheapest in-stock variant (same heuristic as the old modal).
    const inStock = (p.variantes ?? []).filter((v) => v.disponivel > 0)
    const candidates = inStock.length > 0 ? inStock : (p.variantes ?? [])
    variantSelId.value = candidates.length > 0
      ? candidates.reduce((a, b) => ((a.preco ?? Infinity) <= (b.preco ?? Infinity) ? a : b)).id
      : null
    try {
      const ra = await api.get(`/auth/produtos/${id}/avaliacoes`)
      if (ra.ok) avaliacoes.value = await ra.json()
    } catch { /* reviews are best-effort */ }
  } catch { notFound.value = true } finally { loading.value = false }
}

async function comprar() {
  const v = variantSel.value
  if (!v) { message.error('Selecione uma variante'); return }
  comprando.value = true
  try {
    const r = await api.post('/auth/compras', { produto_unidade_tipo_id: v.id, quantidade: buyQty.value })
    if (r.status === 503) { message.error('Pagamento PIX não está configurado neste servidor'); return }
    if (!r.ok) { message.error('Não foi possível criar o pedido'); return }
    const compra = await r.json()
    pix.value = compra.pix ?? null
    message.success('Pedido criado! Use o PIX abaixo para pagar.')
  } catch { message.error('Erro de conexão') } finally { comprando.value = false }
}

async function copiarPix() {
  if (!pix.value?.copia_cola) return
  try { await navigator.clipboard.writeText(pix.value.copia_cola); message.success('Código PIX copiado') }
  catch { message.error('Não foi possível copiar') }
}
async function compartilhar() {
  const url = window.location.href
  try {
    if (navigator.share) { await navigator.share({ title: produto.value?.titulo ?? 'Produto', url }) }
    else { await navigator.clipboard.writeText(url); message.success('Link copiado') }
  } catch { /* user dismissed the share sheet */ }
}

onMounted(() => carregar(String(route.params.id)))
// Support client-side navigation between two product pages.
watch(() => route.params.id, (id) => { if (id) carregar(String(id)) })
</script>

<template>
  <div class="produto-page">
    <button class="voltar" @click="router.push({ name: 'mercado' })">← Voltar à feirinha</button>

    <n-spin v-if="loading" />
    <n-empty v-else-if="notFound || !produto" description="Produto não encontrado" />

    <div v-else class="produto-card">
      <!-- Seller header — mirrors the Mercado card: avatar + name, clickable to
           the seller's public profile. -->
      <div
        class="produto-seller"
        :class="{ 'is-link': !!produto.vendedor?.username_slug }"
        @click="verVendedor(produto.vendedor)"
      >
        <n-avatar
          v-if="produto.vendedor?.avatar_url"
          round :size="28" class="seller-avatar"
          :src="produto.vendedor.avatar_url" object-fit="cover"
        />
        <n-avatar v-else round :size="28" class="seller-avatar">{{ initials(produto.vendedor) }}</n-avatar>
        <span class="produto-seller-nome">{{ nomeUser(produto.vendedor) }}</span>
        <span v-if="produto.vendedor_avaliacao_count" class="seller-rating">
          ★ {{ produto.vendedor_avaliacao_media?.toFixed(1) }} ({{ produto.vendedor_avaliacao_count }})
        </span>
      </div>

      <!-- Image carousel — same component/shape as the Mercado card. -->
      <n-carousel
        v-if="produto.imagens.length > 0"
        :show-dots="produto.imagens.length > 1"
        :show-arrow="produto.imagens.length > 1"
        :autoplay="false"
        class="produto-carousel"
      >
        <div v-for="img in produto.imagens" :key="img.id" class="produto-carousel-slide">
          <img :src="img.imagem_url ?? ''" :alt="produto.titulo ?? 'Produto'" />
        </div>
      </n-carousel>
      <div v-else class="produto-carousel-empty"><span class="produto-emoji">🧺</span></div>

      <div class="produto-info">
        <div class="cabecalho">
          <div class="produto-titulo">{{ produto.titulo ?? 'Produto' }}</div>
          <n-button quaternary size="tiny" @click="compartilhar">🔗 Compartilhar</n-button>
        </div>

        <div class="produto-preco">
          <template v-if="(produto.variantes?.length ?? 0) > 1">
            <span class="produto-preco-desde">desde</span>{{ formatBRL(produto.preco_min) }}<span class="produto-unidade"> · {{ produto.variantes.length }} opções</span>
          </template>
          <template v-else>
            {{ formatBRL(produto.preco) }}<span class="produto-unidade"> / {{ produto.unidade ?? 'un' }}</span>
          </template>
        </div>

        <p v-if="produto.descricao" class="produto-descricao">{{ produto.descricao }}</p>

        <!-- Provenance — links to the plantio/colheita this seed came from. -->
        <div v-if="produto.plantio || produto.colheita || produto.processamento" class="produto-provenancia">
          <n-button v-if="produto.plantio" text size="small" class="provenancia-link" @click="verPlantio(produto.plantio.id)">
            🌱 Ver plantio{{ produto.plantio.data_plantio ? ` (${formatData(produto.plantio.data_plantio)})` : '' }}
          </n-button>
          <n-button v-if="produto.colheita" text size="small" class="provenancia-link" @click="verColheita(produto.colheita.id)">
            🧺 Ver colheita{{ produto.colheita.data_colheita ? ` (${formatData(produto.colheita.data_colheita)})` : '' }}
          </n-button>
          <n-button v-if="produto.processamento" text size="small" class="provenancia-link" @click="verProcessamento(produto.processamento.id)">
            🧪 Ver processamento{{ produto.processamento.data_processamento ? ` (${formatData(produto.processamento.data_processamento)})` : '' }}
          </n-button>
        </div>

        <div class="produto-rating-row">
          <span v-if="produto.avaliacao_count" class="produto-nota">★ {{ produto.avaliacao_media?.toFixed(1) }} ({{ produto.avaliacao_count }})</span>
          <span v-else class="produto-nota muted">Sem avaliações</span>
        </div>

        <!-- Variant picker (multi-variant) or stock line. -->
        <div v-if="(produto.variantes?.length ?? 0) > 1" class="variantes">
          <label class="campo-label">Escolha a variante</label>
          <n-radio-group v-model:value="variantSelId" size="small">
            <n-space vertical :size="6" style="width: 100%;">
              <n-radio v-for="v in produto.variantes" :key="v.id" :value="v.id" :disabled="v.disponivel < 1 || !v.ativo" style="width: 100%;">
                <span class="variante-row">
                  <span>{{ v.rotulo ?? (v.quantidade_por_unidade != null ? `${v.quantidade_por_unidade} ${v.unidade}` : v.unidade) }}</span>
                  <span>{{ formatBRL(v.preco) }}</span>
                  <span class="muted">{{ v.disponivel }} em estoque</span>
                </span>
              </n-radio>
            </n-space>
          </n-radio-group>
        </div>
        <div v-else class="estoque-linha">{{ estoque }} em estoque</div>

        <!-- Add to cart — same stepper layout as the Mercado card: the value is
             the selected variant's cart quantity, and +/- updates the cart live
             (0 removes the line). -->
        <div class="produto-acoes-inline">
          <n-input-number
            :value="cartQty"
            :min="0"
            :max="Math.max(0, estoque)"
            :disabled="estoque < 1"
            :show-button="true"
            button-placement="both"
            :input-props="noKeyboardInput"
            size="small"
            style="width: 140px;"
            @update:value="setCartQty"
          />
        </div>
        <n-button type="primary" block :loading="comprando" :disabled="estoque < 1" style="margin-top: 8px;" @click="comprar">
          Comprar com PIX · {{ formatBRL(precoUnit * buyQty) }}
        </n-button>

        <!-- PIX shown inline after a successful purchase. -->
        <div v-if="pix" class="pix-box">
          <div class="pix-titulo">Pague com PIX · {{ formatBRL(pix.valor) }}</div>
          <code class="pix-copia">{{ pix.copia_cola }}</code>
          <div class="pix-acoes">
            <n-button size="small" @click="copiarPix">Copiar código</n-button>
            <n-button size="small" tertiary @click="router.push({ name: 'mercado' })">Ver em Minhas compras</n-button>
          </div>
        </div>

        <!-- Reviews (read-only here; rating is done from Minhas compras). -->
        <div v-if="avaliacoes && avaliacoes.total > 0" class="avaliacoes">
          <h2 class="secao-titulo">Avaliações ({{ avaliacoes.total }})</h2>
          <div v-for="a in avaliacoes.avaliacoes" :key="a.id" class="aval-item">
            <div class="aval-topo">★ {{ a.nota }} · {{ nomeUser(a.autor) }}</div>
            <div v-for="com in a.comentarios" :key="com.id" class="aval-comentario">
              ↳ {{ nomeUser(com.autor) }}: {{ com.comentario }}
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped lang="sass">
.produto-page
  max-width: 480px
  margin: 0 auto
  padding: 12px 16px 48px

.voltar
  background: none
  border: none
  color: rgba(255, 255, 255, 0.7)
  cursor: pointer
  padding: 8px 0
  font-size: 0.9rem

// Card surface mirrors Mercado.vue's `.produto-card`.
.produto-card
  position: relative
  background-color: rgba(255, 255, 255, 0.04)
  border-radius: 8px
  overflow: hidden

.produto-seller
  display: flex
  align-items: center
  gap: 10px
  padding: 8px 10px
  background-color: rgba(255, 255, 255, 0.03)
  &.is-link
    cursor: pointer
    &:hover
      background-color: rgba(255, 255, 255, 0.06)

.produto-seller-nome
  font-size: 0.85rem
  color: rgba(255, 255, 255, 0.82)
  font-weight: 500
  white-space: nowrap
  overflow: hidden
  text-overflow: ellipsis

.seller-rating
  font-size: 0.78rem
  color: rgba(255, 255, 255, 0.5)
  margin-left: auto
  white-space: nowrap

// :deep reaches n-carousel's internals so slides honour the fixed height.
:deep(.produto-carousel)
  width: 100%
  height: 220px
  background-color: rgba(255, 255, 255, 0.05)
  img
    width: 100%
    height: 220px
    object-fit: cover
    display: block

.produto-carousel-slide
  position: relative
  width: 100%
  height: 220px

.produto-carousel-empty
  display: flex
  align-items: center
  justify-content: center
  height: 220px
  background-color: rgba(255, 255, 255, 0.05)
  .produto-emoji
    font-size: 3rem

.produto-info
  padding: 10px 12px
  display: flex
  flex-direction: column
  gap: 8px

.cabecalho
  display: flex
  justify-content: space-between
  align-items: center
  gap: 8px

.produto-titulo
  font-weight: 600
  font-size: 1.05rem
  color: rgba(255, 255, 255, 0.9)

.produto-preco
  color: #36ad6a
  font-weight: 700

.produto-preco-desde
  font-size: 0.7rem
  color: rgba(255, 255, 255, 0.5)
  font-weight: 400
  margin-right: 4px
  text-transform: uppercase
  letter-spacing: 0.5px

.produto-unidade
  color: rgba(255, 255, 255, 0.5)
  font-weight: 400
  font-size: 0.8rem

.produto-descricao
  color: rgba(255, 255, 255, 0.72)
  font-size: 0.88rem
  margin: 0

.produto-provenancia
  display: flex
  flex-wrap: wrap
  gap: 14px

.provenancia-link
  color: #63e2b7
  font-size: 0.85rem

.produto-rating-row
  font-size: 0.82rem

.produto-nota
  color: rgba(255, 255, 255, 0.75)

.estoque-linha
  font-size: 0.82rem
  color: rgba(255, 255, 255, 0.55)

.muted
  color: rgba(255, 255, 255, 0.5)

.campo-label
  display: block
  font-size: 0.8rem
  color: rgba(255, 255, 255, 0.6)
  margin-bottom: 4px

.variante-row
  display: grid
  grid-template-columns: 1fr auto auto
  gap: 10px
  align-items: center
  width: 100%

// Mirrors Mercado.vue's `.produto-acoes-inline` cart stepper.
.produto-acoes-inline
  display: flex
  justify-content: center
  align-items: center
  gap: 10px
  margin-top: 6px

  :deep(.n-input__input-el)
    text-align: center

.acoes-label
  font-size: 0.82rem
  color: rgba(255, 255, 255, 0.6)

.pix-box
  margin-top: 12px
  padding: 12px
  border-radius: 10px
  background: rgba(255, 255, 255, 0.05)

.pix-titulo
  font-weight: 600
  margin-bottom: 8px

.pix-copia
  display: block
  word-break: break-all
  font-size: 0.8rem
  background: rgba(0, 0, 0, 0.25)
  padding: 8px
  border-radius: 6px

.pix-acoes
  display: flex
  gap: 8px
  margin-top: 8px

.avaliacoes
  margin-top: 16px

.secao-titulo
  font-size: 1rem
  margin: 0 0 8px

.aval-item
  padding: 8px 0
  border-top: 1px solid rgba(255, 255, 255, 0.06)

.aval-comentario
  font-size: 0.85rem
  color: rgba(255, 255, 255, 0.6)
  margin-left: 12px
  margin-top: 2px
</style>
