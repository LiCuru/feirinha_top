<script setup lang="ts">
// Shared marketplace product card. Single source of truth for the card visual
// used by Mercado (the storefront grid), UserProfile (a seller's listings), and
// ProdutoDetalhe (the dedicated product page). Self-contained for the card's own
// affordances — cart stepper, inline reviews accordion, the denúncia modal and
// the "avaliar" modal — so a parent only needs to drop it in and wire the few
// navigation emits (+ "Falar com vendedor", which opens the global ChatModal the
// parent already owns).
import { ref, computed, watch } from 'vue'
import { useMessage } from 'naive-ui'
import { api } from '../utils/api'
import { useBackButtonClose } from '../utils/backButtonClose'
import { useCartStore } from '../stores/CartStore'
import { useAuthStore } from '../stores/AuthStore'

interface UserRef { id: string; username_slug: string | null; nome: string | null; avatar_url: string | null }
interface ProdutoImg { id: string; imagem_url: string | null; principal: boolean }
interface ProdutoVariante {
  id: string; unidade: string | null; quantidade_por_unidade: number | null;
  rotulo: string | null; preco: number | null; disponivel: number; ativo: boolean;
}
interface ProvenanciaRef { id: string; especie_nome?: string | null; imagem_url?: string | null }
interface Produto {
  id: string; titulo: string | null; descricao: string | null;
  variantes?: ProdutoVariante[];
  preco_min?: number | null; preco: number | null; unidade: string | null;
  quantidade_disponivel: number;
  vendedor?: UserRef | null; imagens: ProdutoImg[];
  avaliacao_media: number | null; avaliacao_count: number;
  plantio?: ProvenanciaRef | null; colheita?: ProvenanciaRef | null; processamento?: ProvenanciaRef | null;
}
interface ProvSlide { kind: 'plantio' | 'colheita' | 'processamento'; id: string; imagem_url: string | null; label: string }
interface AvalComentario { id: string; comentario: string; autor: UserRef | null }
interface AvalItem { id: string; nota: number; autor: UserRef | null; comentarios: AvalComentario[] }
interface Avaliacoes { media: number | null; total: number; avaliacoes: AvalItem[] }

const props = withDefaults(defineProps<{
  produto: Produto
  // Buyer/seller gating for the inline "Sua nota" rating widget. Defaults match
  // a logged-in non-buyer viewing someone else's listing.
  comprou?: boolean
  isOwn?: boolean
  minhaNota?: number
  // Feature toggles so the detail page can keep its own buy flow / read-only
  // reviews while still using the same card shell.
  showSeller?: boolean
  showDenounce?: boolean
  showFalar?: boolean
  showAvaliar?: boolean
  showReviews?: boolean
  showStepper?: boolean
  // When false the title + carousel stop emitting `ver-produto` (e.g. on the
  // detail page itself, where there's nowhere further to navigate).
  clickable?: boolean
}>(), {
  comprou: false,
  isOwn: false,
  minhaNota: 0,
  showSeller: true,
  showDenounce: true,
  showFalar: true,
  showAvaliar: true,
  showReviews: true,
  showStepper: true,
  clickable: true,
})

const emit = defineEmits<{
  (e: 'ver-produto', id: string): void
  (e: 'ver-provenancia', payload: { kind: ProvSlide['kind']; id: string }): void
  (e: 'go-vendedor', vendedor: UserRef | null): void
  (e: 'conversar', produto: Produto): void
  // Fired after a successful rating so the parent can re-seed any list it holds.
  (e: 'avaliado', payload: { id: string; media: number | null; total: number; nota: number }): void
}>()

const cartStore = useCartStore()
const authStore = useAuthStore()
const message = useMessage()

// Cart steppers accept both the +/- buttons and direct typing; `inputmode:
// 'numeric'` pops the number pad on mobile so a quantity can be entered straight
// from the keypad instead of tapping + many times.
const numericKeypadInput = { inputmode: 'numeric' } as const

function formatBRL(v: number | null | undefined): string {
  return v == null ? '—' : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}
function nomeUser(u: UserRef | null | undefined): string {
  return u?.nome ?? u?.username_slug ?? 'usuário'
}
function initialsFromUser(u: UserRef | null | undefined): string {
  const name = u?.nome ?? u?.username_slug ?? ''
  if (!name) return '?'
  const parts = name.trim().split(/\s+/).filter(Boolean)
  const first = parts[0]?.[0] ?? ''
  const second = parts[1]?.[0] ?? ''
  return ((first + second) || first || '?').toUpperCase()
}

// Provenance entries rendered as extra carousel slides (each previews the linked
// record's first photo under a shaded overlay).
const provSlides = computed<ProvSlide[]>(() => {
  const p = props.produto
  const out: ProvSlide[] = []
  if (p.plantio) out.push({ kind: 'plantio', id: p.plantio.id, imagem_url: p.plantio.imagem_url ?? null, label: 'Ver plantio' })
  if (p.colheita) out.push({ kind: 'colheita', id: p.colheita.id, imagem_url: p.colheita.imagem_url ?? null, label: 'Ver colheita' })
  if (p.processamento) out.push({ kind: 'processamento', id: p.processamento.id, imagem_url: p.processamento.imagem_url ?? null, label: 'Ver processamento' })
  return out
})

const podeFalar = computed(() =>
  // vendedor.id is a uuid string while authStore.user.id is numeric, so compare
  // their string forms to decide "is this the viewer's own listing".
  props.showFalar && !!props.produto.vendedor?.id
  && String(props.produto.vendedor.id) !== String(authStore.user?.id),
)
const variantesCount = computed(() => props.produto.variantes?.length ?? 0)

function onVerProduto() {
  if (props.clickable) emit('ver-produto', props.produto.id)
}

// ── Cart stepper (same logic as Mercado's onCardStepperChange) ───────────────
const stepperValue = computed(() =>
  cartStore.quantityOf(props.produto.variantes?.[0]?.id ?? props.produto.id),
)
async function onStepperChange(v: number | null) {
  // Logged-out visitor (public profile/storefront) — the cart requires an account.
  if (!authStore.isAuthenticated) { message.info('Faça login para poder adicionar ao carrinho'); return }
  const produto = props.produto
  const variante = produto.variantes?.[0]
  if (!variante) return
  const anterior = cartStore.quantityOf(variante.id)
  const res = await cartStore.setQuantity(
    { id: produto.id, titulo: produto.titulo, vendedor: produto.vendedor ?? null },
    {
      id: variante.id, unidade: variante.unidade,
      quantidade_por_unidade: variante.quantidade_por_unidade,
      rotulo: variante.rotulo, preco: variante.preco, disponivel: variante.disponivel,
    },
    v,
  )
  if (!res.ok) {
    message.error(res.error ?? 'Não foi possível atualizar o carrinho')
    return
  }
  if (typeof v === 'number' && Number.isFinite(v) && v > anterior) {
    message.success(`"${produto.titulo ?? 'Item'}" adicionado ao carrinho`)
  }
}

// ── Inline reviews accordion (lazy-loaded on first expand) ───────────────────
const reviewsAberto = ref(false)
const reviews = ref<Avaliacoes | null>(null)
const loadingReviews = ref(false)
const minhaNotaLocal = ref(props.minhaNota)
watch(() => props.minhaNota, (v) => { minhaNotaLocal.value = v })

async function toggleReviews() {
  const open = !reviewsAberto.value
  reviewsAberto.value = open
  if (open && !reviews.value) {
    loadingReviews.value = true
    try {
      const r = await api.get(`/auth/produtos/${props.produto.id}/avaliacoes`)
      if (r.ok) {
        const data = await r.json() as Avaliacoes
        reviews.value = data
        const mine = data.avaliacoes.find((a) => a.autor?.id === authStore.user?.id)
        if (mine) minhaNotaLocal.value = mine.nota
      }
    } catch { /* swallow — the empty state will render */ }
    finally { loadingReviews.value = false }
  }
}

// ── Denúncia modal ───────────────────────────────────────────────────────────
const showDenunciaModal = ref(false)
// Phone/browser Back closes the denúncia modal instead of navigating away.
useBackButtonClose(showDenunciaModal)
const denunciaMotivo = ref<'ofensivo' | 'sementes_ilegais' | 'outro' | null>(null)
const denunciaDetalhe = ref('')
const denunciando = ref(false)
function abrirDenuncia() {
  denunciaMotivo.value = null
  denunciaDetalhe.value = ''
  showDenunciaModal.value = true
}
async function confirmarDenuncia() {
  // Logged-out visitor (public profile/storefront) — reporting requires an account.
  if (!authStore.isAuthenticated) { message.info('Faça login para poder denunciar'); return }
  if (!denunciaMotivo.value) return
  denunciando.value = true
  try {
    const res = await api.post(`/auth/produtos/${props.produto.id}/denuncias`, {
      motivo: denunciaMotivo.value,
      detalhe: denunciaDetalhe.value.trim() || null,
    })
    if (res.ok) {
      message.success('Denúncia enviada. Obrigado pela contribuição.')
      showDenunciaModal.value = false
    } else {
      const body = await res.json().catch(() => ({}))
      message.error(body?.error ?? 'Não foi possível enviar a denúncia')
    }
  } catch {
    message.error('Erro de conexão')
  } finally {
    denunciando.value = false
  }
}

// ── "Avaliar produto" modal ──────────────────────────────────────────────────
const showAvaliarModal = ref(false)
const avaliarNota = ref(0)
const avaliarComentario = ref('')
const enviandoAvaliacao = ref(false)
function abrirAvaliarModal(nota: number) {
  if (!nota) return
  avaliarNota.value = nota
  avaliarComentario.value = ''
  showAvaliarModal.value = true
}
async function confirmarAvaliacao() {
  const nota = avaliarNota.value
  if (!nota) return
  enviandoAvaliacao.value = true
  try {
    const res = await api.post(`/auth/produtos/${props.produto.id}/avaliacoes`, { nota })
    if (!res.ok) { message.error('Não foi possível avaliar'); return }
    const updated = await res.json() as Avaliacoes
    minhaNotaLocal.value = nota
    // The produto object is shared by reference with the parent's list, so
    // patching it in place updates the card's "★ X (Y)" summary everywhere.
    props.produto.avaliacao_media = updated.media
    props.produto.avaliacao_count = updated.total
    reviews.value = null // drop cache so the next expand re-fetches with the new entry

    const texto = avaliarComentario.value.trim()
    if (texto) {
      const mine = updated.avaliacoes.find((a) => a.autor?.id === authStore.user?.id)
      if (mine) {
        const r = await api.post(`/auth/avaliacoes/${mine.id}/comentarios`, { comentario: texto })
        if (!r.ok) { message.warning('Avaliação salva, mas o comentário falhou'); return }
      }
    }
    const stars = '★'.repeat(nota)
    const mediaTxt = updated.media != null ? ` — média ${updated.media.toFixed(1)} (${updated.total})` : ''
    message.success(`Avaliação salva: ${stars}${mediaTxt}`)
    emit('avaliado', { id: props.produto.id, media: updated.media, total: updated.total, nota })
    showAvaliarModal.value = false
  } catch {
    message.error('Erro de conexão')
  } finally {
    enviandoAvaliacao.value = false
  }
}
</script>

<template>
  <div class="produto-card">
    <!-- Denounce affordance, pinned to the top-right corner. -->
    <n-button
      v-if="showDenounce"
      text
      size="small"
      type="error"
      class="denunciar-icon-btn"
      title="Denunciar este produto"
      @click.stop="abrirDenuncia"
    >
      <template #icon>
        <n-icon :size="22">
          <svg viewBox="0 0 24 24"><path fill="currentColor" d="M13,14H11V10H13M13,18H11V16H13M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2Z"/></svg>
        </n-icon>
      </template>
    </n-button>

    <!-- Seller header — avatar + name, clickable to the seller's profile. -->
    <div
      v-if="showSeller"
      class="produto-seller"
      :class="{ 'is-link': !!produto.vendedor?.username_slug }"
      @click="emit('go-vendedor', produto.vendedor ?? null)"
    >
      <n-avatar
        v-if="produto.vendedor?.avatar_url"
        round
        :size="28"
        class="seller-avatar"
        :src="produto.vendedor.avatar_url"
        object-fit="cover"
      />
      <n-avatar v-else round :size="28" class="seller-avatar">{{ initialsFromUser(produto.vendedor) }}</n-avatar>
      <span class="produto-seller-nome">{{ nomeUser(produto.vendedor) }}</span>
    </div>

    <!-- Photo carousel + provenance slides. -->
    <n-carousel
      v-if="produto.imagens.length > 0 || provSlides.length > 0"
      :show-dots="(produto.imagens.length + provSlides.length) > 1"
      :show-arrow="(produto.imagens.length + provSlides.length) > 1"
      :autoplay="false"
      class="produto-carousel"
    >
      <div
        v-for="img in produto.imagens"
        :key="img.id"
        class="produto-carousel-slide"
        @click="onVerProduto"
      >
        <img :src="img.imagem_url ?? ''" :alt="produto.titulo ?? 'Produto'" />
      </div>
      <div
        v-for="s in provSlides"
        :key="s.kind"
        class="produto-carousel-slide produto-prov-slide"
        @click="emit('ver-provenancia', { kind: s.kind, id: s.id })"
      >
        <img v-if="s.imagem_url" :src="s.imagem_url" :alt="s.label" />
        <div v-else class="produto-prov-noimg" />
        <div class="produto-prov-overlay">
          <n-icon :size="52" class="produto-prov-icon">
            <svg v-if="s.kind === 'plantio'" viewBox="0 0 24 24"><path fill="currentColor" d="M17,8C8,10 5.9,16.17 3.82,21.34L5.71,22L6.66,19.7C7.14,19.87 7.64,20 8,20C19,20 22,3 22,3C21,5 14,5.25 9,6.25C4,7.25 2,11.5 2,13.5C2,15.5 3.75,17.25 3.75,17.25C7,8 17,8 17,8Z"/></svg>
            <svg v-else viewBox="0 0 24 24"><path fill="currentColor" d="M5,19A1,1 0 0,0 6,20H18A1,1 0 0,0 19,19C19,18.79 18.93,18.59 18.82,18.43L13,8.35V4H11V8.35L5.18,18.43C5.07,18.59 5,18.79 5,19M6,22A3,3 0 0,1 3,19C3,18.4 3.18,17.84 3.5,17.37L9,7.81V6A1,1 0 0,1 8,5V4A2,2 0 0,1 10,2H14A2,2 0 0,1 16,4V5A1,1 0 0,1 15,6V7.81L20.5,17.37C20.82,17.84 21,18.4 21,19A3,3 0 0,1 18,22H6Z"/></svg>
          </n-icon>
          <span class="produto-prov-label">{{ s.label }}</span>
        </div>
      </div>
    </n-carousel>
    <div v-else class="produto-carousel produto-carousel-empty" @click="onVerProduto">
      <span class="produto-emoji">🧺</span>
    </div>

    <div class="produto-info">
      <div class="produto-titulo-row">
        <div class="produto-titulo" :class="{ clickable }" @click="onVerProduto">
          {{ produto.titulo ?? 'Produto' }}
        </div>
        <!-- Optional action beside the title (e.g. the detail page's share button). -->
        <slot name="title-action" />
      </div>

      <div class="produto-preco">
        <template v-if="variantesCount > 1">
          <span class="produto-preco-desde">desde</span>
          {{ formatBRL(produto.preco_min) }}<span class="produto-unidade"> · {{ variantesCount }} opções</span>
        </template>
        <template v-else>
          {{ formatBRL(produto.preco) }}<span class="produto-unidade"> / {{ produto.unidade ?? 'un' }}</span>
        </template>
      </div>

      <p v-if="produto.descricao" class="produto-descricao">{{ produto.descricao }}</p>

      <n-button
        v-if="podeFalar"
        size="tiny"
        tertiary
        class="falar-vendedor"
        @click.stop="emit('conversar', produto)"
      >
        💬 Falar com vendedor
      </n-button>

      <!-- Rating summary + reviews toggle. -->
      <div v-if="showReviews" class="produto-rating-row">
        <span v-if="produto.avaliacao_count" class="produto-nota">
          ★ {{ produto.avaliacao_media?.toFixed(1) }} ({{ produto.avaliacao_count }})
        </span>
        <span v-else class="produto-nota muted">Sem avaliações</span>
        <n-button
          v-if="produto.avaliacao_count > 0"
          text size="tiny"
          class="ver-avaliacoes"
          @click="toggleReviews"
        >
          {{ reviewsAberto ? 'Ocultar avaliações ▴' : 'Ver avaliações ▾' }}
        </n-button>
      </div>

      <!-- Inline "Sua nota" widget — only for non-owner viewers. -->
      <div
        v-if="showAvaliar && !isOwn && (authStore.user || comprou)"
        class="produto-avaliar-row"
        :class="{ 'is-disabled': !comprou }"
      >
        <template v-if="comprou">
          <span class="produto-avaliar-label">Sua nota:</span>
          <n-rate
            size="small"
            :value="minhaNotaLocal"
            @update:value="(v: number | null) => abrirAvaliarModal(v ?? 0)"
          />
        </template>
        <template v-else>
          <span class="produto-avaliar-label">Só quem comprou pode avaliar</span>
        </template>
      </div>

      <!-- Inline reviews — fetched on first expand, cached per card. -->
      <div v-if="showReviews && reviewsAberto" class="avaliacoes-inline">
        <n-spin v-if="loadingReviews" size="small" />
        <template v-else-if="reviews?.avaliacoes?.length">
          <div v-for="a in reviews.avaliacoes" :key="a.id" class="avaliacao-item">
            <div class="avaliacao-topo">
              <span class="avaliacao-estrelas">{{ '★'.repeat(a.nota) }}{{ '☆'.repeat(5 - a.nota) }}</span>
              <span class="avaliacao-autor">{{ nomeUser(a.autor) }}</span>
            </div>
            <div v-for="c in a.comentarios" :key="c.id" class="avaliacao-comentario">
              <strong>{{ nomeUser(c.autor) }}:</strong> {{ c.comentario }}
            </div>
          </div>
        </template>
        <div v-else class="muted">Sem avaliações.</div>
      </div>

      <!-- Cart stepper — single-variant inline; multi-variant opens the product. -->
      <div v-if="showStepper" class="produto-acoes-inline">
        <template v-if="variantesCount > 1">
          <n-button
            size="small"
            type="primary"
            :disabled="produto.quantidade_disponivel < 1"
            @click="onVerProduto"
          >
            Ver opções ({{ variantesCount }})
          </n-button>
        </template>
        <n-input-number
          v-else
          :value="stepperValue"
          :min="0"
          :max="Math.max(0, produto.quantidade_disponivel)"
          :disabled="produto.quantidade_disponivel < 1"
          :show-button="true"
          button-placement="both"
          :input-props="numericKeypadInput"
          size="small"
          style="width: 130px;"
          @update:value="onStepperChange"
        />
      </div>

      <!-- Extra content below the card body (e.g. the detail page's buy flow). -->
      <slot name="footer" />
    </div>

    <!-- ══════════════ AVALIAR MODAL ══════════════ -->
    <n-modal
      v-model:show="showAvaliarModal"
      preset="card"
      :title="`Avaliar — ${produto.titulo ?? ''}`"
      style="width: 92vw; max-width: 440px;"
    >
      <div class="avaliar-modal-row">
        <span class="avaliar-modal-label">Sua nota</span>
        <n-rate
          :value="avaliarNota"
          size="large"
          :allow-half="false"
          @update:value="(v: number | null) => (avaliarNota = v ?? 0)"
        />
      </div>
      <div class="avaliar-modal-row stacked">
        <span class="avaliar-modal-label">
          Comentário <span class="avaliar-modal-opt">(opcional)</span>
        </span>
        <n-input
          v-model:value="avaliarComentario"
          type="textarea"
          placeholder="Conte o que achou do produto…"
          :autosize="{ minRows: 3, maxRows: 6 }"
          :maxlength="600"
          show-count
        />
      </div>
      <template #footer>
        <div class="avaliar-modal-actions">
          <n-button @click="showAvaliarModal = false">Cancelar</n-button>
          <n-button
            type="primary"
            :disabled="!avaliarNota"
            :loading="enviandoAvaliacao"
            @click="confirmarAvaliacao"
          >
            Enviar avaliação
          </n-button>
        </div>
      </template>
    </n-modal>

    <!-- ══════════════ DENÚNCIA MODAL ══════════════ -->
    <n-modal
      v-model:show="showDenunciaModal"
      preset="card"
      :title="`Denunciar ${produto.titulo ?? 'produto'}`"
      style="width: 92vw; max-width: 460px;"
    >
      <p class="modal-sub" style="margin-bottom: 12px;">
        Denúncias são revisadas pela moderação. Use esta opção quando o anúncio
        for ofensivo ou estiver desrespeitando a legislação brasileira de
        sementes (Lei nº 10.711/2003).
      </p>
      <n-form-item label="Motivo" :show-feedback="false" style="margin-bottom: 12px;">
        <n-radio-group v-model:value="denunciaMotivo">
          <n-space vertical>
            <n-radio value="ofensivo">Conteúdo ofensivo</n-radio>
            <n-radio value="sementes_ilegais">Venda ilegal de sementes (Lei 10.711/2003)</n-radio>
            <n-radio value="outro">Outro</n-radio>
          </n-space>
        </n-radio-group>
      </n-form-item>
      <n-form-item
        :label="denunciaMotivo === 'outro' ? 'Detalhamento (obrigatório)' : 'Detalhamento (opcional)'"
        :show-feedback="false"
      >
        <n-input
          v-model:value="denunciaDetalhe"
          type="textarea"
          :rows="3"
          maxlength="2000"
          show-count
          placeholder="O que você quer relatar?"
        />
      </n-form-item>
      <n-space justify="end" style="margin-top: 16px;">
        <n-button @click="showDenunciaModal = false">Cancelar</n-button>
        <n-button
          type="error"
          :loading="denunciando"
          :disabled="!denunciaMotivo || (denunciaMotivo === 'outro' && !denunciaDetalhe.trim())"
          @click="confirmarDenuncia"
        >
          Enviar denúncia
        </n-button>
      </n-space>
    </n-modal>
  </div>
</template>

<style scoped lang="sass">
.produto-card
  position: relative
  background-color: rgba(255, 255, 255, 0.04)
  border-radius: 8px
  overflow: hidden

// Seller header row on top of the card.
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

// Photo carousel — `:deep` reaches into n-carousel's internals so its slide
// container honours the fixed height and the images cover it.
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

// Provenance slide overlay.
.produto-prov-noimg
  width: 100%
  height: 200px
  background-color: rgba(255, 255, 255, 0.06)

.produto-prov-overlay
  position: absolute
  inset: 0
  display: flex
  flex-direction: column
  align-items: center
  justify-content: center
  gap: 10px
  text-align: center
  background: rgba(0, 0, 0, 0.5)

.produto-prov-icon
  color: #fff
  filter: drop-shadow(0 1px 4px rgba(0, 0, 0, 0.6))

.produto-prov-label
  color: #fff
  font-weight: 800
  font-size: 1.7rem
  line-height: 1.1
  letter-spacing: 0.3px
  text-shadow: 0 2px 6px rgba(0, 0, 0, 0.7)

.produto-info
  padding: 8px 10px

.produto-titulo-row
  display: flex
  align-items: flex-start
  justify-content: space-between
  gap: 8px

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

.produto-preco-desde
  font-size: 0.7rem
  color: rgba(255, 255, 255, 0.5)
  font-weight: 400
  margin-right: 4px
  text-transform: uppercase
  letter-spacing: 0.5px

.produto-descricao
  font-size: 0.82rem
  color: rgba(255, 255, 255, 0.65)
  margin: 6px 0 4px
  white-space: pre-wrap
  display: -webkit-box
  -webkit-line-clamp: 4
  -webkit-box-orient: vertical
  overflow: hidden

.falar-vendedor
  margin: 2px 0 6px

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

.produto-avaliar-row
  display: flex
  align-items: center
  gap: 8px
  margin-top: 4px

  &.is-disabled .produto-avaliar-label
    color: rgba(255, 255, 255, 0.4)
    font-style: italic

.produto-avaliar-label
  font-size: 0.78rem
  color: rgba(255, 255, 255, 0.6)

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

.denunciar-icon-btn
  position: absolute
  top: 10px
  right: 10px
  z-index: 2

// Avaliar modal layout.
.avaliar-modal-row
  display: flex
  align-items: center
  gap: 10px
  margin-bottom: 14px

  &.stacked
    flex-direction: column
    align-items: stretch
    gap: 6px

.avaliar-modal-label
  font-size: 0.86rem
  color: rgba(255, 255, 255, 0.85)

.avaliar-modal-opt
  font-size: 0.78rem
  color: rgba(255, 255, 255, 0.5)
  font-weight: normal

.avaliar-modal-actions
  display: flex
  justify-content: flex-end
  gap: 8px

.modal-sub
  font-size: 0.85rem
  color: rgba(255, 255, 255, 0.6)
</style>
