<!--
  Histórico de entregas.
  Seção da tela do Mercado: a lógica vem do useMercadoCtx().
-->
<template>
  <!-- ══════ ENTREGAS — histórico (quem entregou o quê + a receber) ══════ -->
  <div class="painel-venda painel-pedidos">
    <!-- Badge: this surface is gerenciar-or-nothing (an entregador with
         only `entregar` cannot see it), so the level is either
         'gerenciar' or the red "Você não tem acesso" — never "pode
         visualizar", which would promise something the pane refuses. -->
    <AcessoTag :nivel="podeGerenciarEntregas && grupoContexto ? 'gerenciar' : null" :sem-acesso="semAcessoHistoricoEntregas" />

    <!-- Locked door, explained (same as Nossas entregas / Nossas finanças):
         what this screen is, that you hold no `gerenciar` on any delivery
         method, and "Pedir acesso" — in place of the filters and list. -->
    <GrupoAcessoPainel v-if="semAcessoHistoricoEntregas" funcionalidade="entregas-historico" />
    <template v-else>

    <!-- Filtro de período — mesmo idioma de Minhas finanças: presets
         rápidos + intervalo personalizado com dois pickers simples.
         Fica fora do v-if de loading para o date-picker não desmontar
         no meio de uma seleção. O recorte é todo no cliente: o GET já
         devolve o histórico inteiro. -->
    <div class="ferramentas">
      <PeriodoPedidos
        v-model:inicio="histFromDate" v-model:fim="histToDate" :preset="histPreset"
        @aplicar="aplicarHistPreset" @mudar-data="onHistDateChange"
      />
      <BuscaPedidos v-model="buscaHistorico" placeholder="Cliente, produto ou rastreio" />
      <FiltroEtapa v-model="histEtapaFiltro" :opcoes="histEtapaOptions" rotulo="Filtrar por nota fiscal" todas="Com ou sem nota fiscal" />
      <FiltroEntregas :model-value="histMetodoFiltro" :opcoes="histFilterOptions" @update:model-value="filtrarMetodo" />
      <label v-if="pagoPorFilterOptions.length || histPagoPorFiltro" class="pagador">
        Quem pagou a postagem?
        <select v-model="histPagoPorFiltro">
          <option :value="null">Todos</option>
          <option value="membro">Membro do grupo ({{ pagosPor('membro') }})</option>
          <option value="grupo">Caixa do grupo ({{ pagosPor('grupo') }})</option>
        </select>
      </label>
    </div>
    <n-spin v-if="loadingHistoricoEntregas" />
    <template v-else>
      <div class="linha-resumo">
        <strong role="status">{{ historicoFiltrado.length }} {{ historicoFiltrado.length === 1 ? 'entrega concluída' : 'entregas concluídas' }}</strong>
        <button v-if="buscaHistorico || histEtapaFiltro || histMetodoFiltro || histPagoPorFiltro" class="atalho" type="button" @click="limparFiltros">
          Limpar filtros
        </button>
      </div>
      <div v-if="historicoFiltrado.length && (grupoContexto || histTotalCorreios > 0)" class="valores-historico">
        <div v-if="grupoContexto">A repassar <strong>{{ formatBRL(histTotalAReceber) }}</strong></div>
        <div v-if="histTotalCorreios > 0">Pago nos Correios <strong>{{ formatBRL(histTotalCorreios) }}</strong></div>
      </div>
      <n-empty v-if="!historicoFiltrado.length"
        :description="buscaHistorico || histEtapaFiltro || histMetodoFiltro || histPagoPorFiltro ? 'Nenhuma entrega com esses filtros.' : 'Nenhuma entrega concluída neste período.'"
      />
      <div v-else class="lista entregadores-resumo">
        <div
          v-for="r in entregadoresResumo"
          :key="r.chave"
          class="batch-card entregador-card"
          :class="{ 'entregador-ativo': !!entregadoresAbertos[r.chave] }"
          data-test="entregador-card"
        >
          <div
            class="entregador-topo"
            role="button"
            tabindex="0"
            :aria-expanded="!!entregadoresAbertos[r.chave]"
            :title="entregadoresAbertos[r.chave] ? 'Fechar as entregas dessa pessoa' : 'Ver as entregas dessa pessoa'"
            @click="toggleEntregador(r.chave)"
            @keydown.enter.prevent="toggleEntregador(r.chave)"
            @keydown.space.prevent="toggleEntregador(r.chave)"
          >
            <div class="pedido-topo">
              <span class="pedido-titulo">{{ r.entregador ? nomeUser(r.entregador) : 'Sistema' }}</span>
              <strong v-if="grupoContexto" class="entregador-valor"><small>A repassar</small>{{ formatBRL(r.a_receber) }}</strong>
              <span class="batch-chevron" aria-hidden="true">{{ entregadoresAbertos[r.chave] ? '▴' : '▾' }}</span>
            </div>
            <div class="pedido-sub">
              {{ r.total }} {{ r.total === 1 ? 'entrega' : 'entregas' }}
              <template v-for="(quantidade, metodo) in r.por_metodo" :key="metodo">
                <span v-if="quantidade"> · {{ metodoLabel(String(metodo)) }} ({{ quantidade }})</span>
              </template>
            </div>
          </div>

          <!-- As entregas da pessoa, uma gaveta por entrega. O estado
               aberto/fechado fica no mesmo mapa `entregasExpandidas`
               de antes, para o Back do celular continuar fechando. -->
          <n-collapse
            v-if="entregadoresAbertos[r.chave]"
            class="entregas-gavetas"
            :expanded-names="entregasAbertasDe(r.chave)"
            @update:expanded-names="(nomes: Array<string | number>) => setEntregasAbertas(r.chave, nomes)"
          >
            <n-collapse-item v-for="e in entregasDe(r.chave)" :key="e.id" :name="e.id" data-test="entrega-gaveta">
              <template #header>
                <button type="button" class="proc-header" :aria-expanded="!!entregasExpandidas[e.id]">
                  <span class="proc-badge" :class="'metodo-' + (e.frete_metodo ?? 'outro')">{{ metodoIcone(e.frete_metodo) }} {{ metodoLabel(e.frete_metodo) }}</span>
                  <span class="proc-rotulo">{{ nomeUser(e.comprador) }}</span>
                  <span v-if="e.entregue_em" class="proc-data">{{ formatData(e.entregue_em) }}</span>
                </button>
              </template>
              <template #header-extra>
                <!-- O dinheiro que essa entrega movimenta, no vermelho
                     de "sai do caixa" (mesma regra do total do card):
                     frete do Delivery a repassar, postagem paga do
                     bolso a reembolsar, ou o pago nos Correios. -->
                <strong v-if="valorDaEntrega(e) != null" class="proc-total valor-saida"><small>{{ e.frete_metodo === 'correios' ? 'Postagem' : 'Frete' }}</small>{{ formatBRL(valorDaEntrega(e)!) }}</strong>
                <span v-else class="proc-total proc-sem-valor">{{ e.frete_metodo === 'retirada' ? 'Sem frete' : 'Sem valor informado' }}</span>
              </template>

              <!-- Corpo no desenho do card de Minhas compras
                   (2026-11-23), como a gaveta de Entregas pendentes:
                   títulos de bloco grandes, valores e itens em lista,
                   comprovante dos Correios em lista. -->
              <div class="entrega-info entrega-detalhe compra-detalhe" data-test="entrega-detalhe">
            <!-- Valor: no Correios, o frete cobrado do comprador e o que
                 foi pago no balcão ao postar (frete_custo_real — a conta
                 real da postagem); no Delivery, o frete que vira repasse
                 a quem entregou. Retirada não tem frete. -->
            <template v-if="e.frete_metodo === 'correios' || e.frete_metodo === 'local'">
              <div class="pedido-sub pedido-sub-titulo entrega-titulo">Valor pago pela entrega</div>
              <!-- Lista nome / detalhe / valor, como "Para onde vai o
                   dinheiro" dos cards de compra e venda. -->
              <ul class="batch-itens" data-test="entrega-valores">
                <template v-if="e.frete_metodo === 'correios'">
                  <li v-if="e.frete_valor != null" class="batch-item">
                    <span class="batch-item-nome">Frete cobrado do comprador</span>
                    <span class="batch-item-qtd">pago junto com o pedido</span>
                    <span class="batch-item-sub">{{ formatBRL(e.frete_valor) }}</span>
                  </li>
                  <li class="batch-item">
                    <span class="batch-item-nome">Pago nos Correios</span>
                    <!-- Venda de grupo: o que quem postou respondeu na baixa.
                         "Do bolso" é o que o grupo deve reembolsar a essa
                         pessoa (pendência em Repasses). -->
                    <span class="batch-item-qtd">
                      <template v-if="e.frete_custo_real == null">valor não informado</template>
                      <template v-else-if="e.frete_custo_pago_por === 'membro'">do bolso de {{ e.entregador ? nomeUser(e.entregador) : 'quem postou' }}</template>
                      <template v-else-if="e.frete_custo_pago_por === 'grupo'">dinheiro do grupo</template>
                      <template v-else>na postagem</template>
                    </span>
                    <strong v-if="e.frete_custo_real != null" class="batch-item-sub valor-saida">{{ formatBRL(e.frete_custo_real) }}</strong>
                  </li>
                </template>
                <!-- Frete da entrega na cidade = repasse a quem entregou: dinheiro que sai, no mesmo vermelho do cabeçalho. -->
                <li v-else-if="e.frete_valor != null && grupoContexto" class="batch-item">
                  <span class="batch-item-nome">Frete da entrega</span>
                  <span class="batch-item-qtd">a repassar a quem entregou</span>
                  <strong class="batch-item-sub valor-saida">{{ formatBRL(e.frete_valor) }}</strong>
                </li>
                <li v-else-if="e.frete_valor != null" class="batch-item">
                  <span class="batch-item-nome">Frete cobrado do comprador</span>
                  <span class="batch-item-qtd">pago junto com o pedido</span>
                  <span class="batch-item-sub">{{ formatBRL(e.frete_valor) }}</span>
                </li>
                <li v-else class="batch-item">
                  <span class="batch-item-nome">Sem frete informado</span>
                </li>
              </ul>
            </template>

            <!-- Mesma regra da fila: em retirada o endereço não é
                 parte da entrega, então não aparece no histórico. -->
            <template v-if="e.endereco && e.frete_metodo !== 'retirada'">
              <div class="pedido-sub pedido-sub-titulo entrega-titulo">Endereço de entrega</div>
              <div class="pedido-sub">
                {{ e.endereco.resumo }}<template v-if="e.endereco.cep"> · CEP {{ e.endereco.cep }}</template>
              </div>
            </template>

            <!-- Código de rastreio informado na postagem (correios). -->
            <template v-if="e.frete_rastreio">
              <div class="pedido-sub pedido-sub-titulo entrega-titulo">Código de rastreio</div>
              <div class="rastreio-linha">
                <button type="button" class="rastreio-codigo" title="Copiar o código de rastreio" @click="copiarRastreio(e.frete_rastreio)">
                  <span>{{ e.frete_rastreio }}</span>
                  <n-icon :size="15" aria-hidden="true"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,21H8V7H19M19,5H8A2,2 0 0,0 6,7V21A2,2 0 0,0 8,23H19A2,2 0 0,0 21,21V7A2,2 0 0,0 19,5M16,1H4A2,2 0 0,0 2,3V17H4V3H16V1Z" /></svg></n-icon>
                </button>
                <a v-if="ehCodigoDosCorreios(e.frete_rastreio) && !e.etiqueta" class="rastreio-site" :href="linkRastreioCorreios(e.frete_rastreio)" target="_blank" rel="noopener" title="Acompanhar no site dos Correios">
                  <span>Site dos</span><span>Correios</span>
                </a>
                <!-- Outras transportadoras (2026-12-13): o Melhor Rastreio, do
                     Melhor Envio, acompanha os códigos das etiquetas compradas por lá. -->
                <a v-else class="rastreio-site" :href="linkMelhorRastreio(e.frete_rastreio)" target="_blank" rel="noopener" title="Acompanhar no Melhor Rastreio" data-test="rastreio-melhor-rastreio">
                  <span>Acompanhar</span><span>a entrega</span>
                </a>
              </div>
            </template>

            <!-- Despacho ainda sem código (2026-12-20): ele só existe depois
                 que a transportadora registra a postagem. -->
            <template v-else-if="e.frete_metodo === 'correios'">
              <div class="pedido-sub pedido-sub-titulo entrega-titulo">Código de rastreio</div>
              <div class="pedido-sub" data-test="rastreio-sem-codigo">Ainda sem código: ele aparece aqui quando a transportadora registrar a postagem.</div>
            </template>

            <!-- Nota fiscal do pedido (2026-12-20): a chave, para copiar. -->
            <template v-if="e.nota_fiscal">
              <div class="pedido-sub pedido-sub-titulo entrega-titulo">Nota fiscal</div>
              <div class="rastreio-linha" data-test="entrega-nota-fiscal">
                <button type="button" class="rastreio-codigo nota-chave" title="Copiar a chave da nota fiscal" @click="copiarChaveNota(e.nota_fiscal.chave)">
                  <span>{{ formatarChaveNfe(e.nota_fiscal.chave) }}</span>
                  <n-icon :size="15" aria-hidden="true"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,21H8V7H19M19,5H8A2,2 0 0,0 6,7V21A2,2 0 0,0 8,23H19A2,2 0 0,0 21,21V7A2,2 0 0,0 19,5M16,1H4A2,2 0 0,0 2,3V17H4V3H16V1Z" /></svg></n-icon>
                </button>
              </div>
            </template>

            <template v-if="e.itens?.length">
              <div class="pedido-sub pedido-sub-titulo entrega-titulo">Itens da entrega</div>
            </template>
            <ul v-if="e.itens?.length" class="batch-itens" data-test="entrega-itens">
              <li v-for="it in e.itens" :key="it.id" class="batch-item batch-item-separar">
                <span class="batch-item-nome" :style="estiloItemSeparar">{{ it.titulo || 'Item' }}</span>
                <span class="batch-item-qtd" :style="estiloItemSeparar">{{ formatQuantidadeItem(it) }}</span>
              </li>
            </ul>

            <!-- A trilha do workflow — quem separou, conferiu e entregou,
                 cada passo com sua data. -->
            <div class="pedido-sub pedido-sub-titulo entrega-titulo">Histórico da entrega</div>
            <div v-if="e.workflow?.separado" class="pedido-sub">
              🧺 Separado por {{ e.workflow.separado.por ? nomeUser(e.workflow.separado.por) : 'sistema' }}<template v-if="e.workflow.separado.em"> · {{ formatDataHora(e.workflow.separado.em) }}</template>
            </div>
            <div v-if="e.workflow?.conferido" class="pedido-sub">
              ☑ Conferido por {{ e.workflow.conferido.por ? nomeUser(e.workflow.conferido.por) : 'sistema' }}<template v-if="e.workflow.conferido.em"> · {{ formatDataHora(e.workflow.conferido.em) }}</template>
            </div>
            <div v-if="e.nota_fiscal" class="pedido-sub" data-test="historico-nota-fiscal">
              🧾 Nota fiscal anexada por {{ e.nota_fiscal.por ? nomeUser(e.nota_fiscal.por) : 'quem vende' }}<template v-if="e.nota_fiscal.anexada_em"> · {{ formatDataHora(e.nota_fiscal.anexada_em) }}</template>
            </div>
            <div class="pedido-sub">
              ✔ {{ e.frete_metodo === 'correios' ? 'Postado' : 'Entregue' }} por {{ e.entregador ? nomeUser(e.entregador) : 'sistema' }}<template v-if="e.motoboy"> · levado pelo motoboy {{ e.motoboy }}</template><template v-if="e.entregue_em"> · {{ formatDataHora(e.entregue_em) }}</template>
            </div>

            <!-- Recibo da postagem (correios). Desde 2026-12-20 não se anexa
                 mais por aqui: todo despacho sai com etiqueta do Melhor
                 Envio, e o que prova a postagem é o código de rastreio. O
                 recibo de pedido antigo, já anexado, continua aparecendo. -->
            <ComprovantesPix
              v-if="e.frete_metodo === 'correios' && e.frete_comprovante"
              :comprovantes="[e.frete_comprovante]"
              :pago="false"
              sem-dropdown
              centralizado
              em-lista
              sem-estado
              titulo="Correios"
              rotulo="Comprovante dos Correios"
            />
            <!-- D169 (2026-12-26): a entrega marcada por engano se desfaz
                 por 30 minutos. Só Delivery e retirada; o servidor confere
                 o resto e diz o motivo se recusar. -->
            <div v-if="entregaDoHistoricoDesfazivel(e)" class="entrega-desfazer" data-test="entrega-desfazer">
              <n-button
                size="small" type="warning" ghost
                :loading="desfazendoEntrega === e.id" :disabled="desfazendoEntrega !== null"
                data-test="entrega-desfazer-botao" @click="pedirDesfazerEntrega(e)"
              >
                Desfazer entrega
              </n-button>
              <div class="pedido-sub">Marcou por engano? Dá para desfazer em até {{ DESFAZER_ENTREGA_MINUTOS_HISTORICO }} minutos.</div>
            </div>
              </div>
            </n-collapse-item>
          </n-collapse>
        </div>
      </div>
    </template>
    </template>

    <!-- Confirmação do desfazer (D169). -->
    <n-modal
      v-model:show="desfazerEntregaOpen"
      :mask-closable="false"
      preset="card"
      :title="tituloDesfazer"
      :aria-label="tituloDesfazer"
      aria-describedby="resumo-desfazer aviso-desfazer cuidado-desfazer"
      style="width: min(440px, 94vw);"
      content-style="padding: 12px var(--janela-recuo) 18px;"
      size="small"
      :bordered="false"
      data-test="entrega-desfazer-modal"
    >
      <div v-if="desfazerEntregaAlvo" class="confirmar-desfazer">
        <ResumoEntrega id="resumo-desfazer" :comprador="desfazerEntregaAlvo.comprador">
          <span v-if="desfazerEntregaAlvo.entregue_em">Confirmada em {{ formatDataHora(desfazerEntregaAlvo.entregue_em) }}</span>
        </ResumoEntrega>
        <p id="aviso-desfazer">
          O pedido volta para <strong>Entregas pendentes</strong>. Vamos avisar quem comprou que houve um engano.
        </p>
        <AvisoConfiguracao id="cuidado-desfazer" tipo="alerta" tom="atencao" detalhes="E o prazo para devolução?">
          <template v-if="retirada">Só desfaça se a pessoa ainda não retirou o pedido.</template>
          <template v-else>Só desfaça se o pedido ainda não foi entregue.</template>
          <template #detalhes>
            A Feirinha só começa a contar o prazo para desistir da compra quando a entrega for confirmada de novo.
          </template>
        </AvisoConfiguracao>
      </div>
      <template #footer>
        <div class="acoes-confirmacao">
          <n-button secondary @click="desfazerEntregaOpen = false">Cancelar</n-button>
          <n-button type="primary" :disabled="!desfazerEntregaAlvo || desfazendoEntrega !== null" @click="confirmarDesfazerEntrega">
            Desfazer
          </n-button>
        </div>
      </template>
    </n-modal>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import './pedidosVendedor.sass'
import ResumoEntrega from './ResumoEntrega.vue'
import BuscaPedidos from './BuscaPedidos.vue'
import PeriodoPedidos from './PeriodoPedidos.vue'
import FiltroEntregas from './FiltroEntregas.vue'
import FiltroEtapa from './FiltroEtapa.vue'
import { grupoContexto } from '../../stores/GrupoContexto'
import AcessoTag from '../../components/AcessoTag.vue'
import AvisoConfiguracao from '../../components/AvisoConfiguracao.vue'
import GrupoAcessoPainel from '../../components/GrupoAcessoPainel.vue'
import ComprovantesPix from '../../components/ComprovantesPix.vue'
import { formatQuantidadeItem } from '../../utils/quantidadeItem'
import { useMercadoCtx } from './useMercado'
import { formatBRL, formatData, formatDataHora, nomeUser } from './useMercadoBase'
import { ehCodigoDosCorreios, linkMelhorRastreio, linkRastreioCorreios } from './useMercadoCarrinho'
import { DESFAZER_ENTREGA_MINUTOS_HISTORICO, metodoIcone, metodoLabel, valorDaEntrega } from './useMercadoEntregas'
import { formatarChaveNfe } from '../../utils/chaveNfe'
import { useMessage } from 'naive-ui'

const {
  histEtapaFiltro, histEtapaOptions,
  buscaHistorico, aplicarHistPreset, confirmarDesfazerEntrega, copiarRastreio, desfazendoEntrega, desfazerEntregaAlvo,
  desfazerEntregaOpen, entregaDoHistoricoDesfazivel, entregadoresAbertos, entregadoresResumo, entregasAbertasDe,
  pedirDesfazerEntrega,
  entregasDe, entregasExpandidas, estiloItemSeparar, histFilterOptions, histFromDate, histMetodoFiltro,
  histPagoPorFiltro, histPreset, histToDate, histTotalAReceber, histTotalCorreios, historicoFiltrado,
  loadingHistoricoEntregas, onHistDateChange, pagoPorFilterOptions, podeGerenciarEntregas,
  semAcessoHistoricoEntregas, setEntregasAbertas, toggleEntregador,
} = useMercadoCtx()

const retirada = computed(() => desfazerEntregaAlvo.value?.frete_metodo === 'retirada')
const tituloDesfazer = computed(() => retirada.value ? 'Desfazer retirada?' : 'Desfazer entrega?')

function filtrarMetodo(metodo: typeof histMetodoFiltro.value) {
  histMetodoFiltro.value = metodo
  // Retirada e delivery não têm postagem.
  if (metodo === 'local' || metodo === 'retirada') histPagoPorFiltro.value = null
}
function limparFiltros() {
  buscaHistorico.value = ''
  histMetodoFiltro.value = null
  histEtapaFiltro.value = null
  histPagoPorFiltro.value = null
}
function pagosPor(quem: 'membro' | 'grupo') {
  return pagoPorFilterOptions.value.find(o => o.value === quem)?.count ?? 0
}
const message = useMessage()
async function copiarChaveNota(chave: string) {
  try { await navigator.clipboard.writeText(chave); message.success('Chave da nota copiada') }
  catch { message.info(chave, { duration: 10000 }) }
}
</script>

<style scoped lang="sass">
.confirmar-desfazer
  display: grid
  gap: 12px
  > p
    margin: 0
    font-size: .9rem

// Botão de desfazer a entrega marcada por engano (D169).
.entrega-desfazer
  margin-top: 24px
  text-align: center
  .pedido-sub
    margin-top: 6px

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

// Chave da nota fiscal (44 dígitos): quebra em linhas no celular.
.nota-chave
  max-width: 100%
  span
    overflow-wrap: anywhere
    font-size: 0.8rem
    line-height: 1.5

// Código de rastreio: o próprio código é o botão de copiar — azul (--cor-link,
// a cor de ação do app), monoespaçado, com o ícone padrão de copiar ao lado.
.rastreio-codigo
  display: inline-flex
  align-items: center
  gap: 6px
  padding: 2px 0
  margin-top: 2px
  border: 0
  background: none
  cursor: pointer
  color: var(--cor-link)
  font: inherit
  font-weight: 700
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace
  letter-spacing: 0.04em
  text-align: left

  &:hover, &:focus-visible
    text-decoration: underline
    outline: none

// Linha do rastreio: código à esquerda, link "Site dos Correios" (em duas
// linhas) à direita, alinhados pelo centro vertical.
.rastreio-linha
  display: flex
  justify-content: space-between
  align-items: center
  gap: 12px

.rastreio-site
  display: flex
  flex-direction: column
  align-items: flex-end
  line-height: 1.15
  font-size: 0.85rem
  font-weight: 700
  color: var(--cor-link)
  text-decoration: none
  white-space: nowrap

  &:hover, &:focus-visible
    text-decoration: underline

.batch-chevron
  margin-left: 4px
  color: rgba(255, 255, 255, 0.5)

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

// Valor que SAI em cada card do histórico (pago nos Correios, repasse ao
// entregador) — mesmo vermelho dos totais do cabeçalho.
.entrega-card strong.valor-saida,

.entrega-detalhe strong.valor-saida,

.entregas-gavetas strong.valor-saida
  color: #e88c8c

// Picker do comprovante no modal de reembolso (mesmo visual do FreteComprovanteBotao).
.fc-bloco
  display: flex
  align-items: center
  gap: 8px
  flex-wrap: wrap
  margin: 8px 0

.audit-row-atual
  background: rgba(143, 209, 158, 0.12)
  border-radius: 6px
  padding: 4px 6px
  margin-left: -6px
  margin-right: -6px
  .contador-sep
    margin: 0 6px
    opacity: 0.5

.entrega-info
  flex: 1
  min-width: 0

// Card do histórico: títulos E conteúdo dos blocos centrados (tipo, valor,
// endereço, rastreio, histórico, comprovante). A lista de itens mantém o
// alinhamento próprio (nome à esquerda, quantidade à direita).
.entrega-card .entrega-info
  text-align: center

// 30px de ar acima de cada título de bloco (pedido da operadora, 2026-10-12).
.entrega-card .entrega-titulo
  margin-top: 30px

.entrega-card .pedido-topo
  justify-content: center

.entrega-card .entrega-centro
  text-align: center

.entregadores-resumo
  margin-bottom: 14px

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

.entregador-valor
  color: #ffabab

.valores-historico
  display: flex
  gap: 8px
  margin-bottom: 12px
  > div
    flex: 1
    color: #c5cfd1
    font-size: .8rem
    padding: 10px 12px
    border-radius: 10px
    background: var(--janela-fundo)
  strong
    display: block
    font-size: 1rem
    color: #ffabab
    font-variant-numeric: tabular-nums
</style>
