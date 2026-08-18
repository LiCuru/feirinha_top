<template>
    <div class="gastos-resumo">
        <!-- Etiqueta de acesso às finanças DO GRUPO — só na face "Nossas": a
             etiqueta descreve a tela que a pessoa está vendo, e "Minhas
             finanças" (a própria parte) é de todo membro; dizer "você não tem
             acesso" ali contradiz a tela. Sem grant, a face "Nossas" mostra
             a etiqueta vermelha e o painel. -->
        <AcessoTag
            v-if="modo === 'grupo'"
            :nivel="acessoDe('financeiro')"
            :sem-acesso="!!grupoContexto && permissoesProntas && !podeVer('financeiro')"
        />
        <TituloSticky :texto="grupoContexto ? (modo === 'minhas' ? 'Minhas finanças' : 'Nossas Finanças') : 'Minhas finanças'" />

        <!-- Filtro de período: presets rápidos + intervalo personalizado.
             Fica SEMPRE montado (fora do v-if de loading) — senão o date-picker
             desmonta no meio de uma seleção de intervalo, perdendo a 1ª data. -->
        <div v-if="!(modo === 'grupo' && semAcessoFinanceiro)" class="gastos-filtro">
            <div class="filtro-presets">
                <n-button size="small" :type="preset === '7' ? 'primary' : 'default'" @click="applyPreset(7)">7 dias</n-button>
                <n-button size="small" :type="preset === '30' ? 'primary' : 'default'" @click="applyPreset(30)">30 dias</n-button>
                <n-button size="small" :type="preset === 'all' ? 'primary' : 'default'" @click="applyPreset('all')">Tudo</n-button>
            </div>
            <div class="filtro-datas">
                <n-date-picker
                    v-model:value="fromDate"
                    type="date"
                    size="small"
                    clearable
                    input-readonly
                    format="dd/MM/yyyy"
                    placeholder="Início"
                    style="flex: 1;"
                    @update:value="onDateChange"
                />
                <span class="filtro-sep">→</span>
                <n-date-picker
                    v-model:value="toDate"
                    type="date"
                    size="small"
                    clearable
                    input-readonly
                    format="dd/MM/yyyy"
                    placeholder="Fim"
                    style="flex: 1;"
                    @update:value="onDateChange"
                />
            </div>
        </div>

        <!-- ═════ MINHA PARTE (lente de grupo, face "Minhas finanças") ═════
             O que EU vendi sob o grupo e as entregas que EU fiz — o endpoint
             valida no backend que só o dono vê a própria fatia. Mesmos
             padrões visuais do resto da tela (resumo-total, cards, linhas). -->
        <template v-if="grupoContexto && modo === 'minhas'">
            <n-spin v-if="loadingMinha" style="display: block; margin: 40px auto;" />
            <template v-else-if="minhaParte">
                <n-empty
                    v-if="!minhaParte.produtos.length && !minhaParte.entregas.length"
                    :description="preset === 'all'
                        ? 'Você ainda não tem vendas nem entregas registradas neste grupo.'
                        : 'Nenhuma venda ou entrega sua neste período.'"
                    style="margin-top: 30px;"
                />
                <template v-else>
                    <div class="resumo-total">
                        <span v-if="preset !== 'all'" class="resumo-periodo">no período selecionado</span>
                        <span class="resumo-col">
                            <span class="resumo-cap">Vendido</span>
                            <strong>{{ brl(minhaParte.totais.vendido) }}</strong>
                        </span>
                        <span class="resumo-col resumo-col-center">
                            <span class="resumo-cap">Para o grupo</span>
                            <strong class="val-gasto">{{ brl(minhaParte.totais.grupo) }}</strong>
                        </span>
                        <span class="resumo-col resumo-col-right">
                            <span class="resumo-cap">Meu quinhão</span>
                            <strong class="val-earn">{{ brl(minhaParte.totais.quinhao) }}</strong>
                        </span>
                    </div>
                    <!-- Segunda linha: a economia pessoal do produtor — gastos
                         da produção de origem (contados, mesmo período) e o
                         saldo (quinhão − gastos), como na lente pessoal. -->
                    <div class="resumo-total minha-parte-total2">
                        <span class="resumo-col">
                            <span class="resumo-cap">Gastos</span>
                            <strong class="val-gasto">{{ brl(minhaParte.totais.gastos) }}</strong>
                        </span>
                        <span class="resumo-col resumo-col-right">
                            <span class="resumo-cap">Saldo</span>
                            <strong :class="minhaParte.totais.saldo < 0 ? 'val-gasto' : 'val-earn'">{{ brl(minhaParte.totais.saldo) }}</strong>
                        </span>
                    </div>
                    <div v-if="minhaParte.gastos_sobrepostos" class="minha-producao-sub minha-parte-aviso">
                        Uma mesma produção abastece mais de um produto: o gasto
                        aparece na linha de cada um, mas os totais acima contam
                        cada gasto uma vez.
                    </div>

                    <!-- Uma linha por PRODUTO, no idioma das linhas de espécie
                         da lente pessoal: título, barras (grupo × quinhão),
                         totais com rótulo e as compras discriminadas num
                         "Detalhes" colapsável. -->
                    <div v-if="minhaParte.produtos.length" class="especie-list">
                        <div v-for="p in minhaParte.produtos" :key="p.post_id" class="especie-row">
                            <div class="especie-nome">
                                <div class="especie-titulo">{{ p.titulo }}</div>
                                <div class="especie-sci">{{ p.unidades }} {{ p.unidades === 1 ? 'unidade vendida' : 'unidades vendidas' }}</div>
                            </div>

                            <!-- Fotos do anúncio — mesmo carrossel das linhas
                                 de espécie da lente pessoal. -->
                            <n-carousel
                                v-if="p.imagens?.length"
                                :show-dots="p.imagens.length > 1"
                                :show-arrow="p.imagens.length > 1"
                                :autoplay="false"
                                class="planta-carousel carousel-fit"
                            >
                                <div v-for="(url, i) in p.imagens" :key="i" class="planta-carousel-slide carousel-fit-slide">
                                    <img :src="url" :alt="p.titulo" />
                                </div>
                            </n-carousel>

                            <!-- Barras: a divisão da venda (grupo × quinhão) e
                                 a economia pessoal (gasto × saldo), no idioma
                                 das linhas de espécie — escala pelo maior
                                 valor entre os produtos para comparar a olho. -->
                            <div class="especie-bars minha-parte-bars">
                                <div v-if="p.parte_grupo != null" class="bar-linha">
                                    <span class="bar-rotulo">Grupo</span>
                                    <div class="bar-track"><div class="bar-fill bar-gasto" :style="{ width: pctMinha(p.parte_grupo) + '%' }" /></div>
                                </div>
                                <div v-if="p.quinhao != null" class="bar-linha">
                                    <span class="bar-rotulo">Quinhão</span>
                                    <div class="bar-track"><div class="bar-fill bar-earn" :style="{ width: pctMinha(p.quinhao) + '%' }" /></div>
                                </div>
                                <div class="bar-linha">
                                    <span class="bar-rotulo">Gasto</span>
                                    <div class="bar-track"><div class="bar-fill bar-gasto" :style="{ width: pctMinha(p.gastos_producao) + '%' }" /></div>
                                </div>
                                <div class="bar-linha">
                                    <span class="bar-rotulo">Saldo</span>
                                    <div class="bar-track"><div class="bar-fill" :class="p.saldo < 0 ? 'bar-gasto' : 'bar-earn'" :style="{ width: pctMinha(Math.abs(p.saldo)) + '%', opacity: 0.55 }" /></div>
                                </div>
                            </div>

                            <div class="especie-totais">
                                <span class="totais-col">
                                    <span class="totais-cap">Vendido</span>
                                    <span>{{ brl(p.vendido) }}</span>
                                </span>
                                <span class="totais-col totais-col-center">
                                    <span class="totais-cap">Grupo</span>
                                    <span v-if="p.parte_grupo != null" class="val-gasto">{{ brl(p.parte_grupo) }}</span>
                                    <span v-else>—</span>
                                </span>
                                <span class="totais-col totais-col-right">
                                    <span class="totais-cap">Quinhão</span>
                                    <strong v-if="p.quinhao != null" class="val-earn">{{ brl(p.quinhao) }}</strong>
                                    <span v-else>—</span>
                                </span>
                            </div>
                            <!-- Segunda linha de totais: gastos da produção de
                                 origem (mesmo período do filtro) e o saldo do
                                 produtor — quinhão − gastos. -->
                            <div class="especie-totais">
                                <span class="totais-col">
                                    <span class="totais-cap">Gastos</span>
                                    <span class="val-gasto">{{ brl(p.gastos_producao) }}</span>
                                </span>
                                <span class="totais-col totais-col-right">
                                    <span class="totais-cap">Saldo</span>
                                    <strong :class="p.saldo < 0 ? 'val-gasto' : 'val-earn'">{{ brl(p.saldo) }}</strong>
                                </span>
                            </div>

                            <!-- Compras discriminadas — mesmo gesto do
                                 "Detalhes" das linhas de espécie. -->
                            <n-collapse class="especie-processos-wrap">
                                <n-collapse-item :name="'minha-det-' + p.post_id">
                                    <template #header>
                                        <span class="processos-toggle">
                                            Detalhes ({{ p.compras.length }} {{ p.compras.length === 1 ? 'compra' : 'compras' }})
                                        </span>
                                    </template>
                                    <div v-for="l in p.compras" :key="l.compra_id" class="minha-parte-pedido">
                                        <span class="frete-extrato-info">{{ fmtDate(l.data) }} — Pedido #{{ l.compra_id.slice(0, 8) }} — {{ l.quantidade }}×</span>
                                        <span class="frete-extrato-mov">
                                            <span>vendido</span>
                                            <strong>{{ brl(l.vendido) }}</strong>
                                        </span>
                                        <span v-if="l.parte_grupo != null" class="frete-extrato-mov">
                                            <span>separado para o grupo</span>
                                            <strong class="val-gasto">−{{ brl(l.parte_grupo) }}</strong>
                                        </span>
                                        <span v-if="l.parte_plataforma" class="frete-extrato-mov">
                                            <span>comissão da plataforma</span>
                                            <strong class="val-gasto">−{{ brl(l.parte_plataforma) }}</strong>
                                        </span>
                                        <span v-if="l.quinhao != null" class="frete-extrato-mov">
                                            <span>meu quinhão</span>
                                            <strong class="val-earn">+{{ brl(l.quinhao) }}</strong>
                                        </span>
                                    </div>
                                </n-collapse-item>
                            </n-collapse>
                        </div>
                    </div>

                    <div v-if="minhaParte.entregas.length" class="frete-card">
                        <div class="frete-titulo">🚚 Minhas entregas na cidade</div>
                        <div v-for="e in minhaParte.entregas" :key="e.compra_id" class="frete-linha">
                            <span>
                                {{ e.data ? fmtDate(e.data) : '—' }} — Pedido #{{ e.compra_id.slice(0, 8) }}
                                <em v-if="!e.pago" class="frete-extrato-pendente">a receber</em>
                            </span>
                            <strong :class="e.pago ? 'val-earn' : ''">{{ e.pago ? '+' : '' }}{{ brl(e.valor) }}</strong>
                        </div>
                        <div class="frete-linha frete-saldo">
                            <span>Recebido pelas entregas</span>
                            <strong class="val-earn">{{ brl(minhaParte.totais_entregas.recebido) }}</strong>
                        </div>
                        <div v-if="minhaParte.totais_entregas.a_receber > 0" class="frete-linha">
                            <span>A receber</span>
                            <strong>{{ brl(minhaParte.totais_entregas.a_receber) }}</strong>
                        </div>
                    </div>
                </template>
            </template>
        </template>

        <!-- ═════ Ledger (pessoal, ou a face "Nossas Finanças" do grupo) ═════ -->
        <template v-else>
        <!-- Locked door, explained in place (no financeiro grant under the lens). -->
        <GrupoAcessoPainel v-if="semAcessoFinanceiro" funcionalidade="financeiro" titulo="Nossas Finanças" />
        <n-spin v-else-if="loading" style="display: block; margin: 40px auto;" />

        <template v-else>
            <n-empty
                v-if="!data || (data.por_especie.length === 0 && atividadeCategorias.length === 0)"
                :description="preset === 'all'
                    ? 'Você ainda não registrou nenhum gasto. Abra um plantio, colheita ou processamento e use o botão “+ gasto”, ou registre uma atividade avulsa com o botão “+ Atividade” abaixo.'
                    : 'Nenhum gasto neste período.'"
                style="margin-top: 30px;"
            />

            <template v-else>
                <!--
                  Gasto · saldo · ganho, in that order — the same reading order
                  every espécie/atividade row below uses (.especie-valores), so
                  the header totals and the list scan identically. The saldo
                  takes its colour from its sign, red in the red and green in
                  the black, matching those rows too.
                -->
                <div class="resumo-total">
                    <!--
                      The period qualifier used to be repeated inside each
                      caption ("Gastos (período)"). With three columns that
                      suffix, not the amounts, is what makes them too wide to
                      share a phone row — and saying it three times about one
                      filter was noise anyway. It gets one centred line.
                    -->
                    <span v-if="preset !== 'all'" class="resumo-periodo">no período selecionado</span>
                    <span class="resumo-col">
                        <span class="resumo-cap">Gastos</span>
                        <strong class="val-gasto">{{ brl(data.total_geral) }}</strong>
                    </span>
                    <span class="resumo-col resumo-col-center">
                        <span class="resumo-cap">Saldo</span>
                        <strong :class="saldoTotal < 0 ? 'val-gasto' : 'val-earn'">{{ brl(saldoTotal) }}</strong>
                    </span>
                    <span class="resumo-col resumo-col-right">
                        <span class="resumo-cap">Ganhos</span>
                        <strong class="val-earn">{{ brl(data.total_earned) }}</strong>
                    </span>
                </div>

                <!--
                  Frete — card PRÓPRIO, fora dos totais acima: os totais são
                  de produção e produto; o frete é repasse de custo de envio
                  (o comprador paga, o vendedor gasta no balcão). Recebido =
                  frete cobrado nas vendas (Correios ou entrega na cidade);
                  pago = o que o vendedor informou na baixa da postagem.
                -->
                <div v-if="temFrete && freteResumo" class="frete-card">
                    <div class="frete-titulo">📦 Frete</div>
                    <div v-if="freteResumo.recebido_correios > 0" class="frete-linha">
                        <span>Recebido — Correios</span>
                        <strong class="val-earn">{{ brl(freteResumo.recebido_correios) }}</strong>
                    </div>
                    <div v-if="freteResumo.recebido_local > 0" class="frete-linha">
                        <span>Recebido — entrega na cidade</span>
                        <strong class="val-earn">{{ brl(freteResumo.recebido_local) }}</strong>
                    </div>
                    <div v-if="freteResumo.pago_correios > 0" class="frete-linha">
                        <span>Pago nos Correios (postagem)</span>
                        <strong class="val-gasto">{{ brl(freteResumo.pago_correios) }}</strong>
                    </div>
                    <div v-if="(freteResumo.pago_entregador ?? 0) > 0" class="frete-linha">
                        <span>Pago ao entregador</span>
                        <strong class="val-gasto">{{ brl(freteResumo.pago_entregador!) }}</strong>
                    </div>
                    <div class="frete-linha frete-saldo">
                        <span>Saldo do frete</span>
                        <strong :class="freteSaldo < 0 ? 'val-gasto' : 'val-earn'">{{ brl(freteSaldo) }}</strong>
                    </div>
                    <template v-if="freteExtrato.length">
                        <button class="frete-extrato-toggle" type="button" @click="mostrarExtrato = !mostrarExtrato">
                            {{ mostrarExtrato ? 'esconder extrato' : 'ver extrato' }}
                        </button>
                        <!-- Um bloco por pedido: o recebido e os pagamentos do
                             mesmo frete ficam PAREADOS sob o cabeçalho, em vez
                             de espalhados em linhas soltas. O bloco inteiro
                             abre o modal do pedido. -->
                        <div v-if="mostrarExtrato" class="frete-extrato">
                            <button
                                v-for="g in freteExtratoPedidos" :key="g.compra_id"
                                class="frete-extrato-pedido" type="button"
                                @click="abrirPedidoFrete(g.compra_id)"
                            >
                                <span class="frete-extrato-info">
                                    {{ fmtDate(g.data) }} — <u>Pedido #{{ g.compra_id.slice(0, 8) }}</u> — {{ g.metodo === 'local' ? 'entrega na cidade' : 'Correios' }}
                                </span>
                                <span v-for="m in g.movimentos" :key="`${m.tipo}-${m.metodo}`" class="frete-extrato-mov">
                                    <span>
                                        {{ movimentoLabel(m) }}
                                        <em v-if="m.pendente" class="frete-extrato-pendente">postagem pendente</em>
                                    </span>
                                    <strong :class="m.tipo === 'pago' ? 'val-gasto' : 'val-earn'">
                                        {{ m.tipo === 'pago' ? '−' : '+' }}{{ brl(m.valor) }}
                                    </strong>
                                </span>
                            </button>
                        </div>
                    </template>
                    <div class="frete-nota">
                        O frete não entra nos totais de gastos e ganhos acima —
                        ele é o custo do envio indo e voltando, e vive só neste card.
                    </div>
                </div>

                <!-- Ordenação: campo (saldo/gastos/ganhos) + direção — same
                     row shape as the 7 dias / 30 dias / Tudo presets above. -->
                <div class="ordenar-linha">
                    <n-button
                        v-for="op in ORDENACOES"
                        :key="op.campo"
                        size="small"
                        :type="ordenarPor === op.campo ? 'primary' : 'default'"
                        @click="alternarOrdenacao(op.campo)"
                    >
                        {{ op.rotulo }}<template v-if="ordenarPor === op.campo"> {{ ordemAsc ? '↑' : '↓' }}</template>
                    </n-button>
                </div>

                <!-- Uma lista única, ordenada: espécies/produtos artesanais e
                     atividades avulsas intercalados pelo mesmo critério de
                     ordenação. Cada linha re-entra sua variável original
                     (e / c) via um v-for de um elemento, mantendo o markup
                     interno intacto. -->
                <div class="especie-list">
                    <template v-for="linha in linhasOrdenadas" :key="linha.chave">
                    <div v-for="e in (linha.especie ? [linha.especie] : [])" :key="e.especie_id ?? e.produto_artesanal_id ?? e.produto_row_id ?? 'sem'" class="especie-row">
                        <!-- Nome popular como título, científico como subtítulo abaixo.
                             Produto-artesanal rows carry the product name as título
                             and identify themselves in the subtitle slot. -->
                        <div class="especie-nome">
                            <div class="especie-titulo">{{ e.especie_nome_popular || e.especie_nome || 'outros produtos' }}</div>
                            <div v-if="e.produto_artesanal_id" class="especie-sci">produto artesanal</div>
                            <div v-else-if="e.produto_row_id" class="especie-sci">produto do mercado</div>
                            <div v-else-if="e.especie_nome_popular && e.especie_nome" class="especie-sci">{{ e.especie_nome }}</div>
                        </div>

                        <!-- Fotos do produto artesanal / das plantas da espécie,
                             plus photos on the row's own lançamentos (added via
                             the edit modal) — same carousel as MinhasPlantas. -->
                        <n-carousel
                            v-if="fotosDaLinha(e).length"
                            :show-dots="fotosDaLinha(e).length > 1"
                            :show-arrow="fotosDaLinha(e).length > 1"
                            :autoplay="false"
                            class="planta-carousel carousel-fit"
                        >
                            <div v-for="(url, i) in fotosDaLinha(e)" :key="i" class="planta-carousel-slide carousel-fit-slide">
                                <img :src="url" :alt="e.especie_nome_popular ?? e.especie_nome ?? ''" />
                            </div>
                        </n-carousel>

                        <!-- Barras: gasto (vermelho), ganho (verde) e saldo (cor pelo sinal).
                             Each is labelled on the left, in a fixed-width column so all
                             three tracks begin at the same x — bars that started where
                             their own word ended could not be compared by eye. -->
                        <div class="especie-bars">
                            <div class="bar-linha">
                                <span class="bar-rotulo">Gasto</span>
                                <div class="bar-track"><div class="bar-fill bar-gasto" :style="{ width: pct(e.total) + '%' }" /></div>
                            </div>
                            <div class="bar-linha">
                                <span class="bar-rotulo">Saldo</span>
                                <div class="bar-track"><div class="bar-fill" :class="e.earned - e.total < 0 ? 'bar-gasto' : 'bar-earn'" :style="{ width: pct(Math.abs(e.earned - e.total)) + '%', opacity: 0.55 }" /></div>
                            </div>
                            <div class="bar-linha">
                                <span class="bar-rotulo">Ganho</span>
                                <div class="bar-track"><div class="bar-fill bar-earn" :style="{ width: pct(e.earned) + '%' }" /></div>
                            </div>
                        </div>

                        <!-- Gasto à esquerda (vermelho), saldo no centro, ganho à direita (verde).
                             Each amount is capped by its label, same column shape as the
                             period totals at the top of the view — only Saldo used to be
                             labelled here, which left the two flanking figures relying on
                             colour alone to say which was which. -->
                        <div class="especie-totais">
                            <span class="totais-col">
                                <span class="totais-cap">Gastos</span>
                                <span class="val-gasto">{{ brl(e.total) }}</span>
                            </span>
                            <span class="totais-col totais-col-center especie-saldo">
                                <span class="totais-cap">Saldo</span>
                                <strong :class="e.earned - e.total < 0 ? 'val-gasto' : 'val-earn'">{{ brl(e.earned - e.total) }}</strong>
                            </span>
                            <span class="totais-col totais-col-right">
                                <span class="totais-cap">Ganhos</span>
                                <span class="val-earn">{{ brl(e.earned) }}</span>
                            </span>
                        </div>

                        <!-- Processos (gastos) + vendas (ganhos) + lançamentos manuais —
                             grupo colapsável. Always rendered (even with zero
                             records) so the "+ Gasto"/"+ Ganho" buttons inside
                             stay reachable for every species. -->
                        <n-collapse class="especie-processos-wrap">
                            <n-collapse-item :name="'det-' + (e.especie_id ?? e.produto_artesanal_id ?? e.produto_row_id ?? 'sem')">
                                <template #header>
                                    <span class="processos-toggle">
                                        Detalhes{{ detalheLabel(e) ? ` (${detalheLabel(e)})` : '' }}
                                    </span>
                                </template>
                                <n-collapse v-if="e.processos.length || e.vendas.length || e.atividades?.length" class="especie-processos">
                                    <!-- Drawers de gastos -->
                                    <n-collapse-item
                                        v-for="p in e.processos"
                                        :key="p.tipo + ':' + p.alvo_id"
                                        :name="p.tipo + ':' + p.alvo_id"
                                    >
                                        <template #header>
                                            <div class="proc-header">
                                                <span class="proc-badge" :class="'proc-' + p.tipo">{{ rotuloTipo(p.tipo) }}</span>
                                                <span class="proc-rotulo">{{ p.rotulo }}</span>
                                                <span v-if="p.data" class="proc-data">{{ fmtDate(p.data) }}</span>
                                            </div>
                                        </template>
                                        <template #header-extra>
                                            <strong class="proc-total val-gasto">{{ brl(p.total) }}</strong>
                                        </template>
                                        <div class="proc-itens">
                                            <div v-for="it in p.itens" :key="it.id" class="proc-item">
                                                <div class="proc-item-main">
                                                    <span class="proc-item-nome">{{ it.nome }}</span>
                                                    <div class="proc-item-line">
                                                        <span v-if="it.data_gasto" class="proc-item-data">{{ fmtDate(it.data_gasto) }}</span>
                                                        <span class="proc-item-valor val-gasto">{{ brl(it.valor) }}</span>
                                                    </div>
                                                </div>
                                                <div v-if="it.descricao" class="proc-item-descricao">{{ it.descricao }}</div>
                                                <div v-if="podeGerenciar('financeiro')" class="lancamento-acoes">
                                                    <n-button text size="tiny" class="inline-edit-pencil" title="Editar este gasto" @click="abrirEditarGasto(p, it)">
                                                        <template #icon>
                                                            <n-icon :size="14"><svg viewBox="0 0 24 24"><path fill="#FFC107" d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25z M20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg></n-icon>
                                                        </template>
                                                    </n-button>
                                                    <n-button text size="small" type="error" title="Remover este gasto" @click="abrirConfirmRemoverGasto(p, it)">
                                                        <template #icon>
                                                            <n-icon :size="16"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z"/></svg></n-icon>
                                                        </template>
                                                    </n-button>
                                                </div>
                                            </div>
                                        </div>
                                    </n-collapse-item>

                                    <!-- Drawer de vendas (um por produto vendido) -->
                                    <n-collapse-item
                                        v-for="v in e.vendas"
                                        :key="'venda:' + v.produto_id"
                                        :name="'venda:' + v.produto_id"
                                    >
                                        <template #header>
                                            <div class="proc-header">
                                                <span class="proc-badge proc-venda">vendas</span>
                                                <span class="proc-rotulo">{{ v.titulo }}</span>
                                            </div>
                                        </template>
                                        <template #header-extra>
                                            <strong class="proc-total val-earn">{{ brl(v.receita) }}</strong>
                                        </template>
                                        <div class="proc-itens">
                                            <div class="proc-item">
                                                <div class="venda-line"><span>Unidades vendidas</span><span class="val-earn">{{ v.unidades }}</span></div>
                                                <div class="venda-line"><span>Preço médio</span><span class="val-earn">{{ brl(v.receita / v.unidades) }}</span></div>
                                                <div class="venda-line"><span>Total recebido</span><span class="val-earn">{{ brl(v.receita) }}</span></div>
                                                <!-- As vendas discriminadas, uma linha por
                                                     compra — mesmo idioma da face "minhas"
                                                     da lente de grupo. -->
                                                <div v-if="v.compras?.length" class="venda-compras">
                                                    <div v-for="l in v.compras" :key="l.compra_id" class="venda-line venda-compra-linha">
                                                        <span>{{ fmtDate(l.data) }} — Pedido #{{ l.compra_id.slice(0, 8) }} — {{ l.quantidade }}×</span>
                                                        <span class="val-earn">{{ brl(l.receita) }}</span>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    </n-collapse-item>

                                    <!-- Lançamentos manuais atribuídos a esta espécie —
                                         one drawer each, exactly like the processo/venda
                                         drawers: tag badge + name + date in the header,
                                         value as header-extra, detail body on expand. -->
                                    <n-collapse-item
                                        v-for="a in e.atividades ?? []"
                                        :key="'atv:' + a.id"
                                        :name="'atv:' + a.id"
                                    >
                                        <template #header>
                                            <div class="proc-header">
                                                <span class="proc-badge" :class="a.tipo === 'gasto' ? 'atv-gasto' : 'atv-ganho'">{{ a.processo_rotulo || 'Valor adicionado' }}</span>
                                                <span class="proc-rotulo">{{ a.nome }}</span>
                                                <span v-if="a.data_atividade" class="proc-data">{{ fmtDate(a.data_atividade) }}</span>
                                            </div>
                                        </template>
                                        <template #header-extra>
                                            <strong class="proc-total" :class="a.tipo === 'gasto' ? 'val-gasto' : 'val-earn'">{{ brl(a.valor) }}</strong>
                                        </template>
                                        <div class="proc-itens">
                                            <div class="proc-item">
                                                <div class="proc-item-main">
                                                    <span class="proc-item-nome">adicionado manualmente</span>
                                                    <div class="proc-item-line">
                                                        <span v-if="a.data_atividade" class="proc-item-data">{{ fmtDate(a.data_atividade) }}</span>
                                                        <span class="proc-item-valor" :class="a.tipo === 'gasto' ? 'val-gasto' : 'val-earn'">{{ brl(a.valor) }}</span>
                                                    </div>
                                                </div>
                                                <div v-if="podeGerenciar('financeiro')" class="lancamento-acoes">
                                                    <n-button text size="tiny" class="inline-edit-pencil" title="Editar este lançamento" @click="abrirEditarAtividade(a)">
                                                        <template #icon>
                                                            <n-icon :size="14"><svg viewBox="0 0 24 24"><path fill="#FFC107" d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25z M20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg></n-icon>
                                                        </template>
                                                    </n-button>
                                                    <n-button text size="small" type="error" title="Remover este lançamento" @click="abrirConfirmRemover(a.id)">
                                                        <template #icon>
                                                            <n-icon :size="16"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z"/></svg></n-icon>
                                                        </template>
                                                    </n-button>
                                                </div>
                                            </div>
                                        </div>
                                    </n-collapse-item>
                                </n-collapse>

                                <!-- Add a manual gasto (red) or ganho (green) to this
                                     species or produto artesanal -->
                                <div v-if="e.especie_id || e.produto_artesanal_id" class="atv-add-row">
                                    <n-button size="small" type="error" secondary @click="abrirLancamentoGrupo(e, 'gasto')">
                                        + Gasto
                                    </n-button>
                                    <n-button size="small" secondary color="#63e2b7" @click="abrirLancamentoGrupo(e, 'ganho')">
                                        + Ganho
                                    </n-button>
                                </div>
                            </n-collapse-item>
                        </n-collapse>
                    </div>

                    <!--
                      Atividades avulsas ("+ Atividade") — grouped by category
                      (the atividade name). Same card as a species row; now
                      interleaved in the same ordered list.
                    -->
                    <div v-for="c in (linha.atividade ? [linha.atividade] : [])" :key="'atv-' + c.nome" class="especie-row">
                        <div class="especie-nome">
                            <div class="categoria-titulo-row">
                                <div class="especie-titulo">{{ c.nome }}</div>
                                <span class="categoria-acoes">
                                    <n-button text size="tiny" class="inline-edit-pencil" title="Renomear atividade" @click="abrirRenomearCategoria(c)">
                                        <template #icon>
                                            <n-icon :size="14"><svg viewBox="0 0 24 24"><path fill="#FFC107" d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25z M20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg></n-icon>
                                        </template>
                                    </n-button>
                                    <n-button text size="small" type="error" title="Excluir atividade" @click="abrirConfirmRemoverCategoria(c)">
                                        <template #icon>
                                            <n-icon :size="16"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z"/></svg></n-icon>
                                        </template>
                                    </n-button>
                                </span>
                            </div>
                            <div class="especie-sci">atividade avulsa</div>
                        </div>

                        <!-- Fotos da atividade — same carousel as the species cards. -->
                        <n-carousel
                            v-if="c.imagens.length"
                            :show-dots="c.imagens.length > 1"
                            :show-arrow="c.imagens.length > 1"
                            :autoplay="false"
                            class="planta-carousel carousel-fit"
                        >
                            <div v-for="(url, i) in c.imagens" :key="i" class="planta-carousel-slide carousel-fit-slide">
                                <img :src="url" :alt="c.nome" />
                            </div>
                        </n-carousel>

                        <!-- Same labelled, left-aligned bars as the espécie rows above. -->
                        <div class="especie-bars">
                            <div class="bar-linha">
                                <span class="bar-rotulo">Gasto</span>
                                <div class="bar-track"><div class="bar-fill bar-gasto" :style="{ width: pct(c.gasto) + '%' }" /></div>
                            </div>
                            <div class="bar-linha">
                                <span class="bar-rotulo">Saldo</span>
                                <div class="bar-track"><div class="bar-fill" :class="c.ganho - c.gasto < 0 ? 'bar-gasto' : 'bar-earn'" :style="{ width: pct(Math.abs(c.ganho - c.gasto)) + '%', opacity: 0.55 }" /></div>
                            </div>
                            <div class="bar-linha">
                                <span class="bar-rotulo">Ganho</span>
                                <div class="bar-track"><div class="bar-fill bar-earn" :style="{ width: pct(c.ganho) + '%' }" /></div>
                            </div>
                        </div>

                        <!-- Same capped three-column shape as the espécie rows above. -->
                        <div class="especie-totais">
                            <span class="totais-col">
                                <span class="totais-cap">Gastos</span>
                                <span class="val-gasto">{{ brl(c.gasto) }}</span>
                            </span>
                            <span class="totais-col totais-col-center especie-saldo">
                                <span class="totais-cap">Saldo</span>
                                <strong :class="c.ganho - c.gasto < 0 ? 'val-gasto' : 'val-earn'">{{ brl(c.ganho - c.gasto) }}</strong>
                            </span>
                            <span class="totais-col totais-col-right">
                                <span class="totais-cap">Ganhos</span>
                                <span class="val-earn">{{ brl(c.ganho) }}</span>
                            </span>
                        </div>

                        <n-collapse class="especie-processos-wrap">
                            <n-collapse-item :name="'atv-det-' + c.nome">
                                <template #header>
                                    <span class="processos-toggle">
                                        Detalhes{{ c.entries.length ? ` (${c.entries.length} ${c.entries.length === 1 ? 'lançamento' : 'lançamentos'})` : '' }}
                                    </span>
                                </template>
                                <n-collapse class="especie-processos">
                                    <n-collapse-item
                                        v-for="a in c.entries"
                                        :key="'atv:' + a.id"
                                        :name="'atv:' + a.id"
                                    >
                                        <template #header>
                                            <div class="proc-header">
                                                <span class="proc-badge" :class="a.tipo === 'gasto' ? 'atv-gasto' : 'atv-ganho'">{{ a.processo_rotulo || 'Valor adicionado' }}</span>
                                                <span class="proc-rotulo">{{ a.nome }}</span>
                                                <span v-if="a.data_atividade" class="proc-data">{{ fmtDate(a.data_atividade) }}</span>
                                            </div>
                                        </template>
                                        <template #header-extra>
                                            <strong class="proc-total" :class="a.tipo === 'gasto' ? 'val-gasto' : 'val-earn'">{{ brl(a.valor) }}</strong>
                                        </template>
                                        <div class="proc-itens">
                                            <div class="proc-item">
                                                <div class="proc-item-main">
                                                    <span class="proc-item-nome">adicionado manualmente</span>
                                                    <div class="proc-item-line">
                                                        <span v-if="a.data_atividade" class="proc-item-data">{{ fmtDate(a.data_atividade) }}</span>
                                                        <span class="proc-item-valor" :class="a.tipo === 'gasto' ? 'val-gasto' : 'val-earn'">{{ brl(a.valor) }}</span>
                                                    </div>
                                                </div>
                                                <div v-if="podeGerenciar('financeiro')" class="lancamento-acoes">
                                                    <n-button text size="tiny" class="inline-edit-pencil" title="Editar este lançamento" @click="abrirEditarAtividade(a)">
                                                        <template #icon>
                                                            <n-icon :size="14"><svg viewBox="0 0 24 24"><path fill="#FFC107" d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25z M20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg></n-icon>
                                                        </template>
                                                    </n-button>
                                                    <n-button text size="small" type="error" title="Remover este lançamento" @click="abrirConfirmRemover(a.id)">
                                                        <template #icon>
                                                            <n-icon :size="16"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z"/></svg></n-icon>
                                                        </template>
                                                    </n-button>
                                                </div>
                                            </div>
                                        </div>
                                    </n-collapse-item>
                                </n-collapse>

                                <!-- Add a manual gasto (red) or ganho (green) to this category -->
                                <div class="atv-add-row">
                                    <n-button size="small" type="error" secondary @click="abrirLancamentoCategoria(c, 'gasto')">
                                        + Gasto
                                    </n-button>
                                    <n-button size="small" secondary color="#63e2b7" @click="abrirLancamentoCategoria(c, 'ganho')">
                                        + Ganho
                                    </n-button>
                                </div>
                            </n-collapse-item>
                        </n-collapse>
                    </div>
                    </template>
                </div>
            </template>

            <!-- "+ Atividade" — always available at the bottom of the screen,
                 even before any finance data exists. Creates just the atividade
                 (category); gastos/ganhos are added from the row's drawer.
                 Under a grupo lens it needs `financeiro / gerenciar` — a
                 visualizar-only member reads the ledger, never a button that
                 403s. Same rule as the edit/remove pencils on each row. -->
            <div v-if="podeGerenciar('financeiro')" class="atividade-add">
                <n-button type="primary" style="width: max-content; display: block; margin: 0 auto;" @click="abrirNovaAtividade">
                    <n-icon :size="18" style="vertical-align: middle; margin-right: 6px;"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M21 18v1c0 1.1-.9 2-2 2H5c-1.11 0-2-.9-2-2V5c0-1.1.89-2 2-2h14c1.1 0 2 .9 2 2v1h-9c-1.11 0-2 .9-2 2v8c0 1.1.89 2 2 2h9zm-9-2h10V8H12v8zm4-2.5c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5z"/></svg></n-icon><span style="font-weight: bold;">+ Atividade</span>
                </n-button>
            </div>

            <!-- Trash: recover soft-deleted gastos e lançamentos. -->
            <div v-if="podeGerenciar('financeiro')" class="excluidos-link">
                <n-button text size="small" @click="abrirExcluidos">
                    <n-icon :size="14" style="margin-right: 4px;"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z"/></svg></n-icon>
                    ver excluídos
                </n-button>
            </div>
        </template>
        </template>

        <!-- Menu inferior (só na lente de grupo) — alterna entre o ledger do
             grupo e a parte do próprio membro, mesmo idioma do RepassesGrupo. -->
        <Teleport v-if="grupoContexto" to="#app-bottom-slot">
            <div class="bottom-action-bar" :class="{ 'lens-grupo': !!grupoContexto }">
                <!-- Door visible for every member; without financeiro the group
                     face shows the locked-door panel in place. -->
                <button class="bottom-action-btn" :class="{ active: modo === 'grupo' }" @click="setModo('grupo')">
                    <n-icon :size="20">
                        <svg viewBox="0 0 24 24"><path fill="currentColor" d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5s-3 1.34-3 3 1.34 3 3 3Zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5 5 6.34 5 8s1.34 3 3 3Zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5Zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5Z"/></svg>
                    </n-icon>
                    <span>Nossas finanças</span>
                </button>
                <button class="bottom-action-btn" :class="{ active: modo === 'minhas' }" @click="setModo('minhas')">
                    <n-icon :size="20">
                        <svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4Zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4Z"/></svg>
                    </n-icon>
                    <span>Minhas finanças</span>
                </button>
            </div>
        </Teleport>

        <!-- Modal: create a new atividade (name only). The backend only stores
             individual lançamentos, so the empty category lives client-side
             until its first "+ Gasto"/"+ Ganho" is saved from the drawer. -->
        <!-- Modal: visão financeira de um pedido do extrato de frete. Sem
             comprador/endereço/conversa de propósito — acesso a finanças não
             é acesso operacional (esse vive em Entregas/Vendas). -->
        <n-modal
            v-model:show="showPedidoFrete"
            preset="card"
            :title="pedidoFrete ? `Pedido #${pedidoFrete.compra_id.slice(0, 8)}` : 'Pedido'"
            style="width: 92vw; max-width: 420px;"
        >
            <div v-if="pedidoFrete" class="pedido-frete">
                <div class="pedido-frete-meta">
                    <span>{{ fmtDate(pedidoFrete.data) }}</span>
                    <span>{{ pedidoFrete.metodo === 'local' ? 'entrega na cidade' : 'Correios' }}</span>
                    <span class="pedido-frete-status">{{ statusPedidoLabel(pedidoFrete) }}</span>
                </div>
                <div class="pedido-frete-itens">
                    <div v-for="(item, i) in pedidoFrete.itens" :key="i" class="frete-linha">
                        <span>{{ item.quantidade }}× {{ item.titulo }}</span>
                        <strong>{{ brl(item.quantidade * item.valor_unitario) }}</strong>
                    </div>
                    <div class="frete-linha pedido-frete-total">
                        <span>Total do pedido</span>
                        <strong>{{ brl(pedidoFrete.total) }}</strong>
                    </div>
                </div>
                <div class="pedido-frete-frete">
                    <div v-if="pedidoFrete.frete_recebido > 0" class="frete-linha">
                        <span>Frete recebido</span>
                        <strong class="val-earn">+{{ brl(pedidoFrete.frete_recebido) }}</strong>
                    </div>
                    <div v-if="pedidoFrete.frete_pago != null" class="frete-linha">
                        <span>Pago nos Correios (postagem)</span>
                        <strong class="val-gasto">−{{ brl(pedidoFrete.frete_pago) }}</strong>
                    </div>
                    <div v-else-if="pedidoFrete.metodo === 'correios'" class="frete-linha">
                        <span>Pago nos Correios (postagem)</span>
                        <em class="frete-extrato-pendente">postagem pendente</em>
                    </div>
                    <!-- Sem linha "pendente" para o entregador: a ausência de
                         repasse pode significar que o próprio vendedor entregou,
                         não que há pagamento devido. O nome vem do resumo (só
                         existe na lente de grupo) — nome público, nunca a
                         chave Pix do repasse. -->
                    <div v-if="pedidoFrete.frete_pago_entregador != null" class="frete-linha">
                        <span>
                            Pago ao entregador<template v-if="pedidoFrete.entregador">
                                (<a
                                    v-if="pedidoFrete.entregador.username_slug"
                                    class="frete-entregador-link"
                                    :href="`/u/${pedidoFrete.entregador.username_slug}`"
                                    @click.prevent="irPerfilEntregador"
                                >{{ pedidoFrete.entregador.nome ?? pedidoFrete.entregador.username_slug }}</a><template v-else>{{ pedidoFrete.entregador.nome }}</template>)
                            </template>
                        </span>
                        <strong class="val-gasto">−{{ brl(pedidoFrete.frete_pago_entregador) }}</strong>
                    </div>
                    <div class="frete-linha frete-saldo">
                        <span>Saldo do frete deste pedido</span>
                        <strong :class="pedidoFreteSaldo < 0 ? 'val-gasto' : 'val-earn'">{{ brl(pedidoFreteSaldo) }}</strong>
                    </div>
                </div>
            </div>
        </n-modal>

        <n-modal
            v-model:show="showNovaAtividade"
            preset="card"
            title="Nova atividade"
            style="width: 92vw; max-width: 420px;"
        >
            <div class="atividade-form">
                <!-- Photos first — same shape as Mercado's anúncio modal. The
                     files upload immediately; their imagem_ids ride along when
                     the category's first lançamento persists it. -->
                <n-carousel
                    v-if="novaAtividadeFotos.length > 0"
                    :show-dots="novaAtividadeFotos.length > 1"
                    :show-arrow="novaAtividadeFotos.length > 1"
                    :autoplay="false"
                    class="novo-foto-carousel carousel-fit"
                >
                    <div v-for="(f, i) in novaAtividadeFotos" :key="f.id" class="novo-foto-slide carousel-fit-slide">
                        <img :src="f.url" alt="Pré-visualização" />
                        <button class="novo-foto-remove" type="button" title="Remover foto" :disabled="novaAtividadeEnviandoFoto" @click="removerFotoNovaAtividade(i)">×</button>
                    </div>
                </n-carousel>
                <div style="display: flex; justify-content: center;">
                    <label class="foto-add-atividade">
                        <input type="file" accept="image/*" multiple hidden :disabled="novaAtividadeEnviandoFoto" @change="onFotoNovaAtividade" />
                        <span>{{ novaAtividadeEnviandoFoto ? '…' : '+ foto' }}</span>
                    </label>
                </div>

                <n-input
                    v-model:value="novaAtividadeNome"
                    placeholder="Nome da atividade (ex.: feira, insumos, transporte)"
                    maxlength="255"
                    @keyup.enter="criarAtividade"
                />
                <n-space justify="end">
                    <n-button @click="showNovaAtividade = false">Cancelar</n-button>
                    <n-button type="primary" :disabled="!novaAtividadeNome?.trim()" @click="criarAtividade">Criar</n-button>
                </n-space>
            </div>
        </n-modal>

        <!-- Modal: edit a manual lançamento (gasto ou ganho). -->
        <n-modal
            v-model:show="showAtividadeModal"
            preset="card"
            title="Editar lançamento"
            style="width: 92vw; max-width: 420px;"
        >
            <div class="atividade-form">
                <!-- Fotos do lançamento — add/remove operate immediately on the
                     persisted row (same convention as MinhasPlantas edits). -->
                <n-carousel
                    v-if="atividadeForm.fotos.length > 0"
                    :show-dots="atividadeForm.fotos.length > 1"
                    :show-arrow="atividadeForm.fotos.length > 1"
                    :autoplay="false"
                    class="novo-foto-carousel carousel-fit"
                >
                    <div v-for="(f, i) in atividadeForm.fotos" :key="f.id" class="novo-foto-slide carousel-fit-slide">
                        <img :src="f.url" alt="" />
                        <button class="novo-foto-remove" type="button" title="Remover foto" :disabled="atividadeFotoOcupada" @click="removerFotoEdicao(i)">×</button>
                    </div>
                </n-carousel>
                <div style="display: flex; justify-content: center;">
                    <label class="foto-add-atividade">
                        <input type="file" accept="image/*" multiple hidden :disabled="atividadeFotoOcupada" @change="onFotoEdicao" />
                        <span>{{ atividadeFotoOcupada ? '…' : '+ foto' }}</span>
                    </label>
                </div>

                <n-radio-group v-model:value="atividadeForm.tipo" style="align-self: center;">
                    <n-radio-button value="gasto">Gasto</n-radio-button>
                    <n-radio-button value="ganho">Ganho</n-radio-button>
                </n-radio-group>
                <n-input
                    v-model:value="atividadeForm.nome"
                    :placeholder="atividadeForm.tipo === 'gasto' ? 'Nome (ex.: adubo, ferramenta)' : 'Nome (ex.: venda direta)'"
                    maxlength="255"
                />
                <n-input-number
                    v-model:value="atividadeForm.valor"
                    :min="0.01"
                    :precision="2"
                    placeholder="Valor"
                    style="width: 100%;"
                >
                    <template #prefix>R$</template>
                </n-input-number>
                <n-date-picker
                    v-model:value="atividadeForm.data"
                    type="date"
                    format="dd/MM/yyyy"
                    input-readonly
                    clearable
                    placeholder="Data"
                    style="width: 100%;"
                />
                <n-space justify="end">
                    <n-button :disabled="salvandoAtividade" @click="showAtividadeModal = false">Cancelar</n-button>
                    <n-button
                        type="primary"
                        :loading="salvandoAtividade"
                        :disabled="!atividadeForm.nome?.trim() || !atividadeForm.valor"
                        @click="salvarAtividade"
                    >
                        Salvar
                    </n-button>
                </n-space>
            </div>
        </n-modal>

        <!-- Modal: novo GASTO — vincula (opcionalmente) a um processo real
             (linha de espécie/produto) ou a um "processamento" da atividade
             avulsa (rótulo livre), com título e data próprios. -->
        <n-modal
            v-model:show="showNovoGasto"
            preset="card"
            :title="lancAlvoNome ? `Novo gasto — ${lancAlvoNome}` : 'Novo gasto'"
            style="width: 92vw; max-width: 420px;"
        >
            <div class="atividade-form">
                <n-select
                    v-model:value="lancForm.alvo"
                    filterable
                    tag
                    clearable
                    :options="alvoOptions"
                    :loading="alvosLoading"
                    :placeholder="lancForm.contexto === 'grupo'
                        ? 'Plantio/colheita/processamento (escolha ou digite um novo)'
                        : 'Processamento (escolha ou digite um novo)'"
                />
                <n-input
                    v-model:value="lancForm.titulo"
                    placeholder="Título do gasto (ex.: adubo, ferramenta, frete)"
                    maxlength="255"
                />
                <n-input-number
                    v-model:value="lancForm.valor"
                    :min="0.01"
                    :precision="2"
                    placeholder="Valor"
                    style="width: 100%;"
                >
                    <template #prefix>R$</template>
                </n-input-number>
                <n-date-picker
                    v-model:value="lancForm.data"
                    type="date"
                    format="dd/MM/yyyy"
                    input-readonly
                    clearable
                    placeholder="Data"
                    style="width: 100%;"
                />
                <n-space justify="end">
                    <n-button :disabled="salvandoLanc" @click="showNovoGasto = false">Cancelar</n-button>
                    <n-button
                        type="error"
                        :loading="salvandoLanc"
                        :disabled="!lancForm.titulo?.trim() || !lancForm.valor"
                        @click="salvarLancamento"
                    >
                        Adicionar gasto
                    </n-button>
                </n-space>
            </div>
        </n-modal>

        <!-- Modal: novo GANHO — mesma estrutura do Novo gasto, lado verde. -->
        <n-modal
            v-model:show="showNovoGanho"
            preset="card"
            :title="lancAlvoNome ? `Novo ganho — ${lancAlvoNome}` : 'Novo ganho'"
            style="width: 92vw; max-width: 420px;"
        >
            <div class="atividade-form">
                <n-select
                    v-model:value="lancForm.alvo"
                    filterable
                    tag
                    clearable
                    :options="alvoOptions"
                    :loading="alvosLoading"
                    :placeholder="lancForm.contexto === 'grupo'
                        ? 'Plantio/colheita/processamento (escolha ou digite um novo)'
                        : 'Processamento (escolha ou digite um novo)'"
                />
                <n-input
                    v-model:value="lancForm.titulo"
                    placeholder="Título do ganho (ex.: venda direta, encomenda)"
                    maxlength="255"
                />
                <n-input-number
                    v-model:value="lancForm.valor"
                    :min="0.01"
                    :precision="2"
                    placeholder="Valor"
                    style="width: 100%;"
                >
                    <template #prefix>R$</template>
                </n-input-number>
                <n-date-picker
                    v-model:value="lancForm.data"
                    type="date"
                    format="dd/MM/yyyy"
                    input-readonly
                    clearable
                    placeholder="Data"
                    style="width: 100%;"
                />
                <n-space justify="end">
                    <n-button :disabled="salvandoLanc" @click="showNovoGanho = false">Cancelar</n-button>
                    <n-button
                        type="primary"
                        :loading="salvandoLanc"
                        :disabled="!lancForm.titulo?.trim() || !lancForm.valor"
                        @click="salvarLancamento"
                    >
                        Adicionar ganho
                    </n-button>
                </n-space>
            </div>
        </n-modal>

        <!-- Modal: edit a processo gasto item (from a processo drawer). -->
        <n-modal
            v-model:show="showGastoModal"
            preset="card"
            title="Editar gasto"
            style="width: 92vw; max-width: 420px;"
        >
            <div class="atividade-form">
                <n-input
                    v-model:value="gastoForm.nome"
                    placeholder="Em que foi gasto (ex.: sementes, adubo, frete)"
                    maxlength="255"
                />
                <n-input-number
                    v-model:value="gastoForm.valor"
                    :min="0.01"
                    :precision="2"
                    placeholder="Valor"
                    style="width: 100%;"
                >
                    <template #prefix>R$</template>
                </n-input-number>
                <n-date-picker
                    v-model:value="gastoForm.data"
                    type="date"
                    format="dd/MM/yyyy"
                    input-readonly
                    clearable
                    placeholder="Data"
                    style="width: 100%;"
                />
                <n-input
                    v-model:value="gastoForm.descricao"
                    type="textarea"
                    placeholder="Detalhes (opcional)"
                    :autosize="{ minRows: 2, maxRows: 4 }"
                    maxlength="2000"
                />
                <n-space justify="end">
                    <n-button :disabled="salvandoGasto" @click="showGastoModal = false">Cancelar</n-button>
                    <n-button
                        type="primary"
                        :loading="salvandoGasto"
                        :disabled="!gastoForm.nome?.trim() || !gastoForm.valor"
                        @click="salvarGasto"
                    >
                        Salvar
                    </n-button>
                </n-space>
            </div>
        </n-modal>

        <!-- Modal: edit an atividade avulsa — its name (which renames every
             lançamento in it) and its photos. -->
        <n-modal
            v-model:show="showRenomearCategoria"
            preset="card"
            title="Editar atividade"
            style="width: 92vw; max-width: 420px;"
        >
            <div class="atividade-form">
                <!-- Fotos — same block as the "+ Atividade" modal. Adds attach
                     to the category's most recent lançamento right away (or to
                     the pending set while the category has none). -->
                <n-carousel
                    v-if="renomearFotos.length > 0"
                    :show-dots="renomearFotos.length > 1"
                    :show-arrow="renomearFotos.length > 1"
                    :autoplay="false"
                    class="novo-foto-carousel carousel-fit"
                >
                    <div v-for="(f, i) in renomearFotos" :key="f.id" class="novo-foto-slide carousel-fit-slide">
                        <img :src="f.url" alt="" />
                        <button class="novo-foto-remove" type="button" title="Remover foto" :disabled="renomearFotoOcupada" @click="removerFotoRenomear(i)">×</button>
                    </div>
                </n-carousel>
                <div style="display: flex; justify-content: center;">
                    <label class="foto-add-atividade">
                        <input type="file" accept="image/*" multiple hidden :disabled="renomearFotoOcupada" @change="onFotoRenomear" />
                        <span>{{ renomearFotoOcupada ? '…' : '+ foto' }}</span>
                    </label>
                </div>

                <n-input
                    v-model:value="renomearForm.nome"
                    maxlength="255"
                    @keyup.enter="salvarRenomearCategoria"
                />
                <n-space justify="end">
                    <n-button :disabled="renomeando" @click="showRenomearCategoria = false">Cancelar</n-button>
                    <n-button type="primary" :loading="renomeando" :disabled="!renomearForm.nome?.trim()" @click="salvarRenomearCategoria">Salvar</n-button>
                </n-space>
            </div>
        </n-modal>

        <!-- Modal: excluídos (trash) — restore soft-deleted entries. -->
        <n-modal
            v-model:show="showExcluidos"
            preset="card"
            title="Lançamentos excluídos"
            style="width: 92vw; max-width: 480px;"
        >
            <n-spin v-if="loadingExcluidos" style="display: block; margin: 20px auto;" />
            <template v-else-if="excluidos">
                <n-empty
                    v-if="!excluidos.gastos.length && !excluidos.atividades.length"
                    description="Nenhum lançamento excluído."
                />
                <div v-else class="excluidos-list">
                    <div v-for="g in excluidos.gastos" :key="'exg:' + g.id" class="excluido-item">
                        <div class="excluido-info">
                            <span class="proc-badge" :class="g.alvo_tipo ? 'proc-' + g.alvo_tipo : ''">{{ g.alvo_tipo ? rotuloTipo(g.alvo_tipo) : 'Gasto' }}</span>
                            <span class="excluido-nome">{{ g.nome }}</span>
                            <span class="excluido-meta">
                                <span class="val-gasto">{{ brl(g.valor) }}</span>
                                <span v-if="g.deleted_at" class="proc-data">excluído em {{ fmtDate(g.deleted_at) }}</span>
                            </span>
                        </div>
                        <n-button size="tiny" type="primary" tertiary :loading="restaurandoId === g.id" @click="restaurar('gasto', g.id)">
                            Recuperar
                        </n-button>
                    </div>
                    <div v-for="a in excluidos.atividades" :key="'exa:' + a.id" class="excluido-item">
                        <div class="excluido-info">
                            <span class="proc-badge" :class="a.tipo === 'gasto' ? 'atv-gasto' : 'atv-ganho'">{{ a.tipo === 'gasto' ? 'Gasto' : 'Ganho' }}</span>
                            <span class="excluido-nome">{{ a.nome }}</span>
                            <span class="excluido-meta">
                                <span :class="a.tipo === 'gasto' ? 'val-gasto' : 'val-earn'">{{ brl(a.valor) }}</span>
                                <span v-if="a.deleted_at" class="proc-data">excluído em {{ fmtDate(a.deleted_at) }}</span>
                            </span>
                        </div>
                        <n-button size="tiny" type="primary" tertiary :loading="restaurandoId === a.id" @click="restaurar('atividade', a.id)">
                            Recuperar
                        </n-button>
                    </div>
                </div>
            </template>
        </n-modal>

        <!--
          Confirmação de remoção — an n-modal (centered in the viewport both
          ways) instead of an n-popconfirm anchored to the ✕ trigger. Wired to
          useBackButtonClose so the mobile/system Back button closes it instead
          of navigating off the page.
        -->
        <n-modal
            v-model:show="showConfirmRemover"
            preset="dialog"
            type="warning"
            :title="removerAlvo?.kind === 'categoria' ? 'Excluir atividade' : 'Remover lançamento'"
            :content="removerTexto"
            positive-text="Remover"
            negative-text="Cancelar"
            :positive-button-props="{ type: 'error', loading: removendoAtividade }"
            @positive-click="confirmarRemover"
        />
    </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useMessage } from 'naive-ui'
import { api, getDeviceInfo } from '../utils/api'
import { useAuthStore } from '../stores/AuthStore'
import ENDERECO_DE_REDE_DA_API from '../environment/environment'
import { grupoContexto } from '../stores/GrupoContexto'
import { acessoDe, podeGerenciar, podeVer, permissoesProntas } from '../stores/GrupoPermissoes'
import AcessoTag from './AcessoTag.vue'
import GrupoAcessoPainel from './GrupoAcessoPainel.vue'
import TituloSticky from './TituloSticky.vue'
import { useBackButtonClose } from '../utils/backButtonClose'

interface GastoItem { id: string; nome: string; valor: number; descricao: string | null; data_gasto: string | null }
interface PorProcesso {
    tipo: 'plantio' | 'colheita' | 'processamento' | 'planta'
    alvo_id: string
    especie_id: string | null
    especie_nome: string | null
    data: string | null
    rotulo: string
    total: number
    itens: GastoItem[]
}
interface VendaCompraLinha { compra_id: string; data: string; quantidade: number; receita: number }
interface VendaItem { produto_id: string; titulo: string; unidades: number; receita: number; compras?: VendaCompraLinha[] }
interface PorEspecie {
    especie_id: string | null
    especie_nome: string | null
    especie_nome_popular: string | null
    /** Set when this row is a produto artesanal (renders exactly like a species). */
    produto_artesanal_id: string | null
    /** Set when this row is a produto vendido sem vínculo de espécie/PA — one
     *  row per anúncio instead of the old "outros produtos" lump. */
    produto_row_id?: string | null
    /** Row thumbnail: the produto's photo, or a planta of the species. */
    imagem_url?: string | null
    /** Row photos (produto's, or across the viewer's plantas of the species). */
    imagens?: string[]
    total: number
    count: number
    earned: number
    processos: PorProcesso[]
    vendas: VendaItem[]
    /** Manual lançamentos attributed to this species (added from its drawer). */
    atividades: AtividadeManual[]
}
interface AtividadeManual {
    id: string
    tipo: 'gasto' | 'ganho'
    /** The lançamento's own title. Legacy rows double it as the category. */
    nome: string
    /** Atividade avulsa this entry belongs to (null → group by nome). */
    categoria: string | null
    /** Sub-group label: stored free text or derived from a linked processo. */
    processo_rotulo: string | null
    /** Photos on this entry ({link id, url}) — cards aggregate the urls;
     *  the edit modal removes by link id. */
    imagens?: { id: string; url: string }[]
    processo_data: string | null
    valor: number
    data_atividade: string | null
}
/** Frete das vendas — card próprio, FORA de total_geral/total_earned (os
 *  totais são de produção e produto; frete é repasse de custo de envio). */
interface FreteMovimento { compra_id: string; data: string; metodo: string; tipo: 'recebido' | 'pago'; valor: number; pendente: boolean }
/** Resumo financeiro do pedido para o modal do extrato — sem comprador nem
 *  endereço: acesso a finanças não é acesso operacional. */
interface FretePedidoItem { titulo: string; quantidade: number; valor_unitario: number }
interface FreteEntregador { nome: string | null; username_slug: string | null }
interface FretePedido { compra_id: string; data: string; status: string; metodo: string; total: number; frete_recebido: number; frete_pago: number | null; frete_pago_entregador?: number | null; entregador?: FreteEntregador | null; itens: FretePedidoItem[] }
interface ResumoFrete { recebido_correios: number; recebido_local: number; pago_correios: number; pago_entregador?: number; extrato?: FreteMovimento[]; pedidos?: FretePedido[] }
interface Resumo { total_geral: number; total_earned: number; frete?: ResumoFrete | null; from: string | null; to: string | null; por_especie: PorEspecie[]; atividades: AtividadeManual[] }

const message = useMessage()
const router = useRouter()
const loading = ref(true)
const data = ref<Resumo | null>(null)
const atividades = computed(() => data.value?.atividades ?? [])

// Headline saldo for the selected period — ganhos minus gastos, the same
// formula each row uses (`e.earned - e.total`). Backend sends the two totals
// separately, so it is derived here rather than fetched.
const saldoTotal = computed(() => (data.value?.total_earned ?? 0) - (data.value?.total_geral ?? 0))
// Card de Frete — só aparece quando houve movimento de frete no período.
const freteResumo = computed(() => data.value?.frete ?? null)
const temFrete = computed(() => {
  const f = freteResumo.value
  return !!f && (f.recebido_correios > 0 || f.recebido_local > 0 || f.pago_correios > 0 || (f.pago_entregador ?? 0) > 0)
})
// Saldo do frete (recebido − pago): negativo = o vendedor está cobrando
// menos frete do que paga no balcão / ao entregador. É esse número que torna
// o card acionável.
const freteSaldo = computed(() => {
  const f = freteResumo.value
  if (!f) return 0
  return Math.round((f.recebido_correios + f.recebido_local - f.pago_correios - (f.pago_entregador ?? 0)) * 100) / 100
})
// Extrato do frete — fechado por padrão para manter o card quieto; abre sob
// demanda para o vendedor conferir de quais pedidos o saldo veio.
const mostrarExtrato = ref(false)
const freteExtrato = computed(() => freteResumo.value?.extrato ?? [])
// Extrato agrupado por pedido: o frete recebido e os pagamentos correspondentes
// (postagem, entregador) pareados num bloco só. A ordem dos pedidos segue a do
// extrato (mais recente primeiro); o método do cabeçalho vem do resumo do
// pedido, porque um grupo pode não ter linha de recebido (frete grátis com
// custo de postagem, por exemplo).
interface FreteExtratoPedido { compra_id: string; data: string; metodo: string; movimentos: FreteMovimento[] }
const freteExtratoPedidos = computed<FreteExtratoPedido[]>(() => {
  const grupos: FreteExtratoPedido[] = []
  const porId = new Map<string, FreteExtratoPedido>()
  const pedidos = freteResumo.value?.pedidos ?? []
  for (const m of freteExtrato.value) {
    let g = porId.get(m.compra_id)
    if (!g) {
      const metodo = pedidos.find((p) => p.compra_id === m.compra_id)?.metodo ?? m.metodo
      g = { compra_id: m.compra_id, data: m.data, metodo, movimentos: [] }
      porId.set(m.compra_id, g)
      grupos.push(g)
    }
    g.movimentos.push(m)
  }
  return grupos
})
function movimentoLabel(m: FreteMovimento): string {
  if (m.tipo === 'recebido') return 'recebido'
  return m.metodo === 'entregador' ? 'pago ao entregador' : 'pago na postagem'
}
// Modal do pedido — a visão FINANCEIRA da venda (itens, total, frete), servida
// pelo próprio resumo e portanto já dentro da lente de finanças. A visão
// operacional (endereço, rastreio, conversa) fica em Entregas/Vendas.
const showPedidoFrete = ref(false)
const pedidoFrete = ref<FretePedido | null>(null)
useBackButtonClose(showPedidoFrete)
function abrirPedidoFrete(compraId: string) {
  const p = (freteResumo.value?.pedidos ?? []).find((x) => x.compra_id === compraId)
  if (!p) return
  pedidoFrete.value = p
  showPedidoFrete.value = true
}
const pedidoFreteSaldo = computed(() => {
  const p = pedidoFrete.value
  if (!p) return 0
  return Math.round((p.frete_recebido - (p.frete_pago ?? 0) - (p.frete_pago_entregador ?? 0)) * 100) / 100
})
// Perfil público do entregador (/u/:slug) — mesmo idioma do goToVendedor do
// Mercado: sem slug, sem navegação. Fecha o modal ANTES de navegar para o
// useBackButtonClose tirá-lo da pilha — senão o unmount da tela com o modal
// ainda "aberto" daria history.back() em cima da rota nova.
function irPerfilEntregador() {
  const slug = pedidoFrete.value?.entregador?.username_slug
  if (!slug) return
  showPedidoFrete.value = false
  router.push({ name: 'user-profile', params: { slug } })
}
const STATUS_PEDIDO: Record<string, string> = {
  pago: 'Pago', separado: 'Separado', conferido: 'Conferido', entregue: 'Entregue',
}
function statusPedidoLabel(p: FretePedido): string {
  // Correios: "entregue" na máquina de status significa POSTADO.
  if (p.status === 'entregue' && p.metodo === 'correios') return 'Postado'
  return STATUS_PEDIDO[p.status] ?? p.status
}

// Manual atividades grouped by category (the atividade name, case-insensitive).
// Each category carries its gasto/ganho totals — same shape the species rows
// feed their bar graphs with.
interface AtividadeCategoria { nome: string; gasto: number; ganho: number; entries: AtividadeManual[]; imagens: string[] }
// Categories created via "+ Atividade" that have no lançamento yet. The backend
// only stores individual lançamentos, so these live client-side (session only)
// until the first "+ Gasto"/"+ Ganho" saved from the row's drawer persists them.
const categoriasPendentes = ref<string[]>([])
/** Photos for a species/PA card: the backend's planta/produto photos plus any
 *  photos on the row's own lançamentos (added via the edit modal). */
function fotosDaLinha(e: PorEspecie): string[] {
    const urls: string[] = [...(e.imagens ?? [])]
    for (const a of e.atividades ?? []) {
        for (const foto of a.imagens ?? []) {
            if (foto.url && urls.length < 8 && !urls.includes(foto.url)) urls.push(foto.url)
        }
    }
    return urls
}

const atividadeCategorias = computed<AtividadeCategoria[]>(() => {
    const map = new Map<string, AtividadeCategoria>()
    for (const a of atividades.value) {
        // Grouping key: the explicit categoria; legacy entries (categoria null)
        // group by nome, which then doubles as title and category.
        const catNome = (a.categoria ?? a.nome).trim()
        const key = catNome.toLocaleLowerCase('pt-BR')
        let c = map.get(key)
        if (!c) { c = { nome: catNome, gasto: 0, ganho: 0, entries: [], imagens: [] }; map.set(key, c) }
        if (a.tipo === 'gasto') c.gasto += a.valor
        else c.ganho += a.valor
        for (const foto of a.imagens ?? []) {
            if (foto.url && c.imagens.length < 8 && !c.imagens.includes(foto.url)) c.imagens.push(foto.url)
        }
        c.entries.push(a)
    }
    for (const nome of categoriasPendentes.value) {
        const key = nome.toLocaleLowerCase('pt-BR')
        if (!map.has(key)) map.set(key, { nome, gasto: 0, ganho: 0, entries: [], imagens: [] })
    }
    // Photos picked at "+ Atividade" time, not yet persisted with a lançamento —
    // shown right away so the card doesn't look like it dropped them.
    for (const [key, fotos] of Object.entries(fotosPendentesPorCategoria.value)) {
        const c = map.get(key)
        if (!c) continue
        for (const foto of fotos) {
            if (foto.url && c.imagens.length < 8 && !c.imagens.includes(foto.url)) c.imagens.push(foto.url)
        }
    }
    // Same ordering rule as por_especie: overall financial footprint.
    return [...map.values()].sort((x, y) => (y.gasto + y.ganho) - (x.gasto + x.ganho))
})

// Period filter: quick presets ('7' | '30' | 'all') plus two independent single
// date pickers (Início / Fim). Two single pickers sidestep the daterange panel's
// fragile selecting-state machine that collapsed both ends onto one date.
type Preset = '7' | '30' | 'all' | 'custom'
const preset = ref<Preset>('all')
const fromDate = ref<number | null>(null)
const toDate = ref<number | null>(null)

function localISO(ms: number): string {
    const d = new Date(ms)
    const y = d.getFullYear()
    const m = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    return `${y}-${m}-${day}`
}

function applyPreset(p: 7 | 30 | 'all') {
    if (p === 'all') {
        preset.value = 'all'
        fromDate.value = null
        toDate.value = null
    } else {
        preset.value = String(p) as Preset
        const end = new Date(); end.setHours(0, 0, 0, 0)
        const start = new Date(); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - (p - 1))
        fromDate.value = start.getTime()
        toDate.value = end.getTime()
    }
    load()
}

// Each single picker emits once per pick — safe to reload immediately.
function onDateChange() {
    preset.value = (fromDate.value || toDate.value) ? 'custom' : 'all'
    load()
}

const brlFmt = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
function brl(n: number): string { return brlFmt.format(Number(n) || 0) }
function fmtDate(d: string): string {
    return new Date(d).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' })
}
// ISO date string → epoch ms of that DAY in local time. Date.parse would read
// "YYYY-MM-DD..." as UTC midnight, which shows the previous day in UTC-3.
function dateMs(d: string): number {
    const [y, m, day] = d.slice(0, 10).split('-').map(Number)
    return new Date(y, m - 1, day).getTime()
}
// Route segment for each gasto target type (edit/remove of processo items).
const SEGMENT: Record<string, string> = {
    plantio: 'plantios',
    colheita: 'colheitas',
    processamento: 'processamentos',
    planta: 'plantas',
}
function rotuloTipo(t: string): string {
    return { plantio: 'Plantio', colheita: 'Colheita', processamento: 'Processamento', planta: 'Planta' }[t] ?? t
}

// Widest value across BOTH gastos and ganhos — species and atividade
// categories alike → shared 100% reference so every red (expenditure) and
// green (earnings) bar on the screen is visually comparable.
// ── Ordenação da lista por espécie ───────────────────────────────────────────
// Clicking the active field flips direction; a new field starts descending
// (the "who moves the most money" view people usually want first).
type CampoOrdenacao = 'saldo' | 'gasto' | 'ganho'
// Gastos | Saldo | Ganhos — same left/middle/right order as the bars and the
// totals row on every card.
const ORDENACOES: { campo: CampoOrdenacao; rotulo: string }[] = [
    { campo: 'gasto', rotulo: 'Gastos' },
    { campo: 'saldo', rotulo: 'Saldo' },
    { campo: 'ganho', rotulo: 'Ganhos' },
]
const ordenarPor = ref<CampoOrdenacao>('saldo')
const ordemAsc = ref(false)
function alternarOrdenacao(campo: CampoOrdenacao) {
    if (ordenarPor.value === campo) ordemAsc.value = !ordemAsc.value
    else { ordenarPor.value = campo; ordemAsc.value = false }
}
function valorDe(e: { total: number; earned: number }, campo: CampoOrdenacao): number {
    return campo === 'saldo' ? e.earned - e.total : campo === 'gasto' ? e.total : e.earned
}
/** Shared comparator: chosen field/direction, then footprint desc, then name —
 *  the tie-breaks keep rows with equal values (lots of zeros) deterministic
 *  instead of appearing to ignore the sort. */
function compararLinhas(
    a: { total: number; earned: number; nome: string },
    b: { total: number; earned: number; nome: string },
): number {
    const dir = ordemAsc.value ? 1 : -1
    const porCampo = dir * (valorDe(a, ordenarPor.value) - valorDe(b, ordenarPor.value))
    if (porCampo !== 0) return porCampo
    const porFootprint = (b.total + b.earned) - (a.total + a.earned)
    if (porFootprint !== 0) return porFootprint
    return a.nome.localeCompare(b.nome, 'pt-BR')
}
/** One merged, ordered list: species/produto rows and atividade categories
 *  interleave under the same sort criterion (an atividade's gasto/ganho map
 *  onto a species row's total/earned). */
interface LinhaOrdenada {
    chave: string
    especie?: PorEspecie
    atividade?: AtividadeCategoria
    total: number
    earned: number
    nome: string
}
const linhasOrdenadas = computed<LinhaOrdenada[]>(() => {
    const linhas: LinhaOrdenada[] = [
        ...(data.value?.por_especie ?? []).map((e) => ({
            chave: 'esp-' + (e.especie_id ?? e.produto_artesanal_id ?? e.produto_row_id ?? 'sem'),
            especie: e,
            total: e.total,
            earned: e.earned,
            nome: e.especie_nome_popular ?? e.especie_nome ?? '',
        })),
        ...atividadeCategorias.value.map((c) => ({
            chave: 'atv-' + c.nome,
            atividade: c,
            total: c.gasto,
            earned: c.ganho,
            nome: c.nome,
        })),
    ]
    return linhas.sort(compararLinhas)
})

const maxValor = computed(() => Math.max(
    1,
    ...(data.value?.por_especie ?? []).flatMap((e) => [e.total, e.earned]),
    ...atividadeCategorias.value.flatMap((c) => [c.gasto, c.ganho]),
))
function pct(v: number): number {
    if (v <= 0) return 0
    return Math.max(2, Math.round((v / maxValor.value) * 100))
}

async function load() {
    loading.value = true
    try {
        const params = new URLSearchParams()
        if (fromDate.value) params.set('from', localISO(fromDate.value))
        if (toDate.value) params.set('to', localISO(toDate.value))
        const qs = params.toString()
        const res = await api.get(`/auth/gastos/resumo${qs ? `?${qs}` : ''}`)
        if (res.ok) data.value = await res.json()
    } catch {
        /* silent */
    } finally {
        loading.value = false
    }
    // A face "Minhas finanças" da lente de grupo compartilha o filtro de
    // período — recarrega junto quando é a face visível.
    if (grupoContexto.value && modo.value === 'minhas') loadMinhaParte()
}

// ── Minha parte (lente de grupo) ────────────────────────────────────────────
// A face pessoal da tela do grupo: o que EU vendi sob o grupo (quinhão × o que
// ficou para o grupo) e as entregas na cidade que EU fiz. O endpoint valida no
// backend que só o dono vê a própria fatia (deriva tudo do token).
type ModoFinancas = 'grupo' | 'minhas'
const modo = ref<ModoFinancas>('grupo')
interface MinhaCompraLinha { compra_id: string; data: string; quantidade: number; vendido: number; quinhao: number | null; parte_grupo: number | null; parte_plataforma: number | null }
interface MinhaVendaProduto { post_id: string; titulo: string; unidades: number; vendido: number; quinhao: number | null; parte_grupo: number | null; parte_plataforma: number | null; gastos_producao: number; saldo: number; imagens?: string[]; compras: MinhaCompraLinha[] }
interface MinhaEntrega { compra_id: string; data: string | null; valor: number; pago: boolean }
interface MinhaParte {
    produtos: MinhaVendaProduto[]
    totais: { vendido: number; quinhao: number; grupo: number; plataforma: number; gastos: number; saldo: number }
    gastos_sobrepostos?: boolean
    entregas: MinhaEntrega[]
    totais_entregas: { recebido: number; a_receber: number }
}
const minhaParte = ref<MinhaParte | null>(null)
const loadingMinha = ref(false)
async function loadMinhaParte() {
    loadingMinha.value = true
    try {
        const params = new URLSearchParams()
        if (fromDate.value) params.set('from', localISO(fromDate.value))
        if (toDate.value) params.set('to', localISO(toDate.value))
        const qs = params.toString()
        const res = await api.get(`/auth/gastos/resumo-minha-parte${qs ? `?${qs}` : ''}`)
        if (res.ok) minhaParte.value = await res.json()
    } catch {
        /* silent */
    } finally {
        loadingMinha.value = false
    }
}
function setModo(m: ModoFinancas) {
    if (modo.value === m) return
    modo.value = m
    if (m === 'minhas') loadMinhaParte()
}
/** Under the lens with no financeiro grant: the group face is a locked door, explained in place. */
const semAcessoFinanceiro = computed(() => !!grupoContexto.value && permissoesProntas.value && !podeVer('financeiro'))
// A member without any `financeiro` grant still has a "minha parte" (their
// own quinhão + entregas), so that face is the only one they get and the one
// the screen lands on. Decided once the grants are known (they load async
// with the lens), not at setup — before that, podeVer() reads as "no".
// Declared after loadMinhaParte/setModo: `immediate` runs it right here.
watch(
    () => [permissoesProntas.value, grupoContexto.value?.id ?? null] as const,
    ([prontas]) => {
        if (prontas && grupoContexto.value && !podeVer('financeiro') && modo.value !== 'minhas') setModo('minhas')
    },
    { immediate: true },
)
// Escala das barras da face "minhas": o teto é o maior valor em jogo entre os
// PRODUTOS (bruto vendido ou gasto de produção — dá para gastar mais do que
// vendeu), então grupo × quinhão do mesmo produto somam ao comprimento da
// venda dele e produtos diferentes são comparáveis a olho — o mesmo papel que
// maxValor cumpre nas linhas de espécie.
const maxMinha = computed(() => Math.max(
    1,
    ...(minhaParte.value?.produtos ?? []).flatMap((p) => [p.vendido, p.gastos_producao ?? 0]),
))
function pctMinha(v: number): number {
    if (v <= 0) return 0
    return Math.max(2, Math.round((v / maxMinha.value) * 100))
}

// ── "+ Atividade": create a new category (name only) ────────────────────────
const showNovaAtividade = ref(false)
const novaAtividadeNome = ref<string | null>(null)
useBackButtonClose(showNovaAtividade)

// ── Fotos da nova atividade ─────────────────────────────────────────────────
// A category has no server row until its first lançamento, so photos picked in
// the "+ Atividade" modal upload right away (standalone imagem rows) and their
// ids wait client-side keyed by category name; salvarLancamento sends them
// with the category's FIRST lançamento, which links them server-side.
interface FotoPendente { id: string; url: string }
const novaAtividadeFotos = ref<FotoPendente[]>([])
const novaAtividadeEnviandoFoto = ref(false)
const fotosPendentesPorCategoria = ref<Record<string, FotoPendente[]>>({})

async function uploadFotoAtividade(file: File): Promise<FotoPendente> {
    // Resolved lazily (not at setup): the component tests mount without pinia,
    // and only this user-triggered path needs the session token.
    const authStore = useAuthStore()
    const form = new FormData()
    form.append('file', file, file.name)
    const di = getDeviceInfo()
    const res = await fetch(`${ENDERECO_DE_REDE_DA_API}/imagens`, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${authStore.sessionToken}`,
            'x-device-info': JSON.stringify({
                user_agent: di.user_agent, device_type: di.device_type,
                screen_resolution: di.screen_resolution,
                screen_color_depth: di.screen_color_depth, pixel_ratio: di.pixel_ratio,
            }),
        },
        body: form,
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data?.imagem?.id) throw new Error(data?.error ?? `Falha ao enviar "${file.name}"`)
    return { id: data.imagem.id, url: data.imagem.imagem_url ?? '' }
}

async function onFotoNovaAtividade(e: Event) {
    const input = e.target as HTMLInputElement
    const files = Array.from(input.files ?? [])
    input.value = ''
    if (!files.length) return
    novaAtividadeEnviandoFoto.value = true
    try {
        for (const f of files) {
            try { novaAtividadeFotos.value.push(await uploadFotoAtividade(f)) }
            catch (err) { message.error((err as Error).message) }
        }
    } finally { novaAtividadeEnviandoFoto.value = false }
}
function removerFotoNovaAtividade(i: number) { novaAtividadeFotos.value.splice(i, 1) }

function abrirNovaAtividade() {
    novaAtividadeNome.value = null
    novaAtividadeFotos.value = []
    showNovaAtividade.value = true
}

function criarAtividade() {
    const nome = novaAtividadeNome.value?.trim()
    if (!nome) return
    const key = nome.toLocaleLowerCase('pt-BR')
    const jaExiste = atividadeCategorias.value.some((c) => c.nome.toLocaleLowerCase('pt-BR') === key)
    if (!jaExiste) categoriasPendentes.value.push(nome)
    if (novaAtividadeFotos.value.length) {
        fotosPendentesPorCategoria.value[key] = [
            ...(fotosPendentesPorCategoria.value[key] ?? []),
            ...novaAtividadeFotos.value,
        ]
    }
    novaAtividadeFotos.value = []
    showNovaAtividade.value = false
    message.success(jaExiste
        ? 'Essa atividade já existe — use “+ Gasto” ou “+ Ganho” no card dela.'
        : 'Atividade criada — abra “Detalhes” nela para registrar um gasto ou ganho.')
}

// ── Edit modal for manual lançamentos (add flows live in Novo gasto/ganho) ──
const showAtividadeModal = ref(false)
const salvandoAtividade = ref(false)
useBackButtonClose(showAtividadeModal)
const atividadeForm = ref<{ tipo: 'gasto' | 'ganho'; nome: string | null; valor: number | null; data: number | null; editId: string | null; fotos: { id: string; url: string }[] }>(
    { tipo: 'gasto', nome: null, valor: null, data: null, editId: null, fotos: [] },
)

// "✎ editar" on a manual lançamento — prefilled, submit PUTs.
function abrirEditarAtividade(a: AtividadeManual) {
    atividadeForm.value = {
        tipo: a.tipo,
        nome: a.nome,
        valor: a.valor,
        data: a.data_atividade ? dateMs(a.data_atividade) : null,
        editId: a.id,
        fotos: [...(a.imagens ?? [])],
    }
    showAtividadeModal.value = true
}

// ── Fotos no modal de edição — operate immediately on the persisted row ─────
const atividadeFotoOcupada = ref(false)

/** Keep the card carousels in sync without a full reload. */
function sincronizarFotosDoLancamento(editId: string, fotos: { id: string; url: string }[]) {
    const alvo = atividades.value.find((a) => a.id === editId)
    if (alvo) alvo.imagens = [...fotos]
    for (const e of data.value?.por_especie ?? []) {
        const dentro = e.atividades?.find((a) => a.id === editId)
        if (dentro) dentro.imagens = [...fotos]
    }
}

async function onFotoEdicao(e: Event) {
    const input = e.target as HTMLInputElement
    const files = Array.from(input.files ?? [])
    input.value = ''
    const editId = atividadeForm.value.editId
    if (!files.length || !editId) return
    atividadeFotoOcupada.value = true
    try {
        for (const f of files) {
            try {
                const enviada = await uploadFotoAtividade(f)
                const res = await api.post(`/auth/gastos/atividades/${editId}/imagens`, { imagem_id: enviada.id })
                const link = await res.json().catch(() => ({}))
                if (!res.ok) { message.error(link?.error ?? 'Falha ao anexar foto'); continue }
                atividadeForm.value.fotos.push({ id: link.id, url: link.url ?? enviada.url })
            } catch (err) { message.error((err as Error).message) }
        }
        sincronizarFotosDoLancamento(editId, atividadeForm.value.fotos)
    } finally { atividadeFotoOcupada.value = false }
}

async function removerFotoEdicao(i: number) {
    const editId = atividadeForm.value.editId
    const foto = atividadeForm.value.fotos[i]
    if (!editId || !foto) return
    atividadeFotoOcupada.value = true
    try {
        const res = await api.delete(`/auth/gastos/atividades/${editId}/imagens/${foto.id}`)
        if (!res.ok && res.status !== 204) { message.error('Falha ao remover foto'); return }
        atividadeForm.value.fotos.splice(i, 1)
        sincronizarFotosDoLancamento(editId, atividadeForm.value.fotos)
    } catch { message.error('Erro de conexão') }
    finally { atividadeFotoOcupada.value = false }
}

// ── "Novo gasto" / "Novo ganho" — one dedicated modal per side ──────────────
// Opened from a species/produto row ("grupo": lançamento can attach to a real
// plantio/colheita/processamento, picked or created inline) or from an
// atividade avulsa ("categoria": free-text "processamento" sub-label, picked
// from the category's existing labels or typed new).
interface AlvoOption { tipo: string; id: string; rotulo: string; data: string | null }
const showNovoGasto = ref(false)
const showNovoGanho = ref(false)
useBackButtonClose(showNovoGasto)
useBackButtonClose(showNovoGanho)
const salvandoLanc = ref(false)
const lancForm = ref<{
    tipo: 'gasto' | 'ganho'
    contexto: 'grupo' | 'categoria'
    especieId: string | null
    produtoArtesanalId: string | null
    categoria: string | null
    /** 'plantio:<id>' etc. for real targets; free label in categoria context. */
    alvo: string | null
    titulo: string | null
    valor: number | null
    data: number | null
}>({ tipo: 'gasto', contexto: 'categoria', especieId: null, produtoArtesanalId: null, categoria: null, alvo: null, titulo: null, valor: null, data: null })
const lancAlvoNome = ref<string | null>(null)
const alvoOptions = ref<{ label: string; value: string }[]>([])
const alvosLoading = ref(false)

function abrirLancamentoGrupo(e: PorEspecie, tipo: 'gasto' | 'ganho') {
    const hoje = new Date(); hoje.setHours(0, 0, 0, 0)
    lancForm.value = {
        tipo, contexto: 'grupo',
        especieId: e.especie_id, produtoArtesanalId: e.produto_artesanal_id,
        categoria: null, alvo: null, titulo: null, valor: null, data: hoje.getTime(),
    }
    lancAlvoNome.value = e.especie_nome_popular || e.especie_nome || null
    ;(tipo === 'gasto' ? showNovoGasto : showNovoGanho).value = true
    carregarAlvos()
}

function abrirLancamentoCategoria(c: AtividadeCategoria, tipo: 'gasto' | 'ganho') {
    const hoje = new Date(); hoje.setHours(0, 0, 0, 0)
    lancForm.value = {
        tipo, contexto: 'categoria',
        especieId: null, produtoArtesanalId: null,
        categoria: c.nome, alvo: null, titulo: null, valor: null, data: hoje.getTime(),
    }
    lancAlvoNome.value = c.nome
    // Options: sub-labels already used in this category.
    const labels = [...new Set(c.entries.map((x) => x.processo_rotulo).filter((l): l is string => !!l))]
    alvoOptions.value = labels.map((l) => ({ label: l, value: l }))
    ;(tipo === 'gasto' ? showNovoGasto : showNovoGanho).value = true
}

async function carregarAlvos() {
    const f = lancForm.value
    alvoOptions.value = []
    if (!f.especieId && !f.produtoArtesanalId) return
    alvosLoading.value = true
    try {
        const params = new URLSearchParams()
        if (f.especieId) params.set('especie_id', f.especieId)
        else if (f.produtoArtesanalId) params.set('produto_artesanal_id', f.produtoArtesanalId)
        const res = await api.get(`/auth/gastos/alvos?${params}`)
        if (res.ok) {
            const alvos: AlvoOption[] = await res.json()
            alvoOptions.value = alvos.map((a) => ({
                label: a.data ? `${a.rotulo} · ${fmtDate(a.data)}` : a.rotulo,
                value: `${a.tipo}:${a.id}`,
            }))
        }
    } catch {
        /* silent — the dropdown just stays empty */
    } finally {
        alvosLoading.value = false
    }
}

async function respostaOk(res: Response): Promise<boolean> {
    if (res.ok) return true
    const body = await res.json().catch(() => ({}))
    message.error(body?.error ?? 'Erro ao salvar')
    return false
}

async function salvarLancamento() {
    const f = lancForm.value
    const titulo = f.titulo?.trim()
    if (!titulo || !f.valor) return
    salvandoLanc.value = true
    try {
        let ok: boolean
        if (f.contexto === 'categoria') {
            const chaveCat = (f.categoria ?? '').toLocaleLowerCase('pt-BR')
            const fotosPendentes = fotosPendentesPorCategoria.value[chaveCat] ?? []
            ok = await respostaOk(await api.post('/auth/gastos/atividades', {
                tipo: f.tipo,
                nome: titulo,
                categoria: f.categoria,
                processo_rotulo: f.alvo?.trim() || null,
                valor: f.valor,
                data_atividade: f.data ? localISO(f.data) : null,
                // Photos picked in the "+ Atividade" modal ride with the
                // category's first lançamento (see fotosPendentesPorCategoria).
                imagem_ids: fotosPendentes.length ? fotosPendentes.map((foto) => foto.id) : undefined,
            }))
            if (ok && fotosPendentes.length) delete fotosPendentesPorCategoria.value[chaveCat]
        } else {
            // Resolve the alvo: an existing 'tipo:id' option, a typed-new
            // processamento title, or none at all.
            let alvoTipo: string | null = null
            let alvoId: string | null = null
            const alvo = f.alvo?.trim() || null
            if (alvo) {
                const m = alvo.match(/^(plantio|colheita|processamento):(.+)$/)
                if (m && alvoOptions.value.some((o) => o.value === alvo)) {
                    alvoTipo = m[1]; alvoId = m[2]
                } else {
                    const res = await api.post('/auth/gastos/alvos/processamentos', {
                        titulo: alvo,
                        especie_id: f.especieId,
                        produto_artesanal_id: f.produtoArtesanalId,
                    })
                    if (!(await respostaOk(res))) return
                    const novo = await res.json()
                    alvoTipo = 'processamento'; alvoId = novo.id
                }
            }
            if (alvoTipo && alvoId && f.tipo === 'gasto') {
                // A gasto on a concrete processo is a real gasto row — it lands
                // inside that processo's drawer with the other gasto items.
                ok = await respostaOk(await api.post(`/auth/${SEGMENT[alvoTipo]}/${alvoId}/gastos`, {
                    nome: titulo,
                    valor: f.valor,
                    data_gasto: f.data ? localISO(f.data) : null,
                }))
            } else {
                const body: Record<string, unknown> = {
                    tipo: f.tipo,
                    nome: titulo,
                    valor: f.valor,
                    data_atividade: f.data ? localISO(f.data) : null,
                    especie_id: f.especieId,
                    produto_artesanal_id: f.produtoArtesanalId,
                }
                if (alvoTipo && alvoId) body[`${alvoTipo}_id`] = alvoId
                ok = await respostaOk(await api.post('/auth/gastos/atividades', body))
            }
        }
        if (!ok) return
        message.success(f.tipo === 'gasto' ? 'Gasto adicionado' : 'Ganho adicionado')
        showNovoGasto.value = false
        showNovoGanho.value = false
        await load()
    } catch {
        message.error('Erro de conexão')
    } finally {
        salvandoLanc.value = false
    }
}

/** Header label for a species drawer: "2 processos · 1 venda · 3 lançamentos". */
function detalheLabel(e: PorEspecie): string {
    const parts: string[] = []
    if (e.processos.length) parts.push(`${e.processos.length} ${e.processos.length === 1 ? 'processo' : 'processos'}`)
    if (e.vendas.length) parts.push(`${e.vendas.length} ${e.vendas.length === 1 ? 'venda' : 'vendas'}`)
    const n = e.atividades?.length ?? 0
    if (n) parts.push(`${n} ${n === 1 ? 'lançamento' : 'lançamentos'}`)
    return parts.join(' · ')
}

async function salvarAtividade() {
    const f = atividadeForm.value
    const nome = f.nome?.trim()
    if (!nome || !f.valor || !f.editId) return
    salvandoAtividade.value = true
    try {
        const res = await api.put(`/auth/gastos/atividades/${f.editId}`, {
            tipo: f.tipo,
            nome,
            valor: f.valor,
            data_atividade: f.data ? localISO(f.data) : null,
        })
        if (!(await respostaOk(res))) return
        message.success('Lançamento atualizado')
        showAtividadeModal.value = false
        await load()
    } catch {
        message.error('Erro de conexão')
    } finally {
        salvandoAtividade.value = false
    }
}

// ── Edit a processo gasto item ("✎ editar" inside a processo drawer) ─────────
const showGastoModal = ref(false)
const salvandoGasto = ref(false)
useBackButtonClose(showGastoModal)
const gastoForm = ref<{ tipo: string; alvoId: string; id: string; nome: string | null; valor: number | null; data: number | null; descricao: string | null }>(
    { tipo: 'plantio', alvoId: '', id: '', nome: null, valor: null, data: null, descricao: null },
)

function abrirEditarGasto(p: PorProcesso, it: GastoItem) {
    gastoForm.value = {
        tipo: p.tipo,
        alvoId: p.alvo_id,
        id: it.id,
        nome: it.nome,
        valor: it.valor,
        data: it.data_gasto ? dateMs(it.data_gasto) : null,
        descricao: it.descricao,
    }
    showGastoModal.value = true
}

async function salvarGasto() {
    const f = gastoForm.value
    const nome = f.nome?.trim()
    if (!nome || !f.valor) return
    salvandoGasto.value = true
    try {
        const res = await api.put(`/auth/${SEGMENT[f.tipo]}/${f.alvoId}/gastos/${f.id}`, {
            nome,
            valor: f.valor,
            descricao: f.descricao?.trim() || null,
            data_gasto: f.data ? localISO(f.data) : null,
        })
        if (!res.ok) {
            const body = await res.json().catch(() => ({}))
            message.error(body?.error ?? 'Erro ao salvar o gasto')
            return
        }
        message.success('Gasto atualizado')
        showGastoModal.value = false
        await load()
    } catch {
        message.error('Erro de conexão')
    } finally {
        salvandoGasto.value = false
    }
}

// ── Rename an atividade avulsa (renames every lançamento in the category) ────
const showRenomearCategoria = ref(false)
const renomeando = ref(false)
useBackButtonClose(showRenomearCategoria)
const renomearForm = ref<{ antigo: string; nome: string | null }>({ antigo: '', nome: null })

// Photos added from THIS modal session — each entry remembers where it landed
// (a lançamento link, or the pending set) so the × can undo it.
type FotoRenomear = { id: string; url: string; lancamentoId: string | null }
const renomearFotos = ref<FotoRenomear[]>([])
const renomearFotoOcupada = ref(false)

function abrirRenomearCategoria(c: AtividadeCategoria) {
    renomearForm.value = { antigo: c.nome, nome: c.nome }
    // Seed with the atividade's CURRENT photos — the same thing Mercado's
    // edit-anúncio modal does (`editImagens = [...(p.imagens ?? [])]`). Opening
    // empty made this an add-only box: the photos already on the card were
    // invisible here, so there was no way to review or remove them.
    //
    // Both sources the card itself draws from, each tagged so the × knows how
    // to undo it — a photo linked to a lançamento carries that id and is
    // detached server-side, a pending one has none and is dropped locally
    // (see removerFotoRenomear, which already handles both).
    const vistos = new Set<string>()
    const fotos: FotoRenomear[] = []
    for (const e of c.entries) {
        for (const img of e.imagens ?? []) {
            if (!img.url || vistos.has(img.id)) continue
            vistos.add(img.id)
            fotos.push({ id: img.id, url: img.url, lancamentoId: e.id })
        }
    }
    const chaveCat = c.nome.toLocaleLowerCase('pt-BR')
    for (const f of fotosPendentesPorCategoria.value[chaveCat] ?? []) {
        if (!f.url || vistos.has(f.id)) continue
        vistos.add(f.id)
        fotos.push({ id: f.id, url: f.url, lancamentoId: null })
    }
    renomearFotos.value = fotos
    showRenomearCategoria.value = true
}

async function onFotoRenomear(e: Event) {
    const input = e.target as HTMLInputElement
    const files = Array.from(input.files ?? [])
    input.value = ''
    if (!files.length) return
    const c = atividadeCategorias.value.find((x) => x.nome === renomearForm.value.antigo)
    // Attach to the category's most recent persisted lançamento; a category
    // with none (pending) keeps photos client-side like the create flow.
    const alvo = c?.entries?.[0] ?? null
    const chaveCat = renomearForm.value.antigo.toLocaleLowerCase('pt-BR')
    renomearFotoOcupada.value = true
    try {
        for (const f of files) {
            try {
                const enviada = await uploadFotoAtividade(f)
                if (alvo) {
                    const res = await api.post(`/auth/gastos/atividades/${alvo.id}/imagens`, { imagem_id: enviada.id })
                    const link = await res.json().catch(() => ({}))
                    if (!res.ok) { message.error(link?.error ?? 'Falha ao anexar foto'); continue }
                    const foto = { id: link.id as string, url: (link.url as string) ?? enviada.url }
                    alvo.imagens = [...(alvo.imagens ?? []), foto]
                    renomearFotos.value.push({ ...foto, lancamentoId: alvo.id })
                } else {
                    fotosPendentesPorCategoria.value[chaveCat] = [
                        ...(fotosPendentesPorCategoria.value[chaveCat] ?? []),
                        enviada,
                    ]
                    renomearFotos.value.push({ ...enviada, lancamentoId: null })
                }
            } catch (err) { message.error((err as Error).message) }
        }
    } finally { renomearFotoOcupada.value = false }
}

async function removerFotoRenomear(i: number) {
    const foto = renomearFotos.value[i]
    if (!foto) return
    renomearFotoOcupada.value = true
    try {
        if (foto.lancamentoId) {
            const res = await api.delete(`/auth/gastos/atividades/${foto.lancamentoId}/imagens/${foto.id}`)
            if (!res.ok && res.status !== 204) { message.error('Falha ao remover foto'); return }
            const alvo = atividades.value.find((a) => a.id === foto.lancamentoId)
            if (alvo) alvo.imagens = (alvo.imagens ?? []).filter((f) => f.id !== foto.id)
        } else {
            const chaveCat = renomearForm.value.antigo.toLocaleLowerCase('pt-BR')
            fotosPendentesPorCategoria.value[chaveCat] =
                (fotosPendentesPorCategoria.value[chaveCat] ?? []).filter((f) => f.id !== foto.id)
        }
        renomearFotos.value.splice(i, 1)
    } catch { message.error('Erro de conexão') }
    finally { renomearFotoOcupada.value = false }
}

async function salvarRenomearCategoria() {
    const antigo = renomearForm.value.antigo
    const novo = renomearForm.value.nome?.trim()
    if (!novo || novo === antigo) { showRenomearCategoria.value = false; return }
    renomeando.value = true
    try {
        const c = atividadeCategorias.value.find((x) => x.nome === antigo)
        for (const entry of c?.entries ?? []) {
            // New-style entries carry the category in `categoria`; legacy ones
            // group by `nome`, so renaming touches whichever field groups them.
            const res = await api.put(
                `/auth/gastos/atividades/${entry.id}`,
                entry.categoria ? { categoria: novo } : { nome: novo },
            )
            if (!res.ok) { message.error('Erro ao renomear a atividade'); return }
        }
        const keyAntigo = antigo.toLocaleLowerCase('pt-BR')
        categoriasPendentes.value = categoriasPendentes.value.map((n) =>
            n.toLocaleLowerCase('pt-BR') === keyAntigo ? novo : n,
        )
        message.success('Atividade renomeada')
        showRenomearCategoria.value = false
        await load()
    } catch {
        message.error('Erro de conexão')
    } finally {
        renomeando.value = false
    }
}

// ── Removal confirmation (lançamento, processo gasto ou atividade inteira) ───
// The ✕ trigger stores a target descriptor and opens the centered dialog; the
// mobile/system Back button closes it (useBackButtonClose) instead of leaving
// the page.
type RemoverAlvo =
    | { kind: 'atividade'; id: string }
    | { kind: 'gasto'; id: string; tipo: string; alvoId: string }
    | { kind: 'categoria'; nome: string }
const showConfirmRemover = ref(false)
const removendoAtividade = ref(false)
const removerAlvo = ref<RemoverAlvo | null>(null)
useBackButtonClose(showConfirmRemover)

const removerTexto = computed(() => {
    const alvo = removerAlvo.value
    if (alvo?.kind === 'categoria') {
        const c = atividadeCategorias.value.find((x) => x.nome === alvo.nome)
        const n = c?.entries.length ?? 0
        return n
            ? `A atividade “${alvo.nome}” e ${n === 1 ? 'seu 1 lançamento serão movidos' : `seus ${n} lançamentos serão movidos`} para os excluídos.`
            : `A atividade “${alvo.nome}” será removida.`
    }
    return 'O lançamento vai para os excluídos — dá para recuperá-lo em “ver excluídos”.'
})

function abrirConfirmRemover(id: string) {
    removerAlvo.value = { kind: 'atividade', id }
    showConfirmRemover.value = true
}

function abrirConfirmRemoverGasto(p: PorProcesso, it: GastoItem) {
    removerAlvo.value = { kind: 'gasto', id: it.id, tipo: p.tipo, alvoId: p.alvo_id }
    showConfirmRemover.value = true
}

function abrirConfirmRemoverCategoria(c: AtividadeCategoria) {
    removerAlvo.value = { kind: 'categoria', nome: c.nome }
    showConfirmRemover.value = true
}

// Returning false keeps the dialog open (Naive UI contract) so a failed
// request can be retried without reopening it.
async function confirmarRemover(): Promise<boolean | void> {
    const alvo = removerAlvo.value
    if (!alvo) return
    removendoAtividade.value = true
    try {
        if (alvo.kind === 'atividade') {
            const res = await api.delete(`/auth/gastos/atividades/${alvo.id}`)
            if (!res.ok) { message.error('Erro ao remover o lançamento'); return false }
            message.success('Lançamento removido')
        } else if (alvo.kind === 'gasto') {
            const res = await api.delete(`/auth/${SEGMENT[alvo.tipo]}/${alvo.alvoId}/gastos/${alvo.id}`)
            if (!res.ok) { message.error('Erro ao remover o gasto'); return false }
            message.success('Gasto removido')
        } else {
            const c = atividadeCategorias.value.find((x) => x.nome === alvo.nome)
            for (const entry of c?.entries ?? []) {
                const res = await api.delete(`/auth/gastos/atividades/${entry.id}`)
                if (!res.ok) { message.error('Erro ao remover a atividade'); return false }
            }
            const key = alvo.nome.toLocaleLowerCase('pt-BR')
            categoriasPendentes.value = categoriasPendentes.value.filter((n) => n.toLocaleLowerCase('pt-BR') !== key)
            message.success('Atividade removida')
        }
        showConfirmRemover.value = false
        removerAlvo.value = null
        await load()
    } catch {
        message.error('Erro de conexão')
        return false
    } finally {
        removendoAtividade.value = false
    }
}

// ── Excluídos (trash) — restore soft-deleted gastos e lançamentos ────────────
interface ExcluidoGasto { id: string; nome: string; valor: number; data_gasto: string | null; deleted_at: string | null; alvo_tipo: string | null }
interface ExcluidoAtividade { id: string; tipo: 'gasto' | 'ganho'; nome: string; valor: number; data_atividade: string | null; deleted_at: string | null }
const showExcluidos = ref(false)
const loadingExcluidos = ref(false)
const excluidos = ref<{ gastos: ExcluidoGasto[]; atividades: ExcluidoAtividade[] } | null>(null)
const restaurandoId = ref<string | null>(null)
useBackButtonClose(showExcluidos)

async function abrirExcluidos() {
    showExcluidos.value = true
    loadingExcluidos.value = true
    try {
        const res = await api.get('/auth/gastos/excluidos')
        if (res.ok) excluidos.value = await res.json()
        else message.error('Erro ao carregar os excluídos')
    } catch {
        message.error('Erro de conexão')
    } finally {
        loadingExcluidos.value = false
    }
}

async function restaurar(kind: 'gasto' | 'atividade', id: string) {
    restaurandoId.value = id
    try {
        const url = kind === 'gasto' ? `/auth/gastos/${id}/restore` : `/auth/gastos/atividades/${id}/restore`
        const res = await api.post(url)
        if (!res.ok) { message.error('Erro ao recuperar o lançamento'); return }
        if (excluidos.value) {
            if (kind === 'gasto') excluidos.value.gastos = excluidos.value.gastos.filter((g) => g.id !== id)
            else excluidos.value.atividades = excluidos.value.atividades.filter((a) => a.id !== id)
        }
        message.success('Lançamento recuperado')
        await load()
    } catch {
        message.error('Erro de conexão')
    } finally {
        restaurandoId.value = null
    }
}

onMounted(load)
</script>

<style scoped>
.gastos-resumo {
    display: block;
    box-sizing: border-box;
    max-width: 760px;
    margin: 0 auto;
    padding: 0 14px 40px;
    /* Naive's darkTheme only colors its own components; plain HTML here would
       inherit the browser default (black) on the dark page. Set a light base
       so every descendant span/div/heading reads against the dark background. */
    color: rgba(255, 255, 255, 0.9);
}
.titulo {
    color: #fff;
    text-align: center;
    font-weight: bold;
    font-size: 1.3rem;
    margin-top: 2.5rem;
}
.resumo-total {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    /* Three figures share this row now, so the columns need a guaranteed gap
       and the box gives back a little horizontal padding to fund it. */
    gap: 8px;
    padding: 14px 12px;
    /* Safety net for absurd amounts (six figures on a 320px handset): the
       columns never shrink (see .resumo-col), so without this the values would
       bleed out of their columns and overlap each other. Wrapping the last
       column onto a second line is ugly; overlapping digits are unreadable. */
    flex-wrap: wrap;
    background: rgba(99, 226, 183, 0.08);
    border: 1px solid rgba(99, 226, 183, 0.25);
    border-radius: 10px;
    margin-bottom: 24px;
}
/* Frete — card próprio, deliberadamente NEUTRO (borda cinza, não verde):
   ele não participa dos totais e não deve competir visualmente com eles. */
.frete-card {
    padding: 12px;
    border: 1px solid rgba(128, 128, 128, 0.3);
    border-radius: 10px;
    margin: -12px 0 24px;
    font-size: 0.9rem;
}
.frete-titulo {
    font-weight: 700;
    margin-bottom: 6px;
}
.frete-linha {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    padding: 2px 0;
}
.frete-saldo {
    margin-top: 4px;
    padding-top: 6px;
    border-top: 1px solid rgba(128, 128, 128, 0.3);
}
/* Extrato — mesmo tom discreto da nota: o card continua quieto fechado. */
.frete-extrato-toggle {
    background: none;
    border: none;
    padding: 4px 0 0;
    font-size: 0.78rem;
    text-decoration: underline;
    opacity: 0.7;
    cursor: pointer;
    color: inherit;
}
.frete-extrato {
    margin-top: 6px;
    padding-top: 6px;
    border-top: 1px dashed rgba(128, 128, 128, 0.3);
}
/* Cada bloco é um pedido e um botão (abre o modal) — reset para ler como
   texto, com a referência do pedido sublinhada como única affordance de
   toque. Os movimentos do pedido ficam pareados, recuados sob o cabeçalho. */
.frete-extrato-pedido {
    display: block;
    width: 100%;
    padding: 4px 0;
    font-size: 0.82rem;
    background: none;
    border: none;
    font-family: inherit;
    color: inherit;
    text-align: left;
    cursor: pointer;
}
.frete-extrato-pedido + .frete-extrato-pedido {
    border-top: 1px dotted rgba(128, 128, 128, 0.25);
}
.frete-extrato-info {
    opacity: 0.85;
}
.frete-extrato-mov {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 8px;
    padding: 1px 0 1px 14px;
}
.frete-extrato-pendente {
    font-style: italic;
    opacity: 0.7;
    white-space: nowrap;
}
/* Modal do pedido (visão financeira) — mesmas linhas do card de frete. */
.pedido-frete-meta {
    display: flex;
    gap: 12px;
    font-size: 0.82rem;
    opacity: 0.75;
    margin-bottom: 10px;
}
.pedido-frete-status {
    margin-left: auto;
    font-weight: 700;
}
.pedido-frete-itens {
    margin-bottom: 10px;
}
.pedido-frete-total {
    margin-top: 4px;
    padding-top: 6px;
    border-top: 1px solid rgba(128, 128, 128, 0.3);
}
.pedido-frete-frete {
    padding-top: 6px;
    border-top: 1px dashed rgba(128, 128, 128, 0.3);
}
.frete-entregador-link {
    color: inherit;
    text-decoration: underline;
}
/* Minha parte (lente de grupo): bloco por pedido — o MESMO desenho dos blocos
   do extrato de frete, mas como texto (não abre modal, então sem cursor). */
.minha-parte-pedido {
    display: block;
    width: 100%;
    padding: 4px 0;
    font-size: 0.82rem;
}
.minha-parte-pedido + .minha-parte-pedido {
    border-top: 1px dotted rgba(128, 128, 128, 0.25);
}
/* "QUINHÃO" não cabe nos 3rem do rótulo das linhas de espécie — só esta face
   alarga a coluna (as barras continuam alinhadas entre si dentro do bloco). */
.minha-parte-bars {
    margin: 6px 0 4px;
}
.minha-parte-bars .bar-rotulo {
    width: 4rem;
}
.minha-producao-sub {
    font-size: 0.72rem;
    opacity: 0.65;
    line-height: 1.35;
}
/* Segunda linha de totais do cabeçalho da face "minhas" — encosta na primeira
   (o .resumo-total base afasta 24px do que vem depois). */
.minha-parte-total2 {
    margin-top: -16px;
    padding-top: 10px;
    padding-bottom: 10px;
}
.minha-parte-aviso {
    margin: -16px 0 18px;
    text-align: center;
}
/* Vendas discriminadas no drawer da lente pessoal — separadas do resumo. */
.venda-compras {
    margin-top: 6px;
    padding-top: 6px;
    border-top: 1px dashed rgba(128, 128, 128, 0.3);
}
.venda-compra-linha {
    font-size: 0.8rem;
    opacity: 0.9;
}

/* Menu inferior — mesmo desenho/cores do RepassesGrupo e do Mercado: toggle de
   duas opções, ativo em verde (#7fe7c4) com risco de 2px na borda superior;
   sob a lente de grupo o acento vira o âmbar do topo (#e8a24a). */
.bottom-action-bar {
    width: 100%;
    background-color: rgb(24, 24, 28);
    border-top: 1px solid rgba(255, 255, 255, 0.1);
    display: flex;
    justify-content: space-evenly;
    align-items: stretch;
    height: 64px;
}
@media (min-width: 640px) { .bottom-action-bar { max-width: 45rem; margin: 0 auto; } }
.bottom-action-btn {
    position: relative;
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 3px;
    background: none;
    border: none;
    cursor: pointer;
    color: rgba(255, 255, 255, 0.75);
    font-size: 0.72rem;
    font-family: inherit;
    padding: 0;
    transition: background-color 0.15s, color 0.15s;
}
.bottom-action-btn::before {
    content: '';
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 2px;
    background-color: transparent;
    transition: background-color 0.15s;
}
.bottom-action-btn:hover { background-color: rgba(255, 255, 255, 0.06); color: #fff; }
.bottom-action-btn:active { background-color: rgba(255, 255, 255, 0.1); }
.bottom-action-btn.active { color: #7fe7c4; }
.bottom-action-btn.active::before { background-color: #7fe7c4; }
.bottom-action-bar.lens-grupo .bottom-action-btn.active { color: #e8a24a; }
.bottom-action-bar.lens-grupo .bottom-action-btn.active::before { background-color: #e8a24a; }
.frete-nota {
    margin-top: 8px;
    font-size: 0.78rem;
    opacity: 0.7;
    line-height: 1.4;
}
.resumo-total strong {
    /* Down from the 1.4rem this used to be, when the row held two figures
       rather than three. NOTE: phones do not get this value — the ≤640px
       block at the bottom of this stylesheet overrides `.resumo-total strong`
       with its own font-size, so any change here has to be mirrored there or
       it silently does nothing on mobile. */
    font-size: 1.008rem;
    font-variant-numeric: tabular-nums;
    /* pt-BR currency puts U+00A0 after "R$", so the amount is unbreakable
       anyway — this just makes that explicit. */
    white-space: nowrap;
}
.resumo-col {
    display: flex;
    flex-direction: column;
    gap: 2px;
    /* `flex: 0 0 auto` — content-sized and, crucially, NOT shrinkable. Letting
       these squash (the flex default) doesn't shorten the unbreakable amount
       inside; it just pushes it outside its own column and on top of the
       neighbouring figure. `space-between` on the parent is what puts the
       saldo in the middle. */
    flex: 0 0 auto;
}
.resumo-col-center {
    align-items: center;
    text-align: center;
}
.resumo-col-right {
    align-items: flex-end;
    text-align: right;
}
.resumo-cap {
    font-size: 0.7rem;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    opacity: 0.6;
}
/* `flex: 1 0 100%` claims a full row of its own, so the three figures below it
   still lay out as one line. */
.resumo-periodo {
    flex: 1 0 100%;
    font-size: 0.7rem;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    opacity: 0.5;
    text-align: center;
    margin-bottom: 8px;
}
/* Shared semantic colors: expenditures red, earnings green. */
.val-gasto { color: #ff7a7a; font-variant-numeric: tabular-nums; }
.val-earn { color: #63e2b7; font-variant-numeric: tabular-nums; }
.secao-titulo {
    font-size: 1.05rem;
    font-weight: 600;
    margin: 22px 0 12px;
    opacity: 0.9;
}
.gastos-filtro {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin: 8px 0 22px;
}
.filtro-presets {
    display: flex;
    gap: 8px;
    justify-content: space-around;
    /* Same breathing room as the Saldo/Gastos/Ganhos row (.ordenar-linha). */
    margin: 14px 0 20px;
}
.filtro-datas {
    display: flex;
    align-items: center;
    gap: 8px;
}
.filtro-sep {
    opacity: 0.5;
    flex-shrink: 0;
}
.especie-list {
    display: flex;
    flex-direction: column;
    gap: 20px;
}
.especie-row {
    display: flex;
    flex-direction: column;
    /* Card shell matching MinhasPlantas' .planta-card: translucent white fill,
       8px corners, n-card small padding; cards there sit 88px apart. */
    background-color: rgba(255, 255, 255, 0.04);
    border-radius: 8px;
    padding: 12px 16px;
    margin-bottom: 88px;
}
@media (max-width: 640px) {
    .especie-row {
        padding: 8px 0 8px;
    }
    .especie-row > * {
        padding-left: 10px;
        padding-right: 10px;
    }
}
/* Photo-preview carousel for the "+ Atividade" modal (Mercado's anúncio shape). */
.novo-foto-carousel {
    width: 100%;
    min-height: 200px;
    /* Preview inside a modal, which scrolls — keep the photo well short of
       filling it so the form fields below stay reachable. */
    --carousel-fit-max-h: min(42vh, 300px);
    border-radius: 8px;
    overflow: hidden;
    background-color: rgba(255, 255, 255, 0.05);
}
/* Photo previews take the uploaded photo's own aspect ratio via
   ``, so the user previews a portrait shot uncropped instead of
   seeing a landscape crop of it. Sizing lives in the global `.carousel-fit*`
   classes. */
.novo-foto-remove {
    position: absolute;
    top: 8px;
    right: 8px;
    width: 26px;
    height: 26px;
    border-radius: 50%;
    border: none;
    background: rgba(208, 48, 80, 0.9);
    color: #fff;
    cursor: pointer;
    line-height: 1;
    font-size: 1.1rem;
}
.foto-add-atividade {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 6px 14px;
    border: 1px dashed rgba(255, 255, 255, 0.3);
    border-radius: 8px;
    color: rgba(255, 255, 255, 0.75);
    font-size: 0.85rem;
    cursor: pointer;
}
/* Same photo carousel as the MinhasPlantas planta/produto cards. The frame
   takes each photo's own aspect ratio (see the `.carousel-fit*` rules in
   style.css); 240px is only the
   resting height until the first photo reports its size. */
.planta-carousel {
    width: 100%;
    min-height: 240px;
    border-radius: 6px;
    overflow: hidden;
    background-color: rgba(255, 255, 255, 0.05);
    margin-top: 8px;
}
/* No height here: a hard 240px forced every photo into a landscape strip, which
   is what kept portrait shots looking small even after the carousel grew. The
   photo sizes itself via the global `.carousel-fit-slide > img` rule. */
/* No height: the slide takes the photo's, via the global `.carousel-fit-slide`
   rule. Pinning it to 240px here outranked that rule (scoped selectors carry an
   extra attribute, so they win on specificity) and clamped every photo back
   into a landscape strip. */
.planta-carousel-slide {
    position: relative;
    width: 100%;
}
/* Processes nested under their species. */
.especie-processos {
    margin-top: 8px;
    padding-left: 10px;
}
/* Drop Naive's default indent on the inner (nested) collapse items. */
.especie-processos-wrap :deep(.n-collapse-item .n-collapse-item) {
    margin-left: 0;
}
/* Thread line down the left side of an expanded "Detalhes" drawer, tying its
   contents to the row that owns them. Only the outer drawer gets it — the
   nested rule below unsets it on the inner lançamento/processo drawers. */
.especie-processos-wrap :deep(.n-collapse-item__content-inner) {
    border-left: 2px solid rgba(255, 255, 255, 0.16);
    padding-left: 12px;
    margin-left: 3px;
}
.especie-processos-wrap :deep(.n-collapse-item .n-collapse-item .n-collapse-item__content-inner) {
    border-left: none;
    padding-left: 0;
    margin-left: 0;
}
.especie-bars {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin: 2px 0 4px;
}
/* Label + track on one row. */
.bar-linha {
    display: flex;
    align-items: center;
    gap: 8px;
}
/* Fixed width, so every track starts at the same x regardless of the word in
   front of it. Right-aligned so the gap to each bar is identical too. */
.bar-rotulo {
    flex: none;
    width: 3rem;
    text-align: right;
    font-size: 0.7rem;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    opacity: 0.6;
}
.bar-track {
    /* Was a block child filling .especie-bars; inside the flex row it has to be
       told to take the remaining width. */
    flex: 1;
    min-width: 0;
    height: 8px;
    border-radius: 4px;
    background: rgba(255, 255, 255, 0.06);
    overflow: hidden;
}
.bar-fill {
    height: 100%;
    border-radius: 4px;
    transition: width 0.3s ease;
}
.bar-gasto { background: linear-gradient(90deg, #b34040, #ff7a7a); }
.bar-earn { background: linear-gradient(90deg, #36ad6a, #63e2b7); }
.especie-nome {
    display: flex;
    flex-direction: column;
    gap: 1px;
    word-break: break-word;
}
/* Same row recipe as .filtro-presets (7 dias / 30 dias / Tudo). */
.ordenar-linha {
    display: flex;
    gap: 8px;
    justify-content: space-around;
    margin: 14px 0 20px;
}
.especie-titulo {
    font-size: 1.05rem;
    font-weight: 600;
    opacity: 0.95;
}
.especie-sci {
    font-style: italic;
    opacity: 0.62;
}
.especie-totais {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 8px;
    /* Breathing room under the bars, so the figures read as their own block
       rather than as a fourth bar row. .especie-row is a flex column, so this
       does NOT collapse with .especie-bars' 4px bottom margin — the two add up
       to a 14px break, well clear of the 4px gap between the bars themselves. */
    margin-top: 10px;
    /* Safety net, same as .resumo-total: with non-shrinking columns an absurd
       amount pushes a column onto a second line instead of overlapping. */
    flex-wrap: wrap;
}
/* One capped column per amount — the row-level echo of .resumo-col at the top
   of the view. Content-sized and non-shrinking for the same reason: squashing
   a column doesn't shorten the unbreakable currency string inside, it just
   pushes it onto the neighbouring figure. */
.totais-col {
    display: flex;
    flex-direction: column;
    gap: 2px;
    flex: 0 0 auto;
}
.totais-col-center {
    align-items: center;
    text-align: center;
}
.totais-col-right {
    align-items: flex-end;
    text-align: right;
}
/* Marker class on the middle column: saldo (ganhos − gastos), whose value
   inherits the val-gasto/val-earn semantic colour from its sign. Layout comes
   from .totais-col — this stays as the hook that identifies the saldo figure. */
.totais-cap {
    font-size: 0.7rem;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    opacity: 0.6;
}
.processos-toggle {
    font-size: 0.82rem;
    font-weight: 600;
    opacity: 0.85;
}
.proc-header {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 3px;
}
.proc-badge {
    align-self: flex-start;
    font-size: 0.72em;
    padding: 1px 7px;
    border-radius: 10px;
    background: rgba(255, 255, 255, 0.1);
    white-space: nowrap;
}
.proc-plantio { background: rgba(54, 173, 106, 0.25); }
.proc-colheita { background: rgba(230, 126, 34, 0.25); }
.proc-processamento { background: rgba(91, 141, 239, 0.25); }
.proc-venda { background: rgba(99, 226, 183, 0.3); }
.proc-rotulo { font-weight: 600; }
.proc-especie { font-style: italic; opacity: 0.75; font-size: 0.88em; }
.proc-data { opacity: 0.55; font-size: 0.82em; }
.proc-total {
    font-variant-numeric: tabular-nums;
}
.venda-line {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    padding: 1px 0;
}
.proc-itens {
    display: flex;
    flex-direction: column;
    gap: 8px;
}
.proc-item {
    background: rgba(255, 255, 255, 0.04);
    border-radius: 8px;
    padding: 8px 10px;
}
.proc-item-main {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 2px;
}
.proc-item-nome { width: 100%; white-space: normal; word-break: break-word; }
.proc-item-line {
    display: flex;
    align-items: baseline;
    gap: 8px;
    width: 100%;
}
.proc-item-data { font-size: 0.8em; opacity: 0.6; }
.proc-item-valor { font-variant-numeric: tabular-nums; margin-left: auto; }
.proc-item-descricao { margin-top: 4px; font-size: 0.86em; opacity: 0.78; white-space: pre-wrap; }

/* Atividades avulsas (manual "+ Atividade" entries) — the category rows reuse
   the .especie-row/.especie-bars classes above; these rules cover the
   lançamento rows inside the details drawers and the add modal. */
.atv-gasto { background: rgba(179, 64, 64, 0.3); }
.atv-ganho { background: rgba(99, 226, 183, 0.3); }
/* Edit/remove actions inside an expanded lançamento or gasto detail body. */
.lancamento-acoes {
    margin-top: 6px;
    display: flex;
    justify-content: flex-end;
    align-items: center;
    gap: 14px;
}
/* Same yellow-pencil edit affordance as the planta cards in MinhasPlantas. */
.inline-edit-pencil {
    opacity: 0.6;
}
.inline-edit-pencil:hover {
    opacity: 1;
}
/* Rename/delete icons beside an atividade avulsa's title. */
.categoria-titulo-row {
    display: flex;
    align-items: center;
    gap: 8px;
}
.categoria-acoes {
    display: flex;
    gap: 4px;
    opacity: 0.85;
}
/* "ver excluídos" link + the trash modal's rows. */
.excluidos-link {
    margin-top: 12px;
    text-align: center;
    opacity: 0.75;
}
.excluidos-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
}
.excluido-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    background: rgba(255, 255, 255, 0.04);
    border-radius: 8px;
    padding: 8px 10px;
}
.excluido-info {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 2px;
    min-width: 0;
}
.excluido-nome {
    font-weight: 600;
    word-break: break-word;
}
.excluido-meta {
    display: flex;
    gap: 8px;
    align-items: baseline;
    font-size: 0.85em;
}
/* Red "+ Gasto" / green "+ Ganho" pair inside the details drawers. */
.atv-add-row {
    display: flex;
    justify-content: space-around;
    margin-top: 10px;
}
.atividade-add {
    margin-top: 26px;
}
.atividade-form {
    display: flex;
    flex-direction: column;
    gap: 14px;
}

/* Mobile tuning (matches the app's 640px breakpoint). The row stacking above is
   unconditional; here we only trim spacing/sizes for small screens. */
@media (max-width: 640px) {
    .gastos-resumo { padding-bottom: 24px; }

    .resumo-total { padding: 12px 14px; margin-bottom: 18px; }
    /* This is the size phones actually render — it wins over the
       `.resumo-total strong` rule higher up (same specificity, later in the
       file). Down from the 1.2rem it used to be. */
    .resumo-total strong { font-size: 0.864rem; }
    .secao-titulo { font-size: 1rem; margin: 18px 0 10px; }
}
</style>
