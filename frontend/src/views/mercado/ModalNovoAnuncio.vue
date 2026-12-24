<!--
  Modal "Anunciar produto" e a confirmação de publicar.
  Seção da tela do Mercado: a lógica vem do useMercadoCtx().
-->
<template>
  <!-- ══════════════ NOVO PRODUTO MODAL ══════════════ -->
  <n-modal :mask-closable="false" v-model:show="showNovoModal" preset="card" title="Anunciar produto" style="width: 92vw; max-width: 460px;">
    <!-- Pré-preenchido a partir do card da produção (2026-10-22). -->
    <n-alert v-if="novoOrigem" type="info" :show-icon="false" style="margin-bottom: 12px;" data-test="novo-origem">
      A partir da produção <strong>{{ novoOrigem.origem.nome ?? '(sem nome)' }}</strong>: nome, descrição e fotos
      vieram de lá — confira e complete preço e estoque.
      <template v-if="novoOrigem.atividade_ids.length">
        O anúncio nasce vinculado a {{ novoOrigem.atividade_ids.length }}
        {{ novoOrigem.atividade_ids.length === 1 ? 'produção' : 'produções' }}.
      </template>
      <template v-else>A produção ainda não tem plantio, colheita ou fabricação registrados; o vínculo se faz depois, pelo card.</template>
      <template v-if="novoOrigem.fotosDeOutros > 0">
        {{ novoOrigem.fotosDeOutros }} {{ novoOrigem.fotosDeOutros === 1 ? 'foto enviada por outra pessoa ficou' : 'fotos enviadas por outras pessoas ficaram' }} de fora — só quem enviou pode usá-las no anúncio.
      </template>
    </n-alert>
    <!-- Photos first, with previews, so the seller sees what they're posting. -->
    <div class="campo">
      <label class="campo-label">Fotos</label>
      <!-- Preview the added photos in a carousel, same shape as the produto card. -->
      <!-- `:key` no COUNT — mesmo bug do carrossel do editar: os clones do
           modo loop não acompanham slides adicionados/removidos. -->
      <n-carousel
        v-if="novoImagemPreviews.length > 0"
        :key="novoImagemPreviews.length"
        :show-dots="novoImagemPreviews.length > 1"
        :show-arrow="novoImagemPreviews.length > 1"
        :autoplay="false"
        class="novo-foto-carousel carousel-fit"
      >
        <div v-for="(src, i) in novoImagemPreviews" :key="i" class="novo-foto-slide carousel-fit-slide">
          <img :src="src" alt="Pré-visualização" />
          <button class="novo-foto-remove" type="button" title="Remover foto" @click="removerNovaImagem(i)">×</button>
        </div>
      </n-carousel>
      <BotaoAdicionarFoto class="novo-foto-add-row" :loading="uploadingImg" @change="onPickImagem" />
    </div>

    <div class="campo">
      <label class="campo-label">Título *</label>
      <n-input v-model:value="novoForm.titulo" placeholder="Ex.: Tomate orgânico" />
    </div>
    <div class="campo">
      <label class="campo-label">Descrição</label>
      <n-input v-model:value="novoForm.descricao" type="textarea" :autosize="{ minRows: 2, maxRows: 4 }" />
    </div>
    <!--
      Phase A multi-variant editor. Each row defines one variant
      (produto_unidade_tipo) — sold in multiple sizes with their own price
      and starting stock. Each field sits on its own line; quantity/price/
      stock open the numeric keypad on mobile.
    -->
    <div class="campo">
      <label class="campo-label">Variantes *</label>
      <div class="variante-edit-list">
        <div
          v-for="(v, i) in novoForm.unidades_tipo"
          :key="i"
          class="variante-edit-row"
        >
          <div class="variante-edit-head">
            <span class="variante-edit-num">#{{ i + 1 }}</span>
            <n-button
              size="tiny"
              circle
              type="error"
              :disabled="novoForm.unidades_tipo.length <= 1"
              title="Remover esta variante"
              @click="removeVariante(i)"
            >
              <template #icon>
                <n-icon>
                  <svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z"/></svg>
                </n-icon>
              </template>
            </n-button>
          </div>
          <div class="campo">
            <label class="campo-label">Qtd por pacote</label>
            <InputDecimalMascara
              v-model:value="v.quantidade_por_unidade"
              :min="0.01"
              style="width: 100%;"
              @focus="selectOnFocus"
            />
          </div>
          <div class="campo">
            <label class="campo-label">Unidade de medida</label>
            <n-select v-model:value="v.unidade" :options="unidadeOptions" />
          </div>
          <div class="campo">
            <label class="campo-label">Preço do pacote (R$) *</label>
            <InputDecimalMascara
              v-model:value="v.preco"
              :min="0"
              :disabled="novoForm.is_doacao"
              style="width: 100%;"
            />
          </div>
          <div class="campo">
            <label class="campo-label">Estoque</label>
            <n-input-number
              v-model:value="v.quantidade_inicial"
              :min="0"
              :precision="0"
              :parse="parseNumberLoose"
              :input-props="numericKeypadInput"
              style="width: 100%;"
              @focus="selectOnFocus"
            />
          </div>
          <div class="campo">
            <label class="campo-label">Rótulo (opcional)</label>
            <n-input
              v-model:value="v.rotulo"
              placeholder='Ex.: "Pack pequeno", "Cesto duplo"'
              maxlength="120"
            />
          </div>
        </div>
        <n-button size="small" tertiary block @click="addVariante">
          + adicionar variante
        </n-button>
      </div>
    </div>

    <!--
      Listing type. "Semente crioula" is now an opt-in: when ticked it routes
      through the family-farmer authorization + Lei 10.711/2003 compliance
      gate below; ordinary listings skip it. `is_doacao` removes the preço > 0
      requirement (free exchange / troca).
    -->
    <div class="campo">
      <n-space vertical size="small">
        <n-checkbox v-model:checked="novoForm.semente_crioula">
          Semente crioula (Lei 11.326/2006 — agricultor familiar)
        </n-checkbox>
        <n-checkbox v-model:checked="novoForm.is_doacao">
          É uma doação (sem preço)
        </n-checkbox>
        <!-- D80 (2026-11-01): origem animal exige o registro da inspeção
             sanitária, declarado por quem vende e visível no anúncio. -->
        <n-checkbox v-model:checked="novoForm.origem_animal" data-test="novo-origem-animal">
          Produto de origem animal (queijo, leite, carne, ovos, mel, embutidos…)
        </n-checkbox>
        <!--
          Frete: perecíveis (default) só saem por entrega local; marcar
          aqui habilita o despacho pelos Correios para este anúncio (o
          vendedor também precisa do opt-in de Correios no perfil).
        -->
        <n-checkbox v-model:checked="novoForm.enviavel_correios">
          Pode ser enviado pelos Correios (produto não perecível)
        </n-checkbox>
      </n-space>
    </div>

    <!--
      Perecível é pergunta própria (obrigatória): decide a janela de
      arrependimento do CDC art. 49 — perecível não tem os 7 dias e o
      repasse libera na entrega. Antes era inferido do Correios (errado:
      artesanato vendido só localmente perdia o direito).
    -->
    <div class="campo">
      <label class="campo-label">Este produto é perecível? <span style="color:#d03050">*</span></label>
      <n-radio-group v-model:value="novoForm.perecivel">
        <n-space>
          <n-radio :value="true">Sim, é perecível</n-radio>
          <n-radio :value="false">Não</n-radio>
        </n-space>
      </n-radio-group>
      <p class="campo-explicacao" style="margin: 4px 0 0;">
        Perecível: não tem os 7 dias de arrependimento do CDC; o repasse libera na entrega.
      </p>
    </div>

    <!-- Etiquetas (2026-10-26): categorias livres do anúncio. Finanças
         mostra um card por etiqueta somando o que cada categoria vendeu
         e gastou. As que já existem aparecem para tocar e colocar. -->
    <div class="campo" data-test="novo-tags">
      <label class="campo-label">Etiquetas (categorias)</label>
      <n-dynamic-tags v-model:value="novoForm.tags" :max="4" :input-props="{ maxlength: 40 }" class="etiquetas-campo"><template #input="{ submit }"><EtiquetaInput :submit="submit" :escolhidas="novoForm.tags" :max="4" /></template><template #trigger="{ activate, disabled }"><n-tag v-if="!disabled" size="small" round :bordered="false" class="etiqueta etiqueta-adicionar" role="button" tabindex="0" data-test="etiquetas-adicionar" @click="activate()" @keydown.enter="activate()">+ adicionar etiqueta</n-tag></template></n-dynamic-tags>
      <p class="campo-explicacao" style="margin: 4px 0 0;">Ex.: hortaliças, doces, artesanato. {{ EXPLICACAO_ETIQUETAS }}</p>
    </div>

    <!--
      Peso e medidas da embalagem (por unidade) — é o que a cotação dos
      Correios usa. Um campo por linha, com rótulo e teclado numérico:
      na tela do celular os quatro lado a lado viravam caixinhas sem nome.
    -->
    <template v-if="novoForm.enviavel_correios">
      <div class="campo">
        <label class="campo-label">Peso de uma unidade, em gramas <span style="color:#d03050">*</span></label>
        <n-input-number
          v-model:value="novoForm.peso_gramas"
          :min="1"
          :max="30000"
          :precision="0"
          :parse="parseNumberLoose"
          :input-props="numericKeypadInput"
          :status="novoForm.peso_gramas ? undefined : 'error'"
          placeholder="ex.: 500"
          style="width: 100%;"
          @focus="selectOnFocus"
        >
          <template #suffix>g</template>
        </n-input-number>
        <p class="campo-explicacao" style="margin: 4px 0 0;">
          Usado na cotação do frete dos Correios. Sem peso o anúncio não sai pelos Correios.
        </p>
      </div>
      <div class="campo">
        <label class="campo-label">Altura da embalagem, em centímetros</label>
        <n-input-number
          v-model:value="novoForm.altura_cm"
          :min="1"
          :max="150"
          :precision="0"
          :parse="parseNumberLoose"
          :input-props="numericKeypadInput"
          placeholder="ex.: 10"
          style="width: 100%;"
          @focus="selectOnFocus"
        >
          <template #suffix>cm</template>
        </n-input-number>
      </div>
      <div class="campo">
        <label class="campo-label">Largura da embalagem, em centímetros</label>
        <n-input-number
          v-model:value="novoForm.largura_cm"
          :min="1"
          :max="150"
          :precision="0"
          :parse="parseNumberLoose"
          :input-props="numericKeypadInput"
          placeholder="ex.: 15"
          style="width: 100%;"
          @focus="selectOnFocus"
        >
          <template #suffix>cm</template>
        </n-input-number>
      </div>
      <div class="campo">
        <label class="campo-label">Comprimento da embalagem, em centímetros</label>
        <n-input-number
          v-model:value="novoForm.comprimento_cm"
          :min="1"
          :max="150"
          :precision="0"
          :parse="parseNumberLoose"
          :input-props="numericKeypadInput"
          placeholder="ex.: 20"
          style="width: 100%;"
          @focus="selectOnFocus"
        >
          <template #suffix>cm</template>
        </n-input-number>
      </div>
    </template>

    <div v-if="novoForm.origem_animal" class="campo compliance-callout" data-test="novo-registro-sanitario">
      <label class="campo-label">Registro da inspeção sanitária</label>
      <n-input v-model:value="novoForm.registro_sanitario" placeholder="Ex.: SIM 123/2026 – Ibaiti/PR, SIE, SIF ou selo ARTE" maxlength="80" />
      <p class="compliance-hint">
        Produto de origem animal só pode ser vendido com inspeção (SIM municipal,
        SIE estadual, SIF federal ou o selo ARTE do queijo artesanal). O número
        aparece no anúncio para quem compra conferir. A Feirinha não inspeciona:
        quem declara responde pela veracidade.
      </p>
    </div>

    <div v-if="novoForm.semente_crioula && sementesAuthChecked && sementesAuthorized" class="campo compliance-callout">
      <n-checkbox v-model:checked="novoForm.compliance_attested">
        <span class="compliance-text">
          Declaro que esta semente/muda está em conformidade com a
          <strong>Lei nº 10.711/2003</strong> e suas regulamentações
          — sou produtor registrado no RENASEM, agricultor familiar com
          DAP/CAF comercializando sementes crioulas, ou estou realizando
          troca/doação não-comercial entre produtores.
        </span>
      </n-checkbox>
      <p class="compliance-hint">
        Sua declaração fica registrada com data e hora. Anúncios não-conformes
        podem ser removidos após denúncia e revisão pela moderação.
      </p>
    </div>

    <div v-else-if="novoForm.semente_crioula && sementesAuthChecked && !sementesAuthorized" class="campo compliance-callout">
      <p class="compliance-text">
        Para publicar sementes crioulas você precisa <strong>solicitar autorização</strong>
        antes. A moderação confere documentos comprovando que você é
        <strong>Assentado</strong>, <strong>Indígena</strong> ou
        <strong>Quilombola</strong> (Lei nº 11.326/2006). A publicação só
        é liberada após a aprovação.
      </p>
      <n-button block type="primary" size="small" style="margin-top: 8px;" @click="abrirSolicitacao">
        Solicitar autorização
      </n-button>
    </div>

    <ResponsavelSelect v-model="novoForm.responsavel_pessoa_id" vazio-label="Automático (produção vinculada ou quem anuncia; sem produtora marcada, fica do grupo)" placeholder="Automático" grupo-opcao so-produtoras style="margin-bottom: 20px;" />

    <!-- "Vincular produção" voltou ao cadastro (2026-10-26; tinha saído em
         20/10 em favor do caminho pelo card da produção). Uma produção pode
         estar em vários anúncios — o mesmo seletor do modal "Vincular
         produção" do card; vindo do card, já chega preenchido. -->
    <div class="vincular-secao-titulo">Vincular produção</div>
    <div class="campo">
      <label class="campo-label">Atividade</label>
      <n-select v-model:value="novoForm.atividade_ids" v-model:show="novoProvSelectAberto" :options="atividadeOptions" :loading="!provenanciaCarregada" multiple placeholder="Selecione plantios, colheitas ou fabricações seus" clearable filterable :virtual-scroll="false" :menu-props="{ class: 'prov-select-menu' }" :render-label="renderProvOption" :render-tag="renderProvTag" style="width: 100%;" data-test="novo-atividades" />
      <div v-if="novoForm.atividade_ids.length" class="prov-escolhidas" data-test="novo-prov-escolhidas">
        <div v-for="id in novoForm.atividade_ids" :key="id" class="vincular-row prov-escolhida">
          <span class="prov-escolhida-rotulo">{{ rotuloProvenanciaPorId(id) }}</span>
          <n-button quaternary size="small" title="Ver esta atividade antes de vincular" @click="previewProvenancia(id)">👁 Ver</n-button>
        </div>
      </div>
    </div>
    <!-- Produção da etiqueta (2026-11-27): em vez de escolher uma produção
         que já existe, a etiqueta (categoria) do anúncio vira o card de
         Produção — criado com o nome dela, ou reaproveitado se já existir. -->
    <div v-if="etiquetasParaProducao.length && podeCriarProducao" class="campo" data-test="novo-producao-etiqueta">
      <label class="campo-label">Ou criar a produção de uma etiqueta</label>
      <n-select v-model:value="novoProducaoDaEtiqueta" :options="etiquetasParaProducao.map((t) => ({ label: t, value: t }))" clearable placeholder="Nenhuma — só as produções escolhidas acima" :disabled="criando" />
      <p class="campo-explicacao" style="margin: 4px 0 0;">
        <template v-if="novoProducaoDaEtiqueta">
          Ao publicar, a produção <strong>{{ novoProducaoDaEtiqueta }}</strong> passa a existir na aba Produção, com esta etiqueta. Se você já tem uma produção com esse nome e essa etiqueta, é ela que será usada. O anúncio só nasce vinculado se ela já tiver um registro <strong>com foto</strong>; sem foto, a produção não aparece na vitrine.
        </template>
        <template v-else>Escolha uma das etiquetas deste anúncio para ela virar a categoria de produção dele.</template>
      </p>
    </div>
    <p class="provenancia-hint" style="margin: 0 0 20px;">
      Vincular um registro o torna <strong>público</strong> para que compradores possam vê-lo.
      A mesma produção pode estar em vários anúncios. Só produção <strong>com foto</strong> pode ser vinculada.
      <template v-if="grupoContexto"> Só produções <strong>deste grupo</strong> entram num anúncio do grupo.</template>
    </p>

    <!-- Erro do servidor que pede ação fora deste modal (cadastro
         fiscal): inline, com a porta certa — não um toast que some. -->
    <n-alert v-if="erroPublicar" type="warning" :show-icon="false" style="margin-bottom: 8px;" data-testid="erro-publicar">
      {{ erroPublicar }}
      <n-button size="tiny" tertiary style="margin-left: 6px;" @click="irResolverPublicar">
        {{ grupoContexto ? 'Ir ao grupo' : 'Ir ao perfil' }}
      </n-button>
    </n-alert>
    <n-button type="primary" block :loading="criando" :disabled="!podeAnunciar" data-test="btn-publicar" @click="pedirConfirmacaoPublicar">Publicar anúncio</n-button>
  </n-modal>


  <!-- Confirmação do "Publicar anúncio" (2026-10-20): um toque a mais
       contra o clique sem querer — publicar põe o anúncio na prateleira
       (ou na fila de aprovação do grupo) na hora. Mesmo desenho dos
       outros "Confirmar …?" do view. -->
  <n-modal :mask-closable="false"
    v-model:show="showConfirmarPublicar"
    preset="card"
    title="Publicar anúncio?"
    style="width: min(92vw, 420px);"
    size="small"
    :bordered="false"
  >
    <div class="confirm-form">
      <span class="confirm-hint">
        <strong>{{ novoForm.titulo.trim() || 'Sem título' }}</strong>
        <template v-if="grupoContexto"> será anunciado em nome de <strong>{{ grupoContexto.nome }}</strong> e vai para a aprovação do grupo antes de aparecer na feirinha</template>
        <template v-else> será publicado na sua vitrine</template>.
        Dá para pausar ou editar depois, em Meus anúncios.
      </span>
      <div class="confirm-acoes">
        <n-button size="small" secondary :disabled="criando" @click="showConfirmarPublicar = false">Voltar</n-button>
        <n-button size="small" type="primary" :loading="criando" data-test="btn-publicar-confirmar" @click="confirmarPublicar">Publicar</n-button>
      </div>
    </div>
  </n-modal>
</template>

<script setup lang="ts">
import EtiquetaInput from '../../components/EtiquetaInput.vue'
import ResponsavelSelect from '../../components/ResponsavelSelect.vue'
import { grupoContexto } from '../../stores/GrupoContexto'
import { selectOnFocus } from '../../utils/selectOnFocus'
import InputDecimalMascara from '../../components/InputDecimalMascara.vue'
import BotaoAdicionarFoto from '../../components/BotaoAdicionarFoto.vue'
import { useMercadoCtx } from './useMercado'
import { numericKeypadInput, parseNumberLoose } from './useMercadoCarrinho'
import { EXPLICACAO_ETIQUETAS, renderProvOption, renderProvTag } from './useMercadoAnuncios'

const {
  abrirSolicitacao, addVariante, atividadeOptions, confirmarPublicar, criando, erroPublicar,
  etiquetasParaProducao, irResolverPublicar, novoForm, novoImagemPreviews, novoOrigem,
  novoProducaoDaEtiqueta, novoProvSelectAberto, onPickImagem, pedirConfirmacaoPublicar, podeAnunciar,
  podeCriarProducao, previewProvenancia, provenanciaCarregada, removeVariante, removerNovaImagem,
  rotuloProvenanciaPorId, sementesAuthChecked, sementesAuthorized, showConfirmarPublicar,
  showNovoModal, unidadeOptions, uploadingImg,
} = useMercadoCtx()
</script>

<style scoped lang="sass">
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

// Confirmação com os botões espalhados (space-around) — usada no cancelamento
// de pedido em Minhas Compras.
.confirm-form
  display: flex
  flex-direction: column
  gap: 12px

.confirm-hint
  font-size: 0.85rem
  color: rgba(255, 255, 255, 0.75)
  line-height: 1.4

.confirm-acoes
  display: flex
  justify-content: space-around
  align-items: center
  gap: 8px

// Confirm de cancelar pedido (Minhas Compras): título centrado e 35px de
// respiro acima e abaixo do texto explicativo e acima dos botões. Só este
// confirm — os outros .confirm-form seguem com o gap de 12px.
// O .confirm-form já separa os filhos com gap de 12px, então as margens
// internas são 35 − 12 = 23px para o respiro total dar exatos 35px.
.confirm-form-cancelar
  .confirm-hint
    margin: 35px 0 23px
  .confirm-acoes
    margin-top: 23px

// Select + "Ver" preview button on one line in the Vincular modal.
.vincular-row
  display: flex
  align-items: center
  gap: 8px

  // Make the Vincular produção selects 50% taller (default 34px → 51px). Naive
  // sets --n-height inline on .n-base-selection, so override it with !important.
  :deep(.n-base-selection)
    --n-height: 51px !important

// "Vincular produção" section heading inside the Anunciar produto modal — styled
// to read like the standalone Vincular produção modal's card title.
.vincular-secao-titulo
  font-size: 1.125rem
  font-weight: 600
  color: rgba(255, 255, 255, 0.9)
  margin-top: 20px
  margin-bottom: 12px

// Atividades escolhidas no seletor múltiplo de proveniência (N:N).
.prov-escolhidas
  margin-top: 6px
  display: flex
  flex-direction: column
  gap: 2px

.prov-escolhida
  justify-content: space-between
  font-size: 0.8rem

.prov-escolhida-rotulo
  color: rgba(255, 255, 255, 0.8)
  flex: 1
  min-width: 0
  overflow: hidden
  text-overflow: ellipsis
  white-space: nowrap

// "Minhas Compras" batch card — same surface as .pedido-row, but the header is
// a tap-target that toggles the item listing below it.
.batch-card
  background-color: rgba(255, 255, 255, 0.04)
  border-radius: 8px
  overflow: hidden
  &.aberto
    background-color: rgba(255, 255, 255, 0.06)

.campo
  display: flex
  flex-direction: column
  gap: 6px
  flex: 1
  min-width: 0
  margin-top: 10px

.campo-label
  font-size: 0.85rem
  color: rgba(255, 255, 255, 0.7)

// Phase A multi-variant create-form. The list grows vertically; each row is
// a slightly-boxed group so it reads as a distinct variant.
.variante-edit-list
  display: flex
  flex-direction: column
  gap: 10px

.variante-edit-row
  background: rgba(255, 255, 255, 0.03)
  border: 1px solid rgba(255, 255, 255, 0.08)
  border-radius: 6px
  padding: 8px 10px
  display: flex
  flex-direction: column
  gap: 6px

.variante-edit-head
  display: flex
  align-items: center
  justify-content: space-between

.variante-edit-num
  font-size: 0.75rem
  color: rgba(255, 255, 255, 0.5)
  letter-spacing: 0.5px

// Photo-preview carousel in the Anunciar produto modal — same shape as the
// produto card's `.produto-carousel`. Both take the uploaded photo's own
// aspect ratio (see the `.carousel-fit*` rules in style.css), so the seller
// previews the portrait shot
// uncropped rather than seeing a landscape crop of it.
:deep(.novo-foto-carousel)
  width: 100%
  min-height: 200px
  // Preview inside a modal, which scrolls — keep the photo well short of
  // filling it so the form fields below stay reachable.
  --carousel-fit-max-h: min(42vh, 300px)
  border-radius: 8px
  overflow: hidden
  background-color: rgba(255, 255, 255, 0.05)

.novo-foto-remove
  position: absolute
  top: 8px
  right: 8px
  width: 26px
  height: 26px
  border-radius: 50%
  border: none
  background: rgba(208, 48, 80, 0.9)
  color: #fff
  cursor: pointer
  line-height: 1
  font-size: 1.1rem
  z-index: 1

// "+ foto" do anúncio (BotaoAdicionarFoto, já centrado).
.novo-foto-add-row
  margin-top: 8px

// Lei 10.711/2003 attestation block — boxed off so it reads as a deliberate
// legal-warning section rather than another tick in the form. Border + tinted
// background mirror the .n-alert pattern Naive UI uses for `type="warning"`,
// without actually using an n-alert (which would carry an icon and squeezed
// padding that doesn't fit a checkbox-in-text layout).
.compliance-callout
  border: 1px solid rgba(240, 160, 32, 0.4)
  background-color: rgba(240, 160, 32, 0.06)
  border-radius: 6px
  padding: 10px 12px
  margin-top: 4px

.compliance-text
  font-size: 0.85rem
  line-height: 1.45
  color: rgba(255, 255, 255, 0.85)

.compliance-hint
  font-size: 0.75rem
  line-height: 1.4
  color: rgba(255, 255, 255, 0.55)
  margin: 8px 0 0 26px

.provenancia-hint
  font-size: 0.75rem
  line-height: 1.4
  color: rgba(255, 255, 255, 0.55)
  margin: 6px 0 0
</style>
