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
    :title="tituloComGrupo(entregaToCheckout?.frete_metodo === 'correios' ? 'Confirmar postagem?' : 'Confirmar entrega?')"
    style="width: min(92vw, 420px);"
    size="small"
    :bordered="false"
  >
    <div class="confirm-form">
      <span class="confirm-hint">
        O pedido de <strong>{{ nomeUser(entregaToCheckout?.comprador ?? null) }}</strong>
        ({{ metodoLabel(entregaToCheckout?.frete_metodo ?? null) }})
        será marcado como <strong data-test="checkout-estado">{{ entregaToCheckout?.frete_metodo === 'correios' ? 'postado' : 'entregue' }}</strong>
        e o comprador será avisado<template v-if="entregaToCheckout?.frete_metodo === 'correios'"> de que o pacote foi postado</template>.
      </span>
      <!-- Correios: a baixa é a POSTAGEM — quem postou cola aqui o código
           de rastreio do comprovante. Obrigatório (como o valor e o
           recibo): é a resposta do comprador para "cadê meu pedido?". -->
      <span v-if="entregaToCheckout?.frete_metodo === 'correios' && entregaToCheckout?.etiqueta" class="confirm-hint" data-test="checkout-com-etiqueta">
        Este pedido tem etiqueta do Melhor Envio: o rastreio e o valor pago
        vêm dela, sem recibo para anexar. Confirme quando o pacote tiver
        saído (coletado ou postado).
      </span>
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
      <div class="confirm-acoes">
        <n-button size="small" secondary :disabled="checkoutPendente !== null || freteComprovanteUploading" @click="entregaToCheckout = null">
          Voltar
        </n-button>
        <n-button
          size="small"
          type="primary"
          :loading="checkoutPendente !== null"
          :disabled="(precisaDadosDoBalcao(entregaToCheckout) && (!rastreioCheckoutOk || custoCorreiosCheckout == null || !entregaToCheckout?.comprovante_postagem || (!!grupoContexto && !custoPagoPorCheckout))) || freteComprovanteUploading"
          @click="confirmarCheckout"
        >
          {{ entregaToCheckout?.frete_metodo === 'correios' ? 'Confirmar postagem' : 'Confirmar entrega' }}
        </n-button>
      </div>
    </div>
  </n-modal>


  <!--
    Entrega NÃO realizada (2026-11-13): quem foi entregar diz por quê. O
    pedido continua aguardando entrega; quem comprou recebe o aviso com o
    motivo. As opções mudam com o tipo de entrega.
  -->
  <n-modal
    v-model:show="naoEntregueOpen"
    preset="card"
    :title="tituloComGrupo('Não conseguiu entregar?')"
    header-style="text-align: center;"
    style="width: min(92vw, 420px);"
    size="small"
    :bordered="false"
  >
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
      <div class="confirm-acoes">
        <n-button size="small" secondary :disabled="naoEntregueEnviando" @click="entregaNaoFeita = null">
          Voltar
        </n-button>
        <n-button
          size="small"
          type="primary"
          :loading="naoEntregueEnviando"
          :disabled="!naoEntregueMotivo || (naoEntregueMotivo === 'outro' && !naoEntregueNota.trim())"
          data-test="nao-entregue-confirmar"
          @click="confirmarNaoEntregue"
        >
          Registrar
        </n-button>
      </div>
    </div>
  </n-modal>
</template>

<script setup lang="ts">
import { grupoContexto } from '../../stores/GrupoContexto'
import FreteComprovanteBotao from '../../components/FreteComprovanteBotao.vue'
import InputDecimalMascara from '../../components/InputDecimalMascara.vue'
import { useMercadoCtx } from './useMercado'
import { nomeUser, tituloComGrupo } from './useMercadoBase'
import { metodoLabel, precisaDadosDoBalcao } from './useMercadoEntregas'

const {
  checkoutPendente, confirmarCheckout, confirmarNaoEntregue, custoCorreiosCheckout,
  custoPagoPorCheckout, entregaCheckoutOpen, entregaNaoFeita, entregaToCheckout,
  freteComprovanteUploading, motivosNaoEntregue, naoEntregueEnviando, naoEntregueMotivo,
  naoEntregueNota, naoEntregueOpen, rastreioCheckout, rastreioCheckoutOk,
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

.confirm-hint
  font-size: 0.85rem
  color: rgba(255, 255, 255, 0.75)
  line-height: 1.4

.postagem-pago-por
  display: flex
  flex-direction: column
  gap: 4px
  margin-top: 8px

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

// Picker do comprovante no modal de reembolso (mesmo visual do FreteComprovanteBotao).
.fc-bloco
  display: flex
  align-items: center
  gap: 8px
  flex-wrap: wrap
  margin: 8px 0
</style>
