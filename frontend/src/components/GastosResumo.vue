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
        </Teleport>
        <!-- "De quem é" (2026-10-14): filtra o ledger do grupo pelo dono da
             plantação / produto / atividade — ou "do grupo" (sem dono). O
             servidor recorta por item e recalcula os totais. Só na face
             do grupo: a face "Minhas finanças" já é o filtro "eu". Fica na
             página (não na faixa fixa), para a faixa não crescer demais. -->
        <n-select
            v-if="grupoContexto && modo === 'grupo' && !semAcessoFinanceiro"
            v-model:value="donoFiltro"
            :options="donoOptions"
            :loading="pessoasLoading"
            clearable
            filterable
            size="small"
            placeholder="De quem é"
            class="filtro-dono"
            data-test="filtro-dono"
            @update:value="onDonoChange"
        />

        <!-- Horas trabalhadas por dia (2026-10-23): uma barra de 24h por data,
             preenchida nos horários trabalhados. Segue o filtro de período;
             só onde as horas existem (lente pessoal / face "Minhas finanças"). -->
        <HorasDoDiaBarras v-if="horasPermitidas" :de="fromDate" :ate="toDate" :versao="horasVersao" editavel @editar="abrirEditarHorasDoGrafico" @apagar="(r: RegistroHorasGrafico) => abrirConfirmRemoverHoras(r.id)" @dia="onDiaDoGrafico" />
        <!-- 2026-10-24: o mesmo "+ hr trabalhada" dos cards, centralizado embaixo do
             gráfico; o modal pergunta de qual card de Finanças são as horas. -->
        <div v-if="horasPermitidas && opcoesCardHoras.length" class="horas-add-geral">
            <n-button size="small" secondary class="atv-add-btn" data-test="btn-horas-geral" @click="abrirNovoHorasGeral">
                <span class="atv-add-btn-inner">
                    <n-icon :size="22"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12,20A8,8 0 0,0 20,12A8,8 0 0,0 12,4A8,8 0 0,0 4,12A8,8 0 0,0 12,20M12,2A10,10 0 0,1 22,12A10,10 0 0,1 12,22C6.47,22 2,17.5 2,12A10,10 0 0,1 12,2M12.5,7V12.25L17,14.92L16.25,16.15L11,13V7H12.5Z"/></svg></n-icon>
                    <span>+ hr trabalhada</span>
                </span>
            </n-button>
        </div>

        <!-- Visões de Finanças do grupo (2026-10-13), no desenho dos presets:
             Produção (gastos e ganhos do ledger, sem comissão), Comissão (a
             parte do grupo nas vendas dos membros) e Frete (o card de frete).
             Só sob a lente, na face do grupo, com acesso ao financeiro. -->
        <div v-if="mostrarVisoes" class="visao-linha">
            <n-button size="small" :type="visao === 'producao' ? 'primary' : 'default'" @click="setVisao('producao')">Produção</n-button>
            <n-button size="small" :type="visao === 'comissao' ? 'primary' : 'default'" @click="setVisao('comissao')">Comissão</n-button>
            <n-button size="small" :type="visao === 'frete' ? 'primary' : 'default'" @click="setVisao('frete')">Frete</n-button>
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
                        <div class="frete-titulo">🚚 Minhas entregas por Delivery</div>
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
        <template v-if="modo === 'grupo' || grupoContexto">
        <!-- Locked door, explained in place (no financeiro grant under the lens). -->
        <GrupoAcessoPainel v-if="modo === 'grupo' && semAcessoFinanceiro" funcionalidade="financeiro" titulo="Finanças do grupo" />
        <n-spin v-else-if="loading" style="display: block; margin: 40px auto;" />

        <template v-else>
            <!-- ═════ Visão Comissão: a parte do grupo nas vendas dos membros ═════ -->
            <template v-if="mostrarVisoes && visao === 'comissao'">
                <n-spin v-if="loadingComissao" style="display: block; margin: 40px auto;" />
                <template v-else-if="comissao">
                    <n-empty
                        v-if="comissao.totais.compras === 0"
                        :description="preset === 'all'
                            ? 'O grupo ainda não tem vendas pagas. A comissão nasce das vendas dos membros no Mercado.'
                            : 'Nenhuma venda do grupo neste período.'"
                        style="margin-top: 30px;"
                    />
                    <template v-else>
                        <div class="resumo-total">
                            <span v-if="preset !== 'all'" class="resumo-periodo">no período selecionado</span>
                            <span class="resumo-col">
                                <span class="resumo-cap">Vendido</span>
                                <strong>{{ brl(comissao.totais.vendido) }}</strong>
                            </span>
                            <span class="resumo-col resumo-col-center">
                                <span class="resumo-cap">Para o grupo</span>
                                <strong class="val-earn">{{ brl(comissao.totais.grupo) }}</strong>
                            </span>
                            <span class="resumo-col resumo-col-right">
                                <span class="resumo-cap">Quinhões</span>
                                <strong>{{ brl(comissao.totais.quinhoes) }}</strong>
                            </span>
                        </div>
                        <div class="minha-producao-sub minha-parte-aviso">
                            {{ comissao.totais.compras }} {{ comissao.totais.compras === 1 ? 'venda paga' : 'vendas pagas' }}<template v-if="comissao.totais.plataforma > 0"> · comissão da plataforma {{ brl(comissao.totais.plataforma) }}</template><template v-if="comissao.totais.sem_divisao > 0"> · {{ comissao.totais.sem_divisao }} sem divisão registrada (só o bruto conta)</template>
                        </div>

                        <div v-if="comissao.pessoas.length" class="frete-card">
                            <div class="frete-titulo">👥 Por pessoa</div>
                            <div v-for="p in comissao.pessoas" :key="p.chave" class="frete-linha comissao-linha">
                                <span>{{ p.nome }} <em class="comissao-sub">vendeu {{ brl(p.vendido) }}</em></span>
                                <strong class="val-earn">{{ brl(p.parte_grupo) }}</strong>
                            </div>
                        </div>

                        <div v-if="comissao.produtos.length" class="frete-card">
                            <div class="frete-titulo">🧺 Por produto</div>
                            <div v-for="p in comissao.produtos" :key="p.post_id" class="frete-linha comissao-linha">
                                <PessoaAvatar v-if="p.responsavel" :pessoa="p.responsavel" :size="24" class="comissao-dono" />
                                <span>{{ p.titulo }} <em class="comissao-sub">{{ p.unidades }} un. · {{ brl(p.vendido) }}</em></span>
                                <strong class="val-earn">{{ p.parte_grupo == null ? '—' : brl(p.parte_grupo) }}</strong>
                            </div>
                        </div>
                        <div class="frete-nota">
                            A comissão é a porcentagem do grupo em cada venda, congelada no momento do pagamento.
                            O que fica para cada pessoa aparece em Repasses do grupo.
                        </div>
                    </template>
                </template>
            </template>

            <template v-else>
            <n-empty
                v-if="!(mostrarVisoes && visao === 'frete') && (!data || (data.por_especie.length === 0 && atividadeCategorias.length === 0))"
                :description="modoProprio
                    ? (minhaPessoaId
                        ? 'Nada é seu ainda neste grupo. Peça a quem gerencia o grupo para marcar uma produção como sua (“de quem é”), ou cadastre uma produção sua no botão “+ produção” abaixo.'
                        : 'Sua conta ainda não está no quadro de pessoas deste grupo — peça a quem gerencia o grupo para vincular.')
                    : preset === 'all'
                        ? 'Você ainda não registrou nenhum gasto. Cadastre uma produção com o botão “+ produção” abaixo e use o “+ gasto” no card dela.'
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
                <template v-if="!(mostrarVisoes && visao === 'frete')">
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
                        <strong class="val-gasto">{{ brl(data?.total_geral ?? 0) }}</strong>
                    </span>
                    <span class="resumo-col resumo-col-center">
                        <span class="resumo-cap">Saldo</span>
                        <strong :class="saldoTotal < 0 ? 'val-gasto' : 'val-earn'">{{ brl(saldoTotal) }}</strong>
                    </span>
                    <span class="resumo-col resumo-col-right">
                        <span class="resumo-cap">Ganhos</span>
                        <strong class="val-earn">{{ brl(data?.total_earned ?? 0) }}</strong>
                    </span>
                </div>
                <!-- Conferência simples (2026-10-13): quantos gastos do período
                     estão sem foto, e um toque para ver só esses. -->
                <div v-if="grupoContexto" class="sem-comprovante-resumo" :class="{ ok: !gastosSemComprovante.length }" data-test="sem-comprovante-resumo">
                    <span v-if="gastosSemComprovante.length">
                        ⚠ {{ gastosSemComprovante.length }} {{ gastosSemComprovante.length === 1 ? 'gasto sem comprovante' : 'gastos sem comprovante' }} · {{ brl(gastosSemComprovante.reduce((t, g) => t + g.valor, 0)) }}
                    </span>
                    <span v-else>✓ todos os gastos do período têm comprovante</span>
                    <!-- O botão fica enquanto o recorte estiver ligado, mesmo quando a
                         lista esvazia (outro período, outro dono): sem isto a saída
                         sumia e os cards não voltavam (2026-10-16). -->
                    <n-button v-if="gastosSemComprovante.length || soSemComprovante" text size="small" data-test="sem-comprovante-toggle" @click="soSemComprovante = !soSemComprovante">
                        {{ soSemComprovante ? 'ver tudo' : 'ver só esses' }}
                    </n-button>
                </div>

                </template>

                <!--
                  Frete — card PRÓPRIO, fora dos totais acima: os totais são
                  de produção e produto; o frete é repasse de custo de envio
                  (o comprador paga, o vendedor gasta no balcão). Recebido =
                  frete cobrado nas vendas (Correios ou entrega na cidade);
                  pago = o que o vendedor informou na baixa da postagem.
                -->
                <n-empty
                    v-if="mostrarVisoes && visao === 'frete' && !(temFrete && freteResumo)"
                    :description="preset === 'all' ? 'Nenhum frete recebido ou pago nas vendas do grupo.' : 'Nenhum frete neste período.'"
                    style="margin-top: 30px;"
                />
                <div v-if="temFrete && freteResumo && (!mostrarVisoes || visao === 'frete')" class="frete-card">
                    <div class="frete-titulo">📦 Frete</div>
                    <div v-if="freteResumo.recebido_correios > 0" class="frete-linha">
                        <span>Recebido — Correios</span>
                        <strong class="val-earn">{{ brl(freteResumo.recebido_correios) }}</strong>
                    </div>
                    <div v-if="freteResumo.recebido_local > 0" class="frete-linha">
                        <span>Recebido — Delivery</span>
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
                                    {{ fmtDate(g.data) }} — <u>Pedido #{{ g.compra_id.slice(0, 8) }}</u> — {{ g.metodo === 'local' ? 'Delivery' : 'Correios' }}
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
                <!-- Visão (2026-10-26): por produto/atividade (a lista de sempre) ou
                     por etiqueta (um card por categoria, no mesmo desenho). Mesma
                     fileira de botões que Gastos/Saldo/Ganhos. -->
                <div class="ordenar-linha visao-lista-linha" data-test="visao-lista-linha">
                    <n-button size="small" :type="visaoLista === 'produtos' ? 'primary' : 'default'" data-test="visao-produtos" @click="visaoLista = 'produtos'">Por produto/atividade</n-button>
                    <n-button size="small" :type="visaoLista === 'etiquetas' ? 'primary' : 'default'" data-test="visao-etiquetas" @click="visaoLista = 'etiquetas'">Por etiqueta</n-button>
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
                <!-- Por etiqueta (2026-10-26): o card tem o desenho do card de produto —
                     dono (o grupo, sob a lente; você, fora), as fotos somadas dos
                     produtos/anúncios da etiqueta, nome, barras e totais. "Ver os
                     produtos" volta à lista filtrada por essa etiqueta. -->
                <div v-if="visaoLista === 'etiquetas'" class="especie-list" data-test="lista-etiquetas">
                    <n-empty v-if="!cardsPorTag.length" description="Nenhuma etiqueta ainda — ponha etiquetas nos cards (lápis) ou nos anúncios." />
                    <div v-for="c in cardsPorTag" :key="c.id" class="especie-row" data-test="tag-card">
                        <div class="especie-nome">
                            <div class="card-donos" data-test="donos-linha">
                                <PessoaAvatar v-for="r in donosDoCard(null)" :key="r.id" :pessoa="r" :size="28" com-nome class="card-dono" />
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
                    <template v-for="linha in linhasOrdenadas" :key="linha.chave">
                    <div v-for="e in (linha.especie ? [linha.especie] : [])" :key="e.especie_id ?? e.produto_artesanal_id ?? e.produto_row_id ?? 'sem'" class="especie-row" data-test="card-produto">
                        <!-- Nome popular como título, científico como subtítulo abaixo.
                             Produto-artesanal rows carry the product name as título
                             and identify themselves in the subtitle slot. -->
                        <div class="especie-nome">
                            <!-- Dono(s) no topo do card, SEMPRE, como o cabeçalho de
                                 vendedor do card de produto do Mercado: foto + nome,
                                 clicável quando tem conta; iniciais para quem não tem
                                 conta ou foto. Lente: todos os donos, ou o grupo quando a
                                 linha não tem dono definido; fora da lente, você. -->
                            <div class="card-donos" data-test="donos-linha">
                                <PessoaAvatar v-for="r in donosDoCard(e.responsaveis)" :key="r.id" :pessoa="r" :size="28" com-nome class="card-dono" />
                            </div>
                            <!-- Canto superior direito do card: trocar dono (2026-10-14 —
                                 plantação = todas as plantas da espécie nesta lente, produto
                                 = a entidade; producao/gerenciar) e, no produto, a lixeira. -->
                            <div class="card-topo-acoes">
                                <!-- 2026-10-24: o "i" — histórico do card (o que mudou, quem e quando). -->
                                <CardHistoricoBotao v-if="cardHistDe(e)" :tipo="cardHistDe(e)!.tipo" :id="cardHistDe(e)!.id" :titulo="e.especie_nome_popular || e.especie_nome || 'Card'" />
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
                                <div class="especie-titulo">{{ e.especie_nome_popular || e.especie_nome || 'outros produtos' }}</div>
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
                                    <n-dynamic-tags v-model:value="editarTags.nomes" :max="10" :input-props="{ maxlength: 40 }" size="small" />
                                    <n-space justify="center" size="small" class="edicao-inline-acoes">
                                        <n-button size="small" :disabled="editarTags.salvando" @click="editarTags.id = null">Cancelar</n-button>
                                        <n-button size="small" type="primary" :loading="editarTags.salvando" data-test="linha-tags-salvar" @click="salvarTags(e)">Salvar</n-button>
                                    </n-space>
                                </template>
                                <template v-else>
                                    <n-tag v-for="t in (e.tags ?? [])" :key="t.id" size="small" round :bordered="false" class="tag-chip" :class="{ ativa: tagFiltro === t.id }" data-test="linha-tag" @click="alternarTagFiltro(t.id)">{{ t.nome }}</n-tag>
                                    <span v-if="!(e.tags ?? []).length" class="linha-tags-vazio">sem etiqueta</span>
                                    <n-button v-if="podeEditarTags(e)" text size="tiny" class="inline-edit-pencil" title="Adicionar ou tirar etiquetas" data-test="linha-tags-editar" @click="abrirEditarTags(e)">
                                        <template #icon>
                                            <n-icon :size="14"><svg viewBox="0 0 24 24"><path fill="#FFC107" d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25z M20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg></n-icon>
                                        </template>
                                    </n-button>
                                </template>
                            </div>
                            <div v-else-if="e.especie_nome_popular && e.especie_nome" class="especie-sci">{{ e.especie_nome }}</div>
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
                                <img :src="url" :alt="e.especie_nome_popular ?? e.especie_nome ?? ''" />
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
                                        <span v-if="l.parte_plataforma" class="frete-extrato-mov">
                                            <span>comissão da plataforma</span>
                                            <strong class="val-gasto">−{{ brl(l.parte_plataforma) }}</strong>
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
                        <div v-if="horasPermitidas && e.horas" class="especie-horas" data-test="especie-horas">
                            <span>⏱ {{ fmtHoras(e.horas) }} {{ modoProprio ? 'minhas trabalhadas' : 'trabalhadas' }}</span>
                            <span class="especie-horas-sep">·</span>
                            <strong :class="(valorHoraLinha(e) ?? 0) < 0 ? 'val-gasto' : 'val-earn'">{{ brl(valorHoraLinha(e) ?? 0) }}/h</strong>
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
                                            <n-button size="tiny" type="info" :disabled="!moverIds.length" data-test="btn-mover" @click="abrirMover(e.especie_nome_popular || e.especie_nome || 'este card')">
                                                Mover {{ moverIds.length || '' }} para outro card
                                            </n-button>
                                        </span>
                                    </template>
                                </div>
                                <n-collapse v-if="e.processos.length || e.vendas.length || e.atividades?.length || e.registros_horas?.length" class="especie-processos">
                                    <!-- Drawers de gastos — UM POR GASTO (2026-10-19). Antes era um
                                         drawer por processo (planta / atividade), cujo cabeçalho repetia
                                         o nome do produto ou "Produção" e só dentro apareciam os gastos.
                                         Agora o cabeçalho é o próprio gasto (nome · data · valor) e o
                                         corpo traz os dados dele — inclusive a atividade a que pertence,
                                         com o link "ver". -->
                                    <template v-for="p in e.processos" :key="p.tipo + ':' + p.alvo_id">
                                        <n-collapse-item
                                            v-for="it in p.itens"
                                            :key="p.tipo + ':' + p.alvo_id + ':' + it.id"
                                            :name="p.tipo + ':' + p.alvo_id + ':' + it.id"
                                            data-test="gasto-drawer"
                                        >
                                            <template #header>
                                                <div class="proc-header" :class="{ 'proc-header--sel': moverChave === linha.chave }">
                                                    <span v-if="moverChave === linha.chave" class="mover-check" data-test="mover-check" @click.stop><n-checkbox :checked="moverIds.includes(it.id)" @update:checked="alternarSel(it.id)" /></span>
                                                    <span class="proc-badge atv-gasto">gasto</span>
                                                    <span class="proc-rotulo">{{ it.nome }}</span>
                                                    <span v-if="it.data_gasto" class="proc-data">{{ fmtDate(it.data_gasto) }}</span>
                                                </div>
                                            </template>
                                            <template #header-extra>
                                                <strong class="proc-total val-gasto">{{ brl(it.valor) }}</strong>
                                            </template>
                                            <div class="proc-itens">
                                                <div class="proc-item">
                                                    <!-- A que processo o gasto pertence: atividade real (produção)
                                                         abre o detalhe; planta só nomeia. -->
                                                    <div class="proc-item-main gasto-vinculo" data-test="gasto-vinculo">
                                                        <span class="proc-badge" :class="'proc-' + (p.atividade_tipo ?? p.tipo)">{{ rotuloTipo(p.atividade_tipo ?? p.tipo) }}</span>
                                                        <span class="proc-item-nome">{{ p.rotulo }}{{ p.data ? ' · ' + fmtDate(p.data) : '' }}</span>
                                                        <router-link
                                                            v-if="p.tipo === 'atividade'"
                                                            :to="`/atividades/${p.alvo_id}`"
                                                            class="proc-link"
                                                            data-test="proc-link"
                                                        >ver</router-link>
                                                    </div>
                                                    <div v-if="it.descricao" class="proc-item-descricao">{{ it.descricao }}</div>
                                                    <!-- Comprovante (2026-10-13): sob a lente, todo gasto diz se tem foto.
                                                         Sem bloquear nada: a marca é o que torna a falta visível.
                                                         2026-10-24: em qualquer lente, "+ comprovante" (azul) abre a
                                                         edição do gasto, onde a foto é anexada. -->
                                                    <div v-if="(grupoContexto || it.imagens?.length || podeGerenciar('financeiro'))" class="comprovante-linha" :class="{ 'sem-comprovante': grupoContexto && !it.imagens?.length }" data-test="comprovante">
                                                        <template v-if="it.imagens?.length">
                                                            <n-image v-for="f in it.imagens" :key="f.id" :src="f.url" width="34" height="34" object-fit="cover" class="comprovante-thumb" />
                                                            <span>comprovante</span>
                                                        </template>
                                                        <span v-else-if="grupoContexto">⚠ sem comprovante</span>
                                                    </div>
                                                    <BotaoAdicionarFoto v-if="podeGerenciar('financeiro')" somente-clique size="small" rotulo="+ comprovante" data-test="comprovante-adicionar" @click="abrirEditarGasto(p, it)" />
                                                    <div v-if="grupoContexto && it.creator" class="cadastrado-por" data-test="cadastrado-por">
                                                        <span>Cadastrado por</span>
                                                        <UserChip :user="it.creator" />
                                                        <span v-if="it.created_at">· {{ fmtDateTime(it.created_at) }}</span>
                                                    </div>
                                                    <div v-if="grupoContexto && it.responsavel" class="cadastrado-por" data-test="responsavel-tag">
                                                        <span>De</span><PessoaAvatar :pessoa="it.responsavel" :size="20" com-nome />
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
                                    </template>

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
                                                        {{ l.quantidade }} {{ l.quantidade === 1 ? 'unidade' : 'unidades' }}<em v-if="etapaPendente(l.status)" class="venda-etapa" data-test="venda-etapa">{{ etapaPendente(l.status) }}</em>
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
                                                <div v-if="a.tipo === 'gasto' && (grupoContexto || a.imagens?.length || podeGerirLanc(a))" class="comprovante-linha" :class="{ 'sem-comprovante': grupoContexto && !a.imagens?.length }" data-test="comprovante">
                                                    <template v-if="a.imagens?.length">
                                                        <n-image v-for="f in a.imagens" :key="f.id" :src="f.url" width="34" height="34" object-fit="cover" class="comprovante-thumb" />
                                                        <span>comprovante</span>
                                                    </template>
                                                    <span v-else-if="grupoContexto">⚠ sem comprovante</span>
                                                </div>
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
                                        v-if="horasPermitidas && e.registros_horas?.length"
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
                                    Nada registrado ainda para {{ e.especie_nome_popular || e.especie_nome || 'este produto' }} — use “+ Gasto” ou “+ Venda” abaixo.
                                </div>

                                <!-- Add a manual gasto (red), ganho (green) or hours
                                     (neutral) to this species or produto artesanal -->
                                <!-- D67: a linha do anúncio (produto_row_id) também recebe gasto/ganho. -->
                <div v-if="e.especie_id || e.produto_artesanal_id || e.produto_row_id" class="atv-add-row">
                                    <n-button size="small" type="error" secondary class="atv-add-btn" @click="abrirLancamentoGrupo(e, 'gasto')">
                                        <span class="atv-add-btn-inner">
                                            <n-icon :size="22"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12,20C7.59,20 4,16.41 4,12C4,7.59 7.59,4 12,4C16.41,4 20,7.59 20,12C20,16.41 16.41,20 12,20M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M7,13H17V11H7"/></svg></n-icon>
                                            <span>+ gasto</span>
                                        </span>
                                    </n-button>
                                    <!-- 2026-10-23: também na linha do anúncio e na face "Minhas finanças" da lente. -->
                                    <n-button v-if="horasPermitidas && (e.especie_id || e.produto_artesanal_id || e.produto_row_id)" size="small" secondary class="atv-add-btn" data-test="btn-horas" @click="abrirNovoHoras(e)">
                                        <span class="atv-add-btn-inner">
                                            <n-icon :size="22"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12,20A8,8 0 0,0 20,12A8,8 0 0,0 12,4A8,8 0 0,0 4,12A8,8 0 0,0 12,20M12,2A10,10 0 0,1 22,12A10,10 0 0,1 12,22C6.47,22 2,17.5 2,12A10,10 0 0,1 12,2M12.5,7V12.25L17,14.92L16.25,16.15L11,13V7H12.5Z"/></svg></n-icon>
                                            <span>+ hr trabalhada</span>
                                        </span>
                                    </n-button>
                                    <n-button size="small" secondary color="#63e2b7" class="atv-add-btn" @click="abrirLancamentoGrupo(e, 'ganho')">
                                        <span class="atv-add-btn-inner">
                                            <n-icon :size="22"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12,20C7.59,20 4,16.41 4,12C4,7.59 7.59,4 12,4C16.41,4 20,7.59 20,12C20,16.41 16.41,20 12,20M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M13,7H11V11H7V13H11V17H13V13H17V11H13V7Z"/></svg></n-icon>
                                            <span>+ venda</span>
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
                            <!-- Dono(s) no topo do card, como o cabeçalho de vendedor do
                                 card de produto: foto + nome, clicável quando tem conta. -->
                            <div class="card-donos" data-test="donos-linha">
                                <PessoaAvatar v-for="r in donosDoCard(c.responsaveis)" :key="r.id" :pessoa="r" :size="28" com-nome class="card-dono" />
                            </div>
                            <!-- Canto superior direito: trocar dono da atividade (financeiro/gerenciar). -->
                            <div v-if="podeTrocarDonoCategoria(c) || c.avulsaId" class="card-topo-acoes">
                                <CardHistoricoBotao v-if="c.avulsaId" tipo="atividade_avulsa" :id="c.avulsaId" :titulo="c.nome" />
                                <n-button v-if="podeTrocarDonoCategoria(c)" text size="small" class="trocar-dono-topo" title="Trocar dono" data-test="trocar-dono" @click="abrirTrocarDonoCategoria(c)">
                                    <template #icon>
                                        <n-icon :size="20"><svg viewBox="0 0 24 24"><path fill="#FFC107" d="M21.7,13.35L20.7,14.35L18.65,12.3L19.65,11.3C19.86,11.08 20.21,11.08 20.42,11.3L21.7,12.58C21.92,12.79 21.92,13.14 21.7,13.35M12,18.94L18.06,12.88L20.11,14.93L14.06,21H12V18.94M12,14C7.58,14 4,15.79 4,18V20H10V18.11L14.11,14C13.43,14 12.72,14 12,14M12,4A4,4 0 0,0 8,8A4,4 0 0,0 12,12A4,4 0 0,0 16,8A4,4 0 0,0 12,4Z"/></svg></n-icon>
                                    </template>
                                </n-button>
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
                                                <div v-if="a.tipo === 'gasto' && (grupoContexto || a.imagens?.length || podeGerirLanc(a))" class="comprovante-linha" :class="{ 'sem-comprovante': grupoContexto && !a.imagens?.length }" data-test="comprovante">
                                                    <template v-if="a.imagens?.length">
                                                        <n-image v-for="f in a.imagens" :key="f.id" :src="f.url" width="34" height="34" object-fit="cover" class="comprovante-thumb" />
                                                        <span>comprovante</span>
                                                    </template>
                                                    <span v-else-if="grupoContexto">⚠ sem comprovante</span>
                                                </div>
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
        </template>

        <!-- Menu inferior: UM botão de cadastro (2026-10-13; simplificado em
             2026-10-14). "+ produção" abre direto o cadastro de uma produção —
             nome, descrição e fotos; as atividades dela vivem na aba Produção.
             Fora da lente: sempre; na lente, exige producao/gerenciar (a
             produção nasce do grupo). A escolha entre plantação / produto /
             atividade que existia aqui foi removida: produção é uma só. -->
        <Teleport v-if="podeCadastrarProducao" to="#app-bottom-slot">
            <div class="bottom-action-bar" :class="{ 'lens-grupo': !!grupoContexto }">
                <button class="bottom-action-btn" data-test="nova-producao" @click="abrirNovaAtividade">
                    <n-icon :size="20"><span class="produto-artesanal-icon" /></n-icon>
                    <span>+ produção</span>
                </button>
            </div>
        </Teleport>

        <!-- Modal: trocar "de quem é" num card (2026-10-14) — plantação (cada
             planta da espécie nesta lente), produto artesanal ou atividade
             avulsa. Mesmo gesto do "trocar" da aba Produção. -->
        <n-modal v-model:show="showTrocarDono" preset="card" :title="trocarDono.titulo" style="width: 92vw; max-width: 420px;">
            <p v-if="trocarDono.kind === 'anuncio'" class="trocar-dono-nota">
                Esta linha só tem anúncio vendido no Mercado, sem produção por trás: aqui troca a dona do anúncio.
            </p>
            <!-- Um item só: um seletor. Vários (as produções da linha): "aplicar
                 a todos" em cima e um seletor por produção embaixo — cada
                 plantação e cada atividade pode ter o seu produtor. -->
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
            <n-space justify="space-around" style="margin-top: 12px;">
                <n-button :disabled="trocarDono.salvando" @click="showTrocarDono = false">Cancelar</n-button>
                <n-button type="primary" :loading="trocarDono.salvando" data-test="trocar-dono-salvar" @click="salvarTrocarDono">Salvar</n-button>
            </n-space>
        </n-modal>

        <!-- Modal: create a new atividade (name only). The backend only stores
             individual lançamentos, so the empty category lives client-side
             until its first "+ Gasto"/"+ Ganho" is saved from the drawer. -->

        <!-- Modal: visão financeira de um pedido do extrato de frete. Sem
             comprador/endereço/WhatsApp de propósito — acesso a finanças não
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
                    <span>{{ pedidoFrete.metodo === 'local' ? 'Delivery' : 'Correios' }}</span>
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
                    <n-icon :size="34"><span class="produto-artesanal-icon" /></n-icon>
                    <span class="modal-titulo-menu-texto">+ produção</span>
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
                <!-- Fotos — sobem na hora (linhas de imagem avulsas); os
                     imagem_ids vão no POST da produção (mesmo campo que a aba
                     Produção manda). -->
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
                    <BotaoAdicionarFoto multiple class="foto-add-atividade" :disabled="criandoProducao" :loading="novaAtividadeEnviandoFoto" @change="onFotoNovaAtividade" />
                </div>

                <!-- "De quem é" (2026-10-14) — só sob a lente. Na face
                     "Minhas finanças" fica travado em mim. -->
                <ResponsavelSelect v-model="novaProducaoResponsavelId" :disabled="criandoProducao || modoProprio" />

                <!-- ── Produção: nome + descrição opcional ── -->
                    <n-input
                        v-model:value="novoProdutoNome"
                        placeholder="Nome da produção (ex.: tomate, geleia de amora, sabão)"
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
                        <n-button type="primary" :loading="criandoProducao" :disabled="novoProdutoNome.trim().length < 2 || novaAtividadeEnviandoFoto" @click="criarProdutoArtesanal">Cadastrar produção</n-button>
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
                <BotaoAdicionarFoto multiple class="foto-add-atividade" :loading="atividadeFotoOcupada" :rotulo="atividadeForm.tipo === 'gasto' && !atividadeForm.fotos.length ? '+ comprovante (opcional)' : '+ foto'" @change="onFotoEdicao" />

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
                <!-- Vínculo opcional com uma atividade (produção)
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
        <n-modal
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
                <n-select
                    v-if="moverForm.destino"
                    v-model:value="moverForm.categoria"
                    filterable
                    :tag="moverDestinoEhCategoria"
                    :options="moverCategoriaOptions"
                    :loading="moverCategoriasLoading"
                    :placeholder="moverDestinoEhCategoria ? 'Rótulo dentro da atividade' : 'Produção dentro do card'"
                    data-test="mover-categoria"
                />
                <div class="horas-dica">
                    Valor, data, fotos e "de quem é" não mudam. Gastos ligados a uma produção deste card deixam de aparecer nela.
                </div>
                <n-space justify="space-around" class="modal-acoes">
                    <n-button :disabled="movendo" @click="showMover = false">Cancelar</n-button>
                    <n-button type="primary" :loading="movendo" :disabled="!moverForm.destino" data-test="mover-confirmar" @click="confirmarMover">
                        Mover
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
                        <img :src="f.url" alt="" />
                        <button class="novo-foto-remove" type="button" title="Remover foto" :disabled="novoGastoEnviandoFoto || salvandoLanc" @click="novoGastoFotos.splice(i, 1)">×</button>
                    </div>
                </n-carousel>
                <BotaoAdicionarFoto multiple class="foto-add-atividade" data-test="novo-gasto-comprovante" :disabled="salvandoLanc" :loading="novoGastoEnviandoFoto" :rotulo="novoGastoFotos.length ? '+ foto' : '+ comprovante (opcional)'" @change="onFotoNovoGasto" />
                <n-select
                    v-model:value="lancForm.alvo"
                    v-model:show="alvoDropdownAberto"
                    filterable
                    tag
                    clearable
                    :options="alvoOptions"
                    :loading="alvosLoading"
                    :placeholder="lancForm.contexto === 'grupo'
                        ? 'Atividade (opcional — escolha, digite uma nova ou deixe sem)'
                        : 'Fabricação (escolha ou digite uma nova)'"
                />
                <!-- 2026-10-19: o gasto não precisa pendurar em produção
                     nenhuma — a opção "Sem atividade" da lista diz isso. -->
                <div v-if="lancForm.contexto === 'grupo'" class="horas-dica">
                    Sem atividade, o gasto fica só no produto deste card.
                </div>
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

        <!-- Modal: edit a processo gasto item (from a processo drawer). -->
        <n-modal
            v-model:show="showGastoModal"
            preset="card"
            title="Editar gasto"
            style="width: 92vw; max-width: 420px;"
        >
            <div class="atividade-form">
                <!-- Comprovante (2026-10-13): fotos do gasto de produção — anexar e
                     remover gravam na hora, como no lançamento. Sempre opcional. -->
                <n-carousel
                    v-if="gastoForm.fotos.length > 0"
                    :show-dots="gastoForm.fotos.length > 1"
                    :show-arrow="gastoForm.fotos.length > 1"
                    :autoplay="false"
                    class="novo-foto-carousel carousel-fit"
                >
                    <div v-for="(f, i) in gastoForm.fotos" :key="f.id" class="novo-foto-slide carousel-fit-slide">
                        <img :src="f.url" alt="" />
                        <button class="novo-foto-remove" type="button" title="Remover foto" :disabled="gastoFotoOcupada" @click="removerFotoGasto(i)">×</button>
                    </div>
                </n-carousel>
                <BotaoAdicionarFoto multiple class="foto-add-atividade" :loading="gastoFotoOcupada" :rotulo="gastoForm.fotos.length ? '+ foto' : '+ comprovante (opcional)'" @change="onFotoGasto" />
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
import { ref, computed, onMounted, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useMessage } from 'naive-ui'
import { api, getDeviceInfo } from '../utils/api'
import { useAuthStore } from '../stores/AuthStore'
import ENDERECO_DE_REDE_DA_API from '../environment/environment'
import { grupoContexto } from '../stores/GrupoContexto'
import { acessoDe, podeGerenciar, podeVer, permissoesProntas } from '../stores/GrupoPermissoes'
import { pessoasLoading, pessoasOptions, carregarPessoas } from '../stores/GrupoPessoas'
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
import CardHistoricoBotao from './CardHistoricoBotao.vue'
import { useBackButtonClose } from '../utils/backButtonClose'
import { inicioDoDia } from '../utils/dia'

/** Quem cadastrou — a lente de grupo mostra a tag "Cadastrado por" em cada item. */
interface CadastroPor { id: string; username_slug: string | null; nome: string | null }
interface ResponsavelRef { id: string; nome: string; sem_conta: boolean; usuario?: { id: string; username_slug: string | null; nome: string | null; avatar_url: string | null } | null }
interface GastoItem { id: string; nome: string; valor: number; descricao: string | null; data_gasto: string | null; created_at?: string; creator?: CadastroPor | null; responsavel?: ResponsavelRef | null; imagens?: { id: string; url: string }[] }
interface PorProcesso {
    /** 'atividade' (produção — ver atividade_tipo) ou 'planta'. */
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
interface VendaCompraLinha { compra_id: string; data: string; quantidade: number; receita: number; /** Etapa do pedido (2026-10-17): pago mas não entregue ganha uma marca. */ status?: string; /** Quem comprou (2026-10-19) — pessoa ou grupo comprador. */ cliente?: string | null }
interface VendaItem { produto_id: string; titulo: string; unidades: number; receita: number; compras?: VendaCompraLinha[]; /** Dona do anúncio (2026-10-14) — o "trocar dono" troca nela. */ responsavel?: ResponsavelRef | null; /** Anúncio do grupo (2026-10-20): sem produtor, sem repasse. */ do_grupo?: boolean }
interface PorEspecie {
    especie_id: string | null
    especie_nome: string | null
    especie_nome_popular: string | null
    /** Set when this row is a produto artesanal (renders exactly like a species). */
    produto_artesanal_id: string | null
    /** Set when this row is a produto vendido sem vínculo de espécie/PA — one
     *  row per anúncio instead of the old "outros produtos" lump. */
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
    /** As plantações da espécie nesta lente — o "trocar dono" troca em cada uma (2026-10-14). */
    plantas?: { id: string; nome: string | null; responsavel: ResponsavelRef | null }[]
    /** As produções (atividades) da espécie / do produto nesta lente — idem. */
    atividades_producao?: { id: string; rotulo: string; data: string | null; responsavel: ResponsavelRef | null }[]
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
type AtividadeTipo = 'producao'
/** Resumo da atividade a que um registro de horas está ligado. */
interface HorasAtividade { id: string; tipo: AtividadeTipo; subtipo: string | null; data: string | null }
interface HorasRegistro {
    id: string
    horas: number
    nota: string | null
    data_trabalho: string | null
    hora_inicio?: string | null
    hora_fim?: string | null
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
interface AtividadeAvulsaResumo { id: string; nome: string; imagens: { id: string; url: string }[]; responsaveis?: ResponsavelRef[]; /** Dona da própria categoria (2026-10-14); null = do grupo. */ responsavel?: ResponsavelRef | null }
interface Resumo {
    total_geral: number; total_earned: number; frete?: ResumoFrete | null; from: string | null; to: string | null
    por_especie: PorEspecie[]; atividades: AtividadeManual[]; atividades_avulsas?: AtividadeAvulsaResumo[]
    /** Filtro "de quem é" aplicado pelo servidor ('eu' | 'grupo' | id de pessoa | null). */
    dono?: string | null
    /** Minha pessoa no quadro do grupo (sob a lente) — trava o "de quem é" na face "Minhas finanças". */
    minha_pessoa_id?: string | null
}

const message = useMessage()
const router = useRouter()
// A produção cadastrada pelo "+ produção" também vive na aba Produção — o pai
// (MinhasPlantas) recarrega a lista ao receber isto, para o card novo já estar
// lá quando o usuário trocar de aba.
const emit = defineEmits<{ (e: 'producao-criada', tipo: 'produto'): void }>()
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
// operacional (endereço, rastreio, WhatsApp) fica em Entregas/Vendas.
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
// com descrição e fotos próprias; o card mostra e edita no lugar. A linha de
// espécie não tem (várias plantas).
function chaveLinha(e: PorEspecie): string {
    return e.produto_row_id ? `pv:${e.produto_row_id}` : e.produto_artesanal_id ? `pa:${e.produto_artesanal_id}` : (e.especie_id ?? 'sem')
}
/** O card para o "i" (histórico): anúncio, produto artesanal ou espécie. */
function cardHistDe(e: PorEspecie): { tipo: 'anuncio' | 'produto_artesanal' | 'especie'; id: string } | null {
    if (e.produto_row_id) return { tipo: 'anuncio', id: e.produto_row_id }
    if (e.produto_artesanal_id) return { tipo: 'produto_artesanal', id: e.produto_artesanal_id }
    if (e.especie_id) return { tipo: 'especie', id: e.especie_id }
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
        for (const foto of a.imagens ?? []) {
            if (foto.url && urls.length < 8 && !urls.includes(foto.url)) urls.push(foto.url)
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
    fromDate.value = inicioDoDia(fromDate.value)
    toDate.value = inicioDoDia(toDate.value)
    preset.value = (fromDate.value || toDate.value) ? 'custom' : 'all'
    load()
}

// Faixa fixa do filtro (2026-10-27): resolvida uma vez, na montagem — o slot é
// parte da casca (App.vue) e existe antes de qualquer tela montar.
const FILTRO_SLOT_ID = 'app-filtro-slot'
const alvoFiltro = typeof document !== 'undefined' && document.getElementById(FILTRO_SLOT_ID) ? `#${FILTRO_SLOT_ID}` : null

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
    return { producao: 'Produção', atividade: 'Atividade', planta: 'Planta' }[t] ?? t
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
    // Filtro por etiqueta (2026-10-26): só as linhas de anúncio com ela; as
    // atividades avulsas saem, porque não têm etiqueta.
    const porEspecie = (data.value?.por_especie ?? []).filter((e) => !tagFiltro.value || (e.tags ?? []).some((t) => t.id === tagFiltro.value))
    const linhas: LinhaOrdenada[] = [
        ...porEspecie.map((e) => ({
            chave: 'esp-' + (e.especie_id ?? e.produto_artesanal_id ?? e.produto_row_id ?? 'sem'),
            especie: e,
            total: e.total,
            earned: e.earned,
            nome: e.especie_nome_popular ?? e.especie_nome ?? '',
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
        // "De quem é" (2026-10-14): a face "Minhas finanças" da lente é o
        // ledger recortado a mim; a face do grupo filtra pelo seletor.
        if (grupoContexto.value && modo.value === 'minhas') params.set('dono', 'eu')
        else if (grupoContexto.value && donoFiltro.value) params.set('dono', donoFiltro.value)
        const qs = params.toString()
        const res = await api.get(`/auth/gastos/resumo${qs ? `?${qs}` : ''}`)
        if (res.ok) data.value = await res.json()
    } catch {
        /* silent */
    } finally {
        loading.value = false
        horasVersao.value++
    }
    // A face "Minhas finanças" da lente de grupo compartilha o filtro de
    // período — recarrega junto quando é a face visível.
    if (grupoContexto.value && modo.value === 'minhas') loadMinhaParte()
    if (mostrarVisoes.value && visao.value === 'comissao') loadComissao()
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
    return [...por.values()]
        .map((c) => ({ c, chave: 'tag-' + c.id, total: c.total, earned: c.earned, nome: c.nome, valorHora: null as number | null }))
        .sort(compararLinhas as any)
        .map((x) => x.c)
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
}
async function salvarTags(e: PorEspecie) {
    const id = e.produto_row_id ?? e.produto_artesanal_id
    if (!id || editarTags.value.salvando) return
    editarTags.value.salvando = true
    try {
        const rota = e.produto_row_id ? `/auth/produtos/${id}/tags` : `/auth/produtos-artesanais/${id}/tags`
        const res = await api.put(rota, { tags: editarTags.value.nomes })
        const body = await res.json().catch(() => ({}))
        if (!res.ok) { message.error(body?.error ?? 'Não foi possível salvar as etiquetas'); return }
        // A linha mostra a união (produto + anúncios): o que saiu do produto pode
        // continuar por um anúncio; só o servidor sabe — recarrega o resumo.
        e.tags_proprias = body.tags ?? []
        editarTags.value.id = null
        message.success('Etiquetas salvas')
        await load()
    } catch { message.error('Erro de conexão') }
    finally { editarTags.value.salvando = false }
}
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
interface ItemDono { seg: 'plantas' | 'atividades' | 'produtos-artesanais' | 'gastos/atividades-avulsas' | 'produtos'; id: string; rotulo: string; value: string | null; original: string | null }
const trocarDono = ref<{ kind: 'producao' | 'avulsa' | 'anuncio'; itens: ItemDono[]; todos: string | null; titulo: string; salvando: boolean }>(
    { kind: 'producao', itens: [], todos: null, titulo: 'De quem é', salvando: false },
)
/** Tudo que se atribui numa linha, com o produtor atual de cada coisa
 *  (2026-10-14): o produto, cada planta, cada atividade (producao/gerenciar)
 *  e cada anúncio vendido da linha (produtos/gerenciar). Uma linha que só
 *  tem anúncio (sem produção por trás) atribui pelo anúncio — antes ficava
 *  sem botão. */
function itensDonoLinha(e: PorEspecie): ItemDono[] {
    const nome = e.especie_nome_popular || e.especie_nome || 'este produto'
    const item = (seg: ItemDono['seg'], id: string, rotulo: string, atual: string | null): ItemDono => ({ seg, id, rotulo, value: atual, original: atual })
    const itens: ItemDono[] = []
    if (podeGerenciar('producao')) {
        if (e.produto_artesanal_id) itens.push(item('produtos-artesanais', e.produto_artesanal_id, 'Produto', e.responsaveis?.[0]?.id ?? null))
        for (const p of e.plantas ?? []) itens.push(item('plantas', p.id, `Plantação · ${p.nome ?? nome}`, p.responsavel?.id ?? null))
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
    const nome = e.especie_nome_popular || e.especie_nome || 'este produto'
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
watch(() => grupoContexto.value?.id ?? null, (gid) => { donoFiltro.value = null; if (gid) void carregarPessoas() }, { immediate: true })
/** "De quem é" do "+ produção" — só sob a lente. */
const novaProducaoResponsavelId = ref<string | null>(null)

// ── Visões de Finanças do grupo (2026-10-13) ─────────────────────────────────
// Produção = o ledger (sem comissão); Comissão = a parte do grupo nas vendas
// dos membros (endpoint próprio); Frete = o card de frete. Só sob a lente,
// na face do grupo, com acesso ao financeiro — fora disso a tela é a de
// sempre, com o frete dentro do ledger.
type Visao = 'producao' | 'comissao' | 'frete'
const visao = ref<Visao>('producao')
const mostrarVisoes = computed(() => !!grupoContexto.value && modo.value === 'grupo' && !semAcessoFinanceiro.value)
interface ComissaoCompra { compra_id: string; data: string; quantidade: number; vendido: number; parte_grupo: number | null; parte_plataforma: number | null; quinhao: number | null; status?: string }
interface ComissaoProduto { post_id: string; titulo: string; unidades: number; vendido: number; parte_grupo: number | null; parte_plataforma: number | null; quinhao: number | null; imagens: string[]; responsavel?: ResponsavelRef | null; compras: ComissaoCompra[] }
interface ComissaoPessoa { chave: string; nome: string; vendido: number; parte_grupo: number; quinhao: number; compras: number }
interface Comissao { produtos: ComissaoProduto[]; pessoas: ComissaoPessoa[]; totais: { vendido: number; grupo: number; plataforma: number; quinhoes: number; compras: number; sem_divisao: number } }
const comissao = ref<Comissao | null>(null)
const loadingComissao = ref(false)
async function loadComissao() {
    loadingComissao.value = true
    try {
        const params = new URLSearchParams()
        if (fromDate.value) params.set('from', localISO(fromDate.value))
        if (toDate.value) params.set('to', localISO(toDate.value))
        const qs = params.toString()
        const res = await api.get(`/auth/gastos/resumo-comissao${qs ? `?${qs}` : ''}`)
        if (res.ok) comissao.value = await res.json()
    } catch {
        /* silent */
    } finally {
        loadingComissao.value = false
    }
}
function setVisao(v: Visao) {
    if (visao.value === v) return
    visao.value = v
    if (v === 'comissao' && !comissao.value) loadComissao()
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
interface MinhaCompraLinha { compra_id: string; data: string; quantidade: number; vendido: number; quinhao: number | null; parte_grupo: number | null; parte_plataforma: number | null; status?: string }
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
    router.replace({ name: m === 'minhas' ? 'minhas-financas' : 'gastos' })
}
// Carrega a parte do membro ao entrar na face (pela aba, pelo swipe ou por
// deep link em /minhas-financas); o filtro de período recarrega em `load`.
watch(modo, (m) => { if (m === 'minhas') loadMinhaParte() }, { immediate: true })
// Trocar de face recarrega o ledger: o recorte "eu" da face "Minhas
// finanças" vive no servidor (`dono=eu`), não num filtro de tela.
watch(modo, () => { void load() })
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
type VendaLinhaDrawer = { compra_id: string; data: string | null; quantidade: number; receita: number; status?: string; cliente?: string | null }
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
    ...(minhaParte.value?.produtos ?? []).flatMap((p) => [p.vendido, p.gastos_producao ?? 0]),
))
function pctMinha(v: number): number {
    if (v <= 0) return 0
    return Math.max(2, Math.round((v / maxMinha.value) * 100))
}

// ── "+ produção" ─────────────────────────────────────────────────────────────
// Um botão, um cadastro (2026-10-14): a produção é o produto artesanal — o
// mesmo POST da aba Produção; a linha aparece aqui porque o resumo semeia toda
// a produção. Fora da lente: sempre; na lente, exige producao/gerenciar.
const showNovaAtividade = ref(false)
const podeCadastrarProducao = computed(() => !grupoContexto.value || podeGerenciar('producao'))
useBackButtonClose(showNovaAtividade)
const criandoProducao = ref(false)

// Produção: nome (≥ 2) + descrição opcional.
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
        if (grupoContexto.value) body.responsavel_pessoa_id = novaProducaoResponsavelId.value ?? null
        const res = await api.post('/auth/produtos-artesanais', body)
        const data = await res.json().catch(() => ({}))
        if (!res.ok) { message.error(data?.error ?? data?.details?.[0] ?? 'Erro ao cadastrar produção'); return }
        showNovaAtividade.value = false
        novoProdutoNome.value = ''
        novoProdutoDescricao.value = ''
        novaAtividadeFotos.value = []
        message.success(`Produção cadastrada — ela já aparece aqui e em ${grupoContexto.value ? 'Produção do grupo' : 'Minha produção'}.`)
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

function abrirNovaAtividade() {
    novaAtividadeFotos.value = []
    novaProducaoResponsavelId.value = modoProprio.value ? minhaPessoaId.value : null
    novoProdutoNome.value = ''
    novoProdutoDescricao.value = ''
    showNovaAtividade.value = true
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
const novoGastoFotos = ref<{ id: string; url: string }[]>([])
const novoGastoEnviandoFoto = ref(false)
async function onFotoNovoGasto(e: Event) {
    const input = e.target as HTMLInputElement
    const files = Array.from(input.files ?? [])
    input.value = ''
    if (!files.length) return
    novoGastoEnviandoFoto.value = true
    try {
        for (const f of files) {
            try { novoGastoFotos.value.push(await uploadFotoAtividade(f)) }
            catch (err) { message.error((err as Error).message) }
        }
    } finally { novoGastoEnviandoFoto.value = false }
}
const salvandoLanc = ref(false)
const lancForm = ref<{
    tipo: 'gasto' | 'ganho'
    contexto: 'grupo' | 'categoria'
    especieId: string | null
    produtoArtesanalId: string | null
    /** D67: lançamento no card do anúncio. */
    produtoVendaId?: string | null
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
        produtoVendaId: e.produto_row_id ?? null,
        categoria: null, alvo: null, titulo: null, valor: null, data: hoje.getTime(),
        quantidade: tipo === 'ganho' ? 1 : null, valorUnitario: null,
        // Face "Minhas finanças": em meu nome, sempre.
        responsavelPessoaId: modoProprio.value ? minhaPessoaId.value : null,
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
// 2026-10-23: `produtoVendaId` — a linha do anúncio (D67) é alvo de horas; na
// lente, só na face "Minhas finanças" (as horas são da pessoa, o R$/h é do quinhão).
const horasForm = ref<{ editId: string | null; especieId: string | null; produtoArtesanalId: string | null; produtoVendaId: string | null; horas: number | null; inicio: string | null; fim: string | null; data: number | null; nota: string | null; atividadeId: string | null }>(
    { editId: null, especieId: null, produtoArtesanalId: null, produtoVendaId: null, horas: null, inicio: null, fim: null, data: null, nota: null, atividadeId: null },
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
/** R$/h da linha: fora da lente, o do servidor (saldo ÷ horas); na face "minhas", (meu saldo nos anúncios da linha) ÷ minhas horas. */
function valorHoraLinha(e: PorEspecie): number | null {
    if (!e.horas) return null
    if (!modoProprio.value) return e.valor_hora ?? null
    const saldo = minhasVendasDaLinha(e).reduce((s, p) => s + (p.saldo ?? 0), 0)
    return Math.round((saldo / e.horas) * 100) / 100
}
/** Atividades (produção) da espécie/produto da linha, para
 *  o seletor opcional do formulário de horas. Mesma fonte dos alvos de gasto,
 *  filtrada a tipo 'atividade' (plantas não recebem horas). */
const horasAtividadeOptions = ref<{ label: string; value: string }[]>([])
const horasAtividadesLoading = ref(false)
async function carregarAtividadesHoras() {
    const f = horasForm.value
    horasAtividadeOptions.value = []
    if (!f.especieId && !f.produtoArtesanalId && !f.produtoVendaId) return
    horasAtividadesLoading.value = true
    try {
        const params = new URLSearchParams()
        if (f.produtoVendaId) params.set('produto_venda_id', f.produtoVendaId)
        else if (f.especieId) params.set('especie_id', f.especieId)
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
/** Alvo das horas da linha: o anúncio (linha D67) antes da espécie / do produto. */
function alvoHorasDe(e: PorEspecie): { especieId: string | null; produtoArtesanalId: string | null; produtoVendaId: string | null } {
    if (e.produto_row_id) return { especieId: null, produtoArtesanalId: null, produtoVendaId: e.produto_row_id }
    return { especieId: e.especie_id, produtoArtesanalId: e.produto_artesanal_id, produtoVendaId: null }
}
function fmtHoras(h: number): string {
    const n = Math.round(h * 100) / 100
    return `${n.toLocaleString('pt-BR')} h`
}
// ── "+ hr trabalhada" embaixo do gráfico (2026-10-24) ──────────────────────
// Mesmo modal do card, com um seletor a mais: de qual card de Finanças
// (espécie, produto ou anúncio) são as horas. Escolhido o card, o resto do
// formulário é o mesmo (inclusive a produção opcional daquele card).
const horasEscolherCard = ref(false)
const horasCardEscolhido = ref<string | null>(null)
const opcoesCardHoras = computed(() => (data.value?.por_especie ?? [])
    .filter((e) => e.especie_id || e.produto_artesanal_id || e.produto_row_id)
    .map((e) => ({
        label: `${e.especie_nome_popular || e.especie_nome || 'Sem nome'} · ${e.produto_row_id ? 'anúncio' : e.produto_artesanal_id ? 'produto' : 'espécie'}`,
        value: chaveLinha(e),
    }))
    .sort((a, b) => a.label.localeCompare(b.label, 'pt-BR')))
const horasTemAlvo = computed(() => {
    const f = horasForm.value
    return !!f.editId || !!(f.especieId || f.produtoArtesanalId || f.produtoVendaId)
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
/** Data inicial de uma hora trabalhada nova: o dia tocado no gráfico, senão hoje. */
function dataInicialHoras(): number {
    if (diaDoGrafico.value) return dateMs(diaDoGrafico.value)
    const hoje = new Date(); hoje.setHours(0, 0, 0, 0)
    return hoje.getTime()
}
function abrirNovoHorasGeral() {
    horasForm.value = { editId: null, especieId: null, produtoArtesanalId: null, produtoVendaId: null, horas: null, inicio: null, fim: null, data: dataInicialHoras(), nota: null, atividadeId: null }
    horasAlvoNome.value = null
    horasCardEscolhido.value = null
    horasAtividadeOptions.value = []
    horasEscolherCard.value = true
    showHoras.value = true
}
function onEscolherCardHoras(chave: string | null) {
    const e = (data.value?.por_especie ?? []).find((x) => chaveLinha(x) === chave)
    if (!e) return
    horasForm.value = { ...horasForm.value, ...alvoHorasDe(e), atividadeId: null }
    horasAlvoNome.value = e.especie_nome_popular || e.especie_nome || null
    carregarAtividadesHoras()
}
watch(showHoras, (aberto) => { if (!aberto) horasEscolherCard.value = false })

function abrirNovoHoras(e: PorEspecie) {
    horasEscolherCard.value = false
    horasForm.value = { editId: null, ...alvoHorasDe(e), horas: null, inicio: null, fim: null, data: dataInicialHoras(), nota: null, atividadeId: null }
    horasAlvoNome.value = e.especie_nome_popular || e.especie_nome || null
    showHoras.value = true
    carregarAtividadesHoras()
}
/** "editar" na lista do dia do gráfico (2026-10-27): o mesmo formulário, com o alvo vindo do registro. */
function abrirEditarHorasDoGrafico(r: RegistroHorasGrafico) {
    horasEscolherCard.value = false
    horasForm.value = {
        editId: r.id,
        especieId: r.especie_id ?? null, produtoArtesanalId: r.produto_artesanal_id ?? null, produtoVendaId: r.produto_venda_id ?? null,
        horas: r.horas, inicio: r.hora_inicio ?? null, fim: r.hora_fim ?? null,
        data: r.data_trabalho ? dateMs(r.data_trabalho) : null, nota: r.nota,
        atividadeId: r.atividade_id ?? null,
    }
    horasAlvoNome.value = r.card
    showHoras.value = true
    carregarAtividadesHoras()
}
function abrirEditarHoras(e: PorEspecie, h: HorasRegistro) {
    horasEscolherCard.value = false
    horasForm.value = {
        editId: h.id, ...alvoHorasDe(e),
        horas: h.horas, inicio: h.hora_inicio ?? null, fim: h.hora_fim ?? null,
        data: h.data_trabalho ? dateMs(h.data_trabalho) : null, nota: h.nota,
        atividadeId: h.atividade_id ?? h.atividade?.id ?? null,
    }
    horasAlvoNome.value = e.especie_nome_popular || e.especie_nome || null
    showHoras.value = true
    carregarAtividadesHoras()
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
        const res = f.editId
            // Na edição, atividade_id vai sempre: null desvincula.
            ? await api.put(`/auth/gastos/horas/${f.editId}`, { ...body, atividade_id: f.atividadeId })
            // Só o alvo preenchido: o schema é xor(especie_id, produto_artesanal_id)
            // e o Joi conta chave com null como presente → 'Dados de entrada inválidos'.
            // atividade_id só quando escolhida (o back deriva espécie/produto dela).
            : await api.post('/auth/gastos/horas', {
                ...body,
                ...(f.produtoVendaId ? { produto_venda_id: f.produtoVendaId } : f.especieId ? { especie_id: f.especieId } : { produto_artesanal_id: f.produtoArtesanalId }),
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
const moverCategoriasLoading = ref(false)

/** Despesas de um card de produto: gastos de produção + lançamentos de gasto (não vendas). */
function despesasDoCard(e: PorEspecie): string[] {
    return [
        ...e.processos.flatMap((p) => p.itens.map((it) => it.id)),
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

/** Valor do destino: 'pv:' anúncio, 'pa:' produto artesanal, 'esp:' espécie, 'cat:' atividade avulsa (pelo nome). */
function valorDestinoDaLinha(l: LinhaOrdenada): string | null {
    if (l.atividade) return 'cat:' + l.atividade.nome
    const e = l.especie
    if (!e) return null
    if (e.produto_row_id) return 'pv:' + e.produto_row_id
    if (e.produto_artesanal_id) return 'pa:' + e.produto_artesanal_id
    if (e.especie_id) return 'esp:' + e.especie_id
    return null
}
const moverDestinoOptions = computed(() => linhasOrdenadas.value
    .filter((l) => l.chave !== moverChave.value)
    .map((l) => {
        const value = valorDestinoDaLinha(l)
        if (!value) return null
        const e = l.especie
        const tipo = l.atividade ? 'atividade avulsa' : e?.produto_row_id ? 'anúncio' : e?.produto_artesanal_id ? 'produto artesanal' : 'espécie'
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
    // Card de produto: as produções dele (mesma fonte do + gasto).
    moverCategoriaOptions.value = [{ label: 'Sem produção — só no card', value: MOVER_SEM }]
    moverForm.value.categoria = MOVER_SEM
    const [tipo, id] = [v.slice(0, v.indexOf(':')), v.slice(v.indexOf(':') + 1)]
    const chaveParam = tipo === 'pv' ? 'produto_venda_id' : tipo === 'pa' ? 'produto_artesanal_id' : 'especie_id'
    moverCategoriasLoading.value = true
    try {
        const res = await api.get(`/auth/gastos/alvos?${new URLSearchParams({ [chaveParam]: id })}`)
        if (res.ok && moverForm.value.destino === v) {
            const alvos: AlvoOption[] = await res.json()
            moverCategoriaOptions.value = [
                { label: 'Sem produção — só no card', value: MOVER_SEM },
                ...alvos.filter((a) => a.tipo === 'atividade').map((a) => ({ label: a.data ? `${a.rotulo} · ${fmtDate(a.data)}` : a.rotulo, value: a.id })),
            ]
        }
    } catch {
        /* silent — fica "sem produção" */
    } finally {
        moverCategoriasLoading.value = false
    }
}
async function confirmarMover() {
    const f = moverForm.value
    if (!f.destino || !moverIds.value.length) return
    const sep = f.destino.indexOf(':')
    const tipo = f.destino.slice(0, sep)
    const id = f.destino.slice(sep + 1)
    const destino = tipo === 'pv' ? { produto_venda_id: id } : tipo === 'pa' ? { produto_artesanal_id: id } : tipo === 'esp' ? { especie_id: id } : { categoria: id }
    const body: Record<string, unknown> = { ids: moverIds.value, destino }
    if (tipo === 'cat') {
        if (f.categoria === MOVER_SEM) body.processo_rotulo = null
        else if (f.categoria && f.categoria !== MOVER_MANTER) body.processo_rotulo = f.categoria
    } else if (f.categoria && f.categoria !== MOVER_SEM) {
        body.atividade_id = f.categoria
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
        especieId: null, produtoArtesanalId: null,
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
    if (!f.especieId && !f.produtoArtesanalId && !f.produtoVendaId) return
    alvosLoading.value = true
    try {
        const params = new URLSearchParams()
        if (f.especieId) params.set('especie_id', f.especieId)
        else if (f.produtoArtesanalId) params.set('produto_artesanal_id', f.produtoArtesanalId)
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
                tipo: 'ganho',
                nome: titulo || 'Venda',
                valor: vendaTotal.value,
                quantidade: f.quantidade,
                valor_unitario: f.valorUnitario,
                data_atividade: f.data ? localISO(f.data) : null,
                especie_id: f.especieId,
                produto_artesanal_id: f.produtoArtesanalId,
                produto_venda_id: f.produtoVendaId ?? null,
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
                ...comprovante,
            }))
        } else {
            // Resolve the alvo: an existing 'tipo:id' option, a typed-new
            // fabricação title (creates a bare atividade), or none at all.
            let alvoTipo: string | null = null
            let alvoId: string | null = null
            const alvoBruto = f.alvo?.trim() || null
            // "Sem atividade — só no produto" = nenhum alvo (nunca cria atividade).
            const alvo = alvoBruto === SEM_ATIVIDADE ? null : alvoBruto
            if (alvo) {
                const m = alvo.match(/^(atividade|planta):(.+)$/)
                if (m && alvoOptions.value.some((o) => o.value === alvo)) {
                    alvoTipo = m[1] ?? null; alvoId = m[2] ?? null
                } else {
                    const res = await api.post('/auth/gastos/alvos/atividades', {
                        titulo: alvo,
                        especie_id: f.especieId,
                        produto_artesanal_id: f.produtoArtesanalId,
                        produto_venda_id: f.produtoVendaId ?? null,
                    })
                    if (!(await respostaOk(res))) return
                    const novo = await res.json()
                    alvoTipo = 'atividade'; alvoId = novo.id
                }
            }
            // Face "Minhas finanças" (próprio): o gasto de produção pede
            // gerenciar a produção do grupo; o membro lança como lançamento
            // manual ligado à atividade (mesmo card, mesmo total).
            if (alvoTipo && alvoId && f.tipo === 'gasto' && !modoProprio.value) {
                // A gasto on a concrete processo is a real gasto row — it lands
                // inside that processo's drawer with the other gasto items.
                ok = await respostaOk(await api.post(`/auth/${SEGMENT[alvoTipo]}/${alvoId}/gastos`, {
                    nome: titulo,
                    valor: f.valor,
                    data_gasto: f.data ? localISO(f.data) : null,
                    ...resp,
                    ...comprovante,
                }))
            } else {
                const body: Record<string, unknown> = {
                    tipo: f.tipo,
                    nome: titulo,
                    valor: f.valor,
                    data_atividade: f.data ? localISO(f.data) : null,
                    especie_id: f.especieId,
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

/** Header label for a species drawer: "2 gastos · 1 venda · 3 lançamentos · 2 horas".
 *  Conta os GASTOS (não os processos) e as VENDAS (compras, não produtos) —
 *  é o que os drawers de Detalhes listam desde 2026-10-19. */
function detalheLabel(e: PorEspecie): string {
    const parts: string[] = []
    const g = e.processos.reduce((n, p) => n + p.itens.length, 0)
    if (g) parts.push(`${g} ${g === 1 ? 'gasto' : 'gastos'}`)
    const v = e.vendas.reduce((n, x) => n + vendasDoProduto(x).length, 0)
    if (v) parts.push(`${v} ${v === 1 ? 'venda' : 'vendas'}`)
    const n = e.atividades?.length ?? 0
    if (n) parts.push(`${n} ${n === 1 ? 'lançamento' : 'lançamentos'}`)
    // Lente de grupo: horas só na face "minhas" (2026-10-23).
    const h = horasPermitidas.value ? (e.registros_horas?.length ?? 0) : 0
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
const gastoForm = ref<{ tipo: string; alvoId: string; id: string; nome: string | null; valor: number | null; data: number | null; descricao: string | null; fotos: { id: string; url: string }[] }>(
    { tipo: 'atividade', alvoId: '', id: '', nome: null, valor: null, data: null, descricao: null, fotos: [] },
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
        fotos: [...(it.imagens ?? [])],
    }
    showGastoModal.value = true
}

// ── Comprovante do gasto de produção (2026-10-13) ────────────────────────────
const gastoFotoOcupada = ref(false)
function sincronizarFotosDoGasto(gastoId: string, fotos: { id: string; url: string }[]) {
    for (const e of data.value?.por_especie ?? []) {
        for (const p of e.processos) {
            const it = p.itens.find((i) => i.id === gastoId)
            if (it) it.imagens = [...fotos]
        }
    }
}
async function onFotoGasto(e: Event) {
    const input = e.target as HTMLInputElement
    const files = Array.from(input.files ?? [])
    input.value = ''
    const f = gastoForm.value
    if (!files.length || !f.id) return
    gastoFotoOcupada.value = true
    try {
        for (const file of files) {
            try {
                const enviada = await uploadFotoAtividade(file)
                const res = await api.post(`/auth/${SEGMENT[f.tipo]}/${f.alvoId}/gastos/${f.id}/imagens`, { imagem_id: enviada.id })
                const link = await res.json().catch(() => ({}))
                if (!res.ok) { message.error(link?.error ?? 'Falha ao anexar o comprovante'); continue }
                f.fotos.push({ id: link.id, url: link.url ?? enviada.url })
            } catch (err) { message.error((err as Error).message) }
        }
        sincronizarFotosDoGasto(f.id, f.fotos)
    } finally { gastoFotoOcupada.value = false }
}
async function removerFotoGasto(i: number) {
    const f = gastoForm.value
    const foto = f.fotos[i]
    if (!f.id || !foto) return
    gastoFotoOcupada.value = true
    try {
        const res = await api.delete(`/auth/${SEGMENT[f.tipo]}/${f.alvoId}/gastos/${f.id}/imagens/${foto.id}`)
        if (!res.ok && res.status !== 204) { message.error('Falha ao remover a foto'); return }
        f.fotos.splice(i, 1)
        sincronizarFotosDoGasto(f.id, f.fotos)
    } catch { message.error('Erro de conexão') }
    finally { gastoFotoOcupada.value = false }
}

// Conferência: todo gasto do período (produção e lançamentos) sem foto.
const soSemComprovante = ref(false)
interface GastoSemComprovante { chave: string; card: string; origem: string | null; nome: string; valor: number; data: string | null }
const gastosSemComprovante = computed<GastoSemComprovante[]>(() => {
    const out: GastoSemComprovante[] = []
    for (const e of data.value?.por_especie ?? []) {
        const card = e.especie_nome_popular || e.especie_nome || 'outros produtos'
        for (const p of e.processos) {
            for (const it of p.itens) {
                if (!it.imagens?.length) out.push({ chave: `g:${it.id}`, card, origem: p.rotulo, nome: it.nome, valor: it.valor, data: it.data_gasto })
            }
        }
        for (const a of e.atividades ?? []) {
            if (a.tipo === 'gasto' && !a.imagens?.length) out.push({ chave: `a:${a.id}`, card, origem: a.processo_rotulo, nome: a.nome, valor: a.valor, data: a.data_atividade })
        }
    }
    for (const a of atividades.value) {
        if (a.tipo === 'gasto' && !a.imagens?.length) out.push({ chave: `a:${a.id}`, card: a.categoria ?? a.nome, origem: a.processo_rotulo, nome: a.nome, valor: a.valor, data: a.data_atividade })
    }
    return out.sort((x, y) => y.valor - x.valor)
})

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
    if (alvo?.kind === 'horas') return 'O registro de horas será apagado de vez — horas não passam pelos excluídos.'
    if (alvo?.kind === 'produto') return `“${alvo.nome}” será excluído — some daqui e de Minha produção. Você pode recuperá-lo depois.`
    if (alvo?.kind === 'foto') return alvo.e.produto_row_id ? 'A foto será excluída do anúncio.' : 'A foto será excluída do produto.'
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

function abrirConfirmRemoverFoto(e: PorEspecie, foto: { id: string; url: string }) {
    removerAlvo.value = { kind: 'foto', e, foto }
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
    flex-direction: column;
    gap: 6px;
}
.pa-renomear .n-input { width: 100%; }
/* Edição no lugar (nome, descrição): botões numa linha própria, centralizados, abaixo do campo. */
.edicao-inline-acoes { margin-top: 6px; width: 100%; }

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
/* Venda clicável (2026-10-17): abre o pedido em Vendas. Azul info = ação,
   como em todo link da tela (convenção de 2026-10-05). */
.minha-parte-pedido--link,
.venda-compra-linha--link {
    cursor: pointer;
    border-radius: 6px;
}
.minha-parte-pedido--link:hover,
.minha-parte-pedido--link:focus-visible,
.venda-compra-linha--link:hover,
.venda-compra-linha--link:focus-visible {
    background: rgba(112, 192, 232, 0.08);
    outline: none;
}
.venda-link-texto { color: var(--cor-link, #70c0e8); }
/* Etapa do pedido pago e ainda não entregue — mesma voz do "a receber" do frete. */
.venda-etapa {
    margin-left: 6px;
    font-style: italic;
    font-size: 0.74rem;
    color: #e8a24a;
}
.minha-venda-abrir {
    display: block;
    text-align: right;
    font-size: 0.72rem;
    color: var(--cor-link, #70c0e8);
    padding-top: 2px;
}
/* Bloco "Minhas vendas no grupo" dentro do card do produto (face própria). */
.minhas-vendas-bloco {
    margin: 8px 0 4px;
    padding: 8px 10px;
    border: 1px dashed rgba(128, 128, 128, 0.3);
    border-radius: 8px;
}
.minhas-vendas-produto + .minhas-vendas-produto {
    margin-top: 8px;
    padding-top: 8px;
    border-top: 1px dotted rgba(128, 128, 128, 0.25);
}
.minhas-vendas-cab {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 8px;
    flex-wrap: wrap;
}
.minhas-vendas-titulo {
    font-size: 0.78rem;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    opacity: 0.75;
}
.minhas-vendas-unidades {
    font-size: 0.78rem;
    opacity: 0.7;
}
.minhas-vendas-totais {
    margin: 4px 0 2px;
}
.minhas-vendas-vazio {
    font-size: 0.8rem;
    opacity: 0.7;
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
/* Fichas Produção / Comissão / Frete — mesmo desenho dos presets acima. */
.visao-linha {
    display: flex;
    gap: 8px;
    justify-content: space-around;
    margin: -8px 0 20px;
}
.comissao-linha > span { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
/* Comprovante do gasto: miniaturas + "comprovante", ou o aviso âmbar. */
.comprovante-linha { display: flex; align-items: center; gap: 6px; margin-top: 4px; font-size: 0.78rem; color: rgba(255, 255, 255, 0.6); }
.comprovante-linha.sem-comprovante { color: #e8a24a; }
.comprovante-thumb { border-radius: 4px; overflow: hidden; }
.sem-comprovante-resumo {
    display: flex; align-items: center; justify-content: center; gap: 10px; flex-wrap: wrap;
    margin: 10px 0 4px; padding: 8px 12px; border-radius: 8px;
    background: rgba(232, 162, 74, 0.1); color: #e8a24a; font-size: 0.85rem;
}
.sem-comprovante-resumo.ok { background: rgba(127, 231, 196, 0.08); color: #7fe7c4; }
.sem-comprovante-lista { margin-top: 12px; }
.comissao-linha > span:first-of-type { flex: 1; }
.comissao-dono { margin-right: 8px; flex: none; }
/* Dono(s) no topo do card — o mesmo cabeçalho de vendedor do card de produto
   (.produto-seller): faixa levemente clara, foto + nome, um dono por linha.
   As margens negativas levam a faixa até as bordas do card (.especie-row:
   padding 12px 16px). */
.card-donos {
    display: flex;
    flex-direction: column;
    margin: -12px -16px 10px;
    border-radius: 8px 8px 0 0;
    background-color: rgba(255, 255, 255, 0.03);
    text-align: left;
}
.card-dono { padding: 8px 10px; gap: 10px; }
.card-dono.pessoa-avatar-link:hover { background-color: rgba(255, 255, 255, 0.06); }
.comissao-sub { font-style: normal; font-size: 0.78rem; color: rgba(255, 255, 255, 0.55); }
.filtro-datas {
    display: flex;
    align-items: center;
    gap: 8px;
}
/* Filtro "De quem é" (2026-10-14) — primeiro item da página, mesma largura. */
.filtro-dono { width: 100%; margin: 8px 0 14px; }
/* Na faixa fixa do topo (teleportado para #app-filtro-slot): mesmo fundo e
   mesma largura do TituloSticky, sem as margens de página. */
.gastos-filtro--faixa {
    margin: 0;
    gap: 6px;
    padding: 2px 14px 8px;
    background-color: rgb(24, 24, 28);
}
.gastos-filtro--faixa .filtro-presets { margin: 0; }
@media (min-width: 640px) {
    .gastos-filtro--faixa { width: 45rem; margin: 0 auto; }
}
/* Ações no canto superior direito do card (sobre a faixa de donos): trocar
   dono e, no produto, a lixeira. Âncora: .especie-row (position: relative). */
.card-topo-acoes { position: absolute; top: 4px; right: 6px; display: flex; align-items: center; gap: 2px; z-index: 2; }
.trocar-dono-topo { opacity: 0.9; }
.trocar-dono-topo:hover { opacity: 1; }
.trocar-dono-nota { margin: 0 0 10px; font-size: 0.85rem; opacity: 0.75; }
/* Modal "De quem é" com várias produções: "aplicar a todos" destacado em
   cima, lista de itens (rótulo + seletor) embaixo, rolável. */
.trocar-dono-todos { padding: 10px; margin-bottom: 12px; border-radius: 8px; background: rgba(255, 255, 255, 0.05); }
.trocar-dono-lista { display: flex; flex-direction: column; gap: 10px; max-height: 50vh; overflow-y: auto; }
.trocar-dono-item { display: flex; flex-direction: column; gap: 4px; }
.trocar-dono-item-rotulo { font-size: 0.85rem; opacity: 0.85; }

/* Título do ledger próprio na face "Minhas finanças" da lente. */
.minhas-ledger-titulo { margin-top: 30px; text-align: center; }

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
/* "+ foto" dos formulários (BotaoAdicionarFoto): 40px acima e 60px abaixo —
   separa o bloco de fotos do resto do form. */
.foto-add-atividade {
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
/* Etiquetas (2026-10-26) */
/* Centralizado (pedido de 2026-10-26): chips e o lápis de adicionar no meio do card. */
.especie-nome .linha-tags { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; width: 100%; gap: 6px; margin: 4px 0 2px; text-align: center; }
/* O n-dynamic-tags alinha à esquerda por estilo embutido (inline): só o !important vence. */
.especie-nome .linha-tags .n-dynamic-tags { width: 100%; justify-content: center !important; }
.linha-tags-vazio { font-size: 0.78rem; color: #888; }
.tag-chip { cursor: pointer; }
.tag-chip.ativa { outline: 2px solid #2080f0; }
.visao-lista-linha { margin-bottom: 0; }
.tags-filtro-aviso { margin: 0 0 10px; font-size: 0.85rem; display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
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
.proc-producao { background: rgba(54, 173, 106, 0.25); }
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
/* Descrição e fotos da entidade da linha (2026-10-23). */
/* Linha flex: texto à esquerda (centralizado pelo pai) e o lápis colado no
   canto superior direito — sem depender de position no botão do Naive. */
.linha-descricao { display: flex; align-items: flex-start; gap: 6px; margin-top: 6px; font-size: 0.9em; line-height: 1.4; }
/* Em edição vira coluna: o campo ocupa a largura toda e os botões ficam embaixo, não ao lado. */
.linha-descricao--editando { flex-direction: column; align-items: stretch; }
/* Justificado, reto nas duas bordas (pedido da operadora, 2026-10-23). O bloco do
   título centraliza tudo (.especie-nome), então o alinhamento é redefinido aqui;
   `pre-line` mantém as quebras de linha da pessoa mas deixa os espaços esticarem
   (com `pre-wrap` o navegador não justifica); a última linha fica à esquerda. */
.linha-descricao { text-align: justify; text-align-last: left; }
.linha-descricao-texto { display: block; width: 100%; white-space: pre-line; opacity: 0.9; flex: 1 1 auto; text-align: justify; text-align-last: left; hyphens: auto; -webkit-hyphens: auto; }
.linha-descricao-vazia { opacity: 0.55; font-style: italic; flex: 1 1 auto; }
.linha-descricao-lapis { flex: 0 0 auto; margin-left: auto; align-self: flex-start; }
.linha-descricao .n-input { flex: 1 1 100%; }
/* Lixeira sobre a foto do carrossel: o slide é o pai posicionado. */
.planta-carousel-slide { position: relative; }
.linha-fotos { display: flex; justify-content: center; margin: 8px 0 4px; }
/* Drawer de gasto (um por gasto): a linha "a que processo pertence" —
   badge do tipo + rótulo da atividade/planta + "ver", lado a lado. */
.gasto-vinculo {
    flex-direction: row;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
    font-size: 0.86em;
    opacity: 0.85;
}
.gasto-vinculo .proc-item-nome { width: auto; }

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
    /* 2026-10-23: o título ocupa a linha inteira e quebra em várias linhas se
       precisar; o lápis fica na ponta direita da mesma linha, sem roubar
       espaço do nome (pedido da operadora). */
    display: flex;
    align-items: center;
    gap: 8px;
}
.categoria-titulo-row .especie-titulo {
    flex: 1 1 auto;
    min-width: 0;
    text-align: center;
    white-space: normal;
    overflow-wrap: anywhere;
}
.categoria-titulo-row .categoria-acoes {
    flex: 0 0 auto;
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
.horas-horario {
    display: flex;
    align-items: center;
    gap: 8px;
}
.horas-horario-sep { opacity: 0.6; font-size: 0.85rem; }
.horas-dica-erro { color: #e88080; }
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

/* Mover despesas (2026-10-23) */
/* Tudo centralizado; 30px de folga abaixo dos botões. */
.mover-barra {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
    margin: 4px 0 30px;
    text-align: center;
}
.mover-barra-acoes { display: inline-flex; flex-wrap: wrap; justify-content: center; gap: 8px; }
/* Seleção ligada: a caixa numa coluna à esquerda, o título e os dados à direita. */
.proc-header.proc-header--sel {
    display: grid;
    grid-template-columns: auto 1fr;
    align-items: center;
    row-gap: 3px;
}
.proc-header--sel > .mover-check { grid-column: 1; grid-row: 1 / span 4; }
.proc-header--sel > :not(.mover-check) { grid-column: 2; justify-self: start; }
/* Caixa antes do título do drawer, 20px de cada lado. */
.mover-check { display: inline-flex; align-items: center; margin: 0 20px; flex: none; }

/* "+ hr trabalhada" embaixo do gráfico de horas (2026-10-24): centralizado. */
.horas-add-geral { display: flex; justify-content: center; margin: 4px 0 18px; }
</style>
