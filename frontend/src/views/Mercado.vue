<template>
  <n-dialog-provider>
    <div class="mercado">
      <!--
        The top-level "Mercado" h1 was removed: each tab content area now
        carries its own `.view-titulo` heading (Produtos, Minhas compras,
        Meus anúncios, Minhas vendas), so a single shared title would just
        duplicate the per-view title beneath it. The page identity is
        already telegraphed by the active app-nav icon in TopMenu.
      -->

      <!-- ══════════════ COMPRAR ══════════════ -->
      <!-- A vitrine segue a LENTE: sem lente, a pessoa compra em seu nome;
           sob a lente do grupo, a pessoa compra EM NOME do grupo (CNPJ,
           endereço do grupo, nota fiscal obrigatória) — sem perguntar "como
           quem". As abas são as mesmas nos dois casos (Feirinha / Compras);
           o que muda é de quem é o pedido e de quem é a lista. -->
      <template v-if="modo === 'comprar'">
        <!--
          The 🛒 button used to live here; it moved into TopMenu's icons row
          (alongside notifications) where the CartIcon component now
          renders the count badge and opens this view's cart modal.
        -->
        <!--
          Teleported into TopMenu's `#topmenu-actions-slot` so the
          Produtos/Minhas-compras sub-tabs live in the *remaining space to
          the left of the cart/notif icons* — instead of taking their
          own strip beneath the menu. The teleport target sits inside the
          already-fixed `.containerDoContainer` from TopMenu.vue, so this
          strip pins to the top of the viewport for free; no separate
          sticky/scroll-hide logic needed here anymore.
        -->
        <ComprarAbas />
        <ComprarFeirinha v-if="comprarView === 'produtos'" />
        <ComprarPedidos v-else />
      </template>

      <!-- ══════════════ VENDER ══════════════ -->
      <template v-else>
        <VenderAbas />
        <VenderAnuncios v-if="venderView === 'anuncios'" />
        <VenderAprovar v-else-if="venderView === 'aprovar'" />
        <VenderEntregas v-else-if="venderView === 'entregas'" />
        <VenderEntregasHistorico v-else-if="venderView === 'entregas-historico'" />
        <VendasTravadasRepasse v-else-if="vendasTravadas" />
        <VenderVendas v-else />
      </template>
      <BarraInferior />
      <ModaisCompra />
      <ModaisAnuncio />
      <ModalNovoAnuncio />
      <ModalEditarAnuncio />
      <ModalCarrinho />
      <ModaisVenda />
      <ModaisEntrega />
      <ModalPagamentoPix />

    </div>
  </n-dialog-provider>
</template>

<script lang="ts">
// A tela do Mercado. Este arquivo só monta a tela: a lógica mora em
// src/views/mercado/useMercado*.ts (uma parte por assunto) e cada pedaço da
// tela mora numa seção de src/views/mercado/*.vue.
import { defineComponent } from 'vue'
import { useMercado } from './mercado/useMercado'
import ComprarAbas from './mercado/ComprarAbas.vue'
import ComprarFeirinha from './mercado/ComprarFeirinha.vue'
import ComprarPedidos from './mercado/ComprarPedidos.vue'
import VenderAbas from './mercado/VenderAbas.vue'
import VenderAnuncios from './mercado/VenderAnuncios.vue'
import VenderAprovar from './mercado/VenderAprovar.vue'
import VenderEntregas from './mercado/VenderEntregas.vue'
import VenderEntregasHistorico from './mercado/VenderEntregasHistorico.vue'
import VenderVendas from './mercado/VenderVendas.vue'
import VendasTravadasRepasse from './mercado/VendasTravadasRepasse.vue'
import BarraInferior from './mercado/BarraInferior.vue'
import ModalNovoAnuncio from './mercado/ModalNovoAnuncio.vue'
import ModalEditarAnuncio from './mercado/ModalEditarAnuncio.vue'
import ModaisAnuncio from './mercado/ModaisAnuncio.vue'
import ModalCarrinho from './mercado/ModalCarrinho.vue'
import ModalPagamentoPix from './mercado/ModalPagamentoPix.vue'
import ModaisCompra from './mercado/ModaisCompra.vue'
import ModaisVenda from './mercado/ModaisVenda.vue'
import ModaisEntrega from './mercado/ModaisEntrega.vue'

export default defineComponent({
  name: 'Mercado',
  components: {
    ComprarAbas, ComprarFeirinha, ComprarPedidos, VenderAbas, VenderAnuncios, VenderAprovar,
    VenderEntregas, VenderEntregasHistorico, VenderVendas, VendasTravadasRepasse, BarraInferior, ModalNovoAnuncio,
    ModalEditarAnuncio, ModaisAnuncio, ModalCarrinho, ModalPagamentoPix, ModaisCompra,
    ModaisVenda, ModaisEntrega,
  },
  // Devolve a lógica inteira: o template lê daqui e os testes da tela
  // (src/views/__tests__/Mercado.*.test.ts) também.
  setup: () => useMercado(),
})
</script>

<style scoped lang="sass">
.painel-venda
  width: min(100%, 45rem)
  margin: 0 auto
  padding: 0 12px

  :deep(.anunciar-row .n-button), :deep(.vendas-csv .n-button)
    max-width: 100%
    white-space: normal
    line-height: 1.3
    height: auto
    min-height: 40px
    padding-block: 8px
    font-size: .82rem

.mercado
  // App.vue's global `.filler` (5.5rem) is sized for a non-Mercado TopMenu —
  // its empty `.iconsRow` is ~32px. Mercado teleports an n-tabs strip into
  // that row, which pushes its height to ~46px (default n-tabs vertical
  // padding), leaving ~14px of bar overhanging the spacer. Without this
  // extra top-padding the first content row (the `.view-titulo` heading
  // for whichever sub-view is active) sits visually clipped under the
  // iconsRow. 1.25rem (20px) covers the overhang with a hair of breathing
  // room. Trimming the n-tabs padding further (see `.mercado-subtabs`
  // below) would shrink the bar but risks breaking the line indicator
  // alignment — the extra padding here is the safer lever.
  padding-top: 1.25rem
  padding-bottom: 20px

// Per-view title at the top of each tab's content (Produtos, Minhas
// compras, Meus anúncios, Minhas vendas). Same values AtualizarPlanta.vue
// uses on its `<h1 class="titulo">Perfil da espécie</h1>` — class-scoped
// here so the rule doesn't accidentally re-style other h1s elsewhere on
// the page (e.g. inside modal cards).
.view-titulo
  color: white
  text-align: center
  font-weight: bold
  font-size: 1.3rem
  margin-top: 0.5rem
  margin-bottom: 0.22rem

.sub-toggle
  display: flex
  gap: 8px
  justify-content: center
  flex-wrap: wrap
  margin-bottom: 10px

// Sub-tab strip shared by Comprar (Produtos / Minhas compras) and Vender
// (Meus anúncios / Minhas vendas + "+ Anunciar"). Sticky-pinned just below
// the fixed TopMenu (~80px tall) so it's always at the top of the viewport
// whenever it's visible; collapses with a smooth `max-height` transition
// when `hideTabs` is true so the page content slides up into the freed
// space; on any upward scroll the strip re-expands right where the user is
// looking (the top of the screen) instead of wherever document flow would
// place it. Background matches TopMenu's dark band so the strip reads as
// an extension of the top chrome while stuck. The 160px max-height is sized
// to fit the Vender layout (tabs row + "+ Anunciar" row); max-height is an
// upper bound for the transition so the Comprar side (tabs only) is fine.
.subtabs-strip
  position: sticky
  top: 80px
  z-index: 50
  background-color: rgb(24, 24, 28)
  overflow: hidden
  max-height: 160px
  opacity: 1
  transition: max-height 0.25s ease, opacity 0.25s ease

  &.subtabs-hidden
    max-height: 0
    opacity: 0

// Seller header row on top of the card. `is-link` is only present when the
// seller has a username_slug (and so a profile to navigate to); grupo-sellers
// without a slug get the same visual but no pointer cursor / hover.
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

// Photo carousel — same shape as MinhasPlantas's `.planta-carousel`. The
// `:deep` selector reaches into n-carousel's portaled internals so its slide
// container honours the fixed height and the images cover it.
// These `:deep` rules reach into the ProdutoCard children on the shelf, so they
// have to track that component's carousel styling — a stale fixed height here
// would put the cropped 200px landscape frame back on this page only. Sizing
// now comes from `` + the global `.carousel-fit*` classes.
:deep(.produto-carousel)
  width: 100%
  min-height: 200px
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
  background-color: rgba(255, 255, 255, 0.05)

.produto-carousel-slide
  cursor: pointer

.produto-carousel-empty
  display: flex
  align-items: center
  justify-content: center
  height: 200px
  background-color: rgba(255, 255, 255, 0.05)

  .produto-emoji
    font-size: 3rem

.produto-info
  padding: 8px 10px

.produto-titulo
  font-weight: 600
  font-size: 0.9rem
  // Match the top-menu inactive-tab text color used in TopMenu.vue's
  // `.iconsRow`, so titles sit in the same visual register as the menu icons.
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

// Multi-variant "desde R$ X" prefix — smaller and dimmer so the price still
// reads as the headline number, with "desde" as context.
.produto-preco-desde
  font-size: 0.7rem
  color: rgba(255, 255, 255, 0.5)
  font-weight: 400
  margin-right: 4px
  text-transform: uppercase
  letter-spacing: 0.5px

// Phase A variant picker (rendered inside the produto modal when N > 1).
// Each radio is one row laid out as: rotulo (flex-1) · preço (bold) · stock.
.variante-picker
  margin-top: 12px

  :deep(.n-radio)
    width: 100%
    padding: 4px 6px

  :deep(.n-radio__label)
    width: 100%

.variante-row
  display: flex
  align-items: baseline
  gap: 10px
  width: 100%

.variante-label
  flex: 1
  min-width: 0
  font-size: 0.9rem

.variante-preco
  color: #36ad6a
  font-weight: 700
  font-size: 0.95rem
  white-space: nowrap

.variante-stock
  font-size: 0.72rem
  color: rgba(255, 255, 255, 0.5)
  white-space: nowrap

// New: inline description shown below price on every card. Pre-wrap honours
// real line breaks; the listing is dense, so we cap visible height to 4 lines
// with an ellipsis and let users open the modal for the full text.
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

.produto-rating-row
  display: flex
  align-items: center
  gap: 10px
  flex-wrap: wrap
  margin-top: 6px

.ver-avaliacoes
  font-size: 0.78rem

// Inline "Sua nota" rate widget — sits just under the rating summary on the
// card, but only renders for products the current user has actually bought
// (see `comprouProduto` in the script). Compact label + small n-rate stars.
.produto-avaliar-row
  display: flex
  align-items: center
  gap: 8px
  margin-top: 4px

  // Logged-in non-buyer state — dim everything so it doesn't compete with
  // the live widgets on neighbouring cards but is still readable as the
  // explanation it is.
  &.is-disabled .produto-avaliar-label
    color: rgba(255, 255, 255, 0.4)
    font-style: italic

.produto-avaliar-label
  font-size: 0.78rem
  color: rgba(255, 255, 255, 0.6)

// "Avaliar produto" modal layout — two stacked field-rows + a right-aligned
// action footer. Stars row stays inline (label + rate side-by-side); the
// comment row stacks the label on top so the textarea gets full width.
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

// Cart-line stepper row at the bottom of every card. Centered horizontally
// (label removed) so the `[ − ] N [ + ]` widget sits in the middle of the
// card. The `:deep` selector centers the digit *inside* n-input-number — by
// default naive-ui left-aligns it, which looks off-balance between the two
// buttons.
.produto-acoes-inline
  display: flex
  justify-content: center
  align-items: center
  margin-top: 10px

  :deep(.n-input__input-el)
    text-align: center

// Denounce affordance — same Naive UI shape as MinhasPlantas's trash-can
// buttons (`<n-button text size="small" type="error">` with a 16px SVG in
// the `#icon` slot). All we add over that pattern is the absolute corner
// pinning so the icon sits at the top-right of `.produto-card` (which is
// `position: relative`). `z-index: 2` keeps it above the seller header
// background; the carousel sits below it in the card body so no
// overlap there. No custom background / border — the icon-only look is
// intentional, matching the trash-can visual rhythm exactly.
.denunciar-icon-btn
  position: absolute
  top: 10px
  right: 10px
  z-index: 2

.lista
  display: flex
  flex-direction: column
  gap: 8px

// Title row turned into a tap-target for the audit modal — cursor + a
// hover wash so it reads as clickable without changing the layout. Only
// applied on Minhas vendas (the cursor on Minhas compras would be a lie).
.pedido-topo-clickable
  cursor: pointer
  border-radius: 6px
  margin: -2px -4px 0
  padding: 2px 4px
  transition: background-color 0.15s

  &:hover
    background-color: rgba(255, 255, 255, 0.04)

.conferencia-foto-numero
  margin-bottom: 2px

  dt
    font-size: 0.95rem

.campo-linha
  display: flex
  gap: 10px
  flex-wrap: wrap

// Provenance ("Ver produção") link row on a product card.
.produto-provenancia
  display: flex
  flex-wrap: wrap
  gap: 12px
  margin: 4px 0 6px

.provenancia-link
  font-size: 0.8rem
  color: #63e2b7

// "atividade vinculada" tags under a listing in Meus anúncios.
.provenancia-tags
  display: flex
  gap: 12px
  color: #63e2b7

.modal-foto
  height: 140px
  border-radius: 8px
  background-color: rgba(255, 255, 255, 0.06)
  display: flex
  align-items: center
  justify-content: center
  font-size: 2.5rem
  margin-bottom: 10px

.modal-desc
  font-size: 0.88rem
  color: rgba(255, 255, 255, 0.75)
  margin: 0 0 6px

.modal-preco
  font-size: 1.1rem
  font-weight: 700
  color: #36ad6a

.avaliar-linha
  display: flex
  align-items: center
  gap: 10px
  font-size: 0.85rem
  color: rgba(255, 255, 255, 0.75)

.avaliacoes-resumo
  margin-top: 6px
  font-size: 0.82rem
  color: #f0a020

.avaliacoes-lista
  margin-top: 10px
  display: flex
  flex-direction: column
  gap: 10px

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

.avaliacao-responder
  display: flex
  gap: 6px
  margin-top: 6px

.pix-pago
  text-align: center
  font-size: 1.1rem
  color: #36ad6a
  padding: 16px 0

.mercado-filler
  height: 84px

// Matches MinhasPlantas's `.bottom-action-btn` shape: vertical icon-on-top /
// label-below stack, smaller label font, subtle hover. Mercado adds an
// `.active` modifier (Comprar/Vender is a toggle, unlike MinhasPlantas's
// pure-action buttons) — the active state is signaled by Naive UI's dark-
// theme primary (`#7fe7c4`, the same color TopMenu's n-tabs underline and
// active-tab text fade to) AND a 2px line at the top edge, mirroring
// TopMenu's underline but flipped to the top because this is the bottom
// bar.
//
// The line is a `::before` pseudo-element so the button's content doesn't
// shift between states (an alternative border-top would change the box
// model on toggle). Always rendered as transparent + transitioned to the
// primary when active for a smooth color-fade indicator.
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

  &:active
    background-color: rgba(255, 255, 255, 0.1)

  &.active
    color: #7fe7c4

    &::before
      background-color: #7fe7c4

// Lens (grupo context): the active Comprar/Vender accent matches the top
// menu's amber (App.vue's lens theme override tints the whole app) instead
// of the brand green — the sub-tab strip above already flips via the theme
// override; this closes the gap for the custom bottom bar.
.bottom-action-bar.lens-grupo
  .bottom-action-btn.active
    color: #e8a24a

    &::before
      background-color: #e8a24a

// ── Aba Entregas ────────────────────────────────────────────────────────────
// The "N entregas pendentes" headline — the number the delivery person opens
// the tab to see, so it gets the only big digit on the page.
// "Registrar / entrega ✓" empilhado no botão da fila — duas linhas curtas em
// vez de uma comprida, para o botão não disputar largura com o card.
.entrega-acoes
  display: flex
  flex-direction: column
  gap: 6px
  align-items: stretch

.btn-registrar-entrega
  display: flex
  flex-direction: column
  align-items: center
  line-height: 1.2

// One pending hand-off: buyer + address on the left, the check-out button
// pinned right. Reuses .batch-card's surface; flex here replaces the
// header/body split the vendas cards use (nothing to expand).
.entrega-card
  display: flex
  align-items: center
  justify-content: space-between
  gap: 10px
  padding: 10px 12px

// Cabeçalho do card colapsável do histórico: nome à esquerda, resumo
// (tipo · data) e chevron à direita — fica legível fechado.
.entrega-card .entrega-topo
  flex-wrap: wrap
  text-align: left

.entrega-card .entrega-resumo
  margin-left: auto
  font-size: 0.85rem
  opacity: 0.8

// Botão de conversar no card da fila: alinhado à esquerda, junto do
// endereço — o card é estreito (info + "Registrar entrega" ao lado).
.entrega-card .entrega-cta
  justify-content: flex-start
  margin-top: 10px
</style>

<!--
  Unscoped: n-select's dropdown teleports to <body>, so scoped rules can't reach
  it. Lets the "Vincular produção" (atividade) options wrap to multiple
  lines so long espécie names + dates are fully visible.
-->
<style lang="sass">
// Naive's own rule `.n-base-select-option .n-base-select-option__content` sets
// white-space:nowrap + ellipsis at the same specificity as a 2-class selector,
// and it's injected after ours — so we need higher specificity AND !important
// to win and let long options wrap onto two lines.
.prov-select-menu .n-base-select-option
  height: auto !important
  min-height: 34px
  padding-top: 6px
  padding-bottom: 6px
  align-items: flex-start !important

.prov-select-menu .n-base-select-option .n-base-select-option__content
  white-space: normal !important
  overflow: visible !important
  text-overflow: clip !important
  line-height: 1.3

// Two-line option (bold plant name + date below) — used in the menu and the
// closed-select trigger via the renderProvOption render-label.
.prov-opt
  display: flex
  flex-direction: column
  gap: 1px
  min-width: 0

.prov-opt-nome
  font-weight: 600
  line-height: 1.25
  white-space: normal

.prov-opt-data
  font-size: 0.78em
  opacity: 0.6
  line-height: 1.2
.cdc-linha
  font-size: 0.8rem
  color: #666
  line-height: 1.35

// Deep link ?venda=: o card rola até o topo sem ficar atrás do título fixo.
.batch-card
  scroll-margin-top: 96px

// Devolução por item (2026-11-24).
.devolucao-itens-topo
  display: flex
  justify-content: space-between
  align-items: baseline
  gap: 8px
  margin: 4px 0 6px

.devolucao-itens
  list-style: none
  margin: 0 0 8px
  padding: 0
  display: flex
  flex-direction: column
  gap: 8px

.devolucao-item
  display: flex
  flex-direction: column
  gap: 4px
  padding: 8px
  border: 1px solid rgba(128, 128, 128, 0.25)
  border-radius: 8px

.devolucao-item-off
  opacity: 0.6

.devolucao-item-preco
  opacity: 0.75

.devolucao-item-motivo
  font-size: 0.8rem
  opacity: 0.85
  padding-left: 24px

.devolucao-item-qtd
  display: flex
  align-items: center
  gap: 8px
  flex-wrap: wrap
  font-size: 0.85rem
  padding-left: 24px

.devolucao-valor
  margin: 0 0 8px
</style>
