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
        <!-- "Minhas finanças" dentro do grupo: a parte de quem olha (2026-11-28). -->
        <AcessoTag v-else-if="grupoContexto" :nivel="null" so-voce />
        <TituloSticky
            :texto="grupoContexto && modo === 'grupo' ? 'Finanças do grupo' : 'Minhas finanças'"
            :icone="grupoContexto && modo === 'grupo' ? 'financas-grupo' : 'financas-minhas'"
        />

        <!-- Filtro de período: presets rápidos + intervalo personalizado.
             Fica SEMPRE montado (fora do v-if de loading) — senão o date-picker
             desmonta no meio de uma seleção de intervalo, perdendo a 1ª data.
             2026-10-27 (pedido da operadora): vai para a faixa fixa do topo,
             logo abaixo do título da aba, pelo mesmo caminho do TituloSticky
             (teleport para #app-filtro-slot em App.vue). Sem o slot (testes,
             casca de visitante), fica no lugar. -->
        <Teleport :to="alvoFiltro ?? 'body'" :disabled="!alvoFiltro">
            <div v-if="!(modo === 'grupo' && semAcessoFinanceiro)" class="gastos-filtro" :class="{ 'gastos-filtro--faixa': !!alvoFiltro }" data-test="gastos-filtro">
                <div class="filtro-presets" role="group" aria-label="Período">
                    <n-button size="small" :aria-pressed="preset === '7'" :type="preset === '7' ? 'primary' : 'default'" @click="applyPreset(7)">7 dias</n-button>
                    <n-button size="small" :aria-pressed="preset === '30'" :type="preset === '30' ? 'primary' : 'default'" @click="applyPreset(30)">30 dias</n-button>
                    <n-button size="small" :aria-pressed="preset === 'all'" :type="preset === 'all' ? 'primary' : 'default'" @click="applyPreset('all')">Tudo</n-button>
                </div>
                <div class="filtro-datas">
                    <label class="filtro-data">
                        <span class="sr-only">Início do período</span>
                        <n-date-picker
                            v-model:value="fromDate"
                            type="date"
                            size="small"
                            clearable
                            input-readonly
                            format="dd/MM/yyyy"
                            placeholder="Início"
                            @update:value="onDateChange"
                        />
                    </label>
                    <span class="filtro-sep">→</span>
                    <label class="filtro-data">
                        <span class="sr-only">Fim do período</span>
                        <n-date-picker
                            v-model:value="toDate"
                            type="date"
                            size="small"
                            clearable
                            input-readonly
                            format="dd/MM/yyyy"
                            placeholder="Fim"
                            @update:value="onDateChange"
                        />
                    </label>
                </div>
            </div>
        </Teleport>
        <div v-if="mostrarVisoes" class="visoes-grupo">
            <div class="visao-linha filtro-presets" role="group" aria-label="Finanças do grupo">
                <n-button
                    v-for="op in VISOES" :key="op.valor" size="small"
                    :type="visao === op.valor ? 'primary' : 'default'"
                    :aria-pressed="visao === op.valor"
                    @click="setVisao(op.valor)"
                >{{ op.rotulo }}</n-button>
            </div>
            <n-select
                v-if="visao === 'producao'"
                v-model:value="donoFiltro"
                :options="donoOptions"
                :loading="pessoasLoading"
                clearable filterable
                placeholder="De quem é? Todos"
                :input-props="{ 'aria-label': 'Filtrar produção por responsável' }"
                class="filtro-dono"
                data-test="filtro-dono"
                @update:value="onDonoChange"
            />
        </div>

        <!-- D107 (2026-11-27): a prestação de contas voltou. Quem consulta as
             contas do grupo da plataforma (sem ser de lá, ou sem acesso a
             finanças) lê aqui o que está vendo. No lugar do convite de
             doação da D82: o site agora se mantém pela mensalidade. -->
        <div v-if="somenteConsulta" class="prestacao-aviso" data-test="prestacao-aviso">
            <p class="prestacao-texto">
                <strong>Prestação de contas.</strong> Estas são as contas da {{ NOME_DA_FEIRINHA }}: o que entrou e o que foi gasto.
                O site se mantém pela mensalidade de quem vende. Aqui aparecem valores e datas, sem o nome de quem pagou.
            </p>
        </div>

        <!-- ═════ MINHA PARTE (lente de grupo, face "Minhas finanças") ═════
             O que EU vendi sob o grupo e as entregas que EU fiz — o endpoint
             valida no backend que só o dono vê a própria fatia. Mesmos
             padrões visuais do resto da tela (resumo-total, cards, linhas). -->
        <template v-if="grupoContexto && modo === 'minhas'">
            <n-spin v-if="loadingMinha" style="display: block; margin: 40px auto;" />
            <n-alert v-else-if="!minhaParte" type="error">
                Não foi possível carregar suas vendas e entregas.
                <n-button text type="info" @click="loadMinhaParte">Tentar de novo</n-button>
            </n-alert>
            <template v-else-if="minhaParte">
                <n-empty
                    v-if="!minhaParte.produtos.length && !minhaParte.entregas.length"
                    :description="preset === 'all'
                        ? 'Você ainda não tem vendas nem entregas registradas neste grupo.'
                        : 'Nenhuma venda ou entrega sua neste período.'"
                    style="margin-top: 30px;"
                />
                <template v-else>
                    <FinancasTotais titulo="Minhas vendas" :periodo="periodo" :colunas="[
                        { rotulo: 'Vendido', valor: minhaParte.totais.vendido },
                        { rotulo: 'Para o grupo', valor: minhaParte.totais.grupo, cor: 'val-gasto' },
                        { rotulo: 'Meu quinhão', valor: minhaParte.totais.quinhao, cor: 'val-earn', principal: true },
                    ]" />

                    <!-- 2026-10-17: a venda de cada produto vive no CARD DO PRODUTO
                         do ledger próprio (abaixo) — um card por produto, com as
                         vendas e o "+ gasto / + ganho" juntos. Aqui ficam só os
                         produtos vendidos que não têm linha no ledger (anúncio
                         sem produção nem lançamento meu), para nada sumir. -->
                    <div v-if="minhaParteSemLinha.length" class="especie-list">
                        <div v-for="p in minhaParteSemLinha" :key="p.post_id" class="especie-row" data-test="card-produto">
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
                            <!-- Compras discriminadas — mesmo gesto do
                                 "Detalhes" das linhas de espécie. -->
                            <n-collapse class="especie-processos-wrap">
                                <n-collapse-item :name="'minha-det-' + p.post_id">
                                    <template #header>
                                        <span class="processos-toggle">
                                            Detalhes ({{ p.compras.length }} {{ p.compras.length === 1 ? 'compra' : 'compras' }})
                                        </span>
                                    </template>
                                    <div v-for="l in p.compras" :key="l.compra_id" class="minha-parte-pedido minha-parte-pedido--link" role="button" tabindex="0" data-test="minha-venda-link" @click="abrirVendaNoMercado(l.compra_id)" @keyup.enter="abrirVendaNoMercado(l.compra_id)">
                                        <span class="frete-extrato-info"><span class="venda-link-texto">{{ fmtDate(l.data) }} — Pedido #{{ l.compra_id.slice(0, 8) }}</span> — {{ l.quantidade }}×<em v-if="etapaPendente(l.status)" class="venda-etapa" data-test="venda-etapa">{{ etapaPendente(l.status) }}</em></span>
                                        <span class="frete-extrato-mov">
                                            <span>vendido</span>
                                            <strong>{{ brl(l.vendido) }}</strong>
                                        </span>
                                        <span v-if="l.parte_grupo != null" class="frete-extrato-mov">
                                            <span>separado para o grupo</span>
                                            <strong class="val-gasto">−{{ brl(l.parte_grupo) }}</strong>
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
                        <div class="frete-titulo"><IconeAba nome="entregas" /> Minhas entregas por Delivery</div>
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
        <!-- Desde 2026-10-14 também na face "Minhas finanças" da lente, abaixo
             da minha parte das vendas: o MESMO ledger do grupo recortado ao
             que é meu (dono = eu), com "+ gasto" / "+ ganho" em cada card —
             o membro registra o que gastou e ganhou na própria produção e
             nas próprias atividades, em nome próprio, sem precisar do
             acesso ao financeiro do grupo. -->
        <div v-if="grupoContexto && modo === 'minhas'" class="secao-titulo minhas-ledger-titulo" data-test="minhas-ledger-titulo">
            Minha produção e atividades no grupo
        </div>
        <!-- O gráfico permanece montado quando um toque no dia recarrega os totais. -->
        <FinancasTotais
            v-if="!loading && data && temLinhas && (!mostrarVisoes || visao === 'producao') && !(modo === 'grupo' && semAcessoFinanceiro)"
            :titulo="grupoContexto ? 'Resultado da produção' : 'Resumo financeiro'"
            :periodo="periodo"
            :colunas="[
                { rotulo: 'Gastos', valor: data.total_geral, cor: 'val-gasto' },
                { rotulo: 'Saldo', valor: saldoTotal, cor: saldoTotal < 0 ? 'val-gasto' : 'val-earn', principal: true },
                { rotulo: 'Ganhos', valor: data.total_earned, cor: 'val-earn' },
            ]"
        />
        <HorasDoDiaBarras
            v-if="horasVisiveis" :de="fromDate" :ate="toDate" :versao="horasVersao" editavel
            @editar="abrirEditarHorasDoGrafico" @apagar="(r: RegistroHorasGrafico) => abrirConfirmRemoverHoras(r.id)"
            @dia="onDiaDoGrafico" @semana="onSemanaDoGrafico"
        >
            <!-- 2026-12-23: sempre que o gráfico de horas aparece, o botão
                 aparece. Antes dependia de a tela ter um card "meu", e sumia
                 no grupo em que todos os anúncios são "Do grupo". -->
            <n-button size="small" text type="info" data-test="btn-horas-geral" @click="abrirNovoHorasGeral">
                + Registrar horas
            </n-button>
        </HorasDoDiaBarras>
        <!-- Locked door, explained in place (no financeiro grant under the lens). -->
        <GrupoAcessoPainel v-if="modo === 'grupo' && semAcessoFinanceiro" funcionalidade="financeiro" titulo="Finanças do grupo" />
        <n-spin v-else-if="loading" style="display: block; margin: 40px auto;" />
        <n-alert v-else-if="erroAoCarregar" type="error">
            Não foi possível carregar as finanças.
            <n-button text type="info" @click="load()">Tentar de novo</n-button>
        </n-alert>

        <template v-else>
            <!-- ═════ Visão Comissão: a parte do grupo nas vendas dos membros ═════ -->
            <template v-if="mostrarVisoes && visao === 'comissao'">
                <FinancasComissao :comissao="comissao" :loading="loadingComissao" :periodo="periodo" />
            </template>

            <template v-else>
            <n-empty
                v-if="!(mostrarVisoes && visao === 'frete') && !temLinhas"
                :description="somenteConsulta
                    ? 'Nenhum lançamento para mostrar neste período.'
                    : modoProprio
                    ? (minhaPessoaId
                        ? 'Nada é seu ainda neste grupo. Peça a quem gerencia o grupo para marcar uma produção como sua (“de quem é”), ou registre a produção de um produto seu pelo “+ produção” do card dele, em Produção.'
                        : 'Sua conta ainda não está no quadro de pessoas deste grupo — peça a quem gerencia o grupo para vincular.')
                    : donoFiltro && mostrarVisoes
                        ? 'Nenhum lançamento para esse responsável. Limpe o filtro para ver todos.'
                    : preset === 'all'
                        ? 'Você ainda não registrou nenhum gasto. Os seus produtos cadastrados aparecem aqui: use o “+ gasto” no card de cada um.'
                        : 'Nenhum gasto neste período.'"
                style="margin-top: 30px;"
            />

            <template v-else>
                <!-- Conferência simples (2026-10-13): quantos gastos do período
                     estão sem foto, e um toque para ver só esses. -->
                <div v-if="grupoContexto && !somenteConsulta && !(mostrarVisoes && visao === 'frete')" class="sem-comprovante-resumo" :class="{ ok: !gastosSemComprovante.length }" data-test="sem-comprovante-resumo">
                    <span v-if="gastosSemComprovante.length">
                        ⚠ {{ gastosSemComprovante.length }} {{ gastosSemComprovante.length === 1 ? 'gasto sem comprovante' : 'gastos sem comprovante' }} · {{ brl(gastosSemComprovante.reduce((t, g) => t + g.valor, 0)) }}
                    </span>
                    <span v-else>✓ todos os gastos do período têm comprovante</span>
                    <!-- O botão fica enquanto o recorte estiver ligado, mesmo quando a
                         lista esvazia (outro período, outro dono): sem isto a saída
                         sumia e os cards não voltavam (2026-10-16). -->
                    <n-button v-if="gastosSemComprovante.length || soSemComprovante" text size="small" :aria-pressed="soSemComprovante" data-test="sem-comprovante-toggle" @click="soSemComprovante = !soSemComprovante">
                        {{ soSemComprovante ? 'ver tudo' : 'ver só esses' }}
                    </n-button>
                </div>

                <!-- Frete e tarifa do banco: cards próprios, fora dos totais (financas/FinancasFrete.vue). -->
                <FinancasFrete
                    :frete="data?.frete ?? null"
                    :tarifa="data?.tarifa_banco ?? null"
                    :so-visao-frete="mostrarVisoes && visao === 'frete'"
                    :visivel="!mostrarVisoes || visao === 'frete'"
                    :todo-o-periodo="preset === 'all'"
                    :no-grupo="!!grupoContexto"
                />

                <!-- Só os gastos sem comprovante, em lista chapada: card de
                     origem, atividade, nome, valor e data. Para anexar, "ver
                     tudo" e o lápis do item. -->
                <template v-if="grupoContexto && soSemComprovante && !(mostrarVisoes && visao === 'frete')">
                    <div class="frete-card sem-comprovante-lista" data-test="sem-comprovante-lista">
                        <div class="frete-titulo">⚠ Gastos sem comprovante</div>
                        <div v-for="g in gastosSemComprovante" :key="g.chave" class="frete-linha comissao-linha">
                            <span>{{ g.nome }} <em class="comissao-sub">{{ g.card }}{{ g.origem ? ' · ' + g.origem : '' }}{{ g.data ? ' · ' + fmtDate(g.data) : '' }}</em></span>
                            <strong class="val-gasto">{{ brl(g.valor) }}</strong>
                        </div>
                        <div v-if="!gastosSemComprovante.length" class="frete-nota">
                            Nenhum gasto sem comprovante neste período.
                            <n-button text size="small" data-test="sem-comprovante-ver-tudo" @click="soSemComprovante = false">ver tudo</n-button>
                        </div>
                    </div>
                </template>
                <template v-else-if="!(mostrarVisoes && visao === 'frete')">
                <section class="ferramentas-lista" aria-label="Organizar a lista">
                    <div class="lista-cab">
                        <h2>{{ visaoLista === 'produtos' ? 'Produtos e atividades' : 'Etiquetas' }}</h2>
                        <span aria-live="polite">{{ contagemLista }}</span>
                    </div>
                    <div class="ordenar-linha visao-lista-linha filtro-presets" data-test="visao-lista-linha" role="group" aria-label="Agrupar por">
                        <n-button size="small" :type="visaoLista === 'produtos' ? 'primary' : 'default'" :aria-pressed="visaoLista === 'produtos'" data-test="visao-produtos" @click="visaoLista = 'produtos'">Por item</n-button>
                        <n-button size="small" :type="visaoLista === 'etiquetas' ? 'primary' : 'default'" :aria-pressed="visaoLista === 'etiquetas'" data-test="visao-etiquetas" @click="visaoLista = 'etiquetas'">Por etiqueta</n-button>
                    </div>
                    <n-input
                        v-model:value="busca" clearable data-test="buscar-lista"
                        :placeholder="rotuloBusca" :input-props="{ 'aria-label': rotuloBusca }"
                    >
                        <template #prefix>
                            <svg width="17" height="17" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" aria-hidden="true">
                                <circle cx="10" cy="10" r="7" /><path d="m15 15 6 6" />
                            </svg>
                        </template>
                    </n-input>
                    <div class="lista-cab ordem-cab">
                        <span>Ordenar por</span>
                        <span aria-live="polite">{{ ordemAsc ? 'Menor primeiro' : 'Maior primeiro' }}</span>
                    </div>
                    <div class="ordenar-linha filtro-presets" role="group" aria-label="Ordenar por">
                        <n-button
                            v-for="op in ordenacoesVisiveis" :key="op.campo" size="small"
                            :class="{ 'ordenar-valor-hora': op.campo === 'valor_hora' }"
                            :type="ordenarPor === op.campo ? 'primary' : 'default'"
                            :aria-pressed="ordenarPor === op.campo"
                            :aria-label="ordenarPor === op.campo ? op.rotulo + (ordemAsc ? ', ordenar do maior para o menor' : ', ordenar do menor para o maior') : op.rotulo"
                            @click="alternarOrdenacao(op.campo)"
                        >
                            <template v-if="op.campo === 'valor_hora'"><span class="hora-extenso">Valor da hora </span>R$/h</template>
                            <template v-else>{{ op.rotulo }}</template>
                            <span v-if="ordenarPor === op.campo" aria-hidden="true" class="ordem-seta">{{ ordemAsc ? '↑' : '↓' }}</span>
                        </n-button>
                    </div>
                    <div v-if="busca.trim()" class="busca-aviso">
                        <span>A busca filtra só a lista.</span>
                        <n-button text type="info" data-test="limpar-busca" @click="busca = ''">Limpar busca</n-button>
                    </div>
                </section>
                <n-empty v-if="busca.trim() && !quantidadeVisivel" description="Nenhum resultado para essa busca." />

                <!-- Uma lista única, ordenada: espécies/produtos artesanais e
                     atividades avulsas intercalados pelo mesmo critério de
                     ordenação. Cada linha re-entra sua variável original
                     (e / c) via um v-for de um elemento, mantendo o markup
                     interno intacto. -->
                <!-- Por etiqueta (2026-10-26): o card tem o desenho do card de produto —
                     dono (o grupo, sob a lente; você, fora), as fotos somadas dos
                     produtos/anúncios da etiqueta, nome, barras e totais. "Ver os
                     produtos" volta à lista filtrada por essa etiqueta. -->
                <div v-if="visaoLista === 'etiquetas'" class="especie-list" data-test="lista-etiquetas">
                    <n-empty v-if="!cardsPorTag.length && !busca.trim()" description="Nenhuma etiqueta ainda — ponha etiquetas nos cards (lápis) ou nos anúncios." />
                    <div v-for="c in etiquetasVisiveis" :key="c.id" class="especie-row" data-test="tag-card">
                        <div class="especie-nome">
                            <div class="card-cab">
                                <div class="card-donos" data-test="donos-linha">
                                    <PessoaAvatar v-for="r in donosDoCard(null)" :key="r.id" :pessoa="r" :size="28" com-nome class="card-dono" />
                                </div>
                            </div>
                            <div class="categoria-titulo-row">
                                <div class="especie-titulo tag-card-nome">{{ c.nome }}</div>
                            </div>
                            <div class="especie-sci">etiqueta · {{ c.itens }} {{ c.itens === 1 ? 'card' : 'cards' }}</div>
                        </div>
                        <n-carousel
                            v-if="c.fotos.length"
                            :show-dots="c.fotos.length > 1"
                            :show-arrow="c.fotos.length > 1"
                            :autoplay="false"
                            class="planta-carousel carousel-fit"
                        >
                            <div v-for="(url, i) in c.fotos" :key="i" class="planta-carousel-slide carousel-fit-slide">
                                <img :src="url" :alt="c.nome" />
                            </div>
                        </n-carousel>
                        <div class="especie-bars">
                            <div class="bar-linha">
                                <span class="bar-rotulo">Gasto</span>
                                <div class="bar-track"><div class="bar-fill bar-gasto" :style="{ width: pct(c.total) + '%' }" /></div>
                            </div>
                            <div class="bar-linha">
                                <span class="bar-rotulo">Saldo</span>
                                <div class="bar-track"><div class="bar-fill" :class="c.earned - c.total < 0 ? 'bar-gasto bar-saldo' : 'bar-earn bar-saldo'" :style="{ width: pct(Math.abs(c.earned - c.total)) + '%' }" /></div>
                            </div>
                            <div class="bar-linha">
                                <span class="bar-rotulo">Ganho</span>
                                <div class="bar-track"><div class="bar-fill bar-earn" :style="{ width: pct(c.earned) + '%' }" /></div>
                            </div>
                        </div>
                        <div class="especie-totais">
                            <span class="totais-col">
                                <span class="totais-cap">Gastos</span>
                                <span class="val-gasto">{{ brl(c.total) }}</span>
                            </span>
                            <span class="totais-col totais-col-center especie-saldo">
                                <span class="totais-cap">Saldo</span>
                                <strong :class="c.earned - c.total < 0 ? 'val-gasto' : 'val-earn'">{{ brl(c.earned - c.total) }}</strong>
                            </span>
                            <span class="totais-col totais-col-right">
                                <span class="totais-cap">Ganhos</span>
                                <span class="val-earn">{{ brl(c.earned) }}</span>
                            </span>
                        </div>
                        <n-space justify="center" style="margin-top: 8px;">
                            <n-button size="small" tertiary data-test="tag-card-ver" @click="verProdutosDaTag(c.id)">Ver os produtos desta etiqueta</n-button>
                        </n-space>
                    </div>
                </div>
                <div v-else-if="tagFiltro" class="tags-filtro-aviso" data-test="tags-filtro-aviso">
                    Mostrando só a etiqueta <strong>{{ nomeDaTag(tagFiltro) }}</strong>
                    <n-button text size="small" data-test="tags-filtro-limpar" @click="tagFiltro = null">ver tudo</n-button>
                </div>
                <div v-if="visaoLista === 'produtos'" class="especie-list">
                    <template v-for="linha in linhasVisiveis" :key="linha.chave">
                    <div v-for="e in (linha.especie ? [linha.especie] : [])" :key="e.produto_artesanal_id ?? e.produto_row_id ?? 'sem'" class="especie-row" data-test="card-produto">
                        <!-- Nome popular como título, científico como subtítulo abaixo.
                             Produto-artesanal rows carry the product name as título
                             and identify themselves in the subtitle slot. -->
                        <div class="especie-nome">
                            <!-- Dono(s) no topo do card, SEMPRE, como o cabeçalho de
                                 vendedor do card de produto do Mercado: foto + nome,
                                 clicável quando tem conta; iniciais para quem não tem
                                 conta ou foto. Lente: todos os donos, ou o grupo quando a
                                 linha não tem dono definido; fora da lente, você. -->
                            <div class="card-cab">
                                <div class="card-donos" data-test="donos-linha">
                                    <PessoaAvatar v-for="r in donosDoCard(e.responsaveis)" :key="r.id" :pessoa="r" :size="28" com-nome class="card-dono" />
                                </div>
                                <!-- Canto superior direito do card: trocar dono (2026-10-14 —
                                     produto = a entidade, mais cada produção da linha;
                                     producao/gerenciar) e, no produto, a lixeira. -->
                                <div class="card-topo-acoes">
                                    <!-- 2026-10-24: o "i" — histórico do card (o que mudou, quem e quando). -->
                                    <!-- 2026-11-29: o "i" do histórico do card não aparece para quem só consulta a prestação de contas. -->
                                    <CardHistoricoBotao v-if="cardHistDe(e) && !somenteConsulta" :tipo="cardHistDe(e)!.tipo" :id="cardHistDe(e)!.id" :titulo="e.especie_nome_popular || 'Card'" />
                                    <n-button v-if="podeTrocarDonoLinha(e)" text size="small" class="trocar-dono-topo" title="Trocar dono" data-test="trocar-dono" @click="abrirTrocarDono(e)">
                                        <template #icon>
                                            <n-icon :size="20"><svg viewBox="0 0 24 24"><path fill="#FFC107" d="M21.7,13.35L20.7,14.35L18.65,12.3L19.65,11.3C19.86,11.08 20.21,11.08 20.42,11.3L21.7,12.58C21.92,12.79 21.92,13.14 21.7,13.35M12,18.94L18.06,12.88L20.11,14.93L14.06,21H12V18.94M12,14C7.58,14 4,15.79 4,18V20H10V18.11L14.11,14C13.43,14 12.72,14 12,14M12,4A4,4 0 0,0 8,8A4,4 0 0,0 12,12A4,4 0 0,0 16,8A4,4 0 0,0 12,4Z"/></svg></n-icon>
                                        </template>
                                    </n-button>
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
                            </div>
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
                                <!-- Botões ABAIXO do campo, centralizados (pedido da operadora, 2026-10-23). -->
                                <n-space justify="center" size="small" class="edicao-inline-acoes">
                                    <n-button size="small" :disabled="renomearPa.salvando" @click="cancelarRenomearPa">Cancelar</n-button>
                                    <n-button size="small" type="primary" :loading="renomearPa.salvando" :disabled="renomearPa.nome.trim().length < 2" data-test="pa-renomear-salvar" @click="salvarRenomearPa">Salvar</n-button>
                                </n-space>
                            </div>
                            <div v-else class="categoria-titulo-row">
                                <div class="especie-titulo">{{ e.especie_nome_popular || 'outros produtos' }}</div>
                                <span v-if="e.produto_artesanal_id && podeGerenciar('financeiro')" class="categoria-acoes">
                                    <n-button text size="tiny" class="inline-edit-pencil" title="Renomear produto" data-test="pa-renomear" @click="abrirRenomearPa(e)">
                                        <template #icon>
                                            <n-icon :size="14"><svg viewBox="0 0 24 24"><path fill="#FFC107" d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25z M20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg></n-icon>
                                        </template>
                                    </n-button>
                                </span>
                            </div>
                            <div v-if="e.produto_artesanal_id" class="especie-sci">produto</div>
                            <div v-else-if="e.produto_row_id" class="especie-sci">produto do mercado</div>
                            <!-- Etiquetas do anúncio (2026-10-26): chips; o lápis abre a
                                 edição no lugar (quem gerencia produtos), gravando em
                                 PUT /auth/produtos/:id/tags. -->
                            <div v-if="e.produto_row_id || e.produto_artesanal_id" class="linha-tags" data-test="linha-tags">
                                <template v-if="editarTags.id === (e.produto_row_id ?? e.produto_artesanal_id)">
                                    <!-- 2026-11-29: sem "Salvar"/"Cancelar" — cada etiqueta posta ou
                                         tirada já é gravada; tocar fora fecha a edição. -->
                                    <n-dynamic-tags :value="editarTags.nomes" :max="e.produto_row_id ? 4 : 10" :input-props="{ maxlength: 40 }" size="small" class="etiquetas-campo" :disabled="editarTags.salvando" data-tags-editando @update:value="(v: string[]) => salvarTags(e, v)"><template #input="{ submit }"><EtiquetaInput :submit="submit" :escolhidas="editarTags.nomes" :max="e.produto_row_id ? 4 : 10" /></template></n-dynamic-tags>
                                </template>
                                <template v-else>
                                    <!-- 2026-11-29: o ✕ fica à vista na própria etiqueta (antes só
                                         aparecia depois de tocar em "+ adicionar etiqueta"). Só nas
                                         etiquetas DO card; a que vem de um anúncio atrás dele sai pelo anúncio. -->
                                    <n-tag v-for="t in (e.tags ?? [])" :key="t.id" size="small" round :bordered="false" class="etiqueta tag-chip" :class="{ 'etiqueta-ativa': tagFiltro === t.id }" data-test="linha-tag" :closable="podeTirarTag(e, t)" @close="tirarTag(e, t)" @click="alternarTagFiltro(t.id)">{{ t.nome }}</n-tag>
                                    <span v-if="!(e.tags ?? []).length && !podeEditarTags(e)" class="linha-tags-vazio">sem etiqueta</span>
                                    <!-- 2026-11-28: no lugar do lápis, um botão com a cara da etiqueta. -->
                                    <n-tag
                                        v-if="podeEditarTags(e)" size="small" round :bordered="false"
                                        class="etiqueta etiqueta-adicionar" role="button" tabindex="0"
                                        title="Adicionar ou tirar etiquetas" data-test="linha-tags-editar"
                                        @click="abrirEditarTags(e)" @keydown.enter="abrirEditarTags(e)"
                                    >+ adicionar etiqueta</n-tag>
                                </template>
                            </div>
                            <!-- Descrição da entidade da linha (2026-10-23): anúncio ou produto
                                 artesanal, editada NO LUGAR como o nome. Anúncio do grupo: editar
                                 manda de volta à fila de aprovação, como no Mercado. -->
                            <div v-if="entidadeDaLinha(e)" class="linha-descricao" :class="{ 'linha-descricao--editando': editarDesc.key === chaveLinha(e) }" data-test="linha-descricao">
                                <template v-if="editarDesc.key === chaveLinha(e)">
                                    <n-input
                                        v-model:value="editarDesc.texto"
                                        type="textarea"
                                        size="small"
                                        :autosize="{ minRows: 2, maxRows: 6 }"
                                        maxlength="5000"
                                        :disabled="editarDesc.salvando"
                                        placeholder="Descrição"
                                        data-test="descricao-input"
                                    />
                                    <!-- Botões ABAIXO do texto, centralizados (pedido da operadora, 2026-10-23). -->
                                    <n-space justify="center" size="small" class="edicao-inline-acoes">
                                        <n-button size="small" :disabled="editarDesc.salvando" @click="editarDesc.key = null">Cancelar</n-button>
                                        <n-button size="small" type="primary" :loading="editarDesc.salvando" data-test="descricao-salvar" @click="salvarDescricao(e)">Salvar</n-button>
                                    </n-space>
                                </template>
                                <template v-else>
                                    <span v-if="e.descricao" class="linha-descricao-texto">{{ e.descricao }}</span>
                                    <span v-else-if="podeGerenciar('financeiro')" class="linha-descricao-vazia">Sem descrição</span>
                                    <!-- Lápis no canto superior direito do bloco (pedido da operadora). -->
                                    <n-button v-if="podeGerenciar('financeiro')" text size="tiny" class="inline-edit-pencil linha-descricao-lapis" title="Editar descrição" data-test="descricao-editar" @click="abrirEditarDescricao(e)">
                                        <template #icon><n-icon :size="14"><svg viewBox="0 0 24 24"><path fill="#FFC107" d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25z M20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg></n-icon></template>
                                    </n-button>
                                </template>
                            </div>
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
                            <!-- Foto da ENTIDADE da linha (anúncio / produto artesanal, 2026-10-23):
                                 lixeira no canto superior direito da própria foto exibida, como
                                 nos modais de foto; pede confirmação. Toque na foto abre em tela
                                 cheia (FotoLightbox, app-wide, por ser um carrossel). As demais
                                 fotos do carrossel (produção, outros anúncios) não se excluem daqui. -->
                            <div v-for="(url, i) in fotosDaLinha(e)" :key="i" class="planta-carousel-slide carousel-fit-slide">
                                <img :src="url" :alt="e.especie_nome_popular ?? ''" />
                                <button
                                    v-if="podeGerenciar('financeiro') && fotoEditavelPorUrl(e, url)"
                                    type="button"
                                    class="novo-foto-remove"
                                    title="Excluir foto"
                                    data-test="foto-excluir"
                                    @click.stop="abrirConfirmRemoverFoto(e, fotoEditavelPorUrl(e, url)!)"
                                >×</button>
                            </div>
                        </n-carousel>
                        <!-- "+ foto" da entidade da linha (anúncio: POST /auth/produtos/:id/imagens;
                             produto artesanal: /auth/produtos-artesanais/:id/imagens). -->
                        <div v-if="entidadeDaLinha(e) && podeGerenciar('financeiro')" class="linha-fotos" data-test="linha-fotos">
                            <BotaoAdicionarFoto multiple size="small" :loading="fotoEnviandoKey === chaveLinha(e)" data-test="foto-adicionar" @change="(ev: Event) => adicionarFotosLinha(e, ev)" />
                        </div>

                        <!-- Face "Minhas finanças" da lente (2026-10-17): as MINHAS
                             vendas deste produto no grupo, no próprio card — antes
                             era um segundo card, quase igual, acima do ledger. Sem
                             venda no período o card continua e diz isso. Cada
                             venda abre o pedido em Nossas vendas (Mercado). -->
                        <div v-if="modoProprio" class="minhas-vendas-bloco" data-test="minhas-vendas-bloco">
                            <template v-if="minhasVendasDaLinha(e).length">
                                <div v-for="p in minhasVendasDaLinha(e)" :key="p.post_id" class="minhas-vendas-produto">
                                    <div class="minhas-vendas-cab">
                                        <span class="minhas-vendas-titulo">Minhas vendas no grupo<template v-if="minhasVendasDaLinha(e).length > 1"> · {{ p.titulo }}</template></span>
                                        <span class="minhas-vendas-unidades">{{ p.unidades }} {{ p.unidades === 1 ? 'unidade vendida' : 'unidades vendidas' }}</span>
                                    </div>
                                    <div class="especie-totais minhas-vendas-totais">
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
                                    <div
                                        v-for="l in p.compras"
                                        :key="l.compra_id"
                                        class="minha-parte-pedido minha-parte-pedido--link"
                                        role="button"
                                        tabindex="0"
                                        data-test="minha-venda-link"
                                        title="Abrir este pedido em Nossas Vendas"
                                        @click="abrirVendaNoMercado(l.compra_id)"
                                        @keyup.enter="abrirVendaNoMercado(l.compra_id)"
                                    >
                                        <span class="frete-extrato-info"><span class="venda-link-texto">{{ fmtDate(l.data) }} — Pedido #{{ l.compra_id.slice(0, 8) }}</span> — {{ l.quantidade }}×<em v-if="etapaPendente(l.status)" class="venda-etapa" data-test="venda-etapa">{{ etapaPendente(l.status) }}</em></span>
                                        <span class="frete-extrato-mov">
                                            <span>vendido</span>
                                            <strong>{{ brl(l.vendido) }}</strong>
                                        </span>
                                        <span v-if="l.parte_grupo != null" class="frete-extrato-mov">
                                            <span>separado para o grupo</span>
                                            <strong class="val-gasto">−{{ brl(l.parte_grupo) }}</strong>
                                        </span>
                                        <span v-if="l.quinhao != null" class="frete-extrato-mov">
                                            <span>meu quinhão</span>
                                            <strong class="val-earn">+{{ brl(l.quinhao) }}</strong>
                                        </span>
                                        <span class="minha-venda-abrir">ver em Nossas Vendas ›</span>
                                    </div>
                                </div>
                            </template>
                            <div v-else class="minhas-vendas-vazio" data-test="minhas-vendas-vazio">
                                {{ preset === 'all' ? 'Nenhuma venda sua deste produto no grupo ainda.' : 'Nenhuma venda sua deste produto no período.' }}
                            </div>
                        </div>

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
                        <div v-if="horasVisiveis && e.horas" class="especie-horas" data-test="especie-horas">
                            <span>⏱ {{ fmtHoras(e.horas) }} {{ modoProprio ? 'minhas trabalhadas' : 'trabalhadas' }}</span>
                            <span class="especie-horas-sep">·</span>
                            <strong :class="(valorHoraLinha(e) ?? 0) < 0 ? 'val-gasto' : 'val-earn'">{{ brl(valorHoraLinha(e) ?? 0) }}/h</strong>
                        </div>

                        <!-- Processos (gastos) + vendas (ganhos) + lançamentos manuais —
                             grupo colapsável. -->
                        <n-collapse class="especie-processos-wrap">
                            <n-collapse-item :name="'det-' + (e.produto_artesanal_id ?? e.produto_row_id ?? 'sem')">
                                <template #header>
                                    <span class="processos-toggle">
                                        Detalhes{{ detalheLabel(e) ? ` (${detalheLabel(e)})` : '' }}
                                    </span>
                                </template>
                                <!-- Mover despesas (2026-10-23): marcar as despesas deste card (ou
                                     todas) e transferir para outro card. -->
                                <div v-if="podeMoverDespesas && despesasDoCard(e).length" class="mover-barra" data-test="mover-barra">
                                    <n-button v-if="moverChave !== linha.chave" size="tiny" type="info" ghost data-test="btn-selecionar-despesas" @click="iniciarMover(linha.chave)">
                                        Selecionar despesas para mover
                                    </n-button>
                                    <template v-else>
                                        <n-checkbox
                                            :checked="todasSelecionadas(despesasDoCard(e))"
                                            :indeterminate="moverIds.length > 0 && !todasSelecionadas(despesasDoCard(e))"
                                            data-test="sel-todas"
                                            @update:checked="alternarTodas(despesasDoCard(e))"
                                        >Todas as despesas ({{ despesasDoCard(e).length }})</n-checkbox>
                                        <span class="mover-barra-acoes">
                                            <n-button size="tiny" quaternary @click="cancelarMover">Cancelar</n-button>
                                            <n-button size="tiny" type="info" :disabled="!moverIds.length" data-test="btn-mover" @click="abrirMover(e.especie_nome_popular || 'este card')">
                                                Mover {{ moverIds.length || '' }} para outro card
                                            </n-button>
                                        </span>
                                    </template>
                                </div>
                                <n-collapse v-if="e.vendas.length || e.atividades?.length || e.registros_horas?.length" class="especie-processos">
                                    <!-- Drawers de vendas — UMA POR VENDA (2026-10-19). O drawer por
                                         produto repetia o título do anúncio logo abaixo do nome do card;
                                         agora cada compra é um drawer: "venda · Pedido #… · data · valor"
                                         no cabeçalho, e dentro os dados daquela venda (unidades, preço,
                                         etapa, dona do anúncio) com o link para abrir o pedido. -->
                                    <template v-for="v in e.vendas" :key="'venda:' + v.produto_id">
                                        <n-collapse-item
                                            v-for="l in vendasDoProduto(v)"
                                            :key="'venda:' + v.produto_id + ':' + l.compra_id"
                                            :name="'venda:' + v.produto_id + ':' + l.compra_id"
                                            data-test="venda-drawer"
                                        >
                                            <template #header>
                                                <div class="proc-header">
                                                    <span class="proc-badge proc-venda">venda</span>
                                                    <!-- Título = data da venda; linha de baixo = o cliente (pedido da
                                                         operadora, 2026-10-19). O nº do pedido fica no corpo, no link. -->
                                                    <span class="proc-rotulo">{{ l.data ? fmtDate(l.data) : v.titulo }}</span>
                                                    <!-- Cliente numa linha só; unidades e etapa na seguinte. -->
                                                    <span v-if="l.cliente" class="proc-data" data-test="venda-cliente">Cliente {{ l.cliente }}</span>
                                                    <span class="proc-data">
                                                        {{ l.quantidade }} {{ l.quantidade === 1 ? 'unidade' : 'unidades' }}<em v-if="(l.devolvidas ?? 0) > 0" class="venda-etapa" data-test="venda-devolvidas">{{ l.devolvidas }} {{ l.devolvidas === 1 ? 'devolvida' : 'devolvidas' }}</em><em v-if="etapaPendente(l.status)" class="venda-etapa" data-test="venda-etapa">{{ etapaPendente(l.status) }}</em>
                                                    </span>
                                                </div>
                                            </template>
                                            <template #header-extra>
                                                <strong class="proc-total val-earn">{{ brl(l.receita) }}</strong>
                                            </template>
                                            <div class="proc-itens">
                                                <div class="proc-item">
                                                    <div v-if="l.cliente" class="venda-line"><span>Cliente</span><span>{{ l.cliente }}</span></div>
                                                    <div class="venda-line"><span>Unidades vendidas</span><span class="val-earn">{{ l.quantidade }}</span></div>
                                                    <div class="venda-line"><span>Preço por unidade</span><span class="val-earn">{{ brl(l.quantidade ? l.receita / l.quantidade : l.receita) }}</span></div>
                                                    <div class="venda-line"><span>Total recebido</span><span class="val-earn">{{ brl(l.receita) }}</span></div>
                                                    <div v-if="etapaPendente(l.status)" class="venda-line"><span>Etapa do pedido</span><em class="venda-etapa">{{ etapaPendente(l.status) }}</em></div>
                                                    <!-- Dona do anúncio (2026-10-14): foto + nome com link ao perfil. -->
                                                    <div v-if="grupoContexto && v.responsavel" class="cadastrado-por" data-test="venda-responsavel">
                                                        <span>De</span><PessoaAvatar :pessoa="v.responsavel" :size="20" com-nome />
                                                    </div>
                                                    <!-- Abre o pedido em Vendas (Nossas vendas sob a lente, Minhas
                                                         vendas fora dela) — mesmo deep link do push. -->
                                                    <div v-if="l.compra_id" class="venda-compras">
                                                        <div class="venda-line venda-compra-linha venda-compra-linha--link" role="button" tabindex="0" :title="grupoContexto ? 'Abrir este pedido em Nossas Vendas' : 'Abrir este pedido em Minhas Vendas'" @click="abrirVendaNoMercado(l.compra_id)" @keyup.enter="abrirVendaNoMercado(l.compra_id)">
                                                            <span><span class="venda-link-texto">{{ grupoContexto ? 'Abrir em Nossas Vendas' : 'Abrir em Minhas Vendas' }}</span> — Pedido #{{ l.compra_id.slice(0, 8) }}</span>
                                                            <span class="val-earn">{{ brl(l.receita) }}</span>
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>
                                        </n-collapse-item>
                                    </template>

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
                                            <div class="proc-header" :class="{ 'proc-header--sel': moverChave === linha.chave }">
                                                <span v-if="moverChave === linha.chave && a.tipo === 'gasto' && !a.quantidade" class="mover-check" data-test="mover-check" @click.stop><n-checkbox :checked="moverIds.includes(a.id)" @update:checked="alternarSel(a.id)" /></span>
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
                                                <div v-if="a.tipo === 'gasto' && !somenteConsulta && (grupoContexto || a.imagens?.length || podeGerirLanc(a))" class="comprovante-linha" :class="{ 'sem-comprovante': grupoContexto && !a.imagens?.length }" data-test="comprovante">
                                                    <span v-if="!a.imagens?.length && grupoContexto">⚠ sem comprovante</span>
                                                </div>
                                                <!-- Mesmo desenho do comprovante nos cards de compra e venda
                                                     (2026-12-04): aberto, centrado, "Comprovante N" + data, a
                                                     imagem inteira e toque para ampliar. -->
                                                <ComprovantesPix
                                                    v-if="a.imagens?.length"
                                                    :comprovantes="comprovantesDoGasto(a)"
                                                    :pago="false"
                                                    sem-dropdown
                                                    centralizado
                                                    em-lista
                                                    sem-estado
                                                    data-test="comprovante-fotos"
                                                />
                                                <BotaoAdicionarFoto v-if="podeGerirLanc(a)" somente-clique size="small" rotulo="+ comprovante" data-test="comprovante-adicionar" @click="abrirEditarAtividade(a)" />
                                                <div v-if="grupoContexto && a.creator" class="cadastrado-por" data-test="cadastrado-por">
                                                    <span>Cadastrado por</span>
                                                    <UserChip :user="a.creator" />
                                                    <span v-if="a.created_at">· {{ fmtDateTime(a.created_at) }}</span>
                                                </div>
                                                <div v-if="grupoContexto && a.responsavel" class="cadastrado-por" data-test="responsavel-tag">
                                                    <span>De</span><PessoaAvatar :pessoa="a.responsavel" :size="20" com-nome />
                                                </div>
                                                <div v-if="podeGerirLanc(a)" class="lancamento-acoes">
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
                                        v-if="horasVisiveis && e.registros_horas?.length"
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
                                                    <span v-if="h.hora_inicio && h.hora_fim" class="proc-item-data" data-test="horas-horario">{{ h.hora_inicio }}–{{ h.hora_fim }}</span>
                                                    <span v-if="h.nota" class="horas-item-nota">{{ h.nota }}</span>
                                                    <span v-if="h.data_trabalho" class="proc-item-data">{{ fmtDate(h.data_trabalho) }}</span>
                                                    <span v-if="grupoContexto && h.creator" class="cadastrado-por" data-test="cadastrado-por">
                                                        <span>Registradas por</span>
                                                        <UserChip :user="h.creator" />
                                                        <span v-if="h.created_at">· {{ fmtDateTime(h.created_at) }}</span>
                                                    </span>
                                                </span>
                                                <!-- As horas são da pessoa: na face "minhas" edita e apaga as suas. -->
                                                <span v-if="podeGerenciar('financeiro') || modoProprio" class="lancamento-acoes">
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
                                    Nada registrado ainda para {{ e.especie_nome_popular || 'este produto' }}<template v-if="!somenteConsulta"> — use “+ Gasto” ou “+ Venda” abaixo</template>.
                                </div>

                            </n-collapse-item>
                        </n-collapse>
                        <div v-if="!somenteConsulta && (e.produto_artesanal_id || e.produto_row_id)" class="atv-add-row" data-test="atv-add-row">
                            <n-button size="small" type="error" secondary class="atv-add-btn" @click="abrirLancamentoGrupo(e, 'gasto')">
                                <span class="atv-add-btn-inner">
                                    <n-icon :size="22"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12,20C7.59,20 4,16.41 4,12C4,7.59 7.59,4 12,4C16.41,4 20,7.59 20,12C20,16.41 16.41,20 12,20M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M7,13H17V11H7"/></svg></n-icon>
                                    <span>+ gasto</span>
                                </span>
                            </n-button>
                            <!-- 2026-10-23: também na linha do anúncio e na face "Minhas finanças" da lente. -->
                            <n-button v-if="horasPermitidas && (e.produto_artesanal_id || e.produto_row_id)" size="small" secondary class="atv-add-btn" data-test="btn-horas" aria-label="Registrar horas trabalhadas" @click="abrirNovoHoras(e)">
                                <span class="atv-add-btn-inner">
                                    <n-icon :size="22"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12,20A8,8 0 0,0 20,12A8,8 0 0,0 12,4A8,8 0 0,0 4,12A8,8 0 0,0 12,20M12,2A10,10 0 0,1 22,12A10,10 0 0,1 12,22C6.47,22 2,17.5 2,12A10,10 0 0,1 12,2M12.5,7V12.25L17,14.92L16.25,16.15L11,13V7H12.5Z"/></svg></n-icon>
                                    <span>+ horas</span>
                                </span>
                            </n-button>
                            <n-button size="small" secondary color="#63e2b7" class="atv-add-btn" @click="abrirLancamentoGrupo(e, 'ganho')">
                                <span class="atv-add-btn-inner">
                                    <n-icon :size="22"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12,20C7.59,20 4,16.41 4,12C4,7.59 7.59,4 12,4C16.41,4 20,7.59 20,12C20,16.41 16.41,20 12,20M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M13,7H11V11H7V13H11V17H13V13H17V11H13V7Z"/></svg></n-icon>
                                    <span>+ venda</span>
                                </span>
                            </n-button>
                        </div>
                    </div>

                    <!--
                      Atividades avulsas ("+ Atividade") — grouped by category
                      (the atividade name). Same card as a species row; now
                      interleaved in the same ordered list.
                    -->
                    <div v-for="c in (linha.atividade ? [linha.atividade] : [])" :key="'atv-' + c.nome" class="especie-row">
                        <div class="especie-nome">
                            <!-- Dono(s) no topo do card, como o cabeçalho de vendedor do
                                 card de produto: foto + nome, clicável quando tem conta. -->
                            <div class="card-cab">
                                <div class="card-donos" data-test="donos-linha">
                                    <PessoaAvatar v-for="r in donosDoCard(c.responsaveis)" :key="r.id" :pessoa="r" :size="28" com-nome class="card-dono" />
                                </div>
                                <!-- Canto superior direito: trocar dono da atividade (financeiro/gerenciar). -->
                                <div v-if="podeTrocarDonoCategoria(c) || c.avulsaId" class="card-topo-acoes">
                                    <CardHistoricoBotao v-if="c.avulsaId && !somenteConsulta" tipo="atividade_avulsa" :id="c.avulsaId" :titulo="c.nome" />
                                    <n-button v-if="podeTrocarDonoCategoria(c)" text size="small" class="trocar-dono-topo" title="Trocar dono" data-test="trocar-dono" @click="abrirTrocarDonoCategoria(c)">
                                        <template #icon>
                                            <n-icon :size="20"><svg viewBox="0 0 24 24"><path fill="#FFC107" d="M21.7,13.35L20.7,14.35L18.65,12.3L19.65,11.3C19.86,11.08 20.21,11.08 20.42,11.3L21.7,12.58C21.92,12.79 21.92,13.14 21.7,13.35M12,18.94L18.06,12.88L20.11,14.93L14.06,21H12V18.94M12,14C7.58,14 4,15.79 4,18V20H10V18.11L14.11,14C13.43,14 12.72,14 12,14M12,4A4,4 0 0,0 8,8A4,4 0 0,0 12,12A4,4 0 0,0 16,8A4,4 0 0,0 12,4Z"/></svg></n-icon>
                                        </template>
                                    </n-button>
                                </div>
                            </div>
                            <div class="categoria-titulo-row">
                                <div class="especie-titulo">{{ c.nome }}</div>
                                <span v-if="podeGerirCategoria(c)" class="categoria-acoes">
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
                                <!-- Mover despesas (2026-10-23): marcar as despesas deste card (ou
                                     todas) e transferir para outro card. -->
                                <div v-if="podeMoverDespesas && despesasDaCategoria(c).length" class="mover-barra" data-test="mover-barra">
                                    <n-button v-if="moverChave !== linha.chave" size="tiny" type="info" ghost data-test="btn-selecionar-despesas" @click="iniciarMover(linha.chave)">
                                        Selecionar despesas para mover
                                    </n-button>
                                    <template v-else>
                                        <n-checkbox
                                            :checked="todasSelecionadas(despesasDaCategoria(c))"
                                            :indeterminate="moverIds.length > 0 && !todasSelecionadas(despesasDaCategoria(c))"
                                            data-test="sel-todas"
                                            @update:checked="alternarTodas(despesasDaCategoria(c))"
                                        >Todas as despesas ({{ despesasDaCategoria(c).length }})</n-checkbox>
                                        <span class="mover-barra-acoes">
                                            <n-button size="tiny" quaternary @click="cancelarMover">Cancelar</n-button>
                                            <n-button size="tiny" type="info" :disabled="!moverIds.length" data-test="btn-mover" @click="abrirMover(c.nome)">
                                                Mover {{ moverIds.length || '' }} para outro card
                                            </n-button>
                                        </span>
                                    </template>
                                </div>
                                <n-collapse class="especie-processos">
                                    <n-collapse-item
                                        v-for="a in c.entries"
                                        :key="'atv:' + a.id"
                                        :name="'atv:' + a.id"
                                    >
                                        <template #header>
                                            <div class="proc-header" :class="{ 'proc-header--sel': moverChave === linha.chave }">
                                                <span v-if="moverChave === linha.chave && a.tipo === 'gasto' && !a.quantidade" class="mover-check" data-test="mover-check" @click.stop><n-checkbox :checked="moverIds.includes(a.id)" @update:checked="alternarSel(a.id)" /></span>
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
                                                <div v-if="a.tipo === 'gasto' && !somenteConsulta && (grupoContexto || a.imagens?.length || podeGerirLanc(a))" class="comprovante-linha" :class="{ 'sem-comprovante': grupoContexto && !a.imagens?.length }" data-test="comprovante">
                                                    <span v-if="!a.imagens?.length && grupoContexto">⚠ sem comprovante</span>
                                                </div>
                                                <!-- Mesmo desenho do comprovante nos cards de compra e venda
                                                     (2026-12-04): aberto, centrado, "Comprovante N" + data, a
                                                     imagem inteira e toque para ampliar. -->
                                                <ComprovantesPix
                                                    v-if="a.imagens?.length"
                                                    :comprovantes="comprovantesDoGasto(a)"
                                                    :pago="false"
                                                    sem-dropdown
                                                    centralizado
                                                    em-lista
                                                    sem-estado
                                                    data-test="comprovante-fotos"
                                                />
                                                <BotaoAdicionarFoto v-if="podeGerirLanc(a)" somente-clique size="small" rotulo="+ comprovante" data-test="comprovante-adicionar" @click="abrirEditarAtividade(a)" />
                                                <div v-if="grupoContexto && a.creator" class="cadastrado-por" data-test="cadastrado-por">
                                                    <span>Cadastrado por</span>
                                                    <UserChip :user="a.creator" />
                                                    <span v-if="a.created_at">· {{ fmtDateTime(a.created_at) }}</span>
                                                </div>
                                                <div v-if="grupoContexto && a.responsavel" class="cadastrado-por" data-test="responsavel-tag">
                                                    <span>De</span><PessoaAvatar :pessoa="a.responsavel" :size="20" com-nome />
                                                </div>
                                                <div v-if="podeGerirLanc(a)" class="lancamento-acoes">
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

                            </n-collapse-item>
                        </n-collapse>
                        <div v-if="!somenteConsulta" class="atv-add-row" data-test="atv-add-row">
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
                    </div>
                    </template>
                </div>
                </template>
            </template>

            <!-- Trash: recover soft-deleted gastos e lançamentos. -->
            <div v-if="podeGerenciar('financeiro') && !(mostrarVisoes && visao !== 'producao')" class="excluidos-link">
                <n-button text size="small" @click="abrirExcluidos">
                    <n-icon :size="14" style="margin-right: 4px;"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z"/></svg></n-icon>
                    ver excluídos
                </n-button>
            </div>
            </template>
        </template>

        <!-- O botão "+ adicionar produção" saiu em 2026-12-23 (pedido dela): não
             se cadastra mais produção solta. A produção nasce vinculada a um
             produto já cadastrado, pelo "+ produção" do card dele em Produção. -->

        <!-- Modal: trocar "de quem é" num card (2026-10-14) — produto, cada
             produção da linha ou atividade avulsa. Mesmo gesto do "trocar"
             da aba Produção. -->
        <n-modal :mask-closable="false" v-model:show="showTrocarDono" preset="card" :title="trocarDono.titulo" style="width: 92vw; max-width: 420px;">
            <p v-if="trocarDono.kind === 'anuncio'" class="trocar-dono-nota">
                Este item não tem produção vinculada. A mudança vale apenas para o anúncio.
            </p>
            <!-- Um item só: um seletor. Vários (as produções da linha): "aplicar
                 a todos" em cima e um seletor por produção embaixo — cada
                 produção pode ter o seu produtor. -->
            <template v-if="trocarDono.itens.length === 1">
                <ResponsavelSelect :model-value="trocarDono.itens[0]!.value" :label="null" :disabled="trocarDono.salvando" :grupo-opcao="trocarDono.itens[0]!.seg === 'produtos'" @update:model-value="(v) => { trocarDono.itens[0]!.value = v }" />
            </template>
            <template v-else>
                <div class="trocar-dono-todos" data-test="trocar-dono-todos">
                    <ResponsavelSelect :model-value="trocarDono.todos" label="Aplicar a todos" placeholder="Escolher um produtor para tudo" :disabled="trocarDono.salvando" :grupo-opcao="trocarDono.itens.every((i) => i.seg === 'produtos')" @update:model-value="aplicarDonoTodos" />
                </div>
                <div class="trocar-dono-lista">
                    <div v-for="i in trocarDono.itens" :key="i.seg + ':' + i.id" class="trocar-dono-item" data-test="trocar-dono-item">
                        <span class="trocar-dono-item-rotulo">{{ i.rotulo }}</span>
                        <ResponsavelSelect :model-value="i.value" :label="null" size="small" :disabled="trocarDono.salvando" :grupo-opcao="i.seg === 'produtos'" @update:model-value="(v) => { i.value = v }" />
                    </div>
                </div>
            </template>
          <template #footer>
            <div class="acoes-confirmacao">
              <n-button secondary :disabled="trocarDono.salvando" @click="showTrocarDono = false">Cancelar</n-button>
              <n-button type="primary" :loading="trocarDono.salvando" data-test="trocar-dono-salvar" @click="salvarTrocarDono">Salvar</n-button>
            </div>
          </template>
        </n-modal>


        <!-- O modal do pedido do extrato de frete mora em financas/FinancasFrete.vue. -->


        <!-- Modal: edit a manual lançamento (gasto ou ganho). -->
        <n-modal :mask-closable="false"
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
                        <div v-if="f.is_pdf" class="foto-pdf" data-test="foto-pdf">📄 Comprovante em PDF</div>
                        <img v-else :src="fotoSrc(f.url)" alt="" />
                        <button class="novo-foto-remove" type="button" title="Remover foto" :disabled="atividadeFotoOcupada" @click="removerFotoEdicao(i)">×</button>
                    </div>
                </n-carousel>
                <BotaoAdicionarFoto multiple class="foto-add-atividade" :loading="atividadeFotoOcupada" :rotulo="atividadeForm.fotos.length ? '+ foto' : '+ comprovante (opcional)'" @change="onFotoEdicao" />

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
                <ResponsavelSelect v-model="atividadeForm.responsavelPessoaId" :disabled="salvandoAtividade || modoProprio" />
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
        <n-modal :mask-closable="false"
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
                    <span class="modal-titulo-menu-texto">{{ horasForm.editId ? 'Editar horas' : 'Registrar horas' }}</span>
                    <span v-if="horasAlvoNome" class="modal-titulo-menu-alvo">{{ horasAlvoNome }}</span>
                </div>
            </template>
            <template #header-extra>
                <n-button text :disabled="salvandoHoras" @click="showHoras = false">
                    <span style="font-size: 2rem; line-height: 1; font-weight: 300; color: #fff;">✕</span>
                </n-button>
            </template>
            <div class="atividade-form">
                <!-- Aberto pelo botão embaixo do gráfico (2026-10-24): de qual card são as horas. -->
                <n-select
                    v-if="horasEscolherCard"
                    v-model:value="horasCardEscolhido"
                    filterable
                    :options="opcoesCardHoras"
                    placeholder="De qual card são estas horas?"
                    data-test="horas-card-select"
                    @update:value="onEscolherCardHoras"
                />
                <div v-if="horasEscolherCard && !opcoesCardHoras.length" class="horas-dica" data-test="horas-sem-card">
                    {{ grupoContexto
                        ? 'O grupo ainda não tem produto cadastrado. As horas são registradas no card de um produto: quando houver um anúncio do grupo, ele aparece aqui.'
                        : 'Você ainda não tem produto cadastrado. As horas são registradas no card de um produto: anuncie um produto e ele aparece aqui.' }}
                </div>
                <!-- Horário (opcional, 2026-10-23): com início e fim a duração
                     sai deles e o trecho aparece na barra do dia. -->
                <div class="horas-horario">
                    <n-time-picker
                        v-model:formatted-value="horasForm.inicio"
                        value-format="HH:mm"
                        format="HH:mm"
                        clearable
                        placeholder="Início"
                        style="flex: 1;"
                        data-test="horas-inicio"
                    />
                    <span class="horas-horario-sep">às</span>
                    <n-time-picker
                        v-model:formatted-value="horasForm.fim"
                        value-format="HH:mm"
                        format="HH:mm"
                        clearable
                        placeholder="Fim"
                        style="flex: 1;"
                        data-test="horas-fim"
                    />
                </div>
                <div v-if="horarioErro" class="horas-dica horas-dica-erro">{{ horarioErro }}</div>
                <InputHorasMinutos v-model:value="horasForm.horas" :disabled="!!horarioIntervalo" />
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
                <div class="horas-dica">
                    {{ modoProprio
                        ? 'O app calcula quanto rende a sua hora neste produto: (meu quinhão − meus gastos) ÷ minhas horas. Não entra nos totais.'
                        : 'O app calcula quanto rende a hora: (ganhos − gastos) ÷ horas. Não entra nos totais.' }}
                </div>
                <n-space justify="space-around" class="modal-acoes">
                    <n-button :disabled="salvandoHoras" @click="showHoras = false">Cancelar</n-button>
                    <n-button
                        type="primary"
                        :loading="salvandoHoras"
                        :disabled="!horasForm.horas || horasForm.horas <= 0 || !!horarioErro || !horasTemAlvo"
                        data-test="horas-salvar"
                        @click="salvarHoras"
                    >
                        {{ horasForm.editId ? 'Salvar' : 'Registrar horas' }}
                    </n-button>
                </n-space>
            </div>
        </n-modal>

        <!-- Mover despesas para outro card (2026-10-23). O destino é qualquer
             outro card da lente (ou uma atividade avulsa nova); dentro dele, a
             "categoria": a produção num card de produto, o rótulo numa
             atividade avulsa. -->
        <n-modal :mask-closable="false"
            v-model:show="showMover"
            preset="card"
            :closable="false"
            style="width: 92vw; max-width: 420px;"
        >
            <template #header>
                <div class="modal-titulo-menu">
                    <n-icon :size="34"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M14,18V15H10V11H14V8L19,13M20,6H12L10,4H4C2.89,4 2,4.89 2,6V18A2,2 0 0,0 4,20H20A2,2 0 0,0 22,18V8C22,6.89 21.1,6 20,6Z"/></svg></n-icon>
                    <span class="modal-titulo-menu-texto">mover {{ moverIds.length }} {{ moverIds.length === 1 ? 'despesa' : 'despesas' }}</span>
                    <span v-if="moverOrigemNome" class="modal-titulo-menu-alvo">de {{ moverOrigemNome }}</span>
                </div>
            </template>
            <template #header-extra>
                <n-button text :disabled="movendo" @click="showMover = false">
                    <span style="font-size: 2rem; line-height: 1; font-weight: 300; color: #fff;">✕</span>
                </n-button>
            </template>
            <div class="atividade-form">
                <n-select
                    v-model:value="moverForm.destino"
                    filterable
                    tag
                    :options="moverDestinoOptions"
                    :on-create="criarOpcaoCategoria"
                    placeholder="Para qual card? (ou digite uma atividade nova)"
                    data-test="mover-destino"
                    @update:value="onMoverDestino"
                />
                <!-- D75 (2026-10-31): num card de produto a despesa fica solta — o
                     rótulo só existe dentro de uma atividade avulsa. -->
                <n-select
                    v-if="moverDestinoEhCategoria"
                    v-model:value="moverForm.categoria"
                    filterable
                    tag
                    :options="moverCategoriaOptions"
                    placeholder="Rótulo dentro da atividade"
                    data-test="mover-categoria"
                />
                <div class="horas-dica">
                    Valor, data, fotos e "de quem é" não mudam.
                </div>
            </div>
          <template #footer>
            <div class="acoes-confirmacao">
              <n-button secondary :disabled="movendo" @click="showMover = false">Cancelar</n-button>
              <n-button type="primary" :loading="movendo" :disabled="!moverForm.destino" data-test="mover-confirmar" @click="confirmarMover">
                  Mover
              </n-button>
            </div>
          </template>
        </n-modal>

        <n-modal :mask-closable="false"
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
                <!-- Comprovante (2026-10-24): já ao adicionar o gasto. As fotos sobem
                     na hora e os imagem_ids vão no POST, como no "+ produção". -->
                <n-carousel
                    v-if="novoGastoFotos.length > 0"
                    :show-dots="novoGastoFotos.length > 1"
                    :show-arrow="novoGastoFotos.length > 1"
                    :autoplay="false"
                    class="novo-foto-carousel carousel-fit"
                >
                    <div v-for="(f, i) in novoGastoFotos" :key="f.id" class="novo-foto-slide carousel-fit-slide">
                        <div v-if="f.is_pdf" class="foto-pdf" data-test="foto-pdf">📄 Comprovante em PDF</div>
                        <img v-else :src="fotoSrc(f.url)" alt="" />
                        <button class="novo-foto-remove" type="button" title="Remover foto" :disabled="novoGastoEnviandoFoto || salvandoLanc" @click="novoGastoFotos.splice(i, 1)">×</button>
                    </div>
                </n-carousel>
                <BotaoAdicionarFoto multiple class="foto-add-atividade" data-test="novo-gasto-comprovante" :disabled="salvandoLanc" :loading="novoGastoEnviandoFoto" :rotulo="novoGastoFotos.length ? '+ foto' : '+ comprovante (opcional)'" @change="onFotoNovoGasto" />
                <!-- D75 (2026-10-31): o gasto do card NÃO pendura em produção —
                     fica no produto/planta do card. O seletor de atividade saiu
                     daqui; sobra só na categoria (sub-rótulo da atividade avulsa). -->
                <n-select
                    v-if="lancForm.contexto !== 'grupo'"
                    v-model:value="lancForm.alvo"
                    v-model:show="alvoDropdownAberto"
                    filterable
                    tag
                    clearable
                    :options="alvoOptions"
                    :loading="alvosLoading"
                    placeholder="Fabricação (escolha ou digite uma nova)"
                />
                <ResponsavelSelect v-model="lancForm.responsavelPessoaId" :disabled="salvandoLanc || modoProprio" />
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
                        :disabled="!lancForm.titulo?.trim() || !lancForm.valor || novoGastoEnviandoFoto"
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
        <n-modal :mask-closable="false"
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
                <ResponsavelSelect v-model="lancForm.responsavelPessoaId" :disabled="salvandoLanc || modoProprio" />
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
                        ? 'Atividade — produção (escolha ou digite uma nova)'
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
                <ResponsavelSelect v-model="lancForm.responsavelPessoaId" :disabled="salvandoLanc || modoProprio" />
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


        <!-- Modal: edit an atividade avulsa — its name (which renames every
             lançamento in it) and its photos. -->
        <n-modal :mask-closable="false"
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
                <BotaoAdicionarFoto multiple class="foto-add-atividade" :loading="renomearFotoOcupada" @change="onFotoRenomear" />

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
        <n-modal :mask-closable="false"
            v-model:show="showExcluidos"
            preset="card"
            title="Lançamentos excluídos"
            style="width: 92vw; max-width: 480px;"
        >
            <n-spin v-if="loadingExcluidos" style="display: block; margin: 20px auto;" />
            <template v-else-if="excluidos">
                <n-empty
                    v-if="!excluidos.atividades.length"
                    description="Nenhum lançamento excluído."
                />
                <div v-else class="excluidos-list">
                    <div v-for="a in excluidos.atividades" :key="'exa:' + a.id" class="excluido-item">
                        <div class="excluido-info">
                            <span class="proc-badge" :class="a.tipo === 'gasto' ? 'atv-gasto' : 'atv-ganho'">{{ a.tipo === 'gasto' ? 'Gasto' : 'Ganho' }}</span>
                            <span class="excluido-nome">{{ a.nome }}</span>
                            <span class="excluido-meta">
                                <span :class="a.tipo === 'gasto' ? 'val-gasto' : 'val-earn'">{{ brl(a.valor) }}</span>
                                <span v-if="a.deleted_at" class="proc-data">excluído em {{ fmtDate(a.deleted_at) }}</span>
                            </span>
                        </div>
                        <n-button size="tiny" type="primary" tertiary :loading="restaurandoId === a.id" @click="restaurar(a.id)">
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
        <n-modal :mask-closable="false"
            v-model:show="showConfirmRemover"
            preset="dialog"
            :negative-button-props="{ secondary: true, ghost: false }"
            type="warning"
            :title="removerAlvo?.kind === 'categoria' ? 'Excluir atividade' : removerAlvo?.kind === 'produto' ? 'Excluir produto' : removerAlvo?.kind === 'horas' ? 'Apagar horas' : removerAlvo?.kind === 'foto' ? 'Excluir foto' : 'Remover lançamento'"
            :content="removerTexto"
            positive-text="Remover"
            negative-text="Cancelar"
            :positive-button-props="{ type: 'error', loading: removendoAtividade }"
            @positive-click="confirmarRemover"
        />
    </div>
</template>

<script setup lang="ts">
import { cabecalhoDeSessao, CREDENCIAIS_DA_SESSAO } from '../utils/sessaoNoPedido'
import { NOME_DA_FEIRINHA } from '../utils/nomeDaFeirinha'
import { ref, computed, onMounted, onBeforeUnmount, watch, nextTick } from 'vue'
import EtiquetaInput from './EtiquetaInput.vue'
import { abrirCampoDeEtiqueta } from '../utils/etiquetaEnter'
import { useRouter, useRoute } from 'vue-router'
import { useMessage } from 'naive-ui'
import { api, getDeviceInfo } from '../utils/api'
import { prepararArquivoParaEnvio } from '../utils/imageCompression'
import { useAuthStore } from '../stores/AuthStore'
import ENDERECO_DE_REDE_DA_API from '../environment/environment'
import { grupoContexto } from '../stores/GrupoContexto'
import { acessoDe, podeGerenciar, podeVer, permissoesProntas } from '../stores/GrupoPermissoes'
import { pessoasLoading, pessoasOptions, carregarPessoas } from '../stores/GrupoPessoas'
import IconeAba from './IconeAba.vue'
import AcessoTag from './AcessoTag.vue'
import UserChip from './UserChip.vue'
import PessoaAvatar, { type PessoaAvatarRef } from './PessoaAvatar.vue'
import ResponsavelSelect from './ResponsavelSelect.vue'
import { DONO_GRUPO_ANUNCIO } from '../stores/GrupoPessoas'
import GrupoAcessoPainel from './GrupoAcessoPainel.vue'
import TituloSticky from './TituloSticky.vue'
import InputDecimalMascara from './InputDecimalMascara.vue'
import InputHorasMinutos from './InputHorasMinutos.vue'
import HorasDoDiaBarras, { type RegistroHoras as RegistroHorasGrafico } from './HorasDoDiaBarras.vue'
import BotaoAdicionarFoto from './BotaoAdicionarFoto.vue'
import ComprovantesPix from './ComprovantesPix.vue'
import CardHistoricoBotao from './CardHistoricoBotao.vue'
import { useBackButtonClose } from '../utils/backButtonClose'
import { inicioDoDia } from '../utils/dia'
import FinancasTotais from './financas/FinancasTotais.vue'
import FinancasFrete from './financas/FinancasFrete.vue'
import FinancasComissao from './financas/FinancasComissao.vue'
import { brl, fmtDate, fmtDateTime, dateMs } from './financas/formatos'
import type { ResponsavelRef, ResumoFrete, ResumoTarifaBanco, Comissao } from './financas/tipos'

/** Quem cadastrou — a lente de grupo mostra a tag "Cadastrado por" em cada item. */
interface CadastroPor { id: string; username_slug: string | null; nome: string | null }
interface VendaCompraLinha { compra_id: string; data: string; quantidade: number; receita: number; /** Etapa do pedido (2026-10-17): pago mas não entregue ganha uma marca. */ status?: string; /** Quem comprou (2026-10-19) — pessoa ou grupo comprador. */ cliente?: string | null; /** Unidades devolvidas e reembolsadas (2026-12-23) — já fora de `quantidade` e `receita`. */ devolvidas?: number }
interface VendaItem { produto_id: string; titulo: string; unidades: number; receita: number; compras?: VendaCompraLinha[]; /** Dona do anúncio (2026-10-14) — o "trocar dono" troca nela. */ responsavel?: ResponsavelRef | null; /** Anúncio do grupo (2026-10-20): sem produtor, sem repasse. */ do_grupo?: boolean }
interface PorEspecie {
    /** Rótulo do card (nome do produto ou título do anúncio). O nome do campo
     *  é histórico: a linha de espécie saiu em 2026-11-05 (D85). */
    especie_nome_popular: string | null
    /** Set when this row is a produto artesanal. */
    produto_artesanal_id: string | null
    /** Set when this row is um anúncio sem produto por trás — one row per anúncio. */
    produto_row_id?: string | null
    /** Etiquetas da linha (2026-10-26): união das do produto e dos anúncios atrás dela. */
    tags?: { id: string; nome: string }[]
    /** As que o lápis edita (do produto, na linha de produto; do anúncio, na de anúncio). */
    tags_proprias?: { id: string; nome: string }[]
    anuncio_ids?: string[]
    /** Row thumbnail: the produto's photo, or a planta of the species. */
    imagem_url?: string | null
    /** Row photos: production (plantas of the species / produto artesanal) followed by the sold listings' photos. */
    imagens?: string[]
    /** 2026-10-23: descrição e fotos (com id) da ENTIDADE da linha — anúncio ou
     *  produto artesanal — para mostrar e editar no próprio card. */
    descricao?: string | null
    fotos_editaveis?: { id: string; url: string }[]
    /** Donos da linha (pessoas do grupo, com ou sem conta) — a foto no card; vazio fora da lente. */
    responsaveis?: ResponsavelRef[]
    /** As produções (atividades) da espécie / do produto nesta lente — idem. */
    atividades_producao?: { id: string; rotulo: string; data: string | null; responsavel: ResponsavelRef | null }[]
    total: number
    count: number
    earned: number
    vendas: VendaItem[]
    /** Manual lançamentos attributed to this species (added from its drawer). */
    atividades: AtividadeManual[]
    /** Horas trabalhadas no período ("+ hr trabalhada") — fora dos totais. */
    horas?: number
    /** R$/h derivado pelo servidor: (ganhos − gastos) ÷ horas; null sem horas. */
    valor_hora?: number | null
    registros_horas?: HorasRegistro[]
}
interface HorasRegistro {
    id: string
    horas: number
    nota: string | null
    data_trabalho: string | null
    hora_inicio?: string | null
    hora_fim?: string | null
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
    /** `privado`: comprovante de gasto no cofre — `url` é o caminho do proxy autenticado, não um endereço público (2026-12-12). */
    imagens?: { id: string; url: string; enviado_em?: string | null; privado?: boolean; is_pdf?: boolean }[]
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
/** Categoria do ledger (entidade) — vem do resumo mesmo vazia, com as fotos próprias. */
interface AtividadeAvulsaResumo { id: string; nome: string; imagens: { id: string; url: string }[]; responsaveis?: ResponsavelRef[]; /** Dona da própria categoria (2026-10-14); null = do grupo. */ responsavel?: ResponsavelRef | null }
interface Resumo {
    total_geral: number; total_earned: number; frete?: ResumoFrete | null; tarifa_banco?: ResumoTarifaBanco | null; from: string | null; to: string | null
    por_especie: PorEspecie[]; atividades: AtividadeManual[]; atividades_avulsas?: AtividadeAvulsaResumo[]
    /** Filtro "de quem é" aplicado pelo servidor ('eu' | 'grupo' | id de pessoa | null). */
    dono?: string | null
    /** Minha pessoa no quadro do grupo (sob a lente) — trava o "de quem é" na face "Minhas finanças". */
    minha_pessoa_id?: string | null
}

const message = useMessage()
const router = useRouter()
// Um produto excluído aqui também some da aba Produção — o pai (MinhasPlantas)
// recarrega a lista ao receber isto. (O nome do evento é do tempo em que esta
// tela também cadastrava produção; o cadastro saiu em 2026-12-23.)
const emit = defineEmits<{ (e: 'producao-criada', tipo: 'produto'): void }>()
const loading = ref(true)
const data = ref<Resumo | null>(null)
const temLinhas = computed(() => !!data.value && (data.value.por_especie.length > 0 || atividadeCategorias.value.length > 0))
const atividades = computed(() => data.value?.atividades ?? [])

// Headline saldo for the selected period — ganhos minus gastos, the same
// formula each row uses (`e.earned - e.total`). Backend sends the two totals
// separately, so it is derived here rather than fetched.
const saldoTotal = computed(() => (data.value?.total_earned ?? 0) - (data.value?.total_geral ?? 0))

// Manual atividades grouped by category (the atividade name, case-insensitive).
// Each category carries its gasto/ganho totals — same shape the species rows
// feed their bar graphs with.
interface AtividadeCategoria {
    nome: string
    /** Id da entidade atividade_avulsa — renomear/excluir/fotos operam por ele. */
    avulsaId: string | null
    /** Donos: da entidade (lançamentos dela no servidor) e dos lançamentos carregados. */
    responsaveis: ResponsavelRef[]
    /** Dona da PRÓPRIA categoria (2026-10-14); null = do grupo. */
    responsavelId: string | null
    gasto: number
    ganho: number
    entries: AtividadeManual[]
    imagens: string[]
    /** Fotos da PRÓPRIA entidade ({link id, url}) — o modal de editar remove pelo id. */
    imagensEntidade: { id: string; url: string }[]
}
/** Photos for a species/PA card: the backend's planta/produto photos plus any
 *  photos on the row's own lançamentos (added via the edit modal). */
// ── Descrição e fotos da entidade da linha (2026-10-23) ─────────────────────
// A linha de anúncio (produto_row_id) e a de produto artesanal têm uma entidade
// com descrição e fotos próprias; o card mostra e edita no lugar.
function chaveLinha(e: PorEspecie): string {
    return e.produto_row_id ? `pv:${e.produto_row_id}` : e.produto_artesanal_id ? `pa:${e.produto_artesanal_id}` : 'sem'
}
/** O card para o "i" (histórico): anúncio ou produto artesanal. */
function cardHistDe(e: PorEspecie): { tipo: 'anuncio' | 'produto_artesanal'; id: string } | null {
    if (e.produto_row_id) return { tipo: 'anuncio', id: e.produto_row_id }
    if (e.produto_artesanal_id) return { tipo: 'produto_artesanal', id: e.produto_artesanal_id }
    return null
}
function entidadeDaLinha(e: PorEspecie): { tipo: 'anuncio' | 'produto_artesanal'; id: string } | null {
    if (e.produto_row_id) return { tipo: 'anuncio', id: e.produto_row_id }
    if (e.produto_artesanal_id) return { tipo: 'produto_artesanal', id: e.produto_artesanal_id }
    return null
}
const editarDesc = ref<{ key: string | null; texto: string; salvando: boolean }>({ key: null, texto: '', salvando: false })
function abrirEditarDescricao(e: PorEspecie) {
    editarDesc.value = { key: chaveLinha(e), texto: e.descricao ?? '', salvando: false }
}
async function salvarDescricao(e: PorEspecie) {
    const ent = entidadeDaLinha(e)
    if (!ent) return
    editarDesc.value.salvando = true
    try {
        const texto = editarDesc.value.texto.trim()
        const res = ent.tipo === 'anuncio'
            ? await api.put(`/auth/produtos/${ent.id}`, { descricao: texto })
            : await api.put(`/auth/produtos-artesanais/${ent.id}/descricao`, { descricao: texto })
        if (!(await respostaOk(res))) return
        e.descricao = texto || null
        editarDesc.value.key = null
        message.success('Descrição atualizada')
    } catch {
        message.error('Erro de conexão')
    } finally {
        editarDesc.value.salvando = false
    }
}
const fotoEnviandoKey = ref<string | null>(null)
/** A foto do carrossel que é da entidade da linha (excluível), pela url; as demais (produção, outros anúncios) não. */
function fotoEditavelPorUrl(e: PorEspecie, url: string): { id: string; url: string } | null {
    return (e.fotos_editaveis ?? []).find((f) => f.url === url) ?? null
}
/** Exclui a foto na entidade (depois da confirmação) e ajusta o card no lugar. Devolve se deu certo. */
async function removerFotoLinha(e: PorEspecie, f: { id: string; url: string }): Promise<boolean> {
    const ent = entidadeDaLinha(e)
    if (!ent) return false
    try {
        const res = ent.tipo === 'anuncio'
            ? await api.delete(`/auth/produtos/${ent.id}/imagens/${f.id}`)
            : await api.delete(`/auth/produtos-artesanais/${ent.id}/imagens/${f.id}`)
        if (!(await respostaOk(res))) return false
        e.fotos_editaveis = (e.fotos_editaveis ?? []).filter((x) => x.id !== f.id)
        e.imagens = (e.imagens ?? []).filter((u) => u !== f.url)
        message.success('Foto excluída')
        return true
    } catch {
        message.error('Erro de conexão')
        return false
    }
}
async function adicionarFotosLinha(e: PorEspecie, ev: Event) {
    const ent = entidadeDaLinha(e)
    const input = ev.target as HTMLInputElement
    const files = Array.from(input.files ?? [])
    input.value = ''
    if (!ent || !files.length || fotoEnviandoKey.value) return
    fotoEnviandoKey.value = chaveLinha(e)
    try {
        for (const f of files) {
            const enviada = await uploadFotoAtividade(f)
            const res = ent.tipo === 'anuncio'
                ? await api.post(`/auth/produtos/${ent.id}/imagens`, { imagem_id: enviada.id })
                : await api.post(`/auth/produtos-artesanais/${ent.id}/imagens`, { imagem_id: enviada.id })
            if (!(await respostaOk(res))) return
        }
        message.success(files.length === 1 ? 'Foto adicionada' : 'Fotos adicionadas')
        await load()
    } catch (err) {
        message.error(err instanceof Error ? err.message : 'Erro ao enviar foto')
    } finally {
        fotoEnviandoKey.value = null
    }
}

function fotosDaLinha(e: PorEspecie): string[] {
    const urls: string[] = [...(e.imagens ?? [])]
    for (const a of e.atividades ?? []) {
        // Foto de gasto é comprovante (nota, recibo): fica só no lançamento,
        // não entra no carrossel do card (2026-12-04).
        if (a.tipo === 'gasto') continue
        for (const foto of a.imagens ?? []) {
            if (foto.url && !foto.privado && urls.length < 8 && !urls.includes(foto.url)) urls.push(foto.url)
        }
    }
    // Face "Minhas finanças" da lente (2026-10-17): o card do produto também
    // mostra as fotos do anúncio que vendi — vinham no card da minha parte.
    if (modoProprio.value) {
        for (const p of minhasVendasDaLinha(e)) {
            for (const url of p.imagens ?? []) {
                if (url && urls.length < 8 && !urls.includes(url)) urls.push(url)
            }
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
            responsaveis: [...(av.responsaveis ?? [])],
            responsavelId: av.responsavel?.id ?? null,
        })
    }
    for (const a of atividades.value) {
        // Grouping key: the explicit categoria; legacy entries (categoria null)
        // group by nome, which then doubles as title and category.
        const catNome = (a.categoria ?? a.nome).trim()
        const key = catNome.toLocaleLowerCase('pt-BR')
        let c = map.get(key)
        if (!c) { c = { nome: catNome, avulsaId: a.atividade_avulsa_id ?? null, gasto: 0, ganho: 0, entries: [], imagens: [], imagensEntidade: [], responsaveis: [], responsavelId: null }; map.set(key, c) }
        if (a.responsavel && !c.responsaveis.some((r) => r.id === a.responsavel!.id)) c.responsaveis.push(a.responsavel)
        if (a.tipo === 'gasto') c.gasto += a.valor
        else c.ganho += a.valor
        // Comprovante de gasto não vai para o carrossel do card (2026-12-04).
        for (const foto of a.tipo === 'gasto' ? [] : a.imagens ?? []) {
            if (foto.url && !foto.privado && c.imagens.length < 8 && !c.imagens.includes(foto.url)) c.imagens.push(foto.url)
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

const periodo = computed(() => {
    const inicio = fromDate.value == null ? '' : new Date(fromDate.value).toLocaleDateString('pt-BR')
    const fim = toDate.value == null ? '' : new Date(toDate.value).toLocaleDateString('pt-BR')
    if (inicio === fim) return inicio
    if (!inicio) return 'Até ' + fim
    if (!fim) return 'Desde ' + inicio
    return inicio + ' – ' + fim
})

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
    fromDate.value = inicioDoDia(fromDate.value)
    toDate.value = inicioDoDia(toDate.value)
    preset.value = (fromDate.value || toDate.value) ? 'custom' : 'all'
    load()
}

// Faixa fixa do filtro (2026-10-27): resolvida uma vez, na montagem — o slot é
// parte da casca (App.vue) e existe antes de qualquer tela montar.
const FILTRO_SLOT_ID = 'app-filtro-slot'
const alvoFiltro = typeof document !== 'undefined' && document.getElementById(FILTRO_SLOT_ID) ? `#${FILTRO_SLOT_ID}` : null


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
const ordenacoesVisiveis = computed(() => !grupoContexto.value && visaoLista.value === 'produtos'
    ? [...ORDENACOES, { campo: 'valor_hora' as const, rotulo: 'Valor da hora (R$/h)' }]
    : ORDENACOES)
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
    // Filtro por etiqueta (2026-10-26): só as linhas de anúncio com ela; as
    // atividades avulsas saem, porque não têm etiqueta.
    const porEspecie = (data.value?.por_especie ?? []).filter((e) => !tagFiltro.value || (e.tags ?? []).some((t) => t.id === tagFiltro.value))
    const linhas: LinhaOrdenada[] = [
        ...porEspecie.map((e) => ({
            chave: 'esp-' + (e.produto_artesanal_id ?? e.produto_row_id ?? 'sem'),
            especie: e,
            total: e.total,
            earned: e.earned,
            nome: e.especie_nome_popular ?? '',
            valorHora: valorHoraLinha(e),
        })),
        ...(tagFiltro.value ? [] : atividadeCategorias.value).map((c) => ({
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

const maxValor = computed(() => visaoLista.value === 'etiquetas'
    ? Math.max(1, ...cardsPorTag.value.flatMap(c => [c.total, c.earned]))
    : Math.max(
        1,
        ...(data.value?.por_especie ?? []).flatMap((e) => [e.total, e.earned]),
        ...atividadeCategorias.value.flatMap((c) => [c.gasto, c.ganho]),
    ))
function pct(v: number): number {
    if (v <= 0) return 0
    return Math.max(2, Math.round((v / maxValor.value) * 100))
}

function parametrosPeriodo() {
    const params = new URLSearchParams()
    if (fromDate.value != null) params.set('from', localISO(fromDate.value))
    if (toDate.value != null) params.set('to', localISO(toDate.value))
    return params
}

// Impede que uma resposta atrasada troque os valores do período atual.
let versaoResumo = 0
/** `silencioso`: troca os números no lugar, sem desmontar a lista para mostrar
 *  o "carregando" — a tela não pisca nem perde a rolagem (2026-11-29). */
async function load(opts?: { silencioso?: boolean }) {
    const versao = ++versaoResumo
    if (opts?.silencioso !== true) loading.value = true
    if (modoProprio.value) void loadMinhaParte()
    if (mostrarVisoes.value && visao.value === 'comissao') void loadComissao()
    try {
        const params = parametrosPeriodo()
        // "De quem é" (2026-10-14): a face "Minhas finanças" da lente é o
        // ledger recortado a mim; a face do grupo filtra pelo seletor.
        if (grupoContexto.value && modo.value === 'minhas') params.set('dono', 'eu')
        else if (mostrarVisoes.value && visao.value !== 'frete' && donoFiltro.value) params.set('dono', donoFiltro.value)
        const qs = params.toString()
        const res = await api.get(`/auth/gastos/resumo${qs ? `?${qs}` : ''}`)
        const resumo = res.ok ? await res.json() : null
        if (versao !== versaoResumo) return
        data.value = resumo
        if (tagFiltro.value && !nomeDaTag(tagFiltro.value)) tagFiltro.value = null
    } catch {
        if (versao === versaoResumo) data.value = null
    } finally {
        if (versao === versaoResumo) {
            loading.value = false
            horasVersao.value++
            // Depois do resumo, para não disputar com ele: os cards que
            // aceitam as minhas horas (o seletor do "+ Registrar horas").
            if (opts?.silencioso !== true) void carregarCardsHoras()
        }
    }
}

// ── Dono(s) no topo de cada card (2026-10-13) ────────────────────────────────
// Sempre há um cabeçalho: sob a lente, todos os donos da linha (pessoas do
// grupo, com ou sem conta) ou, sem dono definido, o próprio grupo (logo e
// nome); fora da lente, você — o dono de tudo que está na lente pessoal.
function donosDoCard(responsaveis?: ResponsavelRef[] | null): PessoaAvatarRef[] {
    if (!grupoContexto.value) {
        const u = useAuthStore().user
        const nome = u?.nome?.trim() || (u?.username_slug ? `@${u.username_slug}` : 'Você')
        return [{ id: 'eu', nome, usuario: { username_slug: u?.username_slug ?? null, avatar_url: u?.avatar_url ?? null, nome } }]
    }
    if (responsaveis?.length) return responsaveis
    const g = grupoContexto.value
    return [{ id: 'grupo', nome: g.nome, usuario: { username_slug: null, avatar_url: g.logo_url ?? null, nome: g.nome } }]
}

// ── "De quem é": filtro, face própria e atribuição de dono (2026-10-14) ──────
// Filtro da face do grupo: uma pessoa, ou "do grupo" (sem responsável). Vai
// ao servidor como `dono`, que recorta por item e recalcula os totais.
const donoFiltro = ref<string | null>(null)

// ── Etiquetas (2026-10-26) ──────────────────────────────────────────────────
/** Filtro por etiqueta (id); null = tudo. Tocar o card ou o chip liga/desliga. */
const tagFiltro = ref<string | null>(null)
function alternarTagFiltro(id: string) { tagFiltro.value = tagFiltro.value === id ? null : id }
function nomeDaTag(id: string): string {
    for (const e of data.value?.por_especie ?? []) for (const t of e.tags ?? []) if (t.id === id) return t.nome
    return ''
}
/** Visão da lista (2026-10-26): por produto/atividade (de sempre) ou por etiqueta. */
const visaoLista = ref<'produtos' | 'etiquetas'>('produtos')
function verProdutosDaTag(id: string) { tagFiltro.value = id; visaoLista.value = 'produtos' }
/** Um card por etiqueta: soma dos cards que a têm (um card com duas etiquetas
 *  conta nas duas — é categoria, não partição), com as fotos deles somadas.
 *  Ordenado pelo mesmo Gastos/Saldo/Ganhos da lista. */
const cardsPorTag = computed(() => {
    const por = new Map<string, { id: string; nome: string; itens: number; total: number; earned: number; fotos: string[] }>()
    for (const e of data.value?.por_especie ?? []) {
        for (const t of e.tags ?? []) {
            const c = por.get(t.id) ?? { id: t.id, nome: t.nome, itens: 0, total: 0, earned: 0, fotos: [] }
            c.itens += 1; c.total += e.total; c.earned += e.earned
            for (const url of fotosDaLinha(e)) if (c.fotos.length < 8 && !c.fotos.includes(url)) c.fotos.push(url)
            por.set(t.id, c)
        }
    }
    return [...por.values()].sort(compararLinhas)
})
// A busca é local. Totais, escala das barras e destinos de transferência
// continuam incluindo os itens que não aparecem no resultado.
const busca = ref('')
const rotuloBusca = computed(() => visaoLista.value === 'produtos' ? 'Buscar produto ou atividade' : 'Buscar etiqueta')
function normalizarBusca(texto: string) {
    return texto.trim().normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}
const termo = computed(() => normalizarBusca(busca.value))
function corresponde(item: { nome: string }) { return normalizarBusca(item.nome).includes(termo.value) }
const linhasVisiveis = computed(() => termo.value ? linhasOrdenadas.value.filter(corresponde) : linhasOrdenadas.value)
const etiquetasVisiveis = computed(() => termo.value ? cardsPorTag.value.filter(corresponde) : cardsPorTag.value)
const quantidadeVisivel = computed(() => visaoLista.value === 'produtos' ? linhasVisiveis.value.length : etiquetasVisiveis.value.length)
const contagemLista = computed(() => {
    const n = quantidadeVisivel.value
    const total = visaoLista.value === 'produtos' ? linhasOrdenadas.value.length : cardsPorTag.value.length
    if (n !== total) return `${n} de ${total}`
    return n === 1 ? '1 item' : `${n} itens`
})
watch(visaoLista, () => {
    busca.value = ''
    if (visaoLista.value === 'etiquetas' && ordenarPor.value === 'valor_hora') alternarOrdenacao('saldo')
})

const editarTags = ref<{ id: string | null; nomes: string[]; salvando: boolean }>({ id: null, nomes: [], salvando: false })
/** Linha de anúncio: quem gerencia produtos; linha de produto: quem gerencia a produção. */
function podeEditarTags(e: PorEspecie): boolean {
    if (e.produto_row_id) return podeGerenciar('produtos')
    if (e.produto_artesanal_id) return podeGerenciar('producao')
    return false
}
function abrirEditarTags(e: PorEspecie) {
    const id = e.produto_row_id ?? e.produto_artesanal_id
    if (!id) return
    editarTags.value = { id, nomes: (e.tags_proprias ?? e.tags ?? []).map((t) => t.nome), salvando: false }
    // 2026-11-29: já cai no campo de escrever, sem o segundo toque no "+".
    void nextTick(() => abrirCampoDeEtiqueta('[data-tags-editando]'))
}
/** A etiqueta é do próprio card (não herdada de um anúncio atrás dele) e eu posso editar. */
function podeTirarTag(e: PorEspecie, t: { id: string }): boolean {
    return podeEditarTags(e) && (e.tags_proprias ?? e.tags ?? []).some((x) => x.id === t.id)
}
/** ✕ da etiqueta no card (fora da edição): grava a lista sem ela. */
function tirarTag(e: PorEspecie, t: { id: string }) {
    const id = e.produto_row_id ?? e.produto_artesanal_id
    if (!id) return
    const proprias = (e.tags_proprias ?? e.tags ?? [])
    // `salvarTags` compara com `editarTags.nomes` para dizer "removida": parte da lista atual.
    editarTags.value = { id: null, nomes: proprias.map((x) => x.nome), salvando: false }
    // A etiqueta some do card NA HORA, antes de o servidor responder. Sem isto
    // ela ficava na tela, apagada e sem o ✕, até o resumo recarregar (segundos
    // pelo celular) — parecia que o toque não tinha valido e a pessoa tocava de
    // novo. Se o servidor recusar, as duas listas voltam ao que eram.
    const antes = { tags: e.tags, proprias: e.tags_proprias }
    e.tags = (e.tags ?? []).filter((x) => x.id !== t.id)
    e.tags_proprias = proprias.filter((x) => x.id !== t.id)
    void salvarTags(e, proprias.filter((x) => x.id !== t.id).map((x) => x.nome)).then((ok) => {
        if (!ok) { e.tags = antes.tags; e.tags_proprias = antes.proprias }
    })
}
/** Grava as etiquetas a cada mudança (pôr ou tirar uma) — não há botão de
 *  salvar (2026-11-29). Se o servidor recusar, a lista volta ao que era. A
 *  edição continua aberta para a próxima etiqueta; tocar fora fecha. */
async function salvarTags(e: PorEspecie, nomes: string[]): Promise<boolean> {
    const id = e.produto_row_id ?? e.produto_artesanal_id
    if (!id || editarTags.value.salvando) return false
    const antes = editarTags.value.nomes
    editarTags.value.nomes = nomes
    editarTags.value.salvando = true
    try {
        const rota = e.produto_row_id ? `/auth/produtos/${id}/tags` : `/auth/produtos-artesanais/${id}/tags`
        const res = await api.put(rota, { tags: nomes })
        const body = await res.json().catch(() => ({}))
        if (!res.ok) {
            editarTags.value.nomes = antes
            message.error(body?.error ?? 'Não foi possível salvar as etiquetas')
            return false
        }
        // A linha mostra a união (produto + anúncios): o que saiu do produto pode
        // continuar por um anúncio; só o servidor sabe — recarrega o resumo.
        e.tags_proprias = body.tags ?? []
        // 2026-11-29: diz o que aconteceu — tirar uma etiqueta não é "salvar".
        message.success(nomes.length < antes.length ? 'Etiqueta removida' : 'Etiquetas salvas')
        // Não espera o resumo recarregar para liberar a tela, e recarrega sem
        // desmontar a lista: a pessoa fica no card em que estava.
        void load({ silencioso: true })
        return true
    } catch {
        editarTags.value.nomes = antes
        message.error('Erro de conexão')
        return false
    }
    finally {
        editarTags.value.salvando = false
        // Tocou fora enquanto gravava (o caso de digitar e tocar fora): fecha agora.
        if (fecharTagsDepois) { fecharTagsDepois = false; editarTags.value.id = null }
    }
}
let fecharTagsDepois = false
// Tocar fora do campo fecha a edição das etiquetas (não há "Cancelar"). O
// toque no campo de digitar ainda aberto primeiro o confirma (perde o foco),
// e a etiqueta entra antes de a edição fechar.
function fecharTagsAoTocarFora(ev: Event) {
    if (!editarTags.value.id) return
    const alvo = ev.target as HTMLElement | null
    // A lista de sugestões abre fora do campo (teleportada): tocar nela não é "tocar fora".
    if (alvo?.closest?.('[data-tags-editando], .n-auto-complete-menu')) return
    if (editarTags.value.salvando) { fecharTagsDepois = true; return }
    editarTags.value.id = null
}
watch(() => editarTags.value.id, (id) => {
    // `click`, não `pointerdown`: o blur do campo (que grava a etiqueta
    // digitada) acontece antes do click, então nada digitado se perde.
    if (id) document.addEventListener('click', fecharTagsAoTocarFora, true)
    else document.removeEventListener('click', fecharTagsAoTocarFora, true)
})
onBeforeUnmount(() => document.removeEventListener('click', fecharTagsAoTocarFora, true))
const DONO_GRUPO = 'grupo'
const donoOptions = computed(() => [...pessoasOptions.value, { label: 'Do grupo (sem responsável)', value: DONO_GRUPO }])
function onDonoChange() { void load() }
/** Minha pessoa no quadro do grupo (vem do resumo, sob a lente). */
const minhaPessoaId = computed(() => data.value?.minha_pessoa_id ?? null)
/** A face "Minhas finanças" da lente: tudo em nome próprio, só no que é meu. */
const modoProprio = computed(() => !!grupoContexto.value && modo.value === 'minhas')
/** Lápis/lixeira num lançamento: quem gerencia o financeiro, ou, na face própria, o lançamento em meu nome. */
function podeGerirLanc(a: { responsavel?: ResponsavelRef | null }): boolean {
    if (podeGerenciar('financeiro')) return true
    return modoProprio.value && !!minhaPessoaId.value && a.responsavel?.id === minhaPessoaId.value
}
/** Renomear/excluir uma atividade avulsa: idem, pela dona da categoria. */
function podeGerirCategoria(c: AtividadeCategoria): boolean {
    if (podeGerenciar('financeiro')) return true
    return modoProprio.value && !!minhaPessoaId.value && c.responsavelId === minhaPessoaId.value
}
/** "trocar dono" na linha: há o que atribuir e eu posso — plantação (cada
 *  planta e cada produção da espécie) e produto pedem producao/gerenciar; o
 *  anúncio vendido (cada um da linha) pede produtos/gerenciar. Só na face do
 *  grupo. Toda linha de Finanças nasce de ao menos uma dessas coisas, então
 *  quem tem as duas permissões vê o botão em todas (2026-10-14). */
function podeTrocarDonoLinha(e: PorEspecie): boolean {
    if (!grupoContexto.value || modo.value !== 'grupo') return false
    return itensDonoLinha(e).length > 0
}
/** "trocar dono" na atividade avulsa: financeiro/gerenciar, face do grupo. */
function podeTrocarDonoCategoria(c: AtividadeCategoria): boolean {
    return !!grupoContexto.value && modo.value === 'grupo' && podeGerenciar('financeiro') && !!c.avulsaId
}
const showTrocarDono = ref(false)
useBackButtonClose(showTrocarDono)
/** Um alvo do "trocar dono": o segmento da rota e o id. 'produtos' é o anúncio
 *  (PUT /auth/produtos/:id com responsavel_pessoa_id); os demais têm
 *  PUT /auth/<seg>/:id/responsavel. */
/** Um item do "trocar dono": o segmento da rota, o id, o rótulo mostrado e o
 *  produtor escolhido (`value`) × o atual (`original`, para só gravar o que
 *  mudou). 'produtos' é o anúncio (PUT /auth/produtos/:id com
 *  responsavel_pessoa_id); os demais têm PUT /auth/<seg>/:id/responsavel. */
interface ItemDono { seg: 'atividades' | 'produtos-artesanais' | 'gastos/atividades-avulsas' | 'produtos'; id: string; rotulo: string; value: string | null; original: string | null }
const trocarDono = ref<{ kind: 'producao' | 'avulsa' | 'anuncio'; itens: ItemDono[]; todos: string | null; titulo: string; salvando: boolean }>(
    { kind: 'producao', itens: [], todos: null, titulo: 'De quem é', salvando: false },
)
/** Tudo que se atribui numa linha, com o produtor atual de cada coisa
 *  (2026-10-14): o produto, cada atividade (producao/gerenciar)
 *  e cada anúncio vendido da linha (produtos/gerenciar). Uma linha que só
 *  tem anúncio (sem produção por trás) atribui pelo anúncio — antes ficava
 *  sem botão. */
function itensDonoLinha(e: PorEspecie): ItemDono[] {
    const item = (seg: ItemDono['seg'], id: string, rotulo: string, atual: string | null): ItemDono => ({ seg, id, rotulo, value: atual, original: atual })
    const itens: ItemDono[] = []
    if (podeGerenciar('producao')) {
        if (e.produto_artesanal_id) itens.push(item('produtos-artesanais', e.produto_artesanal_id, 'Produto', e.responsaveis?.[0]?.id ?? null))
        for (const a of e.atividades_producao ?? []) itens.push(item('atividades', a.id, a.data ? `${a.rotulo} · ${fmtDate(a.data)}` : a.rotulo, a.responsavel?.id ?? null))
    }
    if (podeGerenciar('produtos')) {
        const vistos = new Set<string>()
        for (const v of e.vendas ?? []) {
            if (vistos.has(v.produto_id)) continue
            vistos.add(v.produto_id)
            // Linha de um anúncio só: a dona é a do cabeçalho quando a venda não a traz.
            const atual = v.do_grupo ? DONO_GRUPO_ANUNCIO : v.responsavel?.id ?? (e.produto_row_id === v.produto_id ? e.responsaveis?.[0]?.id ?? null : null)
            itens.push(item('produtos', v.produto_id, `Anúncio · ${v.titulo}`, atual))
        }
        if (e.produto_row_id && !vistos.has(e.produto_row_id)) itens.push(item('produtos', e.produto_row_id, 'Anúncio', e.responsaveis?.[0]?.id ?? null))
    }
    return itens
}
/** Abre o "De quem é" da linha: um seletor por item, mais "aplicar a todos". */
function abrirTrocarDono(e: PorEspecie) {
    const nome = e.especie_nome_popular || 'este produto'
    const itens = itensDonoLinha(e)
    const soAnuncio = itens.length > 0 && itens.every((i) => i.seg === 'produtos')
    trocarDono.value = { kind: soAnuncio ? 'anuncio' : 'producao', itens, todos: null, titulo: `De quem é — ${nome}`, salvando: false }
    void carregarPessoas()
    showTrocarDono.value = true
}
function abrirTrocarDonoCategoria(c: AtividadeCategoria) {
    if (!c.avulsaId) return
    trocarDono.value = { kind: 'avulsa', itens: [{ seg: 'gastos/atividades-avulsas', id: c.avulsaId, rotulo: 'Atividade', value: c.responsavelId, original: c.responsavelId }], todos: null, titulo: `De quem é — ${c.nome}`, salvando: false }
    void carregarPessoas()
    showTrocarDono.value = true
}
/** "Aplicar a todos": o mesmo produtor em cada item da linha. */
function aplicarDonoTodos(v: string | null) {
    trocarDono.value.todos = v
    for (const i of trocarDono.value.itens) i.value = v
}
async function salvarTrocarDono() {
    const t = trocarDono.value
    t.salvando = true
    try {
        // Só o que mudou vai ao servidor — um PUT por produção alterada.
        for (const i of t.itens) {
            if (i.value === i.original) continue
            // Anúncio: 'grupo' = do grupo (sem produtor, sem repasse); null = quem publicou.
            const res = i.seg === 'produtos'
                ? await api.put(`/auth/produtos/${i.id}`, i.value === DONO_GRUPO_ANUNCIO ? { responsavel_pessoa_id: null, do_grupo: true } : { responsavel_pessoa_id: i.value, do_grupo: false })
                : await api.put(`/auth/${i.seg}/${i.id}/responsavel`, { responsavel_pessoa_id: i.value === DONO_GRUPO_ANUNCIO ? null : i.value })
            if (!(await respostaOk(res))) return
        }
        showTrocarDono.value = false
        message.success('Produtor atualizado')
        await load()
    } catch { message.error('Erro de conexão') }
    finally { t.salvando = false }
}
// Pessoas do grupo: o filtro e os seletores "de quem é" leem do store.
// D79: em consulta (nível "consultar" em financeiro — quem não é do grupo da
// plataforma OU membro dele sem acesso a finanças) não há "de quem é", e
// /pessoas está fechado para quem consulta. Espera as permissões chegarem.
const somenteConsulta = computed(() => !!grupoContexto.value && acessoDe('financeiro') === 'consultar')
watch(() => [grupoContexto.value?.id ?? null, permissoesProntas.value, somenteConsulta.value] as const, ([gid, prontas, consulta]) => { donoFiltro.value = null; if (gid && prontas && !consulta) void carregarPessoas() }, { immediate: true })

// ── Visões de Finanças do grupo (2026-10-13) ─────────────────────────────────
// Produção = o ledger (sem comissão); Comissão = a parte do grupo nas vendas
// dos membros (endpoint próprio); Frete = o card de frete. Só sob a lente,
// na face do grupo, com acesso ao financeiro — fora disso a tela é a de
// sempre, com o frete dentro do ledger.
type Visao = 'producao' | 'comissao' | 'frete'
const VISOES = [
    { valor: 'producao', rotulo: 'Produção' },
    { valor: 'comissao', rotulo: 'Comissão' },
    { valor: 'frete', rotulo: 'Frete' },
] as const
const visao = ref<Visao>('producao')
// D79: em consulta não há visões de comissão/frete (rotas fechadas para quem consulta).
const mostrarVisoes = computed(() => !!grupoContexto.value && modo.value === 'grupo' && !semAcessoFinanceiro.value && !somenteConsulta.value)
const comissao = ref<Comissao | null>(null)
const loadingComissao = ref(false)
const erroAoCarregar = computed(() => mostrarVisoes.value && visao.value === 'comissao'
    ? !loadingComissao.value && !comissao.value
    : !data.value)
let versaoComissao = 0
async function loadComissao() {
    const versao = ++versaoComissao
    loadingComissao.value = true
    try {
        const qs = parametrosPeriodo().toString()
        const res = await api.get(`/auth/gastos/resumo-comissao${qs ? `?${qs}` : ''}`)
        const resultado = res.ok ? await res.json() : null
        if (versao === versaoComissao) comissao.value = resultado
    } catch {
        if (versao === versaoComissao) comissao.value = null
    } finally {
        if (versao === versaoComissao) loadingComissao.value = false
    }
}
function setVisao(v: Visao) {
    if (visao.value === v) return
    // Frete e tarifa pertencem ao grupo inteiro. O servidor os omite
    // quando o resumo é de uma pessoa. Preservamos a seleção ao voltar.
    const mudouRecorte = !!donoFiltro.value && (v === 'frete' || visao.value === 'frete')
    visao.value = v
    if (mudouRecorte) void load()
    else if (v === 'comissao') void loadComissao()
}

// ── Minha parte (lente de grupo) ────────────────────────────────────────────
// A face pessoal da tela do grupo: o que EU vendi sob o grupo (quinhão × o que
// ficou para o grupo) e as entregas na cidade que EU fiz. O endpoint valida no
// backend que só o dono vê a própria fatia (deriva tudo do token).
// A face é a ROTA: /gastos é o ledger (do grupo sob a lente; o pessoal fora
// dela) e /minhas-financas, só sob a lente, é a parte do membro. As duas são
// sub-abas de MinhasPlantas (top menu) desde 2026-10-13 — antes eram uma
// alternância no menu inferior desta tela.
type ModoFinancas = 'grupo' | 'minhas'
const route = useRoute()
const modo = computed<ModoFinancas>(() => (grupoContexto.value && route.name === 'minhas-financas' ? 'minhas' : 'grupo'))
interface MinhaCompraLinha { compra_id: string; data: string; quantidade: number; vendido: number; quinhao: number | null; parte_grupo: number | null; status?: string }
interface MinhaVendaProduto { post_id: string; titulo: string; unidades: number; vendido: number; quinhao: number | null; parte_grupo: number | null; imagens?: string[]; compras: MinhaCompraLinha[] }
interface MinhaEntrega { compra_id: string; data: string | null; valor: number; pago: boolean }
interface MinhaParte {
    produtos: MinhaVendaProduto[]
    totais: { vendido: number; quinhao: number; grupo: number }
    entregas: MinhaEntrega[]
    totais_entregas: { recebido: number; a_receber: number }
}
const minhaParte = ref<MinhaParte | null>(null)
const loadingMinha = ref(false)
let versaoMinhaParte = 0
async function loadMinhaParte() {
    const versao = ++versaoMinhaParte
    loadingMinha.value = true
    minhaParte.value = null
    try {
        const qs = parametrosPeriodo().toString()
        const res = await api.get(`/auth/gastos/resumo-minha-parte${qs ? `?${qs}` : ''}`)
        const resultado = res.ok ? await res.json() : null
        if (versao === versaoMinhaParte) minhaParte.value = resultado
    } catch {
        if (versao === versaoMinhaParte) minhaParte.value = null
    } finally {
        if (versao === versaoMinhaParte) loadingMinha.value = false
    }
}
function setModo(m: ModoFinancas) {
    if (modo.value === m) return
    router.replace({ name: m === 'minhas' ? 'minhas-financas' : 'gastos' })
}
// A face muda o recorte do servidor. A busca e os filtros locais só
// fazem sentido na lista onde foram escolhidos.
watch(modo, () => {
    busca.value = ''
    tagFiltro.value = null
    soSemComprovante.value = false
    void load()
})
/** Under the lens with no financeiro grant: the group face is a locked door, explained in place. */
const semAcessoFinanceiro = computed(() => !!grupoContexto.value && permissoesProntas.value && !podeVer('financeiro'))
// A member without any `financeiro` grant still has a "minha parte" (their
// own quinhão + entregas), so that face is the only one they get and the one
// the screen lands on. Decided once the grants are known (they load async
// with the lens), not at setup — before that, podeVer() reads as "no".
// Declared after loadMinhaParte/setModo: `immediate` runs it right here.
// (setModo troca a rota; o watch de `modo` acima carrega a parte do membro.)
watch(
    () => [permissoesProntas.value, grupoContexto.value?.id ?? null] as const,
    ([prontas]) => {
        if (prontas && grupoContexto.value && !podeVer('financeiro') && modo.value !== 'minhas') setModo('minhas')
    },
    { immediate: true },
)
/**
 * 2026-10-17: um card por produto na face "Minhas finanças". As vendas da minha
 * parte entram no card do ledger que vende aquele anúncio — pelo id do anúncio
 * (as vendas da linha, ou a própria linha quando ela É o anúncio).
 */
function postIdsDaLinha(e: PorEspecie): string[] {
    const ids = e.vendas.map((v) => v.produto_id)
    if (e.produto_row_id) ids.push(e.produto_row_id)
    return ids
}
function minhasVendasDaLinha(e: PorEspecie): MinhaVendaProduto[] {
    const produtos = minhaParte.value?.produtos ?? []
    if (!produtos.length) return []
    const ids = new Set(postIdsDaLinha(e))
    return produtos.filter((p) => ids.has(p.post_id))
}
/** Produtos vendidos sem card no ledger próprio — ficam no desenho antigo, para nada sumir. */
const minhaParteSemLinha = computed<MinhaVendaProduto[]>(() => {
    const produtos = minhaParte.value?.produtos ?? []
    if (!produtos.length || !data.value) return []
    const comLinha = new Set(data.value.por_especie.flatMap((e) => postIdsDaLinha(e)))
    return produtos.filter((p) => !comLinha.has(p.post_id))
})
/**
 * Etapa de um pedido já contado nas finanças (2026-10-17): o dinheiro entrou
 * na baixa do Pix, mas a obrigação de entregar pode estar aberta. Entregue
 * não marca nada; as outras etapas dizem onde o pedido está.
 */
function etapaPendente(status: string | undefined | null): string | null {
    if (!status || status === 'entregue') return null
    const nome: Record<string, string> = { pago: 'pago', separado: 'separado', conferido: 'conferido' }
    return `${nome[status] ?? status}, a entregar`
}
/** Uma linha por VENDA para os drawers do card (2026-10-19): as compras do
 *  produto; sem compras discriminadas (payload antigo), uma linha só com o
 *  agregado do produto — compra_id vazio = sem pedido para abrir. */
type VendaLinhaDrawer = { compra_id: string; data: string | null; quantidade: number; receita: number; status?: string; cliente?: string | null; devolvidas?: number }
function vendasDoProduto(v: VendaItem): VendaLinhaDrawer[] {
    if (v.compras?.length) return v.compras
    return [{ compra_id: '', data: null, quantidade: v.unidades, receita: v.receita }]
}
/** Abre o pedido em Vendas (Nossas vendas sob a lente; Minhas vendas fora dela) — mesmo deep link do push. */
function abrirVendaNoMercado(compraId: string): void {
    void router.push({ name: 'mercado', query: { venda: compraId } })
}
// Escala das barras da face "minhas": o teto é o maior valor em jogo entre os
// PRODUTOS (bruto vendido ou gasto de produção — dá para gastar mais do que
// vendeu), então grupo × quinhão do mesmo produto somam ao comprimento da
// venda dele e produtos diferentes são comparáveis a olho — o mesmo papel que
// maxValor cumpre nas linhas de espécie.
const maxMinha = computed(() => Math.max(
    1,
    ...(minhaParte.value?.produtos ?? []).map((p) => p.vendido),
))
function pctMinha(v: number): number {
    if (v <= 0) return 0
    return Math.max(2, Math.round((v / maxMinha.value) * 100))
}


// Foto de lançamento já enviada, à espera do POST que a vincula.
interface FotoPendente { id: string; url: string; privado?: boolean; is_pdf?: boolean }

// Arquivos do cofre (comprovante de gasto, 2026-12-12): o caminho do proxy
// precisa do Authorization, que um <img src> puro não manda. Cada um é
// baixado uma vez pela api e vira um endereço local (blob), guardado aqui.
const blobsDoCofre = ref<Record<string, string>>({})
const blobsPedidos = new Set<string>()
function fotoSrc(url: string | null | undefined): string {
    if (!url) return ''
    if (!url.startsWith('/auth/')) return url
    const pronto = blobsDoCofre.value[url]
    if (pronto) return pronto
    if (!blobsPedidos.has(url)) {
        blobsPedidos.add(url)
        api.get(url)
            .then((r) => (r.ok ? r.blob() : null))
            .then((b) => { if (b) blobsDoCofre.value = { ...blobsDoCofre.value, [url]: URL.createObjectURL(b) } })
            .catch(() => { blobsPedidos.delete(url) })
    }
    return ''
}
onBeforeUnmount(() => { for (const u of Object.values(blobsDoCofre.value)) URL.revokeObjectURL(u) })

/**
 * Envia uma foto de lançamento. `cofre`: comprovante de GASTO — sobe para o
 * bucket privado e volta só com o id e o caminho do proxy autenticado; a
 * prévia usa o próprio arquivo local, sem baixar de volta.
 */
async function uploadFotoAtividade(file: File, cofre = false): Promise<FotoPendente> {
    // Resolved lazily (not at setup): the component tests mount without pinia,
    // and only this user-triggered path needs the session token.
    const form = new FormData()
    const arquivo = await prepararArquivoParaEnvio(file)
    form.append('file', arquivo, arquivo.name)
    const di = getDeviceInfo()
    const res = await fetch(`${ENDERECO_DE_REDE_DA_API}${cofre ? '/auth/gastos/comprovante/arquivo' : '/imagens'}`, {
        method: 'POST',
        credentials: CREDENCIAIS_DA_SESSAO,
        headers: {
            ...cabecalhoDeSessao(),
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
    if (cofre) {
        const url: string = data.imagem.url ?? ''
        // A prévia já existe aqui: evita baixar de volta o que acabou de subir.
        if (url && !data.imagem.is_pdf) blobsDoCofre.value = { ...blobsDoCofre.value, [url]: URL.createObjectURL(arquivo) }
        return { id: data.imagem.id, url, privado: true, is_pdf: !!data.imagem.is_pdf }
    }
    return { id: data.imagem.id, url: data.imagem.imagem_url ?? '' }
}

// ── Edit modal for manual lançamentos (add flows live in Novo gasto/ganho) ──
const showAtividadeModal = ref(false)
const salvandoAtividade = ref(false)
useBackButtonClose(showAtividadeModal)
const atividadeForm = ref<{ tipo: 'gasto' | 'ganho'; nome: string | null; valor: number | null; data: number | null; editId: string | null; fotos: FotoPendente[]; quantidade: number | null; valorUnitario: number | null; responsavelPessoaId?: string | null }>(
    { tipo: 'gasto', nome: null, valor: null, data: null, editId: null, fotos: [], quantidade: null, valorUnitario: null, responsavelPessoaId: null },
)
/** Editing a venda manual: the form edits units × price, valor is derived. */
const editandoVenda = computed(() => atividadeForm.value.tipo === 'ganho' && atividadeForm.value.quantidade != null)
const editVendaTotal = computed(() => (editandoVenda.value && atividadeForm.value.valor) || 0)

// Fotos do gasto no formato do visor de comprovantes (ComprovantesPix). O
// cache por lista evita entregar um array novo a cada render — o visor
// recarregaria as imagens toda vez.
const comprovantesCache = new WeakMap<object, { imagem_url: string; enviado_em: string | null; is_pdf: boolean }[]>()
function comprovantesDoGasto(a: AtividadeManual) {
    const fotos = a.imagens ?? []
    let lista = comprovantesCache.get(fotos)
    if (!lista) {
        lista = fotos.map((f) => ({ imagem_url: f.url, enviado_em: f.enviado_em ?? null, is_pdf: !!f.is_pdf }))
        comprovantesCache.set(fotos, lista)
    }
    return lista
}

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
function sincronizarFotosDoLancamento(editId: string, fotos: FotoPendente[]) {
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
                // Foto de lançamento (gasto ou ganho) vai para o cofre (2026-12-12).
                const enviada = await uploadFotoAtividade(f, true)
                const res = await api.post(`/auth/gastos/atividades/${editId}/imagens`, { imagem_id: enviada.id })
                const link = await res.json().catch(() => ({}))
                if (!res.ok) { message.error(link?.error ?? 'Falha ao anexar foto'); continue }
                atividadeForm.value.fotos.push({ id: link.id, url: link.url ?? enviada.url, privado: link.privado ?? enviada.privado, is_pdf: link.is_pdf ?? enviada.is_pdf })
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
// atividade — produção, picked or created inline) or from an
// atividade avulsa ("categoria": free-text sub-label, picked
// from the category's existing labels or typed new).
interface AlvoOption { tipo: string; id: string; rotulo: string; data: string | null }
/** Opção explícita "sem atividade" do seletor do + gasto (2026-10-19): o gasto
 *  fica só no produto/planta do card, sem pendurar em nenhuma produção. Vira
 *  alvo nulo ao salvar — nunca pode cair no caminho que cria uma atividade
 *  nova com o texto digitado. */
const SEM_ATIVIDADE = 'sem:atividade'
const OPCAO_SEM_ATIVIDADE = { label: 'Sem atividade — só no produto', value: SEM_ATIVIDADE }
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
watch(showNovoGasto, (aberto) => {
    if (!aberto) alvoDropdownAberto.value = false
    else novoGastoFotos.value = []
})
// Comprovante no "+ gasto" (2026-10-24): sobe antes, vincula no POST.
const novoGastoFotos = ref<FotoPendente[]>([])
const novoGastoEnviandoFoto = ref(false)
async function onFotoNovoGasto(e: Event) {
    const input = e.target as HTMLInputElement
    const files = Array.from(input.files ?? [])
    input.value = ''
    if (!files.length) return
    novoGastoEnviandoFoto.value = true
    try {
        for (const f of files) {
            try { novoGastoFotos.value.push(await uploadFotoAtividade(f, true)) }
            catch (err) { message.error((err as Error).message) }
        }
    } finally { novoGastoEnviandoFoto.value = false }
}
const salvandoLanc = ref(false)
// Chave de envio: um código por formulário ABERTO. Se o mesmo formulário for
// enviado duas vezes (toque duplo, ou a conexão cai e a pessoa manda de novo),
// o servidor reconhece o código e devolve o lançamento já gravado, em vez de
// gravar outro igual. Abrir o formulário de novo gera um código novo.
function novaChaveEnvio(): string {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
    // Sem contexto seguro (http na rede local) não há randomUUID: UUID v4 à mão.
    const b = new Uint8Array(16)
    crypto.getRandomValues(b)
    b[6] = (b[6]! & 0x0f) | 0x40
    b[8] = (b[8]! & 0x3f) | 0x80
    const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}
const chaveEnvioLanc = ref(novaChaveEnvio())
watch([showNovoGasto, showNovoGanho], ([g, n]) => { if (g || n) chaveEnvioLanc.value = novaChaveEnvio() })
const lancForm = ref<{
    tipo: 'gasto' | 'ganho'
    contexto: 'grupo' | 'categoria'
    produtoArtesanalId: string | null
    /** D67: lançamento no card do anúncio. */
    produtoVendaId?: string | null
    categoria: string | null
    /** 'atividade:<id>' for real targets; free label in categoria context. */
    alvo: string | null
    titulo: string | null
    valor: number | null
    data: number | null
    /** Venda (ganho no card de produto/anúncio): unidades × preço unitário. */
    quantidade: number | null
    valorUnitario: number | null
    /** D42: de quem é o lançamento (pessoa do grupo); só sob a lente. */
    responsavelPessoaId?: string | null
}>({ tipo: 'gasto', contexto: 'categoria', produtoArtesanalId: null, categoria: null, alvo: null, titulo: null, valor: null, data: null, quantidade: null, valorUnitario: null, responsavelPessoaId: null })
/** Whether the open ganho modal is the venda form (product/anúncio card). */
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
        produtoArtesanalId: e.produto_artesanal_id,
        produtoVendaId: e.produto_row_id ?? null,
        categoria: null, alvo: null, titulo: null, valor: null, data: hoje.getTime(),
        quantidade: tipo === 'ganho' ? 1 : null, valorUnitario: null,
        // Face "Minhas finanças": em meu nome, sempre.
        responsavelPessoaId: modoProprio.value ? minhaPessoaId.value : null,
    }
    lancAlvoNome.value = e.especie_nome_popular || null
    ;(tipo === 'gasto' ? showNovoGasto : showNovoGanho).value = true
    // D75: o gasto do card não escolhe produção — a lista de alvos é só do ganho.
    if (tipo === 'gasto') alvoOptions.value = []
    else carregarAlvos()
}

// ── Horas trabalhadas ("+ hr trabalhada" no card) ───────────────────────────
// Só tempo. O R$/h vem do servidor (saldo ÷ horas) — nunca é pedido aqui.
const showHoras = ref(false)
useBackButtonClose(showHoras)
// Dropdown da atividade no modal '+ hr trabalhada', controlado — mesma receita
// do select de alvo do '+ gasto': aberto, entra na pilha do Voltar acima do
// modal (Voltar fecha SÓ a lista); o clique fora continua sendo o n-select quem
// fecha, emitindo update:show=false, que também tira a lista da pilha.
// Modal fechado com a lista aberta — solta a lista da pilha pra o próximo
// Voltar não ser consumido por um dropdown que nem existe mais.
const salvandoHoras = ref(false)
const chaveEnvioHoras = ref(novaChaveEnvio())
watch(showHoras, (aberto) => { if (aberto) chaveEnvioHoras.value = novaChaveEnvio() })
const horasAlvoNome = ref<string | null>(null)
// 2026-10-23: `produtoVendaId` — a linha do anúncio (D67) é alvo de horas; na
// lente, só na face "Minhas finanças" (as horas são da pessoa, o R$/h é do quinhão).
const horasForm = ref<{ editId: string | null; produtoArtesanalId: string | null; produtoVendaId: string | null; horas: number | null; inicio: string | null; fim: string | null; data: number | null; nota: string | null }>(
    { editId: null, produtoArtesanalId: null, produtoVendaId: null, horas: null, inicio: null, fim: null, data: null, nota: null },
)
/** Recarrega as barras de horas por dia junto com a tela. */
const horasVersao = ref(0)
/** Início e fim em minutos; fim 00:00 = meia-noite do fim do dia (como o servidor). */
const horarioIntervalo = computed(() => {
    const { inicio, fim } = horasForm.value
    if (!inicio || !fim) return null
    const min = (t: string) => { const [h = 0, m = 0] = t.split(':').map(Number); return h * 60 + m }
    const ini = min(inicio)
    const f = min(fim) === 0 ? 1440 : min(fim)
    return f > ini ? { ini, fim: f } : null
})
const horarioErro = computed(() => {
    const { inicio, fim } = horasForm.value
    if (!inicio && !fim) return null
    if (!inicio || !fim) return 'Preencha início e fim — ou deixe os dois vazios e informe só a duração.'
    return horarioIntervalo.value ? null : 'O fim deve ser depois do início (trabalho que passa da meia-noite: registre um trecho em cada dia).'
})
// Com horário, a duração é a diferença — o campo de duração só mostra.
watch(horarioIntervalo, (iv) => {
    if (iv) horasForm.value.horas = Math.round(((iv.fim - iv.ini) / 60) * 100) / 100
})
const horasPermitidas = computed(() => !grupoContexto.value || modoProprio.value)
/** D89 (2026-11-09): hora só existe onde é de quem olha — lente pessoal e face
 *  "Minhas finanças" do grupo. Na face do grupo e na prestação de contas (a
 *  consulta às contas do grupo da plataforma) não aparece hora de ninguém. */
const horasVisiveis = horasPermitidas
/** R$/h da linha: fora da lente, o do servidor (saldo ÷ horas); na face "minhas",
 *  (meu quinhão nos anúncios da linha) ÷ minhas horas. D75: sem gastos de
 *  produção, o quinhão é o saldo da pessoa. */
function valorHoraLinha(e: PorEspecie): number | null {
    if (!e.horas) return null
    if (!modoProprio.value) return e.valor_hora ?? null
    const quinhao = minhasVendasDaLinha(e).reduce((s, p) => s + (p.quinhao ?? 0), 0)
    return Math.round((quinhao / e.horas) * 100) / 100
}
/** Alvo das horas da linha: o anúncio (linha D67) antes do produto. */
function alvoHorasDe(e: PorEspecie): { produtoArtesanalId: string | null; produtoVendaId: string | null } {
    if (e.produto_row_id) return { produtoArtesanalId: null, produtoVendaId: e.produto_row_id }
    return { produtoArtesanalId: e.produto_artesanal_id, produtoVendaId: null }
}
function fmtHoras(h: number): string {
    const n = Math.round(h * 100) / 100
    return `${n.toLocaleString('pt-BR')} h`
}
// ── "+ hr trabalhada" embaixo do gráfico (2026-10-24) ──────────────────────
// Mesmo modal do card, com um seletor a mais: de qual card de Finanças
// (produto ou anúncio) são as horas. Escolhido o card, o resto do
// formulário é o mesmo (inclusive a produção opcional daquele card).
const horasEscolherCard = ref(false)
const horasCardEscolhido = ref<string | null>(null)
// Cards que aceitam as minhas horas nesta lente (2026-12-23), vindos do
// servidor. Na face "Minhas finanças" do grupo o resumo só traz os cards de
// que sou dona; as horas podem ir em qualquer anúncio do grupo. Sem esta
// lista, quem não tinha card "seu" ficava sem onde registrar.
interface CardHoras { tipo: 'anuncio' | 'produto'; id: string; nome: string }
const cardsHoras = ref<CardHoras[]>([])
async function carregarCardsHoras() {
    if (!horasPermitidas.value) { cardsHoras.value = []; return }
    try {
        const res = await api.get('/auth/gastos/horas/cards')
        const lista = res.ok ? await res.json() : []
        cardsHoras.value = Array.isArray(lista) ? lista : []
    } catch { cardsHoras.value = [] }
}
/** Chave → alvo e nome: os cards do resumo mais os do servidor que não estão nele. */
const alvosDeHoras = computed(() => {
    const m = new Map<string, { nome: string | null; tipo: 'anúncio' | 'produto'; produtoArtesanalId: string | null; produtoVendaId: string | null }>()
    for (const e of data.value?.por_especie ?? []) {
        if (!(e.produto_artesanal_id || e.produto_row_id)) continue
        m.set(chaveLinha(e), { nome: e.especie_nome_popular || null, tipo: e.produto_row_id ? 'anúncio' : 'produto', ...alvoHorasDe(e) })
    }
    for (const c of cardsHoras.value) {
        const chave = c.tipo === 'anuncio' ? `pv:${c.id}` : `pa:${c.id}`
        if (m.has(chave)) continue
        m.set(chave, {
            nome: c.nome || null, tipo: c.tipo === 'anuncio' ? 'anúncio' : 'produto',
            produtoArtesanalId: c.tipo === 'produto' ? c.id : null, produtoVendaId: c.tipo === 'anuncio' ? c.id : null,
        })
    }
    return m
})
const opcoesCardHoras = computed(() => [...alvosDeHoras.value.entries()]
    .map(([value, a]) => ({ label: `${a.nome || 'Sem nome'} · ${a.tipo}`, value }))
    .sort((a, b) => a.label.localeCompare(b.label, 'pt-BR')))
const horasTemAlvo = computed(() => {
    const f = horasForm.value
    return !!f.editId || !!(f.produtoArtesanalId || f.produtoVendaId)
})
// ── Dia tocado no gráfico (2026-10-27) ──────────────────────────────────
// Vale para dois lugares: vira o filtro de período do cabeçalho (Início =
// Fim = o dia) e é a data pré-selecionada de uma hora trabalhada nova.
// Destocar o dia não mexe no filtro — a pessoa escolhe outro período se quiser.
const diaDoGrafico = ref<string | null>(null)
function onDiaDoGrafico(isoDia: string | null) {
    diaDoGrafico.value = isoDia
    if (!isoDia) return
    const ms = dateMs(isoDia)
    if (fromDate.value === ms && toDate.value === ms) return
    fromDate.value = ms
    toDate.value = ms
    preset.value = 'custom'
    load()
}
// ── Semana folheada no gráfico (2026-11-01) ─────────────────────────────
// ‹ ›, "hoje" ou o arrasto no gráfico de horas mudam o período do cabeçalho
// para aquela semana (seg–dom): o resumo inteiro passa a ser daquela semana.
function onSemanaDoGrafico(janela: { de: number; ate: number }) {
    if (fromDate.value === janela.de && toDate.value === janela.ate) return
    diaDoGrafico.value = null
    fromDate.value = janela.de
    toDate.value = janela.ate
    preset.value = 'custom'
    load()
}
/** Data inicial de uma hora trabalhada nova: o dia tocado no gráfico, senão hoje. */
function dataInicialHoras(): number {
    if (diaDoGrafico.value) return dateMs(diaDoGrafico.value)
    const hoje = new Date(); hoje.setHours(0, 0, 0, 0)
    return hoje.getTime()
}
function abrirNovoHorasGeral() {
    horasForm.value = { editId: null, produtoArtesanalId: null, produtoVendaId: null, horas: null, inicio: null, fim: null, data: dataInicialHoras(), nota: null }
    horasAlvoNome.value = null
    horasCardEscolhido.value = null
    horasEscolherCard.value = true
    showHoras.value = true
    // Atualiza a lista ao abrir: um anúncio criado há pouco já entra.
    void carregarCardsHoras()
}
function onEscolherCardHoras(chave: string | null) {
    const a = chave ? alvosDeHoras.value.get(chave) : undefined
    if (!a) return
    horasForm.value = { ...horasForm.value, produtoArtesanalId: a.produtoArtesanalId, produtoVendaId: a.produtoVendaId }
    horasAlvoNome.value = a.nome
}
watch(showHoras, (aberto) => { if (!aberto) horasEscolherCard.value = false })

function abrirNovoHoras(e: PorEspecie) {
    horasEscolherCard.value = false
    horasForm.value = { editId: null, ...alvoHorasDe(e), horas: null, inicio: null, fim: null, data: dataInicialHoras(), nota: null }
    horasAlvoNome.value = e.especie_nome_popular || null
    showHoras.value = true
}
/** "editar" na lista do dia do gráfico (2026-10-27): o mesmo formulário, com o alvo vindo do registro. */
function abrirEditarHorasDoGrafico(r: RegistroHorasGrafico) {
    horasEscolherCard.value = false
    horasForm.value = {
        editId: r.id,
        produtoArtesanalId: r.produto_artesanal_id ?? null, produtoVendaId: r.produto_venda_id ?? null,
        horas: r.horas, inicio: r.hora_inicio ?? null, fim: r.hora_fim ?? null,
        data: r.data_trabalho ? dateMs(r.data_trabalho) : null, nota: r.nota,
    }
    horasAlvoNome.value = r.card
    showHoras.value = true
}
function abrirEditarHoras(e: PorEspecie, h: HorasRegistro) {
    horasEscolherCard.value = false
    horasForm.value = {
        editId: h.id, ...alvoHorasDe(e),
        horas: h.horas, inicio: h.hora_inicio ?? null, fim: h.hora_fim ?? null,
        data: h.data_trabalho ? dateMs(h.data_trabalho) : null, nota: h.nota,
    }
    horasAlvoNome.value = e.especie_nome_popular || null
    showHoras.value = true
}
async function salvarHoras() {
    const f = horasForm.value
    if (!f.horas || f.horas <= 0 || horarioErro.value || !horasTemAlvo.value) return
    salvandoHoras.value = true
    try {
        // Sem horário vai null nos dois: na edição, isso apaga um horário antigo.
        const body = {
            horas: f.horas, hora_inicio: f.inicio || null, hora_fim: f.fim || null,
            nota: f.nota?.trim() || null, data_trabalho: f.data ? localISO(f.data) : null,
        }
        // D77 (2026-10-31): hora não se liga a produção — só o card.
        const res = f.editId
            ? await api.put(`/auth/gastos/horas/${f.editId}`, body)
            // Só o alvo preenchido: o schema é or(produto_artesanal_id, produto_venda_id)
            // e o Joi conta chave com null como presente → 'Dados de entrada inválidos'.
            : await api.post('/auth/gastos/horas', {
                ...body,
                chave_envio: chaveEnvioHoras.value,
                ...(f.produtoVendaId ? { produto_venda_id: f.produtoVendaId } : { produto_artesanal_id: f.produtoArtesanalId }),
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

// ── Mover despesas para outro card (2026-10-23) ─────────────────────────────
// "Selecionar despesas para mover" liga a seleção num card só (moverChave =
// a chave da linha): cada despesa ganha uma caixa, e "Todas as despesas" marca
// tudo. O modal escolhe o card de destino e, dentro dele, a "categoria" — a
// produção (card de produto) ou o rótulo (atividade avulsa). O servidor move
// tudo ou nada (POST /auth/gastos/mover). Só despesas: ganhos e vendas ficam.
const podeMoverDespesas = computed(() => podeGerenciar('financeiro'))
const moverChave = ref<string | null>(null)
const moverIds = ref<string[]>([])
const moverOrigemNome = ref<string | null>(null)
const showMover = ref(false)
useBackButtonClose(showMover)
const movendo = ref(false)
const MOVER_SEM = '__sem__'
const MOVER_MANTER = '__manter__'
const moverForm = ref<{ destino: string | null; categoria: string | null }>({ destino: null, categoria: null })
const moverCategoriaOptions = ref<{ label: string; value: string }[]>([])

/** Despesas de um card de produto: lançamentos de gasto (não vendas). */
function despesasDoCard(e: PorEspecie): string[] {
    return [
        ...(e.atividades ?? []).filter((a) => a.tipo === 'gasto' && !a.quantidade).map((a) => a.id),
    ]
}
function despesasDaCategoria(c: AtividadeCategoria): string[] {
    return c.entries.filter((a) => a.tipo === 'gasto' && !a.quantidade).map((a) => a.id)
}
function iniciarMover(chave: string) {
    moverChave.value = chave
    moverIds.value = []
}
function cancelarMover() {
    moverChave.value = null
    moverIds.value = []
}
function alternarSel(id: string) {
    moverIds.value = moverIds.value.includes(id) ? moverIds.value.filter((x) => x !== id) : [...moverIds.value, id]
}
function todasSelecionadas(ids: string[]): boolean {
    return ids.length > 0 && ids.every((id) => moverIds.value.includes(id))
}
function alternarTodas(ids: string[]) {
    moverIds.value = todasSelecionadas(ids) ? [] : [...ids]
}

/** Valor do destino: 'pv:' anúncio, 'pa:' produto artesanal, 'cat:' atividade avulsa (pelo nome). */
function valorDestinoDaLinha(l: LinhaOrdenada): string | null {
    if (l.atividade) return 'cat:' + l.atividade.nome
    const e = l.especie
    if (!e) return null
    if (e.produto_row_id) return 'pv:' + e.produto_row_id
    if (e.produto_artesanal_id) return 'pa:' + e.produto_artesanal_id
    return null
}
const moverDestinoOptions = computed(() => linhasOrdenadas.value
    .filter((l) => l.chave !== moverChave.value)
    .map((l) => {
        const value = valorDestinoDaLinha(l)
        if (!value) return null
        const e = l.especie
        const tipo = l.atividade ? 'atividade avulsa' : e?.produto_row_id ? 'anúncio' : 'produto artesanal'
        return { label: `${l.nome || 'Sem nome'} · ${tipo}`, value }
    })
    .filter((o): o is { label: string; value: string } => !!o)
    .sort((a, b) => a.label.localeCompare(b.label, 'pt-BR')))
/** Texto digitado no destino = atividade avulsa nova. */
function criarOpcaoCategoria(texto: string) {
    const nome = texto.trim()
    return { label: `${nome} · atividade avulsa nova`, value: 'cat:' + nome }
}
const moverDestinoEhCategoria = computed(() => !!moverForm.value.destino?.startsWith('cat:'))

function abrirMover(origemNome: string) {
    if (!moverIds.value.length) return
    moverOrigemNome.value = origemNome
    moverForm.value = { destino: null, categoria: null }
    moverCategoriaOptions.value = []
    showMover.value = true
}
async function onMoverDestino(v: string | null) {
    moverCategoriaOptions.value = []
    if (!v) { moverForm.value.categoria = null; return }
    if (v.startsWith('cat:')) {
        // Rótulos já usados nessa atividade avulsa, ou um novo digitado.
        const nome = v.slice(4).toLocaleLowerCase('pt-BR')
        const cat = atividadeCategorias.value.find((c) => c.nome.toLocaleLowerCase('pt-BR') === nome)
        const rotulos = [...new Set((cat?.entries ?? []).map((a) => a.processo_rotulo).filter((r): r is string => !!r))]
        moverCategoriaOptions.value = [
            { label: 'Manter o rótulo de cada despesa', value: MOVER_MANTER },
            { label: 'Sem rótulo', value: MOVER_SEM },
            ...rotulos.map((r) => ({ label: r, value: r })),
        ]
        moverForm.value.categoria = MOVER_MANTER
        return
    }
    // Card de produto (D75): a despesa fica solta no card — nada a escolher.
    moverForm.value.categoria = null
}
async function confirmarMover() {
    const f = moverForm.value
    if (!f.destino || !moverIds.value.length) return
    const sep = f.destino.indexOf(':')
    const tipo = f.destino.slice(0, sep)
    const id = f.destino.slice(sep + 1)
    const destino = tipo === 'pv' ? { produto_venda_id: id } : tipo === 'pa' ? { produto_artesanal_id: id } : { categoria: id }
    const body: Record<string, unknown> = { ids: moverIds.value, destino }
    if (tipo === 'cat') {
        if (f.categoria === MOVER_SEM) body.processo_rotulo = null
        else if (f.categoria && f.categoria !== MOVER_MANTER) body.processo_rotulo = f.categoria
    }
    movendo.value = true
    try {
        const res = await api.post('/auth/gastos/mover', body)
        if (!(await respostaOk(res))) return
        const { movidos } = await res.json().catch(() => ({ movidos: moverIds.value.length }))
        message.success(`${movidos} ${movidos === 1 ? 'despesa movida' : 'despesas movidas'}`)
        showMover.value = false
        cancelarMover()
        await load()
    } catch {
        message.error('Erro de conexão')
    } finally {
        movendo.value = false
    }
}

function abrirLancamentoCategoria(c: AtividadeCategoria, tipo: 'gasto' | 'ganho') {
    const hoje = new Date(); hoje.setHours(0, 0, 0, 0)
    lancForm.value = {
        tipo, contexto: 'categoria',
        produtoArtesanalId: null,
        categoria: c.nome, alvo: null, titulo: null, valor: null, data: hoje.getTime(),
        quantidade: null, valorUnitario: null,
        responsavelPessoaId: modoProprio.value ? minhaPessoaId.value : null,
    }
    lancAlvoNome.value = c.nome
    // Options: sub-labels already used in this category.
    const labels = [...new Set(c.entries.map((x) => x.processo_rotulo).filter((l): l is string => !!l))]
    alvoOptions.value = labels.map((l) => ({ label: l, value: l }))
    ;(tipo === 'gasto' ? showNovoGasto : showNovoGanho).value = true
}

async function carregarAlvos() {
    const f = lancForm.value
    // "Sem atividade" existe mesmo antes da lista chegar (ou se ela falhar).
    alvoOptions.value = [OPCAO_SEM_ATIVIDADE]
    if (!f.produtoArtesanalId && !f.produtoVendaId) return
    alvosLoading.value = true
    try {
        const params = new URLSearchParams()
        if (f.produtoArtesanalId) params.set('produto_artesanal_id', f.produtoArtesanalId)
        else if (f.produtoVendaId) params.set('produto_venda_id', f.produtoVendaId)
        const res = await api.get(`/auth/gastos/alvos?${params}`)
        if (res.ok) {
            const alvos: AlvoOption[] = await res.json()
            alvoOptions.value = [OPCAO_SEM_ATIVIDADE, ...alvos.map((a) => ({
                label: a.data ? `${a.rotulo} · ${fmtDate(a.data)}` : a.rotulo,
                value: `${a.tipo}:${a.id}`,
            }))]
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
    // Comprovante do "+ gasto": as fotos já subiram; vão os ids.
    const comprovante = f.tipo === 'gasto' && novoGastoFotos.value.length ? { imagem_ids: novoGastoFotos.value.map((x) => x.id) } : {}
    try {
        let ok: boolean
        if (venda) {
            // Venda manual no card: mesmo lançamento manual (ganho), mas com
            // quantidade e preço unitário — o resumo mostra como uma venda.
            ok = await respostaOk(await api.post('/auth/gastos/atividades', {
                chave_envio: chaveEnvioLanc.value,
                tipo: 'ganho',
                nome: titulo || 'Venda',
                valor: vendaTotal.value,
                quantidade: f.quantidade,
                valor_unitario: f.valorUnitario,
                data_atividade: f.data ? localISO(f.data) : null,
                produto_artesanal_id: f.produtoArtesanalId,
                produto_venda_id: f.produtoVendaId ?? null,
                ...resp,
            }))
        } else if (f.contexto === 'categoria') {
            ok = await respostaOk(await api.post('/auth/gastos/atividades', {
                chave_envio: chaveEnvioLanc.value,
                tipo: f.tipo,
                nome: titulo,
                categoria: f.categoria,
                processo_rotulo: f.alvo?.trim() || null,
                valor: f.valor,
                data_atividade: f.data ? localISO(f.data) : null,
                ...resp,
                ...comprovante,
            }))
        } else {
            // Resolve the alvo: an existing 'tipo:id' option, a typed-new
            // fabricação title (creates a bare atividade), or none at all.
            let alvoTipo: string | null = null
            let alvoId: string | null = null
            const alvoBruto = f.alvo?.trim() || null
            // "Sem atividade — só no produto" = nenhum alvo (nunca cria atividade).
            // D75 (2026-10-31): gasto do card NUNCA pendura em produção — o que
            // sobrar no estado é ignorado; ele vai como lançamento no produto/anúncio.
            const alvo = f.tipo === 'gasto' || alvoBruto === SEM_ATIVIDADE ? null : alvoBruto
            if (alvo) {
                const m = alvo.match(/^(atividade):(.+)$/)
                if (m && alvoOptions.value.some((o) => o.value === alvo)) {
                    alvoTipo = m[1] ?? null; alvoId = m[2] ?? null
                } else {
                    const res = await api.post('/auth/gastos/alvos/atividades', {
                        titulo: alvo,
                        produto_artesanal_id: f.produtoArtesanalId,
                        produto_venda_id: f.produtoVendaId ?? null,
                    })
                    if (!(await respostaOk(res))) return
                    const novo = await res.json()
                    alvoTipo = 'atividade'; alvoId = novo.id
                }
            }
            // D75 (2026-10-31): todo lançamento do card vai por /gastos/atividades.
            // O gasto nunca leva alvo; o ganho pode levar a produção (venda do lote).
            {
                const body: Record<string, unknown> = {
                    chave_envio: chaveEnvioLanc.value,
                    tipo: f.tipo,
                    nome: titulo,
                    valor: f.valor,
                    data_atividade: f.data ? localISO(f.data) : null,
                    produto_artesanal_id: f.produtoArtesanalId,
                    produto_venda_id: f.produtoVendaId ?? null,
                    ...resp,
                    ...comprovante,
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

/** Header label for a species drawer: "1 venda · 3 lançamentos · 2 horas".
 *  Conta as VENDAS (compras, não produtos) e os lançamentos — é o que os
 *  drawers de Detalhes listam desde 2026-10-19 (D75: sem gastos de produção). */
function detalheLabel(e: PorEspecie): string {
    const parts: string[] = []
    const v = e.vendas.reduce((n, x) => n + vendasDoProduto(x).length, 0)
    if (v) parts.push(`${v} ${v === 1 ? 'venda' : 'vendas'}`)
    const n = e.atividades?.length ?? 0
    if (n) parts.push(`${n} ${n === 1 ? 'lançamento' : 'lançamentos'}`)
    // Lente de grupo: horas só na face "minhas" (2026-10-23).
    const h = horasVisiveis.value ? (e.registros_horas?.length ?? 0) : 0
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

const soSemComprovante = ref(false)
interface GastoSemComprovante { chave: string; card: string; origem: string | null; nome: string; valor: number; data: string | null }
const gastosSemComprovante = computed<GastoSemComprovante[]>(() => {
    const out: GastoSemComprovante[] = []
    for (const e of data.value?.por_especie ?? []) {
        const card = e.especie_nome_popular || 'outros produtos'
        for (const a of e.atividades ?? []) {
            if (a.tipo === 'gasto' && !a.imagens?.length) out.push({ chave: `a:${a.id}`, card, origem: a.processo_rotulo, nome: a.nome, valor: a.valor, data: a.data_atividade })
        }
    }
    for (const a of atividades.value) {
        if (a.tipo === 'gasto' && !a.imagens?.length) out.push({ chave: `a:${a.id}`, card: a.categoria ?? a.nome, origem: a.processo_rotulo, nome: a.nome, valor: a.valor, data: a.data_atividade })
    }
    return out.sort((x, y) => y.valor - x.valor)
})


// ── Rename a produto artesanal in place (pencil on its row title) ────────────
const renomearPa = ref<{ id: string | null; nome: string; salvando: boolean }>({ id: null, nome: '', salvando: false })
function abrirRenomearPa(e: PorEspecie) {
    renomearPa.value = { id: e.produto_artesanal_id, nome: e.especie_nome_popular || '', salvando: false }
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
    | { kind: 'categoria'; nome: string; avulsaId: string | null }
    | { kind: 'horas'; id: string }
    | { kind: 'produto'; id: string; nome: string }
    | { kind: 'foto'; e: PorEspecie; foto: { id: string; url: string } }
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
    if (alvo?.kind === 'horas') return 'O registro de horas será apagado de vez. Não dá para recuperar.'
    if (alvo?.kind === 'produto') return `“${alvo.nome}” sai daqui e de Minha produção. Você pode recuperar o produto depois.`
    if (alvo?.kind === 'foto') return alvo.e.produto_row_id ? 'A foto será excluída do anúncio.' : 'A foto será excluída do produto.'
    return 'O lançamento vai para os excluídos — dá para recuperá-lo em “ver excluídos”.'
})

function abrirConfirmRemover(id: string) {
    removerAlvo.value = { kind: 'atividade', id }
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

function abrirConfirmRemoverFoto(e: PorEspecie, foto: { id: string; url: string }) {
    removerAlvo.value = { kind: 'foto', e, foto }
    showConfirmRemover.value = true
}

function abrirConfirmRemoverProduto(e: PorEspecie) {
    if (!e.produto_artesanal_id) return
    removerAlvo.value = { kind: 'produto', id: e.produto_artesanal_id, nome: e.especie_nome_popular || 'este produto' }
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
        } else if (alvo.kind === 'horas') {
            const res = await api.delete(`/auth/gastos/horas/${alvo.id}`)
            if (!res.ok) { message.error('Erro ao apagar o registro de horas'); return false }
            message.success('Registro de horas apagado')
        } else if (alvo.kind === 'foto') {
            if (!(await removerFotoLinha(alvo.e, alvo.foto))) return false
            showConfirmRemover.value = false
            removerAlvo.value = null
            return // o card já foi ajustado no lugar; sem recarregar tudo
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
interface ExcluidoAtividade { id: string; tipo: 'gasto' | 'ganho'; nome: string; valor: number; data_atividade: string | null; deleted_at: string | null }
const showExcluidos = ref(false)
const loadingExcluidos = ref(false)
const excluidos = ref<{ atividades: ExcluidoAtividade[] } | null>(null)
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

async function restaurar(id: string) {
    restaurandoId.value = id
    try {
        const res = await api.post(`/auth/gastos/atividades/${id}/restore`)
        if (!res.ok) { message.error('Erro ao recuperar o lançamento'); return }
        if (excluidos.value) {
            excluidos.value.atividades = excluidos.value.atividades.filter((a) => a.id !== id)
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

<style scoped src="./financas/cartoes.css"></style>
<style scoped src="./financas/financas.css"></style>
