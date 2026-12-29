<!--
  Modal do pagamento por Pix e o convite para ativar as notificações.
  Seção da tela do Mercado: a lógica vem do useMercadoCtx().
-->
<template>
  <!-- ══════════════ CHECKOUT (multi-PIX) MODAL ══════════════ -->
  <!-- Largura total e sem padding do card: a divisão do pagamento tem
       rótulos longos e valores de até R$ 999,99 que não podem quebrar
       de linha no celular (ver .checkout-pix-modal). -->
  <n-modal :mask-closable="false"
    v-model:show="showCheckoutModal"
    preset="card"
    title="Pagamento PIX"
    class="checkout-pix-modal"
    style="width: 100vw; max-width: 440px;"
    :header-style="{ padding: '10px 12px' }"
    :content-style="{ padding: '0 4px 8px' }"
  >
    <p v-if="checkoutCompras.length > 1" class="modal-sub" style="padding: 0 6px;">{{ checkoutCompras.length }} pagamentos — um por vendedor/grupo.</p>
    <!-- D55: reserva aberta ainda é carrinho. O aviso de onde reencontrar o
         Pix com comprovante foi retirado a pedido dela (2026-12-22); fica só
         o do Pix conferido pelo banco. -->
    <p v-if="checkoutCompras.some((x) => ehReservaAberta(x) && x.pix?.confirmacao_automatica)" class="modal-sub" style="padding: 0 6px;">
      Os itens continuam no carrinho até o pagamento ser confirmado. Para ver este Pix de novo, abra o carrinho e toque em Pagar com PIX.
    </p>
    <!-- Cada pagamento no MESMO cartão de Minhas Compras (2026-10-11):
         cabeçalho (vendedor + status), resumo, lista com a entrega e
         os itens, total, endereço de entrega e divisão — e só então o
         Pix (QR, copia e cola, comprovante). Assim o que a pessoa vê ao
         pagar é o que vai reencontrar na aba de compras. -->
    <div v-for="c in checkoutCompras" :key="c.id" class="batch-card aberto checkout-pix-card">
      <div class="batch-header checkout-pix-header">
        <div class="pedido-topo">
          <span class="pedido-titulo">{{ nomeVendedorCompra(c) }}</span>
          <n-tag size="small" :type="compraStatusTypeComprador(c)" round>{{ compraStatusLabel(c) }}</n-tag>
        </div>
        <div class="pedido-sub">
          {{ formatBRL(c.total) }} · {{ formatData(c.criado_em) }} ·
          {{ c.itens?.length ?? 0 }} {{ (c.itens?.length ?? 0) === 1 ? 'item' : 'itens' }}
          <span v-if="c.comprador_grupo?.por"> · por {{ c.comprador_grupo.por }}</span>
        </div>
        <div v-if="c.vendedor_documento_exibicao" class="pedido-sub" data-test="pedido-vendedor-doc">
          Vendido por {{ nomeVendedorCompra(c) }} · {{ c.vendedor_documento_exibicao }}
        </div>
      </div>
      <div class="batch-body">
        <!-- Dois blocos com o mesmo desenho (2026-11-21): título centrado
             como os do Histórico de entregas, lista nome / detalhe / valor
             e a linha de total. Primeiro o que se paga, depois para onde
             o dinheiro vai. -->
        <div class="pedido-sub pedido-sub-titulo checkout-bloco-titulo">Produtos e frete</div>
        <ul class="batch-itens">
          <li v-if="c.frete" class="batch-item">
            <span class="batch-item-nome">Entrega</span>
            <span class="batch-item-qtd">{{ entregaTipo(c) }}</span>
            <span class="batch-item-sub">{{ formatBRL(c.frete.valor ?? 0) }}</span>
          </li>
          <li v-for="it in c.itens" :key="it.id" class="batch-item">
            <span class="batch-item-nome">{{ it.titulo || 'Item' }}</span>
            <span v-if="c.grupo_vendedor && it.vendedor" class="batch-item-produtor">
              de {{ nomeUser(it.vendedor) }}
            </span>
            <span class="batch-item-qtd">{{ it.quantidade }} × {{ formatBRL(it.preco_unitario) }}</span>
            <span class="batch-item-sub">{{ formatBRL((it.preco_unitario ?? 0) * it.quantidade) }}</span>
          </li>
        </ul>
        <div class="batch-total-linha">
          <span>Total a pagar</span>
          <strong>{{ formatBRL(c.total) }}</strong>
        </div>
        <!-- 2026-11-29: o endereço vem depois de "Produtos e frete" (antes
             abria o card). -->
        <template v-if="c.endereco">
          <div class="pedido-sub pedido-sub-titulo checkout-bloco-titulo">Endereço de entrega</div>
          <div class="pedido-sub checkout-bloco-texto">{{ c.endereco.resumo }}</div>
        </template>
        <!-- Transparência: para onde vai cada parte do pagamento. -->
        <template v-if="divisaoLinhas(c).length">
          <div class="pedido-sub pedido-sub-titulo checkout-bloco-titulo" data-test="checkout-divisao-titulo">Para onde vai o seu dinheiro</div>
          <ul class="batch-itens" data-test="checkout-divisao">
            <li v-for="(l, i) in divisaoLinhas(c)" :key="i" class="batch-item">
              <span class="batch-item-nome">{{ l.nome }}</span>
              <span class="batch-item-qtd">{{ l.detalhe }}</span>
              <span class="batch-item-sub">{{ formatBRL(l.valor) }}</span>
            </li>
          </ul>
          <div class="batch-total-linha">
            <span>Total</span>
            <strong>{{ formatBRL(c.total) }}</strong>
          </div>
        </template>
      <template v-if="c.pix">
      <!-- D123: cobrança no banco do grupo — o pagamento é conferido
           sozinho. 2026-12-26, a pedido dela: com o Pix conferido pelo
           banco, esta janela não mostra "Anexar comprovante" nem
           "WhatsApp"; os dois ficam só no Pix com comprovante. -->
      <p v-if="c.pix.confirmacao_automatica && c.pix.status !== 'paid'" class="modal-sub pix-auto-aviso" data-test="pix-auto-aviso">
        Este Pix é conferido direto no banco de quem vende. Pague pelo QR ou pelo código abaixo (não digite a chave à mão): o pedido é confirmado sozinho em até um minuto, sem precisar enviar comprovante.
      </p>
      <img v-if="c.pix?.qr_code_base64" :src="c.pix.qr_code_base64" class="pix-qr" alt="QR Code PIX" />
      <div class="pix-copiar">
        <n-button size="small" tertiary @click="copiar(c.pix?.copia_cola ?? null)">Copiar código</n-button>
      </div>
      <n-input :value="c.pix?.copia_cola ?? ''" type="textarea" readonly :autosize="{ minRows: 2, maxRows: 3 }" />
      <div v-if="c.pix.confirmacao_automatica && c.pix.status !== 'paid'" class="pix-copiar" style="margin: 10px 0 8px;">
        <n-button
          size="small" type="info" ghost data-test="pix-ja-paguei"
          :loading="conferindoPix === c.id" :disabled="conferindoPix !== null"
          @click="jaPagueiPix(c)"
        >
          Já paguei — conferir agora
        </n-button>
      </div>
      <!-- O que o comprador já anexou, visível inline (histórico
           append-only) — mesma visão do card de Minhas Compras. -->
      <ComprovantesPix
        v-if="pagamentoManual"
        :comprovantes="c.pix?.comprovantes ?? []"
        :pago="c.pix?.status === 'paid'"
      />
      <input
        v-if="!c.pix.confirmacao_automatica"
        :id="'comprovante-' + c.id"
        type="file"
        accept="image/*,application/pdf"
        style="display: none"
        @change="anexarComprovante(c, $event)"
      />
      <n-space class="pix-anexar" justify="center">
        <n-button
          v-if="pagamentoManual && !c.pix.confirmacao_automatica && c.pix?.status !== 'paid'"
          size="small"
          data-test="pix-anexar-comprovante"
          :type="c.pix?.comprovante ? 'default' : 'primary'"
          tag="label"
          :for="'comprovante-' + c.id"
          :loading="enviandoComprovante === c.id"
          :disabled="enviandoComprovante !== null"
        >
          📎 {{ c.pix?.comprovante ? 'Trocar comprovante' : 'Anexar comprovante' }}
        </n-button>
        <n-button
          v-if="pagamentoManual && !c.pix.confirmacao_automatica && c.pix?.status !== 'paid' && waComprovanteLink(c)"
          size="small"
          data-test="pix-whatsapp-comprovante"
          tertiary
          tag="a"
          :href="waComprovanteLink(c)!"
          target="_blank"
          rel="noopener"
        >
          📱 WhatsApp
        </n-button>
        <n-tag v-if="c.pix?.status === 'paid'" type="success" size="small">{{ c.pix.confirmado_pelo_banco ? 'Pagamento confirmado pelo banco' : 'Pagamento confirmado' }}</n-tag>
      </n-space>
      </template>
      </div>
    </div>
  </n-modal>


  <!--
    "Ative as notificações" (2026-11-23) — abre quando a pessoa termina a
    compra (comprovante enviado) e cai em Minhas compras, no card do
    pedido. Só aparece com a permissão do navegador ainda não decidida:
    quem já ativou não precisa, e quem bloqueou (ou usa um navegador sem
    push) não teria o que fazer aqui. O pedido de permissão sai do toque
    no botão, nunca sozinho. Back do celular fecha pelo useBackButtonClose.
  -->
  <n-modal :mask-closable="false" v-model:show="showAtivarNotificacoes" preset="card" title="Receber avisos do pedido?" style="width: min(440px, 94vw);" data-test="modal-ativar-notificacoes">
    <p class="texto-confirmacao" data-test="ativar-notificacoes-texto">
      Você recebe um aviso a cada etapa, da confirmação do pagamento até a entrega.
    </p>
    <template #footer>
      <div class="acoes-confirmacao">
        <n-button secondary :disabled="ativandoPush" data-test="ativar-notificacoes-agora-nao" @click="recusarNotificacoesDoModal">Agora não</n-button>
        <n-button type="primary" :loading="ativandoPush" data-test="ativar-notificacoes-ativar" @click="ativarNotificacoesDoModal">Ativar notificações</n-button>
      </div>
    </template>
  </n-modal>
</template>

<script setup lang="ts">
import { NTag } from 'naive-ui'
import ComprovantesPix from '../../components/ComprovantesPix.vue'
import { useMercadoCtx } from './useMercado'
import { ehReservaAberta, entregaTipo, formatBRL, formatData, nomeUser, nomeVendedorCompra } from './useMercadoBase'
import { divisaoLinhas, waComprovanteLink } from './useMercadoCarrinho'

const {
  anexarComprovante, ativandoPush, ativarNotificacoesDoModal, checkoutCompras, compraStatusLabel,
  compraStatusTypeComprador, conferindoPix, copiar, enviandoComprovante, jaPagueiPix, pagamentoManual,
  recusarNotificacoesDoModal, showAtivarNotificacoes, showCheckoutModal,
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

.pedido-topo
  display: flex
  justify-content: space-between
  align-items: center
  gap: 8px

.pedido-titulo
  font-weight: 600
  // Same muted-white used for the TopMenu inactive-tab icons and for the
  // .produto-titulo on the listing cards — keeps every "title of an item in
  // a list" reading in the same visual register across the view (Minhas
  // compras + Minhas vendas + Meus anúncios + the cart modal lines).
  color: rgba(255, 255, 255, 0.82)

.pedido-sub
  font-size: 0.8rem
  color: rgba(255, 255, 255, 0.6)
  margin-top: 2px

// Título de um bloco de metadados ("Endereço de entrega"): mesmo tamanho,
// em negrito e um pouco mais claro, logo acima do dado.
.pedido-sub-titulo
  font-weight: 700
  color: rgba(255, 255, 255, 0.82)
  margin-top: 6px

// "Minhas Compras" batch card — same surface as .pedido-row, but the header is
// a tap-target that toggles the item listing below it.
.batch-card
  background-color: rgba(255, 255, 255, 0.04)
  border-radius: 8px
  overflow: hidden
  &.aberto
    background-color: rgba(255, 255, 255, 0.06)

.batch-header
  padding: 10px 12px
  cursor: pointer
  transition: background-color 0.15s
  &:hover
    background-color: rgba(255, 255, 255, 0.05)
  &:focus-visible
    outline: 2px solid rgba(255, 255, 255, 0.35)
    outline-offset: -2px

.batch-body
  padding: 0 12px 12px
  border-top: 1px solid rgba(255, 255, 255, 0.06)
  padding-top: 8px

// The whole listing of units inside a batch.
.batch-itens
  list-style: none
  margin: 8px 0 0
  padding: 0
  display: flex
  flex-direction: column
  gap: 6px

.batch-item
  display: flex
  flex-wrap: wrap
  align-items: baseline
  gap: 4px 8px
  font-size: 0.85rem
  color: rgba(255, 255, 255, 0.82)

// Product title on its own full-width line so the whole title always fits
// (wraps instead of truncating); qty + subtotal flow onto the next line.
.batch-item-nome
  flex: 0 0 100%
  white-space: normal
  overflow-wrap: anywhere
  font-weight: 500

// Card da entrega pendente: os itens ficam no meio (2026-12-13).
.entrega-itens-centro
  align-items: stretch
  text-align: center
  .batch-item
    justify-content: center
    width: 100%
  // O título ocupa a linha inteira do item e fica no meio (no celular ele
  // aparecia encostado à esquerda da quantidade).
  .batch-item-nome,
  .batch-item-qtd
    flex: 0 0 100%
    text-align: center

// "de Fulano" — o produtor do item numa compra/venda de grupo multi-produtor.
.batch-item-produtor
  flex: 0 0 100%
  margin-top: -2px
  color: rgba(255, 255, 255, 0.55)
  font-size: 0.75rem

.batch-item-qtd
  color: rgba(255, 255, 255, 0.6)
  font-size: 0.8rem

.batch-item-sub
  margin-left: auto
  font-variant-numeric: tabular-nums

// Item de uma VENDA: nome e quantidade na cor da lente, para saltar aos
// olhos na hora de separar. O subtotal fica neutro (não é o que se separa).
// A cor vem por estilo no próprio elemento (`estiloItemSeparar`): por
// v-bind() no CSS a variável não chegava ao item e ele ficava branco.
.batch-item-separar
  .batch-item-nome
    font-weight: 700
  .batch-item-qtd
    font-size: 0.85rem

.batch-total-linha
  display: flex
  justify-content: space-between
  align-items: baseline
  margin-top: 10px
  padding-top: 8px
  border-top: 1px solid rgba(255, 255, 255, 0.06)
  font-size: 0.9rem
  color: rgba(255, 255, 255, 0.82)

.modal-sub
  font-size: 0.8rem
  color: rgba(255, 255, 255, 0.55)
  margin-bottom: 6px

.pix-qr
  display: block
  width: 200px
  max-width: 60vw
  margin: 0 auto 10px
  border-radius: 8px
  background: #fff

.pix-auto-aviso
  padding: 0 6px
  margin: 8px 0

.pix-copiar
  display: flex
  justify-content: center
  margin: -4px 0 8px

// Checkout: ocupa a largura toda do celular e tira o padding do card/linha
// para a divisão do pagamento caber sem quebrar os valores.
.checkout-pix-modal
  @media (max-width: 480px)
    margin: 0
    border-radius: 0

// Cartão de pagamento = cartão de Minhas Compras, sem o toque de abrir/fechar
// (já nasce aberto) e com o QR logo abaixo da divisão.
.checkout-pix-card
  margin: 0 4px 12px
  // Título de bloco como os do Histórico de entregas: centrado, 30px de ar.
  .checkout-bloco-titulo
    text-align: center
    margin-top: 30px
    // 70% maior que o .pedido-sub (0.8rem), a pedido (2026-11-21).
    font-size: 1.36rem
  // O endereço acompanha o título centrado.
  .checkout-bloco-texto
    text-align: center
  .checkout-pix-header
    cursor: default
    &:hover
      background-color: transparent
  // 50px de ar acima do QR, acima e abaixo do "Copiar código" e acima do
  // "Anexar comprovante" (a pedido, 2026-11-21).
  .pix-qr
    margin-top: 50px
    margin-bottom: 0
  .pix-copiar
    margin: 50px 0
  .pix-anexar
    margin-top: 50px

.entrega-card .pedido-topo
  justify-content: center

.entregador-topo
  padding: 10px 12px
  cursor: pointer
  border-radius: 8px
  transition: background-color 0.15s
  &:hover
    background-color: rgba(255, 255, 255, 0.06)
  &:focus-visible
    outline: 2px solid rgba(255, 255, 255, 0.35)
    outline-offset: -2px
  .pedido-topo
    gap: 8px
  .entregador-valor
    margin-left: auto

.venda-detalhe
  > .pedido-sub-titulo
    text-align: center
    margin-top: 30px
  > .pedido-sub-titulo + .pedido-sub
    text-align: center
  > .rastreio-linha
    justify-content: center

// Minhas compras: títulos de bloco ("Endereço de entrega", "Itens do pedido",
// "Foto do pedido na conferência"…) do mesmo tamanho dos do modal Pagamento
// PIX (`.checkout-bloco-titulo`), a pedido (2026-11-23). O card de Vendas
// feitas usa a mesma classe desde o mesmo dia: os dois cards têm um desenho só.
.compra-detalhe .pedido-sub-titulo
  font-size: 1.36rem

// O corpo da gaveta: os mesmos blocos centrados do card antigo do histórico.
.entrega-detalhe
  text-align: center
  .entrega-titulo
    margin-top: 30px
  // Listas (itens, valores) e linhas rótulo/valor no desenho do card da
  // compra (2026-11-23): alinhadas à esquerda, valor à direita.
  .batch-itens,
  .conferencia-foto-dados
    text-align: left
  .pedido-topo
    justify-content: center
  .entrega-centro
    text-align: center
</style>
