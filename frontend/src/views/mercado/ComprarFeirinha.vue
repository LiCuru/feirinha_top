<!--
  A vitrine: os cartões de produto, a busca e os filtros.
  Seção da tela do Mercado: a lógica vem do useMercadoCtx().
-->
<template>

  <!-- View title — same shape AtualizarPlanta uses (centered .container -->
  <!-- wrapper, `view-titulo` matches that view's h1 styling). -->
  <div class="container">
    <TituloSticky :texto="NOME_DA_FEIRINHA" icone="mercado" />
  </div>
  <!-- Pin de localização: OBRIGATÓRIO antes de oferecer os produtos —
       entrega local e retirada no local só valem na região que o
       vendedor atende, então sem a cidade do comprador a vitrine não
       tem o que prometer. Filtros e grade só aparecem com pin.
       2026-12-23 (pedido dela): a cidade e o "trocar" ficam ACIMA da
       busca — primeiro onde, depois o quê. -->
  <div class="container">
    <LocalizacaoComprador @mudou="onLocalizacaoMudou" />
  </div>
  <div class="container search-container">
    <n-input v-model:value="busca" placeholder="Buscar produtos…" clearable @update:value="onBuscaInput" />
  </div>
  <div v-if="localizacao.temPin" class="container">
    <!-- Filtros sempre à vista (2026-11-19), sem o "Filtros ▾": preço
         mínimo e máximo numa linha, a ordem em três etiquetas na
         linha de baixo. O filtro por unidade de medida saiu. -->
    <div class="filtros-preco" data-test="filtros-preco">
      <n-input-number v-model:value="precoMin" placeholder="R$ mín" :min="0" :show-button="false" size="small" class="filtro-preco" @update:value="aplicarFiltros" />
      <n-input-number v-model:value="precoMax" placeholder="R$ máx" :min="0" :show-button="false" size="small" class="filtro-preco" @update:value="aplicarFiltros" />
    </div>
    <div class="filtros-ordem" data-test="filtros-ordem" role="group" aria-label="Ordenar">
      <n-button
        v-for="o in ordenarOptions" :key="o.label"
        size="small" round type="info" :ghost="ordenar !== o.value"
        :aria-pressed="ordenar === o.value"
        @click="ordenar = o.value; aplicarFiltros()"
      >{{ o.label }}</n-button>
    </div>
  </div>
  <div v-if="localizacao.temPin && !pixConfigurado" class="container">
    <n-alert type="warning" :show-icon="true" size="small">
      Pagamento PIX não está configurado neste servidor — você pode navegar, mas a compra ficará indisponível.
    </n-alert>
  </div>

  <div v-if="localizacao.temPin" class="container container-produtos">
    <FiltroEtiquetas :etiquetas="etiquetasFeed" :model-value="etiquetaFiltro" @update:model-value="filtrarPorEtiqueta" />
    <n-spin v-if="loadingProdutos" />
    <n-empty
      v-else-if="produtos.length === 0"
      :description="produtosOcultos > 0
        ? `Nenhum vendedor atende ${localizacao.rotulo} ainda`
        : 'Nenhum produto à venda'"
    />
    <div v-else class="grid" :class="{ 'grade-economica': economizarCards }">
      <!-- Federação (D116): os anúncios de outras feirinhas vêm na
           MESMA lista e ordem; só o cartão é outro (sem carrinho, o
           toque leva à feirinha de origem). -->
      <template v-for="p in produtos" :key="p.id">
      <CartaoFederado
        v-if="p.federado"
        :data-produto-id="p.id"
        :item="(p as unknown as ItemFederado)"
        etiquetas-filtram
        :pode-moderar="podeModerarEtiquetas"
        @filtrar-etiqueta="filtrarPelaEtiquetaDoCard"
        @ocultado="loadProdutos"
      />
      <ProdutoCard
        v-else
        :data-produto-id="p.id"
        :produto="p"
        :comprou="comprouProduto(p.id)"
        :is-own="isOwnProduto(p)"
        :minha-nota="p.minha_nota ?? 0"
        show-compartilhar
        :tags-editaveis="podeModerarEtiquetas"
        etiquetas-filtram
        @editar-tags="abrirTagsModeracao"
        @filtrar-etiqueta="filtrarPelaEtiquetaDoCard"
        @ver-produto="verProduto"
        @ver-provenancia="(payload) => verProvenancia(payload.kind, payload.id, p.id)"
        @go-vendedor="goToVendedor"
        @go-grupo="goToGrupo"
      />
      </template>
    </div>
    <p v-if="produtos.length > 0 && produtosOcultos > 0" class="fora-da-area">
      {{ produtosOcultos }} {{ produtosOcultos === 1 ? 'anúncio oculto' : 'anúncios ocultos' }} —
      não chegam em {{ localizacao.rotulo }}.
    </p>
    <div v-if="!loadingProdutos && temMaisProdutos" class="ver-mais" data-test="mercado-ver-mais">
      <n-button type="info" ghost block :loading="carregandoMais" data-test="mercado-ver-mais-botao" @click="verMaisProdutos">Ver mais</n-button>
      <span class="ver-mais-info">{{ produtos.length }} de {{ produtosTotal }} anúncios</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { NOME_DA_FEIRINHA } from '../../utils/nomeDaFeirinha'
import ProdutoCard from '../../components/ProdutoCard.vue'
import CartaoFederado, { type ItemFederado } from '../../components/CartaoFederado.vue'
import FiltroEtiquetas from '../../components/FiltroEtiquetas.vue'
import TituloSticky from '../../components/TituloSticky.vue'
import LocalizacaoComprador from '../../components/LocalizacaoComprador.vue'
import { useMercadoCtx } from './useMercado'
import { ordenarOptions } from './useMercadoVitrine'

const {
  abrirTagsModeracao, aplicarFiltros, busca, carregandoMais, comprouProduto, economizarCards,
  etiquetaFiltro, etiquetasFeed, filtrarPelaEtiquetaDoCard, filtrarPorEtiqueta, goToGrupo,
  goToVendedor, isOwnProduto, loadProdutos, loadingProdutos, localizacao, onBuscaInput,
  onLocalizacaoMudou, ordenar, pixConfigurado, podeModerarEtiquetas, precoMax, precoMin, produtos,
  produtosOcultos, produtosTotal, temMaisProdutos, verMaisProdutos, verProduto, verProvenancia,
} = useMercadoCtx()
</script>

<style scoped lang="sass">
$tablet: 640px
$desktop: 900px // o mesmo corte do App.vue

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

.container
  width: 50%
  margin: 0 auto
  padding: 0 var(--n-padding-left, 16px)
  @media (max-width: $tablet)
    width: 100vw
  @media (min-width: $tablet)
    width: 45rem

// Tela cheia (2026-12-24, pedido dela): a parte dos produtos ocupa a largura
// toda da área do app, a mesma da aba Segurança (80vw, ver App.vue). Busca e
// filtros continuam na coluna estreita.
.container-produtos
  @media (min-width: $desktop)
    width: 100%
    box-sizing: border-box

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

.search-container
  margin-bottom: 10px

.filtros-preco
  display: flex
  justify-content: space-between
  gap: 8px
  margin: 8px 0

.filtro-preco
  flex: 0 1 48%
  min-width: 0

.filtros-ordem
  display: flex
  justify-content: space-around
  gap: 6px
  margin: 8px 0

.ver-mais
  display: flex
  flex-direction: column
  align-items: center
  gap: 6px
  margin-top: 16px

.ver-mais-info
  font-size: 0.85rem
  color: rgba(255, 255, 255, 0.6)

// Nota do que ficou de fora da vitrine por causa da cidade pinada — discreta,
// abaixo da grade: explica a lista curta sem competir com os produtos.
.fora-da-area
  margin: 14px 0 0
  text-align: center
  font-size: 0.82rem
  color: rgba(255, 255, 255, 0.55)

.grid
  display: grid
  // Non-mobile: exactly two products per line. Was an `auto-fill, minmax(150px, 1fr)`
  // grid that filled 3+ columns on a wide desktop and made each card too narrow to
  // read the title/price/seller-row comfortably — two columns gives every card
  // the breathing room the carousel and details need.
  grid-template-columns: repeat(2, 1fr)
  // 20px: com os 20px de baixo do card e a linha fina, é o que separa um
  // anúncio do outro agora que o card não tem cor (ver ProdutoCard.vue).
  gap: 20px
  // On mobile, stack one product per line so the carousel and details get
  // the full viewport width instead of squeezing into a 2-column layout.
  @media (max-width: $tablet)
    grid-template-columns: 1fr
  // Tela cheia: a grade é larga, então cabem mais anúncios por linha. O
  // mínimo de 20rem mantém cada card do tamanho que tinha com dois por linha.
  @media (min-width: $desktop)
    grid-template-columns: repeat(auto-fill, minmax(20rem, 1fr))

.produto-card
  position: relative
  overflow: hidden

.lista
  display: flex
  flex-direction: column
  gap: 8px

// Mobile: breathing room below the last anúncio card so the bottom action bar
// doesn't crowd it. Entre os cards, o espaço já vem da grade e do próprio card.
.anuncios-grid
  @media (max-width: $tablet)
    :deep(.produto-card:last-child)
      margin-bottom: 35px
</style>
