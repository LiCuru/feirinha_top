<template>
    <n-dialog-provider>
        <!--
          Sub-tab strip teleported into TopMenu's icons row (same #topmenu-
          actions-slot Mercado uses for its Produtos/Compras tabs). The views
          share this host component, in strip order:
            • plantas         → the original Minhas plantas content below
            • gastos          → the embedded `<GastosResumo />` component
                                (Finanças do grupo under the lens; Minhas
                                finanças on the personal lens)
            • minhas-financas → the same component, "Minhas finanças" face
                                of the group lens (group lens only)
            • repasses        → group payouts (group lens only)
            • zarc            → the ZARC hub further down
          All routes map to MinhasPlantas in router.ts; `activeSubTab` reads
          `route.name` so clicking a tab is a real route push (and direct
          deep-links open with the correct tab pre-selected). "Dicas de
          cultivo" was removed on 2026-10-12 (D63).
        -->
        <Teleport to="#topmenu-actions-slot">
            <n-tabs
                :value="activeSubTab"
                type="line"
                justify-content="space-evenly"
                class="plantas-subtabs"
                @update:value="onSubTabChange"
            >
                <!-- Ordem (2026-10-17, pedido da operadora): Finanças do grupo é
                     a aba mais à direita; à esquerda dela, Minhas finanças; à
                     esquerda, Produção. Igual nas duas lentes — na pessoal a
                     aba "gastos" JÁ É Minhas finanças e fica na ponta direita.
                     ZARC e Repasses (só lente) ficam à esquerda de Produção.
                     A ordem do swipe (useSubTabSwipe) espelha esta faixa. -->
                <!-- D79: na lente de CONSULTA (prestação de contas) só Finanças existe. -->
                <!-- 2026-12-12: só com o risco ZARC ligado no servidor (ZARC_E_CLIMA). -->
                <n-tab-pane v-if="!emConsulta && zarcEClima" name="zarc">
                    <template #tab>
                        <n-icon :size="20" title="Risco ZARC" style="vertical-align: middle;">
                            <svg viewBox="0 0 15 15" fill="none">
                                <path d="M7.5 15V7M7.5 7.5V10.5M7.5 7.5C7.5 5.29086 5.70914 3.5 3.5 3.5H0.5V6.5C0.5 8.70914 2.29086 10.5 4.5 10.5H7.5M7.5 7.5H10.5C12.7091 7.5 14.5 5.70914 14.5 3.5V0.5H11.5C9.29086 0.5 7.5 2.29086 7.5 4.5V7.5ZM7.5 7.5L11.5 3.5M7.5 10.5L3.5 6.5" stroke="currentColor" />
                            </svg>
                        </n-icon>
                    </template>
                </n-tab-pane>
                <!-- Repasses do grupo — its own tab immediately right of Finanças.
                     SÓ na lente de grupo: repasses são a relação do membro com
                     aquele grupo (partição das finanças); a lente pessoal não
                     tem a aba. -->
                <n-tab-pane v-if="mostrarRepasses && !emConsulta" name="repasses">
                    <template #tab>
                        <n-icon :size="20" title="Repasses do grupo" style="vertical-align: middle;">
                            <svg viewBox="0 0 24 24">
                                <path fill="currentColor" d="M2 7h13v3l5-4-5-4v3H2v2Zm20 8H9v-3l-5 4 5 4v-3h13v-2Z"/>
                            </svg>
                        </n-icon>
                    </template>
                </n-tab-pane>
                <!-- Doors visible under the lens: the production tab exists
                     for every member; without a `producao` grant the screen
                     explains itself (empty state + "Pedir acesso"). -->
                <n-tab-pane v-if="!emConsulta" name="plantas">
                    <template #tab>
                        <n-icon :size="20" :title="grupoContexto ? 'Produção do grupo' : 'Minha produção'" style="vertical-align: middle;">
                            <!-- 2026-11-29: o mesmo glifo do botão "+ adicionar produção". -->
                            <span class="produto-artesanal-icon" />
                        </n-icon>
                    </template>
                </n-tab-pane>
                <!-- Minhas finanças SOB A LENTE — the member's own slice of the
                     group (quinhão + entregas), right of Finanças do grupo.
                     Every member has one, so the door is always there under
                     the lens; it replaced the Nossas/Minhas toggle that lived
                     in GastosResumo's bottom bar until 2026-10-13. -->
                <n-tab-pane v-if="grupoContexto && !emConsulta" name="minhas-financas">
                    <template #tab>
                        <n-icon :size="20" title="Minhas finanças" style="vertical-align: middle;">
                            <IconeAba nome="financas-minhas" />
                        </n-icon>
                    </template>
                </n-tab-pane>
                <!-- Finanças sits immediately right of Minhas plantas: it totals
                     the gastos/ganhos recorded against the plantios, colheitas
                     and processamentos on that first tab, so the two belong
                     side by side. (It was the last tab in this strip until
                     2026-07-29.)
                     Under the group lens the glyph is cifrão + grupo ("Finanças
                     do grupo"); on the personal lens, cifrão + pessoa ("Minhas
                     finanças"). Glyphs live in IconeAba so the TituloSticky
                     draws the same ones. -->
                <n-tab-pane name="gastos">
                    <template #tab>
                        <n-icon :size="20" :title="grupoContexto ? 'Finanças do grupo' : 'Minhas finanças'" style="vertical-align: middle;">
                            <IconeAba :nome="grupoContexto ? 'financas-grupo' : 'financas-minhas'" />
                        </n-icon>
                    </template>
                </n-tab-pane>
            </n-tabs>
        </Teleport>

        <!-- Each sub-view renders alone: wrapping each tree in v-if keeps
             them fully separate (no shared state leaks, no stale DOM). -->
        <!-- `gastos` and `minhas-financas` share ONE GastosResumo instance:
             the component reads which face to show from `route.name`, and a
             single v-if keeps it mounted across the switch (filters, loaded
             data and modals survive). -->
        <template v-if="activeSubTab === 'gastos' || activeSubTab === 'minhas-financas'">
          <!-- Planta/produto cadastrados pelo "+ Atividade econômica" do ledger
               entram em Minha produção também — recarrega as listas na hora
               (loadProducao recarrega a produção). -->
          <GastosResumo @producao-criada="loadProducao" />
        </template>
        <!-- Repasses do grupo — own sub-tab (moved out of Finanças 2026-08-10).
             Rateio grupo→produtor (Pix manual): admin registra e anexa
             comprovante sob a lente do grupo; o produtor confirma na lente
             pessoal. Some sozinho para quem não tem nada a ver com isso. -->
        <template v-else-if="activeSubTab === 'repasses'">
          <RepassesGrupo />
        </template>
        <!-- ZARC hub — the planning face of the strip: links out to the two
             ZARC tools. Lived as two loose buttons on the produção screen
             until 2026-07-18; they polluted the record view with advisory
             content, so they earned their own sub-tab. -->
        <template v-else-if="activeSubTab === 'zarc'">
            <div class="container">
                <TituloSticky texto="Risco ZARC" icone="zarc" />
            </div>
            <div class="container">
                <p class="zarc-hub-intro">
                    Zoneamento Agrícola de Risco Climático — as janelas de plantio
                    oficiais (Embrapa/MAPA) para decidir o que plantar e quando.
                </p>
            </div>
            <div class="container zarc-hub">
                <button class="zarc-hub-opcao" :class="{ 'lente-grupo': grupoContexto }" @click="router.push({ name: 'o-que-plantar' })">
                    <n-icon :size="26" class="zarc-hub-icone">
                        <svg viewBox="0 0 15 15" fill="none">
                            <path d="M7.5 15V7M7.5 7.5V10.5M7.5 7.5C7.5 5.29086 5.70914 3.5 3.5 3.5H0.5V6.5C0.5 8.70914 2.29086 10.5 4.5 10.5H7.5M7.5 7.5H10.5C12.7091 7.5 14.5 5.70914 14.5 3.5V0.5H11.5C9.29086 0.5 7.5 2.29086 7.5 4.5V7.5ZM7.5 7.5L11.5 3.5M7.5 10.5L3.5 6.5" stroke="currentColor" />
                        </svg>
                    </n-icon>
                    <span class="zarc-hub-titulo">risco ZARC das espécies</span>
                    <span class="zarc-hub-desc">Escolha o município e veja quais espécies têm janela de plantio aberta agora.</span>
                </button>
                <button class="zarc-hub-opcao" :class="{ 'lente-grupo': grupoContexto }" @click="router.push({ name: 'risco-zarc-especie' })">
                    <n-icon :size="26" class="zarc-hub-icone">
                        <svg viewBox="0 0 15 15" fill="none">
                            <path d="M7.5 15V7M7.5 7.5V10.5M7.5 7.5C7.5 5.29086 5.70914 3.5 3.5 3.5H0.5V6.5C0.5 8.70914 2.29086 10.5 4.5 10.5H7.5M7.5 7.5H10.5C12.7091 7.5 14.5 5.70914 14.5 3.5V0.5H11.5C9.29086 0.5 7.5 2.29086 7.5 4.5V7.5ZM7.5 7.5L11.5 3.5M7.5 10.5L3.5 6.5" stroke="currentColor" />
                        </svg>
                    </n-icon>
                    <span class="zarc-hub-titulo">risco ZARC X tempo</span>
                    <span class="zarc-hub-desc">Escolha uma espécie e veja as janelas de plantio dela ao longo do ano.</span>
                </button>
            </div>
        </template>
        <template v-else>
        <AcessoTag :nivel="acessoDe('producao')" :sem-acesso="semAcessoPlantas" />
        <div class="container">
            <TituloSticky :texto="grupoContexto ? 'Produção do grupo' : 'Minha produção'" icone="plantas" />
        </div>

        <!-- Search bar — sticky at the top of the tab so users can find a
             produção quickly without scrolling through the whole list. -->
        <div v-if="!loading && (produtos.length > 0 || anunciosProducao.length > 0)" class="container search-container">
            <n-input
                v-model:value="searchQuery"
                size="large"
                placeholder="🔎 Buscar produção"
                clearable
                class="search-input"
            />
            <!-- Lente do grupo: tudo aqui é do grupo, mas cada planta/produto
                 guarda quem cadastrou — o filtro responde "o que é de cada um"
                 sem misturar partições (a lente pessoal nunca mostra grupo). -->
            <n-select
                v-if="grupoContexto && autoresOptions.length > 1"
                v-model:value="autorFiltro"
                :options="autoresOptions"
                clearable
                size="large"
                placeholder="Quem cadastrou"
                class="autor-filtro"
            />
            <!-- D42: "de quem é" (responsável), distinto de quem cadastrou. -->
            <n-select
                v-if="grupoContexto && responsaveisOptions.length > 1"
                v-model:value="responsavelFiltro"
                :options="responsaveisOptions"
                clearable
                size="large"
                placeholder="De quem é"
                class="autor-filtro"
                data-test="filtro-responsavel"
            />
            <n-modal :mask-closable="false" v-model:show="showTrocarResp" preset="card" title="De quem é" style="width: 92vw; max-width: 380px;">
                <!-- 2026-10-23: vale também para o anúncio. Na produção a opção vazia já é
                     "Do grupo"; no anúncio a vazia é "quem publicou" e "Do grupo (sem produtor)"
                     é a opção própria (do_grupo). Apontar uma pessoa é "atribuir a um membro":
                     o quinhão e o repasse das próximas vendas seguem ela. -->
                <ResponsavelSelect
                    v-model="trocarResp.value"
                    :label="null"
                    :disabled="trocarResp.salvando"
                    :grupo-opcao="trocarResp.kind === 'anuncio'"
                    :vazio-label="trocarResp.kind === 'anuncio' ? 'Quem publicou o anúncio' : 'Do grupo (sem responsável)'"
                />
                <n-space justify="space-around" style="margin-top: 12px;">
                    <n-button :disabled="trocarResp.salvando" @click="showTrocarResp = false">Cancelar</n-button>
                    <n-button type="primary" :loading="trocarResp.salvando" data-test="trocar-responsavel-salvar" @click="salvarTrocarResponsavel">Salvar</n-button>
                </n-space>
            </n-modal>
        </div>

        <div class="container">
            <n-modal :mask-closable="false"
                v-model:show="deletedModalVisible"
                preset="card"
                style="width: 92vw; max-width: 460px;"
            >
                <!--
                  Custom header — same trash-can SVG the produção card's
                  "Excluir" button uses (and the photo-carousel
                  delete button), replacing the previous 🗑 emoji so every
                  destructive affordance in this view reads with the same
                  glyph.
                -->
                <template #header>
                    <span class="deleted-modal-header">
                        <n-icon :size="20" style="vertical-align: middle;">
                            <svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z"/></svg>
                        </n-icon>
                        <span>Produção excluída</span>
                    </span>
                </template>
                <n-spin v-if="deletedLoading" />
                <n-empty v-else-if="deletedProdutos.length === 0" description="Nenhuma produção excluída" />
                <n-space v-else vertical size="small">
                    <div
                        v-for="pr in deletedProdutos"
                        :key="'produto-' + pr.id"
                        style="display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 8px 10px; background-color: rgba(255,255,255,0.04); border-radius: 6px;"
                    >
                        <div style="display: flex; flex-direction: column; min-width: 0;">
                            <span style="font-size: 0.72rem; opacity: 0.55; text-transform: uppercase; letter-spacing: 0.04em;">Produção</span>
                            <span style="font-weight: 600; font-size: 0.9rem;">
                                {{ pr.nome ?? 'Produção sem nome' }}
                            </span>
                            <span
                                v-if="pr.descricao"
                                style="font-size: 0.78rem; opacity: 0.6; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;"
                            >{{ pr.descricao }}</span>
                        </div>
                        <n-button v-if="podeEditar"
                            size="small"
                            type="primary"
                            tertiary
                            :loading="produtoRestoringId === pr.id"
                            @click="restoreProdutoCard(pr)"
                        >
                            Recuperar
                        </n-button>
                    </div>
                </n-space>
            </n-modal>

            <n-card class="plantas-card" size="small">
                <n-spin v-if="loading" />
                <template v-else>
                    <!-- The add actions live ONLY in the persistent bottom bar
                         (the app-wide convention — Mercado/AtualizarPerfil do
                         the same). A duplicate pair of buttons used to sit
                         here too; four buttons for two actions read as "do
                         these differ?" and pushed the list below the fold. -->

                    <!-- ── Filtro de período das atividades — mesmo desenho do
                         filtro de Minhas finanças (GastosResumo): presets rápidos
                         + intervalo personalizado. Recorta, no cliente, os CARDS
                         (plantas e produtos) pela última data de atividade de cada um;
                         abre nos últimos 30 dias — 'Tudo' fica a um toque. -->
                    <div v-if="produtos.length > 0 || anunciosProducao.length > 0" class="atividades-filtro">
                        <div class="filtro-presets">
                            <n-button size="small" :type="ativFiltroPreset === '7' ? 'primary' : 'default'" @click="applyAtivFiltroPreset(7)">7 dias</n-button>
                            <n-button size="small" :type="ativFiltroPreset === '30' ? 'primary' : 'default'" @click="applyAtivFiltroPreset(30)">30 dias</n-button>
                            <n-button size="small" :type="ativFiltroPreset === 'all' ? 'primary' : 'default'" @click="applyAtivFiltroPreset('all')">Tudo</n-button>
                        </div>
                        <div class="filtro-datas">
                            <n-date-picker
                                v-model:value="ativFiltroFrom"
                                type="date"
                                size="small"
                                clearable
                                input-readonly
                                format="dd/MM/yyyy"
                                placeholder="Início"
                                style="flex: 1;"
                                @update:value="onAtivFiltroDateChange"
                            />
                            <span class="filtro-sep">→</span>
                            <n-date-picker
                                v-model:value="ativFiltroTo"
                                type="date"
                                size="small"
                                clearable
                                input-readonly
                                format="dd/MM/yyyy"
                                placeholder="Fim"
                                style="flex: 1;"
                                @update:value="onAtivFiltroDateChange"
                            />
                        </div>
                    </div>

                    <!-- ── Trazer o que é meu para o grupo (2026-10-23). Abaixo do filtro de
                         datas, a pedido da operadora: toda a produção pessoal (plantas, produtos,
                         produções) e todos os anúncios pessoais de quem está na lente passam para o
                         grupo, como "do grupo" (sem repasse a ninguém). Mostra o plano antes. -->
                    <div v-if="grupoContexto && podeEditar" class="migrar-tudo">
                        <n-button secondary size="small" data-test="migrar-tudo" @click="abrirMigracao({ tudo: true })">
                            <template #icon><n-icon :size="16"><svg viewBox="0 0 24 24"><path style="fill: #FFC107;" d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"/></svg></n-icon></template>
                            Trazer minha produção e meus anúncios para o grupo
                        </n-button>
                    </div>

                    <!-- ── Cards de anúncio (D65 → D67, 2026-10-16): TODO anúncio do
                         Mercado é um card aqui, com as produções vinculadas dentro —
                         o mesmo card que Finanças mostra. O "+ produção" já nasce
                         vinculado ao anúncio. O produto artesanal só tem card próprio
                         (abaixo) quando não abastece anúncio nenhum. -->
                    <div v-if="anunciosVisiveis.length > 0" class="anuncios-sem-producao" data-test="anuncios-producao">
                        <div class="asp-titulo">
                            <n-icon :size="20"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M5.06 3C4.63 3 4.22 3.14 3.88 3.4L2 5.25V7h20V5.25L18.12 3.4C17.78 3.14 17.37 3 16.94 3H5.06M2 9v2h1v10h18V11h1V9H2m3 2h6v4H5v-4Z"/></svg></n-icon>
                            <span>Produtos do mercado</span>
                        </div>
                        <n-text depth="3" class="asp-explica">
                            Cada anúncio do Mercado é um card, com a produção dele dentro — o mesmo card de Finanças.
                            <template v-if="podeEditar">Toque em “+ produção” para registrar: a produção nasce vinculada ao anúncio.</template>
                        </n-text>
                        <!-- Um card por anúncio, no mesmo molde do card de produção abaixo
                             (dona no topo, título com avatar, fotos, descrição e a seção
                             de produções com o "+ produção"). O que muda: nada aqui é
                             editável — o anúncio se edita no Mercado — e a lista de
                             produções nasce vazia. -->
                        <n-space vertical :size="88" style="margin-bottom: 88px;">
                            <n-card v-for="an in anunciosVisiveis" :key="an.id" :id="`anuncio-card-${an.id}`" class="planta-card anuncio-card" size="small" :bordered="true" data-test="anuncio-producao">
                                <div v-if="grupoContexto" class="card-donos" data-test="donos-linha">
                                    <PessoaAvatar :pessoa="donoOuGrupo(an.responsavel ?? null)" :size="28" com-nome class="card-dono" />
                                    <!-- 2026-10-23: atribuir o anúncio a um membro (repasse segue a pessoa) ou
                                         devolvê-lo ao grupo (sem repasse) — produtos/gerenciar; não volta à fila. -->
                                    <div v-if="podeGerenciar('produtos')" class="card-topo-acoes">
                                        <n-button text size="small" class="trocar-dono-topo" :title="an.do_grupo ? 'Atribuir a um membro' : 'Trocar dono'" data-test="trocar-dono-anuncio" @click="abrirTrocarResponsavel('anuncio', an.id, an.do_grupo ? DONO_GRUPO_ANUNCIO : (an.responsavel?.id ?? null))">
                                            <template #icon><n-icon :size="20"><svg viewBox="0 0 24 24"><path style="fill: #FFC107;" d="M21.7,13.35L20.7,14.35L18.65,12.3L19.65,11.3C19.86,11.08 20.21,11.08 20.42,11.3L21.7,12.58C21.92,12.79 21.92,13.14 21.7,13.35M12,18.94L18.06,12.88L20.11,14.93L14.06,21H12V18.94M12,14C7.58,14 4,15.79 4,18V20H10V18.11L14.11,14C13.43,14 12.72,14 12,14M12,4A4,4 0 0,0 8,8A4,4 0 0,0 12,12A4,4 0 0,0 16,8A4,4 0 0,0 12,4Z"/></svg></n-icon></template>
                                        </n-button>
                                    </div>
                                </div>
                                <div class="planta-card-top-actions">
                                    <div class="produto-seller titulo-topo">
                                        <n-avatar round :size="36" class="seller-avatar produto-avatar">
                                            <n-icon :size="32"><span class="produto-artesanal-icon" /></n-icon>
                                        </n-avatar>
                                        <div class="titulo-texto">
                                            <div class="titulo-linha">
                                                <span class="produto-seller-nome titulo-nome">{{ an.titulo ?? '(sem título)' }}</span>
                                            </div>
                                            <span class="titulo-autor anuncio-sub">produto do mercado</span>
                                        </div>
                                    </div>
                                    <div style="display: flex; align-items: center; gap: 8px;">
                                        <n-tag v-if="!an.ativo" size="small" :bordered="false">pausado</n-tag>
                                        <CardHistoricoBotao tipo="anuncio" :id="an.id" :titulo="an.titulo ?? 'Anúncio'" />
                                        <!-- 2026-10-23: lente pessoal — migrar este anúncio (e a produção que ele
                                             aponta) para um grupo, como "do grupo". -->
                                        <n-button v-if="!grupoContexto" text size="small" title="Migrar para o grupo" data-test="migrar-anuncio" @click="abrirMigracao({ anuncio_id: an.id })">
                                            <template #icon><n-icon :size="16"><svg viewBox="0 0 24 24"><path style="fill: #FFC107;" d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"/></svg></n-icon></template>
                                        </n-button>
                                        <router-link :to="`/produto/${an.id}`" class="anuncio-link" title="Ver o anúncio no Mercado">
                                            <n-button text size="small">
                                                <template #icon>
                                                    <n-icon :size="16"><svg viewBox="0 0 24 24"><path style="fill: #FFC107;" d="M5.06 3C4.63 3 4.22 3.14 3.88 3.4L2 5.25V7h20V5.25L18.12 3.4C17.78 3.14 17.37 3 16.94 3H5.06M2 9v2h1v10h18V11h1V9H2m3 2h6v4H5v-4Z"/></svg></n-icon>
                                                </template>
                                                anúncio
                                            </n-button>
                                        </router-link>
                                    </div>
                                </div>

                                <n-carousel
                                    v-if="an.imagens.length > 0"
                                    :show-dots="an.imagens.length > 1"
                                    :show-arrow="an.imagens.length > 1"
                                    :autoplay="false"
                                    class="planta-carousel carousel-fit"
                                >
                                    <div v-for="img in an.imagens" :key="img.id" class="planta-carousel-slide carousel-fit-slide">
                                        <img :src="img.url" :alt="an.titulo ?? 'Anúncio'" />
                                    </div>
                                </n-carousel>
                                <div v-else class="planta-carousel planta-carousel-empty">
                                    <span class="planta-emoji">🧺</span>
                                </div>

                                <div v-if="an.descricao" style="margin-top: 8px;">
                                    <n-text style="font-size: 0.9rem; white-space: pre-wrap;">{{ an.descricao }}</n-text>
                                </div>

                                <AtividadesLista
                                    :atividades="an.atividades"
                                    :pode-editar="podeEditar"
                                    :action-id="atividadeActionId"
                                    ocultar-excluidas
                                    @open="(a) => openAtividadeDetail(paiAnuncio(an), a)"
                                    @delete="(a) => confirmDeleteAtividade(paiAnuncio(an), a)"
                                    @trocar-dono="(a) => abrirTrocarResponsavel('atividade', a.id, a.responsavel?.id ?? null)"
                                    @create="openAtividadeCreate(paiAnuncio(an))"
                                />
                            </n-card>
                        </n-space>
                    </div>

                    <!-- ── Cards de produção (produto artesanal): fotos, nome,
                         descrição, visibilidade + atividades. Os cards de planta
                         (espécie) saíram desta aba em 2026-10-14. -->
                    <n-space v-if="filteredProdutos.length > 0" vertical :size="88" style="margin-bottom: 88px;">
                        <n-card v-for="pr in filteredProdutos" :key="pr.id" :id="`produto-card-${pr.id}`" class="planta-card" size="small" :bordered="true">
                            <!-- Dono no topo do card (2026-10-14): foto + nome de quem é esta
                                 produção (ou o grupo, quando não tem dona), como o cabeçalho de
                                 vendedor do card do Mercado. Atribuir/trocar dono fica no canto
                                 superior direito da faixa (producao/gerenciar). -->
                            <div v-if="grupoContexto" class="card-donos" data-test="donos-linha">
                                <PessoaAvatar :pessoa="donoOuGrupo(pr.responsavel)" :size="28" com-nome class="card-dono" />
                                <div v-if="podeEditar" class="card-topo-acoes">
                                    <n-button text size="small" class="trocar-dono-topo" :title="pr.responsavel ? 'Trocar dono' : 'Atribuir dono'" data-test="trocar-dono-topo" @click="abrirTrocarResponsavel('produto_artesanal', pr.id, pr.responsavel?.id ?? null)">
                                        <template #icon>
                                            <n-icon :size="20"><svg viewBox="0 0 24 24"><path style="fill: #FFC107;" d="M21.7,13.35L20.7,14.35L18.65,12.3L19.65,11.3C19.86,11.08 20.21,11.08 20.42,11.3L21.7,12.58C21.92,12.79 21.92,13.14 21.7,13.35M12,18.94L18.06,12.88L20.11,14.93L14.06,21H12V18.94M12,14C7.58,14 4,15.79 4,18V20H10V18.11L14.11,14C13.43,14 12.72,14 12,14M12,4A4,4 0 0,0 8,8A4,4 0 0,0 12,12A4,4 0 0,0 16,8A4,4 0 0,0 12,4Z"/></svg></n-icon>
                                        </template>
                                    </n-button>
                                </div>
                            </div>
                            <!--
                              Top row: main title at the left corner (name), on the same line as the
                              visibility / delete icons at the right. Produtos artesanais have no
                              espécie, so the avatar is a generic handmade mark and the title is not a
                              link. Name stays editable via the pencil.
                            -->
                            <div class="planta-card-top-actions">
                                <!-- 2026-10-23: a linha de cima fica só com os botões (anunciar,
                                     visibilidade, grupo, excluir), à direita; o nome ganhou uma linha
                                     dedicada logo abaixo (ver .titulo-dedicado). O avatar com o símbolo
                                     de produção saiu a pedido da operadora. -->
                                <span class="top-actions-vazio" aria-hidden="true" />
                                <div style="display: flex; align-items: center; gap: 8px;">
                                <n-tag v-if="pr.denounced" type="error" size="small">Denunciado</n-tag>
                                <!-- 2026-10-24: o "i" — histórico do card (produção e finanças). -->
                                <CardHistoricoBotao tipo="produto_artesanal" :id="pr.id" :titulo="pr.nome ?? 'Produto'" />
                                <!-- "anunciar" (2026-10-22): o mesmo lugar e desenho do link
                                     "anúncio" do card de anúncio. Leva ao Mercado com o modal
                                     "+ Anunciar produto" já preenchido com esta produção
                                     (nome, descrição, fotos, produções vinculadas, responsável). -->
                                <n-button v-if="podeEditar"
                                    text
                                    size="small"
                                    class="anuncio-link"
                                    title="Anunciar este produto no Mercado"
                                    data-test="anunciar-producao"
                                    @click="anunciarProduto(pr)"
                                >
                                    <template #icon>
                                        <n-icon :size="16"><svg viewBox="0 0 24 24"><path style="fill: #FFC107;" d="M5.06 3C4.63 3 4.22 3.14 3.88 3.4L2 5.25V7h20V5.25L18.12 3.4C17.78 3.14 17.37 3 16.94 3H5.06M2 9v2h1v10h18V11h1V9H2m3 2h6v4H5v-4Z"/></svg></n-icon>
                                    </template>
                                    anunciar
                                </n-button>
                                <n-dropdown
                                    trigger="click"
                                    :options="visibilityMenuOptions(pr.visibility, pr.can_share)"
                                    @select="(level: string) => changeProdutoVisibility(pr, level as Visibility)"
                                >
                                    <n-button
                                        text
                                        size="small"
                                        :loading="produtoPublicSavingId === pr.id"
                                    >
                                        <template #icon>
                                            <n-icon :size="16">
                                                <svg v-if="pr.visibility === 'private'" viewBox="0 0 24 24"><path style="fill: #FFC107;" d="M12,1L3,5V11C3,16.55 6.84,21.74 12,23C17.16,21.74 21,16.55 21,11V5L12,1M12,7C13.4,7 14.8,8.1 14.8,9.5V11C15.4,11 16,11.6 16,12.3V15.8C16,16.4 15.4,17 14.7,17H9.2C8.6,17 8,16.4 8,15.7V12.2C8,11.6 8.6,11 9.2,11V9.5C9.2,8.1 10.6,7 12,7M12,8.2C11.2,8.2 10.5,8.7 10.5,9.5V11H13.5V9.5C13.5,8.7 12.8,8.2 12,8.2Z"/></svg>
                                                <svg v-else viewBox="0 0 24 24"><path style="fill: #FFC107;" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm0-13c-2.76 0-5 2.24-5 5s2.24 5 5 5 5-2.24 5-5-2.24-5-5-5z"/></svg>
                                            </n-icon>
                                        </template>
                                    </n-button>
                                </n-dropdown>
                                <n-button v-if="podeMoverParaGrupo(pr)"
                                    text
                                    size="small"
                                    :loading="movendoId === pr.id"
                                    :title="grupoContexto ? 'Devolver para minha conta' : 'Migrar para o grupo'"
                                    data-test="migrar-produto"
                                    @click="grupoContexto ? devolverDoGrupo('produto_artesanal', pr) : abrirMigracao({ produto_artesanal_id: pr.id })"
                                >
                                    <template #icon>
                                        <n-icon :size="16"><svg viewBox="0 0 24 24"><path style="fill: #FFC107;" d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"/></svg></n-icon>
                                    </template>
                                </n-button>
                                <n-button v-if="podeEditar"
                                    text
                                    size="small"
                                    type="error"
                                    :loading="produtoDeletingId === pr.id"
                                    title="Excluir produto"
                                    @click="confirmDeleteProduto(pr)"
                                >
                                    <template #icon>
                                        <n-icon :size="16">
                                            <svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z"/></svg>
                                        </n-icon>
                                    </template>
                                </n-button>
                                </div>
                            </div>
                            <!-- Linha dedicada ao nome (2026-10-23, pedido da operadora): o nome
                                 inteiro, quebrando se for longo, com o lápis à direita; editando, o
                                 campo ocupa a linha e Cancelar/Salvar ficam embaixo, centralizados. -->
                            <div class="titulo-dedicado" data-test="titulo-dedicado">
                                <template v-if="editingProdutoNomeForId !== pr.id">
                                    <div class="titulo-dedicado-linha">
                                        <span class="titulo-dedicado-nome">{{ pr.nome ?? '(sem nome)' }}</span>
                                        <n-button v-if="podeEditar"
                                            text
                                            size="tiny"
                                            class="inline-edit-pencil"
                                            title="Editar nome"
                                            data-test="editar-nome"
                                            @click="startEditProdutoNome(pr)"
                                        >
                                            <template #icon><n-icon :size="14"><svg viewBox="0 0 24 24"><path fill="#FFC107" d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25z M20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg></n-icon></template>
                                        </n-button>
                                    </div>
                                    <div v-if="pr.tags?.length" style="display: flex; flex-wrap: wrap; gap: 4px; margin-top: 4px;" data-test="produto-card-tags">
                                        <n-tag v-for="t in pr.tags" :key="t" size="small" round :bordered="false" class="etiqueta">{{ t }}</n-tag>
                                    </div>
                                    <span v-if="pr.nome_creator" class="titulo-autor">
                                        <UserChip :user="pr.nome_creator" />
                                    </span>
                                </template>
                                <template v-else>
                                    <n-input
                                        v-model:value="produtoNomeEditInput"
                                        size="small"
                                        :disabled="savingProdutoNomeId === pr.id"
                                        maxlength="255"
                                        data-test="editar-nome-input"
                                        @keyup.enter="saveProdutoNome(pr)"
                                        @keyup.escape="cancelEditProdutoNome"
                                    />
                                    <n-space justify="center" size="small" style="margin-top: 6px;">
                                        <n-button size="small" :disabled="savingProdutoNomeId === pr.id" @click="cancelEditProdutoNome">Cancelar</n-button>
                                        <n-button
                                            size="small"
                                            type="primary"
                                            :loading="savingProdutoNomeId === pr.id"
                                            :disabled="!produtoNomeEditInput.trim() || produtoNomeEditInput.trim().length < 2"
                                            data-test="editar-nome-salvar"
                                            @click="saveProdutoNome(pr)"
                                        >
                                            Salvar
                                        </n-button>
                                    </n-space>
                                </template>
                            </div>
                            <div v-if="grupoContexto && pr.creator" class="cadastrado-por">
                                <span>Cadastrado por</span>
                                <UserChip :user="pr.creator" />
                            </div>
                            <div v-if="pr.visibility_creator ?? pr.creator" style="display: flex; justify-content: flex-end; margin-top: -4px; margin-bottom: 4px;">
                                <span class="visibility-creator-chip" title="Quem definiu a visibilidade atual">
                                    <UserChip :user="(pr.visibility_creator ?? pr.creator)!" />
                                </span>
                            </div>

                            <!-- Photo carousel with per-slide delete buttons. Depois das
                                 fotos próprias entram as dos ANÚNCIOS do Mercado ligados ao
                                 produto (2026-10-16): o produto criado pelo "+ produção" do
                                 anúncio nasce sem foto, mas o anúncio tem. As do anúncio
                                 não se apagam aqui — editam-se no Mercado. -->
                            <n-carousel
                                v-if="pr.imagens.length + (pr.anuncio_imagens?.length ?? 0) > 0"
                                :show-dots="pr.imagens.length + (pr.anuncio_imagens?.length ?? 0) > 1"
                                :show-arrow="pr.imagens.length + (pr.anuncio_imagens?.length ?? 0) > 1"
                                :autoplay="false"
                                class="planta-carousel carousel-fit"
                            >
                                <div v-for="img in pr.imagens" :key="img.id" class="planta-carousel-slide carousel-fit-slide">
                                    <img :src="img.url" :alt="pr.nome ?? 'Produto'" />
                                    <div v-if="img.creator" class="planta-carousel-author">
                                        <UserChip :user="img.creator" />
                                    </div>
                                    <n-button v-if="podeEditar"
                                        circle
                                        size="small"
                                        type="error"
                                        class="planta-carousel-delete"
                                        :loading="produtoImagemDeletingId === img.id"
                                        title="Excluir foto"
                                        @click="confirmDeleteProdutoImagem(pr, img.id)"
                                    >
                                        <template #icon>
                                            <n-icon>
                                                <svg viewBox="0 0 24 24">
                                                    <path
                                                        fill="currentColor"
                                                        d="M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z"
                                                    />
                                                </svg>
                                            </n-icon>
                                        </template>
                                    </n-button>
                                </div>
                                <div v-for="(url, i) in pr.anuncio_imagens ?? []" :key="'anuncio-' + i" class="planta-carousel-slide carousel-fit-slide" data-test="foto-anuncio">
                                    <img :src="url" :alt="pr.nome ?? 'Produto'" />
                                    <div class="planta-carousel-author"><n-tag size="tiny" :bordered="false">foto do anúncio</n-tag></div>
                                </div>
                            </n-carousel>
                            <div v-else class="planta-carousel planta-carousel-empty">
                                <span class="planta-emoji">🧺</span>
                            </div>

                            <!-- Add photo (hidden input + button per produto) -->
                            <input
                                :ref="(el) => setProdutoPhotoInputRef(pr.id, el as HTMLInputElement | null)"
                                type="file"
                                accept="image/*"
                                multiple
                                style="display: none;"
                                @change="(e) => onProdutoPhotoSelected(pr, e)"
                            />
                            <BotaoAdicionarFoto v-if="podeEditar" somente-clique :loading="produtoPhotoUploadingId === pr.id" style="margin: 6px 0 50px;" @click="triggerProdutoPhotoPicker(pr.id)" />

                            <!-- Editable description -->
                            <div style="margin-top: 8px;">
                                <template v-if="editingProdutoDescricaoForId !== pr.id">
                                    <n-text style="font-size: 0.9rem; white-space: pre-wrap;">{{ pr.descricao ?? '' }}</n-text>
                                    <n-button v-if="podeEditar"
                                        text
                                        size="tiny"
                                        class="inline-edit-pencil"
                                        title="Editar descrição"
                                        @click="startEditProdutoDescricao(pr)"
                                    >
                                        <template #icon>
                                            <n-icon :size="14"><svg viewBox="0 0 24 24"><path fill="#FFC107" d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25z M20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg></n-icon>
                                        </template>
                                    </n-button>
                                </template>
                                <template v-else>
                                    <n-input
                                        v-model:value="produtoDescricaoEditInput"
                                        type="textarea"
                                        size="small"
                                        :disabled="savingProdutoDescricaoId === pr.id"
                                        maxlength="1000"
                                        show-count
                                        placeholder="Descrição (opcional)"
                                        @keyup.escape="cancelEditProdutoDescricao"
                                        style="max-width: 480px;"
                                    />
                                    <n-space style="margin-top: 4px; gap: 4px;">
                                        <n-button
                                            size="tiny"
                                            type="primary"
                                            :loading="savingProdutoDescricaoId === pr.id"
                                            @click="saveProdutoDescricao(pr)"
                                        >
                                            Salvar
                                        </n-button>
                                        <n-button size="tiny" :disabled="savingProdutoDescricaoId === pr.id" @click="cancelEditProdutoDescricao">
                                            Cancelar
                                        </n-button>
                                    </n-space>
                                </template>
                            </div>

                            <!-- Atividades (fabricações) do produto — mesma lista da planta,
                                 uma entidade só: `atividade` com `tipo`. -->
                            <AtividadesLista
                                :atividades="atividadesPor[pr.id] ?? []"
                                :excluidas="atividadesExcluidasPor[pr.id] ?? []"
                                :vendo-excluidas="vendoExcluidasDe.includes(pr.id)"
                                :loading="atividadesLoading.includes(pr.id)"
                                :excluidas-loading="atividadesExcluidasLoading.includes(pr.id)"
                                :pode-editar="podeEditar"
                                :action-id="atividadeActionId"
                                @open="(a) => openAtividadeDetail(paiProduto(pr), a)"
                                @delete="(a) => confirmDeleteAtividade(paiProduto(pr), a)"
                                @restore="(a) => restoreAtividade(paiProduto(pr), a)"
                                @trocar-dono="(a) => abrirTrocarResponsavel('atividade', a.id, a.responsavel?.id ?? null)"
                                @toggle-excluidas="toggleExcluidasDe(paiProduto(pr))"
                                @create="openAtividadeCreate(paiProduto(pr))"
                            />
                        </n-card>
                    </n-space>

                    <!-- Locked door, explained in place. -->
                    <GrupoAcessoPainel v-if="semAcessoPlantas" funcionalidade="producao" />
                    <!-- Three different "nothing here": no grant on the grupo's
                         production (say which permission to ask for), a
                         visualizar-only member of an empty grupo (no buttons to
                         point at), and the personal/gerenciar case that can act. -->
                    <n-empty
                        v-if="produtos.length === 0 && !semAcessoPlantas && anunciosProducao.length === 0"
                        :description="grupoContexto
                            ? (podeEditar
                                ? 'O grupo ainda não tem produção — cadastre no botão “+ adicionar produção” abaixo, ou compartilhe uma produção sua pela lente pessoal (ícone de grupo no card)'
                                : 'O grupo ainda não cadastrou nenhuma produção')
                            : 'Você ainda não cadastrou nenhuma produção — use o botão “+ adicionar produção” abaixo'"
                        style="margin-bottom: 16px;"
                    />
                    <n-empty
                        v-else-if="filteredProdutos.length === 0 && anunciosVisiveis.length === 0"
                        :description="'Nenhuma produção com atividade no período — toque em “Tudo” para ver todas'"
                        style="margin-bottom: 16px;"
                    />

                    <div style="display: flex; justify-content: center; margin-top: 50px;">
                        <n-button v-if="podeEditar" text size="small" @click="openDeletedModal">
                            🗑 Produção excluída
                        </n-button>
                    </div>
                </template>
            </n-card>
        </div>

        <!-- Detalhe da atividade (produção). O card carrega
             e edita tudo sozinho (AtividadeDetailView); aqui só a lente, o slot de
             finanças e o recarregar das listas. -->
        <n-modal :mask-closable="false" v-model:show="showAtividadeDetail" @after-leave="onAtividadeDetailAfterLeave">
            <AtividadeDetailView
                v-if="atividadeDetailId"
                :atividade-id="atividadeDetailId"
                :initial="atividadeDetailInicial"
                :editable="podeEditar"
                closable
                @close="showAtividadeDetail = false"
                @changed="onAtividadeChanged"
                @deleted="onAtividadeDeleted"
            >
                <!-- D75 (2026-10-31): o card de produção não tem mais "+ gasto".
                     Gasto é assunto de Finanças, no card do produto/planta. -->
            </AtividadeDetailView>
        </n-modal>

        <!-- + produção — um modal, os mesmos campos para tudo (tipo único, D60). -->
        <n-modal v-model:show="showAtividadeCreate" :mask-closable="false" @after-leave="onAtividadeCreateAfterLeave">
            <n-card style="width: 480px" :bordered="false" size="huge" role="dialog" aria-modal="true">
                <template #header>
                    <span style="display: flex; align-items: center; gap: 6px;">
                        <n-icon :size="18"><svg viewBox="0 0 24 24"><path fill="currentColor" :d="TIPO_ICON_PATHS[ativForm.tipo]" /></svg></n-icon>
                        <span>+ {{ TIPO_LABELS[ativForm.tipo].toLowerCase() }}<template v-if="ativPaiNome"> · {{ ativPaiNome }}</template></span>
                    </span>
                </template>
                <template #header-extra>
                    <n-button text :disabled="atividadeCreating" @click="showAtividadeCreate = false">
                        <span style="font-size: 2rem; line-height: 1; font-weight: 300;">✕</span>
                    </n-button>
                </template>
                <n-space vertical size="medium" align="stretch">
                    <!-- Fotos — no topo, mesmo carrossel dos modais de lançamento
                         de Minhas finanças (GastosResumo). Aqui a foto fica local
                         (pré-visualização em object URL) e só sobe no criar. -->
                    <n-carousel
                        v-if="ativFiles.length > 0"
                        :show-dots="ativFiles.length > 1"
                        :show-arrow="ativFiles.length > 1"
                        :autoplay="false"
                        class="novo-foto-carousel carousel-fit"
                    >
                        <div v-for="(url, i) in ativFilePreviews" :key="url" class="novo-foto-slide carousel-fit-slide">
                            <img :src="url" alt="Pré-visualização" />
                            <button class="novo-foto-remove" type="button" title="Remover foto" :disabled="atividadeCreating" @click="removeAtivFileAt(i)">×</button>
                        </div>
                    </n-carousel>
                    <BotaoAdicionarFoto multiple :disabled="atividadeCreating" class="foto-add-atividade" @change="onAtivFileSelected" />

                    <!-- D65: produção a partir do anúncio — dizer ANTES de salvar o
                         que muda (nasce pública; ganha um produto em Produção). -->
                    <n-text v-if="ativCreatePai?.kind === 'anuncio'" depth="3" class="asp-aviso" data-test="aviso-anuncio">
                        Esta produção fica <strong>vinculada ao anúncio</strong> e nasce <strong>pública</strong>:
                        quem compra poderá vê-la pelo “Clique para ver a produção”, nas fotos do anúncio. Um produto chamado
                        “{{ ativPaiNome }}” passa a guardar as produções deste anúncio aqui em Produção.
                        Por aparecer na vitrine, ela precisa de <strong>ao menos uma foto</strong> dos produtos.
                    </n-text>

                    <!-- Só data e descrição (2026-10-16): o cadastro é um rascunho
                         rápido. Quantidade, lote e horas se completam depois,
                         no detalhe da produção. -->
                    <n-date-picker v-model:value="ativForm.data" type="date" :disabled="atividadeCreating" format="dd/MM/yyyy" clearable placeholder="Data da produção" />

                    <n-input v-model:value="ativForm.descricao" type="textarea" placeholder="Descrição (opcional)" :disabled="atividadeCreating" :autosize="{ minRows: 2, maxRows: 6 }" maxlength="5000" />

                    <n-button type="primary" style="width: max-content; display: block; margin: 0 auto;" :loading="atividadeCreating" @click="handleCreateAtividade">
                        <span style="font-weight: bold;">+ {{ TIPO_LABELS[ativForm.tipo].toLowerCase() }}</span>
                    </n-button>
                </n-space>
            </n-card>
        </n-modal>
        <!-- ── Migrar para o grupo (2026-10-23) ──────────────────────────────
             Substitui o "Compartilhar com grupo" de 2026-09-01 na lente pessoal.
             MOVE o conjunto ligado (planta/produto ↔ produções ↔ anúncios) para
             a partição do grupo, como "do grupo" (sem repasse); anúncios voltam
             à fila de aprovação do grupo. Dois passos: o grupo (só os onde a
             pessoa tem a permissão que o conjunto exige) e o plano — o que vai,
             exatamente, antes de confirmar. Sob a lente, o grupo é o da lente. -->
        <n-modal :mask-closable="false"
            v-model:show="showMigracaoModal"
            preset="card"
            :title="migracao.alvo && 'tudo' in migracao.alvo ? 'Trazer para o grupo' : 'Migrar para o grupo'"
            style="width: 92vw; max-width: 460px;"
            data-test="migracao-modal"
        >
            <p class="compartilhar-explica">
                O que migra passa a ser <strong>do grupo</strong>, sem repasse para ninguém — quem gere pode depois
                atribuir cada item a um membro pelo “De quem é” do card. Anúncios voltam à fila de aprovação do grupo.
                Você continua como quem cadastrou.
            </p>
            <template v-if="!migracao.grupo">
                <n-spin v-if="gruposCarregando" />
                <n-empty
                    v-else-if="gruposElegiveis.length === 0"
                    :description="migracao.alvo && 'anuncio_id' in migracao.alvo
                        ? 'Você não gerencia os anúncios de nenhum grupo — peça ao grupo a permissão Produtos · gerenciar'
                        : 'Você não gerencia a produção de nenhum grupo — peça ao grupo a permissão Produção · gerenciar'"
                />
                <n-space v-else vertical size="small">
                    <n-button v-for="g in gruposElegiveis" :key="g.id" block data-test="migracao-grupo" @click="escolherGrupoMigracao(g)">
                        {{ g.nome ?? 'Grupo' }}
                    </n-button>
                </n-space>
            </template>
            <template v-else>
                <n-spin v-if="migracao.carregando" />
                <template v-else-if="migracao.plano">
                    <div class="migracao-plano" data-test="migracao-plano">
                        <div><strong>Para:</strong> {{ migracao.grupo.nome ?? 'Grupo' }}</div>
                        <ul v-if="!migracaoVazia">
                            <li v-if="migracao.plano.anuncios.length">
                                {{ migracao.plano.anuncios.length }} {{ migracao.plano.anuncios.length === 1 ? 'anúncio' : 'anúncios' }}:
                                {{ migracao.plano.anuncios.map((a) => a.titulo ?? '(sem título)').join(', ') }}
                            </li>
                            <li v-if="migracao.plano.produtos_artesanais.length">
                                {{ migracao.plano.produtos_artesanais.length }} {{ migracao.plano.produtos_artesanais.length === 1 ? 'produto' : 'produtos' }}:
                                {{ migracao.plano.produtos_artesanais.map((x) => x.nome ?? '(sem nome)').join(', ') }}
                            </li>
                            <li v-if="migracao.plano.atividades">
                                {{ migracao.plano.atividades }} {{ migracao.plano.atividades === 1 ? 'produção registrada' : 'produções registradas' }} (com gastos e horas)
                            </li>
                        </ul>
                        <n-empty v-else description="Nada pessoal para migrar" />
                        <n-alert v-for="(b, i) in migracao.plano.bloqueios" :key="i" type="warning" :show-icon="false" style="margin-top: 8px;">{{ b }}</n-alert>
                    </div>
                    <n-space justify="space-around" style="margin-top: 12px;">
                        <n-button :disabled="migracao.executando" @click="showMigracaoModal = false">Cancelar</n-button>
                        <n-button
                            type="primary"
                            :disabled="migracaoVazia || migracao.plano.bloqueios.length > 0"
                            :loading="migracao.executando"
                            data-test="migracao-confirmar"
                            @click="confirmarMigracao"
                        >
                            Migrar
                        </n-button>
                    </n-space>
                </template>
                <n-alert v-else-if="migracao.erro" type="error" :show-icon="false">{{ migracao.erro }}</n-alert>
            </template>
        </n-modal>

        <!-- ── Cadastrar produção (produto artesanal) ────────────────────── -->
        <n-modal v-model:show="showProdutoCreate" :mask-closable="false">
            <n-card style="width: 92vw; max-width: 460px;" :bordered="false" size="huge" role="dialog" aria-modal="true">
                <!-- Título no desenho dos botões do menu inferior: ícone grande
                     em cima, dizeres menores embaixo; ✕ no canto superior direito. -->
                <template #header>
                    <div class="modal-titulo-menu">
                        <n-icon :size="34"><span class="produto-artesanal-icon" /></n-icon>
                        <span class="modal-titulo-menu-texto">+ produção</span>
                    </div>
                </template>
                <template #header-extra>
                    <n-button text :disabled="produtoCreating" @click="cancelProdutoCreate">
                        <span style="font-size: 2rem; line-height: 1; font-weight: 300;">✕</span>
                    </n-button>
                </template>
                <n-space vertical size="medium" align="stretch">
                    <!-- Fotos — no topo, mesmo carrossel dos modais de lançamento
                         de Minhas finanças (GastosResumo). Locais (object URL)
                         até o Cadastrar subir tudo junto. -->
                    <n-carousel
                        v-if="produtoFiles.length > 0"
                        :show-dots="produtoFiles.length > 1"
                        :show-arrow="produtoFiles.length > 1"
                        :autoplay="false"
                        class="novo-foto-carousel carousel-fit"
                    >
                        <div v-for="(url, i) in produtoFilePreviews" :key="url" class="novo-foto-slide carousel-fit-slide">
                            <img :src="url" alt="Pré-visualização" />
                            <button class="novo-foto-remove" type="button" title="Remover foto" :disabled="produtoCreating" @click="removeProdutoFileAt(i)">×</button>
                        </div>
                    </n-carousel>
                    <BotaoAdicionarFoto multiple :disabled="produtoCreating" class="foto-add-atividade" @change="onProdutoFileSelected" />

                    <ResponsavelSelect v-model="produtoForm.responsavel_pessoa_id" :disabled="produtoCreating" />
                    <n-input
                        v-model:value="produtoForm.nome"
                        placeholder="Nome da produção (ex: tomate, geleia de pitanga)"
                        :disabled="produtoCreating"
                        maxlength="255"
                        show-count
                    />
                    <n-input
                        v-model:value="produtoForm.descricao"
                        type="textarea"
                        placeholder="Descrição (opcional)"
                        :disabled="produtoCreating"
                        :autosize="{ minRows: 3, maxRows: 6 }"
                        maxlength="5000"
                        show-count
                    />
                    <!-- Etiquetas (2026-11-27): a produção escolhe a categoria no
                         cadastro, como o anúncio escolhe a produção no dele. São as
                         mesmas etiquetas dos anúncios. -->
                    <div data-test="produto-tags">
                        <div style="font-size: 0.85rem; opacity: 0.8; margin-bottom: 4px;">Etiquetas (categorias)</div>
                        <n-dynamic-tags :value="produtoForm.tags ?? []" :max="10" :input-props="{ maxlength: 40 }" class="etiquetas-campo" :disabled="produtoCreating" @update:value="(v: string[]) => produtoForm.tags = v"><template #input="{ submit }"><EtiquetaInput :submit="submit" :escolhidas="produtoForm.tags ?? []" /></template></n-dynamic-tags>
                        <div v-if="etiquetasSugeridas.length" style="display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px;">
                            <n-tag v-for="t in etiquetasSugeridas" :key="t.id" size="small" round :bordered="false" class="etiqueta" style="cursor: pointer;" data-test="produto-tag-sugerida" @click="produtoForm.tags = [...(produtoForm.tags ?? []), t.nome]">+ {{ t.nome }}</n-tag>
                        </div>
                        <div style="font-size: 0.8rem; opacity: 0.65; margin-top: 4px;">Ex.: hortaliças, doces, artesanato. São as mesmas etiquetas dos seus anúncios; em Finanças cada uma soma o que a categoria vendeu e gastou.</div>
                    </div>

                    <n-space justify="space-around" class="modal-acoes">
                        <n-button :disabled="produtoCreating" @click="cancelProdutoCreate">Cancelar</n-button>
                        <n-button
                            type="primary"
                            :loading="produtoCreating"
                            :disabled="!canSubmitProduto"
                            @click="handleCreateProduto"
                        >
                            Cadastrar
                        </n-button>
                    </n-space>
                </n-space>
            </n-card>
        </n-modal>




        <!-- Menu inferior: UM botão, como em Finanças (2026-10-14). "+ produção"
             cadastra uma produção (nome, descrição, fotos); as atividades dela
             entram pelo card. Precisa de `producao / gerenciar` sob a lente
             (contexto pessoal: sempre) — mesmo gate de todo controle de edição
             desta tela (`podeEditar`). -->
        <Teleport v-if="podeEditar" to="#app-bottom-slot">
        <div class="bottom-action-bar">
            <button class="bottom-action-btn" data-test="nova-producao" @click="openProdutoCreateModal">
                <n-icon :size="20">
                    <span class="produto-artesanal-icon" />
                </n-icon>
                <span>+ adicionar produção</span>
            </button>
        </div>
        </Teleport>
        </template>
    </n-dialog-provider>
</template>

<script setup lang="ts">
import EtiquetaInput from '../components/EtiquetaInput.vue'
import { ref, computed, onMounted, onBeforeUnmount, watch, nextTick, h } from 'vue'
import { grupoContexto } from '../stores/GrupoContexto'

/**
 * Every mutation control on this screen (cadastrar, editar nome/descrição/
 * variedade, fotos, excluir/restaurar, + produção,
 * comentários) renders against this: always in the personal context, and
 * `plantas / gerenciar` under a grupo lens. A `plantas / visualizar` member
 * reads Nossa Produção without a single button that would 403.
 */
const podeEditar = computed(() => podeGerenciar('producao'))
/** Under a grupo lens without any `plantas` grant: the list is a 403, not "empty". */
const semAcessoPlantas = computed(() => !!grupoContexto.value && permissoesProntas.value && !podeVer('producao'))
import { acessoDe, podeGerenciar, podeVer, permissoesProntas, emConsulta } from '../stores/GrupoPermissoes'
import { subabasDe } from '../utils/subabas'
import { zarcEClima, carregarRecursos } from '../utils/recursos'
import GrupoAcessoPainel from '../components/GrupoAcessoPainel.vue'
import AcessoTag from '../components/AcessoTag.vue'
import TituloSticky from '../components/TituloSticky.vue'
import { useBackButtonClose, topoPilhaBackClose } from '../utils/backButtonClose'
import { persistRef } from '../utils/persistState'
import BotaoAdicionarFoto from '../components/BotaoAdicionarFoto.vue'
import { inicioDoDia } from '../utils/dia'
import { useRouter, useRoute } from 'vue-router'
import { guardarPrefill, montarPrefillDeProduto } from '../utils/anunciarPrefill'
import { useDialog, useMessage } from 'naive-ui'
import { api, getDeviceInfo } from '../utils/api'
import { comprimirParaUpload } from '../utils/imageCompression'
import { useAuthStore } from '../stores/AuthStore'
import ENDERECO_DE_REDE_DA_API from '../environment/environment'
import UserChip from '../components/UserChip.vue'
import PessoaAvatar from '../components/PessoaAvatar.vue'
import { donoOuGrupo } from '../utils/dono'
import ResponsavelSelect from '../components/ResponsavelSelect.vue'
import { carregarPessoas, DONO_GRUPO_ANUNCIO } from '../stores/GrupoPessoas'
import AtividadeDetailView from '../components/AtividadeDetailView.vue'
import CardHistoricoBotao from '../components/CardHistoricoBotao.vue'
import AtividadesLista from '../components/AtividadesLista.vue'
import {
  type AtividadeTipo, type AtividadeResumo,
  TIPO_LABELS, TIPO_ICON_PATHS,
  ordenarAtividades,
} from '../utils/atividade'
import GastosResumo from '../components/GastosResumo.vue'
import IconeAba from '../components/IconeAba.vue'
import RepassesGrupo from '../components/RepassesGrupo.vue'
import { useSubTabSwipe } from '../utils/useSubTabSwipe'

// n-date-picker yields an epoch (local midnight). toISOString() converts to UTC,
// which shifts the calendar day in negative-offset timezones — so build the
// YYYY-MM-DD string from LOCAL Y/M/D components instead.
function localISO(ms: number): string {
    const d = new Date(ms)
    const y = d.getFullYear()
    const mo = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    return `${y}-${mo}-${day}`
}

const VIS_PATHS: Record<Visibility, string> = {
  private: 'M12,1L3,5V11C3,16.55 6.84,21.74 12,23C17.16,21.74 21,16.55 21,11V5L12,1M12,7C13.4,7 14.8,8.1 14.8,9.5V11C15.4,11 16,11.6 16,12.3V15.8C16,16.4 15.4,17 14.7,17H9.2C8.6,17 8,16.4 8,15.7V12.2C8,11.6 8.6,11 9.2,11V9.5C9.2,8.1 10.6,7 12,7M12,8.2C11.2,8.2 10.5,8.7 10.5,9.5V11H13.5V9.5C13.5,8.7 12.8,8.2 12,8.2Z',
  // Globo — público é qualquer pessoa (autoriza a proveniência no Mercado).
  public:  'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm0-13c-2.76 0-5 2.24-5 5s2.24 5 5 5 5-2.24 5-5-2.24-5-5-5z',
}

// Masculine forms (planta is feminine).
const VIS_LABELS_M: Record<Visibility, string> = {
  private: 'Privado',
  public:  'Público',
}

type Visibility = 'private' | 'public'

interface PlantaImagemItem {
  id: string
  /** Id da imagem em si (2026-10-22) — o "anunciar" reaproveita a foto no anúncio. */
  imagem_id?: string | null
  url: string
  principal: boolean
  creator: { id: string; username_slug: string | null; nome: string | null } | null
}


/**
 * Handmade product ("produto artesanal") card — same collaborative shape as a
 * planta, but with no espécie lineage. Only photos, an editable name +
 * description, a visibility selector and an atividades (fabricações) section
 * hang off it.
 */
interface ProdutoArtesanalListItem {
  id: string
  grupo_id: string | null
  created_by: string
  nome: string | null
  /** Whoever set the current name. */
  nome_creator: { id: string; username_slug: string | null; nome: string | null } | null
  descricao: string | null
  imagem_url: string | null
  imagem_urls: string[]
  imagens: PlantaImagemItem[]
  /** Fotos dos anúncios do Mercado ligados ao produto pela proveniência (2026-10-16); não se apagam aqui. */
  anuncio_imagens?: string[]
  /** D67: anúncios ligados ao produto. Com anúncio, o produto vive no card do anúncio e não tem card próprio. */
  anuncio_ids?: string[]
  /** Etiquetas (categorias) próprias do produto (2026-11-27). */
  tags?: string[]
  visibility: Visibility
  /** @deprecated derived from visibility — kept for back-compat in some helpers */
  public: boolean
  denounced: boolean
  created_at: string
  /** Product owner. */
  creator: { id: string; username_slug: string | null; nome: string | null } | null
  /** Whoever last changed visibility — falls back to product creator on the backend. */
  visibility_creator: { id: string; username_slug: string | null; nome: string | null } | null
  responsavel?: { id: string; nome: string; sem_conta: boolean; removida?: boolean; usuario?: { id?: string; username_slug: string | null; nome: string | null; avatar_url: string | null } | null } | null
  responsavel_pessoa_id?: string | null
  /** Locks visibility to `private` when other users have contributed (LGPD). */
  can_share: boolean
}

const VIS_LABELS: Record<Visibility, string> = {
  private: 'Privada',
  public:  'Pública',
}

const VIS_DESCRIPTIONS: Record<Visibility, string> = {
  private: 'Apenas você (e o grupo, sob a lente) vê esta produção.',
  public:  'Visível para qualquer pessoa, inclusive sem login.',
}

const router    = useRouter()
const route     = useRoute()
const message   = useMessage()
const dialog    = useDialog()

// ── Sub-tab strip (teleported into TopMenu's icons row) ─────────────────────
// `route.name` is the source of truth — driven by router pushes from the
// tab @update:value handler below. Direct deep-links to either route open
// with the correct sub-tab pre-selected because the computed reads from
// `route` reactively, same way Mercado's `comprarView` works.
type SubTab = 'plantas' | 'gastos' | 'minhas-financas' | 'repasses' | 'zarc'
const activeSubTab = computed<SubTab>(() =>
    route.name === 'zarc' ? 'zarc'
        : route.name === 'gastos' ? 'gastos'
        : route.name === 'minhas-financas' ? 'minhas-financas'
        : route.name === 'repasses' ? 'repasses'
        : 'plantas',
)
function onSubTabChange(name: string | number) {
    const target = String(name) as SubTab
    if (target === activeSubTab.value) return  // already there
    router.push({ name: target })
}

// Whether to show the Repasses tab: SÓ na lente de grupo. Repasses são a
// relação do membro com um grupo específico — a lente pessoal não mostra nada
// de grupo (regra de partição das finanças), então a aba nem existe lá; quem
// tem repasse a confirmar troca para a lente do grupo em questão.
const mostrarRepasses = computed(() => !!grupoContexto.value?.id)
// Nossa Produção só existe na lente para quem tem algum grant de `producao`
// (podeVer é sempre true no contexto pessoal). Enquanto os grants ainda não
// chegaram (`permissoesProntas` false) a aba fica — sumir e voltar piscaria.
// Deep link /repasses fora da lente de grupo cai em Plantas em vez de numa
// aba que não existe; /minhas-financas fora da lente cai em /gastos, que na
// lente pessoal JÁ É "Minhas finanças". (Nossa Produção sem grant NÃO
// redireciona mais: a porta fica visível e se explica — estado vazio +
// "Pedir acesso".)
watch([mostrarRepasses, activeSubTab, emConsulta], () => {
    // D79: na lente de consulta só Finanças existe — qualquer outra sub-aba cai nela.
    if (emConsulta.value && activeSubTab.value !== 'gastos') {
        router.replace({ name: 'gastos' })
    } else if (activeSubTab.value === 'repasses' && !mostrarRepasses.value) {
        router.replace({ name: 'plantas' })
    } else if (activeSubTab.value === 'minhas-financas' && !grupoContexto.value) {
        router.replace({ name: 'gastos' })
    }
}, { immediate: true })
// Sideways swipe between the sub-tabs — same gesture Mercado uses for
// Comprar/Vender, just route-driven here. Capture-phase listener so it
// pre-empts TopMenu's bubble-phase route swipe. Order MUST mirror the strip
// above (2026-10-17): ZARC, Repasses (lente), Produção, Minhas finanças
// (lente), e Finanças na ponta direita. Swiping past either end is declined and propagates
// to TopMenu, which steps to the neighbouring top-level tab.
useSubTabSwipe({
    // subabasDe tira a `zarc` quando o risco ZARC está desligado no servidor.
    subViews: () => subabasDe('plantas', emConsulta.value ? 'consulta' : mostrarRepasses.value),
    current: () => activeSubTab.value,
    onChange: (next) => router.push({ name: next }),
})
const authStore = useAuthStore()
// A aba "Risco ZARC" depende do que o servidor tem ligado (GET /recursos).
void carregarRecursos()

// Track viewport width so the detail modals can drop n-card's huge default
// padding on mobile only — Naive UI sets that padding via CSS vars + inline
// styles that scoped CSS (even with !important) cannot reliably override.
const isMobileViewport = ref(typeof window !== 'undefined' && window.innerWidth <= 640)
function handleMobileViewportResize() {
    isMobileViewport.value = window.innerWidth <= 640
}
onMounted(() => window.addEventListener('resize', handleMobileViewportResize))
onBeforeUnmount(() => window.removeEventListener('resize', handleMobileViewportResize))


// Map the system / browser back button to "close the open detail modal"
// instead of leaving the page. We push one history entry per modal open and
// consume it on UI close; popstate from the back button just hides the modal.
let closingDetailModalViaBack = false
// The refs THIS chain owns (also registered with useBackButtonClose): when the
// shared stack's top is one of these, the chain acts; anything else on top —
// including refs registered by child components — gets the press instead.
// Populated after the refs are declared (function hoisting keeps this legal).
const CHAIN_REFS: import('vue').Ref<boolean>[] = []
function handleDetailModalPopstate(_e: PopStateEvent) {
    // Um dropdown aberto consumiu este Back (dropdownBackClose) — os modais ficam.
    if ((_e as PopStateEvent & { __backCloseHandled?: boolean }).__backCloseHandled) return
    // A stack-tracked overlay (anotação/gasto modals, the photo lightbox, the
    // YouTube form, a pending photo selection) may sit ABOVE this chain's
    // modals. Yield the press to useBackButtonClose in that case — otherwise
    // both handlers fire on the same popstate and one Back closes two layers
    // (the reported "+ anotação fecha junto com o card" bug).
    const topo = topoPilhaBackClose()
    if (topo && !CHAIN_REFS.includes(topo)) return
    // Close the topmost open modal first — create modals sit on top of detail modals.
    if (showProdutoCreate.value) {
        closingDetailModalViaBack = true
        showProdutoCreate.value = false
    } else if (showAtividadeCreate.value) {
        closingDetailModalViaBack = true
        showAtividadeCreate.value = false
    } else if (showAtividadeDetail.value) {
        closingDetailModalViaBack = true
        showAtividadeDetail.value = false
    }
}
onMounted(() => window.addEventListener('popstate', handleDetailModalPopstate))
onBeforeUnmount(() => window.removeEventListener('popstate', handleDetailModalPopstate))

const loading        = ref(true)
// Soft-delete + recovery of produção cards.
const deletedModalVisible = ref(false)
const deletedLoading      = ref(false)
const deletedProdutos     = ref<ProdutoArtesanalListItem[]>([])
const produtoRestoringId  = ref<string | null>(null)
const searchQuery    = ref('')

// Lente do grupo: filtro por quem cadastrou (created_by). Só faz sentido lá —
// na lente pessoal tudo é da própria pessoa.
const autorFiltro = ref<string | null>(null)
const autoresOptions = computed(() => {
  const m = new Map<string, string>()
  for (const x of produtos.value) {
    if (x.creator) m.set(x.creator.id, x.creator.nome ?? x.creator.username_slug ?? 'Sem nome')
  }
  return [...m].map(([value, label]) => ({ value, label }))
})
const passaAutor = (x: { creator: { id: string } | null }) =>
  !grupoContexto.value || !autorFiltro.value || x.creator?.id === autorFiltro.value

// D42: filtro "de quem é" (responsável). '__grupo__' = sem responsável.
const SEM_RESPONSAVEL = '__grupo__'
const responsavelFiltro = ref<string | null>(null)
const responsaveisOptions = computed(() => {
  const m = new Map<string, string>()
  let temDoGrupo = false
  for (const x of produtos.value) {
    if (x.responsavel) m.set(x.responsavel.id, x.responsavel.nome)
    else temDoGrupo = true
  }
  const opts = [...m].map(([value, label]) => ({ value, label }))
  if (temDoGrupo && opts.length) opts.push({ value: SEM_RESPONSAVEL, label: 'Do grupo (sem responsável)' })
  return opts
})
const passaResponsavel = (x: { responsavel?: { id: string } | null }) =>
  !grupoContexto.value || !responsavelFiltro.value
  || (responsavelFiltro.value === SEM_RESPONSAVEL ? !x.responsavel : x.responsavel?.id === responsavelFiltro.value)

// ── Trocar "de quem é" num card (produção / atividade) ──
const showTrocarResp = ref(false)
// 2026-10-23: vale também para o ANÚNCIO ('anuncio' → PUT /auth/produtos/:id/responsavel,
// que não manda o anúncio de volta à fila). O seletor tem "Do grupo (sem produtor)"
// (DONO_GRUPO_ANUNCIO): na produção isso é responsável null; no anúncio, do_grupo.
type TrocarRespKind = 'produto_artesanal' | 'atividade' | 'anuncio'
const trocarResp = ref<{ kind: TrocarRespKind; id: string; value: string | null; salvando: boolean }>({ kind: 'produto_artesanal', id: '', value: null, salvando: false })
function abrirTrocarResponsavel(kind: TrocarRespKind, id: string, atual: string | null) {
  trocarResp.value = { kind, id, value: atual, salvando: false }
  void carregarPessoas()
  showTrocarResp.value = true
}
async function salvarTrocarResponsavel() {
  const t = trocarResp.value
  t.salvando = true
  try {
    const doGrupo = t.value === DONO_GRUPO_ANUNCIO
    // Anúncio: "Do grupo" → do_grupo; pessoa → ela; vazio → volta a quem publicou (regra do servidor).
    const res = t.kind === 'anuncio'
      ? await api.put(`/auth/produtos/${t.id}/responsavel`, doGrupo ? { do_grupo: true } : { responsavel_pessoa_id: t.value, do_grupo: false })
      : await api.put(`/auth/${t.kind === 'atividade' ? 'atividades' : 'produtos-artesanais'}/${t.id}/responsavel`, { responsavel_pessoa_id: doGrupo ? null : t.value })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(data?.error ?? 'Não foi possível trocar'); return }
    if (t.kind === 'anuncio') {
      const an = anunciosProducao.value.find((a) => a.id === t.id)
      if (an) { an.responsavel = data.responsavel ?? null; an.do_grupo = data.do_grupo === true }
    } else {
      // A atividade (produção) vive dentro das listas por pai — acha a linha onde estiver.
      const alvo = t.kind === 'atividade'
        ? Object.values(atividadesPor.value).flat().find((a) => a.id === t.id)
        : produtos.value.find((p) => p.id === t.id)
      if (alvo) { alvo.responsavel = data.responsavel ?? null; alvo.responsavel_pessoa_id = data.responsavel?.id ?? null }
    }

    showTrocarResp.value = false
    message.success('Responsável atualizado')
  } catch { message.error('Erro de conexão') }
  finally { t.salvando = false }
}

const filteredProdutos = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  // D67: produto com anúncio vive no card do anúncio.
  const base = produtos.value.filter((pr) => !(pr.anuncio_ids?.length)).filter(passaAutor).filter(passaResponsavel).filter((pr) => passaPeriodo(pr.id))
  if (!q) return base
  return base.filter((pr) => (pr.nome ?? '').toLowerCase().includes(q) || (pr.descricao ?? '').toLowerCase().includes(q))
})

/** Recarrega a produção (e as atividades de cada card) do servidor. */
async function loadProducao() {
  loading.value = true
  try { await Promise.all([loadProdutos(), loadAnunciosProducao()]) }
  finally { loading.value = false }
}

/** Reduz antes de enviar (economia de dados) e converte HEIC — util compartilhado. */
const compressImage = comprimirParaUpload

async function uploadOneImage(f: File): Promise<string> {
  const formData = new FormData()
  formData.append('file', f, f.name)
  const deviceInfo = getDeviceInfo()
  const uploadRes = await fetch(`${ENDERECO_DE_REDE_DA_API}/imagens`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${authStore.sessionToken}`,
      'x-device-info': JSON.stringify({
        user_agent:         deviceInfo.user_agent,
        device_type:        deviceInfo.device_type,
        screen_resolution:  deviceInfo.screen_resolution,
        screen_color_depth: deviceInfo.screen_color_depth,
        pixel_ratio:        deviceInfo.pixel_ratio,
      }),
    },
    body: formData,
  })
  const uploadData = await uploadRes.json().catch(() => ({}))
  if (!uploadRes.ok) {
    throw new Error(uploadData?.error ?? `Falha ao enviar "${f.name}"`)
  }
  const imagemId = uploadData?.imagem?.id
  if (!imagemId) throw new Error('Resposta inesperada do servidor de imagens')
  return imagemId
}

/**
 * Upload photos in PARALLEL (capped at 3 in flight) preserving input order.
 * Each photo's server round-trip is dominated by fixed latency — a synchronous
 * moderation call plus the push to remote object storage — so uploading
 * sequentially multiplied that latency by the photo count. Three at a time
 * keeps a phone's uplink from choking while collapsing the total wait to
 * roughly the slowest single photo.
 */
async function uploadImagensParalelo(lista: File[], limite = 3): Promise<string[]> {
  const ids: string[] = new Array(lista.length)
  let proximo = 0
  const trabalhadores = Array.from({ length: Math.min(limite, lista.length) }, async () => {
    for (;;) {
      const i = proximo++
      if (i >= lista.length) return
      const f = lista[i]
      if (!f) return
      ids[i] = await uploadOneImage(f)
    }
  })
  await Promise.all(trabalhadores)
  return ids
}

/**
 * Rola até um card recém-criado e o acende por um instante. Espera a lista
 * re-renderizar (o load troca a lista por um spinner) antes de procurar o
 * elemento — o mesmo poll curto de `restaurarScrollDaLista`.
 */
async function destacarCardNovo(elementId: string) {
  if (!elementId.endsWith('-')) {
    for (let tentativa = 0; tentativa < 20; tentativa++) {
      await nextTick()
      const el = document.getElementById(elementId)
      if (el) {
        el.scrollIntoView({ block: 'center', behavior: 'smooth' })
        el.classList.add('card-novo')
        setTimeout(() => el.classList.remove('card-novo'), 2500)
        return
      }
      await new Promise((r) => setTimeout(r, 50))
    }
  }
}

// ── Atividades por produção ─────────────────────────────────────────────────
// Uma entidade só — `atividade` com `tipo` — listada por card. As chaves dos
// mapas são o id do produto artesanal.
/** Card dono de uma produção: o produto artesanal ou, só na criação (D65),
 *  o anúncio do Mercado ainda sem produção. */
type AtivPai = { kind: 'produto' | 'anuncio'; id: string; nome: string | null }

const atividadesPor              = ref<Record<string, AtividadeResumo[]>>({})
const atividadesLoading          = ref<string[]>([])
const atividadesExcluidasPor     = ref<Record<string, AtividadeResumo[]>>({})
const atividadesExcluidasLoading = ref<string[]>([])
const vendoExcluidasDe           = ref<string[]>([])
const atividadeActionId          = ref<string | null>(null)

// ── Filtro de período das listas de atividades ──────────────────────────────
// Mesmo desenho do filtro de Minhas finanças (GastosResumo): presets 7/30/Tudo
// + Início/Fim. Aqui é só recorte no cliente — as listas já vêm inteiras dos
// endpoints, então nada recarrega ao trocar o período.
type AtivFiltroPreset = '7' | '30' | 'all' | 'custom'
// Default: os últimos 30 dias já selecionados — 'Tudo' continua a um toque.
const ativFiltroPreset = ref<AtivFiltroPreset>('30')
const _ativFim30 = new Date(); _ativFim30.setHours(0, 0, 0, 0)
const _ativIni30 = new Date(); _ativIni30.setHours(0, 0, 0, 0); _ativIni30.setDate(_ativIni30.getDate() - 29)
const ativFiltroFrom = ref<number | null>(_ativIni30.getTime())
const ativFiltroTo = ref<number | null>(_ativFim30.getTime())
function applyAtivFiltroPreset(p: 7 | 30 | 'all') {
  if (p === 'all') {
    ativFiltroPreset.value = 'all'
    ativFiltroFrom.value = null
    ativFiltroTo.value = null
  } else {
    ativFiltroPreset.value = String(p) as AtivFiltroPreset
    const end = new Date(); end.setHours(0, 0, 0, 0)
    const start = new Date(); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - (p - 1))
    ativFiltroFrom.value = start.getTime()
    ativFiltroTo.value = end.getTime()
  }
}
function onAtivFiltroDateChange() {
  ativFiltroFrom.value = inicioDoDia(ativFiltroFrom.value)
  ativFiltroTo.value = inicioDoDia(ativFiltroTo.value)
  ativFiltroPreset.value = (ativFiltroFrom.value || ativFiltroTo.value) ? 'custom' : 'all'
}
// "YYYY-MM-DD…" → epoch da meia-noite LOCAL (Date.parse leria UTC e a data
// cairia no dia anterior em UTC-3) — casa com o epoch local do n-date-picker.
function ativDataMs(d: string): number {
  const [y = 0, m = 1, day = 1] = d.slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, day).getTime()
}
/**
 * A "data" de uma planta/produto para o filtro de período é a ÚLTIMA data
 * registrada em qualquer atividade dela (a data informada; sem data, o dia
 * do registro). O filtro decide quais CARDS aparecem; dentro do card a
 * história inteira fica visível — antes o recorte era por atividade e um
 * plantio de seis meses atrás "sumia" do card sem que nada dissesse por quê.
 */
function ultimaDataDe(paiId: string): number | null {
  let max: number | null = null
  for (const a of atividadesPor.value[paiId] ?? []) {
    const iso = a.data ?? a.created_at ?? null
    if (!iso) continue
    const ms = ativDataMs(iso)
    if (max == null || ms > max) max = ms
  }
  return max
}
/** Card sem atividade nenhuma não tem como se situar no período: fica sempre visível. */
function passaPeriodo(paiId: string): boolean {
  const from = ativFiltroFrom.value
  const to = ativFiltroTo.value
  if (from == null && to == null) return true
  const ms = ultimaDataDe(paiId)
  if (ms == null) return true
  return (from == null || ms >= from) && (to == null || ms <= to)
}

function ativBase(pai: AtivPai) {
  return `/auth/produtos-artesanais/${pai.id}/atividades`
}
function paiProduto(pr: ProdutoArtesanalListItem): AtivPai { return { kind: 'produto', id: pr.id, nome: pr.nome } }
function paiAnuncio(an: AnuncioProducao): AtivPai { return { kind: 'anuncio', id: an.id, nome: an.titulo } }

// Sequência por card: um load novo sempre dispara (antes, um load em voo
// fazia o seguinte ser DESCARTADO — cadastrar uma atividade logo depois de
// abrir o modal, que também carrega a lista, deixava a nova fora da tela até
// um F5). Só a resposta mais recente é aplicada, então dois em voo nunca
// trocam de ordem.
const atividadesSeq: Record<string, number> = {}
async function loadAtividadesDe(pai: AtivPai) {
  // D67: as produções do card de anúncio vêm com a lista de anúncios.
  if (pai.kind === 'anuncio') { await loadAnunciosProducao(); return }
  const seq = (atividadesSeq[pai.id] = (atividadesSeq[pai.id] ?? 0) + 1)
  if (!atividadesLoading.value.includes(pai.id)) atividadesLoading.value = [...atividadesLoading.value, pai.id]
  try {
    const res = await api.get(ativBase(pai))
    if (res.ok && atividadesSeq[pai.id] === seq) {
      atividadesPor.value = { ...atividadesPor.value, [pai.id]: ordenarAtividades(await res.json()) }
    }
  } catch { /* silencioso */ }
  finally {
    if (atividadesSeq[pai.id] === seq) atividadesLoading.value = atividadesLoading.value.filter((id) => id !== pai.id)
  }
}

/**
 * Garante que o card de uma atividade recém-cadastrada continue na tela: se
 * a última data da planta/produto (já com a nova) cai fora do período
 * filtrado, o card sumiria — amplia para "Tudo" e avisa.
 */
function garantirCardVisivel(paiId: string) {
  if (passaPeriodo(paiId)) return
  applyAtivFiltroPreset('all')
  message.info('A última produção fica fora do período filtrado — mostrando "Tudo" para o card aparecer')
}
async function loadAtividadesExcluidasDe(pai: AtivPai): Promise<boolean> {
  atividadesExcluidasLoading.value = [...atividadesExcluidasLoading.value, pai.id]
  try {
    const res = await api.get(`${ativBase(pai)}/deleted`)
    if (!res.ok) { message.error('Erro ao carregar produções excluídas'); return false }
    atividadesExcluidasPor.value = { ...atividadesExcluidasPor.value, [pai.id]: ordenarAtividades(await res.json()) }
    return true
  } catch { message.error('Erro de conexão'); return false }
  finally { atividadesExcluidasLoading.value = atividadesExcluidasLoading.value.filter((id) => id !== pai.id) }
}
function loadAtividadesForAllProdutos() { return Promise.all(produtos.value.map((pr) => loadAtividadesDe(paiProduto(pr)))) }
/** Recarrega a lista ativa e, se estiver aberta, a de excluídas de um card. */
async function refreshAtividadesDe(pai: AtivPai) {
  await loadAtividadesDe(pai)
  if (vendoExcluidasDe.value.includes(pai.id)) await loadAtividadesExcluidasDe(pai)
}
async function toggleExcluidasDe(pai: AtivPai) {
  if (vendoExcluidasDe.value.includes(pai.id)) {
    vendoExcluidasDe.value = vendoExcluidasDe.value.filter((id) => id !== pai.id)
    return
  }
  if (await loadAtividadesExcluidasDe(pai)) vendoExcluidasDe.value = [...vendoExcluidasDe.value, pai.id]
}

function confirmar(title: string, content: string, positiveText: string): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    dialog.warning({
      title, content, positiveText, negativeText: 'Cancelar',
      onPositiveClick: () => resolve(true), onNegativeClick: () => resolve(false), onClose: () => resolve(false),
    })
  })
}

async function confirmDeleteAtividade(pai: AtivPai, a: AtividadeResumo) {
  const rot = TIPO_LABELS[a.tipo]
  const ok = await confirmar(`Excluir ${rot.toLowerCase()}?`, 'O registro vai para "excluídas" e pode ser restaurado depois.', 'Excluir')
  if (!ok) return
  atividadeActionId.value = a.id
  try {
    const res = await api.delete(`/auth/atividades/${a.id}`)
    if (!res.ok) { message.error(`Erro ao excluir ${rot.toLowerCase()}`); return }
    message.success(`${rot} excluída (pode ser restaurada)`)
    await refreshAtividadesDe(pai)
  } catch { message.error('Erro de conexão') }
  finally { atividadeActionId.value = null }
}

async function restoreAtividade(pai: AtivPai, a: AtividadeResumo) {
  atividadeActionId.value = a.id
  try {
    const res = await api.put(`/auth/atividades/${a.id}/restore`)
    if (!res.ok) { message.error('Erro ao restaurar'); return }
    message.success(`${TIPO_LABELS[a.tipo]} restaurada`)
    // Otimista: a linha some da lista de excluídas na hora; o reload confirma.
    atividadesExcluidasPor.value = {
      ...atividadesExcluidasPor.value,
      [pai.id]: (atividadesExcluidasPor.value[pai.id] ?? []).filter((x) => x.id !== a.id),
    }
    await refreshAtividadesDe(pai)
  } catch { message.error('Erro de conexão') }
  finally { atividadeActionId.value = null }
}

/** Card dono de uma atividade — pelos ids do registro ou varrendo os mapas. */
function paiDaAtividade(a: { id: string; produto_artesanal_id?: string | null }): AtivPai | null {
  for (const an of anunciosProducao.value) if (an.atividades.some((x) => x.id === a.id)) return paiAnuncio(an)
  if (a.produto_artesanal_id) {
    const pr = produtos.value.find((x) => x.id === a.produto_artesanal_id)
    if (pr) return paiProduto(pr)
  }
  for (const pr of produtos.value) if ((atividadesPor.value[pr.id] ?? []).some((x) => x.id === a.id)) return paiProduto(pr)
  return null
}

// ── Detalhe da atividade (modal) ─────────────────────────────────────────────
const showAtividadeDetail    = ref(false)
const atividadeDetailId      = ref<string | null>(null)
const atividadeDetailInicial = ref<AtividadeResumo | null>(null)
const atividadeDetailPai     = ref<AtivPai | null>(null)

function openAtividadeDetail(pai: AtivPai, a: AtividadeResumo) {
  guardarScrollDaLista()
  closingDetailModalViaBack = false
  atividadeDetailPai.value = pai
  atividadeDetailInicial.value = a
  atividadeDetailId.value = a.id
  showAtividadeDetail.value = true
  // Entrada no histórico para o Voltar do sistema fechar o modal primeiro.
  history.pushState({ ...history.state, detailModal: 'atividade' }, '')
}
function onAtividadeDetailAfterLeave() {
  void restaurarScrollDaLista()
  atividadeDetailId.value = null
  atividadeDetailInicial.value = null
  atividadeDetailPai.value = null
  // Fechou pela UI (X / máscara / Esc): consome a entrada do histórico. O
  // listener de popstate marca a flag para não desfazer duas vezes.
  if (closingDetailModalViaBack) closingDetailModalViaBack = false
  else history.back()
}
function onAtividadeChanged(a: AtividadeResumo) {
  const pai = paiDaAtividade(a) ?? atividadeDetailPai.value
  if (pai) refreshAtividadesDe(pai)
}
function onAtividadeDeleted() {
  const pai = atividadeDetailPai.value
  showAtividadeDetail.value = false
  if (pai) refreshAtividadesDe(pai)
}

// ── + produção (um modal; tipo único 'producao' desde 2026-10-11, D60) ──────
/** Só data e descrição no cadastro. */
interface AtivForm {
  tipo: AtividadeTipo; data: number | null
  descricao: string
}
function ativFormVazio(tipo: AtividadeTipo = 'producao'): AtivForm {
  return { tipo, data: null, descricao: '' }
}
const showAtividadeCreate = ref(false)
const atividadeCreating   = ref(false)
const ativCreatePai       = ref<AtivPai | null>(null)
const ativForm            = ref<AtivForm>(ativFormVazio())
const ativFiles           = ref<File[]>([])
const ativFilePreviews    = ref<string[]>([])

const ativPaiNome   = computed(() => ativCreatePai.value?.nome ?? null)
function openAtividadeCreate(pai: AtivPai | null) {
  if (!pai) { message.warning('Não foi possível identificar o produto desta produção'); return }
  closingDetailModalViaBack = false
  ativCreatePai.value = pai
  ativForm.value = ativFormVazio('producao')
  clearAtivFiles()
  showAtividadeCreate.value = true
  history.pushState({ ...history.state, modal: 'atividade-create' }, '')
}
function onAtividadeCreateAfterLeave() {
  ativCreatePai.value = null
  ativForm.value = ativFormVazio()
  clearAtivFiles()
  if (closingDetailModalViaBack) { closingDetailModalViaBack = false; return }
  // Aberto por cima do detalhe: NÃO desfaz a entrada —
  // o popstate resultante seria consumido pelo useBackButtonClose do detalhe
  // (topo da pilha) e fecharia o card de baixo junto. A entrada extra é
  // consumida invisivelmente no próximo Voltar (mesmo trade-off documentado
  // em backButtonClose.ts).
  if (showAtividadeDetail.value) return
  history.back()
}
async function onAtivFileSelected(e: Event) {
  const target = e.target as HTMLInputElement
  // Snapshot: `target.files` é uma FileList viva no Chrome — o reset abaixo
  // (que permite escolher o mesmo arquivo de novo) a esvaziaria antes da leitura.
  const picked = Array.from(target.files ?? [])
  target.value = ''
  for (const f of picked) {
    try {
      const compressed = await compressImage(f)
      ativFiles.value.push(compressed)
      ativFilePreviews.value.push(URL.createObjectURL(compressed))
    } catch { message.error(`Erro ao processar "${f.name}"`) }
  }
}
function removeAtivFileAt(idx: number) {
  const url = ativFilePreviews.value[idx]
  if (url) URL.revokeObjectURL(url)
  ativFiles.value.splice(idx, 1)
  ativFilePreviews.value.splice(idx, 1)
}
function clearAtivFiles() {
  for (const u of ativFilePreviews.value) URL.revokeObjectURL(u)
  ativFiles.value = []
  ativFilePreviews.value = []
}

async function handleCreateAtividade() {
  const pai = ativCreatePai.value
  if (!pai) return
  const f = ativForm.value
  // 2026-11-29: produção de anúncio aparece na vitrine — sem foto não vincula.
  if (pai.kind === 'anuncio' && ativFiles.value.length === 0) {
    message.warning('Adicione ao menos uma foto dos produtos: a produção de um anúncio aparece na vitrine.')
    return
  }
  atividadeCreating.value = true
  try {
    let imagemIds: string[] = []
    try { imagemIds = await uploadImagensParalelo(ativFiles.value) }
    catch (err) { message.error((err as Error).message ?? 'Erro ao enviar fotos'); return }

    // D65: pelo anúncio, a API acha/cria o produto e vincula; pelo card, o produto é o pai.
    const body: Record<string, unknown> = pai.kind === 'anuncio'
      ? { tipo: f.tipo, produto_venda_id: pai.id }
      : { tipo: f.tipo, produto_artesanal_id: pai.id }
    if (f.data) body.data = localISO(f.data)
    if (f.descricao.trim()) body.descricao = f.descricao.trim()
    if (imagemIds.length > 0) body.imagem_ids = imagemIds

    const res = await api.post('/auth/atividades', body)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(data?.error ?? data?.details?.[0] ?? 'Erro ao cadastrar produção')
      return
    }
    if (pai.kind === 'anuncio') {
      message.success(data?.produto_artesanal_criado
        ? `Produção vinculada ao anúncio — o produto “${pai.nome ?? 'sem nome'}” foi criado aqui em Produção`
        : 'Produção cadastrada e vinculada ao anúncio')
      showAtividadeCreate.value = false
      // O anúncio sai da lista de "sem produção"; o produto (novo ou já
      // existente) ganha a produção — recarrega os dois lados.
      await Promise.all([loadProdutos(), loadAnunciosProducao()])
      const paId = typeof data?.produto_artesanal_id === 'string' ? data.produto_artesanal_id : null
      if (paId) {
        await nextTick()
        garantirCardVisivel(paId)
        document.getElementById(`produto-card-${paId}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }
      return
    }
    message.success(`${TIPO_LABELS[f.tipo]} cadastrada!`)
    showAtividadeCreate.value = false
    await refreshAtividadesDe(pai)
    garantirCardVisivel(pai.id)
  } catch { message.error('Erro de conexão') }
  finally { atividadeCreating.value = false }
}
/**
 * Builds the 3-option dropdown for the visibility selector. The current
 * level is shown but disabled so the user knows what's active.
 */
function visibilityMenuOptions(current: Visibility, canShare: boolean = true) {
  const opts: Visibility[] = ['private', 'public']
  return opts.map((level) => {
    const blockedByLgpd = !canShare && level !== 'private'
    const text = blockedByLgpd ? `${VIS_LABELS[level]} 🔒 LGPD` : VIS_LABELS[level]
    return {
      key:   level,
      label: () => h('div', { style: 'display: flex; align-items: center; justify-content: space-between; gap: 16px;' }, [
        h('span', text),
        h('svg', { viewBox: '0 0 24 24', style: 'width: 14px; height: 14px; flex-shrink: 0;' }, [
          h('path', { fill: 'currentColor', d: VIS_PATHS[level] }),
        ]),
      ]),
      disabled: level === current || blockedByLgpd,
    }
  })
}

// ── Migrar para o grupo (2026-10-23) / devolver (2026-09-01) ───────────────
// Modelo: a planta/produto está SEMPRE em uma partição só (pessoal ou de um
// grupo). Migrar = mover para a do grupo o CONJUNTO ligado (planta/produto ↔
// produções ↔ anúncios pessoais), com o histórico, mantendo created_by, e tudo
// vira "do grupo" (sem repasse): a produção fica sem responsável e o anúncio
// ganha do_grupo e volta à fila de aprovação. Só quem cadastrou move. O
// servidor devolve o plano antes (POST /auth/grupo/migracao/plano) e só
// executa no POST /auth/grupo/migracao; o grupo alvo vai no header da lente.
// Devolver = caminho inverso, um item por vez (inalterado).
type ProducaoTipo = 'produto_artesanal'
type AlvoMigracao = { tudo: true } | { anuncio_id: string } | { produto_artesanal_id: string }
interface PlanoMigracao {
  grupo_id: string
  produtos_artesanais: { id: string; nome: string | null }[]
  anuncios: { id: string; titulo: string | null }[]
  atividades: number
  bloqueios: string[]
}
interface GrupoParaMigrar { id: string; nome: string | null; producao_acesso?: 'gerenciar' | 'visualizar' | null; produtos_acesso?: 'gerenciar' | null }
const showMigracaoModal = ref(false)
const migracao = ref<{ alvo: AlvoMigracao | null; grupo: GrupoParaMigrar | null; plano: PlanoMigracao | null; carregando: boolean; executando: boolean; erro: string | null }>(
  { alvo: null, grupo: null, plano: null, carregando: false, executando: false, erro: null },
)
const gruposParaMigrar = ref<GrupoParaMigrar[]>([])
const gruposCarregando = ref(false)
let gruposCarregados = false
const movendoId = ref<string | null>(null)

/** Grupos onde a pessoa tem a permissão que o conjunto exige (o servidor confere de novo, item a item). */
const gruposElegiveis = computed(() => {
  const alvo = migracao.value.alvo
  return gruposParaMigrar.value.filter((g) => {
    if (!alvo) return false
    if ('anuncio_id' in alvo) return g.produtos_acesso === 'gerenciar'
    if ('produto_artesanal_id' in alvo) return g.producao_acesso === 'gerenciar'
    return g.producao_acesso === 'gerenciar' || g.produtos_acesso === 'gerenciar'
  })
})
const migracaoVazia = computed(() => {
  const pl = migracao.value.plano
  return !pl || (pl.anuncios.length + pl.produtos_artesanais.length + pl.atividades === 0)
})

/** Lente pessoal: tudo é meu, sempre posso migrar. Lente do grupo: só quem cadastrou devolve. */
function podeMoverParaGrupo(item: { created_by: string }): boolean {
  if (!grupoContexto.value) return true
  return !!authStore.user && String(item.created_by) === String(authStore.user.id)
}

const baseDe = (_tipo: ProducaoTipo) => '/auth/produtos-artesanais'

function removerDaLista(_tipo: ProducaoTipo, id: string) {
  produtos.value = produtos.value.filter((p) => p.id !== id)
}

async function abrirMigracao(alvo: AlvoMigracao) {
  migracao.value = { alvo, grupo: null, plano: null, carregando: false, executando: false, erro: null }
  showMigracaoModal.value = true
  // Sob a lente o grupo é o da lente: vai direto ao plano.
  if (grupoContexto.value) {
    await escolherGrupoMigracao({ id: grupoContexto.value.id, nome: grupoContexto.value.nome ?? null })
    return
  }
  if (gruposCarregados) return
  gruposCarregando.value = true
  try {
    const res = await api.get('/auth/grupos')
    if (res.ok) {
      const lista = await res.json()
      gruposParaMigrar.value = Array.isArray(lista) ? lista : []
      gruposCarregados = true
    }
  } catch { /* lista vazia já explica */ } finally {
    gruposCarregando.value = false
  }
}

async function escolherGrupoMigracao(g: GrupoParaMigrar) {
  const alvo = migracao.value.alvo
  if (!alvo) return
  migracao.value.grupo = g
  migracao.value.carregando = true
  migracao.value.erro = null
  try {
    const res = await api.post('/auth/grupo/migracao/plano', alvo, { headers: { 'x-grupo-contexto': g.id } })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { migracao.value.erro = data?.error ?? 'Não foi possível montar o plano'; return }
    migracao.value.plano = data as PlanoMigracao
  } catch {
    migracao.value.erro = 'Erro de conexão'
  } finally {
    migracao.value.carregando = false
  }
}

async function confirmarMigracao() {
  const { alvo, grupo } = migracao.value
  if (!alvo || !grupo || migracao.value.executando) return
  migracao.value.executando = true
  try {
    // O grupo alvo vai no header da lente — o mesmo canal que autoriza tudo o
    // mais (grants + identidade), por requisição.
    const res  = await api.post('/auth/grupo/migracao', alvo, { headers: { 'x-grupo-contexto': grupo.id } })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(data?.error ?? 'Erro ao migrar para o grupo')
      return
    }
    showMigracaoModal.value = false
    message.success(grupoContexto.value
      ? 'Agora é do grupo — os anúncios aguardam aprovação na fila do grupo'
      : `Agora está em ${grupo.nome ?? 'grupo'} — troque para a lente do grupo para ver`)
    // Lista refeita do servidor, dos dois lados (produtos e anúncios).
    await loadProducao()
  } catch {
    message.error('Erro de conexão')
  } finally {
    migracao.value.executando = false
  }
}

async function devolverDoGrupo(tipo: ProducaoTipo, item: ProdutoArtesanalListItem) {
  if (movendoId.value) return
  const ok = await new Promise<boolean>((resolve) => {
    dialog.warning({
      title:        'Devolver para a sua conta?',
      content:      'Sai da produção do grupo e volta para a sua lente pessoal, com o histórico (produções, gastos e horas). Os outros membros deixam de editar e registrar aqui.',
      positiveText: 'Devolver',
      negativeText: 'Cancelar',
      onPositiveClick: () => resolve(true),
      onNegativeClick: () => resolve(false),
      onClose:         () => resolve(false),
    })
  })
  if (!ok) return
  movendoId.value = item.id
  try {
    const res  = await api.delete(`${baseDe(tipo)}/${item.id}/grupo`)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(data?.error ?? 'Erro ao devolver')
      return
    }
    removerDaLista(tipo, item.id)
    message.success('Voltou para a sua conta — saia da lente do grupo para ver')
    // O card some na hora (acima) e a lista é refeita do servidor: "Nossa
    // Produção" passa a ser exatamente o que o grupo ainda tem, sem depender
    // do estado local (contagens, filtros de autor/responsável, atividades).
    await loadProducao()
  } catch {
    message.error('Erro de conexão')
  } finally {
    movendoId.value = null
  }
}

async function loadDeletedProdutos() {
  try {
    const res = await api.get('/auth/produtos-artesanais/deleted')
    if (!res.ok) {
      message.error('Erro ao carregar produtos excluídos')
      return
    }
    deletedProdutos.value = await res.json()
  } catch {
    message.error('Erro de conexão')
  }
}

async function loadDeleted() {
  deletedLoading.value = true
  try { await loadDeletedProdutos() }
  finally { deletedLoading.value = false }
}

function openDeletedModal() {
  deletedModalVisible.value = true
  void loadDeleted()
}

// ═══════════════════════════════════════════════════════════════════════════
//  Produtos artesanais (handmade products) — sibling of the plantas list.
//  Mirrors the planta card minus espécie: photos, editable name +
//  description, a visibility selector and an atividades (fabricações) section.
// ═══════════════════════════════════════════════════════════════════════════
const produtos               = ref<ProdutoArtesanalListItem[]>([])

// ── Cards de anúncio (D65 → D67, 2026-10-16) ────────────────────────────────
// Forma de GET /auth/produtos/producao (ProducaoDoAnuncioService): TODO anúncio
// da lente, com as produções vinculadas. É o card padrão da tela; o produto
// artesanal só tem card próprio quando não tem anúncio.
interface AnuncioProducao {
  id: string
  titulo: string | null
  descricao: string | null
  imagem_url: string | null
  imagens: { id: string; url: string }[]
  ativo: boolean
  responsavel: ProdutoArtesanalListItem['responsavel']
  /** 2026-10-23: anúncio DO GRUPO (sem produtor, sem repasse) — o card mostra "Atribuir a um membro". */
  do_grupo?: boolean
  grupo_vendedor_id?: string | null
  atividades: AtividadeResumo[]
}
const anunciosProducao = ref<AnuncioProducao[]>([])
/** Cards de anúncio visíveis: busca e filtro "de quem é" (o período não se aplica — o anúncio existe independentemente dele). */
const anunciosVisiveis = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return anunciosProducao.value
    .filter(passaResponsavel)
    .filter((an) => !q || (an.titulo ?? '').toLowerCase().includes(q) || (an.descricao ?? '').toLowerCase().includes(q))
})
async function loadAnunciosProducao() {
  try {
    const res = await api.get('/auth/produtos/producao')
    if (!res.ok) { anunciosProducao.value = []; return }
    const data = await res.json()
    anunciosProducao.value = Array.isArray(data) ? data : []
  } catch { anunciosProducao.value = [] }
}
const produtoDeletingId      = ref<string | null>(null)
const produtoPublicSavingId  = ref<string | null>(null)

/**
 * "anunciar" no card (2026-10-22): empacota o que a produção tem e abre o
 * Mercado em Meus anúncios com o modal "+ Anunciar produto" preenchido. As
 * produções (atividades) do card vão como vínculo; as fotos, só as que esta
 * pessoa enviou (a API recusa as de outra). Ver utils/anunciarPrefill.ts.
 */
function anunciarProduto(pr: ProdutoArtesanalListItem) {
  // `user.id` está tipado como number no AuthStore, mas é o uuid (como em creator.id).
  guardarPrefill(montarPrefillDeProduto(pr, atividadesPor.value[pr.id] ?? [], authStore.user?.id != null ? String(authStore.user.id) : null))
  router.push({ name: 'mercado', query: { anunciar: pr.id } })
}

// Create modal
const showProdutoCreate      = ref(false)
const produtoCreating        = ref(false)
const produtoForm            = ref<{ nome: string; descricao: string; responsavel_pessoa_id: string | null; tags: string[] }>({ nome: '', descricao: '', responsavel_pessoa_id: null, tags: [] })
// Etiquetas (categorias) no cadastro da produção (2026-11-27) — as mesmas dos
// anúncios do dono da lente; as que já existem aparecem para tocar e colocar.
const etiquetasExistentes = ref<{ id: string; nome: string }[]>([])
async function carregarEtiquetasExistentes() {
  try {
    const r = await api.get('/auth/tags')
    const lista = r.ok ? await r.json() : []
    etiquetasExistentes.value = Array.isArray(lista) ? lista : []
  } catch { etiquetasExistentes.value = [] }
}
const chaveEtiqueta = (nome: string) => nome.trim().replace(/\s+/g, ' ').toLowerCase()
const etiquetasSugeridas = computed(() => {
  const tem = new Set((produtoForm.value.tags ?? []).map(chaveEtiqueta))
  return etiquetasExistentes.value.filter((t) => !tem.has(chaveEtiqueta(t.nome)))
})
const produtoFiles           = ref<File[]>([])
const produtoFilePreviews    = ref<string[]>([])

// Inline name editing on produto cards
const editingProdutoNomeForId      = ref<string | null>(null)
const produtoNomeEditInput         = ref('')
const savingProdutoNomeId          = ref<string | null>(null)

// Inline description editing on produto cards
const editingProdutoDescricaoForId = ref<string | null>(null)
const produtoDescricaoEditInput    = ref('')
const savingProdutoDescricaoId     = ref<string | null>(null)

// Photo add / delete on produto cards
const produtoPhotoInputRefs   = ref<Record<string, HTMLInputElement | null>>({})
const produtoPhotoUploadingId = ref<string | null>(null)
const produtoImagemDeletingId = ref<string | null>(null)

function setProdutoPhotoInputRef(produtoId: string, el: HTMLInputElement | null) {
  if (el) produtoPhotoInputRefs.value[produtoId] = el
  else    delete produtoPhotoInputRefs.value[produtoId]
}

// A produto needs a ≥2-char name; everything else is optional.
const canSubmitProduto = computed(() => produtoForm.value.nome.trim().length >= 2)

async function loadProdutos() {
  try {
    const res = await api.get('/auth/produtos-artesanais')
    if (!res.ok) {
      message.error('Erro ao carregar produtos artesanais')
      return
    }
    produtos.value = await res.json()
    // Atividades (fabricações) por produto — mesma passada paralela das plantas.
    loadAtividadesForAllProdutos()
  } catch {
    message.error('Erro de conexão')
  }
}

// ── Create produto ──────────────────────────────────────────────────────────
async function onProdutoFileSelected(e: Event) {
  const target = e.target as HTMLInputElement
  // Snapshot into a static array up front: `target.files` is a *live* FileList in
  // Chrome, so the `target.value = ''` reset below (which lets the same file be
  // re-picked) would otherwise empty it before we've read the files.
  const picked = Array.from(target.files ?? [])
  if (!picked || picked.length === 0) return
  target.value = ''
  for (const arquivo of picked) {
    try {
      const compressed = await compressImage(arquivo)
      produtoFiles.value.push(compressed)
      produtoFilePreviews.value.push(URL.createObjectURL(compressed))
    } catch { message.error(`Erro ao processar "${arquivo.name}"`) }
  }
}

function removeProdutoFileAt(idx: number) {
  const url = produtoFilePreviews.value[idx]
  if (url) URL.revokeObjectURL(url)
  produtoFiles.value.splice(idx, 1)
  produtoFilePreviews.value.splice(idx, 1)
}

function clearProdutoFile() {
  for (const url of produtoFilePreviews.value) URL.revokeObjectURL(url)
  produtoFiles.value = []
  produtoFilePreviews.value = []
}

function openProdutoCreateModal() {
  closingDetailModalViaBack = false
  produtoForm.value = { nome: '', descricao: '', responsavel_pessoa_id: null, tags: [] }
  clearProdutoFile()
  void carregarEtiquetasExistentes()
  showProdutoCreate.value = true
  history.pushState({ ...history.state, modal: 'produto-create' }, '')
}

function cancelProdutoCreate() {
  showProdutoCreate.value = false
  produtoForm.value = { nome: '', descricao: '', responsavel_pessoa_id: null, tags: [] }
  clearProdutoFile()
  if (closingDetailModalViaBack) closingDetailModalViaBack = false
  else history.back()
}

/** Upload the optional initial photos in sequence, returning their imagem_ids. */
async function uploadProdutoInitialImages(): Promise<string[]> {
  return uploadImagensParalelo(produtoFiles.value)
}

async function handleCreateProduto() {
  const nome = produtoForm.value.nome.trim()
  if (nome.length < 2) {
    message.warning('Nome deve ter ao menos 2 caracteres')
    return
  }
  produtoCreating.value = true
  try {
    let imagemIds: string[] = []
    try {
      imagemIds = await uploadProdutoInitialImages()
    } catch (err) {
      message.error((err as Error).message ?? 'Erro ao enviar fotos')
      return
    }
    const body: Record<string, unknown> = { nome }
    if (produtoForm.value.descricao.trim()) body.descricao = produtoForm.value.descricao.trim()
    if (imagemIds.length > 0) body.imagem_ids = imagemIds
    // `?? []`: um rascunho guardado antes de 2026-11-27 não tem o campo.
    const etiquetas = (produtoForm.value.tags ?? []).map((t) => t.trim()).filter(Boolean)
    if (etiquetas.length) body.tags = etiquetas
    if (grupoContexto.value && produtoForm.value.responsavel_pessoa_id) body.responsavel_pessoa_id = produtoForm.value.responsavel_pessoa_id

    const res = await api.post('/auth/produtos-artesanais', body)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(data?.error ?? data?.details?.[0] ?? 'Erro ao cadastrar produto')
      return
    }
    message.success('Produto cadastrado!')
    cancelProdutoCreate()
    // Mesmo gesto do cadastro de planta: entra na hora, recarrega e rola até ele.
    // O POST responde { message, produto }.
    const novo = data?.produto ?? null
    if (novo?.id && !produtos.value.some((x) => x.id === novo.id)) produtos.value = [novo, ...produtos.value]
    await loadProdutos()
    await destacarCardNovo(`produto-card-${novo?.id ?? ''}`)
  } catch {
    message.error('Erro de conexão')
  } finally {
    produtoCreating.value = false
  }
}

// ── Produto visibility ──────────────────────────────────────────────────────
async function changeProdutoVisibility(pr: ProdutoArtesanalListItem, next: Visibility) {
  if (produtoPublicSavingId.value) return
  if (next === pr.visibility) return

  // Confirmation only when sharing more (private → friends, anything → super).
  const sharingMore = pr.visibility === 'private' && next === 'public'
  if (sharingMore) {
    const ok = await new Promise<boolean>((resolve) => {
      dialog.warning({
        title:        `Mudar visibilidade para "${VIS_LABELS_M[next]}"?`,
        content:      VIS_DESCRIPTIONS[next] + ' Você pode reverter a qualquer momento.',
        positiveText: 'Confirmar',
        negativeText: 'Cancelar',
        onPositiveClick: () => resolve(true),
        onNegativeClick: () => resolve(false),
        onClose:         () => resolve(false),
      })
    })
    if (!ok) return
  }

  produtoPublicSavingId.value = pr.id
  try {
    const res  = await api.put(`/auth/produtos-artesanais/${pr.id}/visibility`, { visibility: next })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(data?.error ?? 'Erro ao alterar visibilidade')
      return
    }
    pr.visibility = data.visibility ?? next
    pr.public     = pr.visibility === 'public'
    message.success(`Produto agora é ${VIS_LABELS_M[pr.visibility].toLowerCase()}`)
  } catch {
    message.error('Erro de conexão')
  } finally {
    produtoPublicSavingId.value = null
  }
}

// ── Produto name editing ────────────────────────────────────────────────────
function startEditProdutoNome(pr: ProdutoArtesanalListItem) {
  editingProdutoNomeForId.value = pr.id
  produtoNomeEditInput.value = pr.nome ?? ''
}

function cancelEditProdutoNome() {
  editingProdutoNomeForId.value = null
  produtoNomeEditInput.value = ''
}

async function saveProdutoNome(pr: ProdutoArtesanalListItem) {
  const trimmed = produtoNomeEditInput.value.trim()
  if (trimmed.length < 2) {
    message.warning('Nome deve ter ao menos 2 caracteres')
    return
  }
  if (trimmed === (pr.nome ?? '').trim()) {
    cancelEditProdutoNome()
    return
  }
  savingProdutoNomeId.value = pr.id
  try {
    const res = await api.put(`/auth/produtos-artesanais/${pr.id}/nome`, { nome: trimmed })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(data?.error ?? 'Erro ao salvar nome')
      return
    }
    pr.nome = data.nome
    message.success('Nome atualizado')
    cancelEditProdutoNome()
  } catch {
    message.error('Erro de conexão')
  } finally {
    savingProdutoNomeId.value = null
  }
}

// ── Produto description editing ─────────────────────────────────────────────
function startEditProdutoDescricao(pr: ProdutoArtesanalListItem) {
  editingProdutoDescricaoForId.value = pr.id
  produtoDescricaoEditInput.value = pr.descricao ?? ''
}

function cancelEditProdutoDescricao() {
  editingProdutoDescricaoForId.value = null
  produtoDescricaoEditInput.value = ''
}

async function saveProdutoDescricao(pr: ProdutoArtesanalListItem) {
  const trimmed = produtoDescricaoEditInput.value.trim()
  if (trimmed === (pr.descricao ?? '').trim()) {
    cancelEditProdutoDescricao()
    return
  }
  savingProdutoDescricaoId.value = pr.id
  try {
    const res = await api.put(`/auth/produtos-artesanais/${pr.id}/descricao`, { descricao: trimmed })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      const detail = Array.isArray(data?.details) ? data.details.join(', ') : null
      message.error(detail ?? data?.error ?? 'Erro ao salvar descrição')
      return
    }
    pr.descricao = data.descricao ?? (trimmed || null)
    message.success('Descrição atualizada')
    cancelEditProdutoDescricao()
  } catch {
    message.error('Erro de conexão')
  } finally {
    savingProdutoDescricaoId.value = null
  }
}

// ── Produto photo: add ──────────────────────────────────────────────────────
function triggerProdutoPhotoPicker(produtoId: string) {
  produtoPhotoInputRefs.value[produtoId]?.click()
}

async function onProdutoPhotoSelected(pr: ProdutoArtesanalListItem, e: Event) {
  const target = e.target as HTMLInputElement
  // Snapshot into a static array up front (see onPlantaPhotoSelected).
  const picked = Array.from(target.files ?? [])
  if (picked.length === 0) return

  target.value = ''
  const validFiles: File[] = []
  for (const arquivo of picked) {
    try { validFiles.push(await compressImage(arquivo)) }
    catch { message.error(`Erro ao processar "${arquivo.name}"`) }
  }
  if (validFiles.length === 0) return

  produtoPhotoUploadingId.value = pr.id
  let added = 0
  try {
    // Parallel uploads (the slow, latency-bound leg); sequential links after —
    // links are cheap local writes and their order drives ordem/principal.
    const resultados = await Promise.all(validFiles.map(async (f) => {
      try { return { f, imagemId: await uploadOneImage(f) } }
      catch (err) {
        message.error(`"${f.name}": ${(err as Error).message ?? 'falha no envio'}`)
        return { f, imagemId: null }
      }
    }))
    for (const r of resultados) {
      if (!r.imagemId) continue
      const linkRes = await api.post(`/auth/produtos-artesanais/${pr.id}/imagens`, { imagem_id: r.imagemId })
      if (linkRes.ok) added++
      else message.error(`"${r.f.name}": falha ao vincular ao produto`)
    }
    if (added > 0) {
      message.success(`${added} ${added === 1 ? 'foto adicionada' : 'fotos adicionadas'}`)
      await loadProdutos()
    }
  } catch {
    message.error('Erro de conexão')
  } finally {
    produtoPhotoUploadingId.value = null
  }
}

// ── Produto photo: delete ───────────────────────────────────────────────────
async function confirmDeleteProdutoImagem(pr: ProdutoArtesanalListItem, produtoArtesanalImagemId: string) {
  const ok = await new Promise<boolean>((resolve) => {
    dialog.warning({
      title:        'Excluir foto?',
      content:      'Esta foto será removida do produto. Esta ação não pode ser desfeita.',
      positiveText: 'Excluir',
      negativeText: 'Cancelar',
      onPositiveClick: () => resolve(true),
      onNegativeClick: () => resolve(false),
      onClose:         () => resolve(false),
    })
  })
  if (!ok) return

  produtoImagemDeletingId.value = produtoArtesanalImagemId
  try {
    const res = await api.delete(`/auth/produtos-artesanais/${pr.id}/imagens/${produtoArtesanalImagemId}`)
    if (!res.ok) {
      message.error('Erro ao excluir foto')
      return
    }
    message.success('Foto excluída')
    await loadProdutos()
  } catch {
    message.error('Erro de conexão')
  } finally {
    produtoImagemDeletingId.value = null
  }
}

// ── Produto: soft-delete the card ───────────────────────────────────────────
async function confirmDeleteProduto(pr: ProdutoArtesanalListItem) {
  const nome = pr.nome ?? 'este produto'
  const ok = await new Promise<boolean>((resolve) => {
    dialog.warning({
      title:        'Excluir produto?',
      content:      `“${nome}” será movido para “Produção excluída”. Você pode recuperá-lo depois.`,
      positiveText: 'Excluir',
      negativeText: 'Cancelar',
      onPositiveClick: () => resolve(true),
      onNegativeClick: () => resolve(false),
      onClose:         () => resolve(false),
    })
  })
  if (!ok) return

  produtoDeletingId.value = pr.id
  try {
    const res = await api.delete(`/auth/produtos-artesanais/${pr.id}`)
    if (!res.ok) {
      message.error('Erro ao excluir produto')
      return
    }
    message.success('Produção excluída — recuperável em “Produção excluída”')
    await loadProdutos()
  } catch {
    message.error('Erro de conexão')
  } finally {
    produtoDeletingId.value = null
  }
}

async function restoreProdutoCard(pr: ProdutoArtesanalListItem) {
  produtoRestoringId.value = pr.id
  try {
    const res = await api.post(`/auth/produtos-artesanais/${pr.id}/restaurar`, {})
    if (!res.ok) {
      message.error('Erro ao recuperar produto')
      return
    }
    message.success('Produto recuperado')
    await Promise.all([loadDeletedProdutos(), loadProdutos()])
  } catch {
    message.error('Erro de conexão')
  } finally {
    produtoRestoringId.value = null
  }
}

// ── Sobreviver a um F5 (sessionStorage) ─────────────────────────────────────
// Mantém o modal que o usuário tinha aberto — e o que digitou nele — através
// de um reload. As entradas de histórico correspondentes são re-empurradas em
// onMounted para o history.back() de cada fechamento balancear (ver
// restoreOpenModalHistory abaixo).
persistRef('mp:ativDetail:show', showAtividadeDetail)
persistRef('mp:ativDetail:id', atividadeDetailId)
persistRef('mp:ativDetail:pai', atividadeDetailPai)
persistRef('mp:ativCreate:show', showAtividadeCreate)
persistRef('mp:ativCreate:pai', ativCreatePai)
persistRef('mp:ativCreate:form', ativForm)
persistRef('mp:produtoCreate:show', showProdutoCreate)
persistRef('mp:produtoCreate:form', produtoForm)
persistRef('mp:deleted:show', deletedModalVisible)

// Cada open() empurra uma entrada de histórico que o close() consome via
// history.back(); o reload restaurou as flags mas não as entradas — re-empurra
// uma por modal restaurado aberto para manter a contabilidade.
function restoreOpenModalHistory() {
  const openCount = [
    deletedModalVisible.value,
    showProdutoCreate.value,
    showAtividadeCreate.value, showAtividadeDetail.value,
  ].filter(Boolean).length
  for (let i = 0; i < openCount; i++) {
    history.pushState({ ...history.state, modal: 'restored' }, '')
  }
}
onMounted(restoreOpenModalHistory)

// A produção carrega quando se sabe a lente: na lente de CONSULTA (D79) a aba
// de produção não existe e /auth/produtos-artesanais recusaria (403) — era o
// toast "Erro ao carregar produtos artesanais" na prestação de contas. Fora da
// lente, permissoesProntas já é true e o carregamento é imediato, como antes.
let producaoCarregada = false
watch([permissoesProntas, emConsulta], ([prontas, consulta]) => {
  if (!prontas || consulta || producaoCarregada) return
  producaoCarregada = true
  void loadProducao()
}, { immediate: true })

// O Voltar do celular/navegador fecha estes modais em vez de sair da tela.
useBackButtonClose(showProdutoCreate)
useBackButtonClose(showMigracaoModal)
useBackButtonClose(showAtividadeCreate)
useBackButtonClose(showAtividadeDetail)
useBackButtonClose(deletedModalVisible)

// ── Memória de scroll através do modal de detalhe ────────────────────────────
// Abrir o detalhe (e o "+ atividade" por cima dele) pode deslocar #app-scroll —
// o conteúdo do modal rola no celular, e os reloads de lista após edições
// re-renderizam os cards. Guarda onde a LISTA estava ao abrir e devolve ao
// fechar, para o usuário cair no mesmo card de onde saiu.
let scrollAntesDoDetalhe: number | null = null

function guardarScrollDaLista() {
    if (showAtividadeDetail.value) return // já aberto — mantém o primeiro snapshot
    scrollAntesDoDetalhe = document.getElementById('app-scroll')?.scrollTop ?? null
}
async function restaurarScrollDaLista() {
    if (showAtividadeDetail.value) return
    const alvo = scrollAntesDoDetalhe
    scrollAntesDoDetalhe = null
    if (alvo == null) return
    // Poll breve: a lista pode estar re-renderizando (loads disparados por
    // edições no modal) e só aceita o offset quando estiver alta o bastante.
    for (let tentativa = 0; tentativa < 20; tentativa++) {
        await nextTick()
        const el = document.getElementById('app-scroll')
        if (el && el.scrollHeight - el.clientHeight >= alvo) { el.scrollTop = alvo; return }
        await new Promise((r) => setTimeout(r, 50))
    }
}

// Tudo que a cadeia manual de popstate fecha sozinha — ver CHAIN_REFS acima.
CHAIN_REFS.push(
    showProdutoCreate,
    showAtividadeCreate, showAtividadeDetail,
)
</script>

<style scoped lang="sass">
$tablet: 640px
$desktop: 900px

// ── ZARC hub (the planning sub-tab) ─────────────────────────────────────────
.zarc-hub-intro
    max-width: 34rem
    margin: 0 auto
    text-align: center
    opacity: 0.75
    font-size: 0.92rem
    color: rgba(255, 255, 255, 0.9)

.zarc-hub
    flex-direction: column
    align-items: center
    gap: 14px
    margin-top: 18px

.zarc-hub-opcao
    display: flex
    flex-direction: column
    align-items: center
    gap: 6px
    width: min(92vw, 24rem)
    padding: 18px 16px
    border: 1px solid rgba(99, 226, 183, 0.35)
    border-radius: 12px
    background: rgba(99, 226, 183, 0.06)
    color: rgba(255, 255, 255, 0.9)
    font-family: inherit
    cursor: pointer
    transition: background-color 0.15s, border-color 0.15s

    &:hover
        background: rgba(99, 226, 183, 0.12)
        border-color: rgba(99, 226, 183, 0.6)

    // Grupo lens: swap the brand green for the warm amber that App.vue's
    // theme-overrides paint the rest of the app with, so these two cards
    // don't read as the odd green-out on an otherwise amber screen. Same
    // alphas as the green above — only the hue changes.
    &.lente-grupo
        border-color: rgba(232, 162, 74, 0.35)
        background: rgba(232, 162, 74, 0.06)

        &:hover
            background: rgba(232, 162, 74, 0.12)
            border-color: rgba(232, 162, 74, 0.6)

        .zarc-hub-icone
            color: #e8a24a

.zarc-hub-icone
    color: #63e2b7

.zarc-hub-titulo
    font-weight: 700
    font-size: 1rem

.zarc-hub-desc
    font-size: 0.85rem
    opacity: 0.7
    text-align: center

h1
    color: white
    text-align: center
    font-weight: bold
    font-size: 1.3rem
    // 28px clearance to the icons row above — same effective gap
    // the detail pages achieve via `padding: 20px` on their root + the
    // h1's 0.5rem margin. Needed because MinhasPlantas teleports a sub-
    // tab strip into the icons row, which inflates it past the App.vue
    // `.filler` allowance and clipped the title against the bottom of
    // the fixed TopMenu.
    margin-top: 1.75rem
    // Browser default h1 margin-block-end ≈ 0.67em; reduced by 2/3 (keep 1/3).
    margin-bottom: 0.22rem

.container
    display: flex
    justify-content: center

// Title-only container — adds breathing room below "Minhas plantas".
.container:has(> .titulo)
    padding-bottom: 20px

// A hard 240px landscape frame meant a portrait photo shrank to ~180px wide
// inside it, dead bars either side. `` now gives the carousel the
// photo's own aspect ratio (the .carousel-fit* rules in style.css) and the global
// `.carousel-fit*` classes size the slide chain; 240px is just the resting
// height until the first photo reports its size.
:deep(.planta-carousel)
    width: 100%
    min-height: 240px
    border-radius: 6px
    overflow: hidden
    background-color: rgba(255, 255, 255, 0.05)

.planta-carousel-delete
    position: absolute
    top: 8px
    right: 8px
    z-index: 2
    opacity: 0.85

    &:hover
        opacity: 1

.planta-carousel-author
    position: absolute
    bottom: 8px
    left: 8px
    background: rgba(0, 0, 0, 0.6)
    color: #fff
    font-size: 0.72rem
    padding: 3px 8px
    border-radius: 4px
    z-index: 1

// Card recém-cadastrado: acende e apaga (ver destacarCardNovo).
.planta-card.card-novo
    box-shadow: 0 0 0 2px #7fe7c4
    transition: box-shadow 1.2s ease

.planta-card-top-actions
    display: flex
    justify-content: space-between
    align-items: center
    gap: 8px
    flex-wrap: wrap
    margin-bottom: 8px

// Faixa da dona no topo do card (2026-10-14) — mesma faixa levemente clara do
// cabeçalho de vendedor do Mercado (.produto-seller): foto + nome, clicável
// quando tem conta. O botão de atribuir/trocar dono fica ancorado no canto
// superior direito da faixa (position: relative aqui, absolute nele).
// Anúncios do Mercado sem produção (D65): uma lista compacta dentro de um
// card, no mesmo desenho translúcido dos cards de produto.
.anuncios-sem-producao
    margin-bottom: 24px
.asp-titulo
    display: flex
    align-items: center
    gap: 8px
    font-weight: 600
    font-size: 1rem
    margin-bottom: 4px
.asp-explica
    display: block
    font-size: 0.85rem
    margin-bottom: 16px
.anuncio-sub
    font-size: 0.8rem
    opacity: 0.75
.anuncio-link
    text-decoration: none
.asp-aviso
    display: block
    font-size: 0.85rem
    line-height: 1.4
    text-align: left

.card-donos
    position: relative
    display: flex
    flex-direction: column
    margin-bottom: 8px
    border-radius: 6px
    background-color: rgba(255, 255, 255, 0.03)
    text-align: left
.card-dono
    padding: 8px 44px 8px 10px
    gap: 10px
.card-dono.pessoa-avatar-link:hover
    background-color: rgba(255, 255, 255, 0.06)
    border-radius: 6px
.card-topo-acoes
    position: absolute
    top: 50%
    right: 6px
    transform: translateY(-50%)
    display: flex
    align-items: center
    z-index: 2
.trocar-dono-topo
    opacity: 0.9
.trocar-dono-topo:hover
    opacity: 1

// On phones the plant card's default inner padding (and rounded border) eats
// a chunk of the already-narrow viewport. Drop borders and padding so content
// uses the full screen width.
.planta-card
    // Match Mercado's `.produto-card`: translucent white fill + 8px corners.
    background-color: rgba(255, 255, 255, 0.04)
    border-radius: 8px
    @media (max-width: 640px)
        // Previously full-bleed on phones (border-radius: 0, no side borders);
        // now kept as a contained rounded card so it matches the produto cards.
        :deep(.n-card__content)
            padding: 8px 0

// Card title header — mirrors Mercado's ProdutoCard `.produto-seller`
// (avatar + compact name row). Used by both the planta and produto-artesanal
// cards so their titles read like the Mercado produto cards.
.produto-seller
    display: flex
    align-items: center
    gap: 10px
    padding: 8px 10px
    background-color: rgba(255, 255, 255, 0.03)
    border-radius: 6px

// Title placed inside the top-actions row (left corner, same line as the
// visibility / delete icons): fill the left, let the name truncate, and drop
// the filled box so it blends with the bare icon buttons on the right.
.produto-seller.titulo-topo
    flex: 1
    min-width: 0
    padding: 2px 4px
    background-color: transparent

.produto-seller-nome
    font-size: 0.85rem
    color: rgba(255, 255, 255, 0.82)
    font-weight: 500
    white-space: nowrap
    overflow: hidden
    text-overflow: ellipsis

// Text column beside the avatar: the name row on top, the author chip beneath.
.titulo-texto
    flex: 1
    min-width: 0
    display: flex
    flex-direction: column
    gap: 2px

// Name + edit pencil right after it — the pencil hugs the end of the title text
// (no `margin-left: auto`, so it does not get shoved to the card edge). The name
// keeps natural width and truncates when long.
.titulo-linha
    display: flex
    align-items: center
    min-width: 0

    .inline-edit-pencil
        flex-shrink: 0

// Author (name-creator) chip, sitting right beneath the title.
.titulo-autor
    display: inline-flex
    align-items: center
    font-size: 0.75rem

// Natural width, truncating when long (via .produto-seller-nome's ellipsis), so
// a short name leaves room for the pencil's `margin-left: auto` to sit it right.
.titulo-nome
    min-width: 0

.seller-avatar
    flex-shrink: 0

// Linha dedicada ao nome do produto (2026-10-23): inteiro, lápis na ponta direita.
.titulo-dedicado
    margin: 2px 0 8px
    display: flex
    flex-direction: column
    gap: 2px
.titulo-dedicado-linha
    display: flex
    align-items: center
    gap: 8px
    .inline-edit-pencil
        flex-shrink: 0
.titulo-dedicado-nome
    flex: 1 1 auto
    min-width: 0
    font-size: 1rem
    font-weight: 600
    color: rgba(255, 255, 255, 0.9)
    white-space: normal
    overflow-wrap: anywhere
    text-align: center
// Sem avatar, o preenchimento vazio mantém os botões na direita (space-between).
.top-actions-vazio
    flex: 1 1 auto

// Espécie plant-icon avatar (planta cards) — brand-green tint.
.especie-avatar
    background-color: rgba(127, 231, 196, 0.15)
    color: #7fe7c4

// Generic handmade-product avatar (produto artesanal cards) — same mask
// icon as the bottom bar's "+ produção" button, tinted via currentColor.
.produto-avatar
    background-color: rgba(255, 255, 255, 0.08)
    color: rgba(255, 255, 255, 0.85)

.inline-edit-pencil
    margin-left: 6px
    opacity: 0.6
    font-size: 0.85rem

    &:hover
        opacity: 1

.planta-carousel-empty
    display: flex
    align-items: center
    justify-content: center

    .planta-emoji
        font-size: 3rem
        opacity: 0.6

.plantios-list
    margin-top: 12px
    padding-top: 8px
    border-top: 1px solid rgba(255, 255, 255, 0.08)

.plantios-list-header
    display: flex
    justify-content: space-between
    align-items: center
    font-size: 0.8rem
    font-weight: bold
    color: rgba(255, 255, 255, 0.6)
    margin-bottom: 6px
    gap: 8px

.plantio-row
    display: flex
    gap: 10px
    align-items: flex-start
    padding: 6px 0
    border-bottom: 1px dashed rgba(255, 255, 255, 0.05)

    &:last-child
        border-bottom: none

.plantio-row-clickable
    cursor: pointer
    transition: background-color 0.15s ease
    border-radius: 4px
    padding: 6px 8px
    margin: 0 -8px

    &:hover
        background-color: rgba(255, 255, 255, 0.04)

    &:focus-visible
        outline: 2px solid rgba(64, 158, 255, 0.5)
        outline-offset: 1px

.qty-row
    display: flex
    gap: 8px
    align-items: stretch

.qty-input
    flex: 1 1 auto
    min-width: 0

.qty-unit-select
    flex: 0 0 140px

.plantio-row-body
    flex: 1
    min-width: 0

.cadastrado-por
  display: flex
  align-items: center
  justify-content: flex-end
  gap: 6px
  font-size: 12px
  opacity: 0.85
  margin: -2px 0 2px

.compartilhar-explica
  margin: 0 0 12px
  font-size: 13px
  line-height: 1.45

.migracao-plano
  font-size: 13px
  line-height: 1.5
  ul
    margin: 8px 0 0
    padding-left: 18px
  li
    margin: 4px 0

.migrar-tudo
  display: flex
  justify-content: center
  margin: -8px 0 22px

.autor-filtro
  margin-top: 8px

.visibility-creator-chip
    display: inline-flex
    align-items: center
    gap: 4px
    font-size: 0.75rem
    color: rgba(255, 255, 255, 0.55)
    margin-left: 4px

.vote-panel
    display: flex
    flex-direction: column
    gap: 6px
    font-size: 0.85rem

.vote-panel-header
    display: flex
    align-items: center
    gap: 6px
    flex-wrap: wrap

.vote-panel-tally
    color: rgba(255, 255, 255, 0.7)

.vote-panel-actions
    display: flex
    gap: 6px
    flex-wrap: wrap

.vote-panel-mine
    color: rgba(255, 255, 255, 0.7)

// Doubled class on the same element (`.container.search-container`) so
// the rule outranks the plain `.container` declarations in the media
// queries below — they have the same number of classes but appear later
// in source, so without this extra specificity they'd win the cascade.
// (Originally guarded a `padding-bottom: 90px` on those media queries;
// those have been removed, but the specificity boost is still worth
// keeping in case future container rules collide the same way.)
.container.search-container
    // Fallbacks match Naive UI's default n-card content padding so this still
    // works when the element is outside an n-card (the `--n-padding-*` vars
    // are only injected on `.n-card__content`).
    padding: 0 var(--n-padding-left, 20px) var(--n-padding-bottom, 16px) var(--n-padding-left, 20px)

.search-input
    max-width: 600px
    width: 100%

.plantas-card
    width: 100%
    max-width: 600px

@media (max-width: $tablet)
    .container
        width: 100vw

@media (min-width: $tablet)
    .container
        width: 90vw
        margin: auto

@media (min-width: $desktop)
    .container
        width: 50vw
        margin: auto

// Título dos modais de cadastro no desenho dos botões do menu inferior
// (.bottom-action-btn): ícone grande em cima, dizeres menores embaixo,
// centralizados na largura do cabeçalho; o ✕ segue no header-extra.
.modal-titulo-menu
    width: 100%
    display: flex
    flex-direction: column
    align-items: center
    gap: 3px

.modal-titulo-menu-texto
    font-size: 0.85rem
    font-weight: 600

// Rodapé de ações dos modais (Cancelar + Cadastrar): 30px de respiro acima
// da linha e rótulos em negrito — mesmo desenho do .modal-acoes de GastosResumo.
.modal-acoes
    margin-top: 30px
    :deep(.n-button)
        font-weight: bold

// Rótulos de campo dos modais que usam n-text (ex.: "+ atividade") — mesmo
// respiro de 30px acima; n-text é inline, então o display: block é o que
// faz a margem vertical valer.
.campo-label
    display: block
    margin-top: 30px

.bottom-action-bar
    width: 100%
    background-color: rgb(24, 24, 28)
    border-top: 1px solid rgba(255, 255, 255, 0.1)
    display: flex
    justify-content: space-evenly
    align-items: stretch
    height: 64px

    @media (min-width: $tablet)
        max-width: 45rem
        margin: 0 auto

    @media (min-width: $desktop)
        max-width: 45rem
        margin: 0 auto

// /planta_solo.svg rendered via CSS mask so the icon inherits the surrounding
// `currentColor` — same treatment as TopMenu's `.planta-solo-icon`. Reused
// by both the "+ planta" buttons (under the plant list and in the bottom bar).
.planta-solo-icon
    display: inline-block
    width: 100%
    height: 100%
    background-color: currentColor
    -webkit-mask: url('/planta_solo.svg') no-repeat center / contain
    mask: url('/planta_solo.svg') no-repeat center / contain

.produto-artesanal-icon
    display: inline-block
    width: 100%
    height: 100%
    background-color: currentColor
    -webkit-mask: url('/handmade.png') no-repeat center / contain
    mask: url('/handmade.png') no-repeat center / contain

.bottom-action-btn
    flex: 1
    display: flex
    flex-direction: column
    align-items: center
    justify-content: center
    gap: 3px
    background: none
    border: none
    cursor: pointer
    color: rgba(255, 255, 255, 0.75)
    font-size: 0.72rem
    font-family: inherit
    padding: 0
    transition: background-color 0.15s, color 0.15s

    &:hover
        background-color: rgba(255, 255, 255, 0.06)
        color: #fff

    &:active
        background-color: rgba(255, 255, 255, 0.1)

// Plantas-excluídas modal header — inline-flex so the trash-can SVG icon
// and the title text sit on the same baseline. Same gap value the cart
// modal's `.cart-header` uses in Mercado.vue, so the two `#header`-slot
// modal headers in the app feel uniform.
.deleted-modal-header
    display: inline-flex
    align-items: center
    gap: 8px

// Mask-based renders of the two SVGs that drive the sub-tab icons, same
// trick TopMenu uses on its app-nav tabs (planta_solo.svg /
// planta_especie.svg). `background-color: currentColor` makes the icon
// track the active/inactive tab text color the same way the inline-SVG
// tabs in Mercado do via `fill="currentColor"`.
.planta-solo-icon
    display: inline-block
    width: 100%
    height: 100%
    background-color: currentColor
    -webkit-mask: url('/planta_solo.svg') no-repeat center / contain
    mask: url('/planta_solo.svg') no-repeat center / contain

.produto-artesanal-icon
    display: inline-block
    width: 100%
    height: 100%
    background-color: currentColor
    -webkit-mask: url('/handmade.png') no-repeat center / contain
    mask: url('/handmade.png') no-repeat center / contain

// Teleported sub-tab strip — same shape Mercado uses for its Comprar /
// Vender sub-tabs (see `.mercado-subtabs` in Mercado.vue). The class lives
// in scoped CSS but applies through the Teleport because Vue stamps the
// scope attribute on the element before teleporting; trimming the n-tabs
// internal padding so the strip fits inside the iconsRow's height.
.plantas-subtabs
    flex: 1
    min-width: 0
    :deep(.n-tabs-nav)
        padding-bottom: 0
    :deep(.n-tabs-tab)
        padding-left: 6px
        padding-right: 6px
        font-size: 0.82rem
    :deep(.n-tab-pane)
        display: none

// Carrossel de pré-visualização das fotos do "+ atividade" — mesmas medidas
// do .novo-foto-carousel dos modais de lançamento de GastosResumo.vue.
// O slide não tem altura própria: a foto se dimensiona pelas regras globais
// .carousel-fit* de style.css.
.novo-foto-carousel
    width: 100%
    min-height: 200px
    // Pré-visualização dentro de modal que rola — foto bem aquém da altura
    // toda pra os campos abaixo continuarem alcançáveis.
    --carousel-fit-max-h: min(42vh, 300px)
    border-radius: 8px
    overflow: hidden
    background-color: rgba(255, 255, 255, 0.05)
.novo-foto-remove
    position: absolute
    top: 8px
    right: 8px
    width: 26px
    height: 26px
    border-radius: 50%
    border: none
    background: rgba(208, 48, 80, 0.9)
    color: #fff
    cursor: pointer
    line-height: 1
    font-size: 1.1rem
// "+ foto" dos formulários (BotaoAdicionarFoto): 40px acima e 60px abaixo —
// separa o bloco de fotos do resto do form.
.foto-add-atividade
    margin-top: 40px
    margin-bottom: 60px

// Filtro de período das atividades — mesmas medidas do .gastos-filtro de
// GastosResumo.vue (presets 7/30/Tudo + Início → Fim).
.atividades-filtro
    display: flex
    flex-direction: column
    gap: 8px
    margin: 8px 0 22px
.filtro-presets
    display: flex
    gap: 8px
    justify-content: space-around
    margin: 14px 0 20px
.filtro-datas
    display: flex
    align-items: center
    gap: 8px
.filtro-sep
    opacity: 0.5
    flex-shrink: 0
</style>

<!--
  Global override for the + atividade modal's select dropdowns. A former view
  ships an unscoped `.n-base-select-menu { min-width: 320px }` that leaks app-wide
  and forces every select menu to ≥320px, so these dropdowns rendered wider than
  their (narrower) triggers. The teleported menu can't be reached from a scoped
  block, so we tag it via `menu-props` and reset min-width here — letting
  `consistent-menu-width` size the menu to match its select.
-->
<style>
.proc-select-menu {
  min-width: 0 !important;
}
</style>
