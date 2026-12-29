<!--
  Modais da entrega: confirmar a entrega e entrega não realizada.
  Seção da tela do Mercado: a lógica vem do useMercadoCtx().
-->
<template>
  <!--
    Confirmar o hand-off de uma entrega (aba Entregas → "Registrar entrega").
    Marcar entregue dispara o relógio do repasse e notifica o comprador,
    então passa pela mesma confirmação dos outros atos do view.
  -->
  <n-modal :mask-closable="false"
    v-model:show="entregaCheckoutOpen"
    preset="card"
    :title="tituloCheckout"
    :aria-label="tituloCheckout"
    aria-describedby="resumo-entrega aviso-entrega"
    style="width: min(440px, 94vw);"
    content-style="padding: 12px var(--janela-recuo) 18px;"
    size="small"
    :bordered="false"
  >
    <div v-if="entregaToCheckout" class="confirm-form">
      <ResumoEntrega id="resumo-entrega" :comprador="entregaToCheckout.comprador" data-test="checkout-resumo">
        <span>{{ entregaToCheckout.itens_count }} {{ entregaToCheckout.itens_count === 1 ? 'item' : 'itens' }}</span>
        <span v-if="entregaToCheckout.total != null">Total <strong class="total-entrega">{{ formatBRL(entregaToCheckout.total) }}</strong></span>
      </ResumoEntrega>
      <p id="aviso-entrega" class="aviso-entrega">
        Vamos marcar o pedido como <strong data-test="checkout-estado">{{ postagem ? 'postado' : 'entregue' }}</strong>
        e avisar quem comprou.
      </p>
      <AvisoConfiguracao v-if="!postagem" tipo="info" detalhes="Como desfazer?" data-test="checkout-desfazer-aviso">
        Dá para desfazer em até <strong>{{ DESFAZER_ENTREGA_MINUTOS_HISTORICO }} minutos</strong>.
        <template #detalhes>
          <template v-if="podeGerenciarEntregas">
            <p>No <strong>Histórico de entregas</strong>, abra o pedido e toque em <strong>Desfazer entrega</strong>.</p>
            <p>Ou, em <strong>Vendas</strong>, desmarque <strong>Entregue</strong>.</p>
          </template>
          <p v-else>Peça a quem gerencia as entregas do grupo para desfazer a confirmação no <strong>Histórico de entregas</strong>.</p>
        </template>
      </AvisoConfiguracao>
      <!-- Correios: a baixa é a POSTAGEM — quem postou cola aqui o código
           de rastreio do comprovante. Obrigatório (como o valor e o
           recibo): é a resposta do comprador para "cadê meu pedido?". -->
      <AvisoConfiguracao v-else-if="entregaToCheckout.etiqueta" tipo="info" data-test="checkout-com-etiqueta">
        Confirme só depois da coleta ou postagem. A etiqueta do Melhor Envio já informa o rastreio e o valor pago. Não precisa anexar recibo.
      </AvisoConfiguracao>
      <template v-if="precisaDadosDoBalcao(entregaToCheckout)">
        <n-input
          v-model:value="rastreioCheckout"
          size="small"
          placeholder="Código de rastreio (ex.: AA123456789BR) — obrigatório"
          :maxlength="30"
          :disabled="checkoutPendente !== null"
        />
        <!-- O que foi pago no balcão ao postar — card de Frete do Gastos. -->
        <InputDecimalMascara
          v-model:value="custoCorreiosCheckout"
          size="small"
          :min="0"
          placeholder="Quanto você pagou nos Correios?"
          :disabled="checkoutPendente !== null"
        >
          <template #prefix>R$</template>
        </InputDecimalMascara>
        <!-- O recibo do balcão junto com o valor: sobe na hora da escolha
             e já fica no pedido (bucket privado); aparece no Histórico
             de entregas. OBRIGATÓRIO no Correios — o servidor recusa a
             baixa sem ele; "Confirmar" só abre com valor + recibo. -->
        <FreteComprovanteBotao
          v-if="entregaToCheckout"
          :compra-id="entregaToCheckout.id"
          :disabled="checkoutPendente !== null"
          :ja-anexado="!!entregaToCheckout.comprovante_postagem"
          rotulo="Anexar comprovante dos Correios (obrigatório)"
          @anexado="() => { if (entregaToCheckout) entregaToCheckout.comprovante_postagem = true }"
          @update:uploading="(v: boolean) => freteComprovanteUploading = v"
        />
        <!-- Venda de GRUPO: quem pagou a postagem. "Do meu bolso" vira
             pendência de reembolso em Repasses do grupo (o valor acima,
             para quem deu a baixa); "dinheiro do grupo" não gera nada. -->
        <div v-if="grupoContexto" class="postagem-pago-por">
          <span class="confirm-hint">Quem pagou a postagem?</span>
          <n-radio-group v-model:value="custoPagoPorCheckout" size="small" :disabled="checkoutPendente !== null">
            <n-radio value="membro">Do meu bolso</n-radio>
            <n-radio value="grupo">Dinheiro do grupo</n-radio>
          </n-radio-group>
        </div>
        <span v-if="!rastreioCheckoutOk || custoCorreiosCheckout == null || !entregaToCheckout?.comprovante_postagem || (grupoContexto && !custoPagoPorCheckout)" class="confirm-hint">
          A postagem só é registrada com o código de rastreio, o valor pago{{ grupoContexto ? ', quem pagou' : '' }} e o comprovante dos Correios.
        </span>
      </template>
      <!-- Nota fiscal NÃO entra aqui (2026-10-12): a baixa da entrega é só
           a entrega. A nota continua em Vendas feitas (bloco 🧾 da venda)
           e o aviso de pendência fica no topo de Entregas pendentes. -->
    </div>
    <template #footer>
      <div class="acoes-confirmacao">
        <n-button secondary :disabled="checkoutPendente !== null || freteComprovanteUploading" @click="entregaToCheckout = null">
          Cancelar
        </n-button>
        <n-button
          type="primary"
          :loading="checkoutPendente !== null"
          :disabled="(precisaDadosDoBalcao(entregaToCheckout) && (!rastreioCheckoutOk || custoCorreiosCheckout == null || !entregaToCheckout?.comprovante_postagem || (!!grupoContexto && !custoPagoPorCheckout))) || freteComprovanteUploading"
          @click="confirmarCheckout"
        >
          Confirmar
        </n-button>
      </div>
    </template>
  </n-modal>


  <!--
    Entrega NÃO realizada (2026-11-13): quem foi entregar diz por quê. O
    pedido continua aguardando entrega; quem comprou recebe o aviso com o
    motivo. As opções mudam com o tipo de entrega.
  -->
  <n-modal
    v-model:show="naoEntregueOpen"
    preset="card"
    title="Não conseguiu entregar?"
    style="width: min(440px, 94vw);"
    size="small"
    :bordered="false"
  >
    <div v-if="grupoContexto?.nome" class="grupo-confirmacao">Grupo · {{ grupoContexto.nome }}</div>
    <div class="confirm-form" data-test="nao-entregue-form">
      <span class="confirm-hint">
        O pedido de <strong>{{ nomeUser(entregaNaoFeita?.comprador ?? null) }}</strong>
        ({{ metodoLabel(entregaNaoFeita?.frete_metodo ?? null) }}) <strong>continua na fila de entregas</strong>.
        Quem comprou será avisado do motivo, para combinar uma nova entrega.
      </span>
      <n-radio-group v-model:value="naoEntregueMotivo" class="radios-azuis">
        <n-space vertical :size="14">
          <n-radio v-for="m in motivosNaoEntregue" :key="m.value" :value="m.value">{{ m.label }}</n-radio>
        </n-space>
      </n-radio-group>
      <n-input
        v-model:value="naoEntregueNota"
        type="textarea"
        :autosize="{ minRows: 2, maxRows: 4 }"
        maxlength="500"
        :placeholder="naoEntregueMotivo === 'outro' ? 'Conte o que aconteceu' : 'Quer acrescentar algum detalhe? (opcional)'"
      />
    </div>
    <template #footer>
      <div class="acoes-confirmacao">
        <n-button secondary :disabled="naoEntregueEnviando" @click="entregaNaoFeita = null">Cancelar</n-button>
        <n-button type="primary"
          :loading="naoEntregueEnviando"
          :disabled="!naoEntregueMotivo || (naoEntregueMotivo === 'outro' && !naoEntregueNota.trim())"
          data-test="nao-entregue-confirmar"
          @click="confirmarNaoEntregue"
        >
          Registrar
        </n-button>
      </div>
    </template>
  </n-modal>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { grupoContexto } from '../../stores/GrupoContexto'
import AvisoConfiguracao from '../../components/AvisoConfiguracao.vue'
import FreteComprovanteBotao from '../../components/FreteComprovanteBotao.vue'
import InputDecimalMascara from '../../components/InputDecimalMascara.vue'
import ResumoEntrega from './ResumoEntrega.vue'
import { useMercadoCtx } from './useMercado'
import { formatBRL, nomeUser } from './useMercadoBase'
import { DESFAZER_ENTREGA_MINUTOS_HISTORICO, metodoLabel, precisaDadosDoBalcao } from './useMercadoEntregas'

const {
  checkoutPendente, confirmarCheckout, confirmarNaoEntregue, custoCorreiosCheckout,
  custoPagoPorCheckout, entregaCheckoutOpen, entregaNaoFeita, entregaToCheckout,
  freteComprovanteUploading, motivosNaoEntregue, naoEntregueEnviando, naoEntregueMotivo,
  naoEntregueNota, naoEntregueOpen, podeGerenciarEntregas, rastreioCheckout, rastreioCheckoutOk,
} = useMercadoCtx()

const postagem = computed(() => entregaToCheckout.value?.frete_metodo === 'correios')
const tituloCheckout = computed(() => {
  if (postagem.value) return 'Confirmar postagem?'
  return entregaToCheckout.value?.frete_metodo === 'retirada' ? 'Confirmar retirada?' : 'Confirmar entrega?'
})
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

// Bullet marcado em azul (--cor-link) em vez do laranja primário — usado no
// endereço do carrinho e na forma de entrega do modal de frete. O Naive injeta
// as cores do radio como variáveis inline no .n-radio, então sobrescrever a
// variável por classe não pega: miramos o círculo em si.
.radios-azuis
  :deep(.n-radio:hover .n-radio__dot),
  :deep(.n-radio__dot.n-radio__dot--checked)
    box-shadow: inset 0 0 0 1px var(--cor-link)
  :deep(.n-radio--focus:not(:active) .n-radio__dot)
    box-shadow: inset 0 0 0 1px var(--cor-link), 0 0 0 2px rgba(112, 192, 232, 0.3)
  :deep(.n-radio__dot.n-radio__dot--checked::before)
    background: var(--cor-link)

// Confirmação com os botões espalhados (space-around) — usada no cancelamento
// de pedido em Minhas Compras.
.confirm-form
  display: flex
  flex-direction: column
  gap: 12px

.total-entrega
  color: var(--janela-destaque)

.aviso-entrega
  margin: 0
  font-size: .9rem

.confirm-hint
  font-size: 0.85rem
  color: rgba(255, 255, 255, 0.75)
  line-height: 1.4

.postagem-pago-por
  display: flex
  flex-direction: column
  gap: 4px
  margin-top: 8px


// Picker do comprovante no modal de reembolso (mesmo visual do FreteComprovanteBotao).
.fc-bloco
  display: flex
  align-items: center
  gap: 8px
  flex-wrap: wrap
  margin: 8px 0
</style>
