<template>
    <n-dialog-provider>
        <!--
          Sub-tab strip teleported into TopMenu's icons row (same #topmenu-
          actions-slot Mercado uses for its Produtos/Compras tabs). Four
          views share this host component, in strip order:
            • plantas        → the original Minhas plantas content below
            • gastos         → the embedded `<GastosResumo />` component
            • perfil-especie → the embedded `<EspecieProfile />` component
            • zarc           → the ZARC hub further down
          All four routes map to MinhasPlantas in router.ts; `activeSubTab`
          reads `route.name` so clicking a tab is a real route push (and direct
          deep-links to `/perfil-especie/<id>` open with the correct tab
          pre-selected).
        -->
        <Teleport to="#topmenu-actions-slot">
            <n-tabs
                :value="activeSubTab"
                type="line"
                justify-content="space-evenly"
                class="plantas-subtabs"
                @update:value="onSubTabChange"
            >
                <!-- Doors visible under the lens: the production tab exists
                     for every member; without a `producao` grant the screen
                     explains itself (empty state + "Pedir acesso"). -->
                <n-tab-pane name="plantas">
                    <template #tab>
                        <n-icon :size="20" :title="grupoContexto ? 'Produção do grupo' : 'Minhas plantas'" style="vertical-align: middle;">
                            <span class="planta-solo-icon" />
                        </n-icon>
                    </template>
                </n-tab-pane>
                <!-- Finanças sits immediately right of Minhas plantas: it totals
                     the gastos/ganhos recorded against the plantios, colheitas
                     and processamentos on that first tab, so the two belong
                     side by side. (It was the last tab in this strip until
                     2026-07-29.) -->
                <n-tab-pane name="gastos">
                    <template #tab>
                        <n-icon :size="20" :title="grupoContexto ? 'Finanças do grupo' : 'Minhas finanças'" style="vertical-align: middle;">
                            <svg viewBox="0 0 24 24">
                                <path fill="currentColor" d="M11.8 10.9c-2.27-.59-3-1.2-3-2.15 0-1.09 1.01-1.85 2.7-1.85 1.78 0 2.44.85 2.5 2.1h2.21c-.07-1.72-1.12-3.3-3.21-3.81V3h-3v2.16c-1.94.42-3.5 1.68-3.5 3.61 0 2.31 1.91 3.46 4.7 4.13 2.5.6 3 1.48 3 2.41 0 .69-.49 1.79-2.7 1.79-2.06 0-2.87-.92-2.98-2.1h-2.2c.12 2.19 1.76 3.42 3.68 3.83V21h3v-2.15c1.95-.37 3.5-1.5 3.5-3.55 0-2.84-2.43-3.81-4.7-4.4Z"/>
                            </svg>
                        </n-icon>
                    </template>
                </n-tab-pane>
                <!-- Repasses do grupo — its own tab immediately right of Finanças.
                     SÓ na lente de grupo: repasses são a relação do membro com
                     aquele grupo (partição das finanças); a lente pessoal não
                     tem a aba. -->
                <n-tab-pane v-if="mostrarRepasses" name="repasses">
                    <template #tab>
                        <n-icon :size="20" title="Repasses do grupo" style="vertical-align: middle;">
                            <svg viewBox="0 0 24 24">
                                <path fill="currentColor" d="M2 7h13v3l5-4-5-4v3H2v2Zm20 8H9v-3l-5 4 5 4v-3h13v-2Z"/>
                            </svg>
                        </n-icon>
                    </template>
                </n-tab-pane>
                <n-tab-pane name="perfil-especie">
                    <template #tab>
                        <n-icon :size="20" title="Dicas de cultivo" style="vertical-align: middle;">
                            <span class="planta-especie-icon" />
                        </n-icon>
                    </template>
                </n-tab-pane>
                <n-tab-pane name="zarc">
                    <template #tab>
                        <n-icon :size="20" title="Risco ZARC" style="vertical-align: middle;">
                            <svg viewBox="0 0 15 15" fill="none">
                                <path d="M7.5 15V7M7.5 7.5V10.5M7.5 7.5C7.5 5.29086 5.70914 3.5 3.5 3.5H0.5V6.5C0.5 8.70914 2.29086 10.5 4.5 10.5H7.5M7.5 7.5H10.5C12.7091 7.5 14.5 5.70914 14.5 3.5V0.5H11.5C9.29086 0.5 7.5 2.29086 7.5 4.5V7.5ZM7.5 7.5L11.5 3.5M7.5 10.5L3.5 6.5" stroke="currentColor" />
                            </svg>
                        </n-icon>
                    </template>
                </n-tab-pane>
            </n-tabs>
        </Teleport>

        <!--
          Sub-tab "perfil-especie" → render the EspecieProfile component
          and *only* that. Everything below the v-if is the original
          Minhas plantas content; wrapping the whole tree in `v-if` keeps
          the two sub-views fully separate (no shared state leaks, no
          stale DOM left over from a previous tab).
        -->
        <EspecieProfile v-if="activeSubTab === 'perfil-especie'" />
        <template v-else-if="activeSubTab === 'gastos'">
          <!-- Planta/produto cadastrados pelo "+ Atividade econômica" do ledger
               entram em Minha produção também — recarrega as listas na hora
               (loadPlantas já encadeia loadProdutos). -->
          <GastosResumo @producao-criada="loadPlantas" />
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

        <!-- Search bar — sticky at the top of the tab so users can find a plant
             quickly without scrolling through the whole list. -->
        <div v-if="!loading && (plantas.length > 0 || produtos.length > 0)" class="container search-container">
            <n-input
                v-model:value="searchQuery"
                size="large"
                placeholder="🔎 Buscar plantas (nome popular ou científico)"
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
            <n-modal v-model:show="showTrocarResp" preset="card" title="De quem é" style="width: 92vw; max-width: 380px;">
                <ResponsavelSelect v-model="trocarResp.value" :label="null" :disabled="trocarResp.salvando" />
                <n-space justify="space-around" style="margin-top: 12px;">
                    <n-button :disabled="trocarResp.salvando" @click="showTrocarResp = false">Cancelar</n-button>
                    <n-button type="primary" :loading="trocarResp.salvando" data-test="trocar-responsavel-salvar" @click="salvarTrocarResponsavel">Salvar</n-button>
                </n-space>
            </n-modal>
        </div>

        <div class="container">
            <n-modal
                v-model:show="deletedModalVisible"
                preset="card"
                style="width: 92vw; max-width: 460px;"
            >
                <!--
                  Custom header — same trash-can SVG the planta card's
                  "Excluir planta" button uses (and the photo-carousel
                  delete button), replacing the previous 🗑 emoji so every
                  destructive affordance in this view reads with the same
                  glyph.
                -->
                <template #header>
                    <span class="deleted-modal-header">
                        <n-icon :size="20" style="vertical-align: middle;">
                            <svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z"/></svg>
                        </n-icon>
                        <span>Espécie cultivada ou produto excluído</span>
                    </span>
                </template>
                <n-spin v-if="deletedLoading" />
                <n-empty v-else-if="deletedPlantas.length === 0 && deletedProdutos.length === 0" description="Nenhuma espécie cultivada ou produto excluído" />
                <n-space v-else vertical size="small">
                    <!-- Espécies cultivadas e produtos artesanais na mesma lixeira:
                         cada linha leva um rótulo pequeno dizendo qual é qual. -->
                    <div
                        v-for="p in deletedPlantas"
                        :key="'planta-' + p.id"
                        style="display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 8px 10px; background-color: rgba(255,255,255,0.04); border-radius: 6px;"
                    >
                        <div style="display: flex; flex-direction: column; min-width: 0;">
                            <span style="font-size: 0.72rem; opacity: 0.55; text-transform: uppercase; letter-spacing: 0.04em;">Espécie cultivada</span>
                            <span style="font-weight: 600; font-size: 0.9rem;">
                                {{ p.nome ?? p.especie?.nome_cientifico ?? 'Planta sem nome' }}
                            </span>
                            <span
                                v-if="p.especie?.nome_cientifico"
                                style="font-size: 0.78rem; opacity: 0.6;"
                            >{{ p.especie.nome_cientifico }}</span>
                        </div>
                        <n-button v-if="podeEditar"
                            size="small"
                            type="primary"
                            tertiary
                            :loading="plantaRestoringId === p.id"
                            @click="restorePlantaCard(p)"
                        >
                            Recuperar
                        </n-button>
                    </div>
                    <div
                        v-for="pr in deletedProdutos"
                        :key="'produto-' + pr.id"
                        style="display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 8px 10px; background-color: rgba(255,255,255,0.04); border-radius: 6px;"
                    >
                        <div style="display: flex; flex-direction: column; min-width: 0;">
                            <span style="font-size: 0.72rem; opacity: 0.55; text-transform: uppercase; letter-spacing: 0.04em;">Produto</span>
                            <span style="font-weight: 600; font-size: 0.9rem;">
                                {{ pr.nome ?? 'Produto sem nome' }}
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
                    <div v-if="plantas.length > 0 || produtos.length > 0" class="atividades-filtro">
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

                    <!-- ── Produtos artesanais — handmade-product cards. Same card
                         chrome as a planta, but without espécie: only photos, name,
                         description, visibility + atividades (fabricações). -->
                    <n-space v-if="filteredProdutos.length > 0" vertical :size="88" style="margin-bottom: 88px;">
                        <n-card v-for="pr in filteredProdutos" :key="pr.id" :id="`produto-card-${pr.id}`" class="planta-card" size="small" :bordered="true">
                            <!--
                              Top row: main title at the left corner (name), on the same line as the
                              visibility / delete icons at the right. Produtos artesanais have no
                              espécie, so the avatar is a generic handmade mark and the title is not a
                              link. Name stays editable via the pencil.
                            -->
                            <div class="planta-card-top-actions">
                                <div v-if="editingProdutoNomeForId !== pr.id" class="produto-seller titulo-topo">
                                    <n-avatar round :size="36" class="seller-avatar produto-avatar">
                                        <n-icon :size="32">
                                            <span class="produto-artesanal-icon" />
                                        </n-icon>
                                    </n-avatar>
                                    <div class="titulo-texto">
                                        <div class="titulo-linha">
                                            <span class="produto-seller-nome titulo-nome">{{ pr.nome ?? '(sem nome)' }}</span>
                                            <n-button v-if="podeEditar"
                                                text
                                                size="tiny"
                                                class="inline-edit-pencil"
                                                title="Editar nome"
                                                @click="startEditProdutoNome(pr)"
                                            >
                                                <template #icon>
                                                    <n-icon :size="14"><svg viewBox="0 0 24 24"><path fill="#FFC107" d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25z M20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg></n-icon>
                                                </template>
                                            </n-button>
                                        </div>
                                        <span v-if="pr.nome_creator" class="titulo-autor">
                                            <UserChip :user="pr.nome_creator" />
                                        </span>
                                    </div>
                                </div>
                                <div v-else class="produto-seller titulo-topo titulo-editing">
                                    <n-input
                                        v-model:value="produtoNomeEditInput"
                                        size="small"
                                        :disabled="savingProdutoNomeId === pr.id"
                                        maxlength="255"
                                        @keyup.enter="saveProdutoNome(pr)"
                                        @keyup.escape="cancelEditProdutoNome"
                                        style="max-width: 320px;"
                                    />
                                    <n-space style="margin-top: 4px; gap: 4px;">
                                        <n-button
                                            size="tiny"
                                            type="primary"
                                            :loading="savingProdutoNomeId === pr.id"
                                            :disabled="!produtoNomeEditInput.trim() || produtoNomeEditInput.trim().length < 2"
                                            @click="saveProdutoNome(pr)"
                                        >
                                            Salvar
                                        </n-button>
                                        <n-button size="tiny" :disabled="savingProdutoNomeId === pr.id" @click="cancelEditProdutoNome">
                                            Cancelar
                                        </n-button>
                                    </n-space>
                                </div>
                                <div style="display: flex; align-items: center; gap: 8px;">
                                <n-tag v-if="pr.denounced" type="error" size="small">Denunciado</n-tag>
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
                                    :title="grupoContexto ? 'Devolver para minha conta' : 'Compartilhar com grupo'"
                                    @click="grupoContexto ? devolverDoGrupo('produto_artesanal', pr) : abrirCompartilhar('produto_artesanal', pr)"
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
                            <div v-if="grupoContexto && pr.creator" class="cadastrado-por">
                                <span>Cadastrado por</span>
                                <UserChip :user="pr.creator" />
                            </div>
                            <div v-if="grupoContexto" class="cadastrado-por responsavel-tag" data-test="responsavel-tag">
                                <span>De</span>
                                <strong>{{ pr.responsavel?.nome ?? 'do grupo' }}</strong>
                                <n-button v-if="podeEditar" text size="tiny" title="Trocar de quem é" @click="abrirTrocarResponsavel('produto_artesanal', pr.id, pr.responsavel?.id ?? null)">trocar</n-button>
                            </div>
                            <div v-if="pr.visibility_creator ?? pr.creator" style="display: flex; justify-content: flex-end; margin-top: -4px; margin-bottom: 4px;">
                                <span class="visibility-creator-chip" title="Quem definiu a visibilidade atual">
                                    <UserChip :user="(pr.visibility_creator ?? pr.creator)!" />
                                </span>
                            </div>

                            <!-- Photo carousel with per-slide delete buttons -->
                            <n-carousel
                                v-if="pr.imagens.length > 0"
                                :show-dots="pr.imagens.length > 1"
                                :show-arrow="pr.imagens.length > 1"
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
                            <div style="display: flex; justify-content: center; margin-bottom: 50px; margin-top: 6px;">
                                <n-button v-if="podeEditar" type="primary" :loading="produtoPhotoUploadingId === pr.id" @click="triggerProdutoPhotoPicker(pr.id)">
                                    <n-icon style="vertical-align: middle;"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 15.2a3.2 3.2 0 0 0 0-6.4 3.2 3.2 0 0 0 0 6.4zM9 2L7.17 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2h-3.17L15 2H9zm3 15c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5z"/></svg></n-icon>  <span style="font-weight: 700; margin-left: 6px;">+ foto</span>
                                </n-button>
                            </div>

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
                        v-if="plantas.length === 0 && produtos.length === 0 && !semAcessoPlantas"
                        :description="grupoContexto
                            ? (podeEditar
                                ? 'O grupo ainda não tem plantas nem produtos — cadastre aqui, ou compartilhe uma planta ou produto seu pela lente pessoal (ícone de grupo no card)'
                                : 'O grupo ainda não cadastrou nenhuma planta ou produto')
                            : 'Você ainda não cadastrou nenhuma planta — use os botões abaixo para adicionar uma espécie cultivada ou um produto'"
                        style="margin-bottom: 16px;"
                    />
                    <n-empty
                        v-else-if="plantas.length > 0 && filteredPlantas.length === 0"
                        :description="searchQuery.trim()
                            ? `Nenhuma planta encontrada para “${searchQuery}”`
                            : 'Nenhuma planta com atividade no período — toque em “Tudo” para ver todas'"
                        style="margin-bottom: 16px;"
                    />
                    <n-space v-else-if="filteredPlantas.length > 0" vertical :size="88" style="margin-bottom: 16px;">
                        <n-card v-for="p in filteredPlantas" :key="p.id" :id="`planta-card-${p.id}`" class="planta-card" size="small" :bordered="true">
                            <!--
                              Top row: main title at the left corner (espécie avatar + name, linking
                              to the espécie profile), on the same line as the visibility / delete
                              icons at the right. The edit pencil / name-creator chip stop propagation
                              so they don't trigger the navigation.
                            -->
                            <div class="planta-card-top-actions">
                                <div
                                    v-if="editingNomeForId !== p.id"
                                    class="produto-seller titulo-topo"
                                    :class="{ 'is-link': !!p.especie_id }"
                                    title="Ver perfil da espécie (dados colaborativos)"
                                    @click="goToEspecieProfile(p.especie_id)"
                                >
                                    <n-avatar round :size="36" class="seller-avatar especie-avatar">
                                        <n-icon :size="32">
                                            <span class="planta-solo-icon" />
                                        </n-icon>
                                    </n-avatar>
                                    <div class="titulo-texto">
                                        <div class="titulo-linha">
                                            <span class="produto-seller-nome titulo-nome">{{ p.nome ?? '(sem nome)' }}</span>
                                            <n-button v-if="podeEditar"
                                                text
                                                size="tiny"
                                                class="inline-edit-pencil"
                                                title="Editar nome"
                                                @click.stop="startEditNome(p)"
                                            >
                                                <template #icon>
                                                    <n-icon :size="14"><svg viewBox="0 0 24 24"><path fill="#FFC107" d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25z M20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg></n-icon>
                                                </template>
                                            </n-button>
                                        </div>
                                        <span v-if="p.nome_creator" class="titulo-autor" @click.stop>
                                            <UserChip :user="p.nome_creator" />
                                        </span>
                                    </div>
                                </div>
                                <div v-else class="produto-seller titulo-topo titulo-editing">
                                    <n-input
                                        v-model:value="nomeEditInput"
                                        size="small"
                                        :disabled="savingNomeId === p.id"
                                        maxlength="255"
                                        @keyup.enter="saveNome(p)"
                                        @keyup.escape="cancelEditNome"
                                        style="max-width: 320px;"
                                    />
                                    <n-space style="margin-top: 4px; gap: 4px;">
                                        <n-button v-if="podeEditar"
                                            size="tiny"
                                            type="primary"
                                            :loading="savingNomeId === p.id"
                                            :disabled="!nomeEditInput.trim() || nomeEditInput.trim().length < 2"
                                            @click="saveNome(p)"
                                        >
                                            Salvar
                                        </n-button>
                                        <n-button size="tiny" :disabled="savingNomeId === p.id" @click="cancelEditNome">
                                            Cancelar
                                        </n-button>
                                    </n-space>
                                </div>
                                <div style="display: flex; align-items: center; gap: 8px;">
                                <n-tag v-if="p.denounced" type="error" size="small">Denunciada</n-tag>
                                <n-dropdown
                                    trigger="click"
                                    :options="visibilityMenuOptions(p.visibility, p.can_share)"
                                    @select="(level: string) => changeVisibility(p, level as Visibility)"
                                >
                                    <n-button
                                        text
                                        size="small"
                                        :loading="publicSavingId === p.id"
                                    >
                                        <template #icon>
                                            <n-icon :size="16">
                                                <svg v-if="p.visibility === 'private'" viewBox="0 0 24 24"><path style="fill: #FFC107;" d="M12,1L3,5V11C3,16.55 6.84,21.74 12,23C17.16,21.74 21,16.55 21,11V5L12,1M12,7C13.4,7 14.8,8.1 14.8,9.5V11C15.4,11 16,11.6 16,12.3V15.8C16,16.4 15.4,17 14.7,17H9.2C8.6,17 8,16.4 8,15.7V12.2C8,11.6 8.6,11 9.2,11V9.5C9.2,8.1 10.6,7 12,7M12,8.2C11.2,8.2 10.5,8.7 10.5,9.5V11H13.5V9.5C13.5,8.7 12.8,8.2 12,8.2Z"/></svg>
                                                <svg v-else viewBox="0 0 24 24"><path style="fill: #FFC107;" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm0-13c-2.76 0-5 2.24-5 5s2.24 5 5 5 5-2.24 5-5-2.24-5-5-5z"/></svg>
                                            </n-icon>
                                        </template>
                                    </n-button>
                                </n-dropdown>
                                <n-button v-if="podeMoverParaGrupo(p)"
                                    text
                                    size="small"
                                    :loading="movendoId === p.id"
                                    :title="grupoContexto ? 'Devolver para minha conta' : 'Compartilhar com grupo'"
                                    @click="grupoContexto ? devolverDoGrupo('planta', p) : abrirCompartilhar('planta', p)"
                                >
                                    <template #icon>
                                        <n-icon :size="16"><svg viewBox="0 0 24 24"><path style="fill: #FFC107;" d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"/></svg></n-icon>
                                    </template>
                                </n-button>
                                <n-button v-if="podeEditar"
                                    text
                                    size="small"
                                    type="error"
                                    :loading="plantaDeletingId === p.id"
                                    title="Excluir planta"
                                    @click="confirmDeletePlanta(p)"
                                >
                                    <template #icon>
                                        <n-icon :size="16">
                                            <svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z"/></svg>
                                        </n-icon>
                                    </template>
                                </n-button>
                                </div>
                            </div>
                            <div v-if="grupoContexto && p.creator" class="cadastrado-por">
                                <span>Cadastrada por</span>
                                <UserChip :user="p.creator" />
                            </div>
                            <div v-if="grupoContexto" class="cadastrado-por responsavel-tag" data-test="responsavel-tag">
                                <span>De</span>
                                <strong>{{ p.responsavel?.nome ?? 'do grupo' }}</strong>
                                <n-button v-if="podeEditar" text size="tiny" title="Trocar de quem é" @click="abrirTrocarResponsavel('planta', p.id, p.responsavel?.id ?? null)">trocar</n-button>
                            </div>
                            <div v-if="p.visibility_creator ?? p.creator" style="display: flex; justify-content: flex-end; margin-top: -4px; margin-bottom: 4px;">
                                <span class="visibility-creator-chip" title="Quem definiu a visibilidade atual">
                                    <UserChip :user="(p.visibility_creator ?? p.creator)!" />
                                </span>
                            </div>

                            <!-- Photo carousel with per-slide delete buttons -->
                            <n-carousel
                                v-if="p.imagens.length > 0"
                                :show-dots="p.imagens.length > 1"
                                :show-arrow="p.imagens.length > 1"
                                :autoplay="false"
                                class="planta-carousel carousel-fit"
                            >
                                <div v-for="img in p.imagens" :key="img.id" class="planta-carousel-slide carousel-fit-slide">
                                    <img :src="img.url" :alt="p.nome ?? 'Planta'" />
                                    <div v-if="img.creator" class="planta-carousel-author">
                                        <UserChip :user="img.creator" />
                                    </div>
                                    <n-button v-if="podeEditar"
                                        circle
                                        size="small"
                                        type="error"
                                        class="planta-carousel-delete"
                                        :loading="plantaImagemDeletingId === img.id"
                                        title="Excluir foto"
                                        @click="confirmDeletePlantaImagem(p, img.id)"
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
                            </n-carousel>
                            <div v-else class="planta-carousel planta-carousel-empty">
                                <span class="planta-emoji">🌱</span>
                            </div>

                            <!-- Add photo (hidden input + button per plant) -->
                            <input
                                :ref="(el) => setPlantaPhotoInputRef(p.id, el as HTMLInputElement | null)"
                                type="file"
                                accept="image/*"
                                multiple
                                style="display: none;"
                                @change="(e) => onPlantaPhotoSelected(p, e)"
                            />
                            <div style="display: flex; justify-content: center; margin-bottom: 50px; margin-top: 6px;">
                                <n-button v-if="podeEditar" type="primary" :loading="plantaPhotoUploadingId === p.id" @click="triggerPlantaPhotoPicker(p.id)">
                                    <n-icon style="vertical-align: middle;"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 15.2a3.2 3.2 0 0 0 0-6.4 3.2 3.2 0 0 0 0 6.4zM9 2L7.17 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2h-3.17L15 2H9zm3 15c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5z"/></svg></n-icon>  <span style="font-weight: 700; margin-left: 6px;">+ foto</span>
                                </n-button>
                            </div>

                            <!-- Scientific name — read-only (shared botanical data) -->
                            <div style="margin-top: 4px;">
                                <n-text depth="3" style="font-size: 0.85rem;">
                                    <em>{{ p.especie?.nome_cientifico ?? 'Sem nome científico' }}</em>
                                </n-text>
                            </div>

                            <!-- Variedade picker (dropdown + "+ cadastrar nova" at the bottom) -->
                            <div style="margin-top: 4px;">
                                <template v-if="editVariedadePlantaId !== p.id">
                                    <n-text depth="3" style="font-size: 0.85rem;">
                                        <em>{{ p.especie?.variedade ?? 'Sem variedade registrada' }}</em>
                                    </n-text>
                                    <n-button v-if="podeEditar"
                                        text
                                        size="tiny"
                                        class="inline-edit-pencil"
                                        title="Editar variedade"
                                        @click="startEditPlantaVariedade(p)"
                                    >
                                        <template #icon>
                                            <n-icon :size="14"><svg viewBox="0 0 24 24"><path fill="#FFC107" d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25z M20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg></n-icon>
                                        </template>
                                    </n-button>
                                </template>
                                <template v-else>
                                    <div :ref="(el) => plantaVariedadeWrapRefs[p.id] = el as HTMLElement | null" class="picker-input-wrap" style="max-width: 320px;">
                                        <n-input
                                            :value="plantaVariedadeSearch"
                                            size="small"
                                            placeholder="Buscar variedade existente"
                                            :disabled="plantaVariedadeSaving"
                                            @update:value="onPlantaVariedadeSearchInput"
                                            @focus="plantaVariedadeDropdownOpen = true"
                                        />
                                        <div v-if="plantaVariedadeDropdownOpen" class="picker-dropdown">
                                            <div v-if="plantaVariedadeLoading" class="picker-empty">Buscando…</div>
                                            <template v-else>
                                                <div
                                                    v-for="v in plantaVariedadeResults"
                                                    :key="v.id"
                                                    class="plantio-row plantio-row-clickable"
                                                    style="padding: 8px 10px;"
                                                    @click="selectPlantaVariedade(p, v)"
                                                >
                                                    <div class="plantio-row-body">
                                                        <div style="font-weight: 600;">
                                                            {{ v.nome ?? 'Variedade sem nome' }}
                                                            <span v-if="v.is_crioula" style="color: #7fe7c4; font-size: 0.72rem; margin-left: 6px;">crioula</span>
                                                        </div>
                                                    </div>
                                                </div>
                                                <div v-if="plantaVariedadeResults.length === 0" class="picker-empty">
                                                    Nenhuma variedade cadastrada para esta espécie.
                                                </div>
                                                <div
                                                    class="plantio-row plantio-row-clickable picker-create-row"
                                                    style="flex-direction: column; align-items: center; justify-content: center; gap: 3px; color: #7fe7c4; border-top: 1px dashed rgba(255,255,255,0.1); padding: 8px 0; margin-top: 4px;"
                                                    @click="openCreateVariedadeForPlanta(p)"
                                                >
                                                    <n-icon :size="18" style="color: #7fe7c4;"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,13H13V19H11V13H5V11H11V5H13V11H19V13Z"/></svg></n-icon>
                                                    <span style="font-size: 0.72rem;">cadastrar nova variedade</span>
                                                </div>
                                            </template>
                                        </div>
                                    </div>
                                    <n-space style="margin-top: 4px; gap: 4px;">
                                        <n-button size="tiny" :disabled="plantaVariedadeSaving" @click="cancelEditPlantaVariedade">
                                            Cancelar
                                        </n-button>
                                    </n-space>
                                </template>
                            </div>

                            <!-- Editable description -->
                            <div style="margin-top: 8px;">
                                <template v-if="editingDescricaoForId !== p.id">
                                    <n-text style="font-size: 0.9rem; white-space: pre-wrap;">{{ p.descricao ?? '' }}</n-text>
                                    <n-button v-if="podeEditar"
                                        text
                                        size="tiny"
                                        class="inline-edit-pencil"
                                        title="Editar descrição"
                                        @click="startEditDescricao(p)"
                                    >
                                        <template #icon>
                                            <n-icon :size="14"><svg viewBox="0 0 24 24"><path fill="#FFC107" d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25z M20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg></n-icon>
                                        </template>
                                    </n-button>
                                </template>
                                <template v-else>
                                    <n-input
                                        v-model:value="descricaoEditInput"
                                        type="textarea"
                                        size="small"
                                        :disabled="savingDescricaoId === p.id"
                                        maxlength="1000"
                                        show-count
                                        placeholder="Descrição (opcional)"
                                        @keyup.escape="cancelEditDescricao"
                                        style="max-width: 480px;"
                                    />
                                    <n-space style="margin-top: 4px; gap: 4px;">
                                        <n-button
                                            size="tiny"
                                            type="primary"
                                            :loading="savingDescricaoId === p.id"
                                            @click="saveDescricao(p)"
                                        >
                                            Salvar
                                        </n-button>
                                        <n-button size="tiny" :disabled="savingDescricaoId === p.id" @click="cancelEditDescricao">
                                            Cancelar
                                        </n-button>
                                    </n-space>
                                </template>
                            </div>

                            <!-- Atividades (plantio / colheita / fabricação) — lista ativa OU
                                 excluídas; sempre renderizada para "Ver excluídas" ficar
                                 alcançável. Um só "+ atividade" com seletor de tipo. -->
                            <AtividadesLista
                                :atividades="atividadesPor[p.id] ?? []"
                                :excluidas="atividadesExcluidasPor[p.id] ?? []"
                                :vendo-excluidas="vendoExcluidasDe.includes(p.id)"
                                :loading="atividadesLoading.includes(p.id)"
                                :excluidas-loading="atividadesExcluidasLoading.includes(p.id)"
                                :pode-editar="podeEditar"
                                :action-id="atividadeActionId"
                                @open="(a) => openAtividadeDetail(paiPlanta(p), a)"
                                @delete="(a) => confirmDeleteAtividade(paiPlanta(p), a)"
                                @restore="(a) => restoreAtividade(paiPlanta(p), a)"
                                @toggle-excluidas="toggleExcluidasDe(paiPlanta(p))"
                                @create="openAtividadeCreate(paiPlanta(p))"
                            />
                            <!-- LGPD voting panel — shown when an open proposal exists -->
                            <n-alert
                                v-if="visibilityProposalsByPlanta[p.id]"
                                type="info"
                                :show-icon="false"
                                style="margin-top: 12px;"
                            >
                                <div class="vote-panel">
                                    <div class="vote-panel-header">
                                        🗳 Votação:
                                        <strong>{{ VIS_LABELS[visibilityProposalsByPlanta[p.id]!.proposed_visibility] }}</strong>
                                        — proposto
                                        <UserChip :user="visibilityProposalsByPlanta[p.id]!.proposer" />
                                    </div>
                                    <div class="vote-panel-tally">
                                        ✓ {{ visibilityProposalsByPlanta[p.id]!.yes_votes }}
                                        / ✗ {{ visibilityProposalsByPlanta[p.id]!.no_votes }}
                                        / ⏳ {{ visibilityProposalsByPlanta[p.id]!.pending_count }}
                                        de {{ visibilityProposalsByPlanta[p.id]!.contributors_count }} contribuintes
                                    </div>
                                    <div
                                        v-if="visibilityProposalsByPlanta[p.id]!.i_am_contributor && visibilityProposalsByPlanta[p.id]!.my_vote === null"
                                        class="vote-panel-actions"
                                    >
                                        <n-button
                                            size="tiny"
                                            type="success"
                                            :loading="visibilityProposalLoadingId === p.id"
                                            @click="castVisibilityVote(p.id, visibilityProposalsByPlanta[p.id]!.id, 'yes')"
                                        >
                                            ✓ Aprovar
                                        </n-button>
                                        <n-button
                                            size="tiny"
                                            type="error"
                                            :loading="visibilityProposalLoadingId === p.id"
                                            @click="castVisibilityVote(p.id, visibilityProposalsByPlanta[p.id]!.id, 'no')"
                                        >
                                            ✗ Rejeitar
                                        </n-button>
                                    </div>
                                    <div
                                        v-else-if="visibilityProposalsByPlanta[p.id]!.my_vote"
                                        class="vote-panel-mine"
                                    >
                                        Seu voto:
                                        <strong>{{ visibilityProposalsByPlanta[p.id]!.my_vote === 'yes' ? '✓ aprovado' : '✗ rejeitado' }}</strong>
                                    </div>
                                    <div
                                        v-if="visibilityProposalsByPlanta[p.id]!.i_am_proposer"
                                        class="vote-panel-actions"
                                    >
                                        <n-button
                                            size="tiny"
                                            :loading="visibilityProposalLoadingId === p.id"
                                            @click="cancelVisibilityProposal(p.id, visibilityProposalsByPlanta[p.id]!.id)"
                                        >
                                            Cancelar votação
                                        </n-button>
                                    </div>
                                </div>
                            </n-alert>

                        </n-card>
                    </n-space>

                    <div style="display: flex; justify-content: center; margin-top: 50px;">
                        <n-button v-if="podeEditar" text size="small" @click="openDeletedModal">
                            🗑 Espécie cultivada ou produto excluído
                        </n-button>
                    </div>
                </template>
            </n-card>
        </div>

        <!-- Detalhe da atividade (plantio / colheita / fabricação). O card carrega
             e edita tudo sozinho (AtividadeDetailView); aqui só a lente, o slot de
             finanças e o recarregar das listas. Origem/derivada clicada troca o
             conteúdo do MESMO modal — nada de empilhar cards. -->
        <n-modal v-model:show="showAtividadeDetail" @after-leave="onAtividadeDetailAfterLeave">
            <AtividadeDetailView
                v-if="atividadeDetailId"
                :atividade-id="atividadeDetailId"
                :initial="atividadeDetailInicial"
                :editable="podeEditar"
                closable
                @close="showAtividadeDetail = false"
                @changed="onAtividadeChanged"
                @deleted="onAtividadeDeleted"
                @open-atividade="trocarAtividadeDetail"
                @create-derivada="(a) => openAtividadeCreate(paiDaAtividade(a) ?? atividadeDetailPai, a)"
            >
                <!-- Finanças — só no modal (a página compartilhável não recebe o slot). -->
                <template #gastos="{ atividade: a, podeEditar: dono }">
                    <GastosSection v-if="dono" tipo="atividade" :alvo-id="a.id" />
                </template>
            </AtividadeDetailView>
        </n-modal>

        <!-- + atividade — um modal, seletor de tipo; só os campos do tipo escolhido. -->
        <n-modal v-model:show="showAtividadeCreate" :mask-closable="!atividadeCreating" @after-leave="onAtividadeCreateAfterLeave">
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
                    <div style="display: flex; justify-content: center;">
                        <label class="foto-add-atividade">
                            <input type="file" accept="image/*" multiple hidden :disabled="atividadeCreating" @change="onAtivFileSelected" />
                            <span>+ foto</span>
                        </label>
                    </div>

                    <!-- Tipo — produto artesanal só fabrica. -->
                    <n-radio-group v-if="!ativEhProduto" v-model:value="ativForm.tipo" :disabled="atividadeCreating" style="display: flex;">
                        <n-radio-button v-for="t in TIPO_OPTIONS" :key="t.value" :value="t.value" style="flex: 1; text-align: center;">
                            {{ t.label }}
                        </n-radio-button>
                    </n-radio-group>

                    <!-- Fabricação: o tipo de fabricação vem logo após a foto. -->
                    <template v-if="ativForm.tipo === 'fabricacao'">
                        <n-text depth="3" class="campo-label" style="font-size: 0.85rem;">Tipo de fabricação</n-text>
                        <n-select v-model:value="ativForm.subtipo" :options="SUBTIPO_SUGESTOES" :disabled="atividadeCreating" placeholder="Selecione ou digite (opcional)" clearable filterable tag :consistent-menu-width="true" :menu-props="{ class: 'proc-select-menu' }" />
                    </template>

                    <n-date-picker v-model:value="ativForm.data" type="date" :disabled="atividadeCreating" format="dd/MM/yyyy" clearable :placeholder="`Data ${ativDataLabel}`" />

                    <!-- Colheita: quantidade + unidade -->
                    <template v-if="ativForm.tipo === 'colheita'">
                        <n-text depth="3" class="campo-label" style="font-size: 0.85rem;">Quantidade colhida (opcional)</n-text>
                        <div class="qty-row">
                            <n-input v-model:value="ativForm.quantidade" placeholder="Ex: 1.5" :disabled="atividadeCreating" class="qty-input" />
                            <n-select v-model:value="ativForm.unidadeId" :options="unidadeSelectOptions" :disabled="atividadeCreating" :loading="unidades.length === 0" placeholder="unidade" clearable filterable class="qty-unit-select" />
                        </div>
                    </template>

                    <!-- Horas só na lente pessoal (D42: o grupo não registra horas). -->
                    <template v-if="!grupoContexto">
                        <n-text depth="3" class="campo-label" style="font-size: 0.85rem;">Tempo trabalhado (opcional)</n-text>
                        <InputHorasMinutos v-model:value="ativForm.horas" :disabled="atividadeCreating" />
                    </template>

                    <!-- Fabricação: lote e taxa de germinação (semente — não para produto artesanal) -->
                    <template v-if="ativForm.tipo === 'fabricacao'">
                        <n-text depth="3" class="campo-label" style="font-size: 0.85rem;">{{ ativEhProduto ? 'Lote (opcional)' : 'Taxa de germinação (%) e lote (opcional)' }}</n-text>
                        <n-space :wrap="false" style="gap: 4px;">
                            <n-input v-if="!ativEhProduto" v-model:value="ativForm.taxa" placeholder="Ex: 95" :disabled="atividadeCreating" />
                            <n-input v-model:value="ativForm.lote" placeholder="Lote" :disabled="atividadeCreating" />
                        </n-space>
                    </template>

                    <!-- Origem: encadeia com outra atividade do mesmo card -->
                    <n-text depth="3" class="campo-label" style="font-size: 0.85rem;">Origem (opcional) — {{ ativOrigemDica }}</n-text>
                    <n-select v-model:value="ativForm.origemId" :options="ativOrigemOptions" :disabled="atividadeCreating" placeholder="Sem origem" clearable filterable :consistent-menu-width="true" :menu-props="{ class: 'proc-select-menu' }" />

                    <n-input v-model:value="ativForm.descricao" type="textarea" placeholder="Descrição (opcional)" :disabled="atividadeCreating" :autosize="{ minRows: 2, maxRows: 6 }" maxlength="5000" />

                    <n-button type="primary" style="width: max-content; display: block; margin: 0 auto;" :loading="atividadeCreating" @click="handleCreateAtividade">
                        <span style="font-weight: bold;">+ {{ TIPO_LABELS[ativForm.tipo].toLowerCase() }}</span>
                    </n-button>
                </n-space>
            </n-card>
        </n-modal>
        <!-- Create modal -->
        <n-modal v-model:show="showCreate" :mask-closable="!creating">
            <n-card style="width: 480px" :bordered="false" size="huge" role="dialog" aria-modal="true">
                <!-- Título no desenho dos botões do menu inferior: ícone grande
                     em cima, dizeres menores embaixo; ✕ no canto superior direito. -->
                <template #header>
                    <div class="modal-titulo-menu">
                        <n-icon :size="34"><span class="planta-solo-icon" /></n-icon>
                        <span class="modal-titulo-menu-texto">+ espécie cultivada</span>
                    </div>
                </template>
                <template #header-extra>
                    <n-button text :disabled="creating" @click="cancelCreate">
                        <span style="font-size: 2rem; line-height: 1; font-weight: 300;">✕</span>
                    </n-button>
                </template>
                <n-space vertical size="medium">
                    <!-- Fotos — no topo, mesmo carrossel dos modais de lançamento
                         de Minhas finanças (GastosResumo). Locais (object URL)
                         até o Cadastrar subir tudo junto. -->
                    <n-carousel
                        v-if="files.length > 0"
                        :show-dots="files.length > 1"
                        :show-arrow="files.length > 1"
                        :autoplay="false"
                        class="novo-foto-carousel carousel-fit"
                    >
                        <div v-for="(url, i) in filePreviews" :key="url" class="novo-foto-slide carousel-fit-slide">
                            <img :src="url" alt="Pré-visualização" />
                            <button class="novo-foto-remove" type="button" title="Remover foto" :disabled="creating" @click="removeFileAt(i)">×</button>
                        </div>
                    </n-carousel>
                    <div style="display: flex; justify-content: center;">
                        <label class="foto-add-atividade">
                            <input type="file" accept="image/*" multiple hidden :disabled="creating" @change="onFileSelected" />
                            <span>+ foto</span>
                        </label>
                    </div>

                    <!-- Espécie picker -->
                    <div class="picker-block">
                        <label class="picker-label">Espécie *</label>
                        <div v-if="selectedEspecie" class="picker-chip">
                            <div class="picker-chip-body">
                                <div class="picker-chip-primary">{{ selectedEspecie.nomes_populares?.[0] ?? selectedEspecie.nome_cientifico ?? 'Espécie selecionada' }}</div>
                                <div class="picker-chip-secondary"><i>{{ selectedEspecie.nome_cientifico }}</i><span v-if="selectedEspecie.familia"> · {{ selectedEspecie.familia }}</span></div>
                            </div>
                            <n-button text :disabled="creating" @click="clearSelectedEspecie" title="Trocar espécie">
                                <template #icon><n-icon><svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,6.41L17.59,5L12,10.59L6.41,5L5,6.41L10.59,12L5,17.59L6.41,19L12,13.41L17.59,19L19,17.59L13.41,12L19,6.41Z"/></svg></n-icon></template>
                            </n-button>
                        </div>
                        <div v-else ref="especiePickerWrapRef" class="picker-input-wrap">
                            <n-input
                                ref="especieInputRef"
                                :value="especieSearch"
                                placeholder="Buscar por nome popular ou científico"
                                :disabled="creating"
                                @update:value="onEspecieSearchInput"
                                @focus="especieDropdownOpen = true"
                            />
                            <div v-if="especieDropdownVisivel" class="picker-dropdown">
                                <div v-if="especieSearchLoading" class="picker-empty">Buscando…</div>
                                <template v-else>
                                    <div
                                        v-for="e in especieResults"
                                        :key="e.id"
                                        class="plantio-row plantio-row-clickable"
                                        style="padding: 8px 10px;"
                                        @click="selectEspecie(e)"
                                    >
                                        <div class="plantio-row-body">
                                            <div style="font-weight: 600;">{{ e.nomes_populares?.[0] ?? e.nome_cientifico ?? 'Sem nome' }}</div>
                                            <div style="font-size: 0.78rem; color: rgba(255,255,255,0.55);">
                                                <i>{{ e.nome_cientifico }}</i>
                                                <span v-if="e.familia"> · {{ e.familia }}</span>
                                            </div>
                                            <div v-if="e.planta_count > 0 || e.has_observations" style="font-size: 0.72rem; color: rgba(127,231,196,0.85); margin-top: 2px;">
                                                <span v-if="e.planta_count > 0">{{ e.planta_count }} {{ e.planta_count === 1 ? 'pessoa planta' : 'pessoas plantam' }}</span>
                                                <span v-if="e.has_observations">{{ e.planta_count > 0 ? ' · ' : '' }}com observações</span>
                                            </div>
                                        </div>
                                    </div>
                                    <div v-if="especieResults.length === 0 && especieSearch.trim().length >= 2" class="picker-empty">
                                        Nenhuma espécie encontrada.
                                    </div>
                                    <div v-if="gbifLoading" class="picker-empty">Buscando sugestões no GBIF…</div>
                                    <template v-else-if="gbifSuggestions.length > 0">
                                        <div class="picker-empty" style="border-top: 1px dashed rgba(255,255,255,0.1); color: rgba(127,231,196,0.85);">
                                            Sugestões do GBIF — confirme antes de cadastrar
                                        </div>
                                        <div
                                            v-for="(s, i) in gbifSuggestions"
                                            :key="'gbif-' + i"
                                            class="plantio-row plantio-row-clickable"
                                            style="padding: 8px 10px;"
                                            @click="selectGbifSuggestion(s)"
                                        >
                                            <div class="plantio-row-body">
                                                <div style="font-weight: 600;">{{ s.nome_popular ?? s.scientific_name }}</div>
                                                <div style="font-size: 0.78rem; color: rgba(255,255,255,0.55);">
                                                    <i>{{ s.scientific_name }}</i>
                                                    <span v-if="s.familia"> · {{ s.familia }}</span>
                                                </div>
                                            </div>
                                        </div>
                                    </template>
                                    <div
                                        class="plantio-row plantio-row-clickable picker-create-row"
                                        style="flex-direction: column; align-items: center; justify-content: center; gap: 3px; color: #7fe7c4; border-top: 1px dashed rgba(255,255,255,0.1); padding: 8px 0; margin-top: 6px;"
                                        @click="openNovaEspecieModal"
                                    >
                                        <n-icon :size="20" style="color: #7fe7c4;"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,13H13V19H11V13H5V11H11V5H13V11H19V13Z"/></svg></n-icon>
                                        <span style="font-size: 0.72rem;">cadastrar nova espécie</span>
                                    </div>
                                </template>
                            </div>
                        </div>
                    </div>

                    <!--
                      Variedade picker — same Cadastrar-Planta pattern as the
                      espécie picker above: chip when selected, otherwise a
                      search input with a custom dropdown that ends in a
                      "+ cadastrar nova variedade" row. Clicking that row
                      opens a dedicated modal (was an inline form taking up
                      the bottom half of the add-planta modal; the modal
                      keeps the form out of the way until the user actually
                      wants to register a new variety). No external lookup
                      (the equivalent of espécie's GBIF suggestions doesn't
                      apply to varieties).
                    -->
                    <div v-if="selectedEspecie" class="picker-block">
                        <label class="picker-label">Variedade (opcional)</label>
                        <div v-if="selectedVariedade" class="picker-chip">
                            <div class="picker-chip-body">
                                <div class="picker-chip-primary">
                                    {{ selectedVariedade.nome ?? 'Variedade sem nome' }}
                                    <span v-if="selectedVariedade.is_crioula" style="color: #7fe7c4; font-size: 0.72rem; margin-left: 6px;">crioula</span>
                                </div>
                            </div>
                            <n-button text :disabled="creating" @click="selectVariedade(null)" title="Remover variedade">
                                <template #icon><n-icon><svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,6.41L17.59,5L12,10.59L6.41,5L5,6.41L10.59,12L5,17.59L6.41,19L12,13.41L17.59,19L19,17.59L13.41,12L19,6.41Z"/></svg></n-icon></template>
                            </n-button>
                        </div>
                        <div v-else ref="variedadePickerWrapRef" class="picker-input-wrap">
                            <n-input
                                ref="variedadeInputRef"
                                :value="variedadeSearch"
                                placeholder="Buscar variedade existente"
                                :disabled="creating"
                                @update:value="onVariedadeSearchInput"
                                @focus="openVariedadeDropdown"
                            />
                            <div v-if="variedadeDropdownOpen" class="picker-dropdown">
                                <div v-if="variedadeSearchLoading" class="picker-empty">Buscando…</div>
                                <template v-else>
                                    <div
                                        v-for="v in variedadeResults"
                                        :key="v.id"
                                        class="plantio-row plantio-row-clickable"
                                        style="padding: 8px 10px;"
                                        @click="selectVariedade(v)"
                                    >
                                        <div class="plantio-row-body">
                                            <div style="font-weight: 600;">
                                                {{ v.nome ?? 'Variedade sem nome' }}
                                                <span v-if="v.is_crioula" style="color: #7fe7c4; font-size: 0.72rem; margin-left: 6px;">crioula</span>
                                            </div>
                                        </div>
                                    </div>
                                    <div v-if="variedadeResults.length === 0" class="picker-empty">
                                        Nenhuma variedade cadastrada para esta espécie.
                                    </div>
                                    <!-- + Cadastrar nova variedade — same visual treatment as the espécie picker's row above -->
                                    <div
                                        class="plantio-row plantio-row-clickable picker-create-row"
                                        style="flex-direction: column; align-items: center; justify-content: center; gap: 3px; color: #7fe7c4; border-top: 1px dashed rgba(255,255,255,0.1); padding: 8px 0; margin-top: 6px;"
                                        @click="openNovaVariedadeModal"
                                    >
                                        <n-icon :size="20" style="color: #7fe7c4;"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,13H13V19H11V13H5V11H11V5H13V11H19V13Z"/></svg></n-icon>
                                        <span style="font-size: 0.72rem;">cadastrar nova variedade</span>
                                    </div>
                                </template>
                            </div>
                        </div>
                    </div>

                    <ResponsavelSelect v-model="form.responsavel_pessoa_id" :disabled="creating" />
                    <n-input
                        v-model:value="form.nome"
                        placeholder="Apelido da sua planta (opcional, ex: Tomatinha do canto)"
                        :disabled="creating"
                        maxlength="255"
                        show-count
                    />
                    <n-input
                        v-model:value="form.descricao"
                        type="textarea"
                        placeholder="Descrição (opcional)"
                        :disabled="creating"
                        :autosize="{ minRows: 3, maxRows: 6 }"
                        maxlength="5000"
                        show-count
                    />

                    <n-space justify="space-around" class="modal-acoes">
                        <n-button :disabled="creating" @click="cancelCreate">Cancelar</n-button>
                        <n-button
                            type="primary"
                            :loading="creating"
                            :disabled="!canSubmit"
                            @click="handleCreate"
                        >
                            Cadastrar
                        </n-button>
                    </n-space>
                </n-space>
            </n-card>
        </n-modal>

        <!-- ── Compartilhar com grupo — escolha do grupo ─────────────────────
             "Compartilhar" MOVE a planta/produto (e o histórico) para a
             partição do grupo, mantendo quem cadastrou. Não é união de listas:
             o card some daqui e aparece na lente do grupo. Só grupos onde a
             pessoa tem `producao / gerenciar` são oferecidos. -->
        <n-modal
            v-model:show="showCompartilharModal"
            preset="card"
            title="Compartilhar com grupo"
            style="width: 92vw; max-width: 420px;"
        >
            <p class="compartilhar-explica">
                {{ compartilharAlvo?.tipo === 'planta' ? 'A planta' : 'O produto' }} passa para a produção do grupo,
                com o histórico (atividades, gastos e horas). Quem gerencia a produção do grupo poderá editar e
                registrar {{ compartilharAlvo?.tipo === 'planta' ? 'nela' : 'nele' }}. Você continua como quem
                cadastrou e pode devolver para a sua conta depois.
            </p>
            <n-spin v-if="gruposCarregando" />
            <n-empty
                v-else-if="gruposParaCompartilhar.length === 0"
                description="Você não gerencia a produção de nenhum grupo — peça ao grupo a permissão Produção · gerenciar"
            />
            <n-space v-else vertical size="small">
                <n-button
                    v-for="g in gruposParaCompartilhar"
                    :key="g.id"
                    block
                    :loading="movendoId === compartilharAlvo?.item.id && grupoEscolhidoId === g.id"
                    :disabled="!!movendoId"
                    @click="compartilharCom(g)"
                >
                    {{ g.nome ?? 'Grupo' }}
                </n-button>
            </n-space>
        </n-modal>

        <!-- ── Cadastrar produto artesanal modal ─────────────────────────── -->
        <n-modal v-model:show="showProdutoCreate" :mask-closable="!produtoCreating">
            <n-card style="width: 92vw; max-width: 460px;" :bordered="false" size="huge" role="dialog" aria-modal="true">
                <!-- Título no desenho dos botões do menu inferior: ícone grande
                     em cima, dizeres menores embaixo; ✕ no canto superior direito. -->
                <template #header>
                    <div class="modal-titulo-menu">
                        <n-icon :size="34"><span class="produto-artesanal-icon" /></n-icon>
                        <span class="modal-titulo-menu-texto">+ produto</span>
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
                    <div style="display: flex; justify-content: center;">
                        <label class="foto-add-atividade">
                            <input type="file" accept="image/*" multiple hidden :disabled="produtoCreating" @change="onProdutoFileSelected" />
                            <span>+ foto</span>
                        </label>
                    </div>

                    <ResponsavelSelect v-model="produtoForm.responsavel_pessoa_id" :disabled="produtoCreating" />
                    <n-input
                        v-model:value="produtoForm.nome"
                        placeholder="Nome do produto (ex: Geleia de pitanga)"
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

        <!-- ── New species modal ─────────────────────────────────────────── -->
        <n-modal v-model:show="showNovaEspecieModal" :mask-closable="!novaEspecieCreating">
            <n-card style="width: 460px" title="Cadastrar nova espécie" :bordered="false" size="huge" role="dialog" aria-modal="true">
                <n-space vertical size="medium">
                    <div class="plantios-list-header">
                        <span style="display: flex; align-items: center; gap: 6px;">
                            <svg viewBox="0 0 24 24" style="width: 18px; height: 18px;"><path fill="currentColor" d="M13,9H18.5L13,3.5V9M6,2H14L20,8V20A2,2 0 0,1 18,22H6C4.89,22 4,21.1 4,20V4C4,2.89 4.89,2 6,2M15,18V16H6V18H15M18,14V12H6V14H18Z"/></svg>
                            Você está contribuindo com o banco compartilhado
                        </span>
                    </div>
                    <div style="font-size: 0.78rem; color: rgba(255,255,255,0.65); line-height: 1.4;">
                        Verifique se a espécie já existe antes de cadastrar. Dados incorretos afetam outros usuários.
                    </div>

                    <div>
                        <label class="picker-label">Nome popular *</label>
                        <n-input
                            v-model:value="novaEspecieForm.nome_popular"
                            placeholder="ex: Tomate, Alface, Mandioca"
                            :disabled="novaEspecieCreating"
                            maxlength="255"
                        />
                    </div>
                    <div>
                        <label class="picker-label">Nome científico *</label>
                        <n-input
                            v-model:value="novaEspecieForm.nome_cientifico"
                            placeholder="Gênero espécie (ex: Solanum lycopersicum)"
                            :disabled="novaEspecieCreating"
                            maxlength="255"
                        />
                    </div>
                    <div>
                        <label class="picker-label">Família (opcional)</label>
                        <n-input
                            v-model:value="novaEspecieForm.familia"
                            placeholder="ex: Solanaceae"
                            :disabled="novaEspecieCreating"
                            maxlength="100"
                        />
                    </div>
                    <div>
                        <label class="picker-label">Gênero (opcional)</label>
                        <n-input
                            v-model:value="novaEspecieForm.genero"
                            placeholder="ex: Solanum"
                            :disabled="novaEspecieCreating"
                            maxlength="100"
                        />
                    </div>

                    <n-space justify="space-around" class="modal-acoes">
                        <n-button :disabled="novaEspecieCreating" @click="cancelNovaEspecie">Cancelar</n-button>
                        <n-button
                            type="primary"
                            :loading="novaEspecieCreating"
                            :disabled="novaEspecieForm.nome_cientifico.trim().length < 3 || novaEspecieForm.nome_popular.trim().length < 2"
                            @click="handleCreateEspecie"
                        >
                            Cadastrar e usar
                        </n-button>
                    </n-space>
                </n-space>
            </n-card>
        </n-modal>

        <!-- ── Cadastrar nova variedade (add-planta context) ─────────────── -->
        <!--
          Sibling of the "nova espécie" modal above — opened from the
          variedade picker's "+ cadastrar nova variedade" row. The variety
          is created against the currently-selected `selectedEspecie` and
          gets selected immediately on success (see `handleCreateVariedade`).
        -->
        <n-modal v-model:show="showNovaVariedadeModal" :mask-closable="!novaVariedadeCreating">
            <n-card style="width: 420px" title="Cadastrar nova variedade" :bordered="false" size="huge" role="dialog" aria-modal="true">
                <n-space vertical size="medium">
                    <div style="font-size: 0.78rem; color: rgba(255,255,255,0.65); line-height: 1.4;">
                        A variedade ficará vinculada à espécie selecionada acima.
                    </div>

                    <div>
                        <label class="picker-label">Nome da variedade *</label>
                        <n-input
                            v-model:value="novaVariedadeForm.nome"
                            placeholder="ex: Cereja, Italiano, Roxa"
                            :disabled="novaVariedadeCreating"
                            maxlength="255"
                        />
                    </div>
                    <div>
                        <n-checkbox
                            v-model:checked="novaVariedadeForm.is_crioula"
                            :disabled="novaVariedadeCreating"
                        >
                            Variedade crioula
                            <span style="color: rgba(255,255,255,0.5); font-size: 0.78rem; margin-left: 6px;">
                                (selecionada e mantida por comunidades, adaptada localmente)
                            </span>
                        </n-checkbox>
                    </div>

                    <n-space justify="space-around" class="modal-acoes">
                        <n-button :disabled="novaVariedadeCreating" @click="cancelNovaVariedade">Cancelar</n-button>
                        <n-button
                            type="primary"
                            :loading="novaVariedadeCreating"
                            :disabled="novaVariedadeForm.nome.trim().length < 1"
                            @click="handleCreateVariedade"
                        >
                            Cadastrar e usar
                        </n-button>
                    </n-space>
                </n-space>
            </n-card>
        </n-modal>

        <!-- ── Cadastrar nova variedade (planta-card context) ────────────── -->
        <n-modal v-model:show="showPlantaNovaVariedadeModal" :mask-closable="!plantaNovaVariedadeCreating">
            <n-card style="width: 420px" title="Cadastrar nova variedade" :bordered="false" size="huge" role="dialog" aria-modal="true">
                <n-space vertical size="medium">
                    <div style="font-size: 0.78rem; color: rgba(255,255,255,0.65); line-height: 1.4;">
                        A variedade será vinculada à espécie desta planta e selecionada automaticamente.
                    </div>

                    <div>
                        <label class="picker-label">Nome da variedade *</label>
                        <n-input
                            v-model:value="plantaNovaVariedadeForm.nome"
                            placeholder="ex: Cereja, Italiano, Roxa"
                            :disabled="plantaNovaVariedadeCreating"
                            maxlength="255"
                        />
                    </div>
                    <div>
                        <n-checkbox
                            v-model:checked="plantaNovaVariedadeForm.is_crioula"
                            :disabled="plantaNovaVariedadeCreating"
                        >
                            Variedade crioula
                            <span style="color: rgba(255,255,255,0.5); font-size: 0.78rem; margin-left: 6px;">
                                (selecionada e mantida por comunidades, adaptada localmente)
                            </span>
                        </n-checkbox>
                    </div>

                    <n-space justify="space-around" class="modal-acoes">
                        <n-button :disabled="plantaNovaVariedadeCreating" @click="cancelPlantaNovaVariedade">Cancelar</n-button>
                        <n-button
                            type="primary"
                            :loading="plantaNovaVariedadeCreating"
                            :disabled="plantaNovaVariedadeForm.nome.trim().length < 1"
                            @click="handleCreatePlantaVariedade"
                        >
                            Cadastrar e usar
                        </n-button>
                    </n-space>
                </n-space>
            </n-card>
        </n-modal>


        <!-- Global bottom action bar. Creation needs `plantas / gerenciar`
             under a grupo lens (personal context: always) — same gate as every
             edit control on this screen (`podeEditar`). -->
        <Teleport v-if="podeEditar" to="#app-bottom-slot">
        <div class="bottom-action-bar">
            <button class="bottom-action-btn" @click="openProdutoCreateModal">
                <n-icon :size="20">
                    <span class="produto-artesanal-icon" />
                </n-icon>
                <span>+ produto</span>
            </button>
            <button class="bottom-action-btn" @click="openCreateModal">
                <n-icon :size="20">
                    <span class="planta-solo-icon" />
                </n-icon>
                <span>+ espécie cultivada</span>
            </button>
        </div>
        </Teleport>
        </template>
    </n-dialog-provider>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount, watch, nextTick, h } from 'vue'
import { grupoContexto } from '../stores/GrupoContexto'

/**
 * Every mutation control on this screen (cadastrar, editar nome/descrição/
 * variedade, fotos, excluir/restaurar, + atividade (plantio/colheita/fabricação),
 * comentários) renders against this: always in the personal context, and
 * `plantas / gerenciar` under a grupo lens. A `plantas / visualizar` member
 * reads Nossa Produção without a single button that would 403.
 */
const podeEditar = computed(() => podeGerenciar('producao'))
/** Under a grupo lens without any `plantas` grant: the list is a 403, not "empty". */
const semAcessoPlantas = computed(() => !!grupoContexto.value && permissoesProntas.value && !podeVer('producao'))
import { acessoDe, podeGerenciar, podeVer, permissoesProntas } from '../stores/GrupoPermissoes'
import GrupoAcessoPainel from '../components/GrupoAcessoPainel.vue'
import AcessoTag from '../components/AcessoTag.vue'
import TituloSticky from '../components/TituloSticky.vue'
import { useBackButtonClose, topoPilhaBackClose } from '../utils/backButtonClose'
import { persistRef } from '../utils/persistState'
import { useRouter, useRoute } from 'vue-router'
import { useDialog, useMessage, type InputInst } from 'naive-ui'
import { api, getDeviceInfo } from '../utils/api'
import { comprimirParaUpload } from '../utils/imageCompression'
import { useAuthStore } from '../stores/AuthStore'
import ENDERECO_DE_REDE_DA_API from '../environment/environment'
import UserChip from '../components/UserChip.vue'
import ResponsavelSelect from '../components/ResponsavelSelect.vue'
import { carregarPessoas } from '../stores/GrupoPessoas'
import AtividadeDetailView from '../components/AtividadeDetailView.vue'
import AtividadesLista from '../components/AtividadesLista.vue'
import InputHorasMinutos from '../components/InputHorasMinutos.vue'
import {
  type AtividadeTipo, type AtividadeResumo,
  TIPO_LABELS, TIPO_OPTIONS, TIPO_ICON_PATHS, SUBTIPO_SUGESTOES,
  atividadeRotulo, ordenarAtividades, fmtDataAtividade,
} from '../utils/atividade'
// EspecieProfile lives in its own file but is hosted as a sub-tab here so
// the two views share TopMenu's icons-row teleport slot. Vue Router reuses
// MinhasPlantas across both `/plantas` and `/perfil-especie/:especieId?`,
// so this child mounts/unmounts only when the user switches sub-tabs.
import EspecieProfile from './EspecieProfile.vue'
import GastosSection from '../components/GastosSection.vue'
import GastosResumo from '../components/GastosResumo.vue'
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
  url: string
  principal: boolean
  creator: { id: string; username_slug: string | null; nome: string | null } | null
}

interface PlantaListItem {
  id: string
  /** Lente: null = pessoal; id do grupo quando é (ou foi compartilhada com) o grupo. */
  grupo_id: string | null
  /** Quem cadastrou — preservado ao compartilhar; só essa pessoa move a planta entre lentes. */
  created_by: string
  nome: string | null
  /** Whoever set the current popular name (most-recent planta_nomes row). */
  nome_creator: { id: string; username_slug: string | null; nome: string | null } | null
  descricao: string | null
  imagem_url: string | null
  imagem_urls: string[]
  imagens: PlantaImagemItem[]
  especie_id: string
  especie: { id: string; nome_cientifico: string | null; variedade: string | null; genero: string | null; familia: string | null } | null
  visibility: Visibility
  /** @deprecated derived from visibility — kept for back-compat in some helpers */
  public: boolean
  denounced: boolean
  created_at: string
  /** Plant owner — used to attribute scientific-name (Especie has no creator). */
  creator: { id: string; username_slug: string | null; nome: string | null } | null
  /** Whoever last changed visibility — falls back to plant creator on the backend. */
  visibility_creator: { id: string; username_slug: string | null; nome: string | null } | null
  responsavel?: { id: string; nome: string; sem_conta: boolean; removida?: boolean } | null
  responsavel_pessoa_id?: string | null
  /**
   * False when other users have contributed to this plant's data — in that case
   * sharing it publicly would expose third-party data without consent (LGPD /
   * Marco Civil), so the visibility dropdown locks to `private`.
   */
  can_share: boolean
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
  visibility: Visibility
  /** @deprecated derived from visibility — kept for back-compat in some helpers */
  public: boolean
  denounced: boolean
  created_at: string
  /** Product owner. */
  creator: { id: string; username_slug: string | null; nome: string | null } | null
  /** Whoever last changed visibility — falls back to product creator on the backend. */
  visibility_creator: { id: string; username_slug: string | null; nome: string | null } | null
  responsavel?: { id: string; nome: string; sem_conta: boolean; removida?: boolean } | null
  responsavel_pessoa_id?: string | null
  /** Locks visibility to `private` when other users have contributed (LGPD). */
  can_share: boolean
}

const VIS_LABELS: Record<Visibility, string> = {
  private: 'Privada',
  public:  'Pública',
}

const VIS_DESCRIPTIONS: Record<Visibility, string> = {
  private: 'Apenas você (e o grupo, sob a lente) vê esta planta.',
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
const activeSubTab = computed<'plantas' | 'gastos' | 'repasses' | 'perfil-especie' | 'zarc'>(() =>
    route.name === 'perfil-especie' ? 'perfil-especie'
        : route.name === 'zarc' ? 'zarc'
        : route.name === 'gastos' ? 'gastos'
        : route.name === 'repasses' ? 'repasses'
        : 'plantas',
)
function onSubTabChange(name: string | number) {
    const target = String(name) as 'plantas' | 'gastos' | 'repasses' | 'perfil-especie' | 'zarc'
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
// aba que não existe. (Nossa Produção sem grant NÃO redireciona mais: a porta
// fica visível e se explica — estado vazio + "Pedir acesso".)
watch([mostrarRepasses, activeSubTab], () => {
    if (activeSubTab.value === 'repasses' && !mostrarRepasses.value) {
        router.replace({ name: 'plantas' })
    }
}, { immediate: true })
// Sideways swipe between the sub-tabs — same gesture Mercado uses for
// Comprar/Vender, just route-driven here. Capture-phase listener so it
// pre-empts TopMenu's bubble-phase route swipe. Order MUST mirror the strip
// above, so `gastos` sits second and `repasses` (when shown) sits third.
// Swiping past either end is declined and propagates to TopMenu, which steps
// to the neighbouring top-level tab.
useSubTabSwipe({
    subViews: () => (mostrarRepasses.value
        ? ['plantas', 'gastos', 'repasses', 'perfil-especie', 'zarc']
        : ['plantas', 'gastos', 'perfil-especie', 'zarc']),
    current: () => activeSubTab.value,
    onChange: (next) => router.push({ name: next }),
})
const authStore = useAuthStore()

// Track viewport width so the detail modals can drop n-card's huge default
// padding on mobile only — Naive UI sets that padding via CSS vars + inline
// styles that scoped CSS (even with !important) cannot reliably override.
const isMobileViewport = ref(typeof window !== 'undefined' && window.innerWidth <= 640)
function handleMobileViewportResize() {
    isMobileViewport.value = window.innerWidth <= 640
}
onMounted(() => window.addEventListener('resize', handleMobileViewportResize))
onBeforeUnmount(() => window.removeEventListener('resize', handleMobileViewportResize))

// Close the planta-card variedade dropdown when the user clicks outside of
// the input wrapper that opened it. Other elements (Cadastrar Planta picker)
// manage their own state inside the modal.
function onPlantaVariedadePickerOutside(e: MouseEvent) {
  const id = editVariedadePlantaId.value
  if (!id || !plantaVariedadeDropdownOpen.value) return
  const wrap = plantaVariedadeWrapRefs.value[id]
  if (wrap && !wrap.contains(e.target as Node)) {
    plantaVariedadeDropdownOpen.value = false
  }
}
onMounted(() => document.addEventListener('mousedown', onPlantaVariedadePickerOutside))
onBeforeUnmount(() => document.removeEventListener('mousedown', onPlantaVariedadePickerOutside))

// Map the system / browser back button to "close the open detail modal"
// instead of leaving the page. We push one history entry per modal open and
// consume it on UI close; popstate from the back button just hides the modal.
let closingDetailModalViaBack = false
// The refs THIS chain owns (also registered with useBackButtonClose): when the
// shared stack's top is one of these, the chain acts; anything else on top —
// including refs registered by child components — gets the press instead.
// Populated after the refs are declared (function hoisting keeps this legal).
const CHAIN_REFS: import('vue').Ref<boolean>[] = []
// Set before a programmatic history.back() that must consume its history entry
// WITHOUT cascade-closing the modal underneath — e.g. creating a species closes
// the nova-espécie modal but keeps "Cadastrar planta" open.
let suppressPopstateClose = false
function handleDetailModalPopstate(e: PopStateEvent) {
    if (suppressPopstateClose) {
        suppressPopstateClose = false
        // Este popstate é o history.back() programático de "espécie criada":
        // consome a entrada da nova-espécie e NADA mais. Sem esta marca, o
        // handler de useBackButtonClose (registrado depois deste, no mesmo
        // componente) via "Cadastrar planta" no topo da pilha e o fechava —
        // no celular a pessoa cadastrava a espécie e o modal da planta sumia
        // sem o cadastro acontecer (seis espécies criadas, planta nenhuma).
        ;(e as PopStateEvent & { __backCloseHandled?: boolean }).__backCloseHandled = true
        return
    }
    // A stack-tracked overlay (anotação/gasto modals, the photo lightbox, the
    // YouTube form, a pending photo selection) may sit ABOVE this chain's
    // modals. Yield the press to useBackButtonClose in that case — otherwise
    // both handlers fire on the same popstate and one Back closes two layers
    // (the reported "+ anotação fecha junto com o card" bug).
    const topo = topoPilhaBackClose()
    if (topo && !CHAIN_REFS.includes(topo)) return
    // Close the topmost open modal first — create modals sit on top of detail modals.
    if (showNovaEspecieModal.value) {
        closingDetailModalViaBack = true
        showNovaEspecieModal.value = false
    } else if (showCreate.value) {
        closingDetailModalViaBack = true
        showCreate.value = false
    } else if (showProdutoCreate.value) {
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

const plantas        = ref<PlantaListItem[]>([])
const loading        = ref(true)
// Soft-delete + recovery of plant cards.
const plantaDeletingId    = ref<string | null>(null)
const deletedPlantas      = ref<PlantaListItem[]>([])
const deletedModalVisible = ref(false)
const deletedLoading      = ref(false)
const plantaRestoringId   = ref<string | null>(null)
const deletedProdutos     = ref<ProdutoArtesanalListItem[]>([])
const produtoRestoringId  = ref<string | null>(null)
const showCreate     = ref(false)
const creating       = ref(false)
const publicSavingId = ref<string | null>(null)

// ── Inline name + scientific-name editing on plant cards ────────────────────
const editingNomeForId        = ref<string | null>(null)
const nomeEditInput           = ref('')
const savingNomeId            = ref<string | null>(null)

const editingCientificoForId  = ref<string | null>(null)
const cientificoEditInput     = ref('')

const editingVariedadeForId   = ref<string | null>(null)
const variedadeEditInput      = ref('')

// ── Planta-card variedade picker (dropdown + "+ cadastrar nova") ──────────
// One picker state for the whole list — only one plant's variedade picker is
// open at a time. Mirrors the Cadastrar-Planta flow but operates directly on
// an existing plant row.
const editVariedadePlantaId       = ref<string | null>(null)
const editVariedadeEspecieId      = ref<string | null>(null)
const plantaVariedadeSearch       = ref('')
const plantaVariedadeResults      = ref<VariedadeOption[]>([])
const plantaVariedadeLoading      = ref(false)
const plantaVariedadeDropdownOpen = ref(false)
const plantaVariedadeSaving       = ref(false)
let plantaVariedadeSearchTimer: ReturnType<typeof setTimeout> | null = null
// Per-card wrap refs so the global mousedown listener can decide whether the
// click landed inside the active picker (and therefore shouldn't close it).
const plantaVariedadeWrapRefs = ref<Record<string, HTMLElement | null>>({})

// "+ cadastrar nova variedade" from the planta-card dropdown opens a small
// dedicated modal that, after creating the variedade, also writes it onto
// the originating plant's especie.
const showPlantaNovaVariedadeModal = ref(false)
const plantaNovaVariedadeCreating  = ref(false)
const plantaNovaVariedadeForm      = ref({ nome: '', is_crioula: false })

const editingDescricaoForId   = ref<string | null>(null)
const descricaoEditInput      = ref('')
const savingDescricaoId       = ref<string | null>(null)

// ── Photo add / delete on plant cards ──────────────────────────────────────
const plantaPhotoInputRefs    = ref<Record<string, HTMLInputElement | null>>({})
const plantaPhotoUploadingId  = ref<string | null>(null)
const plantaImagemDeletingId  = ref<string | null>(null)

function setPlantaPhotoInputRef(plantaId: string, el: HTMLInputElement | null) {
  if (el) plantaPhotoInputRefs.value[plantaId] = el
  else    delete plantaPhotoInputRefs.value[plantaId]
}
const searchQuery    = ref('')

// Lente do grupo: filtro por quem cadastrou (created_by). Só faz sentido lá —
// na lente pessoal tudo é da própria pessoa.
const autorFiltro = ref<string | null>(null)
const autoresOptions = computed(() => {
  const m = new Map<string, string>()
  for (const x of [...plantas.value, ...produtos.value]) {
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
  for (const x of [...plantas.value, ...produtos.value]) {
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

// ── Trocar "de quem é" num card (planta / produto artesanal) ──
const showTrocarResp = ref(false)
const trocarResp = ref<{ kind: 'planta' | 'produto_artesanal'; id: string; value: string | null; salvando: boolean }>({ kind: 'planta', id: '', value: null, salvando: false })
function abrirTrocarResponsavel(kind: 'planta' | 'produto_artesanal', id: string, atual: string | null) {
  trocarResp.value = { kind, id, value: atual, salvando: false }
  void carregarPessoas()
  showTrocarResp.value = true
}
async function salvarTrocarResponsavel() {
  const t = trocarResp.value
  t.salvando = true
  try {
    const seg = t.kind === 'planta' ? 'plantas' : 'produtos-artesanais'
    const res = await api.put(`/auth/${seg}/${t.id}/responsavel`, { responsavel_pessoa_id: t.value })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(data?.error ?? 'Não foi possível trocar'); return }
    const alvo = t.kind === 'planta'
      ? plantas.value.find((p) => p.id === t.id)
      : produtos.value.find((p) => p.id === t.id)
    if (alvo) { alvo.responsavel = data.responsavel ?? null; alvo.responsavel_pessoa_id = data.responsavel?.id ?? null }
    showTrocarResp.value = false
    message.success('Responsável atualizado')
  } catch { message.error('Erro de conexão') }
  finally { t.salvando = false }
}

const filteredPlantas = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  const base = plantas.value.filter(passaAutor).filter(passaResponsavel).filter((p) => passaPeriodo(p.id))
  if (!q) return base
  return base.filter((p) => {
    const popular     = (p.nome ?? '').toLowerCase()
    const cientifico  = (p.especie?.nome_cientifico ?? '').toLowerCase()
    return popular.includes(q) || cientifico.includes(q)
  })
})
const filteredProdutos = computed(() => produtos.value.filter(passaAutor).filter(passaResponsavel).filter((pr) => passaPeriodo(pr.id)))
const form        = ref<{ nome: string; descricao: string; responsavel_pessoa_id: string | null }>({ nome: '', descricao: '', responsavel_pessoa_id: null })

// File state for the optional initial photos (multi).
const files        = ref<File[]>([])
const filePreviews = ref<string[]>([])

// ── Species / variety picker state ─────────────────────────────────────────
// The user must explicitly pick (or create) an Especie before submitting.
// Variedade is optional and only relevant once Especie is selected.
interface EspecieOption {
  id: string
  nome_cientifico: string | null
  familia: string | null
  genero: string | null
  nomes_populares: string[]
  planta_count: number
  has_observations: boolean
}
interface VariedadeOption {
  id: string
  nome: string | null
  is_crioula: boolean
}
// A "did you mean" suggestion from GBIF, shown when the local catalog has no match.
interface GbifSuggestion {
  scientific_name: string
  nome_popular: string | null
  familia: string | null
  genero: string | null
}

const selectedEspecie   = ref<EspecieOption | null>(null)
const selectedVariedade = ref<VariedadeOption | null>(null)

const especieSearch     = ref('')
const especieResults    = ref<EspecieOption[]>([])
const especieSearchLoading = ref(false)
const especieDropdownOpen  = ref(false)
const gbifSuggestions   = ref<GbifSuggestion[]>([])
const gbifLoading       = ref(false)
let   especieSearchTimer: ReturnType<typeof setTimeout> | null = null

// O dropdown de espécie só EXISTE com 2+ caracteres digitados ou resultados —
// esta ponte espelha a visibilidade REAL para o v-if e para a pilha do Voltar
// (registrar o ref cru consumiria um Voltar com a lista invisível). Fechar pela
// ponte (Voltar) fecha o ref cru, como o clique fora.
const especieDropdownVisivel = computed({
  get: () => especieDropdownOpen.value && (especieSearch.value.trim().length >= 2 || especieResults.value.length > 0),
  set: (v: boolean) => { if (!v) especieDropdownOpen.value = false },
})
useBackButtonClose(especieDropdownVisivel)
const especieInputRef = ref<InputInst | null>(null)
// Fechado de fato (Voltar, clique fora, seleção) → desfoca o input, senão o
// teclado segue aberto. O watch olha o ref CRU: a invisibilidade momentânea
// enquanto se digita (< 2 caracteres) não pode roubar o foco no meio do texto.
watch(especieDropdownOpen, (aberto) => { if (!aberto) especieInputRef.value?.blur() })
// Clique/toque fora do campo fecha — mesmo desenho do picker de variedade.
const especiePickerWrapRef = ref<HTMLElement | null>(null)
function onEspeciePickerOutside(e: MouseEvent) {
  if (!especieDropdownVisivel.value) return
  const wrap = especiePickerWrapRef.value
  if (wrap && !wrap.contains(e.target as Node)) especieDropdownOpen.value = false
}
onMounted(() => document.addEventListener('mousedown', onEspeciePickerOutside))
onBeforeUnmount(() => document.removeEventListener('mousedown', onEspeciePickerOutside))

const variedadeSearch   = ref('')
const variedadeResults  = ref<VariedadeOption[]>([])
const variedadeSearchLoading = ref(false)
const variedadeDropdownOpen  = ref(false)
const variedadeInputRef = ref<InputInst | null>(null)
// Fechou o dropdown (Voltar, seleção, "+ cadastrar nova") → desfoca o input
// junto: senão o campo continua selecionado com o teclado aberto e, já focado,
// um novo toque nele não dispara o @focus que reabre a lista.
watch(variedadeDropdownOpen, (aberto) => { if (!aberto) variedadeInputRef.value?.blur() })
// Clique/toque fora do campo também fecha o dropdown — mousedown, como o
// picker de variedade dos cards (onPlantaVariedadePickerOutside). O wrap
// contém input E lista, então clicar numa opção não fecha antes do select.
const variedadePickerWrapRef = ref<HTMLElement | null>(null)
function onVariedadePickerOutside(e: MouseEvent) {
  if (!variedadeDropdownOpen.value) return
  const wrap = variedadePickerWrapRef.value
  if (wrap && !wrap.contains(e.target as Node)) variedadeDropdownOpen.value = false
}
onMounted(() => document.addEventListener('mousedown', onVariedadePickerOutside))
onBeforeUnmount(() => document.removeEventListener('mousedown', onVariedadePickerOutside))
let   variedadeSearchTimer: ReturnType<typeof setTimeout> | null = null

// New-species modal state
const showNovaEspecieModal = ref(false)
const novaEspecieCreating  = ref(false)
const novaEspecieForm      = ref({ nome_cientifico: '', nome_popular: '', familia: '', genero: '' })

// New-variety form, opened from the "+ cadastrar nova variedade" row at the
// bottom of the variedade picker's dropdown (mirrors the nova-espécie flow
// above). `showNovaVariedadeModal` gates the modal; `handleCreateVariedade`
// flips it back to false on success.
const showNovaVariedadeModal = ref(false)
const novaVariedadeCreating  = ref(false)
const novaVariedadeForm      = ref({ nome: '', is_crioula: false })

// A selected species is enough to proceed — the nickname is optional and
// defaults to the species name on submit (see handleCreate). When the user
// does type a nickname, keep the ≥2-char rule the backend enforces.
const canSubmit = computed(() => {
  if (!selectedEspecie.value) return false
  const nome = form.value.nome.trim()
  return nome.length === 0 || nome.length >= 2
})

async function loadPlantas() {
  loading.value = true
  try {
    const res = await api.get('/auth/plantas')
    if (!res.ok) {
      // A 403 under the lens is "no grant on this grupo", which the empty
      // state already explains — a red toast on top would read as a bug.
      if (res.status !== 403) message.error('Erro ao carregar plantas')
      plantas.value = []
      return
    }
    plantas.value = await res.json()
    // As atividades de cada planta vêm de um endpoint próprio — em paralelo
    // depois da lista.
    loadAtividadesForAllPlantas()
    // Handmade products live alongside the plantas list — load them (and each
    // product's atividades) on the same pass so both lists populate together.
    loadProdutos()
    // For plants with external contributors, peek for an open visibility
    // proposal so the card can render the voting panel right away.
    for (const p of plantas.value) {
      if (!p.can_share) loadVisibilityProposal(p.id)
    }
  } catch {
    message.error('Erro de conexão')
  } finally {
    loading.value = false
  }
}

async function onFileSelected(e: Event) {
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
      files.value.push(compressed)
      filePreviews.value.push(URL.createObjectURL(compressed))
    } catch { message.error(`Erro ao processar "${arquivo.name}"`) }
  }
}

function removeFileAt(idx: number) {
  const url = filePreviews.value[idx]
  if (url) URL.revokeObjectURL(url)
  files.value.splice(idx, 1)
  filePreviews.value.splice(idx, 1)
}

function clearFile() {
  for (const url of filePreviews.value) URL.revokeObjectURL(url)
  files.value = []
  filePreviews.value = []
}

function openCreateModal() {
  closingDetailModalViaBack = false
  form.value = { nome: '', descricao: '', responsavel_pessoa_id: null }
  selectedEspecie.value = null
  selectedVariedade.value = null
  especieSearch.value = ''
  variedadeSearch.value = ''
  especieResults.value = []
  variedadeResults.value = []
  gbifSuggestions.value = []
  especieDropdownOpen.value = false
  variedadeDropdownOpen.value = false
  novaVariedadeForm.value = { nome: '', is_crioula: false }
  clearFile()
  showCreate.value = true
  history.pushState({ ...history.state, modal: 'create' }, '')
}

function cancelCreate() {
  showCreate.value = false
  form.value = { nome: '', descricao: '', responsavel_pessoa_id: null }
  selectedEspecie.value = null
  selectedVariedade.value = null
  especieSearch.value = ''
  variedadeSearch.value = ''
  clearFile()
  if (closingDetailModalViaBack) closingDetailModalViaBack = false
  else history.back()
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

/** Upload all selected photos. Returns the array of imagem_ids so they can be
 *  attached atomically when creating the parent record. */
async function uploadInitialImages(): Promise<string[]> {
  return uploadImagensParalelo(files.value)
}

async function handleCreate() {
  if (!selectedEspecie.value) {
    message.warning('Selecione uma espécie antes de cadastrar')
    return
  }
  creating.value = true
  try {
    let imagemIds: string[] = []
    try {
      imagemIds = await uploadInitialImages()
    } catch (err) {
      message.error((err as Error).message ?? 'Erro ao enviar fotos')
      return
    }

    // The backend requires a nome (≥2 chars). When the user left the nickname
    // blank, fall back to the species' popular name (then scientific name) so a
    // plant can be added with just a species selected.
    const nome = form.value.nome.trim()
      || selectedEspecie.value.nomes_populares?.[0]
      || selectedEspecie.value.nome_cientifico
      || 'Minha planta'
    const body: Record<string, unknown> = {
      nome,
      especie_id: selectedEspecie.value.id,
    }
    if (selectedVariedade.value) body.variedade_id = selectedVariedade.value.id
    if (form.value.descricao.trim()) body.descricao = form.value.descricao.trim()
    if (imagemIds.length > 0) body.imagem_ids = imagemIds
    // D42: "de quem é" — só sob a lente (o servidor recusa fora dela).
    if (grupoContexto.value && form.value.responsavel_pessoa_id) body.responsavel_pessoa_id = form.value.responsavel_pessoa_id

    const res = await api.post('/auth/plantas', body)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(data?.error ?? data?.details?.[0] ?? 'Erro ao cadastrar planta')
      return
    }
    message.success('Planta cadastrada!')
    cancelCreate()
    // O card novo entra na hora (a resposta do POST já é a planta pronta) e a
    // lista é recarregada por trás; depois a tela rola até ele com um
    // destaque breve — sem isso ele nascia fora da tela, no topo da seção,
    // e parecia que não tinha sido cadastrado.
    // O POST responde { message, planta } — é a planta que entra na lista.
    const nova = data?.planta ?? null
    if (nova?.id && !plantas.value.some((x) => x.id === nova.id)) plantas.value = [nova, ...plantas.value]
    await loadPlantas()
    await destacarCardNovo(`planta-card-${nova?.id ?? ''}`)
  } catch {
    message.error('Erro de conexão')
  } finally {
    creating.value = false
  }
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

// ── Species search / select / create ───────────────────────────────────────
function onEspecieSearchInput(value: string) {
  especieSearch.value = value
  especieDropdownOpen.value = true
  if (especieSearchTimer) clearTimeout(especieSearchTimer)
  especieSearchTimer = setTimeout(() => { runEspecieSearch(value) }, 250)
}

async function runEspecieSearch(q: string) {
  const term = q.trim()
  if (term.length < 2) {
    especieResults.value = []
    gbifSuggestions.value = []
    especieSearchLoading.value = false
    return
  }
  especieSearchLoading.value = true
  gbifSuggestions.value = []
  try {
    const res = await api.get(`/auth/especies/search?q=${encodeURIComponent(term)}`)
    if (res.ok) especieResults.value = await res.json()
    else especieResults.value = []
  } catch { especieResults.value = [] }
  finally { especieSearchLoading.value = false }
  // No match in our shared catalog → ask GBIF for "did you mean" suggestions.
  if (especieResults.value.length === 0 && term.length >= 3) {
    runGbifSearch(term)
  }
}

// GBIF (Global Biodiversity Information Facility) lookup — public, no API key.
// highertaxonKey=6 restricts results to kingdom Plantae.
async function runGbifSearch(term: string) {
  gbifLoading.value = true
  gbifSuggestions.value = []
  try {
    const url = `https://api.gbif.org/v1/species/search`
      + `?q=${encodeURIComponent(term)}&rank=SPECIES&highertaxonKey=6&limit=5`
    const res = await fetch(url)
    if (!res.ok) return
    const data = await res.json()
    const seen = new Set<string>()
    const out: GbifSuggestion[] = []
    for (const r of data.results ?? []) {
      const sci: string | undefined = r.canonicalName || r.species || r.scientificName
      if (!sci || seen.has(sci)) continue
      seen.add(sci)
      const ptName = (r.vernacularNames ?? []).find((v: any) =>
        ['por', 'pt', 'pt-br'].includes(String(v.language ?? '').toLowerCase()),
      )?.vernacularName ?? null
      out.push({
        scientific_name: sci,
        nome_popular: ptName,
        familia: r.family ?? null,
        genero: r.genus ?? null,
      })
      if (out.length >= 5) break
    }
    // Guard against a stale response landing after the user typed something else.
    if (especieSearch.value.trim() === term) gbifSuggestions.value = out
  } catch {
    // GBIF unreachable — the manual "cadastrar nova espécie" flow still works.
  } finally {
    gbifLoading.value = false
  }
}

// Picking a GBIF suggestion opens the "cadastrar nova espécie" modal pre-filled,
// so the user confirms and contributes the species to the shared catalog.
function selectGbifSuggestion(s: GbifSuggestion) {
  closingDetailModalViaBack = false
  novaEspecieForm.value = {
    nome_cientifico: s.scientific_name,
    nome_popular: s.nome_popular ?? especieSearch.value.trim(),
    familia: s.familia ?? '',
    genero: s.genero ?? '',
  }
  especieDropdownOpen.value = false
  gbifSuggestions.value = []
  showNovaEspecieModal.value = true
  history.pushState({ ...history.state, modal: 'nova-especie' }, '')
}

function selectEspecie(e: EspecieOption) {
  selectedEspecie.value = e
  selectedVariedade.value = null
  variedadeSearch.value = ''
  variedadeResults.value = []
  novaVariedadeForm.value = { nome: '', is_crioula: false }
  especieDropdownOpen.value = false
  especieSearch.value = ''
  gbifSuggestions.value = []
}

function clearSelectedEspecie() {
  selectedEspecie.value = null
  selectedVariedade.value = null
  variedadeSearch.value = ''
  variedadeResults.value = []
}

function openNovaEspecieModal() {
  closingDetailModalViaBack = false
  novaEspecieForm.value = {
    nome_cientifico: '',
    nome_popular: especieSearch.value.trim(),
    familia: '',
    genero: '',
  }
  especieDropdownOpen.value = false
  showNovaEspecieModal.value = true
  history.pushState({ ...history.state, modal: 'nova-especie' }, '')
}

function cancelNovaEspecie() {
  showNovaEspecieModal.value = false
  novaEspecieForm.value = { nome_cientifico: '', nome_popular: '', familia: '', genero: '' }
  if (closingDetailModalViaBack) closingDetailModalViaBack = false
  else history.back()
}

async function handleCreateEspecie() {
  const nc = novaEspecieForm.value.nome_cientifico.trim()
  const np = novaEspecieForm.value.nome_popular.trim()
  if (nc.length < 3 || np.length < 2) {
    message.warning('Preencha o nome científico e ao menos um nome popular')
    return
  }
  novaEspecieCreating.value = true
  try {
    const body: Record<string, unknown> = {
      nome_cientifico: nc,
      nome_popular: np,
    }
    const fam = novaEspecieForm.value.familia.trim()
    const gen = novaEspecieForm.value.genero.trim()
    if (fam) body.familia = fam
    if (gen) body.genero  = gen
    const res = await api.post('/auth/especies', body)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(data?.error ?? 'Erro ao cadastrar espécie')
      return
    }
    const created: EspecieOption = {
      id: data.id,
      nome_cientifico: nc,
      familia: fam || null,
      genero:  gen || null,
      nomes_populares: [np],
      planta_count: 0,
      has_observations: false,
    }
    selectEspecie(created)
    message.success('Espécie cadastrada — agora finalize o cadastro da planta')
    // Keep the "Cadastrar planta" modal open with the new espécie already
    // selected. Close only the nova-espécie modal and consume its history entry
    // without letting the popstate handler cascade-close "Cadastrar planta".
    showNovaEspecieModal.value = false
    novaEspecieForm.value = { nome_cientifico: '', nome_popular: '', familia: '', genero: '' }
    suppressPopstateClose = true
    history.back()
  } catch {
    message.error('Erro de conexão')
  } finally {
    novaEspecieCreating.value = false
  }
}

// ── Variety search / select / create ───────────────────────────────────────
function onVariedadeSearchInput(value: string) {
  variedadeSearch.value = value
  variedadeDropdownOpen.value = true
  if (variedadeSearchTimer) clearTimeout(variedadeSearchTimer)
  variedadeSearchTimer = setTimeout(() => { runVariedadeSearch(value) }, 250)
}

async function runVariedadeSearch(q: string) {
  const esp = selectedEspecie.value
  if (!esp) { variedadeResults.value = []; return }
  variedadeSearchLoading.value = true
  try {
    const url = `/auth/especies/${esp.id}/variedades${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`
    const res = await api.get(url)
    if (res.ok) variedadeResults.value = await res.json()
    else variedadeResults.value = []
  } catch { variedadeResults.value = [] }
  finally { variedadeSearchLoading.value = false }
}

function selectVariedade(v: VariedadeOption | null) {
  selectedVariedade.value = v
  variedadeDropdownOpen.value = false
  variedadeSearch.value = ''
}

function openVariedadeDropdown() {
  if (!selectedEspecie.value) return
  variedadeDropdownOpen.value = true
  if (variedadeResults.value.length === 0) runVariedadeSearch('')
}

function openNovaVariedadeModal() {
  if (!selectedEspecie.value) {
    message.warning('Selecione uma espécie antes de cadastrar uma variedade')
    return
  }
  // Pre-fill `nome` with whatever the user already typed into the variedade
  // search input — same affordance the espécie picker has (see
  // openNovaEspecieModal: it pre-fills `nome_popular` from `especieSearch`).
  // Reduces double-typing for the common case where the user searches a
  // variety, finds no matches, and clicks "+ cadastrar nova variedade" to
  // register the term they were already searching for.
  novaVariedadeForm.value = {
    nome: variedadeSearch.value.trim(),
    is_crioula: false,
  }
  variedadeDropdownOpen.value = false
  showNovaVariedadeModal.value = true
}

function cancelNovaVariedade() {
  if (novaVariedadeCreating.value) return
  showNovaVariedadeModal.value = false
  novaVariedadeForm.value = { nome: '', is_crioula: false }
}

async function handleCreateVariedade() {
  const esp = selectedEspecie.value
  if (!esp) return
  const nm = novaVariedadeForm.value.nome.trim()
  if (nm.length < 1) {
    message.warning('Informe o nome da variedade')
    return
  }
  novaVariedadeCreating.value = true
  try {
    const res = await api.post(`/auth/especies/${esp.id}/variedades`, {
      nome: nm,
      is_crioula: novaVariedadeForm.value.is_crioula,
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(data?.error ?? 'Erro ao cadastrar variedade')
      return
    }
    const created: VariedadeOption = {
      id: data.id,
      nome: nm,
      is_crioula: novaVariedadeForm.value.is_crioula,
    }
    selectVariedade(created)
    message.success('Variedade cadastrada e selecionada')
    // Close the modal + reset the form so the next "+ cadastrar nova
    // variedade" click starts clean.
    showNovaVariedadeModal.value = false
    novaVariedadeForm.value = { nome: '', is_crioula: false }
  } catch {
    message.error('Erro de conexão')
  } finally {
    novaVariedadeCreating.value = false
  }
}

// ── Atividades (plantio / colheita / fabricação) por planta e por produto ────
// Uma entidade só — `atividade` com `tipo` — listada por card. As chaves dos
// mapas são o id da planta ou do produto artesanal (UUIDs distintos).
type AtivPai = { kind: 'planta' | 'produto'; id: string; nome: string | null }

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
  return pai.kind === 'planta' ? `/auth/plantas/${pai.id}/atividades` : `/auth/produtos-artesanais/${pai.id}/atividades`
}
function paiPlanta(p: PlantaListItem): AtivPai { return { kind: 'planta', id: p.id, nome: p.nome } }
function paiProduto(pr: ProdutoArtesanalListItem): AtivPai { return { kind: 'produto', id: pr.id, nome: pr.nome } }

// Sequência por card: um load novo sempre dispara (antes, um load em voo
// fazia o seguinte ser DESCARTADO — cadastrar uma atividade logo depois de
// abrir o modal, que também carrega a lista, deixava a nova fora da tela até
// um F5). Só a resposta mais recente é aplicada, então dois em voo nunca
// trocam de ordem.
const atividadesSeq: Record<string, number> = {}
async function loadAtividadesDe(pai: AtivPai) {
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
  message.info('A última atividade fica fora do período filtrado — mostrando "Tudo" para o card aparecer')
}
async function loadAtividadesExcluidasDe(pai: AtivPai): Promise<boolean> {
  atividadesExcluidasLoading.value = [...atividadesExcluidasLoading.value, pai.id]
  try {
    const res = await api.get(`${ativBase(pai)}/deleted`)
    if (!res.ok) { message.error('Erro ao carregar atividades excluídas'); return false }
    atividadesExcluidasPor.value = { ...atividadesExcluidasPor.value, [pai.id]: ordenarAtividades(await res.json()) }
    return true
  } catch { message.error('Erro de conexão'); return false }
  finally { atividadesExcluidasLoading.value = atividadesExcluidasLoading.value.filter((id) => id !== pai.id) }
}
function loadAtividadesForAllPlantas() { return Promise.all(plantas.value.map((p) => loadAtividadesDe(paiPlanta(p)))) }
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
function paiDaAtividade(a: { id: string; planta_ou_semente_id?: string | null; produto_artesanal_id?: string | null }): AtivPai | null {
  if (a.planta_ou_semente_id) {
    const p = plantas.value.find((x) => x.id === a.planta_ou_semente_id)
    if (p) return paiPlanta(p)
  }
  if (a.produto_artesanal_id) {
    const pr = produtos.value.find((x) => x.id === a.produto_artesanal_id)
    if (pr) return paiProduto(pr)
  }
  for (const p of plantas.value) if ((atividadesPor.value[p.id] ?? []).some((x) => x.id === a.id)) return paiPlanta(p)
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
// Origem / derivada clicada dentro do detalhe: troca o conteúdo do mesmo modal.
function trocarAtividadeDetail(id: string) {
  atividadeDetailInicial.value = null
  atividadeDetailId.value = id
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

// ── + atividade (um modal, seletor de tipo) ──────────────────────────────────
interface AtivForm {
  tipo: AtividadeTipo; subtipo: string | null; data: number | null
  quantidade: string; unidadeId: string | null; lote: string; taxa: string
  descricao: string; origemId: string | null; horas: number | null
}
function ativFormVazio(tipo: AtividadeTipo = 'plantio'): AtivForm {
  return { tipo, subtipo: null, data: null, quantidade: '', unidadeId: null, lote: '', taxa: '', descricao: '', origemId: null, horas: null }
}
const showAtividadeCreate = ref(false)
const atividadeCreating   = ref(false)
const ativCreatePai       = ref<AtivPai | null>(null)
const ativForm            = ref<AtivForm>(ativFormVazio())
const ativFiles           = ref<File[]>([])
const ativFilePreviews    = ref<string[]>([])

const ativPaiNome   = computed(() => ativCreatePai.value?.nome ?? null)
const ativEhProduto = computed(() => ativCreatePai.value?.kind === 'produto')
const ativDataLabel = computed(() =>
  ativForm.value.tipo === 'plantio' ? 'do plantio' : ativForm.value.tipo === 'colheita' ? 'da colheita' : 'da fabricação')
/** Candidatas a origem: as atividades ativas do mesmo card. */
const ativOrigemOptions = computed(() => {
  const pai = ativCreatePai.value
  if (!pai) return []
  return (atividadesPor.value[pai.id] ?? []).map((a) => ({
    label: `${atividadeRotulo(a)} · ${fmtDataAtividade(a.data, 'sem data')}`, value: a.id,
  }))
})
const ativOrigemDica = computed(() =>
  ativForm.value.tipo === 'colheita' ? 'uma colheita costuma vir de um plantio'
  : ativForm.value.tipo === 'fabricacao' ? 'uma fabricação costuma vir de uma colheita'
  : 'de qual atividade esta vem')

// Produto artesanal só fabrica; a lente pode ter mudado o pai depois de aberto.
watch(ativEhProduto, (v) => { if (v) ativForm.value.tipo = 'fabricacao' })

function openAtividadeCreate(pai: AtivPai | null, origem: { id: string; tipo: AtividadeTipo } | null = null) {
  if (!pai) { message.warning('Não foi possível identificar a planta ou o produto desta atividade'); return }
  closingDetailModalViaBack = false
  ativCreatePai.value = pai
  // Tipo sugerido: produto → fabricação; derivada de plantio → colheita; de
  // colheita → fabricação; senão plantio.
  const tipo: AtividadeTipo = pai.kind === 'produto' ? 'fabricacao'
    : origem?.tipo === 'plantio' ? 'colheita'
    : origem?.tipo === 'colheita' ? 'fabricacao'
    : 'plantio'
  ativForm.value = ativFormVazio(tipo)
  ativForm.value.origemId = origem?.id ?? null
  clearAtivFiles()
  showAtividadeCreate.value = true
  history.pushState({ ...history.state, modal: 'atividade-create' }, '')
  if (unidades.value.length === 0) loadUnidades()
  loadAtividadesDe(pai) // opções de origem
}
function onAtividadeCreateAfterLeave() {
  ativCreatePai.value = null
  ativForm.value = ativFormVazio()
  clearAtivFiles()
  if (closingDetailModalViaBack) { closingDetailModalViaBack = false; return }
  // Aberto por cima do detalhe ("+ atividade derivada"): NÃO desfaz a entrada —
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
  const numero = (s: string) => s.trim().replace(',', '.')
  const q = numero(f.quantidade), t = numero(f.taxa)
  if (q && !/^\d+(\.\d+)?$/.test(q)) { message.warning('Quantidade deve ser um número (ex: 1.5)'); return }
  if (t && !/^\d+(\.\d+)?$/.test(t)) { message.warning('Taxa de germinação deve ser um número (ex: 95)'); return }
  atividadeCreating.value = true
  try {
    let imagemIds: string[] = []
    try { imagemIds = await uploadImagensParalelo(ativFiles.value) }
    catch (err) { message.error((err as Error).message ?? 'Erro ao enviar fotos'); return }

    const body: Record<string, unknown> = { tipo: f.tipo }
    if (pai.kind === 'planta') body.planta_ou_semente_id = pai.id
    else body.produto_artesanal_id = pai.id
    if (f.origemId) body.origem_id = f.origemId
    if (f.data) body.data = localISO(f.data)
    if (f.tipo === 'colheita') {
      if (q) body.quantidade = q
      if (f.unidadeId) body.unidade_id = f.unidadeId
    }
    if (f.tipo === 'fabricacao') {
      if (f.subtipo) body.subtipo = f.subtipo
      if (f.lote.trim()) body.lote = f.lote.trim()
      if (t && pai.kind === 'planta') body.taxa_germinacao = t
    }
    if (f.descricao.trim()) body.descricao = f.descricao.trim()
    if (f.horas && !grupoContexto.value) body.horas = f.horas
    if (imagemIds.length > 0) body.imagem_ids = imagemIds

    const res = await api.post('/auth/atividades', body)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(data?.error ?? data?.details?.[0] ?? 'Erro ao cadastrar atividade')
      return
    }
    message.success(`${TIPO_LABELS[f.tipo]} cadastrada!`)
    showAtividadeCreate.value = false
    await refreshAtividadesDe(pai)
    garantirCardVisivel(pai.id)
  } catch { message.error('Erro de conexão') }
  finally { atividadeCreating.value = false }
}
/** Open the crowdsourced botanical profile for a plant's species. */
function goToEspecieProfile(especieId: string | null | undefined) {
  if (!especieId) {
    message.warning('Esta planta ainda não está vinculada a uma espécie')
    return
  }
  router.push({ name: 'perfil-especie', params: { especieId } })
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

async function changeVisibility(p: PlantaListItem, next: Visibility) {
  if (publicSavingId.value) return
  if (next === p.visibility) return

  // Multi-contributor plants need a vote; route through the proposal flow.
  const sharingMore = p.visibility === 'private' && next === 'public'
  if (sharingMore && !p.can_share) {
    return openVisibilityProposal(p, next)
  }

  // Confirmation only when sharing more (private → friends, anything → super).
  // Going more private (super → friends, friends → private) is one-tap.
  if (sharingMore) {
    const ok = await new Promise<boolean>((resolve) => {
      dialog.warning({
        title:        `Mudar visibilidade para "${VIS_LABELS[next]}"?`,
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

  publicSavingId.value = p.id
  try {
    const res  = await api.put(`/auth/plantas/${p.id}/visibility`, { visibility: next })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(data?.error ?? 'Erro ao alterar visibilidade')
      return
    }
    p.visibility = data.visibility ?? next
    p.public     = p.visibility === 'public'
    message.success(`Planta agora é ${VIS_LABELS[p.visibility].toLowerCase()}`)
  } catch {
    message.error('Erro de conexão')
  } finally {
    publicSavingId.value = null
  }
}

// ── Compartilhar com o grupo / devolver (2026-09-01) ───────────────────────
// Modelo: a planta/produto está SEMPRE em uma partição só (pessoal ou de um
// grupo). Compartilhar = mover para a do grupo, com o histórico, mantendo
// created_by; devolver = caminho inverso. Só quem cadastrou move. Sob a
// lente, gestores editam e registram — o motivo do compartilhamento: quem
// cadastra nem sempre é quem mantém o app em dia.
type ProducaoTipo = 'planta' | 'produto_artesanal'
interface GrupoParaCompartilhar { id: string; nome: string | null; producao_acesso: 'gerenciar' | 'visualizar' | null }
const showCompartilharModal = ref(false)
const compartilharAlvo = ref<{ tipo: ProducaoTipo; item: PlantaListItem | ProdutoArtesanalListItem } | null>(null)
const gruposParaCompartilhar = ref<GrupoParaCompartilhar[]>([])
const gruposCarregando = ref(false)
let gruposCarregados = false
const movendoId = ref<string | null>(null)
const grupoEscolhidoId = ref<string | null>(null)

/** Lente pessoal: tudo é meu, sempre posso compartilhar. Lente do grupo: só quem cadastrou devolve. */
function podeMoverParaGrupo(item: { created_by: string }): boolean {
  if (!grupoContexto.value) return true
  return !!authStore.user && String(item.created_by) === String(authStore.user.id)
}

const baseDe = (tipo: ProducaoTipo) => tipo === 'planta' ? '/auth/plantas' : '/auth/produtos-artesanais'

function removerDaLista(tipo: ProducaoTipo, id: string) {
  if (tipo === 'planta') plantas.value = plantas.value.filter((p) => p.id !== id)
  else produtos.value = produtos.value.filter((p) => p.id !== id)
}

async function abrirCompartilhar(tipo: ProducaoTipo, item: PlantaListItem | ProdutoArtesanalListItem) {
  compartilharAlvo.value = { tipo, item }
  showCompartilharModal.value = true
  if (gruposCarregados) return
  gruposCarregando.value = true
  try {
    const res = await api.get('/auth/grupos')
    if (res.ok) {
      const lista = await res.json()
      gruposParaCompartilhar.value = (Array.isArray(lista) ? lista : [])
        .filter((g: GrupoParaCompartilhar) => g.producao_acesso === 'gerenciar')
      gruposCarregados = true
    }
  } catch { /* lista vazia já explica */ } finally {
    gruposCarregando.value = false
  }
}

async function compartilharCom(g: GrupoParaCompartilhar) {
  const alvo = compartilharAlvo.value
  if (!alvo || movendoId.value) return
  movendoId.value = alvo.item.id
  grupoEscolhidoId.value = g.id
  try {
    // O grupo alvo vai no header da lente — o mesmo canal que autoriza tudo o
    // mais (grant producao/gerenciar + identidade), por requisição.
    const res  = await api.put(`${baseDe(alvo.tipo)}/${alvo.item.id}/grupo`, undefined, { headers: { 'x-grupo-contexto': g.id } })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(data?.error ?? 'Erro ao compartilhar com o grupo')
      return
    }
    removerDaLista(alvo.tipo, alvo.item.id)
    showCompartilharModal.value = false
    message.success(`Agora está na produção de ${g.nome ?? 'grupo'} — troque para a lente do grupo para ver`)
    // Mesmo gesto do devolver: a lista pessoal é refeita do servidor.
    await loadPlantas()
  } catch {
    message.error('Erro de conexão')
  } finally {
    movendoId.value = null
    grupoEscolhidoId.value = null
  }
}

async function devolverDoGrupo(tipo: ProducaoTipo, item: PlantaListItem | ProdutoArtesanalListItem) {
  if (movendoId.value) return
  const ok = await new Promise<boolean>((resolve) => {
    dialog.warning({
      title:        'Devolver para a sua conta?',
      content:      'Sai da produção do grupo e volta para a sua lente pessoal, com o histórico (atividades, gastos e horas). Os outros membros deixam de editar e registrar aqui.',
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
    await loadPlantas()
  } catch {
    message.error('Erro de conexão')
  } finally {
    movendoId.value = null
  }
}

// ── LGPD-consent voting flow ───────────────────────────────────────────────
interface VoterEntry {
  voter: { id: string; username_slug: string | null; nome: string | null } | null
  vote: 'yes' | 'no'
  voted_at: string
}
interface VisibilityProposal {
  id: string
  planta_ou_semente_id: string
  proposed_visibility: Visibility
  proposed_by: string
  proposed_at: string
  status: 'pending' | 'approved' | 'rejected' | 'cancelled' | 'superseded'
  proposer: { id: string; username_slug: string | null; nome: string | null } | null
  contributors_count: number
  yes_votes: number
  no_votes: number
  pending_count: number
  my_vote: 'yes' | 'no' | null
  i_am_contributor: boolean
  i_am_proposer: boolean
  voters: VoterEntry[]
}

const visibilityProposalsByPlanta = ref<Record<string, VisibilityProposal | null>>({})
const visibilityProposalLoadingId = ref<string | null>(null)

async function loadVisibilityProposal(plantaId: string) {
  try {
    const res = await api.get(`/auth/plantas/${plantaId}/visibility-proposal`)
    if (res.ok) {
      visibilityProposalsByPlanta.value = {
        ...visibilityProposalsByPlanta.value,
        [plantaId]: await res.json(),
      }
    }
  } catch { /* silent — UI just hides the panel */ }
}

async function openVisibilityProposal(p: PlantaListItem, next: Visibility) {
  if (next !== 'public') return
  const ok = await new Promise<boolean>((resolve) => {
    dialog.warning({
      title:   `Abrir votação para tornar a planta "${VIS_LABELS[next]}"?`,
      content: 'Outros usuários contribuíram com dados desta planta. '
             + 'Por LGPD/Marco Civil, todos precisam aprovar antes de ela ficar visível.',
      positiveText: 'Abrir votação',
      negativeText: 'Cancelar',
      onPositiveClick: () => resolve(true),
      onNegativeClick: () => resolve(false),
      onClose:         () => resolve(false),
    })
  })
  if (!ok) return

  visibilityProposalLoadingId.value = p.id
  try {
    const res = await api.post(`/auth/plantas/${p.id}/visibility-proposal`, { visibility: next })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(data?.error ?? data?.details?.[0] ?? 'Erro ao abrir votação')
      return
    }
    visibilityProposalsByPlanta.value = {
      ...visibilityProposalsByPlanta.value,
      [p.id]: data,
    }
    message.success('Votação aberta — aguardando consentimento dos contribuintes.')
  } catch { message.error('Erro de conexão') }
  finally { visibilityProposalLoadingId.value = null }
}

async function castVisibilityVote(plantaId: string, proposalId: string, vote: 'yes' | 'no') {
  visibilityProposalLoadingId.value = plantaId
  try {
    const res = await api.post(
      `/auth/plantas/${plantaId}/visibility-proposal/${proposalId}/vote`,
      { vote },
    )
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(data?.error ?? 'Erro ao registrar voto')
      return
    }
    visibilityProposalsByPlanta.value = {
      ...visibilityProposalsByPlanta.value,
      [plantaId]: data,
    }
    if (data === null) {
      // Proposal was approved/rejected — reload plant to pick up new visibility.
      await loadPlantas()
      message.success(vote === 'yes' ? 'Voto a favor registrado' : 'Voto contrário registrado — proposta rejeitada.')
    } else {
      message.success('Voto registrado')
    }
  } catch { message.error('Erro de conexão') }
  finally { visibilityProposalLoadingId.value = null }
}

async function cancelVisibilityProposal(plantaId: string, proposalId: string) {
  visibilityProposalLoadingId.value = plantaId
  try {
    const res = await api.delete(`/auth/plantas/${plantaId}/visibility-proposal/${proposalId}`)
    if (!res.ok) {
      const data = await res.json().catch(() => ({}))
      message.error(data?.error ?? 'Erro ao cancelar votação')
      return
    }
    visibilityProposalsByPlanta.value = {
      ...visibilityProposalsByPlanta.value,
      [plantaId]: null,
    }
    message.success('Votação cancelada')
  } catch { message.error('Erro de conexão') }
  finally { visibilityProposalLoadingId.value = null }
}

// ── Inline name editing ─────────────────────────────────────────────────────
function startEditNome(p: PlantaListItem) {
  cancelEditCientifico() // only one inline editor open at a time
  editingNomeForId.value = p.id
  nomeEditInput.value = p.nome ?? ''
}

function cancelEditNome() {
  editingNomeForId.value = null
  nomeEditInput.value = ''
}

async function saveNome(p: PlantaListItem) {
  const trimmed = nomeEditInput.value.trim()
  if (trimmed.length < 2) {
    message.warning('Nome deve ter ao menos 2 caracteres')
    return
  }
  if (trimmed === (p.nome ?? '').trim()) {
    cancelEditNome()
    return
  }
  savingNomeId.value = p.id
  try {
    const res = await api.put(`/auth/plantas/${p.id}/nome`, { nome: trimmed })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(data?.error ?? 'Erro ao salvar nome')
      return
    }
    p.nome = data.nome
    message.success('Nome atualizado')
    cancelEditNome()
  } catch {
    message.error('Erro de conexão')
  } finally {
    savingNomeId.value = null
  }
}

function cancelEditCientifico() {
  editingCientificoForId.value = null
  cientificoEditInput.value = ''
}

function cancelEditVariedade() {
  editingVariedadeForId.value = null
  variedadeEditInput.value = ''
}

// ── Planta-card variedade picker handlers ─────────────────────────────────
function startEditPlantaVariedade(p: PlantaListItem) {
  cancelEditNome()
  cancelEditCientifico()
  cancelEditVariedade()
  cancelEditDescricao()
  const especieId = p.especie?.id ?? p.especie_id ?? null
  if (!especieId) {
    message.warning('Esta planta ainda não está vinculada a uma espécie')
    return
  }
  editVariedadePlantaId.value  = p.id
  editVariedadeEspecieId.value = especieId
  plantaVariedadeSearch.value      = ''
  plantaVariedadeResults.value     = []
  plantaVariedadeDropdownOpen.value = true
  runPlantaVariedadeSearch('')
}

function cancelEditPlantaVariedade() {
  editVariedadePlantaId.value  = null
  editVariedadeEspecieId.value = null
  plantaVariedadeSearch.value       = ''
  plantaVariedadeResults.value      = []
  plantaVariedadeDropdownOpen.value = false
  if (plantaVariedadeSearchTimer) clearTimeout(plantaVariedadeSearchTimer)
}

function onPlantaVariedadeSearchInput(v: string) {
  plantaVariedadeSearch.value      = v
  plantaVariedadeDropdownOpen.value = true
  if (plantaVariedadeSearchTimer) clearTimeout(plantaVariedadeSearchTimer)
  plantaVariedadeSearchTimer = setTimeout(() => runPlantaVariedadeSearch(v), 250)
}

async function runPlantaVariedadeSearch(q: string) {
  const eid = editVariedadeEspecieId.value
  if (!eid) { plantaVariedadeResults.value = []; return }
  plantaVariedadeLoading.value = true
  try {
    const url = `/auth/especies/${eid}/variedades${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`
    const res = await api.get(url)
    if (res.ok) {
      const data = await res.json()
      plantaVariedadeResults.value = (data ?? []).map((v: any) => ({
        id: v.id, nome: v.nome ?? null, is_crioula: !!v.is_crioula,
      }))
    } else {
      plantaVariedadeResults.value = []
    }
  } catch {
    plantaVariedadeResults.value = []
  } finally {
    plantaVariedadeLoading.value = false
  }
}

async function selectPlantaVariedade(p: PlantaListItem, v: VariedadeOption) {
  if (editVariedadePlantaId.value !== p.id) return
  plantaVariedadeSaving.value = true
  try {
    const res = await api.put(`/auth/plantas/${p.id}/variedade`, {
      variedade_id: v.id,
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      const detail = Array.isArray(data?.details) ? data.details.join(', ') : null
      message.error(detail ?? data?.error ?? 'Erro ao salvar variedade')
      return
    }
    if (p.especie) {
      p.especie.id = data.especie_id ?? p.especie.id
      p.especie.variedade = data.variedade
    } else {
      p.especie = { id: data.especie_id, variedade: data.variedade, nome_cientifico: null, genero: null, familia: null }
    }
    message.success('Variedade atualizada')
    cancelEditPlantaVariedade()
  } catch {
    message.error('Erro de conexão')
  } finally {
    plantaVariedadeSaving.value = false
  }
}

function openCreateVariedadeForPlanta(_p: PlantaListItem) {
  plantaNovaVariedadeForm.value = { nome: '', is_crioula: false }
  showPlantaNovaVariedadeModal.value = true
}

function cancelPlantaNovaVariedade() {
  if (plantaNovaVariedadeCreating.value) return
  showPlantaNovaVariedadeModal.value = false
  plantaNovaVariedadeForm.value = { nome: '', is_crioula: false }
}

async function handleCreatePlantaVariedade() {
  const eid = editVariedadeEspecieId.value
  const plantaId = editVariedadePlantaId.value
  if (!eid || !plantaId) return
  const nm = plantaNovaVariedadeForm.value.nome.trim()
  if (nm.length < 1) {
    message.warning('Informe o nome da variedade')
    return
  }
  plantaNovaVariedadeCreating.value = true
  try {
    // 1. Create the new variedade scoped to this plant's especie.
    const res = await api.post(`/auth/especies/${eid}/variedades`, {
      nome: nm,
      is_crioula: plantaNovaVariedadeForm.value.is_crioula,
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(data?.error ?? 'Erro ao cadastrar variedade')
      return
    }
    // 2. Assign it to the plant by writing the variedade name through the
    //    existing /auth/plantas/:id/especie endpoint (which dedupes on name).
    const plantaItem = plantas.value.find((pl) => pl.id === plantaId)
    if (plantaItem) {
      await selectPlantaVariedade(plantaItem, { id: data.id, nome: nm, is_crioula: plantaNovaVariedadeForm.value.is_crioula })
    }
    showPlantaNovaVariedadeModal.value = false
    plantaNovaVariedadeForm.value = { nome: '', is_crioula: false }
  } catch {
    message.error('Erro de conexão')
  } finally {
    plantaNovaVariedadeCreating.value = false
  }
}

function startEditDescricao(p: PlantaListItem) {
  cancelEditNome()
  cancelEditCientifico()
  cancelEditVariedade()
  editingDescricaoForId.value = p.id
  descricaoEditInput.value = p.descricao ?? ''
}

function cancelEditDescricao() {
  editingDescricaoForId.value = null
  descricaoEditInput.value = ''
}

async function saveDescricao(p: PlantaListItem) {
  const trimmed = descricaoEditInput.value.trim()
  if (trimmed === (p.descricao ?? '').trim()) {
    cancelEditDescricao()
    return
  }
  savingDescricaoId.value = p.id
  try {
    // The backend exposes a dedicated /descricao sub-route — the validator
    // requires `descricao` as a string (empty allowed, but not `null`).
    const res = await api.put(`/auth/plantas/${p.id}/descricao`, { descricao: trimmed })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      const detail = Array.isArray(data?.details) ? data.details.join(', ') : null
      message.error(detail ?? data?.error ?? 'Erro ao salvar descrição')
      return
    }
    p.descricao = data.descricao ?? (trimmed || null)
    message.success('Descrição atualizada')
    cancelEditDescricao()
  } catch {
    message.error('Erro de conexão')
  } finally {
    savingDescricaoId.value = null
  }
}

// ── Plant photo: add ───────────────────────────────────────────────────────
function triggerPlantaPhotoPicker(plantaId: string) {
  plantaPhotoInputRefs.value[plantaId]?.click()
}

async function onPlantaPhotoSelected(p: PlantaListItem, e: Event) {
  const target = e.target as HTMLInputElement
  // Snapshot into a static array up front: `target.files` is a *live* FileList in
  // Chrome, so the `target.value = ''` reset below (which lets the same file be
  // re-picked) would otherwise empty it before we've read the files.
  const picked = Array.from(target.files ?? [])
  if (picked.length === 0) return

  target.value = ''
  const validFiles: File[] = []
  for (const arquivo of picked) {
    try { validFiles.push(await compressImage(arquivo)) }
    catch { message.error(`Erro ao processar "${arquivo.name}"`) }
  }
  if (validFiles.length === 0) return

  plantaPhotoUploadingId.value = p.id
  let added = 0
  try {
    for (const f of validFiles) {
      let imagemId: string
      try {
        imagemId = await uploadOneImage(f)
      } catch (err) {
        message.error(`"${f.name}": ${(err as Error).message ?? 'falha no envio'}`)
        continue
      }
      const linkRes = await api.post(`/auth/plantas/${p.id}/imagens`, { imagem_id: imagemId })
      if (linkRes.ok) added++
      else message.error(`"${f.name}": falha ao vincular à planta`)
    }
    if (added > 0) {
      message.success(`${added} ${added === 1 ? 'foto adicionada' : 'fotos adicionadas'}`)
      // loadPlantas swaps the list for a spinner while it refetches, which
      // collapses the page and drops the scroll to the top — bring the card
      // that was just edited back into view once the list is re-rendered.
      await loadPlantas()
      await nextTick()
      document.getElementById(`planta-card-${p.id}`)?.scrollIntoView({ block: 'start' })
    }
  } catch {
    message.error('Erro de conexão')
  } finally {
    plantaPhotoUploadingId.value = null
  }
}

// ── Plant photo: delete ────────────────────────────────────────────────────
async function confirmDeletePlantaImagem(p: PlantaListItem, plantaImagemId: string) {
  const ok = await new Promise<boolean>((resolve) => {
    dialog.warning({
      title:        'Excluir foto?',
      content:      'Esta foto será removida da planta. Esta ação não pode ser desfeita.',
      positiveText: 'Excluir',
      negativeText: 'Cancelar',
      onPositiveClick: () => resolve(true),
      onNegativeClick: () => resolve(false),
      onClose:         () => resolve(false),
    })
  })
  if (!ok) return

  plantaImagemDeletingId.value = plantaImagemId
  try {
    const res = await api.delete(`/auth/plantas/${p.id}/imagens/${plantaImagemId}`)
    if (!res.ok) {
      message.error('Erro ao excluir foto')
      return
    }
    message.success('Foto excluída')
    await loadPlantas()
  } catch {
    message.error('Erro de conexão')
  } finally {
    plantaImagemDeletingId.value = null
  }
}

// ── Soft-delete + recovery of plant cards ──────────────────────────────────
async function confirmDeletePlanta(p: PlantaListItem) {
  const nome = p.nome ?? p.especie?.nome_cientifico ?? 'esta planta'
  const ok = await new Promise<boolean>((resolve) => {
    dialog.warning({
      title:        'Excluir planta?',
      content:      `“${nome}” será movida para “Espécie cultivada ou produto excluído”. Você pode recuperá-la depois.`,
      positiveText: 'Excluir',
      negativeText: 'Cancelar',
      onPositiveClick: () => resolve(true),
      onNegativeClick: () => resolve(false),
      onClose:         () => resolve(false),
    })
  })
  if (!ok) return

  plantaDeletingId.value = p.id
  try {
    const res = await api.delete(`/auth/plantas/${p.id}`)
    if (!res.ok) {
      message.error('Erro ao excluir planta')
      return
    }
    message.success('Espécie excluída — recuperável em “Espécie cultivada ou produto excluído”')
    await loadPlantas()
  } catch {
    message.error('Erro de conexão')
  } finally {
    plantaDeletingId.value = null
  }
}

async function loadDeletedPlantas() {
  try {
    const res = await api.get('/auth/plantas/deleted')
    if (!res.ok) {
      message.error('Erro ao carregar espécies excluídas')
      return
    }
    deletedPlantas.value = await res.json()
  } catch {
    message.error('Erro de conexão')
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

/** A lixeira é uma só: espécies cultivadas e produtos artesanais juntos. */
async function loadDeleted() {
  deletedLoading.value = true
  try { await Promise.all([loadDeletedPlantas(), loadDeletedProdutos()]) }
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
const produtoDeletingId      = ref<string | null>(null)
const produtoPublicSavingId  = ref<string | null>(null)

// Create modal
const showProdutoCreate      = ref(false)
const produtoCreating        = ref(false)
const produtoForm            = ref<{ nome: string; descricao: string; responsavel_pessoa_id: string | null }>({ nome: '', descricao: '', responsavel_pessoa_id: null })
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
  produtoForm.value = { nome: '', descricao: '', responsavel_pessoa_id: null }
  clearProdutoFile()
  showProdutoCreate.value = true
  history.pushState({ ...history.state, modal: 'produto-create' }, '')
}

function cancelProdutoCreate() {
  showProdutoCreate.value = false
  produtoForm.value = { nome: '', descricao: '', responsavel_pessoa_id: null }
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
      content:      `“${nome}” será movido para “Espécie cultivada ou produto excluído”. Você pode recuperá-lo depois.`,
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
    message.success('Produto excluído — recuperável em “Espécie cultivada ou produto excluído”')
    await loadProdutos()
  } catch {
    message.error('Erro de conexão')
  } finally {
    produtoDeletingId.value = null
  }
}

async function restorePlantaCard(p: PlantaListItem) {
  plantaRestoringId.value = p.id
  try {
    const res = await api.post(`/auth/plantas/${p.id}/restaurar`, {})
    if (!res.ok) {
      message.error('Erro ao recuperar planta')
      return
    }
    message.success('Espécie cultivada recuperada')
    await Promise.all([loadDeletedPlantas(), loadPlantas()])
  } catch {
    message.error('Erro de conexão')
  } finally {
    plantaRestoringId.value = null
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

// Catálogo de unidades de medida (colheita). Carregado uma vez na montagem.
interface UnidadeOption { id: string; unidade: string }
const unidades             = ref<UnidadeOption[]>([])
const unidadeSelectOptions = computed(() => unidades.value.map((u) => ({ label: u.unidade, value: u.id })))

async function loadUnidades() {
  try {
    const res = await api.get('/auth/unidades')
    if (!res.ok) {
      console.error('[unidades] HTTP', res.status, await res.text().catch(() => ''))
      message.warning(`Não foi possível carregar a lista de unidades (HTTP ${res.status})`)
      return
    }
    unidades.value = await res.json()
    if (unidades.value.length === 0) {
      console.warn('[unidades] backend returned empty list — seed may have failed')
    }
  } catch (err) {
    console.error('[unidades] network error', err)
    message.warning('Erro de conexão ao carregar unidades')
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
// Criar / editar + formulário + contexto:
persistRef('mp:create:show', showCreate)
persistRef('mp:create:form', form)
persistRef('mp:create:especie', selectedEspecie)
persistRef('mp:create:variedade', selectedVariedade)
persistRef('mp:produtoCreate:show', showProdutoCreate)
persistRef('mp:produtoCreate:form', produtoForm)
persistRef('mp:novaEspecie:show', showNovaEspecieModal)
persistRef('mp:novaEspecie:form', novaEspecieForm)
persistRef('mp:novaVariedade:show', showNovaVariedadeModal)
persistRef('mp:novaVariedade:form', novaVariedadeForm)
persistRef('mp:plantaNovaVariedade:show', showPlantaNovaVariedadeModal)
persistRef('mp:plantaNovaVariedade:form', plantaNovaVariedadeForm)
persistRef('mp:deleted:show', deletedModalVisible)

// Cada open() empurra uma entrada de histórico que o close() consome via
// history.back(); o reload restaurou as flags mas não as entradas — re-empurra
// uma por modal restaurado aberto para manter a contabilidade.
function restoreOpenModalHistory() {
  const openCount = [
    deletedModalVisible.value,
    showCreate.value, showProdutoCreate.value, showNovaEspecieModal.value, showNovaVariedadeModal.value,
    showPlantaNovaVariedadeModal.value,
    showAtividadeCreate.value, showAtividadeDetail.value,
  ].filter(Boolean).length
  for (let i = 0; i < openCount; i++) {
    history.pushState({ ...history.state, modal: 'restored' }, '')
  }
}
onMounted(restoreOpenModalHistory)

onMounted(() => {
  loadPlantas()
  loadUnidades()
})

// O Voltar do celular/navegador fecha estes modais em vez de sair da tela.
// O dropdown de variedade do "Cadastrar planta" entra na mesma pilha: aberto
// (cobrindo os campos abaixo), o Voltar fecha SÓ ele — a cadeia manual cede a
// vez porque ele não está em CHAIN_REFS, e o modal continua aberto.
useBackButtonClose(variedadeDropdownOpen)
useBackButtonClose(showCreate)
useBackButtonClose(showProdutoCreate)
useBackButtonClose(showCompartilharModal)
useBackButtonClose(showNovaEspecieModal)
useBackButtonClose(showNovaVariedadeModal)
useBackButtonClose(showPlantaNovaVariedadeModal)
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
    showNovaEspecieModal, showCreate, showProdutoCreate,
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
    // EspecieProfile achieves via `padding: 20px` on its root + the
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

    &.is-link
        cursor: pointer
        &:hover
            background-color: rgba(255, 255, 255, 0.06)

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

// Espécie plant-icon avatar (planta cards) — brand-green tint.
.especie-avatar
    background-color: rgba(127, 231, 196, 0.15)
    color: #7fe7c4

// Generic handmade-product avatar (produto artesanal cards) — same mask
// icon as the bottom bar's "+ produto" button, tinted via currentColor.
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

// ── Species / variety picker (planta create modal) ─────────────────────────
.picker-block
    display: flex
    flex-direction: column
    gap: 4px

.picker-label
    font-size: 0.75rem
    font-weight: 600
    color: rgba(255, 255, 255, 0.7)
    margin-bottom: 2px
    // 30px acima do rótulo — separa o campo do input anterior no modal
    // (soma ao gap do n-space / do .picker-block).
    margin-top: 30px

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

.picker-chip
    display: flex
    align-items: center
    gap: 8px
    padding: 8px 10px
    background-color: rgba(127, 231, 196, 0.08)
    border: 1px solid rgba(127, 231, 196, 0.3)
    border-radius: 4px

.picker-chip-body
    flex: 1
    min-width: 0
    overflow: hidden

.picker-chip-primary
    font-weight: 600
    font-size: 0.9rem
    color: rgba(255, 255, 255, 0.92)

.picker-chip-secondary
    font-size: 0.78rem
    color: rgba(255, 255, 255, 0.55)
    margin-top: 2px

.picker-input-wrap
    position: relative

.picker-dropdown
    position: absolute
    top: calc(100% + 4px)
    left: 0
    right: 0
    z-index: 10
    max-height: 260px
    overflow-y: auto
    background-color: #18181c
    border: 1px solid rgba(255, 255, 255, 0.1)
    border-radius: 4px
    padding: 4px

.picker-empty
    padding: 12px
    text-align: center
    font-size: 0.85rem
    color: rgba(255, 255, 255, 0.5)

.picker-create-row
    &:hover
        background-color: rgba(127, 231, 196, 0.08) !important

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

.planta-especie-icon
    display: inline-block
    width: 100%
    height: 100%
    background-color: currentColor
    -webkit-mask: url('/planta_especie.svg') no-repeat center / contain
    mask: url('/planta_especie.svg') no-repeat center / contain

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
.foto-add-atividade
    display: inline-flex
    align-items: center
    justify-content: center
    padding: 6px 14px
    border: 1px dashed rgba(255, 255, 255, 0.3)
    border-radius: 8px
    color: rgba(255, 255, 255, 0.75)
    font-size: 0.85rem
    cursor: pointer
    // 40px acima e 60px abaixo do "+ foto" — separa o bloco de fotos do resto do form.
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
  Global override for the + atividade modal's select dropdowns. EspecieProfile.vue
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
