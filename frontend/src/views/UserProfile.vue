<template>
  <div class="user-profile-page">
    <!-- Compact sticky seller strip — fades in after the full header scrolls
         under the TopMenu; tapping it returns to the top. -->
    <transition name="sticky-fade">
      <div
        v-if="showStickyStrip && vendedor"
        class="sticky-seller"
        :style="{ top: menuHeight + 'px' }"
        @click="scrollTop"
      >
        <n-avatar v-if="vendedor.avatar_url" round :size="24" :src="vendedor.avatar_url" object-fit="cover" />
        <n-avatar v-else round :size="24">{{ initials }}</n-avatar>
        <span class="sticky-seller-nome">{{ nome }}</span>
      </div>
    </transition>

    <!-- Logged-out visitors arrive here from the login screen's Produtos tab;
         keep that nav so the profile reads as part of that tab. -->
    <n-config-provider v-if="!authStore.isAuthenticated" :theme="darkTheme">
      <div class="profile-navtabs">
        <n-tabs value="produtos" type="line" justify-content="space-evenly" @update:value="onNavTab">
          <n-tab-pane name="entrar" tab="Entrar" />
          <n-tab-pane name="produtos" tab="Produtos" />
        </n-tabs>
      </div>
    </n-config-provider>

    <!--
      Authenticated viewer on someone else's profile → surface Mercado's
      "Sementes & Produtos" sub-tab strip in the TopMenu, so this seller's
      storefront reads as nested inside that sub-menu (Produtos active).
    -->
    <Teleport v-if="authStore.isAuthenticated && !isOwner" to="#topmenu-actions-slot">
      <n-tabs value="produtos" type="line" justify-content="space-evenly" class="perfil-mercado-subtabs" @update:value="onMercadoSubtab">
        <n-tab-pane name="produtos">
          <template #tab>
            <n-icon :size="20" title="Sementes & Produtos" style="vertical-align: middle;">
              <svg viewBox="0 0 24 24"><path fill="currentColor" d="M21.9,8.89L20.85,4.52C20.63,3.62 19.85,3 18.94,3H5.05C4.15,3 3.36,3.63 3.15,4.52L2.1,8.89C1.86,9.91 2.08,10.95 2.71,11.76C2.79,11.87 2.9,11.95 3,12.05V19A2,2 0 0,0 5,21H19A2,2 0 0,0 21,19V12.05C21.1,11.96 21.21,11.87 21.29,11.77C21.92,10.96 22.15,9.91 21.9,8.89M13,5H14.96L15.5,9.52C15.55,9.91 15.42,10.31 15.16,10.6C14.94,10.85 14.63,11 14.22,11C13.55,11 13,10.41 13,9.69V5M8.49,9.52L9.04,5H11V9.69C11,10.41 10.45,11 9.71,11C9.37,11 9.06,10.85 8.83,10.6C8.58,10.31 8.45,9.91 8.49,9.52M4.04,9.36L5.05,5H7.02L6.44,9.86C6.36,10.51 5.84,11 5.23,11C4.74,11 4.43,10.69 4.3,10.52C4.03,10.2 3.94,9.78 4.04,9.36M5,19V12.97C5.08,12.98 5.15,13 5.23,13C6.1,13 6.89,12.64 7.47,12.05C8.07,12.65 8.86,13 9.76,13C10.62,13 11.39,12.64 11.97,12.07C12.56,12.64 13.35,13 14.24,13C15.07,13 15.87,12.65 16.47,12.05C17.05,12.64 17.84,13 18.71,13C18.79,13 18.86,12.98 18.94,12.97V19H5M18.91,4.99L19.96,9.36C20.06,9.78 19.97,10.19 19.71,10.52C19.57,10.69 19.27,11 18.77,11C18.16,11 17.63,10.51 17.56,9.86L16.98,5L18.91,4.99Z"/></svg>
            </n-icon>
          </template>
        </n-tab-pane>
        <n-tab-pane name="compras">
          <template #tab>
            <n-icon :size="20" title="Compras feitas" style="vertical-align: middle;">
              <svg viewBox="0 0 24 24"><path fill="currentColor" d="M5,3A2,2 0 0,0 3,5V19A2,2 0 0,0 5,21H19A2,2 0 0,0 21,19V5A2,2 0 0,0 19,3H5M7,7H9V9H7V7M11,7H17V9H11V7M7,11H9V13H7V11M11,11H17V13H11V11M7,15H9V17H7V15M11,15H17V17H11V15Z"/></svg>
            </n-icon>
          </template>
        </n-tab-pane>
      </n-tabs>
    </Teleport>

    <div class="container">
      <div ref="headerRef" class="seller-header">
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
        <!--
          Owner-only public/private toggle. Visible only when the logged-in
          viewer is the profile owner, so they can opt their storefront into
          being visible to logged-out visitors.
        -->
        <div v-if="isOwner" class="perfil-publico-toggle">
          <n-switch
            :value="!!perfilPublico"
            :loading="togglingPublico"
            :disabled="togglingPublico"
            @update:value="togglePerfilPublico"
          >
            <template #checked>Público</template>
            <template #unchecked>Privado</template>
          </n-switch>
          <span class="toggle-hint">
            {{ perfilPublico ? 'Qualquer pessoa pode ver seu perfil' : 'Só você vê este perfil' }}
          </span>
        </div>
      </div>
      <p v-if="bio" class="seller-bio">{{ bio }}</p>
    </div>

    <div class="container">
      <n-spin v-if="loading" />
      <n-empty v-else-if="!podeVer" description="Este perfil é privado." />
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

            <!-- Provenance — links to the plantio/colheita this seed came from. -->
            <div v-if="p.plantio || p.colheita || p.processamento" class="produto-provenancia">
              <n-button v-if="p.plantio" text size="tiny" class="provenancia-link" @click.stop="verPlantio(p.plantio.id)">
                🌱 Ver plantio
              </n-button>
              <n-button v-if="p.colheita" text size="tiny" class="provenancia-link" @click.stop="verColheita(p.colheita.id)">
                🧺 Ver colheita
              </n-button>
              <n-button v-if="p.processamento" text size="tiny" class="provenancia-link" @click.stop="verProcessamento(p.processamento.id)">
                🧪 Ver processamento
              </n-button>
            </div>

            <!--
              Same `[ − ] N [ + ]` cart-line stepper as Mercado: 0 removes, any
              positive value upserts the cart line, capped at stock. Writes to
              the shared CartStore so the top-menu badge updates live.
            -->
            <div class="produto-acoes-inline">
              <n-input-number
                :value="cartStore.quantityOf(p.variantes?.[0]?.id ?? p.id)"
                :min="0"
                :max="Math.max(0, p.quantidade_disponivel)"
                :disabled="p.quantidade_disponivel < 1"
                :show-button="true"
                button-placement="both"
                :input-props="noKeyboardInput"
                size="small"
                style="width: 130px;"
                @update:value="(v) => onCardStepperChange(p, v)"
              />
            </div>
          </div>
        </div>
      </div>
    </div>

    <!--
      Owner-only bottom navbar — same as AtualizarPerfil's, with the inverted
      order: Configurações (→ settings) then Meu perfil (this view, active).
    -->
    <template v-if="isOwner">
      <div class="perfil-filler" />
      <div class="bottom-action-bar">
        <button class="bottom-action-btn" @click="irConfiguracoes">
          <n-icon :size="20">
            <svg viewBox="0 0 24 24"><path fill="currentColor" d="M12,15.5A3.5,3.5 0 0,1 8.5,12A3.5,3.5 0 0,1 12,8.5A3.5,3.5 0 0,1 15.5,12A3.5,3.5 0 0,1 12,15.5M19.43,12.97C19.47,12.65 19.5,12.33 19.5,12C19.5,11.67 19.47,11.34 19.43,11L21.54,9.37C21.73,9.22 21.78,8.95 21.66,8.73L19.66,5.27C19.54,5.05 19.27,4.96 19.05,5.05L16.56,6.05C16.04,5.66 15.5,5.32 14.87,5.07L14.5,2.42C14.46,2.18 14.25,2 14,2H10C9.75,2 9.54,2.18 9.5,2.42L9.13,5.07C8.5,5.32 7.96,5.66 7.44,6.05L4.95,5.05C4.73,4.96 4.46,5.05 4.34,5.27L2.34,8.73C2.21,8.95 2.27,9.22 2.46,9.37L4.57,11C4.53,11.34 4.5,11.67 4.5,12C4.5,12.33 4.53,12.65 4.57,12.97L2.46,14.63C2.27,14.78 2.21,15.05 2.34,15.27L4.34,18.73C4.46,18.95 4.73,19.03 4.95,18.95L7.44,17.94C7.96,18.34 8.5,18.68 9.13,18.93L9.5,21.58C9.54,21.82 9.75,22 10,22H14C14.25,22 14.46,21.82 14.5,21.58L14.87,18.93C15.5,18.67 16.04,18.34 16.56,17.94L19.05,18.95C19.27,19.03 19.54,18.95 19.66,18.73L21.66,15.27C21.78,15.05 21.73,14.78 21.54,14.63L19.43,12.97Z"/></svg>
          </n-icon>
          <span>Configurações</span>
        </button>
        <button class="bottom-action-btn active">
          <n-icon :size="20">
            <svg viewBox="0 0 24 24"><path fill="currentColor" d="M12,4A4,4 0 0,1 16,8A4,4 0 0,1 12,12A4,4 0 0,1 8,8A4,4 0 0,1 12,4M12,14C16.42,14 20,15.79 20,18V20H4V18C4,15.79 7.58,14 12,14Z"/></svg>
          </n-icon>
          <span>Meu perfil</span>
        </button>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { darkTheme, useMessage } from 'naive-ui'
import { api } from '../utils/api'
import { useCartStore } from '../stores/CartStore'
import { useAuthStore } from '../stores/AuthStore'
import API_BASE from '../environment/environment'

interface UserRef { id: string; username_slug: string | null; nome: string | null; avatar_url: string | null }
interface ProdutoImg { id: string; imagem_url: string | null; principal: boolean }
interface ProdutoVariante {
  id: string; unidade: string | null; quantidade_por_unidade: number | null;
  rotulo: string | null; preco: number | null; disponivel: number; ativo: boolean;
}
interface Produto {
  id: string
  titulo: string | null
  descricao: string | null
  preco: number | null
  unidade: string | null
  quantidade_disponivel: number
  variantes: ProdutoVariante[]
  vendedor: UserRef | null
  imagens: ProdutoImg[]
  avaliacao_media: number | null
  avaliacao_count: number
  // Provenance links to the plantio/colheita/processamento this seed came from.
  plantio_id: string | null; colheita_id: string | null; processamento_id: string | null
  plantio: ProvenanciaRef | null; colheita: ProvenanciaRef | null; processamento: ProvenanciaRef | null
}
interface ProvenanciaRef { id: string; data_plantio?: string | null; data_colheita?: string | null; data_processamento?: string | null; especie_nome: string | null }
interface AvalComentario { id: string; comentario: string; autor: UserRef | null; created_at: string }
interface AvalItem { id: string; nota: number; autor: UserRef | null; comentarios: AvalComentario[] }
interface Avaliacoes { media: number | null; total: number; avaliacoes: AvalItem[] }

const route = useRoute()
const router = useRouter()
const cartStore = useCartStore()
const message = useMessage()

// Cart steppers update only via the +/- buttons. `readonly` on the native input
// suppresses the mobile soft-keyboard (and free typing) while keeping the
// component's own `readonly` prop false so the buttons stay live.
const noKeyboardInput = { readonly: true, inputmode: 'none' } as const
const authStore = useAuthStore()

// Public-profile state. `perfilPublico` is this profile's opt-in flag (fetched
// from the public by-slug endpoint). Logged-out visitors only see the storefront
// when it's public.
const perfilPublico = ref<boolean | null>(null)
const bio = ref<string | null>(null)
const togglingPublico = ref(false)
// Owner check is synchronous (compares the route slug to the viewer's own slug
// from /auth/me), matching TopMenu's `ehDonoDoPerfil`.
const isOwner = computed(() =>
  authStore.isAuthenticated && !!authStore.user?.username_slug
  && authStore.user.username_slug === slug.value,
)
const podeVer = computed(() => authStore.isAuthenticated || perfilPublico.value === true)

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

// Compact sticky seller strip — fades in once the full seller header scrolls
// out from under the fixed TopMenu, so who-you're-buying-from stays anchored
// during a long product scroll without permanently eating screen space.
const headerRef = ref<HTMLElement | null>(null)
const showStickyStrip = ref(false)
// Measured height of the fixed TopMenu, so the strip pins exactly to its bottom
// edge (a hardcoded offset got hidden under the menu when the teleported
// sub-tabs made it taller). 0 when logged out (no TopMenu).
const menuHeight = ref(0)
let headerObserver: IntersectionObserver | null = null
function measureMenu() {
  const el = document.querySelector('.containerDoContainer') as HTMLElement | null
  menuHeight.value = (authStore.isAuthenticated && el) ? el.getBoundingClientRect().height : 0
}
function scrollTop() { window.scrollTo({ top: 0, behavior: 'smooth' }) }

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
    const qs = `vendedor_slug=${encodeURIComponent(slug.value)}&page_size=60`
    // Authed viewers use the authed listing endpoint (per-viewer rating etc.);
    // logged-out viewers use the public storefront endpoint.
    let data: any = { items: [] }
    if (authStore.isAuthenticated) {
      const r = await api.get(`/auth/produtos?${qs}`)
      if (r.ok) data = await r.json()
    } else {
      const r = await fetch(`${API_BASE}/produtos?${qs}`)
      if (r.ok) data = await r.json()
    }
    produtos.value = data.items ?? []
    vendedor.value = produtos.value[0]?.vendedor ?? null
  } catch {
    produtos.value = []
  } finally {
    loading.value = false
  }
}

// Public by-slug lookup → the profile's opt-in flag + id (to detect the owner).
async function carregarPerfil() {
  perfilPublico.value = null
  bio.value = null
  if (!slug.value) return
  try {
    const r = await fetch(`${API_BASE}/usuarios/username/${encodeURIComponent(slug.value)}`)
    if (r.ok) {
      const u = await r.json()
      perfilPublico.value = !!u.perfil_publico
      bio.value = u.bio ?? null
    } else {
      perfilPublico.value = false
    }
  } catch {
    perfilPublico.value = false
  }
}

async function init() {
  await carregarPerfil()
  if (podeVer.value) await loadProdutos()
  else loading.value = false
}

async function togglePerfilPublico(v: boolean) {
  togglingPublico.value = true
  try {
    const r = await api.patch('/usuarios/me/perfil-publico', { publico: v })
    if (r.ok) perfilPublico.value = v
  } finally {
    togglingPublico.value = false
  }
}

function abrirNoMercado(produtoId: string) {
  router.push({ name: 'mercado', query: { produto: produtoId } })
}

// Logged-out nav: returns to the login screen with the right tab selected, so
// a public profile reads as part of the Produtos browsing experience.
function onNavTab(v: string | number) {
  router.push({ name: 'login', query: v === 'produtos' ? { tab: 'produtos' } : {} })
}

// Owner bottom-navbar: jump to the settings view (the original AtualizarPerfil).
function irConfiguracoes() {
  router.push({ name: 'perfil' })
}

function verPlantio(id: string) { router.push({ name: 'plantio-detail', params: { plantioId: id } }) }
function verColheita(id: string) { router.push({ name: 'colheita-detail', params: { colheitaId: id } }) }
function verProcessamento(id: string) { router.push({ name: 'processamento-detail', params: { processamentoId: id } }) }

// A non-owner profile is nested under Mercado's "Sementes & Produtos" sub-tab;
// these strip buttons jump back into the marketplace's comprar sub-views.
function onMercadoSubtab(v: string | number) {
  router.push({ name: 'mercado', query: { aba: v === 'compras' ? 'compras' : 'produtos' } })
}

// Cart stepper — same as Mercado's onCardStepperChange. Cart lines key on the
// VARIANT id (produto_unidade_tipo), not the listing id, and setQuantity takes
// (produto, variante, value). The old `setQuantity(p, v)` call was missing the
// variante, so the write was invalid and the + button did nothing.
async function onCardStepperChange(produto: Produto, v: number | null) {
  const variante = produto.variantes?.[0]
  if (!variante) return
  const anterior = cartStore.quantityOf(variante.id)
  const res = await cartStore.setQuantity(
    { id: produto.id, titulo: produto.titulo, vendedor: produto.vendedor },
    {
      id: variante.id, unidade: variante.unidade,
      quantidade_por_unidade: variante.quantidade_por_unidade,
      rotulo: variante.rotulo, preco: variante.preco, disponivel: variante.disponivel,
    },
    v,
  )
  if (!res.ok) { message.error(res.error ?? 'Não foi possível atualizar o carrinho'); return }
  if (typeof v === 'number' && Number.isFinite(v) && v > anterior) {
    message.success(`"${produto.titulo ?? 'Item'}" adicionado ao carrinho`)
  }
}

watch(slug, init)
onMounted(init)

onMounted(() => {
  measureMenu()
  if (!headerRef.value) return
  headerObserver = new IntersectionObserver(
    ([entry]) => { showStickyStrip.value = !entry.isIntersecting },
    { rootMargin: `-${Math.round(menuHeight.value)}px 0px 0px 0px`, threshold: 0 },
  )
  headerObserver.observe(headerRef.value)
  window.addEventListener('resize', measureMenu)
})
onBeforeUnmount(() => {
  headerObserver?.disconnect()
  window.removeEventListener('resize', measureMenu)
})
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

// Logged-out nav strip (Entrar / Produtos) — same shape as the login screen so
// a public profile feels like part of the Produtos tab.
.profile-navtabs
  width: 100%
  max-width: 400px
  margin: 0 auto 12px

  :deep(.n-tabs-tab)
    padding-left: 28px
    padding-right: 28px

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

.seller-bio
  margin: 4px 4px 0
  color: rgba(255, 255, 255, 0.75)
  font-size: 0.9rem
  line-height: 1.4
  white-space: pre-wrap  // preserve the line breaks the seller typed

// Owner public/private switch — pushed to the right of the seller header.
.perfil-publico-toggle
  margin-left: auto
  display: flex
  flex-direction: column
  align-items: flex-end
  gap: 4px

.toggle-hint
  font-size: 0.72rem
  color: rgba(255, 255, 255, 0.5)
  max-width: 160px
  text-align: right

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

.produto-provenancia
  display: flex
  flex-wrap: wrap
  gap: 12px
  margin: 4px 0 6px

.provenancia-link
  color: #63e2b7
  font-size: 0.8rem

.produto-acoes-inline
  display: flex
  justify-content: center
  align-items: center
  margin-top: 10px

  :deep(.n-input__input-el)
    text-align: center

// ── Owner bottom navbar (mirrors Mercado.vue / AtualizarPerfil) ──────────────
.perfil-filler
  height: 84px

.bottom-action-bar
  position: fixed
  bottom: 0
  left: 50%
  transform: translateX(-50%)
  width: 100vw
  z-index: 1000
  background-color: rgb(24, 24, 28)
  border-top: 1px solid rgba(255, 255, 255, 0.1)
  display: flex
  justify-content: space-evenly
  align-items: stretch
  height: 64px
  @media (min-width: $tablet)
    width: 45rem

.bottom-action-btn
  position: relative
  flex: 1
  display: flex
  flex-direction: column
  align-items: center
  justify-content: center
  gap: 3px
  background: none
  border: none
  cursor: pointer
  color: rgba(255, 255, 255, 0.75)
  font-size: 0.72rem
  font-family: inherit
  padding: 0
  transition: background-color 0.15s, color 0.15s

  &::before
    content: ''
    position: absolute
    top: 0
    left: 0
    right: 0
    height: 2px
    background-color: transparent
    transition: background-color 0.15s

  &:hover
    background-color: rgba(255, 255, 255, 0.06)
    color: #fff

  &.active
    color: #7fe7c4

    &::before
      background-color: #7fe7c4

// Teleported into the TopMenu — mirrors Mercado's `.mercado-subtabs` so the
// "Sementes & Produtos" strip sits right in the icons row.
.perfil-mercado-subtabs
  flex: 1
  min-width: 0

  :deep(.n-tabs-nav)
    padding-bottom: 0

  :deep(.n-tabs-tab)
    padding-left: 6px
    padding-right: 6px

// Compact sticky seller strip (avatar + name), pinned just under the fixed
// TopMenu (top: 0 when logged-out, where there is no TopMenu).
.sticky-seller
  position: fixed
  // `top` is set inline from the measured TopMenu height so the strip pins to
  // its exact bottom edge (0 when logged out).
  left: 50%
  transform: translateX(-50%)
  width: 100vw
  z-index: 999
  display: flex
  align-items: center
  gap: 8px
  padding: 6px 14px
  background-color: rgb(24, 24, 28)
  border-bottom: 1px solid rgba(255, 255, 255, 0.1)
  cursor: pointer
  @media (min-width: $tablet)
    width: 45rem

.sticky-seller-nome
  font-weight: 600
  font-size: 0.9rem
  color: rgba(255, 255, 255, 0.85)
  white-space: nowrap
  overflow: hidden
  text-overflow: ellipsis

.sticky-fade-enter-active,
.sticky-fade-leave-active
  transition: opacity 0.18s ease, transform 0.18s ease

.sticky-fade-enter-from,
.sticky-fade-leave-to
  opacity: 0
  transform: translate(-50%, -6px)
</style>
