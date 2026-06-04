<template>
  <div class="user-profile-page">
    <div class="container">
      <div class="seller-header">
        <!--
          Vendor's on-display avatar (from `/auth/profile/avatar`). Rendered
          conditionally — Naive UI's n-avatar prioritizes a default slot over
          the `src` prop, so we render the image-only variant when the URL is
          present and the initials slot when it isn't, instead of mixing both
          (which would always show the initials).
        -->
        <n-avatar
          v-if="vendedor?.avatar_url"
          round
          :size="48"
          class="seller-avatar"
          :src="vendedor.avatar_url"
          object-fit="cover"
        />
        <n-avatar
          v-else
          round
          :size="48"
          class="seller-avatar"
        >{{ initials }}</n-avatar>
        <div>
          <div class="seller-nome">{{ nome }}</div>
          <div class="seller-handle">@{{ slug }}</div>
        </div>
      </div>
    </div>

    <div class="container">
      <n-spin v-if="loading" />
      <n-empty v-else-if="produtos.length === 0" description="Este vendedor ainda não tem produtos à venda" />
      <div v-else class="grid">
        <!--
          Cards mirror the Mercado.vue listing: photo carousel + title + price +
          description + expandable reviews + cart-line stepper. Only the title
          and photo slides navigate to the product detail (in /mercado, where
          the buy/PIX flow lives); the stepper and review toggle handle their
          own clicks inline. The cart-line stepper writes to the same
          CartStore as Mercado, so the badge in the top menu updates live.
        -->
        <div v-for="p in produtos" :key="p.id" class="produto-card">
          <n-carousel
            v-if="p.imagens.length > 0"
            :show-dots="p.imagens.length > 1"
            :show-arrow="p.imagens.length > 1"
            :autoplay="false"
            class="produto-carousel"
          >
            <div
              v-for="img in p.imagens"
              :key="img.id"
              class="produto-carousel-slide"
              @click="abrirNoMercado(p.id)"
            >
              <img :src="img.imagem_url ?? ''" :alt="p.titulo ?? 'Produto'" />
            </div>
          </n-carousel>
          <div v-else class="produto-carousel produto-carousel-empty" @click="abrirNoMercado(p.id)">
            <span class="produto-emoji">🧺</span>
          </div>

          <div class="produto-info">
            <div class="produto-titulo clickable" @click="abrirNoMercado(p.id)">
              {{ p.titulo ?? 'Produto' }}
            </div>
            <div class="produto-preco">
              {{ formatBRL(p.preco) }}<span class="produto-unidade"> / {{ p.unidade ?? 'un' }}</span>
            </div>
            <p v-if="p.descricao" class="produto-descricao">{{ p.descricao }}</p>

            <!-- Rating summary + expand toggle (lazy loads the full list). -->
            <div class="produto-rating-row">
              <span v-if="p.avaliacao_count" class="produto-nota">
                ★ {{ p.avaliacao_media?.toFixed(1) }} ({{ p.avaliacao_count }})
              </span>
              <span v-else class="produto-nota muted">Sem avaliações</span>
              <n-button
                v-if="p.avaliacao_count > 0"
                text size="tiny"
                class="ver-avaliacoes"
                @click="toggleAvaliacoes(p.id)"
              >
                {{ avaliacoesExpandidas[p.id] ? 'Ocultar avaliações ▴' : 'Ver avaliações ▾' }}
              </n-button>
            </div>

            <!-- Inline reviews — fetched on first expand, cached per id. -->
            <div v-if="avaliacoesExpandidas[p.id]" class="avaliacoes-inline">
              <n-spin v-if="loadingAvaliacoes[p.id]" size="small" />
              <template v-else-if="avaliacoesPorProduto[p.id]?.avaliacoes?.length">
                <div
                  v-for="a in avaliacoesPorProduto[p.id]!.avaliacoes"
                  :key="a.id"
                  class="avaliacao-item"
                >
                  <div class="avaliacao-topo">
                    <span class="avaliacao-estrelas">{{ '★'.repeat(a.nota) }}{{ '☆'.repeat(5 - a.nota) }}</span>
                    <span class="avaliacao-autor">{{ nomeUser(a.autor) }}</span>
                  </div>
                  <div
                    v-for="c in a.comentarios" :key="c.id"
                    class="avaliacao-comentario"
                  >
                    <strong>{{ nomeUser(c.autor) }}:</strong> {{ c.comentario }}
                  </div>
                </div>
              </template>
              <div v-else class="muted">Sem avaliações.</div>
            </div>

            <!--
              Same `[ − ] N [ + ]` cart-line stepper as Mercado: 0 removes, any
              positive value upserts the cart line, capped at stock. Writes to
              the shared CartStore so the top-menu badge updates live.
            -->
            <div class="produto-acoes-inline">
              <n-input-number
                :value="cartStore.quantityOf(p.id)"
                :min="0"
                :max="Math.max(0, p.quantidade_disponivel)"
                :disabled="p.quantidade_disponivel < 1"
                :show-button="true"
                button-placement="both"
                size="small"
                style="width: 130px;"
                @update:value="(v) => cartStore.setQuantity(p, v)"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api } from '../utils/api'
import { useCartStore } from '../stores/CartStore'

interface UserRef { id: string; username_slug: string | null; nome: string | null; avatar_url: string | null }
interface ProdutoImg { id: string; imagem_url: string | null; principal: boolean }
interface Produto {
  id: string
  titulo: string | null
  descricao: string | null
  preco: number | null
  unidade: string | null
  quantidade_disponivel: number
  vendedor: UserRef | null
  imagens: ProdutoImg[]
  avaliacao_media: number | null
  avaliacao_count: number
}
interface AvalComentario { id: string; comentario: string; autor: UserRef | null; created_at: string }
interface AvalItem { id: string; nota: number; autor: UserRef | null; comentarios: AvalComentario[] }
interface Avaliacoes { media: number | null; total: number; avaliacoes: AvalItem[] }

const route = useRoute()
const router = useRouter()
const cartStore = useCartStore()

const slug = computed(() => {
  const v = route.params.slug
  return typeof v === 'string' ? v : ''
})

const produtos = ref<Produto[]>([])
const loading  = ref(true)

// `vendedor` carries the *display* identity (id, slug, nome). It's lifted off
// the first listing because the marketplace endpoint already embeds it on
// every item — saving us an extra "fetch user by slug" round-trip.
const vendedor = ref<UserRef | null>(null)
const nome = computed(() => vendedor.value?.nome ?? slug.value)
const initials = computed(() => {
  const name = vendedor.value?.nome ?? slug.value ?? ''
  if (!name) return '?'
  const parts = name.trim().split(/\s+/).filter(Boolean)
  const first  = parts[0]?.[0] ?? ''
  const second = parts[1]?.[0] ?? ''
  return ((first + second) || first || '?').toUpperCase()
})

// Lazy-loaded reviews — only fetched the first time the user expands a card.
const avaliacoesExpandidas = ref<Record<string, boolean>>({})
const avaliacoesPorProduto = ref<Record<string, Avaliacoes>>({})
const loadingAvaliacoes = ref<Record<string, boolean>>({})

async function toggleAvaliacoes(produtoId: string) {
  const open = !avaliacoesExpandidas.value[produtoId]
  avaliacoesExpandidas.value[produtoId] = open
  if (open && !avaliacoesPorProduto.value[produtoId]) {
    loadingAvaliacoes.value[produtoId] = true
    try {
      const r = await api.get(`/auth/produtos/${produtoId}/avaliacoes`)
      if (r.ok) avaliacoesPorProduto.value[produtoId] = await r.json()
    } catch { /* swallow — the empty state will render */ }
    finally { loadingAvaliacoes.value[produtoId] = false }
  }
}

function formatBRL(v: number | null | undefined): string {
  return v == null ? '—' : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}
function nomeUser(u: UserRef | null): string {
  return u?.nome ?? u?.username_slug ?? 'usuário'
}

async function loadProdutos() {
  if (!slug.value) return
  loading.value = true
  try {
    const r = await api.get(`/auth/produtos?vendedor_slug=${encodeURIComponent(slug.value)}&page_size=60`)
    if (!r.ok) { produtos.value = []; return }
    const data = await r.json()
    produtos.value = data.items ?? []
    vendedor.value = produtos.value[0]?.vendedor ?? null
  } catch {
    produtos.value = []
  } finally {
    loading.value = false
  }
}

function abrirNoMercado(produtoId: string) {
  router.push({ name: 'mercado', query: { produto: produtoId } })
}

watch(slug, () => { loadProdutos() })
onMounted(loadProdutos)
</script>

<style scoped lang="sass">
$tablet: 640px

.user-profile-page
  // 20px top padding matches EspecieProfile's `.especie-profile` so the
  // seller header (the visible "title" of this view) sits clear of the
  // icons row in the fixed TopMenu — same clearance every view in the
  // app aims for.
  padding: 20px 0
  padding-bottom: 20px

.container
  width: 50%
  margin: 0 auto
  padding: 0 var(--n-padding-left, 16px)
  @media (max-width: $tablet)
    width: 100vw
  @media (min-width: $tablet)
    width: 45rem

.seller-header
  display: flex
  align-items: center
  gap: 14px
  // 8px top padding gives the visible seller name ~28px of clearance to
  // the icons row above (root padding 20px + this 8px) — same effective
  // offset EspecieProfile's h1 lands at via `padding: 20px` + the h1's
  // own `margin-top: 0.5rem`.
  padding: 8px 4px 16px

.seller-nome
  font-size: 1.1rem
  font-weight: 600
  color: rgba(255, 255, 255, 0.82)

.seller-handle
  font-size: 0.85rem
  color: rgba(255, 255, 255, 0.5)
  margin-top: 2px

// ── Mirrors Mercado.vue's grid + produto-card system ─────────────────────────
// Kept self-contained in this file (rather than imported) because the styles
// are scoped — Mercado's `.produto-*` rules live behind that component's hash
// and don't leak here. The shapes/colors/clamps are deliberately identical.

.grid
  display: grid
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr))
  gap: 12px
  @media (max-width: $tablet)
    grid-template-columns: 1fr

.produto-card
  background-color: rgba(255, 255, 255, 0.04)
  border-radius: 8px
  overflow: hidden

:deep(.produto-carousel)
  width: 100%
  height: 200px
  background-color: rgba(255, 255, 255, 0.05)

  img
    width: 100%
    height: 200px
    object-fit: cover
    display: block

.produto-carousel-slide
  position: relative
  width: 100%
  height: 200px
  cursor: pointer

.produto-carousel-empty
  display: flex
  align-items: center
  justify-content: center
  height: 200px
  background-color: rgba(255, 255, 255, 0.05)
  cursor: pointer

  .produto-emoji
    font-size: 3rem

.produto-info
  padding: 8px 10px

.produto-titulo
  font-weight: 600
  font-size: 0.9rem
  color: rgba(255, 255, 255, 0.82)

.produto-titulo.clickable
  cursor: pointer
  &:hover
    color: rgba(255, 255, 255, 1)

.produto-preco
  color: #36ad6a
  font-weight: 700
  margin-top: 2px

.produto-unidade
  color: rgba(255, 255, 255, 0.5)
  font-weight: 400
  font-size: 0.8rem

.produto-descricao
  font-size: 0.82rem
  color: rgba(255, 255, 255, 0.65)
  margin: 6px 0 4px
  white-space: pre-wrap
  display: -webkit-box
  -webkit-line-clamp: 4
  -webkit-box-orient: vertical
  overflow: hidden

.produto-nota
  font-size: 0.78rem
  color: #f0a020

.produto-nota.muted
  color: rgba(255, 255, 255, 0.4)

.produto-rating-row
  display: flex
  align-items: center
  gap: 10px
  flex-wrap: wrap
  margin-top: 6px

.ver-avaliacoes
  font-size: 0.78rem

.avaliacoes-inline
  margin-top: 8px
  padding: 8px 10px
  background-color: rgba(255, 255, 255, 0.03)
  border-radius: 4px
  max-height: 220px
  overflow-y: auto
  display: flex
  flex-direction: column
  gap: 8px

  .muted
    color: rgba(255, 255, 255, 0.5)
    font-size: 0.8rem
    text-align: center

.avaliacao-item
  background-color: rgba(255, 255, 255, 0.04)
  border-radius: 6px
  padding: 8px 10px

.avaliacao-topo
  display: flex
  justify-content: space-between
  align-items: center

.avaliacao-estrelas
  color: #f0a020
  letter-spacing: 1px

.avaliacao-autor
  font-size: 0.78rem
  color: rgba(255, 255, 255, 0.55)

.avaliacao-comentario
  font-size: 0.82rem
  color: rgba(255, 255, 255, 0.8)
  margin-top: 4px

.produto-acoes-inline
  display: flex
  justify-content: center
  align-items: center
  margin-top: 10px

  :deep(.n-input__input-el)
    text-align: center
</style>
