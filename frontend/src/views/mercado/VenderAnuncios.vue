<!--
  Meus anúncios (ou os do grupo).
  Seção da tela do Mercado: a lógica vem do useMercadoCtx().
-->
<template>
  <div class="painel-venda">
    <AcessoTag :nivel="acessoDe('produtos')" :sem-acesso="semAcessoProdutos" />
    <!--
      "+ Anúncio" action button — now lives inside the Anúncios tab
      content directly under its title (was previously in its own
      `.subtabs-strip-anunciar` that rendered on the Vendas tab too,
      where adding a listing doesn't belong). Same `abrirNovoProduto`
      handler opens the same Anunciar produto modal — only the label
      and placement changed.
    -->
    <!--
      Mutation controls (anunciar / editar / remover / pausar / vincular)
      follow `podeGerenciar('produtos')`: always in the personal context,
      `produtos / gerenciar` under a grupo lens. A visualizar-only member
      still sees the shelf and the histórico — never a button that 403s.
    -->
    <div v-if="podeGerenciar('produtos')" class="anunciar-row">
      <n-button size="small" type="primary" style="font-weight: 700; margin-bottom: 20px;" @click="abrirNovoProduto()">+ Anunciar produto</n-button>
    </div>
    <n-spin v-if="loadingAnuncios" />
    <!-- Locked door, explained (same as Nossa Produção / Nossas
         finanças): what this screen is, that you have no grant, and the
         GrupoAcessoPainel in place, with "Pedir acesso". -->
    <GrupoAcessoPainel v-else-if="semAcessoProdutos" funcionalidade="produtos" titulo="Vender pelo grupo" />
    <n-empty
      v-else-if="meusAnuncios.length === 0"
      description="Você ainda não anunciou nada"
    />
    <!--
      Same ProdutoCard as the storefront (single source of truth), but for
      the seller's own listings: the buy stepper, "avaliar", denúncia and
      "Falar com vendedor" are hidden (you don't buy/rate/report/message
      your own anúncio). Title, price, the seller header and the
      atividade (produção) provenance link stay; the listing-
      management actions live in the card's footer slot. The provenance
      slides navigate to the detail pages exactly like the storefront.

      The seller header matters in the grupo lens ("Nossos Anúncios"),
      where the grid mixes listings from every member — without it there
      is nothing on the card saying who posted which. It navigates to the
      profile / grupo storefront exactly as on Feirinha.
    -->
    <div v-else class="grid anuncios-grid">
      <ProdutoCard
        v-for="p in meusAnuncios"
        :data-produto-id="p.id"
        :key="p.id"
        :produto="p"
        :show-denounce="false"
        :show-avaliar="false"
        :show-reviews="false"
        :show-stepper="false"
        :show-estoque="false"
        :show-falar="false"
        @ver-produto="verProduto"
        @ver-provenancia="(payload) => verProvenancia(payload.kind, payload.id, p.id)"
        @go-vendedor="goToVendedor"
        @go-grupo="goToGrupo"
        tags-editaveis
        tags-tiraveis
        @editar-tags="abrirTagsAnuncio"
        @tirar-tag="tirarTagDoAnuncio"
      >
        <!-- D42: de quem é o anúncio (pessoa do grupo), à direita do título. -->
        <template v-if="grupoContexto && (p.responsavel || p.do_grupo)" #title-action>
          <span class="anuncio-responsavel" data-test="anuncio-responsavel">De: {{ p.do_grupo ? 'Do grupo' : p.responsavel?.nome }}</span>
        </template>
        <!-- Canto superior direito do card: a tag de status (clicável
             para pausar/reativar) + histórico, editar e excluir. -->
        <template #corner>
          <div class="anuncio-canto-col">
          <!-- Linha de cima: histórico e excluir. -->
          <div class="anuncio-canto">
            <n-button text title="Histórico do anúncio" @click="abrirHistorico(p)">
              <template #icon>
                <n-icon :size="22">
                  <svg viewBox="0 0 24 24"><path fill="currentColor" d="M11,9H13V7H11M12,20C7.59,20 4,16.41 4,12C4,7.59 7.59,4 12,4C16.41,4 20,7.59 20,12C20,16.41 16.41,20 12,20M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M11,17H13V11H11V17Z"/></svg>
                </n-icon>
              </template>
            </n-button>
            <n-button v-if="podeGerenciar('produtos')" text type="error" title="Remover anúncio" @click="confirmarRemover(p)">
              <template #icon>
                <n-icon :size="24">
                  <svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z"/></svg>
                </n-icon>
              </template>
            </n-button>
          </div>
          <!-- Linha de baixo, alinhada à direita: editar e vincular produção;
               a linha de baixo é o status (pausar/reativar). -->
          <div v-if="podeGerenciar('produtos')" class="anuncio-canto anuncio-canto-vincular">
            <n-button text title="Editar anúncio" @click="abrirEditar(p)">
              <template #icon>
                <n-icon :size="24">
                  <svg viewBox="0 0 24 24"><path fill="#FFC107" d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25z M20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg>
                </n-icon>
              </template>
            </n-button>
            <n-button text title="Vincular produção" data-test="anuncio-vincular" @click="abrirVincular(p)">
              <template #icon>
                <n-icon :size="24">
                  <svg viewBox="0 0 24 24"><path fill="#FFC107" d="M10.59,13.41C11,13.8 11,14.44 10.59,14.83C10.2,15.22 9.56,15.22 9.17,14.83C7.22,12.88 7.22,9.71 9.17,7.76V7.76L12.71,4.22C14.66,2.27 17.83,2.27 19.78,4.22C21.73,6.17 21.73,9.34 19.78,11.29L18.29,12.78C18.3,11.96 18.17,11.14 17.89,10.36L18.36,9.88C19.54,8.71 19.54,6.81 18.36,5.64C17.19,4.46 15.29,4.46 14.12,5.64L10.59,9.17C9.41,10.34 9.41,12.24 10.59,13.41M13.41,9.17C13.8,8.78 14.44,8.78 14.83,9.17C16.78,11.12 16.78,14.29 14.83,16.24V16.24L11.29,19.78C9.34,21.73 6.17,21.73 4.22,19.78C2.27,17.83 2.27,14.66 4.22,12.71L5.71,11.22C5.7,12.04 5.83,12.86 6.11,13.65L5.64,14.12C4.46,15.29 4.46,17.19 5.64,18.36C6.81,19.54 8.71,19.54 9.88,18.36L13.41,14.83C14.59,13.66 14.59,11.76 13.41,10.59C13,10.2 13,9.56 13.41,9.17Z"/></svg>
                </n-icon>
              </template>
            </n-button>
          </div>
          <div class="anuncio-canto anuncio-canto-status">
            <n-tag
              size="small"
              :type="p.ativo ? 'success' : 'error'"
              round
              :class="{ 'anuncio-status-tag': true, clicavel: podeGerenciar('produtos') }"
              :title="podeGerenciar('produtos') ? (p.ativo ? 'Pausar venda' : 'Reativar venda') : undefined"
              data-test="anuncio-status-tag"
              @click="podeGerenciar('produtos') && (p.ativo ? confirmarPausar(p) : confirmarReativar(p))"
            >
              <template #icon>
                <n-icon :size="14">
                  <!-- Ativo mostra "pausar" (o que o clique faz); pausado mostra "play". -->
                  <svg viewBox="0 0 24 24"><path fill="currentColor" :d="p.ativo ? 'M14,19H18V5H14M6,19H10V5H6V19Z' : 'M8,5.14V19.14L19,12.14L8,5.14Z'"/></svg>
                </n-icon>
              </template>
              {{ p.ativo ? 'ativo' : 'pausado' }}
            </n-tag>
          </div>
          </div>
        </template>
        <template #footer>
          <div class="anuncio-status">
            <span class="anuncio-estoque">{{ p.quantidade_disponivel }} em estoque</span>
          </div>
        </template>
      </ProdutoCard>
    </div>

    <!-- Lixeira (mesmo gesto de "Espécie cultivada ou produto excluído"
         em Minhas plantas). Três saídas da prateleira caem aqui
         (2026-10-20): excluído, reprovado pelo grupo e estoque esgotado.
         Cada um pode ser editado antes de voltar; "Recuperar" manda o
         anúncio de grupo para a fila de aprovação (pessoal volta
         pausado); esgotado volta sozinho quando o estoque é reposto. -->
    <div v-if="!loadingAnuncios && !semAcessoProdutos" style="display: flex; justify-content: center; margin-top: 40px;">
      <n-button text size="small" data-test="anuncios-excluidos-abrir" @click="abrirAnunciosExcluidos">
        🗑 Anúncios excluídos
      </n-button>
    </div>
    <n-modal :mask-closable="false" v-model:show="anunciosExcluidosVisivel" preset="card" style="width: 92vw; max-width: 460px;">
      <template #header>
        <span style="display: inline-flex; align-items: center; gap: 6px;">
          <n-icon :size="20" style="vertical-align: middle;">
            <svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z"/></svg>
          </n-icon>
          <span>Anúncios excluídos</span>
        </span>
      </template>
      <n-spin v-if="anunciosExcluidosLoading" />
      <n-empty v-else-if="anunciosExcluidos.length === 0" description="Nenhum anúncio excluído" />
      <n-space v-else vertical size="small" data-test="anuncios-excluidos-lista">
        <div
          v-for="a in anunciosExcluidos"
          :key="a.id"
          data-test="anuncio-excluido"
          style="display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 8px 10px; background-color: rgba(255,255,255,0.04); border-radius: 6px;"
        >
          <div style="display: flex; flex-direction: column; min-width: 0;">
            <span style="font-weight: 600; font-size: 0.9rem;">{{ a.titulo ?? 'Anúncio sem título' }}</span>
            <span v-if="grupoContexto && (a.responsavel || a.do_grupo)" style="font-size: 0.78rem; opacity: 0.6;">De: {{ a.do_grupo ? 'Do grupo' : a.responsavel?.nome }}</span>
            <span style="font-size: 0.75rem; opacity: 0.55;" data-test="anuncio-excluido-motivo">
              <template v-if="a.motivo_lixeira === 'reprovado'">
                Reprovado pelo grupo<template v-if="a.reprovado_por?.nome"> por {{ a.reprovado_por.nome }}</template> · {{ fmtDataExclusao(a.reprovado_em ?? a.lixeira_em) }}
                <template v-if="a.reprovado_motivo"> · “{{ a.reprovado_motivo }}”</template>
              </template>
              <template v-else-if="a.motivo_lixeira === 'esgotado'">
                Estoque esgotado · edite e reponha o estoque para voltar à prateleira
              </template>
              <template v-else>
                Excluído por {{ a.excluido_por?.nome ?? 'conta apagada' }} · {{ fmtDataExclusao(a.excluido_em ?? a.lixeira_em) }}
                <template v-if="a.excluido_motivo === 'pessoa_removida'"> · pessoa removida do grupo</template>
              </template>
            </span>
          </div>
          <!-- Um botão só (2026-10-20): "Recuperar" abre a edição — a
               pessoa confere estoque, preço e fotos e, ao salvar, o
               anúncio volta: pausado (pessoal) ou pela fila de
               aprovação (grupo). -->
          <n-button
            v-if="podeGerenciar('produtos')"
            size="small"
            type="primary"
            tertiary
            :loading="anuncioRestaurandoId === a.id"
            data-test="anuncio-recuperar"
            @click="recuperarAnuncio(a)"
          >
            Recuperar
          </n-button>
        </div>
      </n-space>
    </n-modal>

  </div>
</template>

<script setup lang="ts">
import { NTag } from 'naive-ui'
import ProdutoCard from '../../components/ProdutoCard.vue'
import { grupoContexto } from '../../stores/GrupoContexto'
import { acessoDe, podeGerenciar } from '../../stores/GrupoPermissoes'
import AcessoTag from '../../components/AcessoTag.vue'
import GrupoAcessoPainel from '../../components/GrupoAcessoPainel.vue'
import { useMercadoCtx } from './useMercado'
import { fmtDataExclusao } from './useMercadoAnuncios'

const {
  abrirAnunciosExcluidos, abrirEditar, abrirHistorico, abrirNovoProduto, abrirTagsAnuncio, tirarTagDoAnuncio,
  abrirVincular, anuncioRestaurandoId, anunciosExcluidos, anunciosExcluidosLoading,
  anunciosExcluidosVisivel, confirmarPausar, confirmarReativar, confirmarRemover, goToGrupo,
  goToVendedor, loadingAnuncios, meusAnuncios, recuperarAnuncio, semAcessoProdutos, verProduto,
  verProvenancia,
} = useMercadoCtx()
</script>

<style scoped lang="sass">
$tablet: 640px

// "+ Anúncio" button row inside the Anúncios tab content — sits centered
// right below the "Anúncios" h1 title. Was previously in its own sticky
// `.subtabs-strip-anunciar` below the icons row; that strip is gone
// because the button is now scoped to one tab (anúncios) and shouldn't
// follow the user onto Vendas.
.anunciar-row
  display: flex
  justify-content: center
  padding: 6px 0 8px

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

.produto-card
  position: relative
  overflow: hidden

// Footer of a "Meus anúncios" ProdutoCard: status tag + stock, above the actions.
.anuncio-status
  display: flex
  align-items: center
  gap: 8px
  margin-top: 8px

.anuncio-estoque
  font-size: 0.8rem
  color: rgba(255, 255, 255, 0.55)

// Edit + delete icons next to the anúncio title — never squeezed by a long title.
// D42: "De: <pessoa>" no cabeçalho do card em Nossos Anúncios.
.anuncio-responsavel
  font-size: 0.78rem
  opacity: 0.85
  align-self: center
  margin-right: 4px
  white-space: nowrap

// Canto superior direito do card em Meus/Nossos anúncios: uma coluna
// alinhada à direita — status + ícones em cima, o vínculo de produção
// logo abaixo, debaixo da lixeira.
.anuncio-canto-col
  display: flex
  flex-direction: column
  align-items: flex-end
  gap: 2px

.anuncio-canto
  display: flex
  align-items: center
  gap: 10px
  padding: 2px 4px
  // Cada ícone e a tag ganham 5px de respiro em volta (área de toque maior).
  > *
    padding: 5px

.anuncio-canto-vincular
  padding: 2px 6px

// A tag de status é o botão de pausar/reativar (antes ficava no rodapé).
.anuncio-status-tag.clicavel
  cursor: pointer
  &:hover
    filter: brightness(1.15)

// O cabeçalho do vendedor não pode correr por baixo do canto.
// O cabeçalho do vendedor cresce para caber as três linhas do canto
// (histórico/lixeira, editar/vincular, ativo/pausado) — nada do canto
// avança sobre a foto do produto.
.anuncios-grid :deep(.produto-seller)
  min-height: 116px
  box-sizing: border-box
  padding-right: 122px

// Mobile: breathing room below the last anúncio card so the bottom action bar
// doesn't crowd it. Entre os cards, o espaço já vem da grade e do próprio card.
.anuncios-grid
  @media (max-width: $tablet)
    :deep(.produto-card:last-child)
      margin-bottom: 35px

// D42: trilha do "de quem é" no modal de edição.
.responsavel-historico
  margin-top: 8px
  padding: 8px 10px
  border-radius: 8px
  background: rgba(255, 255, 255, 0.04)
</style>
