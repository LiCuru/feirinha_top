<!--
  Entregas pendentes.
  Seção da tela do Mercado: a lógica vem do useMercadoCtx().
-->
<template>
  <!-- ══════════════ ENTREGAS — fila de hand-off ══════════════ -->
  <div class="painel-venda painel-pedidos">
    <!-- Level = best of the three entrega_* grants (produtos/gerenciar
         short-circuits, same as the server). No grant at all → the red
         "Você não tem acesso" badge, like the other locked surfaces. -->
    <AcessoTag :nivel="nivelEntregas" :sem-acesso="semAcessoEntregas" />

    <!-- Locked door, explained (same as Nossos Anúncios / Nossa Produção /
         Nossas finanças): what this screen is, that you hold no delivery
         grant, and "Pedir acesso" — in place of the queue. -->
    <GrupoAcessoPainel v-if="semAcessoEntregas" funcionalidade="entregas" />
    <template v-else>
    <div class="ferramentas">
      <PeriodoPedidos
        v-model:inicio="entregasFromDate" v-model:fim="entregasToDate" :preset="entregasPreset"
        @aplicar="aplicarEntregasPreset" @mudar-data="onEntregasDateChange"
      />
      <BuscaPedidos v-model="buscaEntregas" placeholder="Cliente, produto ou endereço" />
      <FiltroEtapa v-model="entregasEtapaFiltro" :opcoes="entregasEtapaOptions" />
      <FiltroEntregas v-model="entregasFiltro" :opcoes="entregasFilterOptions" />
    </div>
    <div v-if="!loadingEntregas" class="linha-resumo">
      <strong role="status">{{ entregasFiltradas.length }} {{ entregasFiltradas.length === 1 ? 'pendente' : 'pendentes' }}</strong>
      <button v-if="temFiltro" type="button" class="atalho" @click="verTodas">
        Ver todas ({{ entregas.length }})
      </button>
    </div>
    <div v-if="entregasAguardandoNota > 0" class="aviso-nota">
      {{ entregasAguardandoNota }} {{ entregasAguardandoNota === 1 ? 'pedido da fila precisa' : 'pedidos da fila precisam' }} de nota fiscal.
      <template v-if="!semAcessoProdutos">Anexe em <strong>Vendas</strong>.</template>
    </div>
    <n-spin v-if="loadingEntregas" />
    <n-empty v-else-if="!entregasFiltradas.length"
      :description="temFiltro ? 'Nenhuma entrega com esses filtros.' : 'Nenhuma entrega pendente.'"
    />
    <div v-else class="lista">
      <!-- Mesmo desenho do Histórico de entregas (2026-11-19): uma
           gaveta por entrega dentro de um card só. Fechada, a linha
           diz o tipo (etiqueta colorida), quem comprou, a data do
           pedido e o frete; aberta, os mesmos blocos centrados com
           título (tipo, endereço, pedido, tentativas) e, no fim, os
           botões de quem entrega. Itens, pagamento e workflow seguem
           em Vendas feitas. -->
      <div class="batch-card entregador-card entregas-fila" data-test="entregas-fila">
        <n-collapse
          class="entregas-gavetas entregas-gavetas--fila"
          :expanded-names="entregasPendentesAbertas"
          @update:expanded-names="(nomes: Array<string | number>) => entregasPendentesAbertas = nomes.map(String)"
        >
          <n-collapse-item v-for="e in entregasFiltradas" :key="e.id" :name="e.id" data-test="entrega-pendente-gaveta">
            <template #header>
              <button type="button" class="proc-header" :aria-expanded="entregasPendentesAbertas.includes(e.id)">
                <span class="proc-badge" :class="'metodo-' + (e.frete_metodo ?? 'outro')">{{ metodoIcone(e.frete_metodo) }} {{ metodoLabel(e.frete_metodo) }}</span>
                <span class="proc-rotulo">{{ nomeUser(e.comprador) }}</span>
                <span class="proc-data" data-test="entrega-estado">{{ ESTADO[e.status] ?? e.status }} em {{ formatDataHora(e.estado_em ?? e.criado_em) }} · {{ e.itens_count }} {{ e.itens_count === 1 ? 'item' : 'itens' }}</span>
                <span v-if="e.nota_fiscal?.exigida && !e.nota_fiscal.anexada" class="atencao">Falta nota fiscal</span>
                <span v-if="precisaEtiqueta(e) && podeEntregarMetodo('correios')" class="atencao">
                  {{ e.melhor_envio ? 'Falta gerar etiqueta' : 'Reconecte o Melhor Envio' }}
                </span>
                <!-- Fechada, a gaveta já avisa que alguém tentou e não deu. -->
                <span v-if="e.tentativas?.length" class="proc-data entrega-tentativas" data-test="entrega-tentativas-resumo">
                  ⚠️ {{ e.tentativas.length === 1 ? '1 tentativa sem sucesso' : `${e.tentativas.length} tentativas sem sucesso` }}
                </span>
              </button>
            </template>
            <template #header-extra>
              <!-- O frete que o comprador pagou por esta entrega;
                   retirada não tem frete. -->
              <strong v-if="e.frete_metodo !== 'retirada' && e.frete_valor != null" class="proc-total"><small>Frete</small>{{ formatBRL(e.frete_valor) }}</strong>
              <span v-else class="proc-total proc-sem-valor">{{ e.frete_metodo === 'retirada' ? 'Sem frete' : 'Sem valor informado' }}</span>
            </template>

            <!-- Corpo no desenho do card de Minhas compras (2026-11-23):
                 `compra-detalhe` dá os títulos de bloco grandes; itens em
                 lista (nome em cima, quantidade embaixo); foto da
                 conferência com as linhas rótulo/valor. -->
            <div class="entrega-info entrega-detalhe compra-detalhe" data-test="entrega-pendente-detalhe">

              <!-- Retirada: o comprador vem buscar, então o endereço dele
                   não diz nada a quem entrega — some do card. -->
              <template v-if="e.endereco && e.frete_metodo !== 'retirada'">
                <div class="pedido-sub pedido-sub-titulo entrega-titulo">Endereço de entrega</div>
                <div class="pedido-sub">
                  {{ e.endereco.resumo }}<template v-if="e.endereco.cep"> · CEP {{ e.endereco.cep }}</template>
                </div>
              </template>

              <div class="pedido-sub pedido-sub-titulo entrega-titulo">Pedido</div>
              <div class="pedido-sub">
                {{ e.itens_count }} {{ e.itens_count === 1 ? 'item' : 'itens' }}<template v-if="e.total != null"> · {{ formatBRL(e.total) }}</template> · {{ formatDataHora(e.criado_em) }}
              </div>

              <!-- O que vai na sacola (2026-11-19): nome e quantidade,
                   sem preço, na cor da lente — é o que quem entrega
                   confere antes de sair. -->
              <template v-if="e.itens?.length">
                <div class="pedido-sub pedido-sub-titulo entrega-titulo">Itens da entrega</div>
                <!-- 2026-12-13: itens no meio do card; o título em azul
                     (azul = dá para tocar) abre o anúncio do produto,
                     como no card da venda. Sem anúncio ligado ao item
                     (pedido antigo), fica o texto simples. -->
                <ul class="batch-itens entrega-itens-centro" data-test="entrega-pendente-itens">
                  <li v-for="it in e.itens" :key="it.id" class="batch-item batch-item-separar">
                    <a
                      v-if="it.post_id"
                      class="batch-item-nome batch-item-link"
                      :style="estiloItemClicavel"
                      role="link"
                      tabindex="0"
                      title="Ver o anúncio deste produto"
                      data-test="entrega-pendente-item-link"
                      @click.stop="router.push({ name: 'produto', params: { id: it.post_id } })"
                      @keydown.enter.prevent="router.push({ name: 'produto', params: { id: it.post_id } })"
                    >{{ it.titulo || 'Item' }}</a>
                    <span v-else class="batch-item-nome" :style="estiloItemSeparar">{{ it.titulo || 'Item' }}</span>
                    <span class="batch-item-qtd" :style="estiloItemSeparar">{{ formatQuantidadeItem(it) }}</span>
                  </li>
                </ul>
              </template>

              <!-- Foto do pedido tirada na conferência: como a sacola
                   saiu. Mesmo desenho do comprovante (imagem centrada,
                   toque para ampliar). -->
              <template v-if="e.conferencia_foto?.imagem_url">
                <div class="pedido-sub pedido-sub-titulo entrega-titulo">Foto do pedido na conferência</div>
                <dl class="conferencia-foto-dados">
                  <div v-if="e.conferencia_foto.em" class="conferencia-foto-dado">
                    <dt>Data da conferência:</dt>
                    <dd>{{ formatData(e.conferencia_foto.em) }}</dd>
                  </div>
                  <div v-if="e.conferencia_foto.por" class="conferencia-foto-dado">
                    <dt>Conferido por:</dt>
                    <dd>{{ nomeUser(e.conferencia_foto.por) }}</dd>
                  </div>
                </dl>
                <div class="conferencia-foto-midia" data-test="entrega-pendente-foto">
                  <img
                    :src="e.conferencia_foto.imagem_url"
                    alt="Foto do pedido na conferência"
                    title="Toque para ampliar"
                    data-lightbox
                  />
                </div>
              </template>

              <!-- Tentativas de entrega que não deram certo: quem vai de
                   novo vê quantas foram e o que aconteceu em CADA uma,
                   da mais recente para a mais antiga. Numa venda de
                   grupo, quem tentou. -->
              <template v-if="e.tentativas?.length">
                <div class="pedido-sub pedido-sub-titulo entrega-titulo">Tentativas sem sucesso</div>
                <div class="pedido-sub entrega-tentativas" data-test="entrega-tentativas">
                  <div>⚠️ {{ e.tentativas.length === 1 ? '1 tentativa sem sucesso' : `${e.tentativas.length} tentativas sem sucesso` }}</div>
                  <ul class="entrega-tentativas-lista">
                    <li v-for="(t, i) in e.tentativas" :key="i" data-test="entrega-tentativa">
                      <template v-if="t.em">{{ formatDataHora(t.em) }} · </template>{{ t.motivo ?? 'sem motivo' }}<template v-if="grupoContexto && t.por"> · por {{ nomeUser(t.por) }}</template>
                    </li>
                  </ul>
                </div>
              </template>

              <!-- Conversar com o cliente (WhatsApp): quem entrega combina
                   horário e ponto de encontro por lá — mesmo botão do card
                   de Vendas feitas. Some quando o pedido não tem o número. -->
              <div v-if="e.contato_whatsapp_comprador" class="entrega-fila-botoes entrega-titulo">
                <n-button
                  size="small"
                  type="info"
                  secondary
                  title="Abre o WhatsApp de quem comprou"
                  data-test="entrega-conversar"
                  @click="conversarEntrega(e)"
                >
                  <template #icon>
                    <n-icon><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91S17.5 2 12.04 2m.01 1.67c4.55 0 8.24 3.7 8.24 8.24 0 4.55-3.7 8.24-8.24 8.24-1.48 0-2.93-.39-4.19-1.15l-.3-.17-3.12.82.83-3.04-.2-.32a8.19 8.19 0 0 1-1.26-4.38c0-4.54 3.7-8.24 8.24-8.24M8.53 7.33c-.16 0-.43.06-.66.31-.22.25-.87.86-.87 2.07 0 1.22.89 2.39 1 2.56.14.17 1.76 2.67 4.25 3.73.59.27 1.05.42 1.41.53.59.19 1.13.16 1.56.1.48-.07 1.46-.6 1.67-1.18.21-.58.21-1.07.15-1.18-.07-.1-.23-.16-.48-.27-.25-.14-1.47-.74-1.69-.82-.23-.08-.37-.12-.56.12-.16.25-.64.81-.78.97-.15.17-.29.19-.53.07-.26-.13-1.06-.39-2-1.23-.74-.66-1.23-1.47-1.38-1.72-.12-.24-.01-.39.11-.5.11-.11.27-.29.37-.44.13-.14.17-.25.25-.41.08-.17.04-.31-.02-.43-.06-.11-.56-1.35-.77-1.84-.2-.48-.4-.42-.56-.43-.14 0-.3-.01-.47-.01"/></svg></n-icon>
                  </template>
                  Conversar com o cliente
                </n-button>
              </div>

              <!-- Etiqueta do Melhor Envio (despacho, conta conectada):
                   gerar, imprimir e cancelar aqui; a baixa depois não
                   pede rastreio, valor nem recibo. -->
              <AvisoSeguroEtiqueta
                v-if="e.seguro_fora_da_cotacao && !e.etiqueta && podeEntregarMetodo('correios')"
                :grupo-id="grupoContexto?.id ?? null"
                :anterior="e.frete_seguro == null"
              />
              <EtiquetaFrete
                v-if="e.frete_metodo === 'correios' && (e.melhor_envio || e.etiqueta) && podeEntregarMetodo('correios')"
                :compra-id="e.id"
                :tem-etiqueta="!!e.etiqueta"
                :servico="e.frete_servico"
                :coleta="e.frete_coleta"
                :rastreio-inicial="e.frete_rastreio ?? null"
                :tem-nota="!!e.nota_fiscal?.chave"
                @mudou="(v: boolean) => { e.etiqueta = v }"
              />
              <!-- D117: despacho sem etiqueta e sem conta conectada (ela
                   foi desconectada depois da venda): não há como dar a
                   baixa até reconectar. -->
              <p
                v-else-if="precisaEtiqueta(e) && !e.melhor_envio && podeEntregarMetodo('correios')"
                class="confirm-hint" data-test="entrega-sem-conta-me"
              >
                A conta do Melhor Envio foi desconectada. Reconecte em
                Configurações → Formas de entrega para gerar a etiqueta
                deste pedido.
              </p>

              <!-- Motoboy pelo WhatsApp (Delivery): chamar, ver quem
                   aceitou e cancelar aqui. A baixa continua no
                   "Registrar entrega". -->
              <ChamarMotoboy
                v-if="motoboyLigado && e.frete_metodo === 'local' && podeEntregarMetodo('local')"
                :compra-id="e.id"
                :motoboy="e.motoboy ?? null"
                :frete-valor="e.frete_valor"
                :distancia-km="e.frete_distancia_km ?? null"
                @mudou="(v: MotoboyChamada | null) => { e.motoboy = v }"
              />

              <!-- Verbo de AÇÃO, não estado: "Entregue ✓" lia como se o
                   pedido já estivesse entregue; "Registrar entrega" diz
                   o que o toque faz. -->
              <!-- Falha à esquerda (vermelho), registrar à direita
                   (2026-11-21). Sem permissão só existe o "Registrar"
                   (desabilitado), que continua à direita. -->
              <div class="entrega-fila-botoes entrega-fila-acoes entrega-titulo">
                <!-- Fui entregar e não deu: registra a tentativa com o motivo.
                     O pedido continua na fila e quem comprou é avisado. -->
                <n-button
                  v-if="podeEntregarMetodo(e.frete_metodo)"
                  size="small"
                  type="error"
                  secondary
                  data-test="entrega-nao-realizada"
                  title="Registrar que a entrega não foi feita, e por quê"
                  @click="pedirNaoEntregue(e)"
                >
                  Não consegui entregar
                </n-button>
                <n-button
                  size="small"
                  type="primary"
                  class="entrega-fila-registrar"
                  :disabled="!podeEntregarMetodo(e.frete_metodo)"
                  :loading="checkoutPendente === e.id"
                  :title="podeEntregarMetodo(e.frete_metodo) ? (e.frete_metodo === 'correios' ? 'Registrar que o pacote foi postado na transportadora' : 'Registrar a entrega deste pedido') : 'Você não tem permissão para entregas desse tipo'"
                  data-test="entrega-registrar"
                  @click="pedirCheckout(e)"
                >
                  <!-- Despacho: o pacote vai para a transportadora, não
                       para quem comprou — "postagem", não "entrega" (2026-12-13). -->
                  {{ e.frete_metodo === 'correios' ? 'Registrar postagem ✓' : 'Registrar entrega ✓' }}
                </n-button>
              </div>

              <!-- Reembolsar (2026-12-20): o mesmo botão e a mesma janela
                   do card de Vendas feitas, por último e sozinho, longe do
                   "Registrar". Só aparece para quem o servidor deixa
                   reembolsar (quem vende; no grupo, quem gerencia os
                   anúncios) — quem só entrega não vê. -->
              <div v-if="e.pode_reembolsar" class="entrega-fila-botoes entrega-titulo">
                <n-button size="small" type="error" secondary data-test="entrega-reembolsar" @click="reembolsarEntrega(e)">
                  <template #icon>
                    <n-icon><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12.5,8C9.85,8 7.45,9 5.6,10.6L2,7V16H11L7.38,12.38C8.77,11.22 10.54,10.5 12.5,10.5C16.04,10.5 19.05,12.81 20.1,16L22.47,15.22C21.08,11.03 17.15,8 12.5,8Z"/></svg></n-icon>
                  </template>
                  Reembolsar
                </n-button>
              </div>
            </div>
          </n-collapse-item>
        </n-collapse>
      </div>
    </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import './pedidosVendedor.sass'
import BuscaPedidos from './BuscaPedidos.vue'
import FiltroEntregas from './FiltroEntregas.vue'
import FiltroEtapa from './FiltroEtapa.vue'
import PeriodoPedidos from './PeriodoPedidos.vue'
import { motoboy as motoboyLigado } from '../../utils/recursos'
import { grupoContexto } from '../../stores/GrupoContexto'
import AcessoTag from '../../components/AcessoTag.vue'
import GrupoAcessoPainel from '../../components/GrupoAcessoPainel.vue'
import EtiquetaFrete from '../../components/EtiquetaFrete.vue'
import AvisoSeguroEtiqueta from '../../components/AvisoSeguroEtiqueta.vue'
import ChamarMotoboy from '../../components/ChamarMotoboy.vue'
import { type MotoboyChamada } from '../../utils/motoboy'
import { formatQuantidadeItem } from '../../utils/quantidadeItem'
import { useMercadoCtx } from './useMercado'
import { formatBRL, formatData, formatDataHora, nomeUser } from './useMercadoBase'
import { metodoIcone, metodoLabel, podeEntregarMetodo, precisaEtiqueta } from './useMercadoEntregas'

const {
  aplicarEntregasPreset, entregasEtapaFiltro, entregasEtapaOptions, entregasFromDate, entregasPreset, entregasToDate, onEntregasDateChange,
  buscaEntregas, checkoutPendente, conversarEntrega, entregas, entregasAguardandoNota, entregasFilterOptions,
  entregasFiltradas, entregasFiltro, entregasPendentesAbertas, estiloItemClicavel, estiloItemSeparar,
  loadingEntregas, nivelEntregas, pedirCheckout, pedirNaoEntregue, reembolsarEntrega, router, semAcessoEntregas, semAcessoProdutos,
} = useMercadoCtx()

const ESTADO: Record<string, string> = { pago: 'Pagamento confirmado', separado: 'Separado', conferido: 'Conferido' }
const temFiltro = computed(() => !!buscaEntregas.value || !!entregasFiltro.value || !!entregasEtapaFiltro.value || entregasPreset.value !== 'all')
function verTodas() {
  buscaEntregas.value = ''
  entregasFiltro.value = null
  entregasEtapaFiltro.value = null
  aplicarEntregasPreset('all')
}
</script>

<style scoped lang="sass">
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

// Título de um bloco de metadados ("Endereço de entrega"): mesmo tamanho,
// em negrito e um pouco mais claro, logo acima do dado.
.pedido-sub-titulo
  font-weight: 700
  color: rgba(255, 255, 255, 0.82)
  margin-top: 6px

.confirm-hint
  font-size: 0.85rem
  color: rgba(255, 255, 255, 0.75)
  line-height: 1.4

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

// Item titles are links to the product page — underline on hover so the
// affordance is discoverable without shouting on every row.
.batch-item-link
  cursor: pointer
  text-decoration: none
  color: inherit
  &:hover, &:focus-visible
    text-decoration: underline

.batch-item-qtd
  color: rgba(255, 255, 255, 0.6)
  font-size: 0.8rem

// Item de uma VENDA: nome e quantidade na cor da lente, para saltar aos
// olhos na hora de separar. O subtotal fica neutro (não é o que se separa).
// A cor vem por estilo no próprio elemento (`estiloItemSeparar`): por
// v-bind() no CSS a variável não chegava ao item e ele ficava branco.
.batch-item-separar
  .batch-item-nome
    font-weight: 700
  .batch-item-qtd
    font-size: 0.85rem

.conferencia-foto-dados
  margin: 0 0 6px 8px
  padding: 0
  display: flex
  flex-direction: column
  gap: 3px

.conferencia-foto-dado
  display: flex
  align-items: baseline
  gap: 6px
  font-size: 0.9rem
  line-height: 1.35

  dt
    font-weight: 700
    margin: 0

  dd
    margin: 0
    font-weight: 400

.conferencia-foto-midia
  max-width: 320px
  margin: 0 auto

  img
    max-width: 100%
    border-radius: 6px
    display: block
    margin: 0 auto
    cursor: zoom-in

.entrega-tentativas
  color: #f0a020

.entrega-tentativas-lista
  list-style: none
  margin: 4px 0 0
  padding: 0
  display: flex
  flex-direction: column
  gap: 2px
  font-size: 0.8rem
// Botões do fim da gaveta da fila: centrados, lado a lado, quebram no celular.
.entrega-fila-botoes
  display: flex
  flex-wrap: wrap
  justify-content: center
  gap: 8px

// Linha de ações da entrega: falha à esquerda, registrar à direita.
// 2026-12-13: os dois ficam SEMPRE na mesma linha, com a mesma largura; no
// celular o texto quebra dentro do botão em vez de o segundo botão cair
// para a linha de baixo. Com um botão só (sem permissão), ele fica à direita.
.entrega-fila-acoes
  flex-wrap: nowrap
  justify-content: space-between
  align-items: stretch
  gap: 10px

  :deep(.n-button)
    flex: 1 1 0
    min-width: 0
    height: auto
    min-height: 44px
    padding-top: 6px
    padding-bottom: 6px
    white-space: normal
    line-height: 1.25

  :deep(.n-button__content)
    white-space: normal
    text-align: center

  .entrega-fila-registrar
    margin-left: auto

  // Sozinho, não estica a linha inteira.
  :deep(.n-button:only-child)
    flex: 0 1 auto

.aviso-nota
  margin-bottom: 12px
  border-radius: 10px
  background: #ffca7612
  padding: 10px 12px
  font-size: .85rem
  color: #ffda9f

.proc-header .atencao, .proc-header .entrega-tentativas
  color: #ffca76
  font-size: .8rem
  font-weight: 600

.entrega-fila-acoes + .entrega-fila-botoes
  border-top: 1px solid var(--janela-borda)
  padding-top: 16px
</style>
