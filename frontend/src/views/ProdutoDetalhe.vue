<script setup lang="ts">
// Dedicated, shareable page for a single marketplace listing (/produto/:id).
// The card visual (seller header, carousel + provenance slides, title, price,
// description, rating + reviews) is the shared ProdutoCard so it looks exactly
// like the Mercado storefront card. The page adds, through the card's #footer /
// #title-action slots: variant picker, cart stepper, share, and an "Ir para o
// carrinho" CTA. The purchase itself (endereço, frete, Pix) is NOT closed here —
// it happens in the cart modal (Mercado.vue), the single checkout for the app.
//
// Links de "Compras/Vendas feitas" apontam para cá mesmo quando o anúncio já
// saiu do ar — nesse caso a página mostra o STATUS (pausado / aguardando
// aprovação / fora do horário / sem estoque) e trava o carrinho e a compra.
import { ref, computed, onMounted, watch } from 'vue'
import { useBackButtonClose } from '../utils/backButtonClose'
import { useRoute, useRouter } from 'vue-router'
import { useMessage, useThemeVars } from 'naive-ui'
import { api } from '../utils/api'
import { useCartStore } from '../stores/CartStore'
import { useLocalizacaoComprador } from '../stores/LocalizacaoCompradorStore'
import { compartilharLink, precoBRL } from '../utils/compartilhar'
import { useChatStore } from '../stores/ChatStore'
import { useAuthStore } from '../stores/AuthStore'
import NavVisitante from '../components/NavVisitante.vue'
import ProdutoCard from '../components/ProdutoCard.vue'
import BotaoCompartilhar from '../components/BotaoCompartilhar.vue'
import ChatModal from '../components/ChatModal.vue'
import IconeAba from '../components/IconeAba.vue'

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
  grupo_vendedor?: { id: string; username_slug: string | null; nome: string | null } | null;
  avaliacao_media: number | null; avaliacao_count: number;
  vendedor_avaliacao_media: number | null; vendedor_avaliacao_count: number;
  atividade_ids: string[];
  atividades: AtividadeRef[];
  // Disponibilidade agora (getById): fora do horário de pedidos do vendedor /
  // anúncio de grupo ainda sem aprovação.
  fora_da_janela?: boolean;
  aprovacao_pendente?: boolean;
}
/** Proveniência: as atividades (plantio/colheita/fabricação) de que o produto veio (N:N). */
interface AtividadeRef {
  id: string; tipo: 'plantio' | 'colheita' | 'fabricacao'; subtipo?: string | null; data?: string | null;
  especie_nome: string | null; imagem_url?: string | null; lote?: string | null; taxa_germinacao?: number | string | null
}

const route = useRoute()
const router = useRouter()
const message = useMessage()
const cartStore = useCartStore()
// Localização pinada na vitrine — reaproveitada aqui para os selos de entrega
// local / retirada refletirem a mesma área atendida.
const localizacao = useLocalizacaoComprador()
const chatStore = useChatStore()
// A página é pública: deslogado mostra o card com "Entrar para comprar" (é
// para cá que o link compartilhado de um anúncio manda); logado, o card
// completo com stepper e carrinho.
const authStore = useAuthStore()

// Cart stepper updates only via the +/- buttons. `readonly` on the native input
// suppresses the mobile soft-keyboard (and free typing) while keeping the
// component's own `readonly` prop false so the buttons stay live.
const noKeyboardInput = { readonly: true, inputmode: 'none' } as const

const produto = ref<Produto | null>(null)
const loading = ref(true)
const notFound = ref(false)
const variantSelId = ref<string | null>(null)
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
/** Faixa Produtos / Compras no menu de cima (a mesma das vitrines): volta ao Mercado na sub-aba tocada. */
function onMercadoSubtab(v: string | number) {
  router.push({ name: 'mercado', query: { aba: v === 'compras' ? 'compras' : 'produtos' } })
}
// Sinais + e − do stepper no mesmo azul `info` dos cards (ProdutoCard.estiloSinal).
const themeVars = useThemeVars()
const estiloSinal = computed(() => ({ color: themeVars.value.infoColor }))
// Uma rota para qualquer tipo de atividade (pública — o vínculo a promoveu).
function onVerProvenancia(payload: { kind: 'plantio' | 'colheita' | 'fabricacao'; id: string }) {
  router.push(`/atividades/${payload.id}`)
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

// ── Status do anúncio ───────────────────────────────────────────────────────
// Quando o anúncio não está comprável AGORA (o link pode ter vindo de uma
// compra antiga), a página mostra o motivo e desliga carrinho + compra.
const statusIndisponivel = computed<string | null>(() => {
  const p = produto.value
  if (!p) return null
  if (!p.ativo) return 'Este anúncio foi pausado ou removido pelo vendedor — não está mais à venda.'
  if (p.aprovacao_pendente) return 'Este anúncio aguarda a aprovação do grupo — ainda não está à venda.'
  if (p.fora_da_janela) return 'O vendedor está fora do horário de pedidos agora. Volte mais tarde!'
  if ((p.quantidade_disponivel ?? 0) < 1) return 'Sem estoque no momento.'
  return null
})
const podeComprar = computed(() => statusIndisponivel.value === null && estoque.value > 0)

// The cart stepper's value IS the selected variant's cart quantity (Mercado's
// model — +/- updates the cart live).
const cartQty = computed(() => (variantSel.value ? cartStore.quantityOf(variantSel.value.id) : 0))
async function setCartQty(v: number | null) {
  const p = produto.value; const variante = variantSel.value
  if (!p || !variante || !podeComprar.value) return
  const anterior = cartStore.quantityOf(variante.id)
  const res = await cartStore.setQuantity(
    { id: p.id, titulo: p.titulo, vendedor: p.vendedor, grupo_vendedor: p.grupo_vendedor ?? null, perecivel: (p as any).perecivel ?? null, vendedor_perfil_fiscal: (p as any).vendedor_fiscal?.perfil_fiscal ?? null },
    { id: variante.id, unidade: variante.unidade, quantidade_por_unidade: variante.quantidade_por_unidade, rotulo: variante.rotulo, preco: variante.preco, disponivel: variante.disponivel },
    v,
  )
  if (!res.ok) { message.error(res.error ?? 'Não foi possível atualizar o carrinho'); return }
  if (typeof v === 'number' && Number.isFinite(v) && v > anterior) {
    message.success(`"${p.titulo ?? 'Item'}" adicionado ao carrinho`)
  }
}

// ── Deslogado: "Entrar para comprar" ────────────────────────────────────────
// Mesmo destino pós-login dos cards deslogados: a vitrine de quem vende
// (grupo antes da pessoa) rolada até este anúncio; sem vitrine, esta página.
function entrarParaComprar() {
  const p = produto.value
  if (!p) return
  const g = p.grupo_vendedor?.username_slug
  const u = p.vendedor?.username_slug
  const vitrine = g ? `/g/${encodeURIComponent(g)}` : u ? `/u/${encodeURIComponent(u)}` : null
  const redirect = vitrine ? `${vitrine}?produto=${encodeURIComponent(p.id)}` : `/produto/${p.id}`
  router.push({ name: 'login', query: { tab: 'entrar', redirect } })
}

// ── Ir para o carrinho ──────────────────────────────────────────────────────
// Mesmo gesto do CartIcon do top menu: marca a intenção ANTES de navegar (o
// modal mora em Mercado.vue e abre assim que a view monta).
function irParaCarrinho() {
  cartStore.showModal = true
  if (route.name !== 'mercado') void router.push({ name: 'mercado' })
}

async function carregar(id: string) {
  loading.value = true
  notFound.value = false
  try {
    // Mesmo pin da vitrine: sem ele o backend não sabe se entrega local e
    // retirada no local alcançam este comprador, e o selo fica "a confirmar".
    const params = new URLSearchParams()
    localizacao.aplicarParams(params)
    const qs = params.toString()
    // Logado, o endpoint autenticado (traz "minha nota" etc.); deslogado, o público.
    const base = authStore.isAuthenticated ? '/auth/produtos' : '/produtos'
    const r = await api.get(`${base}/${id}${qs ? `?${qs}` : ''}`)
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

/**
 * Texto que vai junto do link no WhatsApp: "Tomate, R$ 8,00 por kg, de Dona
 * Maria". Menor preço entre as variantes ativas; "a partir de" quando há
 * mais de um preço. Mesma regra da prévia do link na API (textoDePreco).
 */
function textoParaCompartilhar(): string | null {
  const p = produto.value
  if (!p) return null
  const ativas = (p.variantes ?? []).filter((v) => v.preco != null && v.ativo !== false)
  let preco: string | null = null
  if (ativas.length) {
    const barata = ativas.reduce((a, b) => ((a.preco ?? Infinity) <= (b.preco ?? Infinity) ? a : b))
    const medida = barata.rotulo
      ?? (barata.unidade
        ? (Number(barata.quantidade_por_unidade ?? 1) === 1
          ? barata.unidade
          : `${Number(barata.quantidade_por_unidade).toLocaleString('pt-BR', { maximumFractionDigits: 3 })} ${barata.unidade}`)
        : null)
    const valor = precoBRL(barata.preco)
    const base = medida ? `${valor} por ${medida}` : valor
    preco = new Set(ativas.map((v) => v.preco)).size > 1 ? `a partir de ${base}` : base
  }
  const quem = p.grupo_vendedor?.nome ?? p.vendedor?.nome ?? null
  const partes = [p.titulo ?? 'Anúncio', preco, quem ? `de ${quem}` : null].filter(Boolean)
  return `${partes.join(', ')}. Veja na Feirinha Top:`
}

async function compartilhar() {
  const url = window.location.href
  const r = await compartilharLink({ titulo: produto.value?.titulo ?? 'Produto', texto: textoParaCompartilhar(), url })
  if (r === 'copiado') message.success('Link copiado! É só colar no WhatsApp.')
  else if (r === 'falhou') message.info(url, { duration: 10000 }) // não deu para copiar — mostra para copiar na mão
}

onMounted(() => { void carregar(String(route.params.id)) })
// Support client-side navigation between two product pages.
watch(() => route.params.id, (id) => { if (id) carregar(String(id)) })

// Phone/browser Back closes these modals instead of navigating away.
useBackButtonClose(showChat)
</script>

<template>
  <div class="produto-page">
    <!-- Deslogado: a navegação Entrar / Feirinha Top / Usuários, como nas
         vitrines públicas — a página fica sob a aba Feirinha Top. -->
    <NavVisitante v-if="!authStore.isAuthenticated" aba="produtos" />

    <!-- Logado: a mesma faixa Produtos / Compras que as vitrines (pessoa e
         grupo) montam no menu de cima: a página do anúncio é parte do Mercado
         e lê como aninhada nele. Substitui o antigo "← Voltar à feirinha". -->
    <Teleport v-if="authStore.isAuthenticated" to="#topmenu-actions-slot">
      <n-tabs value="produtos" type="line" justify-content="space-evenly" class="produto-mercado-subtabs" @update:value="onMercadoSubtab">
        <n-tab-pane name="produtos">
          <template #tab>
            <!-- "produtos" já é a sub-aba ativa; o n-tabs não emite nada ao
                 tocar nela, então o click direto manda à feirinha geral. -->
            <n-icon :size="20" title="Sementes & Produtos" style="vertical-align: middle;" @click="onMercadoSubtab('produtos')">
              <svg viewBox="0 0 24 24">
                <path fill="currentColor" fill-rule="evenodd" d="M12,1A11,11 0 1,0 12,23A11,11 0 1,0 12,1ZM18.6,11.4C18.6,10.73 18.06,10.2 17.4,10.2H13.61L14.18,7.46C14.2,7.4 14.2,7.33 14.2,7.27C14.2,7.02 14.1,6.79 13.94,6.63L13.3,6L9.35,9.95C9.13,10.17 9,10.47 9,10.8V16.8A1.2,1.2 0 0,0 10.2,18H15.6C16.1,18 16.52,17.7 16.7,17.27L18.52,13.04C18.57,12.9 18.6,12.76 18.6,12.6V11.4M5.4,18H7.8V10.8H5.4V18Z" />
              </svg>
            </n-icon>
          </template>
        </n-tab-pane>
        <n-tab-pane name="compras">
          <template #tab>
            <n-icon :size="20" title="Compras feitas" style="vertical-align: middle;">
              <svg viewBox="0 0 24 24"><path fill="currentColor" d="M5,6H23V18H5V6M14,9A3,3 0 0,1 17,12A3,3 0 0,1 14,15A3,3 0 0,1 11,12A3,3 0 0,1 14,9M9,8A2,2 0 0,1 7,10V14A2,2 0 0,1 9,16H19A2,2 0 0,1 21,14V10A2,2 0 0,1 19,8H9M1,10H3V20H19V22H1V10Z"/></svg>
            </n-icon>
          </template>
        </n-tab-pane>
      </n-tabs>
    </Teleport>

    <n-spin v-if="loading" />
    <n-empty v-else-if="notFound || !produto" description="Produto não encontrado — o anúncio pode ter sido removido" />

    <!--
      The card shell matches Mercado exactly. `clickable=false` (we're already on
      the product page), `show-stepper=false` and `show-avaliar=false` because the
      rating lives elsewhere and the stepper is rendered below with the variant
      picker; the footer slot ends in the "Ir para o carrinho" CTA — checkout
      (endereço, frete, Pix) happens in the cart modal.
    -->
    <ProdutoCard
      v-else
      :produto="produto"
      :clickable="false"
      :show-stepper="false"
      :show-avaliar="false"
      :show-falar="authStore.isAuthenticated || !!(produto as any).contato_whatsapp"
      :show-denounce="authStore.isAuthenticated"
      :show-reviews="authStore.isAuthenticated"
      @go-vendedor="verVendedor"
      @go-grupo="goToGrupo"
      @ver-provenancia="onVerProvenancia"
      @conversar="conversar"
    >
      <template #title-action>
        <BotaoCompartilhar titulo="Compartilhar este anúncio" @click="compartilhar" />
      </template>

      <!-- Deslogado: só o convite para entrar, como nos cards das vitrines
           públicas. Depois do login, cai na vitrine de quem vende, rolada
           até este anúncio. -->
      <template v-if="!authStore.isAuthenticated" #footer>
        <n-button size="small" type="info" ghost class="cta-entrar" data-test="cta-entrar" @click="entrarParaComprar">
          Entrar para comprar
        </n-button>
      </template>

      <template v-else #footer>
        <!-- Status: anúncio pausado / aguardando aprovação / fora do horário /
             sem estoque — mostra o motivo e trava carrinho + compra. -->
        <n-alert
          v-if="statusIndisponivel"
          type="warning"
          :show-icon="true"
          style="margin-top: 10px;"
        >
          {{ statusIndisponivel }}
        </n-alert>

        <!-- Variant picker (multi-variant) or a simple stock line. -->
        <div v-if="(produto.variantes?.length ?? 0) > 1" class="variantes">
          <label class="campo-label">Escolha a variante</label>
          <n-radio-group v-model:value="variantSelId" size="small">
            <n-space vertical :size="6" style="width: 100%;">
              <n-radio v-for="v in produto.variantes" :key="v.id" :value="v.id" :disabled="v.disponivel < 1 || !v.ativo || !podeComprar" style="width: 100%;">
                <span class="variante-row">
                  <span>{{ v.rotulo ?? (v.quantidade_por_unidade != null ? `${v.quantidade_por_unidade} ${v.unidade}` : v.unidade) }}</span>
                  <span>{{ formatBRL(v.preco) }}</span>
                  <span class="muted">{{ v.disponivel }} em estoque</span>
                </span>
              </n-radio>
            </n-space>
          </n-radio-group>
        </div>

        <!-- Add to cart — same stepper layout as the Mercado card. -->
        <div class="produto-acoes-inline">
          <n-input-number
            :value="cartQty"
            :min="0"
            :max="Math.max(0, estoque)"
            :disabled="estoque < 1 || !podeComprar"
            :show-button="true"
            button-placement="both"
            :input-props="noKeyboardInput"
            size="small"
            style="width: 140px;"
            @update:value="setCartQty"
          >
            <!-- Mesmos sinais dos outros cards: texto em negrito, azul, em círculo. -->
            <template #minus-icon><span class="stepper-sinal" :style="estiloSinal">−</span></template>
            <template #add-icon><span class="stepper-sinal" :style="estiloSinal">+</span></template>
          </n-input-number>
        </div>

        <!-- Sem checkout aqui: o fechamento (endereço, frete, Pix) é do
             carrinho — o mesmo do top menu, com o mesmo ícone. -->
        <!-- Mesmo esquema do "Entrar para comprar" das vitrines: fundo preto,
             letras e borda azuis, largura do texto, centralizado. -->
        <n-button
          type="info"
          ghost
          size="small"
          class="cta-carrinho"
          data-test="ir-para-carrinho"
          @click="irParaCarrinho"
        >
          <span class="cta-carrinho-conteudo">
            <IconeAba nome="carrinho" />
            Ir para o carrinho
            <template v-if="cartStore.cartCount > 0"> · {{ cartStore.cartCount }} item(ns)</template>
          </span>
        </n-button>
      </template>
    </ProdutoCard>

    <ChatModal v-if="authStore.isAuthenticated" v-model:show="showChat" />
  </div>
</template>

<style scoped lang="sass">
.produto-page
  max-width: 480px
  margin: 0 auto
  padding: 12px 16px 48px

// Faixa teleportada para o TopMenu — mesmas medidas da das vitrines
// (estilos escopados viajam com o markup teleportado, por isso moram aqui).
.produto-mercado-subtabs
  flex: 1
  min-width: 0

  :deep(.n-tabs-nav)
    padding-bottom: 0

  :deep(.n-tabs-tab)
    padding-left: 6px
    padding-right: 6px

// Footer-slot controls (variant picker + stepper + "Ir para o carrinho"). The
// card visual itself is styled inside ProdutoCard.vue.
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

  // No limite (0 ou estoque) o Naive apaga só aquele botão por opacidade; os
  // dois sinais ficam no mesmo tom, como nos outros cards. O esmaecimento vale
  // só quando o stepper inteiro está desabilitado (sem estoque / indisponível).
  :deep(.n-input-number .n-input:not(.n-input--disabled) .n-button--disabled)
    opacity: 1

// Mesmo desenho dos sinais do ProdutoCard: círculo da própria cor em volta
// do + e do −, texto em negrito.
.stepper-sinal
  display: inline-flex
  align-items: center
  justify-content: center
  width: 20px
  height: 20px
  border-radius: 50%
  border: 1.5px solid currentColor
  box-sizing: border-box
  font-weight: 700
  font-size: 1rem
  line-height: 1

// "Ir para o carrinho" (logado) e "Entrar para comprar" (deslogado) no mesmo
// esquema dos cards das vitrines: fundo preto, letras e borda azuis, largura
// do texto, centralizado.
.cta-carrinho, .cta-entrar
  display: flex
  margin: 10px auto 0
  width: max-content
  background-color: rgb(24, 24, 28)

.cta-carrinho-conteudo
  display: inline-flex
  align-items: center
  gap: 0.45em
  .icone-aba
    font-size: 1.25em
</style>
