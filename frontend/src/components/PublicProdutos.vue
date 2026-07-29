<script setup lang="ts">
// Logged-out storefront shown on the login screen's "Produtos" tab. Mirrors the
// Mercado.vue produto card (image carousel, seller header, price, rating) but
// read-only: there's no cart/rate widget. The seller name links to their public
// profile (/u/:slug — visible only if they made it public). Buying emits
// `comprar`; the login screen turns that into a post-login redirect to the
// product's dedicated page.
import { ref, onMounted } from 'vue'
import { darkTheme } from 'naive-ui'
import { useRouter } from 'vue-router'
import API_BASE from '../environment/environment'

interface UserRef { id: string; username_slug: string | null; nome: string | null; avatar_url: string | null }
interface Img { id: string; imagem_url: string | null; principal: boolean }
interface PublicProduto {
  id: string
  titulo: string | null
  descricao: string | null
  preco: number | null
  preco_min: number | null
  unidade: string | null
  quantidade_disponivel: number
  imagens: Img[]
  vendedor: UserRef | null
  avaliacao_media: number | null
  avaliacao_count: number
  variantes: { id: string }[]
}

const emit = defineEmits<{ comprar: [id: string] }>()
const router = useRouter()
const produtos = ref<PublicProduto[]>([])
const loading = ref(true)
const erro = ref(false)

function fmt(v: number | null): string {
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

onMounted(async () => {
  try {
    const r = await fetch(`${API_BASE}/produtos`)
    if (!r.ok) { erro.value = true; return }
    const d = await r.json()
    produtos.value = (d.items ?? d ?? []) as PublicProduto[]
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
        <div v-for="p in produtos" :key="p.id" class="produto-card">
          <!-- Seller header → public profile (visible if the seller made it public). -->
          <div
            class="produto-seller"
            :class="{ 'is-link': !!p.vendedor?.username_slug }"
            @click="verVendedor(p.vendedor)"
          >
            <n-avatar v-if="p.vendedor?.avatar_url" round :size="28" :src="p.vendedor.avatar_url" object-fit="cover" />
            <n-avatar v-else round :size="28">{{ initials(p.vendedor) }}</n-avatar>
            <span class="produto-seller-nome">{{ nomeUser(p.vendedor) }}</span>
          </div>

          <n-carousel
            v-if="p.imagens.length > 0"
            :show-dots="p.imagens.length > 1"
            :show-arrow="p.imagens.length > 1"
            :autoplay="false"
            class="produto-carousel carousel-fit"
          >
            <div
              v-for="img in p.imagens"
              :key="img.id"
              class="produto-carousel-slide carousel-fit-slide"
              @click="emit('comprar', p.id)"
            >
              <img :src="img.imagem_url ?? ''" :alt="p.titulo ?? 'Produto'" />
            </div>
          </n-carousel>
          <div v-else class="produto-carousel produto-carousel-empty" @click="emit('comprar', p.id)">
            <span class="produto-emoji">🧺</span>
          </div>

          <div class="produto-info">
            <div class="produto-titulo" @click="emit('comprar', p.id)">{{ p.titulo ?? 'Produto' }}</div>
            <div class="produto-preco">
              <template v-if="(p.variantes?.length ?? 0) > 1">
                <span class="produto-preco-desde">desde</span>
                {{ fmt(p.preco_min) }}<span class="produto-unidade"> · {{ p.variantes.length }} opções</span>
              </template>
              <template v-else>
                {{ fmt(p.preco) }}<span class="produto-unidade"> / {{ p.unidade ?? 'un' }}</span>
              </template>
            </div>
            <p v-if="p.descricao" class="produto-descricao">{{ p.descricao }}</p>
            <div class="produto-rating-row">
              <span v-if="p.avaliacao_count" class="produto-nota">★ {{ p.avaliacao_media?.toFixed(1) }} ({{ p.avaliacao_count }})</span>
              <span v-else class="produto-nota muted">Sem avaliações</span>
            </div>
            <n-button size="small" type="primary" block @click="emit('comprar', p.id)">Entrar para comprar</n-button>
          </div>
        </div>
      </div>
    </div>
  </n-config-provider>
</template>

<style scoped lang="sass">
.storefront
  max-width: 920px
  margin: 0 auto

.storefront-hint
  text-align: center
  color: rgba(255, 255, 255, 0.75)
  margin: 8px 0 16px

.grid
  display: grid
  grid-template-columns: repeat(auto-fill, minmax(190px, 1fr))
  gap: 14px

.produto-card
  background-color: rgba(255, 255, 255, 0.04)
  border-radius: 10px
  padding: 10px
  display: flex
  flex-direction: column
  gap: 8px

.produto-seller
  display: flex
  align-items: center
  gap: 8px
  &.is-link
    cursor: pointer
  &.is-link:hover .produto-seller-nome
    text-decoration: underline

.produto-seller-nome
  font-size: 0.85rem
  color: rgba(255, 255, 255, 0.75)
  overflow: hidden
  text-overflow: ellipsis
  white-space: nowrap

.produto-carousel
  border-radius: 8px
  overflow: hidden
  // Shelf cards live in a scrollable list, so the photo has to leave room for
  // the title, price and buy controls beneath it — an uncapped portrait shot
  // pushed them off the bottom of the card. Bounded by both the viewport and an
  // absolute ceiling so it behaves on a tall desktop window too.
  --carousel-fit-max-h: min(48vh, 360px)
  // Fill the frame rather than letterboxing: a portrait photo tall enough to
  // hit the ceiling above gets its top and bottom cropped instead of showing
  // bars, so the shelf reads as a solid grid. Photos shorter than the ceiling
  // are untouched either way.
  --carousel-fit-fit: cover

// The slide used to force `aspect-ratio: 3 / 2` + `object-fit: cover`, which
// cropped portrait photos to a landscape strip. The frame now takes the
// photo's own shape from the global `.carousel-fit*` rules in style.css.
.produto-carousel-slide
  cursor: pointer

.produto-carousel-empty
  aspect-ratio: 3 / 2
  display: flex
  align-items: center
  justify-content: center
  background: rgba(255, 255, 255, 0.05)
  border-radius: 8px
  cursor: pointer

.produto-emoji
  font-size: 2.5rem

.produto-info
  display: flex
  flex-direction: column
  gap: 6px

.produto-titulo
  font-weight: 600
  color: rgba(255, 255, 255, 0.9)
  cursor: pointer

.produto-preco
  font-weight: 600
  color: rgba(255, 255, 255, 0.92)

.produto-preco-desde
  font-size: 0.75rem
  font-weight: 400
  color: rgba(255, 255, 255, 0.5)

.produto-unidade
  font-weight: 400
  font-size: 0.8rem
  color: rgba(255, 255, 255, 0.5)

.produto-descricao
  font-size: 0.85rem
  color: rgba(255, 255, 255, 0.6)
  margin: 0
  display: -webkit-box
  -webkit-line-clamp: 2
  -webkit-box-orient: vertical
  overflow: hidden

.produto-rating-row
  font-size: 0.8rem

.produto-nota
  color: rgba(255, 255, 255, 0.75)
  &.muted
    color: rgba(255, 255, 255, 0.4)
</style>
