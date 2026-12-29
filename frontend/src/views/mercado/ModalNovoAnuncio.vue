<!-- A lógica do anúncio e o rascunho continuam no contexto do Mercado. -->
<template>
  <n-modal
    v-model:show="showNovoModal" :mask-closable="false"
    preset="card" title="Anunciar produto" style="width: min(94vw, 520px)"
  >
    <div class="anuncio">
      <div v-if="novoOrigem" class="aviso" data-test="novo-origem">
        Dados da produção <strong>{{ novoOrigem.origem.nome || '(sem nome)' }}</strong>.
        <template v-if="!novoOrigem.atividade_ids.length">Vincule pelo anúncio depois de registrar a produção.</template>
        <template v-if="novoOrigem.fotosDeOutros">
          {{ novoOrigem.fotosDeOutros }} {{ novoOrigem.fotosDeOutros === 1 ? 'foto de outra pessoa ficou' : 'fotos de outras pessoas ficaram' }} de fora.
        </template>
      </div>

      <div class="produto">
        <label class="campo">
          <span>Nome do produto <b>*</b></span>
          <n-input v-model:value="novoForm.titulo" placeholder="Ex.: Tomate" :input-props="{ required: true }" />
        </label>
        <BotaoAdicionarFoto class="adicionar-foto" :loading="uploadingImg" @change="onPickImagem" />
      </div>
      <!-- Remontar quando muda a quantidade mantém os clones do carrossel em sincronia. -->
      <n-carousel
        v-if="novoImagemPreviews.length"
        :key="novoImagemPreviews.length"
        :show-dots="novoImagemPreviews.length > 1"
        :show-arrow="novoImagemPreviews.length > 1"
        :autoplay="false"
        class="novo-foto-carousel carousel-fit"
      >
        <div v-for="(src, i) in novoImagemPreviews" :key="i" class="novo-foto-slide carousel-fit-slide">
          <img :src="src" :alt="'Foto ' + (i + 1) + ' do produto'" />
          <button class="remover-foto" type="button" :aria-label="'Remover foto ' + (i + 1)" @click="removerNovaImagem(i)">×</button>
        </div>
      </n-carousel>

      <details class="opcional" :open="mostrarDescricaoInicial">
        <summary>Descrição e etiquetas <small v-if="novoForm.tags?.length">{{ novoForm.tags.length }}/4</small></summary>
        <div class="campos">
          <label class="campo">
            Descrição
            <n-input v-model:value="novoForm.descricao" type="textarea" placeholder="O que torna seu produto especial?" :autosize="{ minRows: 2, maxRows: 4 }" />
          </label>
          <div class="campo" data-test="novo-tags">
            <n-dynamic-tags v-model:value="novoForm.tags" :max="4" :input-props="{ maxlength: 40 }" class="etiquetas-campo">
              <template #input="{ submit }">
                <EtiquetaInput :submit="submit" :escolhidas="novoForm.tags" :max="4" />
              </template>
              <template #trigger="{ activate, disabled }">
                <n-tag
                  v-if="!disabled" size="small" round :bordered="false" class="etiqueta etiqueta-adicionar"
                  role="button" tabindex="0" data-test="etiquetas-adicionar"
                  @click="activate()" @keydown.enter="activate()" @keydown.space.prevent="activate()"
                >+ adicionar etiqueta</n-tag>
              </template>
            </n-dynamic-tags>
            <span class="dica">Até 4 etiquetas. Elas aparecem nos filtros da feira e organizam suas finanças.</span>
          </div>
        </div>
      </details>

      <section class="bloco">
        <h3>Preço e estoque</h3>
        <div v-for="(v, i) in novoForm.unidades_tipo" :key="i" class="variante-edit-row">
          <div v-if="novoForm.unidades_tipo.length > 1" class="cabecalho-opcao">
            Opção {{ i + 1 }}
            <n-button size="small" quaternary type="error" :aria-label="'Remover opção ' + (i + 1)" @click="removeVariante(i)">
              Remover
            </n-button>
          </div>
          <div class="dupla">
            <label class="campo">
              Qtd. por pacote
              <InputDecimalMascara v-model:value="v.quantidade_por_unidade" :min="0.01" @focus="selectOnFocus" />
            </label>
            <div class="campo">
              <span :id="'unidade-' + i">Unidade</span>
              <n-select v-model:value="v.unidade" :options="unidadeOptions" :aria-labelledby="'unidade-' + i" />
            </div>
            <label class="campo">
              <span>Preço do pacote <b>*</b></span>
              <InputDecimalMascara v-model:value="v.preco" :min="0">
                <template #prefix>R$</template>
              </InputDecimalMascara>
            </label>
            <div class="campo">
              <label :for="'estoque-' + i">Estoque</label>
              <n-input-number
                v-model:value="v.quantidade_inicial" :min="0" :precision="0" :parse="parseNumberLoose"
                :input-props="{ ...numericKeypadInput, id: 'estoque-' + i }" @focus="selectOnFocus"
              />
            </div>
          </div>
          <details class="rotulo" :open="novoForm.unidades_tipo.length > 1">
            <summary>Rótulo da opção <small v-if="v.rotulo">{{ v.rotulo }}</small></summary>
            <n-input v-model:value="v.rotulo" placeholder="Ex.: Cesta pequena" maxlength="120" :input-props="{ 'aria-label': 'Rótulo da opção ' + (i + 1) }" />
          </details>
        </div>
        <n-button class="adicionar-opcao" secondary block @click="addVariante">+ Outra opção de venda</n-button>
      </section>

      <section class="bloco">
        <h3>Entrega e origem</h3>
        <div class="pergunta" data-test="novo-perecivel">
          <span id="pergunta-perecivel">É perecível? <b>*</b></span>
          <n-radio-group
            :value="novoForm.perecivel" aria-labelledby="pergunta-perecivel"
            @update:value="definirPerecivel"
          >
            <n-radio-button :value="true" data-test="novo-perecivel-sim">Sim</n-radio-button>
            <n-radio-button :value="false" data-test="novo-perecivel-nao">Não</n-radio-button>
          </n-radio-group>
        </div>
        <div v-if="novoForm.perecivel === true" class="dica">
          Só Delivery ou retirada, sem os 7 dias de arrependimento.
          <template v-if="grupoContexto">O repasse é liberado na entrega.</template>
        </div>
        <div v-else-if="novoForm.perecivel === false" class="dica">
          Com despacho ativo, o peso define o frete. Quem compra tem 7 dias para se arrepender.
        </div>

        <template v-if="novoForm.enviavel_correios">
          <div class="peso">
            <label for="peso-anuncio">Peso unitário <b>*</b></label>
            <n-input-number
              v-model:value="novoForm.peso_gramas" :min="1" :max="30000" :precision="0"
              :parse="parseNumberLoose" :input-props="{ ...numericKeypadInput, id: 'peso-anuncio' }"
              placeholder="500" @focus="selectOnFocus"
            >
              <template #suffix>g</template>
            </n-input-number>
          </div>
          <details class="opcional medidas" :open="mostrarMedidasIniciais">
            <summary>Medidas da embalagem</summary>
            <div v-for="medida in medidas" :key="medida.campo" class="peso">
              <label :for="medida.campo">{{ medida.nome }}</label>
              <n-input-number
                v-model:value="novoForm[medida.campo]" :min="1" :max="150" :precision="0"
                :parse="parseNumberLoose" :input-props="{ ...numericKeypadInput, id: medida.campo }"
                placeholder="—" @focus="selectOnFocus"
              >
                <template #suffix>cm</template>
              </n-input-number>
            </div>
          </details>
        </template>

        <n-checkbox v-model:checked="novoForm.origem_animal" data-test="novo-origem-animal">
          Produto de origem animal
        </n-checkbox>
        <div v-if="novoForm.origem_animal" class="campo aviso" data-test="novo-registro-sanitario">
          <label for="registro-anuncio">Registro da inspeção sanitária <b>*</b></label>
          <n-input v-model:value="novoForm.registro_sanitario" :input-props="{ id: 'registro-anuncio' }" placeholder="Ex.: SIM 123/2026" maxlength="80" />
          <span class="dica">Informe o número do SIM, SIE, SIF ou selo ARTE. Ele fica público e você responde pela informação.</span>
        </div>
      </section>

      <div v-if="grupoContexto" class="bloco">
        <ResponsavelSelect
          v-model="novoForm.responsavel_pessoa_id" label="De quem é o produto?"
          vazio-label="Automático" placeholder="Automático" grupo-opcao so-produtoras
        />
        <div v-if="!novoForm.responsavel_pessoa_id" class="dica">
          Usa a produtora vinculada ou quem anuncia. Sem produtora, a venda fica com o grupo.
        </div>
      </div>

      <details class="opcional producao" :open="mostrarProducaoInicial">
        <summary>Vincular produção <small v-if="novoForm.atividade_ids.length">{{ novoForm.atividade_ids.length }}</small></summary>
        <div class="campos">
          <div class="campo">
            <span class="dica">Escolha registros com foto{{ grupoContexto ? ' deste grupo' : '' }}. Você pode usá-los em outros anúncios.</span>
            <n-select
              v-model:value="novoForm.atividade_ids" v-model:show="novoProvSelectAberto" :options="atividadeOptions"
              :loading="!provenanciaCarregada" multiple placeholder="Escolha a produção" clearable filterable
              :virtual-scroll="false" :menu-props="{ class: 'prov-select-menu' }" :render-label="renderProvOption"
              :render-tag="renderProvTag" aria-label="Atividades da produção" data-test="novo-atividades"
            />
            <div v-if="novoForm.atividade_ids.length" data-test="novo-prov-escolhidas">
              <div v-for="id in novoForm.atividade_ids" :key="id" class="atividade">
                <span>{{ rotuloProvenanciaPorId(id) }}</span>
                <n-button secondary size="small" title="Ver esta atividade antes de vincular" @click="previewProvenancia(id)">Ver</n-button>
              </div>
            </div>
          </div>
          <div v-if="etiquetasParaProducao.length && podeCriarProducao" class="campo" data-test="novo-producao-etiqueta">
            <span id="producao-etiqueta">Criar produção a partir de uma etiqueta</span>
            <n-select
              v-model:value="novoProducaoDaEtiqueta" :options="etiquetasParaProducao.map(t => ({ label: t, value: t }))"
              clearable placeholder="Escolha uma etiqueta" :disabled="criando" aria-labelledby="producao-etiqueta"
            />
          </div>
        </div>
      </details>
      <div v-if="novoProducaoDaEtiqueta" class="dica">
        Ao publicar, vamos criar ou reutilizar a produção <strong>{{ novoProducaoDaEtiqueta }}</strong>.
        Só aparece na vitrine se já tiver registro com foto.
      </div>
      <div v-if="novoForm.atividade_ids.length || novoProducaoDaEtiqueta" class="aviso">
        Os registros vinculados ficarão <strong>públicos</strong> no anúncio.
      </div>

      <n-alert v-if="erroPublicar" type="warning" :show-icon="false" data-testid="erro-publicar">
        {{ erroPublicar }}
        <n-button size="small" tertiary @click="irResolverPublicar">{{ grupoContexto ? 'Ir ao grupo' : 'Ir ao perfil' }}</n-button>
      </n-alert>
      <n-button type="primary" size="large" strong block :loading="criando" :disabled="!podeAnunciar" data-test="btn-publicar" @click="pedirConfirmacaoPublicar">
        Publicar anúncio
      </n-button>
    </div>
  </n-modal>

  <!-- Confirmação do "Publicar anúncio" (2026-10-20): um toque a mais
       contra o clique sem querer — publicar põe o anúncio na prateleira
       (ou na fila de aprovação do grupo) na hora. Mesmo desenho dos
       outros "Confirmar …?" do view. -->
  <n-modal :mask-closable="false"
    v-model:show="showConfirmarPublicar"
    preset="card"
    title="Publicar anúncio?"
    style="width: min(440px, 94vw);"
    size="small"
    :bordered="false"
  >
    <div class="confirm-form">
      <span class="confirm-hint">
        <strong>{{ novoForm.titulo.trim() || 'Sem título' }}</strong>
        <template v-if="grupoContexto"> vai para aprovação de <strong>{{ grupoContexto.nome }}</strong> antes de aparecer na vitrine do grupo</template>
        <template v-else> será publicado na sua vitrine</template>.
        Dá para pausar ou editar depois, em Meus anúncios.
      </span>
    </div>
    <template #footer>
      <div class="acoes-confirmacao">
        <n-button secondary :disabled="criando" @click="showConfirmarPublicar = false">Cancelar</n-button>
        <n-button type="primary" :loading="criando" data-test="btn-publicar-confirmar" @click="confirmarPublicar">{{ grupoContexto ? 'Enviar para aprovação' : 'Publicar' }}</n-button>
      </div>
    </template>
  </n-modal>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import EtiquetaInput from '../../components/EtiquetaInput.vue'
import ResponsavelSelect from '../../components/ResponsavelSelect.vue'
import { grupoContexto } from '../../stores/GrupoContexto'
import { selectOnFocus } from '../../utils/selectOnFocus'
import InputDecimalMascara from '../../components/InputDecimalMascara.vue'
import BotaoAdicionarFoto from '../../components/BotaoAdicionarFoto.vue'
import { useMercadoCtx } from './useMercado'
import { numericKeypadInput, parseNumberLoose } from './useMercadoCarrinho'
import { renderProvOption, renderProvTag } from './useMercadoAnuncios'

const {
  addVariante, atividadeOptions, confirmarPublicar, criando, erroPublicar,
  etiquetasParaProducao, irResolverPublicar, novoForm, novoImagemPreviews, novoOrigem,
  novoProducaoDaEtiqueta, novoProvSelectAberto, onPickImagem, pedirConfirmacaoPublicar, podeAnunciar,
  podeCriarProducao, previewProvenancia, provenanciaCarregada, removeVariante, removerNovaImagem,
  rotuloProvenanciaPorId, showConfirmarPublicar,
  showNovoModal, unidadeOptions, uploadingImg,
} = useMercadoCtx()

const medidas = [
  { campo: 'altura_cm', nome: 'Altura' },
  { campo: 'largura_cm', nome: 'Largura' },
  { campo: 'comprimento_cm', nome: 'Comprimento' },
] as const

// Abrir as partes já preenchidas ao retomar um rascunho ou vir da Produção.
// Depois disso, apagar o último valor não deve fechar a seção durante a edição.
const mostrarDescricaoInicial = ref(false)
const mostrarProducaoInicial = ref(false)
const mostrarMedidasIniciais = ref(false)
watch(showNovoModal, (aberto) => {
  if (!aberto) return
  const f = novoForm.value
  mostrarDescricaoInicial.value = !!(f.descricao || f.tags?.length)
  mostrarProducaoInicial.value = !!f.atividade_ids.length
  mostrarMedidasIniciais.value = medidas.some(m => f[m.campo] != null)
}, { immediate: true })

function definirPerecivel(valor: boolean) {
  novoForm.value.perecivel = valor
  novoForm.value.enviavel_correios = !valor
}
</script>

<style scoped>
.anuncio, .campos, .bloco, .campo {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 12px;
}
.anuncio {
  padding-top: 12px;
  overflow-wrap: anywhere;
  font-size: .9rem;
  line-height: 1.4;
}
.campo { gap: 5px; min-width: 0; }
.campo, .peso { color: #d6dcdb; font-size: .85rem; }
.anuncio b, .anuncio strong, .anuncio h3 { color: var(--janela-destaque); }
.anuncio h3 {
  font-size: 1rem;
  line-height: 1.3;
  font-weight: 600;
  margin: 0;
}
.produto, .pergunta, .peso, .atividade, .cabecalho-opcao {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.produto { align-items: flex-end; }
.produto .campo { flex: 1; }
.produto :deep(.adicionar-foto) { margin: 0; }
.anuncio .novo-foto-carousel {
  max-width: min(100%, 38vh, 280px);
  justify-self: center;
  border-radius: 10px;
  background: #ffffff0a;
}
.remover-foto {
  display: grid;
  place-items: center;
  position: absolute;
  top: 8px;
  right: 8px;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  border: 1px solid #ffffff50;
  background: #15171ce0;
  color: white;
  font-size: 1.45rem;
  cursor: pointer;
  z-index: 1;
}
.bloco {
  border-top: 1px solid #ffffff1c;
  padding-top: 16px;
}
.variante-edit-row { min-width: 0; }
.cabecalho-opcao {
  margin-bottom: 6px;
  font-weight: 600;
}
.variante-edit-row + .variante-edit-row {
  padding-top: 10px;
  border-top: 1px dashed #ffffff24;
}
.dupla {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  align-items: end;
}
.anuncio :deep(.n-input-number) { min-width: 0; }
.anuncio .adicionar-opcao { margin-top: -6px; color: var(--janela-destaque); }
.anuncio :deep(.n-radio-button) { min-width: 64px; text-align: center; }
.peso :deep(.n-input-number) { width: 51%; max-width: 200px; }
.medidas .peso { margin-top: 10px; }
.bloco :deep(.responsavel-select-label) { color: #edf1ef; }
.dica, .aviso, .atividade {
  font-size: .82rem;
  line-height: 1.45;
  color: #bbc4c6;
}
.aviso {
  padding: 10px 12px;
  background: #ffffff09;
  border-radius: 8px;
  border-left: 3px solid var(--janela-destaque);
  color: #edf1ef;
}
.anuncio summary {
  display: flex;
  align-items: center;
  gap: 10px;
  cursor: pointer;
  min-height: 40px;
  color: #d6dcdb;
  list-style: none;
}
.anuncio summary::-webkit-details-marker { display: none; }
.anuncio summary::after {
  content: '';
  width: 7px;
  height: 7px;
  flex: none;
  border-right: 2px solid currentColor;
  border-bottom: 2px solid currentColor;
  transform: rotate(45deg) translate(-2px, -2px);
  margin-left: auto;
}
.anuncio details[open] > summary::after { transform: rotate(225deg); }
.anuncio details[open] > summary, .anuncio summary:hover { color: var(--janela-destaque); }
.anuncio summary:focus-visible, .remover-foto:focus-visible {
  outline: 2px solid var(--janela-destaque);
  outline-offset: 2px;
}
.opcional {
  background: #ffffff08;
  border: 1px solid #ffffff15;
  border-radius: 9px;
  padding-inline: 12px;
}
.opcional[open] { padding-bottom: 12px; }
.opcional .campos { padding-top: 4px; }
.anuncio summary small {
  color: var(--janela-destaque);
  max-width: 45%;
  white-space: nowrap;
  text-overflow: ellipsis;
  overflow: hidden;
}
.rotulo[open] small { display: none; }
.rotulo summary {
  font-size: .82rem;
  color: #bbc4c6;
  padding-right: 6px;
}
.atividade { margin-top: 6px; }
.atividade span { min-width: 0; }
.producao :deep(.n-tag) { max-width: 100%; }
.producao :deep(.n-tag__content) {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.confirm-form { display: grid; gap: 18px; }
.confirm-hint { line-height: 1.5; overflow-wrap: anywhere; }

@media (max-width: 360px) {
  .dupla { gap: 10px 8px; }
  .dupla :deep(.n-input-wrapper) { padding-inline: 6px; }
  .peso :deep(.n-input-number) { width: 55%; }
}
</style>
