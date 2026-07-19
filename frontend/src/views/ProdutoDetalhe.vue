<script setup lang="ts">
// Dedicated, shareable page for a single marketplace listing (/produto/:id).
// The card visual (seller header, carousel + provenance slides, title, price,
// description, rating + reviews) is the shared ProdutoCard so it looks exactly
// like the Mercado storefront card. This page keeps its own richer buy flow —
// variant picker, "Comprar com PIX", inline PIX box, share — injected through
// the card's #footer / #title-action slots.
import { ref, computed, onMounted, watch } from 'vue'
import { useBackButtonClose } from '../utils/backButtonClose'
import { useRoute, useRouter } from 'vue-router'
import { useMessage } from 'naive-ui'
import { api } from '../utils/api'
import { useCartStore } from '../stores/CartStore'
import { copyText, canWebShare } from '../utils/clipboard'
import { useChatStore } from '../stores/ChatStore'
import ProdutoCard from '../components/ProdutoCard.vue'
import ChatModal from '../components/ChatModal.vue'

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
  plantio_id: string | null; colheita_id: string | null; processamento_id: string | null;
  plantio: ProvenanciaRef | null; colheita: ProvenanciaRef | null; processamento: ProvenanciaRef | null;
}
interface ProvenanciaRef {
  id: string; especie_nome: string | null; imagem_url?: string | null;
  data_plantio?: string | null; data_colheita?: string | null; data_processamento?: string | null
}
interface PixInfo { status: string; copia_cola: string | null; valor: number | null }

const route = useRoute()
const router = useRouter()
const message = useMessage()
const cartStore = useCartStore()
const chatStore = useChatStore()

// Cart stepper updates only via the +/- buttons. `readonly` on the native input
// suppresses the mobile soft-keyboard (and free typing) while keeping the
// component's own `readonly` prop false so the buttons stay live.
const noKeyboardInput = { readonly: true, inputmode: 'none' } as const

const produto = ref<Produto | null>(null)
const loading = ref(true)
const notFound = ref(false)
const variantSelId = ref<string | null>(null)
const comprando = ref(false)
const pix = ref<PixInfo | null>(null)
const showChat = ref(false)

function formatBRL(v: number | null | undefined): string {
  return v == null ? '—' : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}
function verVendedor(u: UserRef | null) {
  if (u?.username_slug) router.push({ name: 'user-profile', params: { slug: u.username_slug } })
}
function goToGrupo(g: { username_slug?: string | null } | null) {
  // Public grupo storefront (/g/:slug). Nothing to navigate to when the grupo
  // has no slug — older grupos may predate the slug field.
  if (!g?.username_slug) return
  router.push({ name: 'grupo-publico', params: { slug: g.username_slug } })
}
function verPlantio(id: string) { router.push({ name: 'plantio-detail', params: { plantioId: id } }) }
function verColheita(id: string) { router.push({ name: 'colheita-detail', params: { colheitaId: id } }) }
function verProcessamento(id: string) { router.push({ name: 'processamento-detail', params: { processamentoId: id } }) }
function onVerProvenancia(payload: { kind: 'plantio' | 'colheita' | 'processamento'; id: string }) {
  if (payload.kind === 'plantio') verPlantio(payload.id)
  else if (payload.kind === 'colheita') verColheita(payload.id)
  else verProcessamento(payload.id)
}
async function conversar(p: { vendedor?: { id: string } | null }) {
  if (!p.vendedor?.id) return
  const conv = await chatStore.openComVendedor(p.vendedor.id)
  if (!conv) { message.error('Não foi possível abrir a conversa'); return }
  showChat.value = true
}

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
  if (await copyText(pix.value.copia_cola)) message.success('Código PIX copiado')
  else message.error('Não foi possível copiar')
}
async function compartilhar() {
  const url = window.location.href
  // Web Share only works in a secure context; over http it's unavailable, so
  // fall back to copying (with a legacy fallback) and always tell the user.
  if (canWebShare()) {
    try { await navigator.share({ title: produto.value?.titulo ?? 'Produto', url }); return }
    catch (err) { if ((err as Error)?.name === 'AbortError') return }
  }
  const ok = await copyText(url)
  if (ok) message.success('Link copiado!')
  else message.info(url, { duration: 10000 }) // couldn't copy — show it to copy manually
}

onMounted(() => carregar(String(route.params.id)))
// Support client-side navigation between two product pages.
watch(() => route.params.id, (id) => { if (id) carregar(String(id)) })

// Phone/browser Back closes these modals instead of navigating away.
useBackButtonClose(showChat)
</script>

<template>
  <div class="produto-page">
    <button class="voltar" @click="router.push({ name: 'mercado' })">← Voltar à feirinha</button>

    <n-spin v-if="loading" />
    <n-empty v-else-if="notFound || !produto" description="Produto não encontrado" />

    <!--
      The card shell matches Mercado exactly. `clickable=false` (we're already on
      the product page), `show-stepper=false` and `show-avaliar=false` because the
      buy flow + rating live elsewhere; the footer slot carries the variant
      picker, the Comprar-com-PIX action and the inline PIX box.
    -->
    <ProdutoCard
      v-else
      :produto="produto"
      :clickable="false"
      :show-stepper="false"
      :show-avaliar="false"
      @go-vendedor="verVendedor"
      @go-grupo="goToGrupo"
      @ver-provenancia="onVerProvenancia"
      @conversar="conversar"
    >
      <template #title-action>
        <n-button quaternary size="tiny" @click="compartilhar">🔗 Compartilhar</n-button>
      </template>

      <template #footer>
        <!-- Variant picker (multi-variant) or a simple stock line. -->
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

        <!-- Add to cart — same stepper layout as the Mercado card. -->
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
      </template>
    </ProdutoCard>

    <ChatModal v-model:show="showChat" />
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

// Footer-slot controls (variant picker + buy + PIX). The card visual itself is
// styled inside ProdutoCard.vue.
.variantes
  margin-top: 6px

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

.estoque-linha
  font-size: 0.82rem
  color: rgba(255, 255, 255, 0.55)
  margin-top: 6px

.muted
  color: rgba(255, 255, 255, 0.5)

.produto-acoes-inline
  display: flex
  justify-content: center
  align-items: center
  gap: 10px
  margin-top: 10px

  :deep(.n-input__input-el)
    text-align: center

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
</style>
