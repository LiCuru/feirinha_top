<!--
  A fila de anúncios do grupo esperando aprovação.
  Seção da tela do Mercado: a lógica vem do useMercadoCtx().
-->
<template>
  <!-- Lens: fila de aprovação — anúncios dos membros aguardando o
       carimbo de quem tem `produtos / aprovar` no grupo. -->
  <div class="painel-venda">
    <!--
      `aprovar` is a separate responsibility from `gerenciar` (separation
      of duties — see GrupoAuthService.hasGrupoGrant), so this tag asks
      podeAprovar rather than reusing the produtos level: someone who can
      manage listings still cannot rubber-stamp them without the explicit
      grant. Without it they fall back to whatever produtos access they
      do have, i.e. read-only on the queue.
    -->
    <AcessoTag
      :nivel="nivelAprovacao"
      rotulo-gerenciar="Você pode aprovar"
    />
    <n-spin v-if="loadingAprovacao" />
    <n-alert v-else-if="aprovacaoErro" type="warning" :show-icon="false">{{ aprovacaoErro }}</n-alert>
    <n-empty v-else-if="pendentesAprovacao.length === 0" description="Nenhum anúncio aguardando aprovação" />
    <div v-else class="grid anuncios-grid">
      <ProdutoCard
        v-for="p in pendentesAprovacao"
        :data-produto-id="p.id"
        :key="p.id"
        :produto="p"
        :show-seller="true"
        :show-denounce="false"
        :show-avaliar="false"
        :show-reviews="false"
        :show-stepper="false"
        :show-estoque="false"
        @ver-produto="verProduto"
        @ver-provenancia="(payload) => verProvenancia(payload.kind, payload.id, p.id)"
        @go-vendedor="goToVendedor"
        @go-grupo="goToGrupo"
        tags-editaveis
        tags-tiraveis
        @editar-tags="abrirTagsAnuncio"
        @tirar-tag="tirarTagDoAnuncio"
      >
        <template #title-action>
          <div class="anuncio-title-acoes">
            <!-- D42: de quem é o anúncio (pessoa do grupo). -->
            <span v-if="grupoContexto && (p.responsavel || p.do_grupo)" class="anuncio-responsavel" data-test="anuncio-responsavel">De: {{ p.do_grupo ? 'Do grupo' : p.responsavel?.nome }}</span>
            <n-button text title="Histórico do anúncio" @click="abrirHistorico(p)">
              <template #icon>
                <n-icon :size="22">
                  <svg viewBox="0 0 24 24"><path fill="currentColor" d="M11,9H13V7H11M12,20C7.59,20 4,16.41 4,12C4,7.59 7.59,4 12,4C16.41,4 20,7.59 20,12C20,16.41 16.41,20 12,20M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M11,17H13V11H11V17Z"/></svg>
                </n-icon>
              </template>
            </n-button>
          </div>
        </template>
        <template #footer>
          <!--
            O que quem aprova precisa ver sem abrir o anúncio: estoque
            (por variante quando há mais de uma), perecível (decide o
            arrependimento do CDC) e o envio pelos Correios com o peso e
            a embalagem que cotam o frete. A API já manda tudo isso.
          -->
          <dl class="aprovacao-dados" data-test="aprovacao-dados">
            <dt>Estoque</dt>
            <dd>
              <template v-if="(p.variantes?.length ?? 0) > 1">
                <span v-for="v in p.variantes" :key="v.id" class="aprovacao-variante">
                  {{ v.rotulo || v.unidade || 'variante' }}: <strong>{{ v.disponivel }}</strong>
                </span>
              </template>
              <strong v-else>{{ p.quantidade_disponivel }}</strong>
              <span v-if="p.quantidade_disponivel === 0" class="aprovacao-alerta"> (sem estoque: não aparece na feirinha)</span>
            </dd>
            <dt>Perecível</dt>
            <dd>{{ p.perecivel == null ? 'não informado' : (p.perecivel ? 'Sim — sem os 7 dias de arrependimento' : 'Não') }}</dd>
            <dt>Despacho por transportadora</dt>
            <dd>{{ p.enviavel_correios ? 'Sim' : 'Não' }}</dd>
            <template v-if="p.enviavel_correios">
              <dt>Peso</dt>
              <dd>
                <template v-if="p.peso_gramas">{{ p.peso_gramas }} g</template>
                <span v-else class="aprovacao-alerta">não informado — o frete não cota sem peso</span>
              </dd>
              <dt>Embalagem</dt>
              <dd>
                <template v-if="p.altura_cm && p.largura_cm && p.comprimento_cm">
                  {{ p.altura_cm }} × {{ p.largura_cm }} × {{ p.comprimento_cm }} cm (alt. × larg. × compr.)
                </template>
                <span v-else>não informada</span>
              </dd>
            </template>
          </dl>
          <!--
            Reading the queue only needs `produtos / visualizar`, but
            stamping it needs `aprovar` — so members who can merely see
            what is pending get the list without an action the API would
            refuse. They still see WHAT is waiting, which is the point of
            making the queue visible to the whole grupo.
          -->
          <!-- Reprovar à esquerda, Aprovar à direita: a ação afirmativa
               fica no canto onde o polegar espera o "confirmar". -->
          <div v-if="podeAprovar('produtos')" class="anuncio-acoes anuncio-acoes-aprovacao">
            <n-button size="small" type="error" secondary :loading="reprovandoId === p.id" :disabled="aprovandoId === p.id" @click="confirmarReprovar(p)">
              <template #icon>
                <n-icon><svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,6.41L17.59,5L12,10.59L6.41,5L5,6.41L10.59,12L5,17.59L6.41,19L12,13.41L17.59,19L19,17.59L13.41,12L19,6.41Z"/></svg></n-icon>
              </template>
              Reprovar Anúncio
            </n-button>
            <n-button size="small" type="primary" :loading="aprovandoId === p.id" :disabled="reprovandoId === p.id" @click="confirmarAprovar(p)">
              <template #icon>
                <n-icon><svg viewBox="0 0 24 24"><path fill="currentColor" d="M21,7L9,19L3.5,13.5L4.91,12.09L9,16.17L19.59,5.59L21,7Z"/></svg></n-icon>
              </template>
              Aprovar Anúncio
            </n-button>
          </div>
          <div v-else class="anuncio-aguardando">
            Aguardando aprovação de quem tem essa permissão no grupo.
          </div>
        </template>
      </ProdutoCard>
    </div>
  </div>
</template>

<script setup lang="ts">
import ProdutoCard from '../../components/ProdutoCard.vue'
import { grupoContexto } from '../../stores/GrupoContexto'
import { podeAprovar } from '../../stores/GrupoPermissoes'
import AcessoTag from '../../components/AcessoTag.vue'
import { useMercadoCtx } from './useMercado'

const {
  abrirHistorico, abrirTagsAnuncio, tirarTagDoAnuncio, aprovacaoErro, aprovandoId, confirmarAprovar, confirmarReprovar,
  goToGrupo, goToVendedor, loadingAprovacao, nivelAprovacao, pendentesAprovacao, reprovandoId,
  verProduto, verProvenancia,
} = useMercadoCtx()
</script>

<style scoped lang="sass">
$tablet: 640px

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

// Fila de aprovação: ficha de dados do anúncio (estoque, perecível, Correios,
// peso, embalagem) em pares rótulo/valor, uma linha por dado.
.aprovacao-dados
  display: grid
  grid-template-columns: max-content 1fr
  column-gap: 12px
  row-gap: 4px
  margin: 8px 0 0
  font-size: 0.8rem
  dt
    color: rgba(255, 255, 255, 0.55)
    margin: 0
  dd
    margin: 0
    color: rgba(255, 255, 255, 0.85)

.aprovacao-variante
  display: inline-block
  margin-right: 10px

.aprovacao-alerta
  color: #f0a020

// The three listing-management buttons, spread across the card width.
.anuncio-acoes
  display: flex
  justify-content: space-between
  align-items: center
  gap: 8px
  margin-top: 8px

// The approval queue's pair (Reprovar à esquerda / Aprovar à direita) instead
// spreads across the footer — two peer decisions, neither hugging an edge.
// Scoped to a modifier because .anuncio-acoes is also the Pausar/Reativar row
// on Nossos Anúncios, which keeps its space-between.
.anuncio-acoes-aprovacao
  justify-content: space-around
  flex-wrap: wrap

// Shown in place of the Aprovar button to members who can see the queue but
// lack the `produtos / aprovar` grant.
.anuncio-aguardando
  margin-top: 8px
  font-size: 0.8rem
  opacity: 0.7
  color: rgba(255, 255, 255, 0.85)

// Edit + delete icons next to the anúncio title — never squeezed by a long title.
// D42: "De: <pessoa>" no cabeçalho do card em Nossos Anúncios.
.anuncio-responsavel
  font-size: 0.78rem
  opacity: 0.85
  align-self: center
  margin-right: 4px
  white-space: nowrap

.anuncio-title-acoes
  display: flex
  align-items: center
  gap: 20px
  flex-shrink: 0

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
</style>
