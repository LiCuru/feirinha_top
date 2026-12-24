<!--
  Modal "Editar produto" / "Recuperar anúncio" e suas confirmações.
  Seção da tela do Mercado: a lógica vem do useMercadoCtx().
-->
<template>
  <!-- ══════════════ EDITAR PRODUTO MODAL ══════════════ -->
  <!-- Same layout as the Anunciar produto modal, but prefilled and saving via
       PUT /auth/produtos/:id. Photos are added/removed live against the
       existing listing; variants edit in place (existing rows carry an id). -->
  <n-modal :mask-closable="false" v-model:show="showEditarModal" preset="card" :title="recuperandoAnuncio ? 'Recuperar anúncio' : 'Editar produto'" style="width: 92vw; max-width: 460px;">
    <!-- Recuperação pela lixeira (2026-10-20): confere-se tudo aqui e o
         "Salvar" é o que traz o anúncio de volta. -->
    <n-alert v-if="recuperandoAnuncio" type="info" :show-icon="false" style="margin-bottom: 12px;" data-test="recuperar-aviso">
      <template v-if="recuperandoAnuncio.motivo_lixeira === 'esgotado'">
        Este anúncio está sem estoque. Reponha as unidades abaixo e salve: ele volta à prateleira{{ grupoContexto ? ' pela fila de aprovação do grupo' : '' }}.
      </template>
      <template v-else>
        Confira estoque, preço e fotos. Ao salvar, o anúncio volta {{ grupoContexto ? 'pela fila de aprovação do grupo' : 'pausado — reative quando quiser' }}.
      </template>
    </n-alert>
    <div class="campo">
      <label class="campo-label">Fotos</label>
      <!-- `:key` no COUNT: o n-carousel em modo loop clona slides (último
           antes, primeiro depois) e não reconstrói os clones quando um
           slide entra/sai dinamicamente — adicionar a 3ª foto mostrava
           repetidas e escondia a nova. O remount refaz o trilho. -->
      <n-carousel
        v-if="editImagens.length > 0"
        :key="editImagens.length"
        :show-dots="editImagens.length > 1"
        :show-arrow="editImagens.length > 1"
        :autoplay="false"
        class="novo-foto-carousel carousel-fit"
      >
        <div v-for="img in editImagens" :key="img.id" class="novo-foto-slide carousel-fit-slide">
          <img :src="img.imagem_url ?? ''" alt="Foto do anúncio" />
          <button class="novo-foto-remove" type="button" title="Remover foto" @click="editImagemToRemove = img">×</button>
        </div>
      </n-carousel>
      <BotaoAdicionarFoto class="novo-foto-add-row" :loading="editUploadingImg" @change="onPickEditImagem" />
    </div>

    <div class="campo">
      <label class="campo-label">Título *</label>
      <n-input v-model:value="editForm.titulo" placeholder="Ex.: Tomate orgânico" />
    </div>
    <div class="campo">
      <label class="campo-label">Descrição</label>
      <n-input v-model:value="editForm.descricao" type="textarea" :autosize="{ minRows: 2, maxRows: 4 }" />
    </div>
    <!-- D80 (2026-11-01): origem animal + registro da inspeção sanitária. -->
    <div class="campo">
      <n-checkbox v-model:checked="editForm.origem_animal" data-test="edit-origem-animal">
        Produto de origem animal (queijo, leite, carne, ovos, mel, embutidos…)
      </n-checkbox>
      <template v-if="editForm.origem_animal">
        <n-input v-model:value="editForm.registro_sanitario" placeholder="Registro da inspeção: SIM, SIE, SIF ou selo ARTE + número" maxlength="80" style="margin-top: 8px;" data-test="edit-registro-sanitario" />
        <p class="compliance-hint">O número aparece no anúncio. A Feirinha não inspeciona: quem declara responde pela veracidade.</p>
      </template>
    </div>

    <div class="campo">
      <label class="campo-label">Variantes *</label>
      <div class="variante-edit-list">
        <div
          v-for="(v, i) in editForm.unidades_tipo"
          :key="v.id ?? `new-${i}`"
          class="variante-edit-row"
        >
          <div class="variante-edit-head">
            <span class="variante-edit-num">#{{ i + 1 }}</span>
            <n-button
              size="tiny"
              circle
              type="error"
              :disabled="editForm.unidades_tipo.length <= 1"
              title="Remover esta variante"
              @click="removeEditVariante(i)"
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
              style="width: 100%;"
            />
          </div>
          <div class="campo">
            <label class="campo-label">Estoque</label>
            <n-input-number
              v-model:value="v.estoque"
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
        <n-button size="small" tertiary block @click="addEditVariante">
          + adicionar variante
        </n-button>
      </div>
    </div>

    <div class="campo" data-test="editar-tags">
      <label class="campo-label">Etiquetas (categorias)</label>
      <n-dynamic-tags v-model:value="editForm.tags" :max="4" :input-props="{ maxlength: 40 }" class="etiquetas-campo"><template #input="{ submit }"><EtiquetaInput :submit="submit" :escolhidas="editForm.tags" :max="4" /></template><template #trigger="{ activate, disabled }"><n-tag v-if="!disabled" size="small" round :bordered="false" class="etiqueta etiqueta-adicionar" role="button" tabindex="0" data-test="etiquetas-adicionar" @click="activate()" @keydown.enter="activate()">+ adicionar etiqueta</n-tag></template></n-dynamic-tags>
      <p class="campo-explicacao" style="margin: 4px 0 0;">{{ EXPLICACAO_ETIQUETAS }}</p>
    </div>
    <ResponsavelSelect v-model="editForm.responsavel_pessoa_id" vazio-label="Automático (quem publicou, se for produtora; senão do grupo)" placeholder="Automático" grupo-opcao so-produtoras />
    <!-- D42: trilha do "de quem é" deste anúncio — cada definição/troca,
         quem registrou e quando. Só sob a lente (é onde o campo existe). -->
    <div v-if="grupoContexto && (responsavelHistorico.length > 0 || loadingResponsavelHistorico)" class="responsavel-historico" data-test="responsavel-historico">
      <div class="responsavel-historico-titulo">Histórico de quem é</div>
      <n-spin v-if="loadingResponsavelHistorico" size="small" />
      <div v-for="h in responsavelHistorico" :key="h.id" class="responsavel-historico-linha">
        <span class="responsavel-historico-nome">{{ h.responsavel?.nome ?? h.pessoa_nome ?? 'Do grupo' }}</span>
        <span class="responsavel-historico-meta">
          {{ RESPONSAVEL_ORIGEM[h.origem] ?? h.origem }}
          · por <strong>{{ h.registrado_por?.nome || h.registrado_por?.username_slug || 'sistema' }}</strong>
          · {{ formatDataHora(h.registrado_em) }}
        </span>
      </div>
    </div>
    <!-- Vincular produção saiu daqui (2026-09-07): uma porta só, o ícone
         de vínculo no canto do card — editar é título, preço, variantes,
         fotos e responsável. -->
    <p class="provenancia-hint" style="margin: 20px 0;">
      Vincular um registro o torna <strong>público</strong> para que compradores
      possam vê-lo. Limpar o campo desfaz o vínculo (a visibilidade do registro
      permanece pública). Só produção <strong>com foto</strong> pode ser vinculada.
    </p>

    <n-button type="primary" block :loading="salvandoEdicao" :disabled="!editForm.titulo.trim() || editForm.titulo.trim().length < 2" data-test="btn-salvar-edicao" @click="recuperandoAnuncio ? (showConfirmarRecuperar = true) : salvarEdicao()">{{ recuperandoAnuncio ? 'Salvar e recuperar' : 'Salvar alterações' }}</n-button>
  </n-modal>


  <!-- Confirmação do "Salvar e recuperar" (2026-10-20): recuperar põe o
       anúncio de volta (na fila do grupo ou pausado na vitrine) — um
       toque a mais contra o clique sem querer, no desenho dos outros
       "Confirmar …?" do view. -->
  <n-modal :mask-closable="false"
    v-model:show="showConfirmarRecuperar"
    preset="card"
    :title="tituloComGrupo('Recuperar anúncio?')"
    style="width: min(92vw, 420px);"
    size="small"
    :bordered="false"
  >
    <div class="confirm-form">
      <span class="confirm-hint">
        <strong>{{ editForm.titulo.trim() || recuperandoAnuncio?.titulo || 'O anúncio' }}</strong> sai de "Anúncios excluídos"
        <template v-if="recuperandoAnuncio?.motivo_lixeira === 'esgotado'">assim que tiver estoque</template>
        e volta {{ grupoContexto ? 'pela fila de aprovação do grupo' : 'pausado — reative quando quiser' }}.
        As alterações feitas aqui serão salvas.
      </span>
      <div class="confirm-acoes">
        <n-button size="small" secondary :disabled="salvandoEdicao" @click="showConfirmarRecuperar = false">Voltar</n-button>
        <n-button size="small" type="primary" :loading="salvandoEdicao" data-test="btn-recuperar-confirmar" @click="confirmarRecuperar">Salvar e recuperar</n-button>
      </div>
    </div>
  </n-modal>


  <!--
    Confirm removing a photo inside the Editar-produto modal. Photos detach
    from the listing immediately (outside the modal's save), so this is the
    only chance to back out.
  -->
  <n-modal :mask-closable="false"
    :show="editImagemToRemove !== null"
    preset="dialog"
    type="warning"
    title="Remover foto?"
    content="Remover esta foto do anúncio? Esta ação não pode ser desfeita."
    positive-text="Remover"
    negative-text="Cancelar"
    :positive-button-props="{ type: 'error' }"
    @positive-click="doRemoverEditImagemConfirmed"
    @negative-click="editImagemToRemove = null"
    @close="editImagemToRemove = null"
    @mask-click="editImagemToRemove = null"
  />
</template>

<script setup lang="ts">
import EtiquetaInput from '../../components/EtiquetaInput.vue'
import ResponsavelSelect from '../../components/ResponsavelSelect.vue'
import { grupoContexto } from '../../stores/GrupoContexto'
import { selectOnFocus } from '../../utils/selectOnFocus'
import InputDecimalMascara from '../../components/InputDecimalMascara.vue'
import BotaoAdicionarFoto from '../../components/BotaoAdicionarFoto.vue'
import { useMercadoCtx } from './useMercado'
import { formatDataHora, tituloComGrupo } from './useMercadoBase'
import { numericKeypadInput, parseNumberLoose } from './useMercadoCarrinho'
import { EXPLICACAO_ETIQUETAS, RESPONSAVEL_ORIGEM } from './useMercadoAnuncios'

const {
  addEditVariante, confirmarRecuperar, doRemoverEditImagemConfirmed, editForm, editImagemToRemove,
  editImagens, editUploadingImg, loadingResponsavelHistorico, onPickEditImagem, recuperandoAnuncio,
  removeEditVariante, responsavelHistorico, salvandoEdicao, salvarEdicao, showConfirmarRecuperar,
  showEditarModal, unidadeOptions,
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

// D42: trilha do "de quem é" no modal de edição.
.responsavel-historico
  margin-top: 8px
  padding: 8px 10px
  border-radius: 8px
  background: rgba(255, 255, 255, 0.04)

.responsavel-historico-titulo
  font-size: 0.78rem
  font-weight: 600
  color: rgba(255, 255, 255, 0.7)
  margin-bottom: 4px

.responsavel-historico-linha
  display: flex
  flex-wrap: wrap
  gap: 2px 8px
  padding: 3px 0
  font-size: 0.78rem

.responsavel-historico-nome
  font-weight: 500
  color: rgba(255, 255, 255, 0.9)

.responsavel-historico-meta
  color: rgba(255, 255, 255, 0.55)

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
