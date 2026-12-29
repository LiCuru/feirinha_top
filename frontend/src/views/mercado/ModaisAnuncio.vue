<!--
  Modais menores dos anúncios: etiquetas, vincular produção,
  aprovar, reprovar, pausar, reativar, excluir e histórico.
  Seção da tela do Mercado: a lógica vem do useMercadoCtx().
-->
<template>
  <!-- Etiquetas pela moderação, no feed (2026-11-19). Em "Meus/Nossos
       anúncios" esta janela não abre mais (2026-12-22): ver etiquetaDireta. -->
  <n-modal :mask-closable="false" v-model:show="showTagsModal" preset="card" :title="`Etiquetas — ${tagsAnuncio.titulo ?? 'Anúncio'}`" style="width: min(440px, 94vw);">
    <n-dynamic-tags v-model:value="tagsAnuncio.nomes" :max="4" :input-props="{ maxlength: 40 }" class="etiquetas-campo" data-tags-modal><template #input="{ submit }"><EtiquetaInput :submit="submit" :escolhidas="tagsAnuncio.nomes" :max="4" :so-da-feira="tagsAnuncio.moderacao" /></template></n-dynamic-tags>
    <p v-if="tagsAnuncio.moderacao" class="campo-explicacao" style="margin: 8px 0 0;" data-test="tags-moderacao-aviso">Você está corrigindo este anúncio pela moderação. Toque numa etiqueta que já existe na feira ou digite uma nova. A troca fica registrada na linha do tempo do anúncio.</p>
    <p v-else class="campo-explicacao" style="margin: 8px 0 0;">{{ EXPLICACAO_ETIQUETAS }}</p>
    <template #footer>
      <div class="acoes-confirmacao">
        <n-button secondary :disabled="tagsAnuncio.salvando" @click="showTagsModal = false">Cancelar</n-button>
        <n-button type="primary" strong :loading="tagsAnuncio.salvando" data-test="tags-anuncio-salvar" @click="salvarTagsAnuncio">Salvar</n-button>
      </div>
    </template>
  </n-modal>


  <!-- Etiqueta direto do card de "Meus/Nossos anúncios" (2026-12-22): a mesma
       janela "Adicionar etiqueta" de Finanças, sem a janela do meio. O span
       escondido guarda o "+" que o componente desenha no lugar do campo. -->
  <span v-if="etiquetaDireta.anuncio" :key="etiquetaDireta.anuncio.id" style="display: none;">
    <EtiquetaInput :submit="etiquetaEscolhidaNoCard" :escolhidas="etiquetaDireta.nomes" :max="4" />
  </span>

  <!-- ══════════════ VINCULAR PLANTIO / COLHEITA (edit existing) ══════════════ -->
  <n-modal :mask-closable="false" v-model:show="showVincularModal" preset="card" title="Vincular produção" style="width: 92vw; max-width: 460px;">
    <ResponsavelSelect v-model="vincularForm.responsavel_pessoa_id" vazio-label="Automático (quem publicou, se for produtora; senão do grupo)" placeholder="Automático" grupo-opcao so-produtoras />
    <div class="campo">
      <label class="campo-label">Atividade</label>
      <!-- N:N (2026-09-06): mais de uma atividade por anúncio — plantio +
           colheita + fabricação juntos. Cada escolhida ganha o 👁 Ver. -->
      <n-select v-model:value="vincularForm.atividade_ids" v-model:show="vincularSelectAberto" :options="atividadeOptions" multiple placeholder="Selecione plantios, colheitas ou fabricações seus" clearable filterable :virtual-scroll="false" :menu-props="{ class: 'prov-select-menu' }" :render-label="renderProvOption" :render-tag="renderProvTag" style="width: 100%;" />
      <div v-if="vincularForm.atividade_ids.length" class="prov-escolhidas" data-test="prov-escolhidas">
        <div v-for="id in vincularForm.atividade_ids" :key="id" class="vincular-row prov-escolhida">
          <span class="prov-escolhida-rotulo">{{ rotuloProvenanciaPorId(id) }}</span>
          <n-button quaternary size="small" title="Ver esta atividade antes de vincular" @click="previewProvenancia(id)">👁 Ver</n-button>
        </div>
      </div>
    </div>
    <p class="provenancia-hint" style="margin: 20px 0;">
      Vincular um registro o torna <strong>público</strong> para que compradores
      possam vê-lo. Limpar o campo desfaz o vínculo (a visibilidade do registro
      permanece pública). Só produção <strong>com foto</strong> pode ser vinculada.
    </p>
    <n-button type="primary" block :loading="salvandoVinculo" style="font-weight: 700;" @click="salvarVinculo">Vincular produção</n-button>
  </n-modal>


  <!-- Pré-visualização da atividade escolhida nos modais de anúncio
       (criar / editar / vincular). Empilha por cima do modal do anúncio —
       que fica aberto, com a seleção intacta. Só leitura: o vínculo é
       decidido no modal de baixo. -->
  <n-modal :mask-closable="false" v-model:show="showProvPreview" @after-leave="provPreviewId = null">
    <AtividadeDetailView
      v-if="provPreviewId"
      :atividade-id="provPreviewId"
      :editable="false"
      closable
      @close="showProvPreview = false"
    />
  </n-modal>


  <!-- Confirm approving a pending listing (Aprovar Anúncios → "Aprovar"). -->
  <n-modal :mask-closable="false"
    :show="anuncioToAprovar !== null"
    preset="dialog"
    :negative-button-props="{ secondary: true, ghost: false }"
    type="success"
    title="Aprovar anúncio?"
    positive-text="Aprovar"
    negative-text="Cancelar"
    :positive-button-props="{ type: 'primary' }"
    @positive-click="doAprovarConfirmed"
    @negative-click="anuncioToAprovar = null"
    @close="anuncioToAprovar = null"
    @mask-click="anuncioToAprovar = null"
  >
    <div v-if="grupoContexto?.nome" class="grupo-confirmacao">Grupo · {{ grupoContexto.nome }}</div>
    <strong>{{ anuncioToAprovar?.titulo ?? 'O anúncio' }}</strong> vai aparecer no Mercado em nome do grupo.
  </n-modal>


  <!--
    Confirm rejecting a pending listing. A card rather than the `dialog`
    preset the sibling confirms use, because it carries an input: the
    optional motivo, which becomes the body of the submitter's notificação.
  -->
  <n-modal :mask-closable="false"
    v-model:show="anuncioReprovarOpen"
    preset="card"
    title="Reprovar anúncio?"
    style="width: min(440px, 94vw);"
    size="small"
    :bordered="false"
  >
    <div v-if="grupoContexto?.nome" class="grupo-confirmacao">Grupo · {{ grupoContexto.nome }}</div>
    <div class="reprovar-form">
      <span class="reprovar-hint">
        <strong>{{ anuncioToReprovar?.titulo ?? 'O anúncio' }}</strong> sai da fila sem ser publicado.
        Quem enviou recebe um aviso e pode corrigir o anúncio e enviar de novo.
      </span>
      <n-input
        v-model:value="reprovarMotivo"
        type="textarea"
        :autosize="{ minRows: 2, maxRows: 6 }"
        maxlength="500"
        show-count
        placeholder="Explique o motivo a quem enviou (opcional)"
        :disabled="reprovandoId !== null"
      />
    </div>
    <template #footer>
      <div class="acoes-confirmacao">
        <n-button secondary :disabled="reprovandoId !== null" @click="anuncioToReprovar = null">Cancelar</n-button>
        <n-button type="error" :loading="reprovandoId !== null" @click="doReprovarConfirmed">Reprovar</n-button>
      </div>
    </template>
  </n-modal>


  <!-- Confirm pausing a listing (Anúncios → "Pausar venda"). -->
  <n-modal :mask-closable="false"
    :show="anuncioToPause !== null"
    preset="dialog"
    :negative-button-props="{ secondary: true, ghost: false }"
    type="warning"
    title="Pausar venda?"
    positive-text="Pausar venda"
    negative-text="Cancelar"
    :positive-button-props="{ type: 'primary' }"
    @positive-click="doPausarConfirmed"
    @negative-click="anuncioToPause = null"
    @close="anuncioToPause = null"
    @mask-click="anuncioToPause = null"
  >
    <div v-if="grupoContexto?.nome" class="grupo-confirmacao">Grupo · {{ grupoContexto.nome }}</div>
    <strong>{{ anuncioToPause?.titulo ?? 'O anúncio' }}</strong> fica fora da vitrine até você reativar a venda.
  </n-modal>


  <!-- Confirm reactivating a paused listing (tag "pausado" → play). -->
  <n-modal :mask-closable="false"
    :show="anuncioToReactivate !== null"
    preset="dialog"
    :negative-button-props="{ secondary: true, ghost: false }"
    type="success"
    title="Reativar venda?"
    positive-text="Reativar"
    negative-text="Cancelar"
    :positive-button-props="{ type: 'primary' }"
    @positive-click="doReativarConfirmed"
    @negative-click="anuncioToReactivate = null"
    @close="anuncioToReactivate = null"
    @mask-click="anuncioToReactivate = null"
  >
    <div v-if="grupoContexto?.nome" class="grupo-confirmacao">Grupo · {{ grupoContexto.nome }}</div>
    <strong>{{ anuncioToReactivate?.titulo ?? 'O anúncio' }}</strong> volta a aparecer na vitrine para quem quiser comprar.
  </n-modal>


  <!-- Confirm removing a listing (Anúncios → trash). -->
  <n-modal :mask-closable="false"
    :show="anuncioToRemove !== null"
    preset="dialog"
    :negative-button-props="{ secondary: true, ghost: false }"
    type="warning"
    title="Excluir anúncio?"
    positive-text="Excluir"
    negative-text="Cancelar"
    :positive-button-props="{ type: 'error' }"
    @positive-click="doRemoverConfirmed"
    @negative-click="anuncioToRemove = null"
    @close="anuncioToRemove = null"
    @mask-click="anuncioToRemove = null"
  >
    <div v-if="grupoContexto?.nome" class="grupo-confirmacao">Grupo · {{ grupoContexto.nome }}</div>
    <strong>{{ anuncioToRemove?.titulo ?? 'O anúncio' }}</strong> sai da vitrine. Você pode recuperar o anúncio em <strong>Anúncios excluídos</strong>.
    <p class="texto-confirmacao">{{ grupoContexto ? 'Ao recuperar, o anúncio volta para a fila de aprovação do grupo.' : 'Ao recuperar, o anúncio fica pausado até você reativar a venda.' }}</p>
  </n-modal>


  <!--
    Histórico do anúncio — the info-icon modal on Meus/Nossos Anúncios and
    on the approval queue: who created, edited and approved the listing.
    Same audit-row visual language as the compra history modal above.
  -->
  <n-modal :mask-closable="false"
    v-model:show="showHistorico"
    preset="card"
    :title="`Histórico — ${historicoTitulo}`"
    style="width: 92vw; max-width: 440px;"
  >
    <n-spin v-if="loadingHistorico" style="display: block; margin: 20px auto;" />
    <template v-else>
      <n-empty v-if="historicoEventos.length === 0" description="Sem eventos registrados" />
      <div v-for="(e, i) in historicoEventos" :key="i" class="audit-row">
        <div class="audit-row-head">
          <span class="audit-row-icon" :class="e.tipo === 'aprovado' ? 'audit-row-icon-ok' : 'audit-row-icon-muted'">✓</span>
          <span class="audit-row-label">{{ historicoLabel(e) }}</span>
        </div>
        <div class="audit-row-meta">
          por <strong>{{ e.usuario?.nome || e.usuario?.username_slug || 'sistema' }}</strong>
          · {{ formatDataHora(e.em) }}
        </div>
      </div>
    </template>
  </n-modal>
</template>

<script setup lang="ts">
import EtiquetaInput from '../../components/EtiquetaInput.vue'
import ResponsavelSelect from '../../components/ResponsavelSelect.vue'
import AtividadeDetailView from '../../components/AtividadeDetailView.vue'
import { grupoContexto } from '../../stores/GrupoContexto'
import { useMercadoCtx } from './useMercado'
import { formatDataHora } from './useMercadoBase'
import { EXPLICACAO_ETIQUETAS, historicoLabel, renderProvOption, renderProvTag } from './useMercadoAnuncios'

const {
  anuncioReprovarOpen, anuncioToAprovar, anuncioToPause, anuncioToReactivate, anuncioToRemove,
  anuncioToReprovar, atividadeOptions, etiquetaDireta, etiquetaEscolhidaNoCard, doAprovarConfirmed, doPausarConfirmed,
  doReativarConfirmed, doRemoverConfirmed, doReprovarConfirmed,
  historicoEventos, historicoTitulo, loadingHistorico, previewProvenancia,
  provPreviewId, reprovandoId, reprovarMotivo, rotuloProvenanciaPorId,
  salvandoVinculo, salvarTagsAnuncio, salvarVinculo, showHistorico,
  showProvPreview, showTagsModal, showVincularModal, tagsAnuncio,
  vincularForm, vincularSelectAberto,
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

.reprovar-form
  display: flex
  flex-direction: column
  gap: 12px

.reprovar-hint
  font-size: 0.8rem
  color: rgba(255, 255, 255, 0.6)
  line-height: 1.4


// Select + "Ver" preview button on one line in the Vincular modal.
.vincular-row
  display: flex
  align-items: center
  gap: 8px

  // Make the Vincular produção selects 50% taller (default 34px → 51px). Naive
  // sets --n-height inline on .n-base-selection, so override it with !important.
  :deep(.n-base-selection)
    --n-height: 51px !important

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

// Audit modal rows — one per workflow step that actually fired. Vertical
// stack with a tiny accent dot per row, label on top + actor/timestamp
// meta beneath. Tones mirror the status tag colors: ok=primary green,
// error=red (cancel), muted=neutral (refund).
.audit-row
  padding: 10px 0
  border-bottom: 1px solid rgba(255, 255, 255, 0.06)

  &:last-child
    border-bottom: none

.audit-row-head
  display: flex
  align-items: center
  gap: 8px

.audit-row-icon
  display: inline-flex
  align-items: center
  justify-content: center
  width: 20px
  height: 20px
  border-radius: 50%
  font-size: 0.75rem
  font-weight: 600
  color: #000

.audit-row-icon-ok
  background-color: #7fe7c4

.audit-row-icon-muted
  background-color: rgba(255, 255, 255, 0.4)

.audit-row-label
  font-weight: 500
  color: rgba(255, 255, 255, 0.9)

.audit-row-meta
  margin-top: 4px
  margin-left: 28px
  font-size: 0.78rem
  color: rgba(255, 255, 255, 0.6)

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

.provenancia-hint
  font-size: 0.75rem
  line-height: 1.4
  color: rgba(255, 255, 255, 0.55)
  margin: 6px 0 0

.evento-timeline
  margin-top: 8px
  max-height: 45vh
  overflow-y: auto
  // Neste modal todo tique é verde: a linha do tempo do comprador conta a
  // história, não julga as etapas (o modal de auditoria do vendedor mantém
  // os tons vermelho/cinza).
  .audit-row-icon
    background-color: #7fe7c4
</style>
