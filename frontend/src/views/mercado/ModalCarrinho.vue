<!--
  O carrinho e o caminho até fechar o pedido: itens sem entrega, teto de
  pedidos, escolha do frete, porta do endereço e remover item.
  Seção da tela do Mercado: a lógica vem do useMercadoCtx().
-->
<template>
  <!-- ══════════════ FRETE: ITENS SEM ENTREGA (aviso) ══════════════ -->
  <n-modal :mask-closable="false" v-model:show="showFreteAviso" preset="card" title="Alguns itens não chegam até você" style="width: min(440px, 94vw);">
    <p class="modal-sub" style="margin-bottom: 10px;">
      Estes itens não têm opção de entrega para o endereço escolhido —
      produtos perecíveis só saem por entrega local do vendedor:
    </p>
    <div v-for="i in itensSemEntrega" :key="i.produto_unidade_tipo_id" class="frete-orfao">
      <strong>{{ i.titulo ?? 'Produto' }}</strong>
      <div class="frete-orfao-motivo">{{ i.motivo }}</div>
    </div>
    <template #footer>
      <div class="acoes-confirmacao">
        <n-button secondary @click="showFreteAviso = false">Cancelar</n-button>
        <n-button type="primary" @click="removerItensSemEntrega">
          Remover e continuar
        </n-button>
      </div>
    </template>
  </n-modal>


  <!-- ══════════════ TETO DE PEDIDOS EM ABERTO ══════════════ -->
  <!-- O servidor recusou o checkout porque a conta já tem pedidos demais
       sem baixa. Modal, não toast: a pessoa precisa parar e ler — o texto
       distingue o que falta pagar do que falta o vendedor confirmar. -->
  <n-modal :mask-closable="false" v-model:show="showLimitePedidos" preset="card" title="Você tem pedidos em aberto" style="width: min(440px, 94vw);">
    <p class="modal-sub" style="margin-bottom: 10px; white-space: pre-line;">{{ limitePedidosMsg }}</p>
    <template #footer>
      <div class="acoes-confirmacao">
        <n-button secondary @click="showLimitePedidos = false">Fechar</n-button>
        <n-button type="primary" @click="irMinhasComprasDoAviso">Ver minhas compras</n-button>
      </div>
    </template>
  </n-modal>


  <!-- D179: pedido grande espera a Feirinha Top confirmar antes do Pix. -->
  <n-modal :mask-closable="false" v-model:show="showPedidoEmConfirmacao" preset="card" title="Quase lá" style="width: 92vw; max-width: 480px;">
    <p class="modal-sub" data-test="pedido-em-confirmacao">{{ pedidoEmConfirmacaoMsg }}</p>
    <n-space justify="end" style="margin-top: 16px;">
      <n-button type="info" ghost @click="showPedidoEmConfirmacao = false">Entendi</n-button>
    </n-space>
  </n-modal>

  <!-- ══════════════ FRETE: ESCOLHA DO MÉTODO ══════════════ -->
  <n-modal :mask-closable="false" v-model:show="showFreteEscolha" preset="card" title="Como você quer receber?" style="width: min(440px, 94vw);">
    <div v-for="g in gruposComOpcoes" :key="grupoFreteKey(g)" class="frete-grupo">
      <n-radio-group v-model:value="freteEscolhas[grupoFreteKey(g)]" class="radios-azuis">
        <n-space vertical>
          <n-radio v-for="op in g.opcoes" :key="op.metodo" :value="op.metodo">
            <template v-if="op.metodo === 'local'">
              <strong>Delivery</strong>
              — {{ op.valor === 0 ? 'grátis' : `R$ ${op.valor.toFixed(2)}` }}
              <!-- Delivery por km: a distância que entrou na conta. -->
              <span v-if="op.distancia_km != null" data-test="frete-local-km"> · {{ kmTexto(op.distancia_km) }} de caminho</span>
            </template>
            <!-- Retirada: sem frete; o comprador busca no endereço abaixo. -->
            <template v-else-if="op.metodo === 'retirada'">
              <strong>Retirada no local</strong> — sem frete
              <div v-if="op.endereco" class="frete-retirada-endereco">📍 {{ op.endereco }}</div>
            </template>
            <template v-else>
              <strong>{{ rotuloDespacho(op.servico) }}</strong>
              — R$ {{ op.valor.toFixed(2) }}
              <span v-if="op.prazo_dias"> · {{ op.prazo_dias }} dia(s) útil(eis)</span>
              <n-tag v-if="op.estimado" size="tiny" type="warning" style="margin-left: 6px;">estimado</n-tag>
              <!-- Coleta ou não, na cotação (2026-12-13). Dito do ponto de
                   vista de quem vende, para não confundir com "Retirada". -->
              <div v-if="op.coleta === true" class="frete-coleta" data-test="frete-coleta">Com coleta: a transportadora busca o pacote com quem vende.</div>
              <div v-else-if="op.coleta === false" class="frete-coleta" data-test="frete-coleta">Sem coleta: quem vende leva o pacote a um ponto de postagem.</div>
            </template>
          </n-radio>
        </n-space>
      </n-radio-group>
    </div>
    <p v-if="freteTotalEscolhido > 0" class="modal-sub frete-total">
      <strong>Frete total:</strong> R$ {{ freteTotalEscolhido.toFixed(2) }} (somado ao Pix)
    </p>
    <!-- CDC art. 49, fixo abaixo do total: os perecíveis do pedido são nomeados. -->
    <p v-if="grupoContexto" class="modal-sub cdc-linha" style="margin-top: 10px;">
      <strong>Você vai comprar em nome de {{ grupoCompradorLente?.nome || grupoContexto.nome }}.</strong>
      Compra em nome de empresa (CNPJ) não tem direito de arrependimento (CDC art. 49). Devolução por defeito continua valendo.
    </p>
    <p v-else class="modal-sub cdc-linha" style="margin-top: 10px;">
      Você pode desistir em até 7 dias após receber (CDC art. 49). Itens perecíveis não têm essa janela<span v-if="itensPereciveisCheckout.length">: <strong>{{ itensPereciveisCheckout.join(', ') }}</strong></span>.
    </p>
    <template #footer>
      <div class="acoes-confirmacao">
        <n-button secondary @click="showFreteEscolha = false">Cancelar</n-button>
        <n-button type="primary" @click="confirmarFreteEFinalizar">Gerar Pix</n-button>
      </div>
    </template>
  </n-modal>


  <!-- ══════════════ CARRINHO MODAL ══════════════ -->
  <!-- NÃO trocar `trap-focus` (nem outra prop) deste modal em função da
       porta do endereço: mudar a prop no instante em que os dois fecham
       remonta a Transition interna do naive, o afterLeave nunca dispara,
       e sobra um invólucro vazio de tela inteira (com o html travado em
       overflow:hidden) engolindo todos os toques — o app "congelava"
       depois do Voltar (reproduzido no Chromium em 2026-10-10). A trava
       de foco da porta vence a deste modal só pela ORDEM: ela vem depois
       no template e ativa por último. -->
  <n-modal :mask-closable="false" v-model:show="showCartModal" preset="card" style="width: 92vw; max-width: 460px;">
    <!--
      Custom header — same shopping-cart SVG used in TopMenu's Mercado tab
      and the CartIcon component. Replaces the previous 🛒 emoji so the
      icon reads identically throughout the app.
    -->
    <template #header>
      <span class="cart-header">
        <n-icon :size="22" style="vertical-align: middle;">
          <svg viewBox="0 0 24 24"><path fill="currentColor" d="M17,18A2,2 0 0,1 19,20A2,2 0 0,1 17,22A2,2 0 0,1 15,20A2,2 0 0,1 17,18M1,2H4.27L5.21,4H20A1,1 0 0,1 21,5C21,5.17 20.95,5.34 20.88,5.5L17.3,11.97C16.96,12.58 16.3,13 15.55,13H8.1L7.2,14.63L7.17,14.75A0.25,0.25 0 0,0 7.42,15H19V17H7C5.9,17 5,16.1 5,15C5,14.65 5.09,14.32 5.24,14.04L6.6,11.59L3,4H1V2M7,18A2,2 0 0,1 9,20A2,2 0 0,1 7,22A2,2 0 0,1 5,20A2,2 0 0,1 7,18Z"/></svg>
        </n-icon>
        <span class="cart-header-text">Carrinho</span>
      </span>
    </template>

    <n-empty v-if="cartStore.items.length === 0" description="Carrinho vazio" />
    <template v-else>
      <!--
        Address selector lifted above the seller groups: it's a single
        shared choice that applies to every per-seller "Pagar com PIX"
        click below.
      -->
      <!-- Em nome de quem: a LENTE decide. Sob a lente do grupo a compra
           é do grupo (CNPJ, endereço do grupo, nota obrigatória) — sem
           seletor. Sem lente, da pessoa. -->
      <!-- Lente SEM compras/gerenciar: porta trancada que se explica, no
           lugar do botão de fechar pedido. Carrinho intacto. -->
      <!-- Compra em nome do grupo desligada (2026-11-28): sob a lente o
           pedido não fecha; o carrinho fica intacto e a pessoa sai do
           grupo para comprar no próprio nome. -->
      <n-alert v-if="compraPeloGrupoDesligada" type="info" :show-icon="false" data-test="carrinho-grupo-desligado">
        <strong>Só a pessoa física pode comprar.</strong>
        <div style="font-size: 13px; margin: 4px 0 8px;">
          Atuando como grupo não dá para comprar nem pôr no carrinho. O que
          já estava no seu carrinho continua aqui: saia de {{ grupoContexto?.nome ?? 'este grupo' }} para fechar o pedido no seu nome.
        </div>
        <n-button size="small" type="info" ghost data-test="carrinho-grupo-sair" @click="sairDoGrupoParaComprar">Sair do grupo e comprar como pessoa</n-button>
      </n-alert>
      <template v-else-if="lenteSemGerenciarCompras">
        <n-tag type="error" size="small" round>Você não tem acesso a compras em {{ grupoContexto?.nome ?? 'este grupo' }}</n-tag>
        <GrupoAcessoPainel funcionalidade="compras" titulo="Comprar pelo grupo" />
      </template>

      <template v-else>
      <!-- Sob a lente: CNPJ + endereço do grupo + sem itens informais,
           inline. `grupoCompradorLente` só existe com compras/gerenciar. -->
      <CompraPeloGrupoBloco
        v-if="grupoCompradorLente"
        :grupo="grupoCompradorLente"
        :itens-informais="itensInformaisCarrinho"
        :erro="erroCompraGrupo"
        :removendo="removendoInformais"
        @update:endereco-id="(v: string | null) => (enderecoGrupoSel = v)"
        @update:pronto="(v: boolean) => (compraGrupoPronta = v)"
        @remover-informais="removerItensInformais"
      />
      <n-spin v-else-if="grupoContexto && !gruposCompraProntos" size="small" />
      <div v-else-if="!grupoContexto && enderecos.length" class="campo endereco-escolha" style="margin-top: 0;">
        <h3 class="endereco-titulo">Endereço de entrega</h3>
        <!-- Um radio por endereço, cada um por extenso (com CEP): a pessoa
             vê todas as opções de uma vez e marca a que vale, sem dropdown
             nem repetição do endereço escolhido embaixo. -->
        <n-radio-group v-model:value="enderecoSel" class="endereco-radios radios-azuis" data-test="endereco-radios">
          <n-space vertical size="small">
            <n-radio v-for="e in enderecos" :key="e.id" :value="e.id">
              <span class="endereco-completo">{{ enderecoCompleto(e) }}</span>
            </n-radio>
          </n-space>
        </n-radio-group>
      </div>
      <!-- Endereço é obrigatório mesmo na retirada: retirada no local só
           vale onde o vendedor faz entrega local, e é o endereço que diz
           se o comprador está nessa área. -->
      <n-alert v-else-if="!grupoContexto" type="warning" :show-icon="false" style="margin-top: 0;">
        Cadastre um endereço no seu perfil para finalizar — é por ele que
        conferimos se cada vendedor entrega ou aceita retirada na sua região.
      </n-alert>
      <!-- WhatsApp obrigatório (2026-10-11): sem chat interno, é por ele
           que o vendedor combina a entrega. A porta por cima pede o
           número; se a pessoa a fechou, fica este aviso. -->
      <n-alert v-if="carrinhoSemWhatsapp" type="warning" :show-icon="false" style="margin-top: 10px;">
        Cadastre seu WhatsApp no perfil para finalizar — é por ele que o
        vendedor combina a entrega com você.
      </n-alert>
      <!-- CPF obrigatório (2026-11-22): fica no pedido para a nota e a
           declaração de quem vende. Mesmo esquema do aviso do WhatsApp. -->
      <n-alert v-if="carrinhoSemNome" type="warning" :show-icon="false" style="margin-top: 10px;" data-test="carrinho-sem-nome">
        Informe seu nome no perfil para finalizar — é ele que aparece no
        pedido para quem vende.
      </n-alert>
      <n-alert v-if="carrinhoSemCpf" type="warning" :show-icon="false" style="margin-top: 10px;" data-test="carrinho-sem-cpf">
        Informe seu CPF no perfil para finalizar — ele fica no pedido para
        quem vende emitir a nota fiscal e declarar a venda.
      </n-alert>
      <div v-if="!pixConfigurado" class="modal-sub" style="margin-top: 10px;">
        Pagamento PIX não configurado neste servidor.
      </div>

      <!--
        One block per seller — header + their items + per-seller subtotal +
        per-seller "Pagar com PIX" button. The backend `createFromCart`
        already groups by seller; here we slice the cart locally so each
        click only sends that seller's items.
      -->
      <!-- 2+ vendedores: avisa, antes dos blocos, que cada um é uma
           compra e uma entrega (título no tamanho dos cards de venda e
           de compra — .pedido-titulo). -->
      <div v-if="carrinhoPorVendedor.length > 1" class="cart-varios-vendedores" data-test="cart-varios-vendedores">
        <div class="pedido-titulo">{{ carrinhoPorVendedor.length }} Vendedores</div>
        <div class="modal-sub">
          Você comprou de {{ carrinhoPorVendedor.length }} vendedores, cada vendedor é uma compra e uma entrega diferente
        </div>
      </div>
      <div
        v-for="grupo in carrinhoPorVendedor"
        :key="grupo.vendedorKey"
        class="cart-vendedor-grupo"
      >
        <!-- Foto + nome do vendedor (ou do grupo) são um link para a
             vitrine pública dele — "comprar mais do mesmo produtor". O
             modal fecha antes de navegar; senão `showModal` ficaria
             armado e o carrinho reabriria sozinho na volta ao Mercado. -->
        <div class="cart-vendedor-header">
          <template v-if="grupo.grupoVendedor">
            <!-- Bloco do GRUPO: um pagamento e uma entrega para itens de
                 todos os produtores do grupo. -->
            <button
              type="button"
              class="cart-vendedor-link"
              :disabled="!grupo.grupoVendedor.username_slug"
              title="Ver mais produtos deste grupo"
              data-test="cart-vendedor-link"
              @click="irParaVitrineDoCarrinho(() => goToGrupo(grupo.grupoVendedor))"
            >
              <n-avatar
                v-if="grupo.grupoVendedor.logo_url"
                round
                :size="28"
                :src="grupo.grupoVendedor.logo_url"
                object-fit="cover"
              />
              <n-avatar v-else round :size="28">{{ (grupo.grupoVendedor.nome ?? 'G').slice(0, 1).toUpperCase() }}</n-avatar>
              <span class="cart-vendedor-nome" :style="grupo.grupoVendedor.username_slug ? estiloItemClicavel : undefined">{{ grupo.grupoVendedor.nome ?? grupo.grupoVendedor.username_slug ?? 'Grupo' }}</span>
            </button>
          </template>
          <template v-else>
            <button
              type="button"
              class="cart-vendedor-link"
              :disabled="!grupo.vendedor?.username_slug"
              title="Ver mais produtos deste produtor"
              data-test="cart-vendedor-link"
              @click="irParaVitrineDoCarrinho(() => goToVendedor(grupo.vendedor))"
            >
              <n-avatar
                v-if="grupo.vendedor?.avatar_url"
                round
                :size="28"
                :src="grupo.vendedor.avatar_url"
                object-fit="cover"
              />
              <n-avatar
                v-else
                round
                :size="28"
              >{{ initialsFromUser(grupo.vendedor) }}</n-avatar>
              <span class="cart-vendedor-nome" :style="grupo.vendedor?.username_slug ? estiloItemClicavel : undefined">{{ nomeUser(grupo.vendedor) }}</span>
            </button>
          </template>
        </div>

        <div
          v-for="item in grupo.items"
          :key="item.variante.id"
          class="pedido-row"
          style="margin-bottom: 8px;"
        >
          <div class="pedido-topo">
            <!-- Título e descrição do item são links para a página do
                 anúncio (/produto/:id). O modal fecha antes de navegar,
                 como no link do vendedor — senão reabriria sozinho na
                 volta ao Mercado. -->
            <button
              type="button"
              class="cart-item-link"
              title="Ver anúncio"
              data-test="cart-item-link"
              @click="irParaVitrineDoCarrinho(() => verProduto(item.produto.id))"
            >
              <span class="pedido-titulo" :style="estiloItemClicavel">{{ item.produto.titulo
                }}<template v-if="item.variante.rotulo"> — {{ item.variante.rotulo }}</template></span>
            </button>
            <!-- Trash-can icon — confirm dialog before actually removing. -->
            <n-button
              size="tiny"
              circle
              type="error"
              title="Remover item"
              @click="askRemoveById(item.variante.id)"
            >
              <template #icon>
                <n-icon>
                  <svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z"/></svg>
                </n-icon>
              </template>
            </n-button>
          </div>
          <button
            type="button"
            class="cart-item-link"
            title="Ver anúncio"
            @click="irParaVitrineDoCarrinho(() => verProduto(item.produto.id))"
          >
            <!-- Produtor do item dentro do bloco do grupo — vários produtores
                 podem dividir o mesmo pagamento. -->
            <span v-if="grupo.grupoVendedor && item.produto.vendedor" class="pedido-sub">
              de {{ nomeUser(item.produto.vendedor as any) }}
            </span>
            <span class="pedido-sub">
              {{ formatBRL(item.variante.preco) }} / {{ item.variante.unidade
              }}<template v-if="item.variante.quantidade_por_unidade && item.variante.quantidade_por_unidade !== 1">
                ({{ item.variante.quantidade_por_unidade }} {{ item.variante.unidade }})</template>
            </span>
          </button>
          <div class="cart-stepper">
            <StepperCarrinho
              :value="item.quantidade"
              :max="Math.max(0, item.variante.disponivel)"
              @update:value="(v: number | null) => mudarQuantidadeNoCarrinho(item, v)"
            />
          </div>
        </div>

        <!-- Per-seller subtotal + checkout button — mesmo esquema do
             "Entrar para comprar": fundo preto, letras e borda azuis,
             largura do texto, centralizado. -->
        <n-button
          type="info"
          ghost
          size="small"
          class="cta-pix"
          :loading="finalizandoVendedorKey === grupo.vendedorKey"
          :disabled="!pixConfigurado || !enderecoAtivoId || carrinhoSemWhatsapp || carrinhoSemCpf || carrinhoSemNome || (!!grupoContexto && !compraGrupoPronta) || (finalizandoVendedorKey !== null && finalizandoVendedorKey !== grupo.vendedorKey)"
          @click="finalizarVendedor(grupo)"
        >
          Pagar com PIX · {{ formatBRL(grupo.total) }} + entrega
        </n-button>
      </div>
      <!-- Sem "Total geral" nem aviso do CDC aqui (2026-10-11): cada
           vendedor tem o seu Pix, e o aviso de arrependimento/perecíveis
           fica na confirmação de frete, logo antes de gerar o Pix. -->
      </template>
    </template>
  </n-modal>


  <EnderecoObrigatorioModal :show="showEnderecoGate" :precisa-endereco="carrinhoSemEndereco" :precisa-whatsapp="carrinhoSemWhatsapp" :precisa-cpf="carrinhoSemCpf" :precisa-nome="carrinhoPedeNome" :nome-atual="nomePerfil" @cpf-adicionado="onCpfAdicionado" @nome-adicionado="onNomeAdicionado" @update:show="(v: boolean) => { if (!v) fecharPortaDoEndereco() }" @adicionado="onEnderecoAdicionado" @whatsapp-adicionado="onWhatsappAdicionado" />


  <!--
    Confirmation dialog for removing a cart line. `indexToRemove` tracks
    which row triggered it; the dialog is shown whenever it is non-null,
    and either path (cancel / X / mask / confirm) clears it.
  -->
  <n-modal :mask-closable="false"
    :show="idToRemove !== null"
    preset="dialog"
    :negative-button-props="{ secondary: true, ghost: false }"
    type="warning"
    title="Remover do carrinho?"
    :content="confirmRemoveText"
    positive-text="Remover"
    negative-text="Cancelar"
    :positive-button-props="{ type: 'error' }"
    @positive-click="doRemoveConfirmed"
    @negative-click="cancelRemove"
    @close="cancelRemove"
    @mask-click="cancelRemove"
  />
</template>

<script setup lang="ts">
import { NTag } from 'naive-ui'
import StepperCarrinho from '../../components/StepperCarrinho.vue'
import { grupoContexto } from '../../stores/GrupoContexto'
import EnderecoObrigatorioModal from '../../components/EnderecoObrigatorioModal.vue'
import GrupoAcessoPainel from '../../components/GrupoAcessoPainel.vue'
import CompraPeloGrupoBloco from '../../components/CompraPeloGrupoBloco.vue'
import { km as kmTexto } from '../../utils/motoboy'
import { useMercadoCtx } from './useMercado'
import { formatBRL, initialsFromUser, nomeUser, rotuloDespacho } from './useMercadoBase'
import { grupoFreteKey, sairDoGrupoParaComprar } from './useMercadoCarrinho'
import { enderecoCompleto } from './useMercadoCompras'

const {
  askRemoveById, cancelRemove, carrinhoPedeNome, carrinhoPorVendedor, carrinhoSemCpf,
  carrinhoSemEndereco, carrinhoSemNome, carrinhoSemWhatsapp, cartStore, compraGrupoPronta,
  compraPeloGrupoDesligada, confirmRemoveText, confirmarFreteEFinalizar, doRemoveConfirmed,
  enderecoAtivoId, enderecoGrupoSel, enderecoSel, enderecos, erroCompraGrupo, estiloItemClicavel,
  fecharPortaDoEndereco, finalizandoVendedorKey, finalizarVendedor, freteEscolhas, freteTotalEscolhido,
  goToGrupo, goToVendedor, grupoCompradorLente, gruposComOpcoes, gruposCompraProntos, idToRemove,
  irMinhasComprasDoAviso, irParaVitrineDoCarrinho, itensInformaisCarrinho, itensPereciveisCheckout,
  itensSemEntrega, lenteSemGerenciarCompras, limitePedidosMsg, mudarQuantidadeNoCarrinho, nomePerfil,
  onCpfAdicionado, onEnderecoAdicionado, onNomeAdicionado, onWhatsappAdicionado, pixConfigurado,
  removendoInformais, removerItensInformais, removerItensSemEntrega, showCartModal, showEnderecoGate,
  showFreteAviso, showFreteEscolha, showLimitePedidos, showPedidoEmConfirmacao, pedidoEmConfirmacaoMsg, verProduto,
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

// Same shape inside the cart modal's per-line stepper, so the widget reads
// identically across the listing card and the cart row. Flex-centered so the
// `[ − ] N [ + ]` widget sits in the middle of the row.
.cart-stepper
  display: flex
  justify-content: center
  align-items: center
  margin-top: 6px

  :deep(.n-input__input-el)
    text-align: center

  // No limite (0 ou estoque) o Naive apaga só aquele botão por opacidade; os
  // dois sinais ficam no mesmo tom, como nos cards. O esmaecimento vale só
  // quando o stepper inteiro está desabilitado.
  :deep(.n-input-number .n-input:not(.n-input--disabled) .n-button--disabled)
    opacity: 1

// Cart modal header — icon + label sit on one line, vertically aligned.
// O slot #header do n-card é flex com o título à esquerda e o X à direita;
// o span ocupa a largura toda e centraliza ícone + "Carrinho" dentro dela.
.cart-header
  display: flex
  width: 100%
  justify-content: center
  align-items: center
  gap: 8px

.cart-header-text
  font-weight: 600

// Bloco "Endereço de entrega" do carrinho: título centralizado e um radio por
// endereço. O radio nasce laranja (cor primária); aqui o bullet marcado vai em
// azul, a cor de ação/seleção do app (--cor-link).
.endereco-escolha
  gap: 8px
  margin-bottom: 35px

.endereco-titulo
  margin: 0
  text-align: center
  // Mesmo tamanho dos títulos dos cards de compras e vendas (.pedido-titulo
  // herda o tamanho do texto do card) — vale para todos os títulos do carrinho.
  font-size: inherit
  font-weight: 600
  color: #fff

.endereco-radios
  :deep(.n-radio)
    align-items: flex-start
  :deep(.n-radio__label)
    white-space: normal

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

// Cada endereço por extenso (com CEP), quebrando em quantas linhas precisar.
.endereco-completo
  display: block
  font-size: 0.82rem
  line-height: 1.35
  color: rgba(255, 255, 255, 0.75)
  white-space: normal
  overflow-wrap: anywhere

// "Pagar com PIX" no esquema do "Entrar para comprar".
.cta-pix
  display: flex
  margin: 8px auto 0
  width: max-content
  background-color: rgb(24, 24, 28)

.cart-varios-vendedores
  margin: 12px 0 50px
  text-align: center

// Per-seller block inside the cart modal — light surface to visually separate
// each seller's items from the next, with a header row showing the seller's
// avatar + name and the "Pagar com PIX" button at the bottom.
.cart-vendedor-grupo
  background-color: rgba(255, 255, 255, 0.02)
  border: 1px solid rgba(255, 255, 255, 0.06)
  border-radius: 8px
  padding: 10px
  margin-bottom: 50px
  &:last-child
    margin-bottom: 0

.cart-vendedor-header
  display: flex
  align-items: center
  gap: 10px
  margin-bottom: 8px
  padding-bottom: 6px
  border-bottom: 1px solid rgba(255, 255, 255, 0.08)

.cart-vendedor-nome
  font-size: inherit
  font-weight: 600
  color: #fff

// Foto + nome como um só alvo de toque, sem cara de botão: herda o layout do
// header e só sublinha o nome no hover. Sem slug (vendedor antigo) fica inerte.
.cart-vendedor-link
  display: inline-flex
  align-items: center
  gap: 10px
  background: none
  border: none
  padding: 0
  cursor: pointer
  color: inherit
  font: inherit
  text-align: left
  // O nome fica no azul `info` do Compartilhar quando abre a vitrine (inline,
  // estiloItemClicavel); o hover sublinha.
  &:hover:not(:disabled) .cart-vendedor-nome
    text-decoration: underline
  &:disabled
    cursor: default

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

.pedido-row
  background-color: rgba(255, 255, 255, 0.04)
  border-radius: 8px
  padding: 10px 12px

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

// Uma ação sozinha na linha, centrada, com 20px de respiro por cima
// (Pagar com PIX, Cancelar). O .cta-pix traz margem própria de 8px — zerada
// aqui para o respiro ser exatamente os 20px da linha.
.pedido-acao-centro
  display: flex
  justify-content: center
  margin-top: 20px
  .cta-pix
    margin-top: 0


// Endereço da retirada dentro do radio de escolha de entrega.
.frete-coleta
  font-size: 0.8rem
  opacity: 0.75
  margin-top: 2px

.frete-retirada-endereco
  font-size: 0.78rem
  color: rgba(255, 255, 255, 0.6)
  margin-top: 2px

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

.modal-sub
  font-size: 0.8rem
  color: rgba(255, 255, 255, 0.55)
  margin-bottom: 6px

// Frete no checkout — modais de aviso (itens sem entrega) e de escolha.
.frete-orfao
  padding: 6px 0
  border-bottom: 1px solid rgba(255, 255, 255, 0.08)

.frete-orfao-motivo
  font-size: 0.78rem
  color: rgba(255, 255, 255, 0.55)

.frete-grupo
  padding: 6px 0
  margin-top: 20px

// Linha do frete total no modal "Como você quer receber?": centralizada e
// respirando 35px dos radios acima e do aviso do CDC abaixo.
.frete-total
  margin: 35px 0
  text-align: center

// O .cta-pix nasce centralizado por margin auto (bloco sozinho); dentro da
// linha space-around dos botões ele volta a ser um item comum.
.frete-cta
  margin: 0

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
