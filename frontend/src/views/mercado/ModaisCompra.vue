<!--
  Modais de quem compra: o que aconteceu com o pedido, devolução,
  reembolso recebido ou contestado, cancelar e "não recebi".
  Seção da tela do Mercado: a lógica vem do useMercadoCtx().
-->
<template>
  <!-- ══════════════ PIX MODAL ══════════════ -->
  <!-- "O que aconteceu com meu pedido": aberto ao tocar numa notificação
       de mudança de status. Explica a etapa e mostra o pedido por trás,
       já expandido na lista de Minhas Compras. -->
  <!-- Título sem emoji e centrado. Aberto do card ("Histórico do pedido")
       vai direto à linha do tempo: sem texto explicativo e sem a linha do
       item; aberto de um aviso mantém a explicação da etapa e o item. -->
  <n-modal :mask-closable="false"
    v-model:show="showEventoPedidoModal"
    preset="card"
    :title="eventoPedidoInfo ? eventoPedidoInfo.titulo : 'Seu pedido'"
    header-style="text-align: center;"
    style="width: 92vw; max-width: 420px;"
  >
    <template v-if="eventoPedidoInfo">
      <p v-if="eventoPedidoModal?.tipo !== 'historico'" class="evento-explicacao">{{ eventoPedidoInfo.explicacao }}</p>
      <div v-if="eventoPedidoCompra" class="evento-pedido">
        <div v-if="eventoPedidoModal?.tipo !== 'historico'" class="pedido-sub">
          {{ tituloPedido(eventoPedidoCompra) }}
          <template v-if="eventoPedidoCompra.total != null"> · {{ formatBRL(eventoPedidoCompra.total) }}</template>
        </div>
        <!-- Linha do tempo do pedido: a mesma história append-only que o
             vendedor vê no Histórico — cada etapa, quem fez e quando,
             incluindo desfeitos e o reembolso. A etapa que motivou o
             aviso fica destacada. -->
        <div class="evento-timeline">
          <div
            v-for="row in auditoriaRows(eventoPedidoCompra, true)"
            :key="row.key"
            class="audit-row"
            :class="{ 'audit-row-atual': row.key === eventoPedidoRowAtual }"
          >
            <div class="audit-row-head">
              <span class="audit-row-icon" :class="`audit-row-icon-${row.tone}`">✓</span>
              <span class="audit-row-label">{{ row.label }}</span>
            </div>
            <div class="audit-row-meta">
              <template v-if="row.por">por <strong>{{ nomeUser(row.por) }}</strong> · </template>{{ formatDataHora(row.at) }}
            </div>
            <a v-if="row.imagem_url" :href="row.imagem_url" target="_blank" rel="noopener" class="audit-row-foto">
              <img :src="row.imagem_url" alt="Foto da etapa" />
            </a>
          </div>
        </div>
      </div>
      <!-- Onde o pedido está AGORA, depois da história toda: centrado e
           isolado por 35px de cada lado. -->
      <div v-if="eventoPedidoCompra" class="evento-status-atual">
        <strong>Status atual:</strong> {{ statusLabel(eventoPedidoCompra.status, ehDespacho(eventoPedidoCompra)) }}
      </div>
      <!-- Mesmo esquema do "Pagar com PIX" (fundo preto, borda e letras
           azuis, largura do texto, centrado). Aberto do card diz "Fechar";
           aberto de um aviso diz "Ver pedido", porque fechar revela o
           pedido já expandido na lista. -->
      <n-button type="info" ghost size="small" class="cta-pix" style="margin-top: 0;" @click="showEventoPedidoModal = false">
        {{ eventoPedidoModal?.tipo === 'historico' ? 'Fechar' : 'Ver pedido' }}
      </n-button>
    </template>
  </n-modal>


  <!-- ══════════════ DEVOLUÇÃO (CDC art. 49) — comprador ══════════════ -->
  <n-modal :mask-closable="false" v-model:show="showDevolucaoModal" preset="card" :title="tituloComGrupo('Quero devolver esta compra')" style="width: 92vw; max-width: 460px;">
    <p class="modal-sub" style="margin-bottom: 8px;">
      Pelo <strong>art. 49 do Código de Defesa do Consumidor</strong> você
      pode desistir da compra em até <strong>7 dias após o recebimento</strong>
      (produtos perecíveis não têm essa janela). Devolvendo o pedido
      inteiro, o reembolso inclui o frete; devolvendo parte, o frete fica
      com quem vendeu, porque a entrega dos outros itens aconteceu.
      Combine a entrega de volta com o vendedor pelo WhatsApp; o custo do
      retorno é do vendedor.
    </p>
    <!-- Devolução por item (2026-11-24): depois de receber, a pessoa
         marca o que volta e quantas unidades. Perecível e item não
         recebido aparecem desligados, com o motivo. Antes de receber, a
         desistência é do pedido inteiro. -->
    <template v-if="devolucaoTarget && devolucaoPorItem">
      <div class="devolucao-itens-topo">
        <strong>O que você quer devolver?</strong>
        <n-button text type="info" size="tiny" data-test="devolucao-marcar-todos" @click="devolucaoMarcarTodos">Marcar todos</n-button>
      </div>
      <ul class="devolucao-itens" data-test="devolucao-itens">
        <li v-for="it in devolucaoTarget.itens" :key="it.id" class="devolucao-item" :class="{ 'devolucao-item-off': !(it.pode_devolver ?? 0) }">
          <n-checkbox
            :checked="(devolucaoSel[it.id] ?? 0) > 0"
            :disabled="!(it.pode_devolver ?? 0)"
            :data-test="`devolucao-item-${it.id}`"
            @update:checked="(v: boolean) => { devolucaoSel[it.id] = v ? (it.pode_devolver ?? 0) : 0 }"
          >
            {{ it.titulo || 'Item' }}
            <span class="devolucao-item-preco">· {{ formatBRL(it.preco_unitario) }}</span>
          </n-checkbox>
          <span v-if="!(it.pode_devolver ?? 0)" class="devolucao-item-motivo">
            {{ it.perecivel ? 'perecível, sem os 7 dias de arrependimento'
              : it.nao_entregue ? 'marcado como não recebido'
              : (it.devolucao_pendente ?? 0) > 0 ? 'devolução já pedida'
              : 'já devolvido' }}
          </span>
          <div v-else-if="(it.pode_devolver ?? 0) > 1 && (devolucaoSel[it.id] ?? 0) > 0" class="devolucao-item-qtd">
            <span>Quantas unidades (de {{ it.pode_devolver }}):</span>
            <n-input-number
              :value="devolucaoSel[it.id]"
              :min="1"
              :max="it.pode_devolver"
              :precision="0"
              size="small"
              button-placement="both"
              style="width: 120px;"
              :data-test="`devolucao-qtd-${it.id}`"
              @update:value="(v: number | null) => { devolucaoSel[it.id] = Math.min(it.pode_devolver ?? 1, Math.max(1, Math.round(v ?? 1))) }"
            />
          </div>
        </li>
      </ul>
      <p class="modal-sub devolucao-valor" data-test="devolucao-valor">
        <template v-if="devolucaoQtdEscolhida === 0">Marque ao menos um item.</template>
        <template v-else>
          Valor a receber de volta: <strong>{{ formatBRL(devolucaoValorEscolhido) }}</strong>
          <template v-if="devolucaoPedidoInteiro"> (pedido inteiro, frete incluído)</template>
          <template v-else-if="(devolucaoTarget.frete?.valor ?? 0) > 0"> (o frete de {{ formatBRL(devolucaoTarget.frete?.valor ?? 0) }} fica com quem vendeu)</template>
        </template>
      </p>
    </template>
    <p v-else-if="devolucaoTarget" class="modal-sub" style="margin-bottom: 8px;" data-test="devolucao-pedido-inteiro">
      Como o pedido ainda não foi entregue, a desistência é do <strong>pedido inteiro</strong>.
    </p>
    <p v-if="devolucaoTarget && (devolucaoTarget as any).devolucao?.ate" class="modal-sub" style="margin-bottom: 8px;">
      Prazo: até <strong>{{ formatData(String((devolucaoTarget as any).devolucao.ate)) }}</strong>
    </p>
    <p v-if="devolucaoAutoAceiteDias" class="modal-sub" style="margin-bottom: 8px;">
      Se o vendedor não responder em <strong>{{ devolucaoAutoAceiteDias }} dia(s)</strong>,
      a devolução é aceita automaticamente e o reembolso sai sozinho.
    </p>
    <n-input
      v-model:value="devolucaoMotivo"
      type="textarea"
      :rows="3"
      :maxlength="2000"
      placeholder="Motivo (opcional — a lei não exige justificativa)"
    />
    <n-space justify="end" style="margin-top: 12px;">
      <n-button @click="showDevolucaoModal = false">Voltar</n-button>
      <n-button type="warning" :loading="devolucaoBusy !== null" :disabled="devolucaoPorItem && devolucaoQtdEscolhida === 0" data-test="devolucao-confirmar" @click="confirmarDevolucao">
        Solicitar devolução
      </n-button>
    </n-space>
  </n-modal>


  <!-- ══════════════ DEVOLUÇÃO — denunciar comprador abusivo ══════════════ -->
  <!--
    "Recebi o reembolso" — confirmação antes de fechar o ciclo: depois de
    confirmar não há volta (o vendedor é avisado e a contestação deixa de
    existir). Back do celular fecha pelo useBackButtonClose.
  -->
  <n-modal :mask-closable="false" v-model:show="showConfirmarReembolso" preset="card" :title="tituloComGrupo('Recebi o reembolso')" header-style="text-align: center;" style="width: 92vw; max-width: 460px;">
    <p class="modal-sub" style="margin: 35px 0;">
      Confirme só depois de ver o valor
      <strong v-if="confirmarReembolsoCompra?.total != null"> de {{ formatBRL(confirmarReembolsoCompra.total) }}</strong>
      no extrato do seu banco. Ao confirmar, o vendedor é avisado e o
      reembolso deste pedido é dado como concluído — não dá para contestar depois.
    </p>
    <n-space justify="space-around">
      <n-button type="error" ghost :disabled="reembolsoConfirmando !== null" @click="showConfirmarReembolso = false">Voltar</n-button>
      <n-button type="info" ghost :loading="reembolsoConfirmando !== null" @click="confirmarReembolsoDoModal">Confirmar recebimento</n-button>
    </n-space>
  </n-modal>


  <!--
    "Não recebi o reembolso" — porta do comprador, espelho do "não
    entregue". Não muda o status nem arbitra: registra, avisa a parte
    vendedora e segura o encerramento automático até o vendedor reenviar
    o comprovante ou o comprador confirmar. Ver docs/REEMBOLSO_CONTESTACAO.md.
  -->
  <!-- Modal ANCORADO NO TOPO (não centrado) e com o campo de texto como
       primeiro elemento: assim o campo fica na parte de cima da tela,
       acima de qualquer teclado virtual, sem depender de o navegador
       avisar que o teclado abriu (o navegador interno do Instagram não
       avisa). Os textos explicativos vêm depois do campo. -->
  <n-modal :mask-closable="false"
    v-model:show="showContestarReembolso"
    preset="card"
    :title="tituloComGrupo('Não recebi o reembolso')"
    header-style="text-align: center;"
    style="width: 92vw; max-width: 460px; align-self: flex-start; margin: 12px auto auto;"
  >
    <n-input
      v-model:value="contestarReembolsoNota"
      type="textarea"
      :rows="3"
      :maxlength="500"
      placeholder="Conte o que você viu no extrato (opcional)"
      @focus="rolarCampoParaVista"
    />
    <p class="modal-sub" style="margin: 12px 0 8px;">
      Antes de contestar, confira o extrato do seu banco — o Pix pode levar
      alguns minutos e o nome do remetente pode ser diferente do esperado.
      <template v-if="contestarReembolsoCompra?.reembolso?.e2e_id">
        Procure pelo identificador <code>{{ contestarReembolsoCompra.reembolso.e2e_id }}</code>.
      </template>
    </p>
    <p class="modal-sub" style="margin-bottom: 8px;">
      O vendedor será avisado para conferir a transferência e reenviar o
      comprovante. A plataforma não movimenta o dinheiro: se o impasse
      continuar, o caminho é o seu banco (devolução de Pix) e o
      consumidor.gov.br.
    </p>
    <n-space justify="end" style="margin-top: 12px;">
      <n-button type="error" ghost :disabled="contestarReembolsoBusy" @click="showContestarReembolso = false">Voltar</n-button>
      <n-button type="error" :loading="contestarReembolsoBusy" @click="confirmarContestarReembolso">Contestar reembolso</n-button>
    </n-space>
  </n-modal>


  <!--
    Confirmar cancelamento de um pedido (Minhas Compras → "Cancelar").
    Card em vez do preset `dialog` porque os botões ficam numa linha
    space-around (mesma forma do confirm de reprovar anúncio); o Back do
    celular fecha pelo bridge `compraCancelOpen`.
  -->
  <n-modal :mask-closable="false"
    v-model:show="compraCancelOpen"
    preset="card"
    :title="tituloComGrupo('Cancelar pedido?')"
    header-style="text-align: center;"
    style="width: min(92vw, 420px);"
    size="small"
    :bordered="false"
  >
    <!-- Respiro de 35px em volta do texto explicativo (acima e abaixo) e
         acima dos botões — ver .confirm-form-cancelar. -->
    <div class="confirm-form confirm-form-cancelar">
      <span class="confirm-hint">
        O pedido de <strong>{{ compraToCancel ? nomeVendedorCompra(compraToCancel) : '' }}</strong>
        no valor de <strong>{{ formatBRL(compraToCancel?.total ?? null) }}</strong>
        será cancelado e os itens voltam para o estoque do vendedor.
        Esta ação não pode ser desfeita.
      </span>
      <!-- Motivo (D37): o vendedor recebe o porquê, não um "cancelado" seco.
           20px entre as duas opções. -->
      <n-radio-group v-model:value="cancelMotivo">
        <n-space vertical :size="20">
          <n-radio value="desistencia">Desisti da compra</n-radio>
          <n-radio value="outro">Outro motivo</n-radio>
        </n-space>
      </n-radio-group>
      <n-input
        v-if="cancelMotivo === 'outro'"
        v-model:value="cancelNota"
        type="textarea"
        :autosize="{ minRows: 2, maxRows: 4 }"
        maxlength="500"
        placeholder="Conte ao vendedor o motivo"
      />
      <div class="confirm-acoes">
        <n-button size="small" secondary :disabled="cancelandoCompra" @click="compraToCancel = null">
          Voltar
        </n-button>
        <n-button size="small" type="error" :loading="cancelandoCompra" :disabled="cancelMotivo === 'outro' && !cancelNota.trim()" @click="confirmarCancelamento">
          Cancelar pedido
        </n-button>
      </div>
    </div>
  </n-modal>


  <!--
    Phase 8 — "Não recebi" confirmation. Same dialog preset as the cart-
    remove confirm above (visual consistency), but the body spells out
    the consequence: the seller gets notified and a dispute tag appears
    on their venda. Loading guard on `enviandoNaoRecebi` prevents a
    double-tap from double-posting.
  -->
  <n-modal :mask-closable="false"
    :show="compraNaoRecebi !== null"
    preset="dialog"
    type="warning"
    :title="tituloComGrupo('Reportar não recebimento?')"
    positive-text="Sim, não recebi"
    negative-text="Cancelar"
    :positive-button-props="{ type: 'error', loading: enviandoNaoRecebi, disabled: enviandoNaoRecebi }"
    @positive-click="confirmarNaoRecebi"
    @negative-click="cancelarNaoRecebi"
    @close="cancelarNaoRecebi"
    @mask-click="cancelarNaoRecebi"
  >
    <p>
      O vendedor receberá uma notificação e o pedido aparecerá como
      <strong>"Comprador não recebeu"</strong> em
      <em>Minhas vendas</em>.
      Use isso só se realmente o produto não chegou.
    </p>
  </n-modal>
</template>

<script setup lang="ts">
import { useMercadoCtx } from './useMercado'
import { ehDespacho, formatBRL, formatData, formatDataHora, nomeUser, nomeVendedorCompra, statusLabel, tituloPedido, tituloComGrupo } from './useMercadoBase'
import { auditoriaRows, rolarCampoParaVista } from './useMercadoCompras'

const {
  cancelMotivo, cancelNota, cancelandoCompra, cancelarNaoRecebi, compraCancelOpen, compraNaoRecebi,
  compraToCancel, confirmarCancelamento, confirmarContestarReembolso, confirmarDevolucao,
  confirmarNaoRecebi, confirmarReembolsoCompra, confirmarReembolsoDoModal, contestarReembolsoBusy,
  contestarReembolsoCompra, contestarReembolsoNota, devolucaoAutoAceiteDias, devolucaoBusy,
  devolucaoMarcarTodos, devolucaoMotivo, devolucaoPedidoInteiro, devolucaoPorItem,
  devolucaoQtdEscolhida, devolucaoSel, devolucaoTarget, devolucaoValorEscolhido, enviandoNaoRecebi,
  eventoPedidoCompra, eventoPedidoInfo, eventoPedidoModal, eventoPedidoRowAtual, reembolsoConfirmando,
  showConfirmarReembolso, showContestarReembolso, showDevolucaoModal, showEventoPedidoModal,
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

.produto-nota.muted
  color: rgba(255, 255, 255, 0.4)

// Lazy-loaded reviews accordion under the rating row. Self-contained scroll
// (capped height) so a chatty seller doesn't push the buy controls off the
// card on mobile.
.avaliacoes-inline
  margin-top: 8px
  padding: 8px 10px
  background-color: rgba(255, 255, 255, 0.03)
  border-radius: 4px
  max-height: 220px
  overflow-y: auto
  display: flex
  flex-direction: column
  gap: 8px

  .muted
    color: rgba(255, 255, 255, 0.5)
    font-size: 0.8rem
    text-align: center

// "Pagar com PIX" no esquema do "Entrar para comprar".
.cta-pix
  display: flex
  margin: 8px auto 0
  width: max-content
  background-color: rgb(24, 24, 28)

// Título e descrição de um item do carrinho como link para o anúncio: sem
// cara de botão, título no azul `info` do Compartilhar (inline), descrição apagada, sublinha
// no hover para dizer que abre algo.
.cart-item-link
  display: flex
  flex-direction: column
  align-items: flex-start
  min-width: 0
  background: none
  border: none
  padding: 0
  cursor: pointer
  color: inherit
  font: inherit
  text-align: left
  .pedido-sub
    display: block
  &:hover .pedido-titulo,
  &:hover .pedido-sub
    text-decoration: underline

.lista
  display: flex
  flex-direction: column
  gap: 8px

.pedido-sub
  font-size: 0.8rem
  color: rgba(255, 255, 255, 0.6)
  margin-top: 2px

// Uma ação sozinha na linha, centrada, com 20px de respiro por cima
// (Pagar com PIX, Cancelar). O .cta-pix traz margem própria de 8px — zerada
// aqui para o respiro ser exatamente os 20px da linha.
.pedido-acao-centro
  display: flex
  justify-content: center
  margin-top: 20px
  .cta-pix
    margin-top: 0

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

.audit-row-icon-error
  background-color: #e88c8c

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

// Foto presa a uma etapa do workflow (conferência) — miniatura clicável que
// abre o arquivo original em outra aba.
.audit-row-foto
  display: block
  margin: 6px 0 0 28px
  width: 96px

  img
    width: 100%
    border-radius: 6px
    display: block

// Foto da conferência no card do pedido (lado do comprador).
.conferir-foto-registro
  margin: 6px 0

  .audit-row-foto
    margin-left: 0

.campo
  display: flex
  flex-direction: column
  gap: 6px
  flex: 1
  min-width: 0
  margin-top: 10px

.modal-sub
  font-size: 0.8rem
  color: rgba(255, 255, 255, 0.55)
  margin-bottom: 6px

.evento-explicacao
  margin: 0 0 10px
  line-height: 1.45

.evento-pedido
  padding: 8px 10px
  border-radius: 8px
  background: rgba(255, 255, 255, 0.05)

.evento-timeline
  margin-top: 8px
  max-height: 45vh
  overflow-y: auto
  // Neste modal todo tique é verde: a linha do tempo do comprador conta a
  // história, não julga as etapas (o modal de auditoria do vendedor mantém
  // os tons vermelho/cinza).
  .audit-row-icon
    background-color: #7fe7c4

// "Status atual: …" no fim da história, centrado, 35px de respiro acima
// (depois da linha do tempo) e abaixo (antes do botão Fechar).
.evento-status-atual
  text-align: center
  margin: 35px 0

.audit-row-atual
  background: rgba(143, 209, 158, 0.12)
  border-radius: 6px
  padding: 4px 6px
  margin-left: -6px
  margin-right: -6px
  .contador-sep
    margin: 0 6px
    opacity: 0.5

.venda-detalhe
  > .pedido-sub-titulo
    text-align: center
    margin-top: 30px
  > .pedido-sub-titulo + .pedido-sub
    text-align: center
  > .rastreio-linha
    justify-content: center
</style>
