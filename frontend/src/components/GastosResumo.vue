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
        <TituloSticky :texto="grupoContexto ? (modo === 'minhas' ? 'Minhas finanças' : 'Finanças do grupo') : 'Minhas finanças'" icone="financas" />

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
                                    <div class="bar-track"><div class="bar-fill bar-saldo" :class="p.saldo < 0 ? 'bar-gasto' : 'bar-earn'" :style="{ width: pctMinha(Math.abs(p.saldo)) + '%' }" /></div>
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
        <GrupoAcessoPainel v-if="semAcessoFinanceiro" funcionalidade="financeiro" titulo="Finanças do grupo" />
        <n-spin v-else-if="loading" style="display: block; margin: 40px auto;" />

        <template v-else>
            <n-empty
                v-if="!data || (data.por_especie.length === 0 && atividadeCategorias.length === 0)"
                :description="preset === 'all'
                    ? 'Você ainda não registrou nenhum gasto. Abra uma atividade (plantio, colheita ou fabricação) e use o botão “+ gasto”, ou cadastre uma planta, um produto ou uma atividade avulsa com o botão “+ Atividade econômica” abaixo.'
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

                <!-- Rankear pelo R$/h derivado (saldo ÷ horas trabalhadas) —
                     linha própria abaixo de Gastos/Saldo/Ganhos. Linhas sem
                     horas registradas não têm R$/h e vão pro fim da lista. -->
                <div v-if="!grupoContexto" class="ordenar-valor-hora">
                    <n-button
                        size="small"
                        :type="ordenarPor === 'valor_hora' ? 'primary' : 'default'"
                        @click="alternarOrdenacao('valor_hora')"
                    >
                        Valor da hora (R$/h)<template v-if="ordenarPor === 'valor_hora'"> {{ ordemAsc ? '↑' : '↓' }}</template>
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
                            <!-- Produto artesanal: o nome edita NO LUGAR — o
                                 lápis troca o título por um input; Enter/Salvar
                                 grava em PUT /produtos-artesanais/:id/nome. -->
                            <div v-if="e.produto_artesanal_id && renomearPa.id === e.produto_artesanal_id" class="pa-renomear">
                                <n-input
                                    v-model:value="renomearPa.nome"
                                    size="small"
                                    maxlength="255"
                                    :disabled="renomearPa.salvando"
                                    data-test="pa-renomear-input"
                                    @keyup.enter="salvarRenomearPa"
                                    @keyup.esc="cancelarRenomearPa"
                                />
                                <n-button size="small" type="primary" :loading="renomearPa.salvando" :disabled="renomearPa.nome.trim().length < 2" data-test="pa-renomear-salvar" @click="salvarRenomearPa">Salvar</n-button>
                                <n-button size="small" :disabled="renomearPa.salvando" @click="cancelarRenomearPa">Cancelar</n-button>
                            </div>
                            <div v-else class="categoria-titulo-row">
                                <div class="especie-titulo">{{ e.especie_nome_popular || e.especie_nome || 'outros produtos' }}</div>
                                <span v-if="e.produto_artesanal_id && podeGerenciar('financeiro')" class="categoria-acoes">
                                    <n-button text size="tiny" class="inline-edit-pencil" title="Renomear produto" data-test="pa-renomear" @click="abrirRenomearPa(e)">
                                        <template #icon>
                                            <n-icon :size="14"><svg viewBox="0 0 24 24"><path fill="#FFC107" d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25z M20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg></n-icon>
                                        </template>
                                    </n-button>
                                </span>
                                <!-- Lixeira no canto superior direito do card
                                     (posição absoluta em .especie-row). -->
                                <n-button
                                    v-if="e.produto_artesanal_id && podeGerenciar('financeiro')"
                                    text size="small" type="error"
                                    class="pa-excluir-topo"
                                    title="Excluir produto"
                                    data-test="pa-excluir"
                                    @click="abrirConfirmRemoverProduto(e)"
                                >
                                    <template #icon>
                                        <n-icon :size="16"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z"/></svg></n-icon>
                                    </template>
                                </n-button>
                            </div>
                            <div v-if="e.produto_artesanal_id" class="especie-sci">produto</div>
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
                                <div class="bar-track"><div class="bar-fill" :class="e.earned - e.total < 0 ? 'bar-gasto bar-saldo' : 'bar-earn bar-saldo'" :style="{ width: pct(Math.abs(e.earned - e.total)) + '%' }" /></div>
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

                        <!-- Horas trabalhadas ("+ hr trabalhada"): só tempo. O R$/h
                             é derivado — saldo do produto ÷ horas — e responde
                             "quanto rende a hora nesse produto". Fica FORA das
                             barras e dos totais. -->
                        <div v-if="!grupoContexto && e.horas" class="especie-horas" data-test="especie-horas">
                            <span>⏱ {{ fmtHoras(e.horas) }} trabalhadas</span>
                            <span class="especie-horas-sep">·</span>
                            <strong :class="(e.valor_hora ?? 0) < 0 ? 'val-gasto' : 'val-earn'">{{ brl(e.valor_hora ?? 0) }}/h</strong>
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
                                <n-collapse v-if="e.processos.length || e.vendas.length || e.atividades?.length || e.registros_horas?.length" class="especie-processos">
                                    <!-- Drawers de gastos -->
                                    <n-collapse-item
                                        v-for="p in e.processos"
                                        :key="p.tipo + ':' + p.alvo_id"
                                        :name="p.tipo + ':' + p.alvo_id"
                                    >
                                        <template #header>
                                            <div class="proc-header">
                                                <span class="proc-badge" :class="'proc-' + (p.atividade_tipo ?? p.tipo)">{{ rotuloTipo(p.atividade_tipo ?? p.tipo) }}</span>
                                                <span class="proc-rotulo">{{ p.rotulo }}</span>
                                                <span v-if="p.data" class="proc-data">{{ fmtDate(p.data) }}</span>
                                                <!-- Atividade real (plantio/colheita/fabricação): abre o detalhe. -->
                                                <router-link
                                                    v-if="p.tipo === 'atividade'"
                                                    :to="`/atividades/${p.alvo_id}`"
                                                    class="proc-link"
                                                    data-test="proc-link"
                                                    @click.stop
                                                >ver</router-link>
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
                                                <div v-if="grupoContexto && it.creator" class="cadastrado-por" data-test="cadastrado-por">
                                                    <span>Cadastrado por</span>
                                                    <UserChip :user="it.creator" />
                                                    <span v-if="it.created_at">· {{ fmtDateTime(it.created_at) }}</span>
                                                </div>
                                                <div v-if="grupoContexto && it.responsavel" class="cadastrado-por" data-test="responsavel-tag">
                                                    <span>De</span><strong>{{ it.responsavel.nome }}</strong>
                                                </div>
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
                                                <span v-if="a.quantidade" class="proc-badge proc-venda">venda</span>
                                                <span v-else class="proc-badge" :class="a.tipo === 'gasto' ? 'atv-gasto' : 'atv-ganho'">{{ a.processo_rotulo || 'Valor adicionado' }}</span>
                                                <span class="proc-rotulo">{{ a.nome }}</span>
                                                <span v-if="a.data_atividade" class="proc-data">{{ fmtDate(a.data_atividade) }}</span>
                                            </div>
                                        </template>
                                        <template #header-extra>
                                            <strong class="proc-total" :class="a.tipo === 'gasto' ? 'val-gasto' : 'val-earn'">{{ brl(a.valor) }}</strong>
                                        </template>
                                        <div class="proc-itens">
                                            <div class="proc-item">
                                                <!-- Venda manual: mesmas linhas do drawer de vendas da plataforma. -->
                                                <div v-if="a.quantidade && a.valor_unitario" class="proc-item-main">
                                                    <div class="venda-line"><span>Unidades vendidas</span><span class="val-earn">{{ a.quantidade }}</span></div>
                                                    <div class="venda-line"><span>Preço por unidade</span><span class="val-earn">{{ brl(a.valor_unitario) }}</span></div>
                                                    <div class="venda-line"><span>Total recebido</span><span class="val-earn">{{ brl(a.valor) }}</span></div>
                                                    <span class="proc-item-nome">registrada manualmente{{ a.data_atividade ? ' · ' + fmtDate(a.data_atividade) : '' }}</span>
                                                </div>
                                                <div v-else class="proc-item-main">
                                                    <span class="proc-item-nome">adicionado manualmente</span>
                                                    <div class="proc-item-line">
                                                        <span v-if="a.data_atividade" class="proc-item-data">{{ fmtDate(a.data_atividade) }}</span>
                                                        <span class="proc-item-valor" :class="a.tipo === 'gasto' ? 'val-gasto' : 'val-earn'">{{ brl(a.valor) }}</span>
                                                    </div>
                                                </div>
                                                <div v-if="grupoContexto && a.creator" class="cadastrado-por" data-test="cadastrado-por">
                                                    <span>Cadastrado por</span>
                                                    <UserChip :user="a.creator" />
                                                    <span v-if="a.created_at">· {{ fmtDateTime(a.created_at) }}</span>
                                                </div>
                                                <div v-if="grupoContexto && a.responsavel" class="cadastrado-por" data-test="responsavel-tag">
                                                    <span>De</span><strong>{{ a.responsavel.nome }}</strong>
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
                                    <!-- Drawer de horas trabalhadas — mesmo padrão dos
                                         drawers de gasto/venda: badge + rótulo no header,
                                         total no header-extra, registros no corpo. -->
                                    <n-collapse-item
                                        v-if="!grupoContexto && e.registros_horas?.length"
                                        key="horas"
                                        name="horas"
                                    >
                                        <template #header>
                                            <div class="proc-header">
                                                <span class="proc-badge proc-horas">horas</span>
                                                <span class="proc-rotulo">Horas trabalhadas</span>
                                            </div>
                                        </template>
                                        <template #header-extra>
                                            <strong class="proc-total">⏱ {{ fmtHoras(e.horas ?? 0) }}</strong>
                                        </template>
                                        <div class="proc-itens horas-lista" data-test="horas-lista">
                                            <div v-for="h in e.registros_horas" :key="h.id" class="horas-item">
                                                <span class="horas-item-main">
                                                    <span class="horas-item-horas">⏱ {{ fmtHoras(h.horas) }}</span>
                                                    <span v-if="h.nota" class="horas-item-nota">{{ h.nota }}</span>
                                                    <!-- Atividade a que as horas pertencem ("Colheita · 12/08") — link para o detalhe. -->
                                                    <router-link
                                                        v-if="h.atividade"
                                                        :to="`/atividades/${h.atividade.id}`"
                                                        class="horas-item-atividade"
                                                        data-test="horas-atividade"
                                                    >{{ rotuloAtividade(h.atividade) }}</router-link>
                                                    <span v-if="h.data_trabalho" class="proc-item-data">{{ fmtDate(h.data_trabalho) }}</span>
                                                    <span v-if="grupoContexto && h.creator" class="cadastrado-por" data-test="cadastrado-por">
                                                        <span>Registradas por</span>
                                                        <UserChip :user="h.creator" />
                                                        <span v-if="h.created_at">· {{ fmtDateTime(h.created_at) }}</span>
                                                    </span>
                                                </span>
                                                <span v-if="podeGerenciar('financeiro')" class="lancamento-acoes">
                                                    <n-button text size="tiny" class="inline-edit-pencil" title="Editar horas" @click="abrirEditarHoras(e, h)">
                                                        <template #icon>
                                                            <n-icon :size="14"><svg viewBox="0 0 24 24"><path fill="#FFC107" d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25z M20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg></n-icon>
                                                        </template>
                                                    </n-button>
                                                    <n-button text size="small" type="error" title="Apagar este registro de horas" @click="abrirConfirmRemoverHoras(h.id)">
                                                        <template #icon>
                                                            <n-icon :size="16"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z"/></svg></n-icon>
                                                        </template>
                                                    </n-button>
                                                </span>
                                            </div>
                                        </div>
                                    </n-collapse-item>
                                </n-collapse>
                                <!-- Linha semeada pela produção (planta/produto
                                     cadastrado em Minha produção) sem nada
                                     lançado ainda — diz o que fazer em vez de
                                     abrir um drawer vazio. -->
                                <div v-else class="especie-sem-lancamento">
                                    Nada registrado ainda para {{ e.especie_nome_popular || e.especie_nome || 'este produto' }} — use “+ Gasto” ou “+ Ganho” abaixo.
                                </div>

                                <!-- Add a manual gasto (red), ganho (green) or hours
                                     (neutral) to this species or produto artesanal -->
                                <div v-if="e.especie_id || e.produto_artesanal_id" class="atv-add-row">
                                    <n-button size="small" type="error" secondary class="atv-add-btn" @click="abrirLancamentoGrupo(e, 'gasto')">
                                        <span class="atv-add-btn-inner">
                                            <n-icon :size="22"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12,20C7.59,20 4,16.41 4,12C4,7.59 7.59,4 12,4C16.41,4 20,7.59 20,12C20,16.41 16.41,20 12,20M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M7,13H17V11H7"/></svg></n-icon>
                                            <span>+ gasto</span>
                                        </span>
                                    </n-button>
                                    <n-button v-if="!grupoContexto" size="small" secondary class="atv-add-btn" data-test="btn-horas" @click="abrirNovoHoras(e)">
                                        <span class="atv-add-btn-inner">
                                            <n-icon :size="22"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12,20A8,8 0 0,0 20,12A8,8 0 0,0 12,4A8,8 0 0,0 4,12A8,8 0 0,0 12,20M12,2A10,10 0 0,1 22,12A10,10 0 0,1 12,22C6.47,22 2,17.5 2,12A10,10 0 0,1 12,2M12.5,7V12.25L17,14.92L16.25,16.15L11,13V7H12.5Z"/></svg></n-icon>
                                            <span>+ hr trabalhada</span>
                                        </span>
                                    </n-button>
                                    <n-button size="small" secondary color="#63e2b7" class="atv-add-btn" @click="abrirLancamentoGrupo(e, 'ganho')">
                                        <span class="atv-add-btn-inner">
                                            <n-icon :size="22"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12,20C7.59,20 4,16.41 4,12C4,7.59 7.59,4 12,4C16.41,4 20,7.59 20,12C20,16.41 16.41,20 12,20M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M13,7H11V11H7V13H11V17H13V13H17V11H13V7Z"/></svg></n-icon>
                                            <span>+ ganho</span>
                                        </span>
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
                                <div class="bar-track"><div class="bar-fill" :class="c.ganho - c.gasto < 0 ? 'bar-gasto bar-saldo' : 'bar-earn bar-saldo'" :style="{ width: pct(Math.abs(c.ganho - c.gasto)) + '%' }" /></div>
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
                                                <span v-if="a.quantidade" class="proc-badge proc-venda">venda</span>
                                                <span v-else class="proc-badge" :class="a.tipo === 'gasto' ? 'atv-gasto' : 'atv-ganho'">{{ a.processo_rotulo || 'Valor adicionado' }}</span>
                                                <span class="proc-rotulo">{{ a.nome }}</span>
                                                <span v-if="a.data_atividade" class="proc-data">{{ fmtDate(a.data_atividade) }}</span>
                                            </div>
                                        </template>
                                        <template #header-extra>
                                            <strong class="proc-total" :class="a.tipo === 'gasto' ? 'val-gasto' : 'val-earn'">{{ brl(a.valor) }}</strong>
                                        </template>
                                        <div class="proc-itens">
                                            <div class="proc-item">
                                                <!-- Venda manual: mesmas linhas do drawer de vendas da plataforma. -->
                                                <div v-if="a.quantidade && a.valor_unitario" class="proc-item-main">
                                                    <div class="venda-line"><span>Unidades vendidas</span><span class="val-earn">{{ a.quantidade }}</span></div>
                                                    <div class="venda-line"><span>Preço por unidade</span><span class="val-earn">{{ brl(a.valor_unitario) }}</span></div>
                                                    <div class="venda-line"><span>Total recebido</span><span class="val-earn">{{ brl(a.valor) }}</span></div>
                                                    <span class="proc-item-nome">registrada manualmente{{ a.data_atividade ? ' · ' + fmtDate(a.data_atividade) : '' }}</span>
                                                </div>
                                                <div v-else class="proc-item-main">
                                                    <span class="proc-item-nome">adicionado manualmente</span>
                                                    <div class="proc-item-line">
                                                        <span v-if="a.data_atividade" class="proc-item-data">{{ fmtDate(a.data_atividade) }}</span>
                                                        <span class="proc-item-valor" :class="a.tipo === 'gasto' ? 'val-gasto' : 'val-earn'">{{ brl(a.valor) }}</span>
                                                    </div>
                                                </div>
                                                <div v-if="grupoContexto && a.creator" class="cadastrado-por" data-test="cadastrado-por">
                                                    <span>Cadastrado por</span>
                                                    <UserChip :user="a.creator" />
                                                    <span v-if="a.created_at">· {{ fmtDateTime(a.created_at) }}</span>
                                                </div>
                                                <div v-if="grupoContexto && a.responsavel" class="cadastrado-por" data-test="responsavel-tag">
                                                    <span>De</span><strong>{{ a.responsavel.nome }}</strong>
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
                                    <n-button size="small" type="error" secondary class="atv-add-btn" @click="abrirLancamentoCategoria(c, 'gasto')">
                                        <span class="atv-add-btn-inner">
                                            <n-icon :size="22"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12,20C7.59,20 4,16.41 4,12C4,7.59 7.59,4 12,4C16.41,4 20,7.59 20,12C20,16.41 16.41,20 12,20M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M7,13H17V11H7"/></svg></n-icon>
                                            <span>+ gasto</span>
                                        </span>
                                    </n-button>
                                    <n-button size="small" secondary color="#63e2b7" class="atv-add-btn" @click="abrirLancamentoCategoria(c, 'ganho')">
                                        <span class="atv-add-btn-inner">
                                            <n-icon :size="22"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12,20C7.59,20 4,16.41 4,12C4,7.59 7.59,4 12,4C16.41,4 20,7.59 20,12C20,16.41 16.41,20 12,20M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M13,7H11V11H7V13H11V17H13V13H17V11H13V7Z"/></svg></n-icon>
                                            <span>+ ganho</span>
                                        </span>
                                    </n-button>
                                </div>
                            </n-collapse-item>
                        </n-collapse>
                    </div>
                    </template>
                </div>
            </template>

            <!-- Trash: recover soft-deleted gastos e lançamentos. -->
            <div v-if="podeGerenciar('financeiro')" class="excluidos-link">
                <n-button text size="small" @click="abrirExcluidos">
                    <n-icon :size="14" style="margin-right: 4px;"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z"/></svg></n-icon>
                    ver excluídos
                </n-button>
            </div>
        </template>
        </template>

        <!-- Menu inferior. Lente pessoal: os três cadastros do antigo botão
             "+ Atividade econômica" — cada um abre o MESMO modal, já no tipo.
             Lente de grupo: a alternância Nossas/Minhas (idioma do
             RepassesGrupo) + os cadastros que a lente permite (produto e
             espécie nascem do grupo e exigem producao/gerenciar; todos exigem
             o financeiro/gerenciar que o botão antigo exigia). -->
        <Teleport v-if="grupoContexto || podeGerenciar('financeiro')" to="#app-bottom-slot">
            <div class="bottom-action-bar" :class="{ 'lens-grupo': !!grupoContexto }">
                <template v-if="grupoContexto">
                    <!-- Door visible for every member; without financeiro the group
                         face shows the locked-door panel in place. -->
                    <button class="bottom-action-btn" :class="{ active: modo === 'grupo' }" @click="setModo('grupo')">
                        <n-icon :size="20">
                            <svg viewBox="0 0 24 24"><path fill="currentColor" d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5s-3 1.34-3 3 1.34 3 3 3Zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5 5 6.34 5 8s1.34 3 3 3Zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5Zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5Z"/></svg>
                        </n-icon>
                        <span>Finanças do grupo</span>
                    </button>
                    <button class="bottom-action-btn" :class="{ active: modo === 'minhas' }" @click="setModo('minhas')">
                        <n-icon :size="20">
                            <svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4Zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4Z"/></svg>
                        </n-icon>
                        <span>Minhas finanças</span>
                    </button>
                    <button v-if="modo === 'grupo' && podeGerenciar('financeiro') && podeGerenciar('producao')" class="bottom-action-btn" @click="abrirNovaAtividade('produto')">
                        <n-icon :size="20"><span class="produto-artesanal-icon" /></n-icon>
                        <span>+ produto</span>
                    </button>
                    <button v-if="modo === 'grupo' && podeGerenciar('financeiro')" class="bottom-action-btn" @click="abrirNovaAtividade('avulsa')">
                        <n-icon :size="20">
                            <svg viewBox="0 0 24 24"><path fill="currentColor" d="M21 18v1c0 1.1-.9 2-2 2H5c-1.11 0-2-.9-2-2V5c0-1.1.89-2 2-2h14c1.1 0 2 .9 2 2v1h-9c-1.11 0-2 .9-2 2v8c0 1.1.89 2 2 2h9zm-9-2h10V8H12v8zm4-2.5c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5z"/></svg>
                        </n-icon>
                        <span>+ atividade</span>
                    </button>
                    <button v-if="modo === 'grupo' && podeGerenciar('financeiro') && podeGerenciar('producao')" class="bottom-action-btn" @click="abrirNovaAtividade('planta')">
                        <n-icon :size="20"><span class="planta-solo-icon" /></n-icon>
                        <span>+ espécie cultivada</span>
                    </button>
                </template>
                <template v-else>
                    <button class="bottom-action-btn" @click="abrirNovaAtividade('produto')">
                        <n-icon :size="20"><span class="produto-artesanal-icon" /></n-icon>
                        <span>+ produto</span>
                    </button>
                    <button class="bottom-action-btn" @click="abrirNovaAtividade('avulsa')">
                        <n-icon :size="20">
                            <svg viewBox="0 0 24 24"><path fill="currentColor" d="M21 18v1c0 1.1-.9 2-2 2H5c-1.11 0-2-.9-2-2V5c0-1.1.89-2 2-2h14c1.1 0 2 .9 2 2v1h-9c-1.11 0-2 .9-2 2v8c0 1.1.89 2 2 2h9zm-9-2h10V8H12v8zm4-2.5c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5z"/></svg>
                        </n-icon>
                        <span>+ atividade</span>
                    </button>
                    <button class="bottom-action-btn" @click="abrirNovaAtividade('planta')">
                        <n-icon :size="20"><span class="planta-solo-icon" /></n-icon>
                        <span>+ espécie cultivada</span>
                    </button>
                </template>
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
            :closable="false"
            style="width: 92vw; max-width: 420px;"
        >
            <!-- Título no desenho do botão do menu inferior que abriu o modal:
                 o tipo agora é escolhido LÁ, não num seletor interno. -->
            <template #header>
                <div class="modal-titulo-menu">
                    <n-icon :size="34">
                        <span v-if="novaAtividadeTipo === 'produto'" class="produto-artesanal-icon" />
                        <span v-else-if="novaAtividadeTipo === 'planta'" class="planta-solo-icon" />
                        <svg v-else viewBox="0 0 24 24"><path fill="currentColor" d="M21 18v1c0 1.1-.9 2-2 2H5c-1.11 0-2-.9-2-2V5c0-1.1.89-2 2-2h14c1.1 0 2 .9 2 2v1h-9c-1.11 0-2 .9-2 2v8c0 1.1.89 2 2 2h9zm-9-2h10V8H12v8zm4-2.5c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5z"/></svg>
                    </n-icon>
                    <span class="modal-titulo-menu-texto">{{ novaAtividadeTipo === 'produto' ? '+ produto' : novaAtividadeTipo === 'planta' ? '+ espécie cultivada' : '+ atividade' }}</span>
                </div>
            </template>
            <!-- ✕ igual ao dos outros modais (+ gasto etc.): grande, no canto
                 superior direito, no lugar do closable pequeno do preset. -->
            <template #header-extra>
                <n-button text :disabled="criandoProducao || novaAtividadeEnviandoFoto" @click="showNovaAtividade = false">
                    <span style="font-size: 2rem; line-height: 1; font-weight: 300; color: #fff;">✕</span>
                </n-button>
            </template>
            <div class="atividade-form">
                <!-- Fotos — compartilhadas pelos três tipos, em cima do seletor.
                     Sobem na hora (linhas de imagem avulsas); os imagem_ids vão
                     no POST da planta / do produto artesanal (mesmo campo que
                     Minha produção manda) ou, na atividade avulsa, esperam o
                     primeiro lançamento da categoria. -->
                <n-carousel
                    v-if="novaAtividadeFotos.length > 0"
                    :show-dots="novaAtividadeFotos.length > 1"
                    :show-arrow="novaAtividadeFotos.length > 1"
                    :autoplay="false"
                    class="novo-foto-carousel carousel-fit"
                >
                    <div v-for="(f, i) in novaAtividadeFotos" :key="f.id" class="novo-foto-slide carousel-fit-slide">
                        <img :src="f.url" alt="Pré-visualização" />
                        <button class="novo-foto-remove" type="button" title="Remover foto" :disabled="novaAtividadeEnviandoFoto || criandoProducao" @click="removerFotoNovaAtividade(i)">×</button>
                    </div>
                </n-carousel>
                <div style="display: flex; justify-content: center;">
                    <label class="foto-add-atividade">
                        <input type="file" accept="image/*" multiple hidden :disabled="novaAtividadeEnviandoFoto || criandoProducao" @change="onFotoNovaAtividade" />
                        <span>{{ novaAtividadeEnviandoFoto ? '…' : '+ foto' }}</span>
                    </label>
                </div>

                <!-- O tipo (planta / produto / atividade avulsa) é escolhido no
                     menu inferior — cada botão abre este modal já na cara certa.
                     Os gates de lente vivem nos botões da barra: planta e
                     produto exigem `producao / gerenciar` no grupo (o
                     pertencimento vem do header da lente, nunca do body). -->

                <!-- ── Planta: espécie (busca no catálogo) + apelido opcional ── -->
                <template v-if="novaAtividadeTipo === 'planta'">
                    <n-select
                        v-model:value="novaPlantaEspecieId"
                        filterable
                        remote
                        clearable
                        :options="especieOpcoes"
                        :loading="especieBuscando"
                        placeholder="Buscar espécie (ex.: tomate, mandioca)"
                        @search="buscarEspecie"
                    />
                    <n-input
                        v-model:value="novaPlantaNome"
                        placeholder="Apelido da planta (opcional)"
                        maxlength="255"
                        @keyup.enter="criarPlanta"
                    />
                    <div class="nova-producao-dica">
                        Espécie nova, variedade ou fotos: cadastre em
                        <a href="#" @click.prevent="irParaProducao">{{ grupoContexto ? 'Produção do grupo' : 'Minha produção' }}</a>.
                    </div>
                    <n-space justify="space-around" class="modal-acoes">
                        <n-button :disabled="criandoProducao" @click="showNovaAtividade = false">Cancelar</n-button>
                        <n-button type="primary" :loading="criandoProducao" :disabled="!novaPlantaEspecieId || novaAtividadeEnviandoFoto" @click="criarPlanta">Cadastrar espécie cultivada</n-button>
                    </n-space>
                </template>

                <!-- ── Produto artesanal: nome + descrição opcional ── -->
                <template v-else-if="novaAtividadeTipo === 'produto'">
                    <n-input
                        v-model:value="novoProdutoNome"
                        placeholder="Nome do produto (ex.: geleia de amora, sabão)"
                        maxlength="255"
                        @keyup.enter="criarProdutoArtesanal"
                    />
                    <n-input
                        v-model:value="novoProdutoDescricao"
                        type="textarea"
                        placeholder="Descrição (opcional)"
                        :autosize="{ minRows: 2, maxRows: 4 }"
                        maxlength="2000"
                    />
                    <div class="nova-producao-dica">
                        Fotos e atividades: em <a href="#" @click.prevent="irParaProducao">{{ grupoContexto ? 'Produção do grupo' : 'Minha produção' }}</a>.
                    </div>
                    <n-space justify="space-around" class="modal-acoes">
                        <n-button :disabled="criandoProducao" @click="showNovaAtividade = false">Cancelar</n-button>
                        <n-button type="primary" :loading="criandoProducao" :disabled="novoProdutoNome.trim().length < 2 || novaAtividadeEnviandoFoto" @click="criarProdutoArtesanal">Cadastrar produto</n-button>
                    </n-space>
                </template>

                <!-- ── Atividade avulsa (categoria só deste ledger) ── -->
                <template v-else>
                <n-input
                    v-model:value="novaAtividadeNome"
                    placeholder="Nome da atividade (ex.: feira, insumos, transporte)"
                    maxlength="255"
                    @keyup.enter="criarAtividade"
                />
                <n-space justify="space-around" class="modal-acoes">
                    <n-button @click="showNovaAtividade = false">Cancelar</n-button>
                    <n-button type="primary" :disabled="!novaAtividadeNome?.trim()" @click="criarAtividade">Criar</n-button>
                </n-space>
                </template>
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
                <!-- Venda manual: edita unidades × preço; o valor é derivado. -->
                <template v-if="editandoVenda">
                    <div class="venda-form-linha">
                        <label class="campo">
                            <span class="campo-rotulo">Quantidade</span>
                            <InputDecimalMascara :value="atividadeForm.quantidade" :min="0.01" placeholder="0,00" @update:value="(v) => vendaCampo(atividadeForm, 'quantidade', v)">
                                <template #suffix>un.</template>
                            </InputDecimalMascara>
                        </label>
                        <label class="campo campo-largo">
                            <span class="campo-rotulo">Preço por unidade</span>
                            <InputDecimalMascara :value="atividadeForm.valorUnitario" :min="0.01" placeholder="0,00" @update:value="(v) => vendaCampo(atividadeForm, 'valorUnitario', v)">
                                <template #prefix>R$</template>
                            </InputDecimalMascara>
                        </label>
                    </div>
                    <label class="campo">
                        <span class="campo-rotulo">Total recebido</span>
                        <InputDecimalMascara :value="atividadeForm.valor" :min="0.01" placeholder="0,00" @update:value="(v) => vendaCampo(atividadeForm, 'valor', v)">
                            <template #prefix>R$</template>
                        </InputDecimalMascara>
                    </label>
                </template>
                <InputDecimalMascara
                    v-else
                    v-model:value="atividadeForm.valor"
                    :min="0.01"
                    placeholder="0,00"
                    style="width: 100%;"
                >
                    <template #prefix>R$</template>
                </InputDecimalMascara>
                <n-date-picker
                    v-model:value="atividadeForm.data"
                    type="date"
                    format="dd/MM/yyyy"
                    input-readonly
                    clearable
                    placeholder="Data"
                    style="width: 100%;"
                />
                <ResponsavelSelect v-model="atividadeForm.responsavelPessoaId" :disabled="salvandoAtividade" />
                <n-space justify="space-around" class="modal-acoes">
                    <n-button :disabled="salvandoAtividade" @click="showAtividadeModal = false">Cancelar</n-button>
                    <n-button
                        type="primary"
                        :loading="salvandoAtividade"
                        :disabled="!atividadeForm.nome?.trim() || (editandoVenda ? !editVendaTotal : !atividadeForm.valor)"
                        @click="salvarAtividade"
                    >
                        Salvar
                    </n-button>
                </n-space>
            </div>
        </n-modal>

        <!-- Modal: novo GASTO — vincula (opcionalmente) a um processo real
             (linha de espécie/produto) ou a um rótulo livre ("processo") da atividade
             avulsa (rótulo livre), com título e data próprios. -->
        <!-- Modal: horas trabalhadas. Só tempo — nada de valor da hora: o card
             deriva R$/h do saldo do produto. -->
        <n-modal
            v-model:show="showHoras"
            preset="card"
            :closable="false"
            style="width: 92vw; max-width: 420px;"
        >
            <!-- Título no desenho do botão que abre o modal: ícone grande em
                 cima, dizeres menores embaixo; ✕ no canto superior direito. -->
            <template #header>
                <div class="modal-titulo-menu">
                    <n-icon :size="34"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12,20A8,8 0 0,0 20,12A8,8 0 0,0 12,4A8,8 0 0,0 4,12A8,8 0 0,0 12,20M12,2A10,10 0 0,1 22,12A10,10 0 0,1 12,22C6.47,22 2,17.5 2,12A10,10 0 0,1 12,2M12.5,7V12.25L17,14.92L16.25,16.15L11,13V7H12.5Z"/></svg></n-icon>
                    <span class="modal-titulo-menu-texto">{{ horasForm.editId ? 'editar horas' : '+ hr trabalhada' }}</span>
                    <span v-if="horasAlvoNome" class="modal-titulo-menu-alvo">{{ horasAlvoNome }}</span>
                </div>
            </template>
            <template #header-extra>
                <n-button text :disabled="salvandoHoras" @click="showHoras = false">
                    <span style="font-size: 2rem; line-height: 1; font-weight: 300; color: #fff;">✕</span>
                </n-button>
            </template>
            <div class="atividade-form">
                <InputHorasMinutos v-model:value="horasForm.horas" />
                <n-date-picker
                    v-model:value="horasForm.data"
                    type="date"
                    format="dd/MM/yyyy"
                    input-readonly
                    clearable
                    placeholder="Data"
                    style="width: 100%;"
                />
                <n-input
                    v-model:value="horasForm.nota"
                    placeholder="O que fez (opcional — ex.: capina, embalar)"
                    maxlength="255"
                />
                <!-- Vínculo opcional com uma atividade (plantio/colheita/fabricação)
                     da mesma espécie/produto: as horas aparecem também no detalhe dela. -->
                <n-select
                    v-model:value="horasForm.atividadeId"
                    v-model:show="horasAtividadeDropdownAberto"
                    clearable
                    filterable
                    :options="horasAtividadeOptions"
                    :loading="horasAtividadesLoading"
                    placeholder="Atividade (opcional — ex.: Colheita · 12/08)"
                    data-test="horas-atividade-select"
                />
                <div class="horas-dica">
                    O app calcula quanto rende a hora: (ganhos − gastos) ÷ horas. Não entra nos totais.
                </div>
                <n-space justify="space-around" class="modal-acoes">
                    <n-button :disabled="salvandoHoras" @click="showHoras = false">Cancelar</n-button>
                    <n-button
                        type="primary"
                        :loading="salvandoHoras"
                        :disabled="!horasForm.horas || horasForm.horas <= 0"
                        data-test="horas-salvar"
                        @click="salvarHoras"
                    >
                        {{ horasForm.editId ? 'Salvar' : 'Registrar horas' }}
                    </n-button>
                </n-space>
            </div>
        </n-modal>

        <n-modal
            v-model:show="showNovoGasto"
            preset="card"
            :closable="false"
            style="width: 92vw; max-width: 420px;"
        >
            <!-- Título no desenho do botão que abre o modal: ícone grande em
                 cima, dizeres menores embaixo; ✕ no canto superior direito. -->
            <template #header>
                <div class="modal-titulo-menu modal-titulo-gasto">
                    <n-icon :size="34"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12,20C7.59,20 4,16.41 4,12C4,7.59 7.59,4 12,4C16.41,4 20,7.59 20,12C20,16.41 16.41,20 12,20M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M7,13H17V11H7"/></svg></n-icon>
                    <span class="modal-titulo-menu-texto">+ gasto</span>
                    <span v-if="lancAlvoNome" class="modal-titulo-menu-alvo">{{ lancAlvoNome }}</span>
                </div>
            </template>
            <template #header-extra>
                <n-button text :disabled="salvandoLanc" @click="showNovoGasto = false">
                    <span style="font-size: 2rem; line-height: 1; font-weight: 300; color: #ff7a7a;">✕</span>
                </n-button>
            </template>
            <div class="atividade-form">
                <n-select
                    v-model:value="lancForm.alvo"
                    v-model:show="alvoDropdownAberto"
                    filterable
                    tag
                    clearable
                    :options="alvoOptions"
                    :loading="alvosLoading"
                    :placeholder="lancForm.contexto === 'grupo'
                        ? 'Atividade — plantio/colheita/fabricação (escolha ou digite uma nova)'
                        : 'Fabricação (escolha ou digite uma nova)'"
                />
                <ResponsavelSelect v-model="lancForm.responsavelPessoaId" :disabled="salvandoLanc" />
                <n-input
                    v-model:value="lancForm.titulo"
                    placeholder="Título do gasto (ex.: adubo, ferramenta, frete)"
                    maxlength="255"
                />
                <InputDecimalMascara
                    v-model:value="lancForm.valor"
                    :min="0.01"
                    placeholder="0,00"
                    style="width: 100%;"
                >
                    <template #prefix>R$</template>
                </InputDecimalMascara>
                <n-date-picker
                    v-model:value="lancForm.data"
                    type="date"
                    format="dd/MM/yyyy"
                    input-readonly
                    clearable
                    placeholder="Data"
                    style="width: 100%;"
                />
                <n-space justify="space-around" class="modal-acoes">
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

        <!-- Modal: novo GANHO. No card de produto/planta é uma VENDA — entra
             como uma venda da plataforma: quantidade × preço unitário, data e
             título opcional. Na atividade avulsa segue o ganho livre. -->
        <n-modal
            v-model:show="showNovoGanho"
            preset="card"
            :closable="false"
            style="width: 92vw; max-width: 420px;"
        >
            <!-- Título no desenho do botão que abre o modal: ícone grande em
                 cima, dizeres menores embaixo; ✕ no canto superior direito. -->
            <template #header>
                <div class="modal-titulo-menu modal-titulo-ganho">
                    <n-icon :size="34"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12,20C7.59,20 4,16.41 4,12C4,7.59 7.59,4 12,4C16.41,4 20,7.59 20,12C20,16.41 16.41,20 12,20M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M13,7H11V11H7V13H11V17H13V13H17V11H13V7Z"/></svg></n-icon>
                    <span class="modal-titulo-menu-texto">{{ ehVenda ? '+ venda' : '+ ganho' }}</span>
                    <span v-if="lancAlvoNome" class="modal-titulo-menu-alvo">{{ lancAlvoNome }}</span>
                </div>
            </template>
            <template #header-extra>
                <n-button text :disabled="salvandoLanc" @click="showNovoGanho = false">
                    <span style="font-size: 2rem; line-height: 1; font-weight: 300; color: #63e2b7;">✕</span>
                </n-button>
            </template>
            <div v-if="ehVenda" class="atividade-form">
                <!-- Preencha o preço por unidade OU o total — o outro é calculado.
                     inputmode=decimal: mobile opens the number pad, not the letter keyboard. -->
                <div class="venda-form-linha">
                    <label class="campo">
                        <span class="campo-rotulo">Quantidade</span>
                        <InputDecimalMascara
                            :value="lancForm.quantidade"
                            :min="0.01"
                            placeholder="0,00"
                            @update:value="(v) => vendaCampo(lancForm, 'quantidade', v)"
                        >
                            <template #suffix>un.</template>
                        </InputDecimalMascara>
                    </label>
                    <label class="campo campo-largo">
                        <span class="campo-rotulo">Preço por unidade</span>
                        <InputDecimalMascara
                            :value="lancForm.valorUnitario"
                            :min="0.01"
                            placeholder="0,00"
                            @update:value="(v) => vendaCampo(lancForm, 'valorUnitario', v)"
                        >
                            <template #prefix>R$</template>
                        </InputDecimalMascara>
                    </label>
                </div>
                <label class="campo">
                    <span class="campo-rotulo">Total recebido</span>
                    <InputDecimalMascara
                        :value="lancForm.valor"
                        :min="0.01"
                        placeholder="0,00"
                        @update:value="(v) => vendaCampo(lancForm, 'valor', v)"
                    >
                        <template #prefix>R$</template>
                    </InputDecimalMascara>
                </label>
                <label class="campo">
                    <span class="campo-rotulo">Data da venda</span>
                    <n-date-picker
                        v-model:value="lancForm.data"
                        type="date"
                        format="dd/MM/yyyy"
                        input-readonly
                        clearable
                        placeholder="Hoje"
                        style="width: 100%;"
                    />
                </label>
                <label class="campo">
                    <span class="campo-rotulo">Título (opcional)</span>
                    <n-input
                        v-model:value="lancForm.titulo"
                        placeholder="ex.: feira de sábado, encomenda"
                        maxlength="255"
                    />
                </label>
                <ResponsavelSelect v-model="lancForm.responsavelPessoaId" :disabled="salvandoLanc" />
                <n-space justify="space-around" class="modal-acoes">
                    <n-button :disabled="salvandoLanc" @click="showNovoGanho = false">Cancelar</n-button>
                    <n-button
                        type="primary"
                        :loading="salvandoLanc"
                        :disabled="!vendaTotal"
                        @click="salvarLancamento"
                    >
                        Adicionar venda
                    </n-button>
                </n-space>
            </div>
            <div v-else class="atividade-form">
                <n-select
                    v-model:value="lancForm.alvo"
                    filterable
                    tag
                    clearable
                    :options="alvoOptions"
                    :loading="alvosLoading"
                    :placeholder="lancForm.contexto === 'grupo'
                        ? 'Atividade — plantio/colheita/fabricação (escolha ou digite uma nova)'
                        : 'Fabricação (escolha ou digite uma nova)'"
                />
                <n-input
                    v-model:value="lancForm.titulo"
                    placeholder="Título do ganho (ex.: venda direta, encomenda)"
                    maxlength="255"
                />
                <InputDecimalMascara
                    v-model:value="lancForm.valor"
                    :min="0.01"
                    placeholder="0,00"
                    style="width: 100%;"
                >
                    <template #prefix>R$</template>
                </InputDecimalMascara>
                <n-date-picker
                    v-model:value="lancForm.data"
                    type="date"
                    format="dd/MM/yyyy"
                    input-readonly
                    clearable
                    placeholder="Data"
                    style="width: 100%;"
                />
                <ResponsavelSelect v-model="lancForm.responsavelPessoaId" :disabled="salvandoLanc" />
                <n-space justify="space-around" class="modal-acoes">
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
                <InputDecimalMascara
                    v-model:value="gastoForm.valor"
                    :min="0.01"
                    placeholder="0,00"
                    style="width: 100%;"
                >
                    <template #prefix>R$</template>
                </InputDecimalMascara>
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
                <n-space justify="space-around" class="modal-acoes">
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
                <n-space justify="space-around" class="modal-acoes">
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
            :title="removerAlvo?.kind === 'categoria' ? 'Excluir atividade' : removerAlvo?.kind === 'produto' ? 'Excluir produto' : removerAlvo?.kind === 'horas' ? 'Apagar horas' : 'Remover lançamento'"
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
import UserChip from './UserChip.vue'
import ResponsavelSelect from './ResponsavelSelect.vue'
import GrupoAcessoPainel from './GrupoAcessoPainel.vue'
import TituloSticky from './TituloSticky.vue'
import InputDecimalMascara from './InputDecimalMascara.vue'
import InputHorasMinutos from './InputHorasMinutos.vue'
import { useBackButtonClose } from '../utils/backButtonClose'

/** Quem cadastrou — a lente de grupo mostra a tag "Cadastrado por" em cada item. */
interface CadastroPor { id: string; username_slug: string | null; nome: string | null }
interface ResponsavelRef { id: string; nome: string; sem_conta: boolean }
interface GastoItem { id: string; nome: string; valor: number; descricao: string | null; data_gasto: string | null; created_at?: string; creator?: CadastroPor | null; responsavel?: ResponsavelRef | null }
interface PorProcesso {
    /** 'atividade' (plantio/colheita/fabricação — ver atividade_tipo) ou 'planta'. */
    tipo: 'atividade' | 'planta'
    alvo_id: string
    atividade_tipo?: AtividadeTipo | null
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
    /** Row photos: production (plantas of the species / produto artesanal) followed by the sold listings' photos. */
    imagens?: string[]
    total: number
    count: number
    earned: number
    processos: PorProcesso[]
    vendas: VendaItem[]
    /** Manual lançamentos attributed to this species (added from its drawer). */
    atividades: AtividadeManual[]
    /** Horas trabalhadas no período ("+ hr trabalhada") — fora dos totais. */
    horas?: number
    /** R$/h derivado pelo servidor: (ganhos − gastos) ÷ horas; null sem horas. */
    valor_hora?: number | null
    registros_horas?: HorasRegistro[]
}
type AtividadeTipo = 'plantio' | 'colheita' | 'fabricacao'
/** Resumo da atividade a que um registro de horas está ligado. */
interface HorasAtividade { id: string; tipo: AtividadeTipo; subtipo: string | null; data: string | null }
interface HorasRegistro {
    id: string
    horas: number
    nota: string | null
    data_trabalho: string | null
    atividade_id?: string | null
    atividade?: HorasAtividade | null
    created_at?: string
    creator?: CadastroPor | null
}
interface AtividadeManual {
    id: string
    tipo: 'gasto' | 'ganho'
    /** The lançamento's own title. Legacy rows double it as the category. */
    nome: string
    /** Nome da atividade avulsa dona (derivado da entidade; null → agrupa por nome). */
    categoria: string | null
    /** Id da entidade atividade_avulsa (null em lançamentos de espécie/produto). */
    atividade_avulsa_id?: string | null
    /** Sub-group label: stored free text or derived from a linked processo. */
    processo_rotulo: string | null
    /** Photos on this entry ({link id, url}) — cards aggregate the urls;
     *  the edit modal removes by link id. */
    imagens?: { id: string; url: string }[]
    processo_data: string | null
    valor: number
    data_atividade: string | null
    created_at?: string
    creator?: CadastroPor | null
    responsavel?: ResponsavelRef | null
    /** Venda manual (registrada pelo "+ Ganho" do card): unidades e preço
     *  unitário — valor = quantidade × valor_unitario. Nulos nos demais. */
    quantidade?: number | null
    valor_unitario?: number | null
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
/** Categoria do ledger (entidade) — vem do resumo mesmo vazia, com as fotos próprias. */
interface AtividadeAvulsaResumo { id: string; nome: string; imagens: { id: string; url: string }[] }
interface Resumo { total_geral: number; total_earned: number; frete?: ResumoFrete | null; from: string | null; to: string | null; por_especie: PorEspecie[]; atividades: AtividadeManual[]; atividades_avulsas?: AtividadeAvulsaResumo[] }

const message = useMessage()
const router = useRouter()
// Planta / produto artesanal cadastrados pelo "+ Atividade econômica" também
// vivem na aba Minha produção — o pai (MinhasPlantas) recarrega a lista ao
// receber isto, para a nova linha já estar lá quando o usuário trocar de aba.
const emit = defineEmits<{ (e: 'producao-criada', tipo: 'planta' | 'produto'): void }>()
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
interface AtividadeCategoria {
    nome: string
    /** Id da entidade atividade_avulsa — renomear/excluir/fotos operam por ele. */
    avulsaId: string | null
    gasto: number
    ganho: number
    entries: AtividadeManual[]
    imagens: string[]
    /** Fotos da PRÓPRIA entidade ({link id, url}) — o modal de editar remove pelo id. */
    imagensEntidade: { id: string; url: string }[]
}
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
    // Semente: as ENTIDADES do ledger (atividades_avulsas) — o backend persiste
    // a categoria na criação, então uma recém-criada (mesmo vazia) sobrevive ao
    // reload; as fotos da entidade entram no carrossel do card.
    for (const av of data.value?.atividades_avulsas ?? []) {
        const key = av.nome.trim().toLocaleLowerCase('pt-BR')
        map.set(key, {
            nome: av.nome, avulsaId: av.id, gasto: 0, ganho: 0, entries: [],
            imagens: av.imagens.map((f) => f.url).slice(0, 8),
            imagensEntidade: [...av.imagens],
        })
    }
    for (const a of atividades.value) {
        // Grouping key: the explicit categoria; legacy entries (categoria null)
        // group by nome, which then doubles as title and category.
        const catNome = (a.categoria ?? a.nome).trim()
        const key = catNome.toLocaleLowerCase('pt-BR')
        let c = map.get(key)
        if (!c) { c = { nome: catNome, avulsaId: a.atividade_avulsa_id ?? null, gasto: 0, ganho: 0, entries: [], imagens: [], imagensEntidade: [] }; map.set(key, c) }
        if (a.tipo === 'gasto') c.gasto += a.valor
        else c.ganho += a.valor
        for (const foto of a.imagens ?? []) {
            if (foto.url && c.imagens.length < 8 && !c.imagens.includes(foto.url)) c.imagens.push(foto.url)
        }
        c.entries.push(a)
    }
    // Same ordering rule as por_especie: overall financial footprint.
    return [...map.values()].sort((x, y) => (y.gasto + y.ganho) - (x.gasto + x.ganho))
})

// Period filter: quick presets ('7' | '30' | 'all') plus two independent single
// date pickers (Início / Fim). Two single pickers sidestep the daterange panel's
// fragile selecting-state machine that collapsed both ends onto one date.
type Preset = '7' | '30' | 'all' | 'custom'
// Default: os últimos 30 dias já selecionados — 'Tudo' continua a um toque.
const preset = ref<Preset>('30')
const _fim30 = new Date(); _fim30.setHours(0, 0, 0, 0)
const _ini30 = new Date(); _ini30.setHours(0, 0, 0, 0); _ini30.setDate(_ini30.getDate() - 29)
const fromDate = ref<number | null>(_ini30.getTime())
const toDate = ref<number | null>(_fim30.getTime())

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
/** Timestamp real (created_at) → "dd/mm/aa hh:mm" no fuso local. */
function fmtDateTime(d: string): string {
    return new Date(d).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' })
}
function fmtDate(d: string): string {
    // Calendar dates (@db.Date) arrive as "YYYY-MM-DD" or UTC midnight
    // ("…T00:00:00.000Z"); new Date(d) would shift them to the previous day
    // in UTC-3, so read the day straight from the string via dateMs. Real
    // timestamps (pedido/frete) keep the local-time conversion.
    const calendarOnly = /^\d{4}-\d{2}-\d{2}(T00:00:00(\.000)?Z)?$/.test(d)
    return (calendarOnly ? new Date(dateMs(d)) : new Date(d))
        .toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' })
}
// ISO date string → epoch ms of that DAY in local time. Date.parse would read
// "YYYY-MM-DD..." as UTC midnight, which shows the previous day in UTC-3.
function dateMs(d: string): number {
    const [y = 0, m = 1, day = 1] = d.slice(0, 10).split('-').map(Number)
    return new Date(y, m - 1, day).getTime()
}
// Route segment for each gasto target type (edit/remove of processo items).
const SEGMENT: Record<string, string> = {
    atividade: 'atividades',
    planta: 'plantas',
}
function rotuloTipo(t: string): string {
    return { plantio: 'Plantio', colheita: 'Colheita', fabricacao: 'Fabricação', atividade: 'Atividade', planta: 'Planta' }[t] ?? t
}
/** "Colheita · 12/08/26" / "Fabricação (secagem) · 03/09/26" — como o back rotula. */
function rotuloAtividade(a: { tipo: string; subtipo?: string | null; data?: string | null }): string {
    const base = a.subtipo ? `${rotuloTipo(a.tipo)} (${a.subtipo})` : rotuloTipo(a.tipo)
    return a.data ? `${base} · ${fmtDate(a.data)}` : base
}

// Widest value across BOTH gastos and ganhos — species and atividade
// categories alike → shared 100% reference so every red (expenditure) and
// green (earnings) bar on the screen is visually comparable.
// ── Ordenação da lista por espécie ───────────────────────────────────────────
// Clicking the active field flips direction; a new field starts descending
// (the "who moves the most money" view people usually want first).
type CampoOrdenacao = 'saldo' | 'gasto' | 'ganho' | 'valor_hora'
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
function valorDe(e: { total: number; earned: number }, campo: Exclude<CampoOrdenacao, 'valor_hora'>): number {
    return campo === 'saldo' ? e.earned - e.total : campo === 'gasto' ? e.total : e.earned
}
/** Shared comparator: chosen field/direction, then footprint desc, then name —
 *  the tie-breaks keep rows with equal values (lots of zeros) deterministic
 *  instead of appearing to ignore the sort. */
function compararLinhas(
    a: { total: number; earned: number; nome: string; valorHora?: number | null },
    b: { total: number; earned: number; nome: string; valorHora?: number | null },
): number {
    const dir = ordemAsc.value ? 1 : -1
    let porCampo: number
    if (ordenarPor.value === 'valor_hora') {
        // Sem horas registradas não há R$/h — essas linhas ficam por último nas
        // duas direções (null nunca "vence" um valor real), e se ordenam entre
        // si pelos tie-breaks de sempre.
        const av = a.valorHora ?? null
        const bv = b.valorHora ?? null
        if (av == null || bv == null) porCampo = av == null && bv == null ? 0 : av == null ? 1 : -1
        else porCampo = dir * (av - bv)
    } else {
        porCampo = dir * (valorDe(a, ordenarPor.value) - valorDe(b, ordenarPor.value))
    }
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
    /** R$/h do servidor (saldo ÷ horas); null sem horas — atividades avulsas não têm. */
    valorHora: number | null
}
const linhasOrdenadas = computed<LinhaOrdenada[]>(() => {
    const linhas: LinhaOrdenada[] = [
        ...(data.value?.por_especie ?? []).map((e) => ({
            chave: 'esp-' + (e.especie_id ?? e.produto_artesanal_id ?? e.produto_row_id ?? 'sem'),
            especie: e,
            total: e.total,
            earned: e.earned,
            nome: e.especie_nome_popular ?? e.especie_nome ?? '',
            valorHora: e.valor_hora ?? null,
        })),
        ...atividadeCategorias.value.map((c) => ({
            chave: 'atv-' + c.nome,
            atividade: c,
            total: c.gasto,
            earned: c.ganho,
            nome: c.nome,
            valorHora: null,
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

// ── "+ Atividade econômica" ──────────────────────────────────────────────────
// Um botão, três cadastros: planta ou produto artesanal (os mesmos POSTs da
// aba Minha produção — a linha aparece aqui porque o resumo semeia toda a
// produção) ou uma atividade avulsa (categoria só deste ledger).
const showNovaAtividade = ref(false)
const novaAtividadeNome = ref<string | null>(null)
useBackButtonClose(showNovaAtividade)
type NovaAtividadeTipo = 'planta' | 'produto' | 'avulsa'
const novaAtividadeTipo = ref<NovaAtividadeTipo>('planta')
const criandoProducao = ref(false)

// Planta: busca de espécie no catálogo compartilhado (mesmo endpoint do picker
// de Minha produção; espécie nova / variedade / GBIF ficam lá).
interface EspecieBusca { id: string; nome_cientifico: string | null; nomes_populares: string[] }
const novaPlantaEspecieId = ref<string | null>(null)
const novaPlantaNome = ref('')
const especieOpcoes = ref<{ label: string; value: string; especie: EspecieBusca }[]>([])
const especieBuscando = ref(false)
let especieBuscaTimer: ReturnType<typeof setTimeout> | null = null
function buscarEspecie(q: string) {
    if (especieBuscaTimer) clearTimeout(especieBuscaTimer)
    const termo = q.trim()
    if (termo.length < 2) { especieOpcoes.value = []; return }
    especieBuscaTimer = setTimeout(async () => {
        especieBuscando.value = true
        try {
            const res = await api.get(`/auth/especies/search?q=${encodeURIComponent(termo)}`)
            const lista: EspecieBusca[] = res.ok ? await res.json() : []
            especieOpcoes.value = lista.map((e) => ({
                value: e.id,
                especie: e,
                label: e.nomes_populares?.[0]
                    ? `${e.nomes_populares[0]}${e.nome_cientifico ? ` (${e.nome_cientifico})` : ''}`
                    : (e.nome_cientifico ?? e.id),
            }))
        } catch { especieOpcoes.value = [] }
        finally { especieBuscando.value = false }
    }, 250)
}
async function criarPlanta() {
    const opt = especieOpcoes.value.find((o) => o.value === novaPlantaEspecieId.value)
    if (!opt) return
    criandoProducao.value = true
    try {
        // Mesmo fallback de nome que Minha produção: apelido em branco → nome
        // popular → científico (o backend exige nome ≥ 2).
        const nome = novaPlantaNome.value.trim()
            || opt.especie.nomes_populares?.[0]
            || opt.especie.nome_cientifico
            || 'Minha planta'
        const body: Record<string, unknown> = { nome, especie_id: opt.value }
        if (novaAtividadeFotos.value.length) body.imagem_ids = novaAtividadeFotos.value.map((f) => f.id)
        const res = await api.post('/auth/plantas', body)
        const data = await res.json().catch(() => ({}))
        if (!res.ok) { message.error(data?.error ?? data?.details?.[0] ?? 'Erro ao cadastrar planta'); return }
        showNovaAtividade.value = false
        novaPlantaEspecieId.value = null
        novaPlantaNome.value = ''
        novaAtividadeFotos.value = []
        message.success(`Planta cadastrada — ela já aparece aqui e em ${grupoContexto.value ? 'Produção do grupo' : 'Minha produção'}.`)
        emit('producao-criada', 'planta')
        await load()
    } catch {
        message.error('Erro de conexão')
    } finally {
        criandoProducao.value = false
    }
}

// Produto artesanal: nome (≥ 2) + descrição opcional.
const novoProdutoNome = ref('')
const novoProdutoDescricao = ref('')
async function criarProdutoArtesanal() {
    const nome = novoProdutoNome.value.trim()
    if (nome.length < 2) return
    criandoProducao.value = true
    try {
        const body: Record<string, unknown> = { nome }
        if (novoProdutoDescricao.value.trim()) body.descricao = novoProdutoDescricao.value.trim()
        if (novaAtividadeFotos.value.length) body.imagem_ids = novaAtividadeFotos.value.map((f) => f.id)
        const res = await api.post('/auth/produtos-artesanais', body)
        const data = await res.json().catch(() => ({}))
        if (!res.ok) { message.error(data?.error ?? data?.details?.[0] ?? 'Erro ao cadastrar produto'); return }
        showNovaAtividade.value = false
        novoProdutoNome.value = ''
        novoProdutoDescricao.value = ''
        novaAtividadeFotos.value = []
        message.success(`Produto cadastrado — ele já aparece aqui e em ${grupoContexto.value ? 'Produção do grupo' : 'Minha produção'}.`)
        emit('producao-criada', 'produto')
        await load()
    } catch {
        message.error('Erro de conexão')
    } finally {
        criandoProducao.value = false
    }
}
function irParaProducao() {
    showNovaAtividade.value = false
    router.push({ name: 'plantas' })
}

// ── Fotos da nova atividade ─────────────────────────────────────────────────
// A category has no server row until its first lançamento, so photos picked in
// the "+ Atividade" modal upload right away (standalone imagem rows) and their
// ids wait client-side keyed by category name; salvarLancamento sends them
// with the category's FIRST lançamento, which links them server-side.
interface FotoPendente { id: string; url: string }
const novaAtividadeFotos = ref<FotoPendente[]>([])
const novaAtividadeEnviandoFoto = ref(false)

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

function abrirNovaAtividade(tipo?: NovaAtividadeTipo) {
    novaAtividadeNome.value = null
    novaAtividadeFotos.value = []
    novaPlantaEspecieId.value = null
    novaPlantaNome.value = ''
    especieOpcoes.value = []
    novoProdutoNome.value = ''
    novoProdutoDescricao.value = ''
    // O tipo vem do botão do menu inferior que abriu o modal. Sem argumento
    // (chamada legada/testes): planta — salvo na lente de grupo sem
    // `producao / gerenciar`, onde só a atividade avulsa está disponível.
    novaAtividadeTipo.value = tipo ?? ((!grupoContexto.value || podeGerenciar('producao')) ? 'planta' : 'avulsa')
    showNovaAtividade.value = true
}

async function criarAtividade() {
    const nome = novaAtividadeNome.value?.trim()
    if (!nome) return
    const key = nome.toLocaleLowerCase('pt-BR')
    const jaExiste = atividadeCategorias.value.some((c) => c.nome.toLocaleLowerCase('pt-BR') === key)
    // A categoria nasce como ENTIDADE no backend (find-or-create) — nada de
    // estado pendente no cliente; as fotos do modal colam direto nela.
    criandoProducao.value = true
    try {
        const res = await api.post('/auth/gastos/atividades-avulsas', {
            nome,
            imagem_ids: novaAtividadeFotos.value.length ? novaAtividadeFotos.value.map((f) => f.id) : undefined,
        })
        if (!(await respostaOk(res))) return
        novaAtividadeFotos.value = []
        showNovaAtividade.value = false
        message.success(jaExiste
            ? 'Essa atividade já existe — use “+ Gasto” ou “+ Ganho” no card dela.'
            : 'Atividade criada — abra “Detalhes” nela para registrar um gasto ou ganho.')
        await load()
    } catch {
        message.error('Erro de conexão')
    } finally {
        criandoProducao.value = false
    }
}

// ── Edit modal for manual lançamentos (add flows live in Novo gasto/ganho) ──
const showAtividadeModal = ref(false)
const salvandoAtividade = ref(false)
useBackButtonClose(showAtividadeModal)
const atividadeForm = ref<{ tipo: 'gasto' | 'ganho'; nome: string | null; valor: number | null; data: number | null; editId: string | null; fotos: { id: string; url: string }[]; quantidade: number | null; valorUnitario: number | null; responsavelPessoaId?: string | null }>(
    { tipo: 'gasto', nome: null, valor: null, data: null, editId: null, fotos: [], quantidade: null, valorUnitario: null, responsavelPessoaId: null },
)
/** Editing a venda manual: the form edits units × price, valor is derived. */
const editandoVenda = computed(() => atividadeForm.value.tipo === 'ganho' && atividadeForm.value.quantidade != null)
const editVendaTotal = computed(() => (editandoVenda.value && atividadeForm.value.valor) || 0)

// "✎ editar" on a manual lançamento — prefilled, submit PUTs.
function abrirEditarAtividade(a: AtividadeManual) {
    atividadeForm.value = {
        tipo: a.tipo,
        nome: a.nome,
        valor: a.valor,
        data: a.data_atividade ? dateMs(a.data_atividade) : null,
        editId: a.id,
        fotos: [...(a.imagens ?? [])],
        quantidade: a.quantidade ?? null,
        valorUnitario: a.valor_unitario ?? null,
        responsavelPessoaId: a.responsavel?.id ?? null,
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
// atividade — plantio/colheita/fabricação, picked or created inline) or from an
// atividade avulsa ("categoria": free-text sub-label, picked
// from the category's existing labels or typed new).
interface AlvoOption { tipo: string; id: string; rotulo: string; data: string | null }
const showNovoGasto = ref(false)
const showNovoGanho = ref(false)
useBackButtonClose(showNovoGasto)
useBackButtonClose(showNovoGanho)
// Dropdown do alvo no modal '+ gasto', controlado: aberto, ele entra na pilha
// do Voltar acima do modal — no celular o Voltar fecha SÓ a lista (o modal fica;
// o próximo Voltar fecha o modal). O clique fora continua sendo o n-select quem
// fecha, emitindo update:show=false, que também tira a lista da pilha.
const alvoDropdownAberto = ref(false)
useBackButtonClose(alvoDropdownAberto)
// Modal fechado com a lista aberta (Cancelar, salvar) — solta a lista da pilha
// pra o próximo Voltar não ser consumido por um dropdown que nem existe mais.
watch(showNovoGasto, (aberto) => { if (!aberto) alvoDropdownAberto.value = false })
const salvandoLanc = ref(false)
const lancForm = ref<{
    tipo: 'gasto' | 'ganho'
    contexto: 'grupo' | 'categoria'
    especieId: string | null
    produtoArtesanalId: string | null
    categoria: string | null
    /** 'atividade:<id>' | 'planta:<id>' for real targets; free label in categoria context. */
    alvo: string | null
    titulo: string | null
    valor: number | null
    data: number | null
    /** Venda (ganho no card de produto/planta): unidades × preço unitário. */
    quantidade: number | null
    valorUnitario: number | null
    /** D42: de quem é o lançamento (pessoa do grupo); só sob a lente. */
    responsavelPessoaId?: string | null
}>({ tipo: 'gasto', contexto: 'categoria', especieId: null, produtoArtesanalId: null, categoria: null, alvo: null, titulo: null, valor: null, data: null, quantidade: null, valorUnitario: null, responsavelPessoaId: null })
/** Whether the open ganho modal is the venda form (product/plant card). */
const ehVenda = computed(() => lancForm.value.contexto === 'grupo' && lancForm.value.tipo === 'ganho')
/** Total of the venda form — lives in lancForm.valor, kept in sync by vendaCampo. */
const vendaTotal = computed(() => (ehVenda.value && lancForm.value.valor) || 0)
/** Quantidade × preço unitário = total: whichever field the person edits,
 *  the dependent one follows — typing the total derives the unit price,
 *  typing the unit price derives the total, changing the quantity keeps
 *  the unit price and recomputes the total. */
function vendaCampo(
    f: { quantidade: number | null; valorUnitario: number | null; valor: number | null },
    campo: 'quantidade' | 'valorUnitario' | 'valor',
    v: number | null,
) {
    f[campo] = v
    const r2 = (n: number) => Math.round(n * 100) / 100
    if (campo === 'valor') {
        f.valorUnitario = f.quantidade && v ? r2(v / f.quantidade) : null
    } else {
        f.valor = f.quantidade && f.valorUnitario ? r2(f.quantidade * f.valorUnitario) : null
    }
}
const lancAlvoNome = ref<string | null>(null)
const alvoOptions = ref<{ label: string; value: string }[]>([])
const alvosLoading = ref(false)

function abrirLancamentoGrupo(e: PorEspecie, tipo: 'gasto' | 'ganho') {
    const hoje = new Date(); hoje.setHours(0, 0, 0, 0)
    lancForm.value = {
        tipo, contexto: 'grupo',
        especieId: e.especie_id, produtoArtesanalId: e.produto_artesanal_id,
        categoria: null, alvo: null, titulo: null, valor: null, data: hoje.getTime(),
        quantidade: tipo === 'ganho' ? 1 : null, valorUnitario: null,
        responsavelPessoaId: null,
    }
    lancAlvoNome.value = e.especie_nome_popular || e.especie_nome || null
    ;(tipo === 'gasto' ? showNovoGasto : showNovoGanho).value = true
    carregarAlvos()
}

// ── Horas trabalhadas ("+ hr trabalhada" no card) ───────────────────────────
// Só tempo. O R$/h vem do servidor (saldo ÷ horas) — nunca é pedido aqui.
const showHoras = ref(false)
useBackButtonClose(showHoras)
// Dropdown da atividade no modal '+ hr trabalhada', controlado — mesma receita
// do select de alvo do '+ gasto': aberto, entra na pilha do Voltar acima do
// modal (Voltar fecha SÓ a lista); o clique fora continua sendo o n-select quem
// fecha, emitindo update:show=false, que também tira a lista da pilha.
const horasAtividadeDropdownAberto = ref(false)
useBackButtonClose(horasAtividadeDropdownAberto)
// Modal fechado com a lista aberta — solta a lista da pilha pra o próximo
// Voltar não ser consumido por um dropdown que nem existe mais.
watch(showHoras, (aberto) => { if (!aberto) horasAtividadeDropdownAberto.value = false })
const salvandoHoras = ref(false)
const horasAlvoNome = ref<string | null>(null)
const horasForm = ref<{ editId: string | null; especieId: string | null; produtoArtesanalId: string | null; horas: number | null; data: number | null; nota: string | null; atividadeId: string | null }>(
    { editId: null, especieId: null, produtoArtesanalId: null, horas: null, data: null, nota: null, atividadeId: null },
)
/** Atividades (plantio/colheita/fabricação) da espécie/produto da linha, para
 *  o seletor opcional do formulário de horas. Mesma fonte dos alvos de gasto,
 *  filtrada a tipo 'atividade' (plantas não recebem horas). */
const horasAtividadeOptions = ref<{ label: string; value: string }[]>([])
const horasAtividadesLoading = ref(false)
async function carregarAtividadesHoras() {
    const f = horasForm.value
    horasAtividadeOptions.value = []
    if (!f.especieId && !f.produtoArtesanalId) return
    horasAtividadesLoading.value = true
    try {
        const params = new URLSearchParams()
        if (f.especieId) params.set('especie_id', f.especieId)
        else if (f.produtoArtesanalId) params.set('produto_artesanal_id', f.produtoArtesanalId)
        const res = await api.get(`/auth/gastos/alvos?${params}`)
        if (res.ok) {
            const alvos: AlvoOption[] = await res.json()
            horasAtividadeOptions.value = alvos
                .filter((a) => a.tipo === 'atividade')
                .map((a) => ({ label: a.data ? `${a.rotulo} · ${fmtDate(a.data)}` : a.rotulo, value: a.id }))
        }
    } catch {
        /* silent — o seletor fica vazio; o vínculo é opcional */
    } finally {
        horasAtividadesLoading.value = false
    }
}
function fmtHoras(h: number): string {
    const n = Math.round(h * 100) / 100
    return `${n.toLocaleString('pt-BR')} h`
}
function abrirNovoHoras(e: PorEspecie) {
    const hoje = new Date(); hoje.setHours(0, 0, 0, 0)
    horasForm.value = { editId: null, especieId: e.especie_id, produtoArtesanalId: e.produto_artesanal_id, horas: null, data: hoje.getTime(), nota: null, atividadeId: null }
    horasAlvoNome.value = e.especie_nome_popular || e.especie_nome || null
    showHoras.value = true
    carregarAtividadesHoras()
}
function abrirEditarHoras(e: PorEspecie, h: HorasRegistro) {
    horasForm.value = {
        editId: h.id, especieId: e.especie_id, produtoArtesanalId: e.produto_artesanal_id,
        horas: h.horas, data: h.data_trabalho ? dateMs(h.data_trabalho) : null, nota: h.nota,
        atividadeId: h.atividade_id ?? h.atividade?.id ?? null,
    }
    horasAlvoNome.value = e.especie_nome_popular || e.especie_nome || null
    showHoras.value = true
    carregarAtividadesHoras()
}
async function salvarHoras() {
    const f = horasForm.value
    if (!f.horas || f.horas <= 0) return
    salvandoHoras.value = true
    try {
        const body = { horas: f.horas, nota: f.nota?.trim() || null, data_trabalho: f.data ? localISO(f.data) : null }
        const res = f.editId
            // Na edição, atividade_id vai sempre: null desvincula.
            ? await api.put(`/auth/gastos/horas/${f.editId}`, { ...body, atividade_id: f.atividadeId })
            // Só o alvo preenchido: o schema é xor(especie_id, produto_artesanal_id)
            // e o Joi conta chave com null como presente → 'Dados de entrada inválidos'.
            // atividade_id só quando escolhida (o back deriva espécie/produto dela).
            : await api.post('/auth/gastos/horas', {
                ...body,
                ...(f.especieId ? { especie_id: f.especieId } : { produto_artesanal_id: f.produtoArtesanalId }),
                ...(f.atividadeId ? { atividade_id: f.atividadeId } : {}),
            })
        if (!(await respostaOk(res))) return
        message.success(f.editId ? 'Horas atualizadas' : 'Horas registradas')
        showHoras.value = false
        await load()
    } catch {
        message.error('Erro de conexão')
    } finally {
        salvandoHoras.value = false
    }
}

function abrirLancamentoCategoria(c: AtividadeCategoria, tipo: 'gasto' | 'ganho') {
    const hoje = new Date(); hoje.setHours(0, 0, 0, 0)
    lancForm.value = {
        tipo, contexto: 'categoria',
        especieId: null, produtoArtesanalId: null,
        categoria: c.nome, alvo: null, titulo: null, valor: null, data: hoje.getTime(),
        quantidade: null, valorUnitario: null,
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
    const venda = ehVenda.value
    if (venda ? !vendaTotal.value : (!titulo || !f.valor)) return
    salvandoLanc.value = true
    // D42: "de quem é" só existe sob a lente; fora dela o campo nem vai.
    const resp = grupoContexto.value ? { responsavel_pessoa_id: f.responsavelPessoaId ?? null } : {}
    try {
        let ok: boolean
        if (venda) {
            // Venda manual no card: mesmo lançamento manual (ganho), mas com
            // quantidade e preço unitário — o resumo mostra como uma venda.
            ok = await respostaOk(await api.post('/auth/gastos/atividades', {
                tipo: 'ganho',
                nome: titulo || 'Venda',
                valor: vendaTotal.value,
                quantidade: f.quantidade,
                valor_unitario: f.valorUnitario,
                data_atividade: f.data ? localISO(f.data) : null,
                especie_id: f.especieId,
                produto_artesanal_id: f.produtoArtesanalId,
                ...resp,
            }))
        } else if (f.contexto === 'categoria') {
            ok = await respostaOk(await api.post('/auth/gastos/atividades', {
                tipo: f.tipo,
                nome: titulo,
                categoria: f.categoria,
                processo_rotulo: f.alvo?.trim() || null,
                valor: f.valor,
                data_atividade: f.data ? localISO(f.data) : null,
                ...resp,
            }))
        } else {
            // Resolve the alvo: an existing 'tipo:id' option, a typed-new
            // fabricação title (creates a bare atividade), or none at all.
            let alvoTipo: string | null = null
            let alvoId: string | null = null
            const alvo = f.alvo?.trim() || null
            if (alvo) {
                const m = alvo.match(/^(atividade|planta):(.+)$/)
                if (m && alvoOptions.value.some((o) => o.value === alvo)) {
                    alvoTipo = m[1] ?? null; alvoId = m[2] ?? null
                } else {
                    const res = await api.post('/auth/gastos/alvos/atividades', {
                        titulo: alvo,
                        especie_id: f.especieId,
                        produto_artesanal_id: f.produtoArtesanalId,
                    })
                    if (!(await respostaOk(res))) return
                    const novo = await res.json()
                    alvoTipo = 'atividade'; alvoId = novo.id
                }
            }
            if (alvoTipo && alvoId && f.tipo === 'gasto') {
                // A gasto on a concrete processo is a real gasto row — it lands
                // inside that processo's drawer with the other gasto items.
                ok = await respostaOk(await api.post(`/auth/${SEGMENT[alvoTipo]}/${alvoId}/gastos`, {
                    nome: titulo,
                    valor: f.valor,
                    data_gasto: f.data ? localISO(f.data) : null,
                    ...resp,
                }))
            } else {
                const body: Record<string, unknown> = {
                    tipo: f.tipo,
                    nome: titulo,
                    valor: f.valor,
                    data_atividade: f.data ? localISO(f.data) : null,
                    especie_id: f.especieId,
                    produto_artesanal_id: f.produtoArtesanalId,
                    ...resp,
                }
                if (alvoTipo && alvoId) body[`${alvoTipo}_id`] = alvoId
                ok = await respostaOk(await api.post('/auth/gastos/atividades', body))
            }
        }
        if (!ok) return
        message.success(venda ? 'Venda adicionada' : f.tipo === 'gasto' ? 'Gasto adicionado' : 'Ganho adicionado')
        showNovoGasto.value = false
        showNovoGanho.value = false
        await load()
    } catch {
        message.error('Erro de conexão')
    } finally {
        salvandoLanc.value = false
    }
}

/** Header label for a species drawer: "2 processos · 1 venda · 3 lançamentos · 2 horas". */
function detalheLabel(e: PorEspecie): string {
    const parts: string[] = []
    if (e.processos.length) parts.push(`${e.processos.length} ${e.processos.length === 1 ? 'processo' : 'processos'}`)
    if (e.vendas.length) parts.push(`${e.vendas.length} ${e.vendas.length === 1 ? 'venda' : 'vendas'}`)
    const n = e.atividades?.length ?? 0
    if (n) parts.push(`${n} ${n === 1 ? 'lançamento' : 'lançamentos'}`)
    // Lente de grupo: sem horas (D42).
    const h = grupoContexto.value ? 0 : (e.registros_horas?.length ?? 0)
    if (h) parts.push(`${h} ${h === 1 ? 'registro de horas' : 'registros de horas'}`)
    return parts.join(' · ')
}

async function salvarAtividade() {
    const f = atividadeForm.value
    const nome = f.nome?.trim()
    const venda = editandoVenda.value
    if (!nome || !f.editId || (venda ? !editVendaTotal.value : !f.valor)) return
    salvandoAtividade.value = true
    try {
        const res = await api.put(`/auth/gastos/atividades/${f.editId}`, {
            tipo: f.tipo,
            nome,
            valor: venda ? editVendaTotal.value : f.valor,
            // Venda → keep the pair in sync; anything else → clear it (a venda
            // switched to gasto sheds its units/price).
            quantidade: venda ? f.quantidade : null,
            valor_unitario: venda ? f.valorUnitario : null,
            data_atividade: f.data ? localISO(f.data) : null,
            // D42: null limpa (volta a 'do grupo'); só sob a lente.
            ...(grupoContexto.value ? { responsavel_pessoa_id: f.responsavelPessoaId ?? null } : {}),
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
    { tipo: 'atividade', alvoId: '', id: '', nome: null, valor: null, data: null, descricao: null },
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

// ── Rename a produto artesanal in place (pencil on its row title) ────────────
const renomearPa = ref<{ id: string | null; nome: string; salvando: boolean }>({ id: null, nome: '', salvando: false })
function abrirRenomearPa(e: PorEspecie) {
    renomearPa.value = { id: e.produto_artesanal_id, nome: e.especie_nome_popular || e.especie_nome || '', salvando: false }
}
function cancelarRenomearPa() {
    renomearPa.value = { id: null, nome: '', salvando: false }
}
async function salvarRenomearPa() {
    const { id, nome } = renomearPa.value
    const novo = nome.trim()
    if (!id || novo.length < 2 || renomearPa.value.salvando) return
    renomearPa.value.salvando = true
    try {
        const res = await api.put(`/auth/produtos-artesanais/${id}/nome`, { nome: novo })
        if (!(await respostaOk(res))) return
        message.success('Produto renomeado')
        cancelarRenomearPa()
        await load()
    } catch {
        message.error('Erro de conexão')
    } finally {
        renomearPa.value.salvando = false
    }
}

// ── Rename an atividade avulsa (a entidade renomeia num UPDATE só) ───────────
const showRenomearCategoria = ref(false)
const renomeando = ref(false)
useBackButtonClose(showRenomearCategoria)
const renomearForm = ref<{ antigo: string; nome: string | null; avulsaId: string | null }>({ antigo: '', nome: null, avulsaId: null })

// Photos shown in THIS modal — each entry remembers where it lives (the
// entity itself, or a lançamento of the category) so the × can undo it.
type FotoRenomear = { id: string; url: string; lancamentoId: string | null }
const renomearFotos = ref<FotoRenomear[]>([])
const renomearFotoOcupada = ref(false)

function abrirRenomearCategoria(c: AtividadeCategoria) {
    renomearForm.value = { antigo: c.nome, nome: c.nome, avulsaId: c.avulsaId }
    // Seed with the atividade's CURRENT photos — the same thing Mercado's
    // edit-anúncio modal does. Both sources the card draws from, tagged so the
    // × knows how to undo: entity photos (lancamentoId null) detach on the
    // avulsa endpoint; lançamento photos detach on the lançamento's.
    const vistos = new Set<string>()
    const fotos: FotoRenomear[] = []
    for (const img of c.imagensEntidade) {
        if (!img.url || vistos.has(img.id)) continue
        vistos.add(img.id)
        fotos.push({ id: img.id, url: img.url, lancamentoId: null })
    }
    for (const e of c.entries) {
        for (const img of e.imagens ?? []) {
            if (!img.url || vistos.has(img.id)) continue
            vistos.add(img.id)
            fotos.push({ id: img.id, url: img.url, lancamentoId: e.id })
        }
    }
    renomearFotos.value = fotos
    showRenomearCategoria.value = true
}

async function onFotoRenomear(e: Event) {
    const input = e.target as HTMLInputElement
    const files = Array.from(input.files ?? [])
    input.value = ''
    if (!files.length) return
    // Fotos novas colam na ENTIDADE — são da categoria, não de um lançamento.
    const avulsaId = renomearForm.value.avulsaId
    if (!avulsaId) { message.error('Recarregue a tela e tente de novo'); return }
    renomearFotoOcupada.value = true
    try {
        for (const f of files) {
            try {
                const enviada = await uploadFotoAtividade(f)
                const res = await api.post(`/auth/gastos/atividades-avulsas/${avulsaId}/imagens`, { imagem_id: enviada.id })
                const link = await res.json().catch(() => ({}))
                if (!res.ok) { message.error(link?.error ?? 'Falha ao anexar foto'); continue }
                renomearFotos.value.push({ id: link.id as string, url: (link.url as string) ?? enviada.url, lancamentoId: null })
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
            const avulsaId = renomearForm.value.avulsaId
            if (!avulsaId) { message.error('Recarregue a tela e tente de novo'); return }
            const res = await api.delete(`/auth/gastos/atividades-avulsas/${avulsaId}/imagens/${foto.id}`)
            if (!res.ok && res.status !== 204) { message.error('Falha ao remover foto'); return }
        }
        renomearFotos.value.splice(i, 1)
    } catch { message.error('Erro de conexão') }
    finally { renomearFotoOcupada.value = false }
}

async function salvarRenomearCategoria() {
    const antigo = renomearForm.value.antigo
    const novo = renomearForm.value.nome?.trim()
    if (!novo || novo === antigo) { showRenomearCategoria.value = false; return }
    const avulsaId = renomearForm.value.avulsaId
    if (!avulsaId) { message.error('Recarregue a tela e tente de novo'); return }
    renomeando.value = true
    try {
        // Um UPDATE só na entidade — os lançamentos apontam por id.
        const res = await api.put(`/auth/gastos/atividades-avulsas/${avulsaId}`, { nome: novo })
        if (!(await respostaOk(res))) return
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
    | { kind: 'categoria'; nome: string; avulsaId: string | null }
    | { kind: 'horas'; id: string }
    | { kind: 'produto'; id: string; nome: string }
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
    if (alvo?.kind === 'horas') return 'O registro de horas será apagado de vez — horas não passam pelos excluídos.'
    if (alvo?.kind === 'produto') return `“${alvo.nome}” será excluído — some daqui e de Minha produção. Você pode recuperá-lo depois.`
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

function abrirConfirmRemoverHoras(id: string) {
    removerAlvo.value = { kind: 'horas', id }
    showConfirmRemover.value = true
}

function abrirConfirmRemoverCategoria(c: AtividadeCategoria) {
    removerAlvo.value = { kind: 'categoria', nome: c.nome, avulsaId: c.avulsaId }
    showConfirmRemover.value = true
}

function abrirConfirmRemoverProduto(e: PorEspecie) {
    if (!e.produto_artesanal_id) return
    removerAlvo.value = { kind: 'produto', id: e.produto_artesanal_id, nome: e.especie_nome_popular || e.especie_nome || 'este produto' }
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
        } else if (alvo.kind === 'horas') {
            const res = await api.delete(`/auth/gastos/horas/${alvo.id}`)
            if (!res.ok) { message.error('Erro ao apagar o registro de horas'); return false }
            message.success('Registro de horas apagado')
        } else if (alvo.kind === 'produto') {
            // Mesmo soft-delete do card em Minha produção; o pai escuta
            // producao-criada para recarregar a lista de produtos de lá.
            const res = await api.delete(`/auth/produtos-artesanais/${alvo.id}`)
            if (!res.ok) { message.error('Erro ao excluir o produto'); return false }
            message.success('Produto excluído')
            emit('producao-criada', 'produto')
        } else {
            // Uma chamada só: o backend exclui a entidade e move os
            // lançamentos dela para os excluídos, em transação.
            if (!alvo.avulsaId) { message.error('Recarregue a tela e tente de novo'); return false }
            const res = await api.delete(`/auth/gastos/atividades-avulsas/${alvo.avulsaId}`)
            if (!res.ok && res.status !== 204) { message.error('Erro ao remover a atividade'); return false }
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
.pa-renomear {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
}
.pa-renomear .n-input { flex: 1 1 160px; }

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
    color: var(--cor-link);
    text-decoration: none;
}
.frete-entregador-link:hover { text-decoration: underline; }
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
/* Lente de grupo: cinco botões com rótulos de duas linhas — 20px a mais
   para o texto não encostar no ícone. */
.bottom-action-bar.lens-grupo { height: 84px; }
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
    /* Âncora da lixeira do produto (.pa-excluir-topo). */
    position: relative;
}
/* Excluir produto — canto superior direito do card. */
.pa-excluir-topo {
    position: absolute;
    top: 10px;
    right: 12px;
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
    /* 40px acima e 60px abaixo do "+ foto" — separa o bloco de fotos do resto do form. */
    margin-top: 40px;
    margin-bottom: 60px;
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
/* Divisória fechando a lista de detalhes — o último drawer ganha a mesma
   linha horizontal que separa os irmãos acima dele, antes dos botões de
   adicionar. */
.especie-processos :deep(.n-collapse-item:last-child) {
    border-bottom: 1px solid rgba(255, 255, 255, 0.12);
    /* Respiro entre o fim do último drawer e a linha que fecha a lista. */
    padding-bottom: 25px;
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
    height: 10px;
    border-radius: 5px;
    background: rgba(255, 255, 255, 0.1);
    overflow: hidden;
}
.bar-fill {
    height: 100%;
    border-radius: 5px;
    transition: width 0.3s ease;
    /* Cores fixas: o force-dark do Chrome e o "economia de tinta" de alguns
       navegadores não devem reescrever o gradiente. */
    color-scheme: dark;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
}
/* Barras em tom CLARO de ponta a ponta — o gradiente antigo saía de um tom
   escuro (#b34040 / #36ad6a) e, em celular com tela menos brilhante, a barra
   praticamente sumia no fundo. O mesmo #ff7a7a / #63e2b7 dos valores, com um
   leve brilho na ponta. */
.bar-gasto { background: linear-gradient(90deg, #ff7a7a, #ffa3a3); }
.bar-earn { background: linear-gradient(90deg, #63e2b7, #9df0d3); }
/* Saldo: mesma cor cheia (nada de opacity, que era o que a apagava) — o que a
   distingue das barras de gasto/ganho é a listra diagonal. */
.bar-saldo {
    background-image: repeating-linear-gradient(
        135deg,
        rgba(0, 0, 0, 0.22) 0 4px,
        transparent 4px 8px
    ), linear-gradient(90deg, #63e2b7, #9df0d3);
}
.bar-saldo.bar-gasto {
    background-image: repeating-linear-gradient(
        135deg,
        rgba(0, 0, 0, 0.22) 0 4px,
        transparent 4px 8px
    ), linear-gradient(90deg, #ff7a7a, #ffa3a3);
}
.especie-nome {
    display: flex;
    flex-direction: column;
    gap: 1px;
    word-break: break-word;
    /* Título e subtítulo centralizados no card. */
    text-align: center;
}
/* Same row recipe as .filtro-presets (7 dias / 30 dias / Tudo). */
.ordenar-linha {
    display: flex;
    gap: 8px;
    justify-content: space-around;
    margin: 14px 0 20px;
}
/* Botão "Valor da hora" — linha própria com 30px de respiro acima e abaixo. */
.ordenar-valor-hora {
    display: flex;
    justify-content: center;
    margin: 30px 0;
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
.proc-fabricacao { background: rgba(91, 141, 239, 0.25); }
.proc-atividade { background: rgba(91, 141, 239, 0.25); }
.proc-link { font-size: 0.78rem; color: #63e2b7; text-decoration: none; margin-left: 2px; }
.proc-link:hover { text-decoration: underline; }
.horas-item-atividade { font-size: 0.8rem; color: #63e2b7; text-decoration: none; }
.horas-item-atividade:hover { text-decoration: underline; }
.proc-venda { background: rgba(99, 226, 183, 0.3); }
/* Horas trabalhadas: neutro — tempo, não dinheiro. */
.proc-horas { background: rgba(255, 255, 255, 0.18); }
.proc-rotulo { font-weight: 600; }
.proc-especie { font-style: italic; opacity: 0.75; font-size: 0.88em; }
.proc-data { opacity: 0.55; font-size: 0.82em; }
.proc-total {
    font-variant-numeric: tabular-nums;
}
.venda-form-linha { display: flex; gap: 8px; }
.venda-form-linha .campo { flex: 1; min-width: 0; }
.venda-form-linha .campo-largo { flex: 1.4; }
/* Título dos modais no desenho dos botões que os abrem (+ gasto / + hr
   trabalhada / + ganho): ícone grande em cima, dizeres menores embaixo,
   centralizados; o alvo (espécie/produto) vira uma linha discreta. Mesmo
   desenho do .modal-titulo-menu dos modais de cadastro em MinhasPlantas. */
.modal-titulo-menu {
    width: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 3px;
}
.modal-titulo-menu-texto {
    font-size: 0.85rem;
    font-weight: 600;
}
.modal-titulo-menu-alvo {
    font-size: 0.75rem;
    font-weight: 400;
    opacity: 0.6;
    /* O nome do produto/planta fica neutro (branco esmaecido) mesmo quando o
       título ao redor carrega a cor de gasto/ganho. */
    color: #fff;
}
/* Mesmo código de cores dos botões e dos valores da tela: gasto vermelho,
   ganho verde (val-gasto/val-earn); horas fica neutro. */
.modal-titulo-gasto { color: #ff7a7a; }
.modal-titulo-ganho { color: #63e2b7; }
/* Botões "+ gasto / + hr trabalhada / + ganho" no mesmo desenho do título dos
   modais que abrem: ícone em cima, dizeres menores embaixo. O n-button small
   tem altura fixa — libera pra coluna caber. */
.atv-add-btn {
    height: auto;
    padding: 6px 10px;
}
.atv-add-btn-inner {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 3px;
    font-size: 0.72rem;
}
/* Rodapé de ações dos modais (Cancelar + salvar/criar): 30px de respiro acima
   da linha e rótulos em negrito. */
.modal-acoes {
    margin-top: 30px;
}
.modal-acoes :deep(.n-button) {
    font-weight: bold;
}
/* Label above the box, outside it. <label> wraps so a tap on the text focuses the input. */
.campo { display: flex; flex-direction: column; gap: 4px; }
/* 30px acima do rótulo — separa o campo do input anterior no modal
   (soma ao gap do .atividade-form). */
.campo-rotulo { font-size: 0.82em; opacity: 0.75; margin-top: 30px; }
.campo :deep(.n-input-number), .campo :deep(.n-input) { width: 100%; }

.venda-line {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    padding: 1px 0;
}
/* Lente de grupo: quem cadastrou o item e quando — a mesma tag dos cards
   de planta/produto em Nossa produção. */
.cadastrado-por {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    flex-wrap: wrap;
    gap: 6px;
    font-size: 12px;
    opacity: 0.85;
    margin: 2px 0;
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
    /* Título centralizado; lápis/lixeira ficam colados a ele. */
    justify-content: center;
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
/* Ícones em máscara dos botões do menu inferior de MinhasPlantas — mesmos
   assets públicos, replicados aqui porque as classes de lá são scoped. */
.planta-solo-icon {
    display: inline-block;
    width: 100%;
    height: 100%;
    background-color: currentColor;
    -webkit-mask: url('/planta_solo.svg') no-repeat center / contain;
    mask: url('/planta_solo.svg') no-repeat center / contain;
}
.produto-artesanal-icon {
    display: inline-block;
    width: 100%;
    height: 100%;
    background-color: currentColor;
    -webkit-mask: url('/handmade.png') no-repeat center / contain;
    mask: url('/handmade.png') no-repeat center / contain;
}
.nova-producao-dica {
    font-size: 0.82em;
    opacity: 0.7;
    text-align: center;
}
.nova-producao-dica a { color: #63e2b7; }
.especie-sem-lancamento {
    font-size: 0.85em;
    opacity: 0.65;
    font-style: italic;
    padding: 4px 2px 6px;
}
.especie-horas {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: center;
    text-align: center;
    gap: 4px 8px;
    margin: 20px 0;
    font-size: 0.9em;
    opacity: 0.9;
}
.especie-horas-sep { opacity: 0.5; }
.horas-lista {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin: 8px 0 4px;
}
.horas-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 6px 10px;
    border-radius: 8px;
    background: rgba(127, 127, 127, 0.08);
    font-size: 0.9em;
}
.horas-item-main {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 4px 10px;
    min-width: 0;
}
.horas-item-horas { font-weight: 600; }
.horas-item-nota { opacity: 0.85; }
/* Data do registro sempre na linha de baixo (o main tem flex-wrap). */
.horas-item-main > .proc-item-data { flex-basis: 100%; }
.horas-dica {
    font-size: 0.82em;
    opacity: 0.7;
}
.atv-add-row {
    display: flex;
    justify-content: space-around;
    /* Respiro entre a divisória que fecha os detalhes e os botões de adicionar. */
    margin-top: 24px;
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
