<!--
  Histórico de entregas.
  Seção da tela do Mercado: a lógica vem do useMercadoCtx().
-->
<template>
  <!-- ══════ ENTREGAS — histórico (quem entregou o quê + a receber) ══════ -->
  <div class="painel-venda">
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
    <div class="hist-filtro">
      <div class="filtro-presets">
        <n-button size="small" :type="histPreset === '7' ? 'primary' : 'default'" @click="aplicarHistPreset(7)">7 dias</n-button>
        <n-button size="small" :type="histPreset === '30' ? 'primary' : 'default'" @click="aplicarHistPreset(30)">30 dias</n-button>
        <n-button size="small" :type="histPreset === 'all' ? 'primary' : 'default'" @click="aplicarHistPreset('all')">Tudo</n-button>
      </div>
      <div class="filtro-datas">
        <n-date-picker
          v-model:value="histFromDate"
          type="date"
          size="small"
          clearable
          input-readonly
          format="dd/MM/yyyy"
          placeholder="Início"
          style="flex: 1;"
          @update:value="onHistDateChange"
        />
        <span class="filtro-sep">→</span>
        <n-date-picker
          v-model:value="histToDate"
          type="date"
          size="small"
          clearable
          input-readonly
          format="dd/MM/yyyy"
          placeholder="Fim"
          style="flex: 1;"
          @update:value="onHistDateChange"
        />
      </div>
    </div>

    <n-spin v-if="loadingHistoricoEntregas" />
    <n-empty v-else-if="entregasHistorico.length === 0" description="Nenhuma entrega concluída ainda" />
    <template v-else>
      <!-- Mesmo idioma do contador da fila, mas aqui ele responde aos
           filtros: quantas entregas estão no recorte atual (período +
           método + entregador) e quanto de frete vira repasse a quem
           entregou nesse mesmo recorte. -->
      <div class="entregas-contador">
        <strong>{{ historicoFiltrado.length }}</strong>
        {{ historicoFiltrado.length === 1 ? 'entrega concluída' : 'entregas concluídas' }}
        <!-- "A repassar" só existe no grupo: na lente pessoal quem
             vende é a única pessoa que entrega, não há a quem repassar
             (2026-11-19). -->
        <template v-if="grupoContexto">
          <span class="contador-sep">·</span>
          <strong class="entregador-valor-total">{{ formatBRL(histTotalAReceber) }}</strong> a repassar
        </template>
        <!-- O que saiu do caixa para os Correios no recorte (soma do
             que foi pago no balcão em cada postagem, frete_custo_real).
             O que saiu do bolso de um membro entra em "a repassar". -->
        <template v-if="histTotalCorreios > 0">
          <span class="contador-sep">·</span>
          <strong class="correios-valor-total">{{ formatBRL(histTotalCorreios) }}</strong> pagos nos Correios
        </template>
      </div>

      <!-- Chips por método de entrega — mesma linguagem da fila de
           Nossas entregas; a contagem respeita o período escolhido. -->
      <div class="status-filter-row status-filter-row--coluna">
        <n-tag
          v-for="opt in histFilterOptions"
          :key="opt.value ?? 'all'"
          :checked="histMetodoFiltro === opt.value"
          :class="{ 'chip-todos': opt.value === null }"
          checkable
          round
          size="small"
          @update:checked="(v: boolean) => histMetodoFiltro = v ? opt.value : null"
        >
          {{ opt.label }} <span class="status-filter-count">({{ opt.count }})</span>
        </n-tag>
      </div>

      <!-- Chips por quem pagou a postagem (venda de grupo pelos
           Correios): separa o que o grupo deve reembolsar ("do bolso")
           do que saiu do caixa do grupo. Só aparecem quando há
           postagem com resposta no recorte. -->
      <div v-if="pagoPorFilterOptions.length > 1" class="status-filter-row status-filter-row--coluna">
        <n-tag
          v-for="opt in pagoPorFilterOptions"
          :key="opt.value ?? 'todos'"
          :checked="histPagoPorFiltro === opt.value"
          :class="{ 'chip-todos': opt.value === null }"
          checkable
          round
          size="small"
          @update:checked="(v: boolean) => histPagoPorFiltro = v ? opt.value : null"
        >
          {{ opt.label }} <span class="status-filter-count">({{ opt.count }})</span>
        </n-tag>
      </div>

      <!-- Um card por entregador (2026-10-27): o cabeçalho diz quem
           entregou quantas de cada tipo e quanto tem a receber (só o
           frete das entregas na cidade e a postagem paga do bolso
           viram repasse; retirada não tem frete, o frete de Correios
           paga a postagem). Tocar no nome abre, como um dropdown, as
           entregas daquela pessoa — gavetas no mesmo estilo dos gastos
           e ganhos dos cards de Finanças (etiqueta do tipo, quem
           comprou, data, valor à direita); cada gaveta abre os
           detalhes da entrega. -->
      <n-empty v-if="historicoFiltrado.length === 0" description="Nenhuma entrega nesse recorte" />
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
              <strong v-if="grupoContexto" class="entregador-valor">{{ formatBRL(r.a_receber) }}</strong>
              <span class="batch-chevron">{{ entregadoresAbertos[r.chave] ? '▴' : '▾' }}</span>
            </div>
            <div class="pedido-sub">
              {{ r.total }} {{ r.total === 1 ? 'entrega' : 'entregas' }}
              — 🛵 {{ r.por_metodo.local ?? 0 }} · 📦 {{ r.por_metodo.correios ?? 0 }} · 🏠 {{ r.por_metodo.retirada ?? 0 }}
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
                <div class="proc-header">
                  <span class="proc-badge" :class="'metodo-' + (e.frete_metodo ?? 'outro')">{{ metodoIcone(e.frete_metodo) }} {{ metodoLabel(e.frete_metodo) }}</span>
                  <span class="proc-rotulo">{{ nomeUser(e.comprador) }}</span>
                  <span v-if="e.entregue_em" class="proc-data">{{ formatData(e.entregue_em) }}</span>
                </div>
              </template>
              <template #header-extra>
                <!-- O dinheiro que essa entrega movimenta, no vermelho
                     de "sai do caixa" (mesma regra do total do card):
                     frete do Delivery a repassar, postagem paga do
                     bolso a reembolsar, ou o pago nos Correios. -->
                <strong v-if="valorDaEntrega(e) != null" class="proc-total valor-saida">{{ formatBRL(valorDaEntrega(e)!) }}</strong>
                <span v-else class="proc-total proc-sem-valor">sem frete</span>
              </template>

              <!-- Corpo no desenho do card de Minhas compras
                   (2026-11-23), como a gaveta de Entregas pendentes:
                   títulos de bloco grandes, valores e itens em lista,
                   comprovante dos Correios em lista. -->
              <div class="entrega-info entrega-detalhe compra-detalhe" data-test="entrega-detalhe">
            <!-- Blocos com título centrado (2026-10-12): tipo, valor,
                 endereço, rastreio, itens, histórico e comprovante. -->
            <div class="pedido-sub pedido-sub-titulo entrega-titulo">Tipo de entrega</div>
            <div class="pedido-sub">
              {{ metodoIcone(e.frete_metodo) }} {{ metodoLabel(e.frete_metodo) }}
            </div>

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
              </div>
            </n-collapse-item>
          </n-collapse>
        </div>
      </div>
    </template>
    </template>
  </div>
</template>

<script setup lang="ts">
import { NTag } from 'naive-ui'
import { grupoContexto } from '../../stores/GrupoContexto'
import AcessoTag from '../../components/AcessoTag.vue'
import GrupoAcessoPainel from '../../components/GrupoAcessoPainel.vue'
import ComprovantesPix from '../../components/ComprovantesPix.vue'
import { formatQuantidadeItem } from '../../utils/quantidadeItem'
import { useMercadoCtx } from './useMercado'
import { formatBRL, formatData, formatDataHora, nomeUser } from './useMercadoBase'
import { ehCodigoDosCorreios, linkMelhorRastreio, linkRastreioCorreios } from './useMercadoCarrinho'
import { metodoIcone, metodoLabel, valorDaEntrega } from './useMercadoEntregas'
import { formatarChaveNfe } from '../../utils/chaveNfe'
import { useMessage } from 'naive-ui'

const {
  aplicarHistPreset, copiarRastreio, entregadoresAbertos, entregadoresResumo, entregasAbertasDe,
  entregasDe, entregasHistorico, estiloItemSeparar, histFilterOptions, histFromDate, histMetodoFiltro,
  histPagoPorFiltro, histPreset, histToDate, histTotalAReceber, histTotalCorreios, historicoFiltrado,
  loadingHistoricoEntregas, onHistDateChange, pagoPorFilterOptions, podeGerenciarEntregas,
  semAcessoHistoricoEntregas, setEntregasAbertas, toggleEntregador,
} = useMercadoCtx()

const message = useMessage()
async function copiarChaveNota(chave: string) {
  try { await navigator.clipboard.writeText(chave); message.success('Chave da nota copiada') }
  catch { message.info(chave, { duration: 10000 }) }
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

// Status filter chips above the vendas list. `flex-wrap` so the row
// breaks cleanly on a phone (we have 8 chips, more than fit on one line).
.status-filter-row
  display: flex
  flex-wrap: wrap
  gap: 6px
  margin-bottom: 12px

// Vendas feitas e Histórico de entregas: um chip por linha (ver comentário no template).
.status-filter-row--coluna
  flex-direction: column
  align-items: flex-start

// Histórico de entregas: 30px de ar acima do chip "Todos …" que abre cada
// fileira (tipos de entrega, tipos de pagamento, entregadores).
.status-filter-row--coluna .chip-todos
  margin-top: 30px

.status-filter-count
  opacity: 0.65
  margin-left: 2px

.entregas-contador
  text-align: center
  font-size: 0.9rem
  color: rgba(255, 255, 255, 0.75)
  margin: 2px 0 10px
  strong
    font-size: 1.35rem
    margin-right: 5px
    color: rgba(255, 255, 255, 0.95)
  // Os dois totais de saída — repasse aos entregadores e postagem dos
  // Correios — usam o mesmo vermelho do valor por entregador
  // (`.entregador-valor`), para que o dinheiro que sai leia junto.
  strong.entregador-valor-total,
  strong.correios-valor-total
    color: #e88c8c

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

// As gavetas de entrega dentro do card — mesma receita dos gastos e ganhos
// de Finanças (GastosResumo: .proc-header / .proc-badge / .proc-total).
.entregas-gavetas
  padding: 0 12px 12px
  border-top: 1px solid rgba(255, 255, 255, 0.08)
  :deep(.n-collapse-item)
    margin-left: 0
  :deep(.n-collapse-item .n-collapse-item__header)
    padding-top: 10px
  :deep(.n-collapse-item__content-inner)
    padding-top: 0
  // 2026-11-29: a divisória fica no TOPO de cada gaveta (a do Naive, do
  // segundo item em diante; a do primeiro é o border-top deste bloco). A
  // linha que fechava a lista embaixo da última gaveta saiu — mesmo ajuste
  // dos detalhes de Finanças (GastosResumo).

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

// O título dos comprovantes ("Pagamento", "Correios", "Reembolso") vive
// dentro do ComprovantesPix (estilo scoped de lá), por isso o :deep. Mesmo
// desenho dos outros títulos de bloco: tamanho, cor e 30px de ar acima.
.compra-detalhe :deep(.cp-titulo)
  font-size: 1.36rem
  color: rgba(255, 255, 255, 0.82)
  margin-top: 30px

// "Código Pix e QR Code usados neste pagamento": 50px de ar acima e 30px
// abaixo (a pedido, 2026-11-23) — os 30px de baixo coincidem com o ar do
// título "Pagamento" que vem em seguida.
.compra-detalhe :deep(.pix-usado)
  margin: 50px 0 30px

.proc-header
  display: flex
  flex-direction: column
  align-items: flex-start
  gap: 3px
  text-align: left

.proc-badge
  align-self: flex-start
  font-size: 0.72em
  padding: 1px 7px
  border-radius: 10px
  background: rgba(255, 255, 255, 0.1)
  white-space: nowrap
  &.metodo-local
    background: rgba(91, 141, 239, 0.3)
  &.metodo-correios
    background: rgba(232, 162, 74, 0.3)
  &.metodo-retirada
    background: rgba(99, 226, 183, 0.3)

.proc-rotulo
  font-weight: 600

.proc-data
  opacity: 0.55
  font-size: 0.82em

.proc-total
  font-variant-numeric: tabular-nums
  white-space: nowrap

.proc-sem-valor
  font-size: 0.8em
  opacity: 0.5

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

.entregador-valor
  white-space: nowrap
  // Mesmo vermelho dessaturado do `.pedido-sub-warn` — legível no escuro
  // sem gritar vermelho puro.
  color: #e88c8c

// Filtro de período do histórico — mesma receita do .gastos-filtro de
// Minhas finanças (presets + dois pickers de data lado a lado).
.hist-filtro
  display: flex
  flex-direction: column
  gap: 8px
  margin: 8px 0 18px

.filtro-presets
  display: flex
  gap: 8px
  justify-content: space-around

.filtro-datas
  display: flex
  align-items: center
  gap: 8px

.filtro-sep
  opacity: 0.5
  flex-shrink: 0
</style>
