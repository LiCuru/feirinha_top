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
                <!-- Under a grupo lens the production tab only exists for
                     members with some `plantas` grant — no door you can't
                     open. Personal context: always. -->
                <n-tab-pane v-if="mostrarProducao" name="plantas">
                    <template #tab>
                        <n-icon :size="20" :title="grupoContexto ? 'Nossa produção' : 'Minhas plantas'" style="vertical-align: middle;">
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
                        <n-icon :size="20" :title="grupoContexto ? 'Nossas finanças' : 'Minhas finanças'" style="vertical-align: middle;">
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
          <GastosResumo />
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
                <TituloSticky texto="Risco ZARC" />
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
            <TituloSticky :texto="grupoContexto ? 'Nossa Produção' : 'Minha produção'" />
        </div>

        <!-- Search bar — sticky at the top of the tab so users can find a plant
             quickly without scrolling through the whole list. -->
        <div v-if="!loading && plantas.length > 0" class="container search-container">
            <n-input
                v-model:value="searchQuery"
                size="large"
                placeholder="🔎 Buscar plantas (nome popular ou científico)"
                clearable
                class="search-input"
            />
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
                        <span>Plantas excluídas</span>
                    </span>
                </template>
                <n-spin v-if="deletedLoading" />
                <n-empty v-else-if="deletedPlantas.length === 0" description="Nenhuma planta excluída" />
                <n-space v-else vertical size="small">
                    <div
                        v-for="p in deletedPlantas"
                        :key="p.id"
                        style="display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 8px 10px; background-color: rgba(255,255,255,0.04); border-radius: 6px;"
                    >
                        <div style="display: flex; flex-direction: column; min-width: 0;">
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

                    <!-- ── Produtos artesanais — handmade-product cards. Same card
                         chrome as a planta, but without espécie/plantio/colheita:
                         only photos, name, description, visibility + processamentos. -->
                    <n-space v-if="produtos.length > 0" vertical :size="88" style="margin-bottom: 88px;">
                        <n-card v-for="pr in produtos" :key="pr.id" class="planta-card" size="small" :bordered="true">
                            <!--
                              Top row: main title at the left corner (name), on the same line as the
                              visibility / delete icons at the right. Produtos artesanais have no
                              espécie, so the avatar is a generic handmade mark and the title is not a
                              link. Name stays editable via the pencil.
                            -->
                            <div class="planta-card-top-actions">
                                <div v-if="editingProdutoNomeForId !== pr.id" class="produto-seller titulo-topo">
                                    <n-avatar round :size="28" class="seller-avatar produto-avatar">🧺</n-avatar>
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
                                    @select="(level) => changeProdutoVisibility(pr, level as Visibility)"
                                >
                                    <n-button
                                        text
                                        size="small"
                                        :loading="produtoPublicSavingId === pr.id"
                                    >
                                        <template #icon>
                                            <n-icon :size="16">
                                                <svg v-if="pr.visibility === 'private'" viewBox="0 0 24 24"><path style="fill: #FFC107;" d="M12,1L3,5V11C3,16.55 6.84,21.74 12,23C17.16,21.74 21,16.55 21,11V5L12,1M12,7C13.4,7 14.8,8.1 14.8,9.5V11C15.4,11 16,11.6 16,12.3V15.8C16,16.4 15.4,17 14.7,17H9.2C8.6,17 8,16.4 8,15.7V12.2C8,11.6 8.6,11 9.2,11V9.5C9.2,8.1 10.6,7 12,7M12,8.2C11.2,8.2 10.5,8.7 10.5,9.5V11H13.5V9.5C13.5,8.7 12.8,8.2 12,8.2Z"/></svg>
                                                <svg v-else-if="pr.visibility === 'public'" viewBox="0 0 24 24"><path style="fill: #FFC107;" d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.89 1.97 2.45 1.97 4.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"/></svg>
                                                <svg v-else viewBox="0 0 24 24"><path style="fill: #FFC107;" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm0-13c-2.76 0-5 2.24-5 5s2.24 5 5 5 5-2.24 5-5-2.24-5-5-5z"/></svg>
                                            </n-icon>
                                        </template>
                                    </n-button>
                                </n-dropdown>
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

                            <!-- Processamentos — hang directly off the produto. Mirrors the
                                 planta card: active list + a "Ver excluídos" toggle that lists
                                 soft-deleted processamentos with a Restaurar (recover) action. -->
                            <div class="plantios-list" style="margin-top: 12px;">
                                <div class="plantios-list-header">
                                    <span style="display: flex; align-items: center; gap: 6px;">
                                        <svg viewBox="0 0 24 24" style="width: 18px; height: 18px;"><path fill="currentColor" d="M5,19A1,1 0 0,0 6,20H18A1,1 0 0,0 19,19C19,18.79 18.93,18.59 18.82,18.43L13,8.35V4H11V8.35L5.18,18.43C5.07,18.59 5,18.79 5,19M6,22A3,3 0 0,1 3,19C3,18.4 3.18,17.84 3.5,17.37L9,7.81V6A1,1 0 0,1 8,5V4A2,2 0 0,1 10,2H14A2,2 0 0,1 16,4V5A1,1 0 0,1 15,6V7.81L20.5,17.37C20.82,17.84 21,18.4 21,19A3,3 0 0,1 18,22H6Z"/></svg>
                                        <span>Fabricações{{ isViewingDeletedProcessamentosForProduto(pr.id) ? ' excluídas' : '' }}
                                        ({{ isViewingDeletedProcessamentosForProduto(pr.id)
                                            ? (deletedProcessamentosByProduto[pr.id]?.length ?? 0)
                                            : (processamentosByProduto[pr.id]?.length ?? 0) }})</span>
                                    </span>
                                    <n-button
                                        text
                                        size="tiny"
                                        :loading="deletedProcessamentosByProdutoLoading.includes(pr.id)"
                                        @click="toggleDeletedProcessamentosViewForProduto(pr.id)"
                                    >
                                        {{ isViewingDeletedProcessamentosForProduto(pr.id) ? '↩ Ver ativos' : '🗑 Ver excluídos' }}
                                    </n-button>
                                </div>

                                <!-- ACTIVE processamentos -->
                                <template v-if="!isViewingDeletedProcessamentosForProduto(pr.id)">
                                    <n-spin v-if="processamentosByProdutoLoading.includes(pr.id)" size="small" />
                                    <n-empty
                                        v-else-if="(processamentosByProduto[pr.id]?.length ?? 0) === 0"
                                        description="Nenhuma fabricação cadastrada"
                                        size="small"
                                        style="padding: 8px 0;"
                                    />
                                    <div
                                        v-for="proc in processamentosByProduto[pr.id] ?? []"
                                        :key="proc.id"
                                        class="plantio-row plantio-row-clickable"
                                        role="button"
                                        tabindex="0"
                                        @click="openProcessamentoDetail(proc, true)"
                                        @keyup.enter="openProcessamentoDetail(proc, true)"
                                    >
                                        <div v-if="proc.imagem_url" class="plantio-row-thumb">
                                            <img :src="proc.imagem_url" alt="" />
                                        </div>
                                        <n-icon v-else :size="20" style="align-self: center; flex-shrink: 0; opacity: 0.5;"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M5,19A1,1 0 0,0 6,20H18A1,1 0 0,0 19,19C19,18.79 18.93,18.59 18.82,18.43L13,8.35V4H11V8.35L5.18,18.43C5.07,18.59 5,18.79 5,19M6,22A3,3 0 0,1 3,19C3,18.4 3.18,17.84 3.5,17.37L9,7.81V6A1,1 0 0,1 8,5V4A2,2 0 0,1 10,2H14A2,2 0 0,1 16,4V5A1,1 0 0,1 15,6V7.81L20.5,17.37C20.82,17.84 21,18.4 21,19A3,3 0 0,1 18,22H6Z"/></svg></n-icon>
                                        <div class="plantio-row-body">
                                            <div class="plantio-row-meta">
                                                <span class="plantio-row-date">{{ procTipoLabel(proc.tipo) }}</span>
                                                <UserChip v-if="proc.creator" :user="proc.creator" />
                                            </div>
                                            <div class="plantio-row-desc">
                                                {{ proc.data_processamento
                                                    ? new Date(proc.data_processamento).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', timeZone: 'UTC' })
                                                    : 'Data não informada' }}<template v-if="proc.lote"> · lote {{ proc.lote }}</template>
                                            </div>
                                        </div>
                                        <svg class="plantio-row-action" :title="VIS_LABELS_M[proc.visibility]" viewBox="0 0 24 24" style="width: 14px; height: 14px; opacity: 0.6;">
                                            <path v-if="proc.visibility === 'private'" fill="currentColor" d="M12,1L3,5V11C3,16.55 6.84,21.74 12,23C17.16,21.74 21,16.55 21,11V5L12,1M12,7C13.4,7 14.8,8.1 14.8,9.5V11C15.4,11 16,11.6 16,12.3V15.8C16,16.4 15.4,17 14.7,17H9.2C8.6,17 8,16.4 8,15.7V12.2C8,11.6 8.6,11 9.2,11V9.5C9.2,8.1 10.6,7 12,7M12,8.2C11.2,8.2 10.5,8.7 10.5,9.5V11H13.5V9.5C13.5,8.7 12.8,8.2 12,8.2Z"/>
                                            <path v-else-if="proc.visibility === 'public'" fill="currentColor" d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.89 1.97 2.45 1.97 4.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"/>
                                            <path v-else fill="currentColor" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm0-13c-2.76 0-5 2.24-5 5s2.24 5 5 5 5-2.24 5-5-2.24-5-5-5z"/>
                                        </svg>
                                        <n-button v-if="podeEditar"
                                            text
                                            size="tiny"
                                            type="error"
                                            class="plantio-row-action"
                                            title="Excluir processamento"
                                            :loading="processamentoActionId === proc.id"
                                            @click.stop="confirmDeleteProdutoProcessamento(proc.id, pr.id)"
                                        >
                                            <n-icon :size="16"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z"/></svg></n-icon>
                                        </n-button>
                                    </div>
                                </template>

                                <!-- DELETED processamentos -->
                                <template v-else>
                                    <n-empty
                                        v-if="(deletedProcessamentosByProduto[pr.id]?.length ?? 0) === 0"
                                        description="Nenhum processamento excluído"
                                        size="small"
                                        style="padding: 8px 0;"
                                    />
                                    <div
                                        v-for="proc in deletedProcessamentosByProduto[pr.id] ?? []"
                                        :key="proc.id"
                                        class="plantio-row plantio-row-deleted"
                                    >
                                        <div v-if="proc.imagem_url" class="plantio-row-thumb">
                                            <img :src="proc.imagem_url" alt="" />
                                        </div>
                                        <n-icon v-else :size="20" style="align-self: center; flex-shrink: 0; opacity: 0.5;"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M5,19A1,1 0 0,0 6,20H18A1,1 0 0,0 19,19C19,18.79 18.93,18.59 18.82,18.43L13,8.35V4H11V8.35L5.18,18.43C5.07,18.59 5,18.79 5,19M6,22A3,3 0 0,1 3,19C3,18.4 3.18,17.84 3.5,17.37L9,7.81V6A1,1 0 0,1 8,5V4A2,2 0 0,1 10,2H14A2,2 0 0,1 16,4V5A1,1 0 0,1 15,6V7.81L20.5,17.37C20.82,17.84 21,18.4 21,19A3,3 0 0,1 18,22H6Z"/></svg></n-icon>
                                        <div class="plantio-row-body">
                                            <div class="plantio-row-meta">
                                                <span class="plantio-row-date">{{ procTipoLabel(proc.tipo) }}</span>
                                            </div>
                                            <div class="plantio-row-desc">
                                                {{ proc.data_processamento
                                                    ? new Date(proc.data_processamento).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', timeZone: 'UTC' })
                                                    : 'Data não informada' }}<template v-if="proc.lote"> · lote {{ proc.lote }}</template>
                                            </div>
                                        </div>
                                        <n-button v-if="podeEditar"
                                            text
                                            size="tiny"
                                            type="success"
                                            class="plantio-row-action"
                                            title="Restaurar processamento"
                                            :loading="processamentoActionId === proc.id"
                                            @click="restoreProcessamentoForProduto(pr.id, proc.id)"
                                        >
                                            ↩ Restaurar
                                        </n-button>
                                    </div>
                                </template>
                            </div>

                            <!-- + processamento (centered, attached to its section) -->
                            <div style="display: flex; justify-content: center; margin-top: 8px;">
                                <n-button v-if="podeEditar"
                                    type="primary"
                                    style="width: max-content;"
                                    @click="openProcessamentoCreateForProduto(pr.id)"
                                >
                                    <n-icon :size="16" style="vertical-align: middle; margin-right: 6px;"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M5,19A1,1 0 0,0 6,20H18A1,1 0 0,0 19,19C19,18.79 18.93,18.59 18.82,18.43L13,8.35V4H11V8.35L5.18,18.43C5.07,18.59 5,18.79 5,19M6,22A3,3 0 0,1 3,19C3,18.4 3.18,17.84 3.5,17.37L9,7.81V6A1,1 0 0,1 8,5V4A2,2 0 0,1 10,2H14A2,2 0 0,1 16,4V5A1,1 0 0,1 15,6V7.81L20.5,17.37C20.82,17.84 21,18.4 21,19A3,3 0 0,1 18,22H6Z"/></svg></n-icon><span style="font-weight: bold;">+ fabricação</span>
                                </n-button>
                            </div>
                        </n-card>
                    </n-space>

                    <!-- Three different "nothing here": no grant on the grupo's
                         production (say which permission to ask for), a
                         visualizar-only member of an empty grupo (no buttons to
                         point at), and the personal/gerenciar case that can act. -->
                    <n-empty
                        v-if="plantas.length === 0"
                        :description="semAcessoPlantas
                            ? 'Você não tem acesso à produção deste grupo — peça a permissão “producao / visualizar” a quem gerencia o grupo'
                            : !podeEditar
                                ? 'O grupo ainda não cadastrou nenhuma planta'
                                : 'Você ainda não cadastrou nenhuma planta — use os botões abaixo para adicionar uma espécie cultivada ou um produto artesanal'"
                        style="margin-bottom: 16px;"
                    />
                    <n-empty
                        v-else-if="filteredPlantas.length === 0"
                        :description="`Nenhuma planta encontrada para “${searchQuery}”`"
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
                                    <n-avatar round :size="28" class="seller-avatar especie-avatar">
                                        <n-icon :size="18">
                                            <svg viewBox="0 0 512 512" fill="currentColor"><path fill-rule="evenodd" d="M1 0L31 2L32 3L39 3L40 4L47 4L48 5L65 7L66 8L70 8L71 9L75 9L80 11L97 14L101 16L104 16L130 24L133 26L148 31L155 35L157 35L181 48L203 64L220 81L229 93L237 107L245 129L247 144L248 145L248 158L249 159L248 179L247 180L245 197L240 214L250 230L260 250L268 270L270 278L272 281L276 297L278 301L280 300L284 292L295 276L312 257L312 252L310 247L309 234L308 233L308 211L309 210L309 204L311 199L311 195L315 184L325 166L345 145L354 138L372 127L391 118L416 109L462 98L481 96L482 95L489 95L490 94L510 93L510 104L509 105L509 114L508 115L508 123L507 124L505 143L504 144L502 158L497 178L492 191L492 194L486 207L485 212L475 232L459 255L445 269L434 277L421 284L410 288L397 290L396 291L375 292L378 271L388 244L402 219L410 207L423 191L421 190L412 197L388 220L367 245L339 286L324 314L318 323L307 346L305 354L303 357L303 360L299 370L294 391L295 393L295 403L296 404L296 414L297 415L297 429L298 430L299 494L296 501L290 507L281 511L269 510L261 505L256 498L254 490L254 448L253 447L253 432L252 431L252 416L251 415L250 396L249 395L248 379L247 378L247 372L246 371L243 348L241 343L238 325L233 310L232 303L220 271L217 266L211 250L200 229L200 227L182 194L155 151L133 121L132 123L137 132L137 134L144 149L156 185L163 215L164 226L165 227L166 250L167 252L140 251L135 249L127 248L121 245L116 244L100 236L91 230L71 212L58 196L46 177L34 153L24 127L24 124L15 96L15 92L11 79L9 64L7 58L6 46L4 39L3 23L2 22L1 0Z"/></svg>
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
                                    @select="(level) => changeVisibility(p, level as Visibility)"
                                >
                                    <n-button
                                        text
                                        size="small"
                                        :loading="publicSavingId === p.id"
                                    >
                                        <template #icon>
                                            <n-icon :size="16">
                                                <svg v-if="p.visibility === 'private'" viewBox="0 0 24 24"><path style="fill: #FFC107;" d="M12,1L3,5V11C3,16.55 6.84,21.74 12,23C17.16,21.74 21,16.55 21,11V5L12,1M12,7C13.4,7 14.8,8.1 14.8,9.5V11C15.4,11 16,11.6 16,12.3V15.8C16,16.4 15.4,17 14.7,17H9.2C8.6,17 8,16.4 8,15.7V12.2C8,11.6 8.6,11 9.2,11V9.5C9.2,8.1 10.6,7 12,7M12,8.2C11.2,8.2 10.5,8.7 10.5,9.5V11H13.5V9.5C13.5,8.7 12.8,8.2 12,8.2Z"/></svg>
                                                <svg v-else-if="p.visibility === 'public'" viewBox="0 0 24 24"><path style="fill: #FFC107;" d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.89 1.97 2.45 1.97 4.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"/></svg>
                                                <svg v-else viewBox="0 0 24 24"><path style="fill: #FFC107;" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm0-13c-2.76 0-5 2.24-5 5s2.24 5 5 5 5-2.24 5-5-2.24-5-5-5z"/></svg>
                                            </n-icon>
                                        </template>
                                    </n-button>
                                </n-dropdown>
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

                            <!-- Plantios — active OR recently-deleted view; always rendered
                                 so the user can always reach "Ver excluídos". -->
                            <div class="plantios-list">
                                <div class="plantios-list-header">
                                    <span style="display: flex; align-items: center; gap: 6px;">
                                        <svg viewBox="0 0 24 24" style="width: 18px; height: 18px;"><path fill="currentColor" d="M17,8C8,10 5.9,16.17 3.82,21.34L5.71,22L6.66,19.7C7.14,19.87 7.64,20 8,20C19,20 22,3 22,3C21,5 14,5.25 9,6.25C4,7.25 2,11.5 2,13.5C2,15.5 3.75,17.25 3.75,17.25C7,8 17,8 17,8Z"/></svg>
                                        <span>Plantios{{ isViewingDeleted(p.id) ? ' excluídos' : '' }}
                                        ({{ isViewingDeleted(p.id) ? (deletedPlantiosByPlant[p.id]?.length ?? 0) : p.plantios.length }})</span>
                                    </span>
                                    <n-button
                                        text
                                        size="tiny"
                                        :loading="deletedLoadingFor.includes(p.id)"
                                        @click="toggleDeletedView(p.id)"
                                    >
                                        {{ isViewingDeleted(p.id) ? '↩ Ver ativos' : '🗑 Ver excluídos' }}
                                    </n-button>
                                </div>

                                <!-- ACTIVE plantios -->
                                <template v-if="!isViewingDeleted(p.id)">
                                    <n-empty
                                        v-if="!p.plantios || p.plantios.length === 0"
                                        description="Nenhum plantio cadastrado"
                                        size="small"
                                        style="padding: 8px 0;"
                                    />
                                    <div
                                        v-for="pl in p.plantios"
                                        :key="pl.id"
                                        class="plantio-row plantio-row-clickable"
                                        role="button"
                                        tabindex="0"
                                        @click="openPlantioDetail(pl)"
                                        @keyup.enter="openPlantioDetail(pl)"
                                    >
                                        <div v-if="pl.imagem_url" class="plantio-row-thumb">
                                            <img :src="pl.imagem_url" alt="" />
                                        </div>
                                        <n-icon v-else :size="20" style="align-self: center; flex-shrink: 0; opacity: 0.5;"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12,1L3,5V11C3,16.55 6.84,21.74 12,23C17.16,21.74 21,16.55 21,11V5L12,1M12,7C13.4,7 14.8,8.1 14.8,9.5V11C15.4,11 16,11.6 16,12.3V15.8C16,16.4 15.4,17 14.7,17H9.2C8.6,17 8,16.4 8,15.7V12.2C8,11.6 8.6,11 9.2,11V9.5C9.2,8.1 10.6,7 12,7M12,8.2C11.2,8.2 10.5,8.7 10.5,9.5V11H13.5V9.5C13.5,8.7 12.8,8.2 12,8.2Z"/></svg></n-icon>
                                        <div class="plantio-row-body">
                                            <div class="plantio-row-meta">
                                                <span class="plantio-row-date">
                                                    {{ pl.data_plantio
                                                        ? new Date(pl.data_plantio).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', timeZone: 'UTC' })
                                                        : 'Data não informada' }}
                                                </span>
                                                <UserChip v-if="pl.creator" :user="pl.creator" />
                                            </div>
                                            <div v-if="pl.descricao" class="plantio-row-desc">
                                                {{ pl.descricao }}
                                            </div>
                                        </div>
                                        <svg class="plantio-row-action" :title="VIS_LABELS[pl.visibility]" viewBox="0 0 24 24" style="width: 14px; height: 14px; opacity: 0.6;">
                                            <path v-if="pl.visibility === 'private'" fill="currentColor" d="M12,1L3,5V11C3,16.55 6.84,21.74 12,23C17.16,21.74 21,16.55 21,11V5L12,1M12,7C13.4,7 14.8,8.1 14.8,9.5V11C15.4,11 16,11.6 16,12.3V15.8C16,16.4 15.4,17 14.7,17H9.2C8.6,17 8,16.4 8,15.7V12.2C8,11.6 8.6,11 9.2,11V9.5C9.2,8.1 10.6,7 12,7M12,8.2C11.2,8.2 10.5,8.7 10.5,9.5V11H13.5V9.5C13.5,8.7 12.8,8.2 12,8.2Z"/>
                                            <path v-else-if="pl.visibility === 'public'" fill="currentColor" d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.89 1.97 2.45 1.97 4.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"/>
                                            <path v-else fill="currentColor" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm0-13c-2.76 0-5 2.24-5 5s2.24 5 5 5 5-2.24 5-5-2.24-5-5-5z"/>
                                        </svg>
                                        <n-button v-if="podeEditar"
                                            text
                                            size="tiny"
                                            type="error"
                                            class="plantio-row-action"
                                            title="Excluir plantio"
                                            :loading="plantioActionId === pl.id"
                                            @click.stop="confirmDeletePlantio(p.id, pl.id)"
                                        >
                                            <n-icon :size="16"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z"/></svg></n-icon>
                                        </n-button>
                                    </div>
                                </template>

                                <!-- DELETED plantios -->
                                <template v-else>
                                    <n-empty
                                        v-if="(deletedPlantiosByPlant[p.id]?.length ?? 0) === 0"
                                        description="Nenhum plantio excluído"
                                        size="small"
                                        style="padding: 8px 0;"
                                    />
                                    <div
                                        v-for="pl in deletedPlantiosByPlant[p.id] ?? []"
                                        :key="pl.id"
                                        class="plantio-row plantio-row-deleted"
                                    >
                                        <div v-if="pl.imagem_url" class="plantio-row-thumb">
                                            <img :src="pl.imagem_url" alt="" />
                                        </div>
                                        <n-icon v-else :size="20" style="align-self: center; flex-shrink: 0; opacity: 0.5;"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12,1L3,5V11C3,16.55 6.84,21.74 12,23C17.16,21.74 21,16.55 21,11V5L12,1M12,7C13.4,7 14.8,8.1 14.8,9.5V11C15.4,11 16,11.6 16,12.3V15.8C16,16.4 15.4,17 14.7,17H9.2C8.6,17 8,16.4 8,15.7V12.2C8,11.6 8.6,11 9.2,11V9.5C9.2,8.1 10.6,7 12,7M12,8.2C11.2,8.2 10.5,8.7 10.5,9.5V11H13.5V9.5C13.5,8.7 12.8,8.2 12,8.2Z"/></svg></n-icon>
                                        <div class="plantio-row-body">
                                            <div class="plantio-row-meta">
                                                <span class="plantio-row-date">
                                                    {{ pl.data_plantio
                                                        ? new Date(pl.data_plantio).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', timeZone: 'UTC' })
                                                        : 'Data não informada' }}
                                                </span>
                                            </div>
                                            <div v-if="pl.descricao" class="plantio-row-desc">
                                                {{ pl.descricao }}
                                            </div>
                                        </div>
                                        <n-button v-if="podeEditar"
                                            text
                                            size="tiny"
                                            type="success"
                                            class="plantio-row-action"
                                            title="Restaurar plantio"
                                            :loading="plantioActionId === pl.id"
                                            @click="restorePlantio(p.id, pl.id)"
                                        >
                                            ↩ Restaurar
                                        </n-button>
                                    </div>
                                </template>
                            </div>

                            <!-- + plantio (centered, attached to its section) -->
                            <div style="display: flex; justify-content: center; margin-top: 8px;">
                                <n-button v-if="podeEditar" type="primary" style="width: max-content;" @click="openPlantioModal(p)">
                                    <n-icon :size="16" style="vertical-align: middle; margin-right: 6px;"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M17,8C8,10 5.9,16.17 3.82,21.34L5.71,22L6.66,19.7C7.14,19.87 7.64,20 8,20C19,20 22,3 22,3C21,5 14,5.25 9,6.25C4,7.25 2,11.5 2,13.5C2,15.5 3.75,17.25 3.75,17.25C7,8 17,8 17,8Z"/></svg></n-icon><span style="font-weight: bold;">+ plantio</span>
                                </n-button>
                            </div>

                            <!-- Colheitas — active OR recently-deleted view; always rendered
                                 so the user can always reach "Ver excluídas". -->
                            <div class="plantios-list">
                                <div class="plantios-list-header">
                                    <span style="display: flex; align-items: center; gap: 6px;">
                                        <svg viewBox="0 0 128 128" style="width: 18px; height: 18px;"><path fill="currentColor" d="M0 0 C3.296875 0.53515625 3.296875 0.53515625 5.296875 2.53515625 C6.26689678 7.83420087 4.20562207 10.75519272 1.33789062 14.95898438 C0.54415039 16.07950195 0.54415039 16.07950195 -0.265625 17.22265625 C-1.31780329 18.72013369 -2.36125556 20.22379261 -3.39453125 21.734375 C-3.86060791 22.39268311 -4.32668457 23.05099121 -4.80688477 23.72924805 C-6.04367848 25.68849159 -6.04367848 25.68849159 -4.703125 28.53515625 C-0.47145016 28.66011485 3.75920673 28.75012102 7.9921875 28.80981445 C9.42759948 28.8347348 10.86288757 28.868685 12.29785156 28.91235352 C25.53128917 29.30455791 33.86228461 26.3863335 43.671875 17.34765625 C52.37477225 9.47315294 52.37477225 9.47315294 58.171875 9.66015625 C62.29874084 10.32478258 65.1506234 11.70352981 68.296875 14.53515625 C68.93335292 17.25013239 68.63727469 18.91913196 67.29101562 21.35546875 C65.85224102 23.50627926 64.34371888 25.58571743 62.796875 27.66015625 C62.24950684 28.41135742 61.70213867 29.16255859 61.13818359 29.93652344 C60.03897308 31.44369836 58.93535465 32.9476693 57.82714844 34.44824219 C56.50208242 36.25530414 55.20684312 38.07693263 53.9296875 39.91796875 C47.5956538 48.96306746 42.13234268 53.61030565 31.296875 56.53515625 C28.47085627 56.99695269 25.63923737 57.29300967 22.7890625 57.5625 C22.02224152 57.63509033 21.25542053 57.70768066 20.46536255 57.7824707 C18.86073154 57.93251733 17.25607604 58.08230234 15.65139771 58.23184204 C-0.74420368 59.82420245 -12.76137474 63.15726692 -26.88671875 71.8671875 C-29.86338268 73.61717112 -32.05640008 74.63217729 -35.4296875 75.55859375 C-40.95663784 73.83059734 -42.86770046 69.18356025 -45.640625 64.34765625 C-46.22908203 63.38794922 -46.81753906 62.42824219 -47.42382812 61.43945312 C-52.42343259 53.04871159 -52.42343259 53.04871159 -51.703125 48.53515625 C-50.26293945 46.92553711 -50.26293945 46.92553711 -48.25390625 45.5625 C-47.52123535 45.05702637 -46.78856445 44.55155273 -46.03369141 44.03076172 C-43.09937538 42.14770914 -40.13651605 40.31750478 -37.15844727 38.50463867 C-27.06440065 32.2421787 -21.0608848 25.4174582 -14.703125 15.53515625 C-12.82457551 12.69486755 -10.89912176 9.89200214 -8.953125 7.09765625 C-8.529104 6.44047607 -8.10508301 5.7832959 -7.66821289 5.10620117 C-5.2822736 1.67061477 -4.2163401 0.60932341 0 0 Z" transform="translate(55.703125,53.46484375)"/><path fill="currentColor" d="M0 0 C5.43175149 0.94065488 7.86614484 5.27657509 11 9.51953125 C14.49885549 14.63854642 17.7951369 20.12283291 17 26.51953125 C15.22818943 31.72169653 12.7935934 36.02945213 8.75 39.76953125 C5.71438937 42.80514188 5.20049389 44.30915953 5 48.51953125 C6.27875 48.60203125 7.5575 48.68453125 8.875 48.76953125 C17.24658476 49.71725783 24.59656966 53.09053596 31 58.51953125 C31 59.50953125 31 60.49953125 31 61.51953125 C23.21231787 69.16164922 13.58622993 77.6899558 2.234375 77.6171875 C1.34492187 77.61396484 0.45546875 77.61074219 -0.4609375 77.60742188 C-1.84152344 77.59485352 -1.84152344 77.59485352 -3.25 77.58203125 C-4.18585938 77.57751953 -5.12171875 77.57300781 -6.0859375 77.56835938 C-8.39069041 77.55660043 -10.69531227 77.54016551 -13 77.51953125 C-11.77425668 74.23567939 -10.39720122 71.42105903 -8.4375 68.51953125 C-5.76279896 64.34121571 -5.76279896 64.34121571 -5 59.51953125 C-5.66129705 57.41502617 -6.43063704 55.4103499 -7.30859375 53.38671875 C-8 51.51953125 -8 51.51953125 -8 48.51953125 C-6.68 48.51953125 -5.36 48.51953125 -4 48.51953125 C-4.86819364 43.7926992 -5.89178446 41.31839318 -9.4375 38.01953125 C-13.89745051 33.85691078 -15.57509207 30.33454629 -16.5 24.20703125 C-15.40026686 16.09649934 -8.72731844 1.51137155 0 0 Z" transform="translate(72,-0.51953125)"/></svg>
                                        <span>Colheitas{{ isViewingDeletedColheitasForPlanta(p.id) ? ' excluídas' : '' }}
                                        ({{ isViewingDeletedColheitasForPlanta(p.id)
                                            ? (deletedColheitasByPlanta[p.id]?.length ?? 0)
                                            : (colheitasByPlanta[p.id]?.length ?? 0) }})</span>
                                    </span>
                                    <n-button
                                        text
                                        size="tiny"
                                        :loading="deletedColheitasByPlantaLoading.includes(p.id)"
                                        @click="toggleDeletedColheitasViewForPlanta(p.id)"
                                    >
                                        {{ isViewingDeletedColheitasForPlanta(p.id) ? '↩ Ver ativas' : '🗑 Ver excluídas' }}
                                    </n-button>
                                </div>

                                <!-- ACTIVE colheitas -->
                                <template v-if="!isViewingDeletedColheitasForPlanta(p.id)">
                                    <n-spin v-if="colheitasByPlantaLoading.includes(p.id)" size="small" />
                                    <n-empty
                                        v-else-if="(colheitasByPlanta[p.id]?.length ?? 0) === 0"
                                        description="Nenhuma colheita cadastrada"
                                        size="small"
                                        style="padding: 8px 0;"
                                    />
                                    <div
                                        v-for="c in colheitasByPlanta[p.id] ?? []"
                                        :key="c.id"
                                        class="plantio-row plantio-row-clickable"
                                        role="button"
                                        tabindex="0"
                                        @click="openColheitaDetail(c)"
                                        @keyup.enter="openColheitaDetail(c)"
                                    >
                                        <div v-if="c.imagem_url" class="plantio-row-thumb">
                                            <img :src="c.imagem_url" alt="" />
                                        </div>
                                        <n-icon v-else :size="20" style="align-self: center; flex-shrink: 0; opacity: 0.5;"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12,1L3,5V11C3,16.55 6.84,21.74 12,23C17.16,21.74 21,16.55 21,11V5L12,1M12,7C13.4,7 14.8,8.1 14.8,9.5V11C15.4,11 16,11.6 16,12.3V15.8C16,16.4 15.4,17 14.7,17H9.2C8.6,17 8,16.4 8,15.7V12.2C8,11.6 8.6,11 9.2,11V9.5C9.2,8.1 10.6,7 12,7M12,8.2C11.2,8.2 10.5,8.7 10.5,9.5V11H13.5V9.5C13.5,8.7 12.8,8.2 12,8.2Z"/></svg></n-icon>
                                        <div class="plantio-row-body">
                                            <div class="plantio-row-meta">
                                                <span class="plantio-row-date">
                                                    {{ c.data_colheita
                                                        ? new Date(c.data_colheita).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', timeZone: 'UTC' })
                                                        : 'Data não informada' }}
                                                </span>
                                                <UserChip v-if="c.creator" :user="c.creator" />
                                            </div>
                                            <div v-if="c.descricao" class="plantio-row-desc">
                                                {{ c.descricao }}
                                            </div>
                                        </div>
                                        <svg class="plantio-row-action" :title="VIS_LABELS_M[c.visibility]" viewBox="0 0 24 24" style="width: 14px; height: 14px; opacity: 0.6;">
                                            <path v-if="c.visibility === 'private'" fill="currentColor" d="M12,1L3,5V11C3,16.55 6.84,21.74 12,23C17.16,21.74 21,16.55 21,11V5L12,1M12,7C13.4,7 14.8,8.1 14.8,9.5V11C15.4,11 16,11.6 16,12.3V15.8C16,16.4 15.4,17 14.7,17H9.2C8.6,17 8,16.4 8,15.7V12.2C8,11.6 8.6,11 9.2,11V9.5C9.2,8.1 10.6,7 12,7M12,8.2C11.2,8.2 10.5,8.7 10.5,9.5V11H13.5V9.5C13.5,8.7 12.8,8.2 12,8.2Z"/>
                                            <path v-else-if="c.visibility === 'public'" fill="currentColor" d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.89 1.97 2.45 1.97 4.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"/>
                                            <path v-else fill="currentColor" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm0-13c-2.76 0-5 2.24-5 5s2.24 5 5 5 5-2.24 5-5-2.24-5-5-5z"/>
                                        </svg>
                                        <n-button v-if="podeEditar"
                                            text
                                            size="tiny"
                                            type="error"
                                            class="plantio-row-action"
                                            title="Excluir colheita"
                                            :loading="colheitaActionId === c.id"
                                            @click.stop="confirmDeleteColheita(c.id, p.id)"
                                        >
                                            <n-icon :size="16"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z"/></svg></n-icon>
                                        </n-button>
                                    </div>
                                </template>

                                <!-- DELETED colheitas -->
                                <template v-else>
                                    <n-empty
                                        v-if="(deletedColheitasByPlanta[p.id]?.length ?? 0) === 0"
                                        description="Nenhuma colheita excluída"
                                        size="small"
                                        style="padding: 8px 0;"
                                    />
                                    <div
                                        v-for="c in deletedColheitasByPlanta[p.id] ?? []"
                                        :key="c.id"
                                        class="plantio-row plantio-row-deleted"
                                    >
                                        <div v-if="c.imagem_url" class="plantio-row-thumb">
                                            <img :src="c.imagem_url" alt="" />
                                        </div>
                                        <n-icon v-else :size="20" style="align-self: center; flex-shrink: 0; opacity: 0.5;"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12,1L3,5V11C3,16.55 6.84,21.74 12,23C17.16,21.74 21,16.55 21,11V5L12,1M12,7C13.4,7 14.8,8.1 14.8,9.5V11C15.4,11 16,11.6 16,12.3V15.8C16,16.4 15.4,17 14.7,17H9.2C8.6,17 8,16.4 8,15.7V12.2C8,11.6 8.6,11 9.2,11V9.5C9.2,8.1 10.6,7 12,7M12,8.2C11.2,8.2 10.5,8.7 10.5,9.5V11H13.5V9.5C13.5,8.7 12.8,8.2 12,8.2Z"/></svg></n-icon>
                                        <div class="plantio-row-body">
                                            <div class="plantio-row-meta">
                                                <span class="plantio-row-date">
                                                    {{ c.data_colheita
                                                        ? new Date(c.data_colheita).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', timeZone: 'UTC' })
                                                        : 'Data não informada' }}
                                                </span>
                                            </div>
                                            <div v-if="c.descricao" class="plantio-row-desc">
                                                {{ c.descricao }}
                                            </div>
                                        </div>
                                        <n-button v-if="podeEditar"
                                            text
                                            size="tiny"
                                            type="success"
                                            class="plantio-row-action"
                                            title="Restaurar colheita"
                                            :loading="colheitaActionId === c.id"
                                            @click="restoreColheitaForPlanta(p.id, c.id)"
                                        >
                                            ↩ Restaurar
                                        </n-button>
                                    </div>
                                </template>
                            </div>

                            <!-- + colheita (centered, attached to its section) -->
                            <div style="display: flex; justify-content: center; margin-top: 8px;">
                                <n-button v-if="podeEditar"
                                    type="primary"
                                    style="width: max-content;"
                                    @click="openColheitaCreateModalForPlanta(p.id, p.especie_id, p.nome)"
                                >
                                    <n-icon :size="16" style="vertical-align: middle; margin-right: 6px;"><svg viewBox="0 0 128 128"><path fill="currentColor" d="M0 0 C3.296875 0.53515625 3.296875 0.53515625 5.296875 2.53515625 C6.26689678 7.83420087 4.20562207 10.75519272 1.33789062 14.95898438 C0.54415039 16.07950195 0.54415039 16.07950195 -0.265625 17.22265625 C-1.31780329 18.72013369 -2.36125556 20.22379261 -3.39453125 21.734375 C-3.86060791 22.39268311 -4.32668457 23.05099121 -4.80688477 23.72924805 C-6.04367848 25.68849159 -6.04367848 25.68849159 -4.703125 28.53515625 C-0.47145016 28.66011485 3.75920673 28.75012102 7.9921875 28.80981445 C9.42759948 28.8347348 10.86288757 28.868685 12.29785156 28.91235352 C25.53128917 29.30455791 33.86228461 26.3863335 43.671875 17.34765625 C52.37477225 9.47315294 52.37477225 9.47315294 58.171875 9.66015625 C62.29874084 10.32478258 65.1506234 11.70352981 68.296875 14.53515625 C68.93335292 17.25013239 68.63727469 18.91913196 67.29101562 21.35546875 C65.85224102 23.50627926 64.34371888 25.58571743 62.796875 27.66015625 C62.24950684 28.41135742 61.70213867 29.16255859 61.13818359 29.93652344 C60.03897308 31.44369836 58.93535465 32.9476693 57.82714844 34.44824219 C56.50208242 36.25530414 55.20684312 38.07693263 53.9296875 39.91796875 C47.5956538 48.96306746 42.13234268 53.61030565 31.296875 56.53515625 C28.47085627 56.99695269 25.63923737 57.29300967 22.7890625 57.5625 C22.02224152 57.63509033 21.25542053 57.70768066 20.46536255 57.7824707 C18.86073154 57.93251733 17.25607604 58.08230234 15.65139771 58.23184204 C-0.74420368 59.82420245 -12.76137474 63.15726692 -26.88671875 71.8671875 C-29.86338268 73.61717112 -32.05640008 74.63217729 -35.4296875 75.55859375 C-40.95663784 73.83059734 -42.86770046 69.18356025 -45.640625 64.34765625 C-46.22908203 63.38794922 -46.81753906 62.42824219 -47.42382812 61.43945312 C-52.42343259 53.04871159 -52.42343259 53.04871159 -51.703125 48.53515625 C-50.26293945 46.92553711 -50.26293945 46.92553711 -48.25390625 45.5625 C-47.52123535 45.05702637 -46.78856445 44.55155273 -46.03369141 44.03076172 C-43.09937538 42.14770914 -40.13651605 40.31750478 -37.15844727 38.50463867 C-27.06440065 32.2421787 -21.0608848 25.4174582 -14.703125 15.53515625 C-12.82457551 12.69486755 -10.89912176 9.89200214 -8.953125 7.09765625 C-8.529104 6.44047607 -8.10508301 5.7832959 -7.66821289 5.10620117 C-5.2822736 1.67061477 -4.2163401 0.60932341 0 0 Z" transform="translate(55.703125,53.46484375)"/><path fill="currentColor" d="M0 0 C5.43175149 0.94065488 7.86614484 5.27657509 11 9.51953125 C14.49885549 14.63854642 17.7951369 20.12283291 17 26.51953125 C15.22818943 31.72169653 12.7935934 36.02945213 8.75 39.76953125 C5.71438937 42.80514188 5.20049389 44.30915953 5 48.51953125 C6.27875 48.60203125 7.5575 48.68453125 8.875 48.76953125 C17.24658476 49.71725783 24.59656966 53.09053596 31 58.51953125 C31 59.50953125 31 60.49953125 31 61.51953125 C23.21231787 69.16164922 13.58622993 77.6899558 2.234375 77.6171875 C1.34492187 77.61396484 0.45546875 77.61074219 -0.4609375 77.60742188 C-1.84152344 77.59485352 -1.84152344 77.59485352 -3.25 77.58203125 C-4.18585938 77.57751953 -5.12171875 77.57300781 -6.0859375 77.56835938 C-8.39069041 77.55660043 -10.69531227 77.54016551 -13 77.51953125 C-11.77425668 74.23567939 -10.39720122 71.42105903 -8.4375 68.51953125 C-5.76279896 64.34121571 -5.76279896 64.34121571 -5 59.51953125 C-5.66129705 57.41502617 -6.43063704 55.4103499 -7.30859375 53.38671875 C-8 51.51953125 -8 51.51953125 -8 48.51953125 C-6.68 48.51953125 -5.36 48.51953125 -4 48.51953125 C-4.86819364 43.7926992 -5.89178446 41.31839318 -9.4375 38.01953125 C-13.89745051 33.85691078 -15.57509207 30.33454629 -16.5 24.20703125 C-15.40026686 16.09649934 -8.72731844 1.51137155 0 0 Z" transform="translate(72,-0.51953125)"/></svg></n-icon><span style="font-weight: bold;">+ colheita</span>
                                </n-button>
                            </div>

                            <!-- Processamentos — same pattern as Colheitas above. A
                                 processamento hangs off a colheita; the "+ processamento"
                                 button below opens the create modal with a colheita picker. -->
                            <div class="plantios-list" style="margin-top: 12px;">
                                <div class="plantios-list-header">
                                    <span style="display: flex; align-items: center; gap: 6px;">
                                        <svg viewBox="0 0 24 24" style="width: 18px; height: 18px;"><path fill="currentColor" d="M5,19A1,1 0 0,0 6,20H18A1,1 0 0,0 19,19C19,18.79 18.93,18.59 18.82,18.43L13,8.35V4H11V8.35L5.18,18.43C5.07,18.59 5,18.79 5,19M6,22A3,3 0 0,1 3,19C3,18.4 3.18,17.84 3.5,17.37L9,7.81V6A1,1 0 0,1 8,5V4A2,2 0 0,1 10,2H14A2,2 0 0,1 16,4V5A1,1 0 0,1 15,6V7.81L20.5,17.37C20.82,17.84 21,18.4 21,19A3,3 0 0,1 18,22H6Z"/></svg>
                                        <span>Processamentos{{ isViewingDeletedProcessamentosForPlanta(p.id) ? ' excluídos' : '' }}
                                        ({{ isViewingDeletedProcessamentosForPlanta(p.id)
                                            ? (deletedProcessamentosByPlanta[p.id]?.length ?? 0)
                                            : (processamentosByPlanta[p.id]?.length ?? 0) }})</span>
                                    </span>
                                    <n-button
                                        text
                                        size="tiny"
                                        :loading="deletedProcessamentosByPlantaLoading.includes(p.id)"
                                        @click="toggleDeletedProcessamentosViewForPlanta(p.id)"
                                    >
                                        {{ isViewingDeletedProcessamentosForPlanta(p.id) ? '↩ Ver ativos' : '🗑 Ver excluídos' }}
                                    </n-button>
                                </div>

                                <!-- ACTIVE processamentos -->
                                <template v-if="!isViewingDeletedProcessamentosForPlanta(p.id)">
                                    <n-spin v-if="processamentosByPlantaLoading.includes(p.id)" size="small" />
                                    <n-empty
                                        v-else-if="(processamentosByPlanta[p.id]?.length ?? 0) === 0"
                                        description="Nenhum processamento cadastrado"
                                        size="small"
                                        style="padding: 8px 0;"
                                    />
                                    <div
                                        v-for="pr in processamentosByPlanta[p.id] ?? []"
                                        :key="pr.id"
                                        class="plantio-row plantio-row-clickable"
                                        role="button"
                                        tabindex="0"
                                        @click="openProcessamentoDetail(pr)"
                                        @keyup.enter="openProcessamentoDetail(pr)"
                                    >
                                        <div v-if="pr.imagem_url" class="plantio-row-thumb">
                                            <img :src="pr.imagem_url" alt="" />
                                        </div>
                                        <n-icon v-else :size="20" style="align-self: center; flex-shrink: 0; opacity: 0.5;"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M5,19A1,1 0 0,0 6,20H18A1,1 0 0,0 19,19C19,18.79 18.93,18.59 18.82,18.43L13,8.35V4H11V8.35L5.18,18.43C5.07,18.59 5,18.79 5,19M6,22A3,3 0 0,1 3,19C3,18.4 3.18,17.84 3.5,17.37L9,7.81V6A1,1 0 0,1 8,5V4A2,2 0 0,1 10,2H14A2,2 0 0,1 16,4V5A1,1 0 0,1 15,6V7.81L20.5,17.37C20.82,17.84 21,18.4 21,19A3,3 0 0,1 18,22H6Z"/></svg></n-icon>
                                        <div class="plantio-row-body">
                                            <div class="plantio-row-meta">
                                                <span class="plantio-row-date">{{ procTipoLabel(pr.tipo) }}</span>
                                                <UserChip v-if="pr.creator" :user="pr.creator" />
                                            </div>
                                            <div class="plantio-row-desc">
                                                {{ pr.data_processamento
                                                    ? new Date(pr.data_processamento).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', timeZone: 'UTC' })
                                                    : 'Data não informada' }}<template v-if="pr.lote"> · lote {{ pr.lote }}</template>
                                            </div>
                                        </div>
                                        <svg class="plantio-row-action" :title="VIS_LABELS_M[pr.visibility]" viewBox="0 0 24 24" style="width: 14px; height: 14px; opacity: 0.6;">
                                            <path v-if="pr.visibility === 'private'" fill="currentColor" d="M12,1L3,5V11C3,16.55 6.84,21.74 12,23C17.16,21.74 21,16.55 21,11V5L12,1M12,7C13.4,7 14.8,8.1 14.8,9.5V11C15.4,11 16,11.6 16,12.3V15.8C16,16.4 15.4,17 14.7,17H9.2C8.6,17 8,16.4 8,15.7V12.2C8,11.6 8.6,11 9.2,11V9.5C9.2,8.1 10.6,7 12,7M12,8.2C11.2,8.2 10.5,8.7 10.5,9.5V11H13.5V9.5C13.5,8.7 12.8,8.2 12,8.2Z"/>
                                            <path v-else-if="pr.visibility === 'public'" fill="currentColor" d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.89 1.97 2.45 1.97 4.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"/>
                                            <path v-else fill="currentColor" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm0-13c-2.76 0-5 2.24-5 5s2.24 5 5 5 5-2.24 5-5-2.24-5-5-5z"/>
                                        </svg>
                                        <n-button v-if="podeEditar"
                                            text
                                            size="tiny"
                                            type="error"
                                            class="plantio-row-action"
                                            title="Excluir processamento"
                                            :loading="processamentoActionId === pr.id"
                                            @click.stop="confirmDeleteProcessamento(pr.id, p.id)"
                                        >
                                            <n-icon :size="16"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z"/></svg></n-icon>
                                        </n-button>
                                    </div>
                                </template>

                                <!-- DELETED processamentos -->
                                <template v-else>
                                    <n-empty
                                        v-if="(deletedProcessamentosByPlanta[p.id]?.length ?? 0) === 0"
                                        description="Nenhum processamento excluído"
                                        size="small"
                                        style="padding: 8px 0;"
                                    />
                                    <div
                                        v-for="pr in deletedProcessamentosByPlanta[p.id] ?? []"
                                        :key="pr.id"
                                        class="plantio-row plantio-row-deleted"
                                    >
                                        <div v-if="pr.imagem_url" class="plantio-row-thumb">
                                            <img :src="pr.imagem_url" alt="" />
                                        </div>
                                        <n-icon v-else :size="20" style="align-self: center; flex-shrink: 0; opacity: 0.5;"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M5,19A1,1 0 0,0 6,20H18A1,1 0 0,0 19,19C19,18.79 18.93,18.59 18.82,18.43L13,8.35V4H11V8.35L5.18,18.43C5.07,18.59 5,18.79 5,19M6,22A3,3 0 0,1 3,19C3,18.4 3.18,17.84 3.5,17.37L9,7.81V6A1,1 0 0,1 8,5V4A2,2 0 0,1 10,2H14A2,2 0 0,1 16,4V5A1,1 0 0,1 15,6V7.81L20.5,17.37C20.82,17.84 21,18.4 21,19A3,3 0 0,1 18,22H6Z"/></svg></n-icon>
                                        <div class="plantio-row-body">
                                            <div class="plantio-row-meta">
                                                <span class="plantio-row-date">{{ procTipoLabel(pr.tipo) }}</span>
                                            </div>
                                            <div class="plantio-row-desc">
                                                {{ pr.data_processamento
                                                    ? new Date(pr.data_processamento).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', timeZone: 'UTC' })
                                                    : 'Data não informada' }}<template v-if="pr.lote"> · lote {{ pr.lote }}</template>
                                            </div>
                                        </div>
                                        <n-button v-if="podeEditar"
                                            text
                                            size="tiny"
                                            type="success"
                                            class="plantio-row-action"
                                            title="Restaurar processamento"
                                            :loading="processamentoActionId === pr.id"
                                            @click="restoreProcessamentoForPlanta(p.id, pr.id)"
                                        >
                                            ↩ Restaurar
                                        </n-button>
                                    </div>
                                </template>
                            </div>

                            <!-- + processamento (centered, attached to its section). A
                                 processamento hangs off a colheita, so this opens the create
                                 modal with a picker of this planta's colheitas. -->
                            <div style="display: flex; justify-content: center; margin-top: 8px;">
                                <n-button v-if="podeEditar"
                                    type="primary"
                                    style="width: max-content;"
                                    @click="openProcessamentoCreateForPlanta(p.id)"
                                >
                                    <n-icon :size="16" style="vertical-align: middle; margin-right: 6px;"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M5,19A1,1 0 0,0 6,20H18A1,1 0 0,0 19,19C19,18.79 18.93,18.59 18.82,18.43L13,8.35V4H11V8.35L5.18,18.43C5.07,18.59 5,18.79 5,19M6,22A3,3 0 0,1 3,19C3,18.4 3.18,17.84 3.5,17.37L9,7.81V6A1,1 0 0,1 8,5V4A2,2 0 0,1 10,2H14A2,2 0 0,1 16,4V5A1,1 0 0,1 15,6V7.81L20.5,17.37C20.82,17.84 21,18.4 21,19A3,3 0 0,1 18,22H6Z"/></svg></n-icon><span style="font-weight: bold;">+ processamento</span>
                                </n-button>
                            </div>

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
                            🗑 Plantas excluídas
                        </n-button>
                    </div>
                </template>
            </n-card>
        </div>

        <!-- Plantio detail modal -->
        <n-modal v-model:show="showPlantioDetail" @after-leave="onPlantioDetailAfterLeave">
            <PlantioDetailView
                v-if="plantioDetail"
                :plantio="plantioDetail"
                :imagens="plantioImagens"
                :imagens-loading="plantioImagensLoading"
                :comentarios="plantioComentarios"
                :comentarios-loading="plantioComentariosLoading"
                :colheitas="colheitas"
                :colheitas-loading="colheitasLoading"
                :show-colheitas-list="!viewingDeletedColheitas"
                closable
                @close="closePlantioDetail"
                @share="sharePlantio(plantioDetail.id)"
                @open-colheita="(c) => openColheitaDetail(c as ColheitaSummary)"
            >
                <!-- Owner-only visibility dropdown (replaces the read-only indicator). -->
                <template #visibility-control>
                    <n-dropdown
                        trigger="click"
                        :options="visibilityMenuOptions(plantioDetail.visibility)"
                        @select="(level) => changePlantioDetailVisibility(level as Visibility)"
                    >
                        <n-button text size="small" :loading="plantioDetailPublicSaving">
                            <template #icon>
                                <n-icon :size="16">
                                    <svg v-if="plantioDetail.visibility === 'private'" viewBox="0 0 24 24"><path style="fill: #FFC107;" d="M12,1L3,5V11C3,16.55 6.84,21.74 12,23C17.16,21.74 21,16.55 21,11V5L12,1M12,7C13.4,7 14.8,8.1 14.8,9.5V11C15.4,11 16,11.6 16,12.3V15.8C16,16.4 15.4,17 14.7,17H9.2C8.6,17 8,16.4 8,15.7V12.2C8,11.6 8.6,11 9.2,11V9.5C9.2,8.1 10.6,7 12,7M12,8.2C11.2,8.2 10.5,8.7 10.5,9.5V11H13.5V9.5C13.5,8.7 12.8,8.2 12,8.2Z"/></svg>
                                    <svg v-else-if="plantioDetail.visibility === 'public'" viewBox="0 0 24 24"><path style="fill: #FFC107;" d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.89 1.97 2.45 1.97 4.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"/></svg>
                                    <svg v-else viewBox="0 0 24 24"><path style="fill: #FFC107;" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm0-13c-2.76 0-5 2.24-5 5s2.24 5 5 5 5-2.24 5-5-2.24-5-5-5z"/></svg>
                                </n-icon>
                            </template>
                        </n-button>
                    </n-dropdown>
                </template>

                <!-- Owner-only per-photo delete. -->
                <template #image-extra="{ img }">
                    <n-button v-if="podeEditar"
                        circle
                        size="small"
                        type="error"
                        class="plantio-detail-slide-delete"
                        :loading="imagemDeletingId === img.id"
                        title="Excluir foto"
                        @click="removePlantioImage(img.id)"
                    >
                        <template #icon>
                            <n-icon>
                                <svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z"/></svg>
                            </n-icon>
                        </template>
                    </n-button>
                </template>

                <!-- Owner-only add photos / add video, below the gallery. -->
                <template #after-gallery>
                    <input
                        ref="detailFileInputRef"
                        type="file"
                        accept="image/*"
                        multiple
                        style="display: none;"
                        @change="onDetailFileSelected"
                    />
                    <div v-if="detailFiles.length > 0" class="plantio-detail-add-photo">
                        <div class="multi-photo-preview">
                            <div v-for="(f, i) in detailFiles" :key="i" class="multi-photo-thumb">
                                <img :src="detailFilePreviews[i]" alt="Pré-visualização" />
                                <n-button
                                    circle
                                    size="tiny"
                                    type="error"
                                    :disabled="detailUploading"
                                    class="multi-photo-remove"
                                    title="Remover"
                                    @click="removeDetailFileAt(i)"
                                >
                                    ✕
                                </n-button>
                            </div>
                            <n-button v-if="podeEditar" class="multi-photo-add" :disabled="detailUploading" @click="triggerDetailFilePicker">+</n-button>
                        </div>
                        <n-space vertical size="small" style="margin-top: 8px;">
                            <n-text depth="3" style="font-size: 0.8rem;">
                                Data {{ detailFiles.length === 1 ? 'da foto' : `das ${detailFiles.length} fotos` }} (opcional)
                            </n-text>
                            <n-date-picker
                                v-model:value="detailFileDate"
                                type="date"
                                :disabled="detailUploading"
                                format="dd/MM/yyyy"
                                clearable
                            />
                            <div class="foto-picker-acoes">
                                <n-button size="small" :disabled="detailUploading" @click="clearDetailFile">Cancelar</n-button>
                                <n-button
                                    size="small"
                                    type="primary"
                                    :loading="detailUploading"
                                    @click="handleAddDetailPhotos"
                                >
                                    Enviar {{ detailFiles.length === 1 ? 'foto' : `${detailFiles.length} fotos` }}
                                </n-button>
                            </div>
                        </n-space>
                    </div>
                    <div v-else style="display: flex; justify-content: center;">
                        <n-button v-if="podeEditar" type="primary" :disabled="detailUploading" @click="triggerDetailFilePicker">
                            <n-icon style="vertical-align: middle;"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 15.2a3.2 3.2 0 0 0 0-6.4 3.2 3.2 0 0 0 0 6.4zM9 2L7.17 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2h-3.17L15 2H9zm3 15c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5z"/></svg></n-icon> <span style="font-weight: 700; margin-left: 6px;">+ foto</span>
                        </n-button>
                    </div>

                    <AdicionarVideoDoYoutube
                        v-if="plantioDetail"
                        :attach-url="`/auth/plantios/${plantioDetail.id}/imagens`"
                        :disabled="detailUploading"
                        @added="loadDetailImagens(plantioDetail.id)"
                    />
                </template>

                <!-- Owner-only per-anotação delete. -->
                <template #comentario-extra="{ comentario }">
                    <n-button v-if="podeEditar"
                        circle
                        size="tiny"
                        type="error"
                        title="Excluir anotação"
                        :loading="comentarioDeletingId === comentario.id"
                        @click="removeComentario(comentario.id)"
                    >
                        <template #icon>
                            <n-icon>
                                <svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z" /></svg>
                            </n-icon>
                        </template>
                    </n-button>
                </template>

                <!-- Owner-only "+ anotação". -->
                <template #after-anotacoes>
                    <div style="display: flex; justify-content: center; margin-top: 12px;">
                        <n-button v-if="podeEditar" size="small" type="primary" @click="showPlantioAnotacaoModal = true">
                            + anotação
                        </n-button>
                    </div>
                </template>

                <!-- Finances — modal only. -->
                <template #gastos>
                    <GastosSection v-if="plantioDetail && plantioDetail.is_owner" tipo="plantio" :alvo-id="plantioDetail.id" />
                </template>

                <!-- Owner-only per-colheita unlink. -->
                <template #colheita-extra="{ colheita }">
                    <n-button
                        circle
                        size="tiny"
                        type="error"
                        class="plantio-row-action"
                        title="Desvincular colheita"
                        :loading="colheitaActionId === colheita.id"
                        @click.stop="unlinkColheitaFromPlantio(colheita.id)"
                    >
                        <template #icon>
                            <n-icon>
                                <svg viewBox="0 0 24 24"><path fill="#000" d="M17 7h-4v1.9h4c1.71 0 3.1 1.39 3.1 3.1 0 1.43-.98 2.63-2.31 2.98l1.46 1.46C20.88 15.61 22 13.86 22 12c0-2.76-2.24-5-5-5zm-1 4h-2.19l2 2H16v-2zM2 4.27l3.11 3.11A4.991 4.991 0 0 0 2 12c0 2.76 2.24 5 5 5h4v-1.9H7c-1.71 0-3.1-1.39-3.1-3.1 0-1.71 1.39-3.1 3.1-3.1h1.73L10 10.1V10H8.27L2 3.73 2 4.27zM8 13h2.1l-2-2H8v2z" /></svg>
                            </n-icon>
                        </template>
                    </n-button>
                </template>

                <!-- Owner-only colheitas footer: deleted list + "+ colheita". -->
                <template #colheitas-footer>
                    <template v-if="viewingDeletedColheitas">
                        <n-empty
                            v-if="deletedColheitas.length === 0"
                            description="Nenhuma colheita excluída"
                            size="small"
                            style="padding: 8px 0;"
                        />
                        <div
                            v-for="c in deletedColheitas"
                            :key="c.id"
                            class="plantio-row plantio-row-deleted"
                        >
                            <div class="plantio-row-thumb">
                                <img v-if="c.imagem_url" :src="c.imagem_url" alt="" />
                                <n-icon v-else :size="32" class="plantio-row-emoji-icon"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm0-13c-2.76 0-5 2.24-5 5s2.24 5 5 5 5-2.24 5-5-2.24-5-5-5z"/></svg></n-icon>
                            </div>
                            <div class="plantio-row-body">
                                <div class="plantio-row-meta">
                                    <span class="plantio-row-date">
                                        {{ c.data_colheita
                                            ? new Date(c.data_colheita).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', timeZone: 'UTC' })
                                            : 'Data não informada' }}
                                    </span>
                                </div>
                                <div v-if="c.descricao" class="plantio-row-desc">
                                    {{ c.descricao }}
                                </div>
                            </div>
                            <n-button v-if="podeEditar"
                                text
                                size="tiny"
                                type="success"
                                class="plantio-row-action"
                                :loading="colheitaActionId === c.id"
                                @click="restoreColheita(c.id)"
                            >
                                ↩ Restaurar
                            </n-button>
                        </div>
                    </template>
                    <n-button
                        v-if="!viewingDeletedColheitas && podeEditar"
                        type="primary"
                        style="width: max-content; display: block; margin: 8px auto 0;"
                        @click="openColheitaCreateModalForPlantio(
                            plantioDetail!.id,
                            plantioDetail!.data_plantio,
                            null,
                            plantioDetail!.planta_ou_semente_id,
                        )"
                    >
                        <n-icon :size="16" style="vertical-align: middle; margin-right: 6px;"><svg viewBox="0 0 128 128"><path fill="currentColor" d="M0 0 C3.296875 0.53515625 3.296875 0.53515625 5.296875 2.53515625 C6.26689678 7.83420087 4.20562207 10.75519272 1.33789062 14.95898438 C0.54415039 16.07950195 0.54415039 16.07950195 -0.265625 17.22265625 C-1.31780329 18.72013369 -2.36125556 20.22379261 -3.39453125 21.734375 C-3.86060791 22.39268311 -4.32668457 23.05099121 -4.80688477 23.72924805 C-6.04367848 25.68849159 -6.04367848 25.68849159 -4.703125 28.53515625 C-0.47145016 28.66011485 3.75920673 28.75012102 7.9921875 28.80981445 C9.42759948 28.8347348 10.86288757 28.868685 12.29785156 28.91235352 C25.53128917 29.30455791 33.86228461 26.3863335 43.671875 17.34765625 C52.37477225 9.47315294 52.37477225 9.47315294 58.171875 9.66015625 C62.29874084 10.32478258 65.1506234 11.70352981 68.296875 14.53515625 C68.93335292 17.25013239 68.63727469 18.91913196 67.29101562 21.35546875 C65.85224102 23.50627926 64.34371888 25.58571743 62.796875 27.66015625 C62.24950684 28.41135742 61.70213867 29.16255859 61.13818359 29.93652344 C60.03897308 31.44369836 58.93535465 32.9476693 57.82714844 34.44824219 C56.50208242 36.25530414 55.20684312 38.07693263 53.9296875 39.91796875 C47.5956538 48.96306746 42.13234268 53.61030565 31.296875 56.53515625 C28.47085627 56.99695269 25.63923737 57.29300967 22.7890625 57.5625 C22.02224152 57.63509033 21.25542053 57.70768066 20.46536255 57.7824707 C18.86073154 57.93251733 17.25607604 58.08230234 15.65139771 58.23184204 C-0.74420368 59.82420245 -12.76137474 63.15726692 -26.88671875 71.8671875 C-29.86338268 73.61717112 -32.05640008 74.63217729 -35.4296875 75.55859375 C-40.95663784 73.83059734 -42.86770046 69.18356025 -45.640625 64.34765625 C-46.22908203 63.38794922 -46.81753906 62.42824219 -47.42382812 61.43945312 C-52.42343259 53.04871159 -52.42343259 53.04871159 -51.703125 48.53515625 C-50.26293945 46.92553711 -50.26293945 46.92553711 -48.25390625 45.5625 C-47.52123535 45.05702637 -46.78856445 44.55155273 -46.03369141 44.03076172 C-43.09937538 42.14770914 -40.13651605 40.31750478 -37.15844727 38.50463867 C-27.06440065 32.2421787 -21.0608848 25.4174582 -14.703125 15.53515625 C-12.82457551 12.69486755 -10.89912176 9.89200214 -8.953125 7.09765625 C-8.529104 6.44047607 -8.10508301 5.7832959 -7.66821289 5.10620117 C-5.2822736 1.67061477 -4.2163401 0.60932341 0 0 Z" transform="translate(55.703125,53.46484375)"/><path fill="currentColor" d="M0 0 C5.43175149 0.94065488 7.86614484 5.27657509 11 9.51953125 C14.49885549 14.63854642 17.7951369 20.12283291 17 26.51953125 C15.22818943 31.72169653 12.7935934 36.02945213 8.75 39.76953125 C5.71438937 42.80514188 5.20049389 44.30915953 5 48.51953125 C6.27875 48.60203125 7.5575 48.68453125 8.875 48.76953125 C17.24658476 49.71725783 24.59656966 53.09053596 31 58.51953125 C31 59.50953125 31 60.49953125 31 61.51953125 C23.21231787 69.16164922 13.58622993 77.6899558 2.234375 77.6171875 C1.34492187 77.61396484 0.45546875 77.61074219 -0.4609375 77.60742188 C-1.84152344 77.59485352 -1.84152344 77.59485352 -3.25 77.58203125 C-4.18585938 77.57751953 -5.12171875 77.57300781 -6.0859375 77.56835938 C-8.39069041 77.55660043 -10.69531227 77.54016551 -13 77.51953125 C-11.77425668 74.23567939 -10.39720122 71.42105903 -8.4375 68.51953125 C-5.76279896 64.34121571 -5.76279896 64.34121571 -5 59.51953125 C-5.66129705 57.41502617 -6.43063704 55.4103499 -7.30859375 53.38671875 C-8 51.51953125 -8 51.51953125 -8 48.51953125 C-6.68 48.51953125 -5.36 48.51953125 -4 48.51953125 C-4.86819364 43.7926992 -5.89178446 41.31839318 -9.4375 38.01953125 C-13.89745051 33.85691078 -15.57509207 30.33454629 -16.5 24.20703125 C-15.40026686 16.09649934 -8.72731844 1.51137155 0 0 Z" transform="translate(72,-0.51953125)"/></svg></n-icon><span style="font-weight: bold;">+ colheita</span>
                    </n-button>
                </template>
            </PlantioDetailView>
        </n-modal>

        <!-- Colheita detail modal (mirrors plantio detail) -->
        <n-modal v-model:show="showColheitaDetail" @after-leave="onColheitaDetailAfterLeave">
            <ColheitaDetailView
                v-if="colheitaDetail"
                :colheita="colheitaDetail"
                :imagens="colheitaImagens"
                :imagens-loading="colheitaImagensLoading"
                :comentarios="colheitaComentarios"
                :comentarios-loading="colheitaComentariosLoading"
                :processamentos="processamentosByColheita[colheitaDetail.id] ?? []"
                :processamentos-loading="processamentosLoadingId === colheitaDetail.id"
                :hide-quantidade="editingColheitaQty"
                closable
                @close="closeColheitaDetail"
                @share="shareColheita(colheitaDetail.id)"
                @open-plantio="(id) => goToPlantio(id)"
                @open-processamento="(pr) => openProcessamentoDetail(pr as ProcessamentoSummary)"
            >
                <template #visibility-control>
                    <n-dropdown
                        trigger="click"
                        :options="visibilityMenuOptions(colheitaDetail.visibility)"
                        @select="(level) => changeColheitaDetailVisibility(level as Visibility)"
                    >
                        <n-button text size="small" :loading="colheitaDetailVisSaving">
                            <template #icon>
                                <n-icon :size="16">
                                    <svg v-if="colheitaDetail.visibility === 'private'" viewBox="0 0 24 24"><path style="fill: #FFC107;" d="M12,1L3,5V11C3,16.55 6.84,21.74 12,23C17.16,21.74 21,16.55 21,11V5L12,1M12,7C13.4,7 14.8,8.1 14.8,9.5V11C15.4,11 16,11.6 16,12.3V15.8C16,16.4 15.4,17 14.7,17H9.2C8.6,17 8,16.4 8,15.7V12.2C8,11.6 8.6,11 9.2,11V9.5C9.2,8.1 10.6,7 12,7M12,8.2C11.2,8.2 10.5,8.7 10.5,9.5V11H13.5V9.5C13.5,8.7 12.8,8.2 12,8.2Z"/></svg>
                                    <svg v-else-if="colheitaDetail.visibility === 'public'" viewBox="0 0 24 24"><path style="fill: #FFC107;" d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.89 1.97 2.45 1.97 4.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"/></svg>
                                    <svg v-else viewBox="0 0 24 24"><path style="fill: #FFC107;" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm0-13c-2.76 0-5 2.24-5 5s2.24 5 5 5 5-2.24 5-5-2.24-5-5-5z"/></svg>
                                </n-icon>
                            </template>
                        </n-button>
                    </n-dropdown>
                </template>

                <template #image-extra="{ img }">
                    <n-button v-if="podeEditar"
                        circle
                        size="small"
                        type="error"
                        class="plantio-detail-slide-delete"
                        :loading="colheitaImagemDeletingId === img.id"
                        title="Excluir foto"
                        @click="removeColheitaImage(img.id)"
                    >
                        <template #icon>
                            <n-icon>
                                <svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z" /></svg>
                            </n-icon>
                        </template>
                    </n-button>
                </template>

                <template #after-gallery>
                    <input
                        ref="colheitaDetailFileInputRef"
                        type="file"
                        accept="image/*"
                        multiple
                        style="display: none;"
                        @change="onColheitaDetailFileSelected"
                    />
                    <div v-if="colheitaDetailFiles.length > 0" class="plantio-detail-add-photo">
                        <div class="multi-photo-preview">
                            <div v-for="(f, i) in colheitaDetailFiles" :key="i" class="multi-photo-thumb">
                                <img :src="colheitaDetailFilePreviews[i]" alt="" />
                                <n-button circle size="tiny" type="error" :disabled="colheitaDetailUploading" class="multi-photo-remove" @click="removeColheitaDetailFileAt(i)">✕</n-button>
                            </div>
                            <n-button v-if="podeEditar" class="multi-photo-add" :disabled="colheitaDetailUploading" @click="triggerColheitaDetailFilePicker">+</n-button>
                        </div>
                        <n-space vertical size="small" style="margin-top: 8px;">
                            <n-text depth="3" style="font-size: 0.8rem;">
                                Data {{ colheitaDetailFiles.length === 1 ? 'da foto' : `das ${colheitaDetailFiles.length} fotos` }} (opcional)
                            </n-text>
                            <n-date-picker v-model:value="colheitaDetailFileDate" type="date" :disabled="colheitaDetailUploading" format="dd/MM/yyyy" clearable />
                            <div class="foto-picker-acoes">
                                <n-button size="small" :disabled="colheitaDetailUploading" @click="clearColheitaDetailFile">Cancelar</n-button>
                                <n-button size="small" type="primary" :loading="colheitaDetailUploading" @click="handleAddColheitaDetailPhotos">
                                    Enviar {{ colheitaDetailFiles.length === 1 ? 'foto' : `${colheitaDetailFiles.length} fotos` }}
                                </n-button>
                            </div>
                        </n-space>
                    </div>
                    <div v-else style="display: flex; justify-content: center;">
                        <n-button v-if="podeEditar" type="primary" :disabled="colheitaDetailUploading" @click="triggerColheitaDetailFilePicker">
                            <n-icon style="vertical-align: middle;"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 15.2a3.2 3.2 0 0 0 0-6.4 3.2 3.2 0 0 0 0 6.4zM9 2L7.17 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2h-3.17L15 2H9zm3 15c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5z"/></svg></n-icon> <span style="font-weight: 700; margin-left: 6px;">+ foto</span>
                        </n-button>
                    </div>

                    <AdicionarVideoDoYoutube
                        v-if="colheitaDetail"
                        :attach-url="`/auth/colheitas/${colheitaDetail.id}/imagens`"
                        :disabled="colheitaDetailUploading"
                        @added="loadColheitaImagens(colheitaDetail.id)"
                    />
                </template>

                <template #quantidade-extra>
                    <n-button v-if="podeEditar"
                        text
                        size="tiny"
                        class="inline-edit-pencil"
                        title="Editar quantidade e unidade"
                        @click="startEditColheitaQty"
                    >
                        <template #icon>
                            <n-icon :size="14"><svg viewBox="0 0 24 24"><path fill="#FFC107" d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25z M20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg></n-icon>
                        </template>
                    </n-button>
                </template>

                <template #quantidade-edit>
                    <template v-if="editingColheitaQty">
                        <div class="modal-date-stamp" style="justify-content: flex-start;">
                            <span class="modal-date-stamp-label">Quantidade colhida:</span>
                        </div>
                        <n-space :wrap="false" justify="center" style="gap: 4px;">
                            <n-input
                                v-model:value="colheitaQtyInput"
                                size="small"
                                placeholder="Ex: 1.5"
                                :disabled="savingColheitaQty"
                                style="max-width: 140px;"
                                @keyup.enter="saveColheitaQty"
                                @keyup.escape="cancelEditColheitaQty"
                            />
                            <n-select
                                v-model:value="colheitaUnidadeInput"
                                size="small"
                                :options="unidadeSelectOptions"
                                :disabled="savingColheitaQty || unidades.length === 0"
                                placeholder="unidade"
                                clearable
                                filterable
                                style="width: 140px;"
                            />
                        </n-space>
                        <n-space justify="center" style="margin-top: 4px; gap: 4px;">
                            <n-button
                                size="tiny"
                                type="primary"
                                :loading="savingColheitaQty"
                                @click="saveColheitaQty"
                            >
                                Salvar
                            </n-button>
                            <n-button size="tiny" :disabled="savingColheitaQty" @click="cancelEditColheitaQty">
                                Cancelar
                            </n-button>
                        </n-space>
                    </template>
                </template>

                <template #comentario-extra="{ comentario }">
                    <n-button v-if="podeEditar"
                        circle
                        size="tiny"
                        type="error"
                        title="Excluir anotação"
                        :loading="colheitaComentarioDeletingId === comentario.id"
                        @click="removeColheitaComentario(comentario.id)"
                    >
                        <template #icon>
                            <n-icon>
                                <svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z" /></svg>
                            </n-icon>
                        </template>
                    </n-button>
                </template>

                <template #after-anotacoes>
                    <div style="display: flex; justify-content: center; margin-top: 12px;">
                        <n-button v-if="podeEditar" size="small" type="primary" @click="showColheitaAnotacaoModal = true">
                            + anotação
                        </n-button>
                    </div>
                </template>

                <template #gastos>
                    <GastosSection v-if="colheitaDetail && colheitaDetail.is_owner" tipo="colheita" :alvo-id="colheitaDetail.id" />
                </template>

                <template #plantio-empty>
                    <n-button v-if="podeEditar" type="primary" block style="margin-bottom: 12px;" @click="openPlantioModalForColheita">
                        <n-icon :size="16" style="vertical-align: middle; margin-right: 6px;"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M17,8C8,10 5.9,16.17 3.82,21.34L5.71,22L6.66,19.7C7.14,19.87 7.64,20 8,20C19,20 22,3 22,3C21,5 14,5.25 9,6.25C4,7.25 2,11.5 2,13.5C2,15.5 3.75,17.25 3.75,17.25C7,8 17,8 17,8Z"/></svg></n-icon><span style="font-weight: bold;">+ plantio</span>
                    </n-button>
                </template>

                <template #plantio-extra>
                    <n-button
                        circle
                        size="tiny"
                        type="error"
                        class="plantio-row-action"
                        title="Desvincular plantio"
                        :loading="colheitaUnlinkingPlantio"
                        @click.stop="unlinkColheitaPlantio"
                    >
                        <template #icon>
                            <n-icon>
                                <svg viewBox="0 0 24 24"><path fill="#000" d="M17 7h-4v1.9h4c1.71 0 3.1 1.39 3.1 3.1 0 1.43-.98 2.63-2.31 2.98l1.46 1.46C20.88 15.61 22 13.86 22 12c0-2.76-2.24-5-5-5zm-1 4h-2.19l2 2H16v-2zM2 4.27l3.11 3.11A4.991 4.991 0 0 0 2 12c0 2.76 2.24 5 5 5h4v-1.9H7c-1.71 0-3.1-1.39-3.1-3.1 0-1.71 1.39-3.1 3.1-3.1h1.73L10 10.1V10H8.27L2 3.73 2 4.27zM8 13h2.1l-2-2H8v2z" /></svg>
                            </n-icon>
                        </template>
                    </n-button>
                </template>

                <template #processamentos-footer>
                    <n-button v-if="podeEditar" type="primary" style="width: max-content; display: block; margin: 8px auto 0;" @click="openProcessamentoCreateForColheita(colheitaDetail.id)">
                        <n-icon :size="16" style="vertical-align: middle; margin-right: 6px;"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M5,19A1,1 0 0,0 6,20H18A1,1 0 0,0 19,19C19,18.79 18.93,18.59 18.82,18.43L13,8.35V4H11V8.35L5.18,18.43C5.07,18.59 5,18.79 5,19M6,22A3,3 0 0,1 3,19C3,18.4 3.18,17.84 3.5,17.37L9,7.81V6A1,1 0 0,1 8,5V4A2,2 0 0,1 10,2H14A2,2 0 0,1 16,4V5A1,1 0 0,1 15,6V7.81L20.5,17.37C20.82,17.84 21,18.4 21,19A3,3 0 0,1 18,22H6Z"/></svg></n-icon><span style="font-weight: bold;">+ processamento</span>
                    </n-button>
                </template>
            </ColheitaDetailView>
        </n-modal>

        <!-- Create colheita modal -->
        <n-modal v-model:show="showColheitaCreateModal" :mask-closable="!colheitaCreating">
            <n-card style="width: 480px" :bordered="false" size="huge" role="dialog" aria-modal="true">
                <template #header>
                    <div style="display: flex; align-items: center; gap: 6px;">
                        <n-icon :size="18">
                            <svg viewBox="0 0 128 128"><path fill="currentColor" d="M0 0 C3.296875 0.53515625 3.296875 0.53515625 5.296875 2.53515625 C6.26689678 7.83420087 4.20562207 10.75519272 1.33789062 14.95898438 C0.54415039 16.07950195 0.54415039 16.07950195 -0.265625 17.22265625 C-1.31780329 18.72013369 -2.36125556 20.22379261 -3.39453125 21.734375 C-3.86060791 22.39268311 -4.32668457 23.05099121 -4.80688477 23.72924805 C-6.04367848 25.68849159 -6.04367848 25.68849159 -4.703125 28.53515625 C-0.47145016 28.66011485 3.75920673 28.75012102 7.9921875 28.80981445 C9.42759948 28.8347348 10.86288757 28.868685 12.29785156 28.91235352 C25.53128917 29.30455791 33.86228461 26.3863335 43.671875 17.34765625 C52.37477225 9.47315294 52.37477225 9.47315294 58.171875 9.66015625 C62.29874084 10.32478258 65.1506234 11.70352981 68.296875 14.53515625 C68.93335292 17.25013239 68.63727469 18.91913196 67.29101562 21.35546875 C65.85224102 23.50627926 64.34371888 25.58571743 62.796875 27.66015625 C62.24950684 28.41135742 61.70213867 29.16255859 61.13818359 29.93652344 C60.03897308 31.44369836 58.93535465 32.9476693 57.82714844 34.44824219 C56.50208242 36.25530414 55.20684312 38.07693263 53.9296875 39.91796875 C47.5956538 48.96306746 42.13234268 53.61030565 31.296875 56.53515625 C28.47085627 56.99695269 25.63923737 57.29300967 22.7890625 57.5625 C22.02224152 57.63509033 21.25542053 57.70768066 20.46536255 57.7824707 C18.86073154 57.93251733 17.25607604 58.08230234 15.65139771 58.23184204 C-0.74420368 59.82420245 -12.76137474 63.15726692 -26.88671875 71.8671875 C-29.86338268 73.61717112 -32.05640008 74.63217729 -35.4296875 75.55859375 C-40.95663784 73.83059734 -42.86770046 69.18356025 -45.640625 64.34765625 C-46.22908203 63.38794922 -46.81753906 62.42824219 -47.42382812 61.43945312 C-52.42343259 53.04871159 -52.42343259 53.04871159 -51.703125 48.53515625 C-50.26293945 46.92553711 -50.26293945 46.92553711 -48.25390625 45.5625 C-47.52123535 45.05702637 -46.78856445 44.55155273 -46.03369141 44.03076172 C-43.09937538 42.14770914 -40.13651605 40.31750478 -37.15844727 38.50463867 C-27.06440065 32.2421787 -21.0608848 25.4174582 -14.703125 15.53515625 C-12.82457551 12.69486755 -10.89912176 9.89200214 -8.953125 7.09765625 C-8.529104 6.44047607 -8.10508301 5.7832959 -7.66821289 5.10620117 C-5.2822736 1.67061477 -4.2163401 0.60932341 0 0 Z" transform="translate(55.703125,53.46484375)"/><path fill="currentColor" d="M0 0 C5.43175149 0.94065488 7.86614484 5.27657509 11 9.51953125 C14.49885549 14.63854642 17.7951369 20.12283291 17 26.51953125 C15.22818943 31.72169653 12.7935934 36.02945213 8.75 39.76953125 C5.71438937 42.80514188 5.20049389 44.30915953 5 48.51953125 C6.27875 48.60203125 7.5575 48.68453125 8.875 48.76953125 C17.24658476 49.71725783 24.59656966 53.09053596 31 58.51953125 C31 59.50953125 31 60.49953125 31 61.51953125 C23.21231787 69.16164922 13.58622993 77.6899558 2.234375 77.6171875 C1.34492187 77.61396484 0.45546875 77.61074219 -0.4609375 77.60742188 C-1.84152344 77.59485352 -1.84152344 77.59485352 -3.25 77.58203125 C-4.18585938 77.57751953 -5.12171875 77.57300781 -6.0859375 77.56835938 C-8.39069041 77.55660043 -10.69531227 77.54016551 -13 77.51953125 C-11.77425668 74.23567939 -10.39720122 71.42105903 -8.4375 68.51953125 C-5.76279896 64.34121571 -5.76279896 64.34121571 -5 59.51953125 C-5.66129705 57.41502617 -6.43063704 55.4103499 -7.30859375 53.38671875 C-8 51.51953125 -8 51.51953125 -8 48.51953125 C-6.68 48.51953125 -5.36 48.51953125 -4 48.51953125 C-4.86819364 43.7926992 -5.89178446 41.31839318 -9.4375 38.01953125 C-13.89745051 33.85691078 -15.57509207 30.33454629 -16.5 24.20703125 C-15.40026686 16.09649934 -8.72731844 1.51137155 0 0 Z" transform="translate(72,-0.51953125)"/></svg>
                        </n-icon>
                        <span>+ colheita</span>
                    </div>
                </template>
                <template #header-extra>
                    <n-button text :disabled="colheitaCreating && linkingExistingColheita" @click="cancelColheitaCreate">
                        <span style="font-size: 2rem; line-height: 1; font-weight: 300;">✕</span>
                    </n-button>
                </template>
                <n-space vertical size="medium">
                    <!-- Plant selector — only when opened from bottom bar -->
                    <template v-if="globalColheitaMode">
                        <div class="plantios-list-header">
                            <span style="display: flex; align-items: center; gap: 6px;">
                                <n-icon :size="16"><span class="planta-solo-icon" /></n-icon>
                                Selecionar espécie cultivada
                            </span>
                        </div>
                        <div style="max-height: 220px; overflow-y: auto; overflow-x: hidden; display: flex; flex-direction: column;">
                            <n-empty v-if="plantas.length === 0" description="Nenhuma planta cadastrada" size="small" style="padding: 8px 0;" />
                            <div
                                v-for="p in plantas"
                                :key="p.id"
                                class="plantio-row plantio-row-clickable"
                                :style="colheitaCreateContext?.kind === 'planta' && colheitaCreateContext.plantaId === p.id ? 'background-color: rgba(24,160,88,0.15); outline: 2px solid rgba(24,160,88,0.6); outline-offset: -2px;' : ''"
                                role="button"
                                tabindex="0"
                                @click="selectGlobalColheitaPlanta(p)"
                                @keyup.enter="selectGlobalColheitaPlanta(p)"
                            >
                                <div class="plantio-row-thumb">
                                    <img v-if="p.imagem_url" :src="p.imagem_url" alt="" />
                                    <n-icon v-else :size="32" class="plantio-row-emoji-icon"><span class="planta-solo-icon" /></n-icon>
                                </div>
                                <div class="plantio-row-body">
                                    <div class="plantio-row-meta">
                                        <span class="plantio-row-date" style="font-weight: 600;">{{ p.nome ?? '(sem nome)' }}</span>
                                    </div>
                                    <div v-if="p.especie?.nome_cientifico" class="plantio-row-desc" style="font-style: italic;">{{ p.especie.nome_cientifico }}</div>
                                </div>
                            </div>
                            <div
                                class="plantio-row plantio-row-clickable"
                                role="button"
                                tabindex="0"
                                style="flex-direction: column; align-items: center; justify-content: center; gap: 3px; color: #7fe7c4; border-top: 1px dashed rgba(255,255,255,0.1); padding: 8px 0; margin-top: 60px;"
                                @click="openCreateModal"
                                @keyup.enter="openCreateModal"
                            >
                                <n-icon :size="20"><span class="planta-solo-icon" /></n-icon>
                                <span style="font-size: 0.72rem;">+ espécie cultivada</span>
                            </div>
                        </div>
                    </template>

                    <!-- Mode toggle — only when opened from plantio detail -->
                    <template v-if="colheitaCreateContext?.kind === 'plantio'">
                        <n-button-group style="width: 100%;">
                            <n-button
                                :type="colheitaFromPlantioMode === 'criar' ? 'primary' : 'default'"
                                style="flex: 1;"
                                :disabled="colheitaCreating || linkingExistingColheita"
                                @click="colheitaFromPlantioMode = 'criar'"
                            >+ Criar</n-button>
                            <n-button
                                :type="colheitaFromPlantioMode === 'vincular' ? 'primary' : 'default'"
                                style="flex: 1;"
                                :disabled="colheitaCreating || linkingExistingColheita"
                                @click="colheitaFromPlantioMode = 'vincular'"
                            >
                                <template #icon>
                                    <n-icon><svg viewBox="0 0 24 24"><path fill="currentColor" d="M3.9 12c0-1.71 1.39-3.1 3.1-3.1h4V7H7c-2.76 0-5 2.24-5 5s2.24 5 5 5h4v-1.9H7c-1.71 0-3.1-1.39-3.1-3.1zM8 13h8v-2H8v2zm9-6h-4v1.9h4c1.71 0 3.1 1.39 3.1 3.1s-1.39 3.1-3.1 3.1h-4V17h4c2.76 0 5-2.24 5-5s-2.24-5-5-5z"/></svg></n-icon>
                                </template>
                                Vincular
                            </n-button>
                        </n-button-group>

                        <template v-if="colheitaFromPlantioMode === 'vincular'">
                            <div style="margin-top: 70px; max-height: 220px; overflow-x: hidden; overflow-y: auto; display: flex; flex-direction: column;">
                                <n-empty v-if="linkableColheitasOptions.length === 0" description="Nenhuma colheita disponível" size="small" style="padding: 8px 0;" />
                                <div
                                    v-for="opt in linkableColheitasOptions"
                                    :key="opt.value"
                                    class="plantio-row plantio-row-clickable"
                                    :style="linkExistingColheitaSelectedId === opt.value ? 'background-color: rgba(24,160,88,0.15); outline: 2px solid rgba(24,160,88,0.6); outline-offset: -2px;' : ''"
                                    role="button"
                                    tabindex="0"
                                    @click="linkExistingColheitaSelectedId = linkExistingColheitaSelectedId === opt.value ? null : opt.value"
                                    @keyup.enter="linkExistingColheitaSelectedId = linkExistingColheitaSelectedId === opt.value ? null : opt.value"
                                >
                                    <div class="plantio-row-thumb">
                                        <img v-if="opt.imagem_url" :src="opt.imagem_url" alt="" />
                                        <n-icon v-else :size="32" class="plantio-row-emoji-icon"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm0-13c-2.76 0-5 2.24-5 5s2.24 5 5 5 5-2.24 5-5-2.24-5-5-5z"/></svg></n-icon>
                                    </div>
                                    <div class="plantio-row-body">
                                        <div class="plantio-row-meta">
                                            <span class="plantio-row-date">{{ opt.label }}</span>
                                            <UserChip v-if="opt.creator" :user="opt.creator" />
                                        </div>
                                    </div>
                                </div>
                            </div>
                            <n-button
                                type="primary"
                                :block="true"
                                :disabled="!linkExistingColheitaSelectedId"
                                :loading="linkingExistingColheita"
                                @click="handleLinkExistingColheitaToPlantio"
                            >
                                <template #icon>
                                    <n-icon><svg viewBox="0 0 24 24"><path fill="currentColor" d="M3.9 12c0-1.71 1.39-3.1 3.1-3.1h4V7H7c-2.76 0-5 2.24-5 5s2.24 5 5 5h4v-1.9H7c-1.71 0-3.1-1.39-3.1-3.1zM8 13h8v-2H8v2zm9-6h-4v1.9h4c1.71 0 3.1 1.39 3.1 3.1s-1.39 3.1-3.1 3.1h-4V17h4c2.76 0 5-2.24 5-5s-2.24-5-5-5z"/></svg></n-icon>
                                </template>
                                <span style="font-weight: bold;">vincular colheita</span>
                            </n-button>
                        </template>
                    </template>

                    <!-- Create form — always for from-planta, only when mode=criar for from-plantio, and only after plant chosen in global mode -->
                    <template v-if="(colheitaCreateContext?.kind !== 'plantio' || colheitaFromPlantioMode === 'criar') && (!globalColheitaMode || colheitaCreateContext !== null)">
                        <template v-if="colheitaCreateContext?.kind === 'planta' && !globalColheitaMode">
                            <n-text depth="3" style="font-size: 0.85rem;">Vincular a um plantio (opcional)</n-text>
                            <n-select
                                v-model:value="colheitaForm.linkedPlantioId"
                                :options="colheitaCreatePlantioOptions"
                                :disabled="colheitaCreating"
                                placeholder="Sem plantio (colheita avulsa)"
                                clearable
                                filterable
                            />
                        </template>

                        <div :style="{ marginTop: colheitaCreateContext?.kind === 'plantio' ? '70px' : '50px' }">
                            <n-date-picker v-model:value="colheitaForm.data" type="date" :disabled="colheitaCreating" format="dd/MM/yyyy" clearable placeholder="Selecionar Data" />
                        </div>

                        <n-text depth="3" style="font-size: 0.85rem;">Quantidade colhida (opcional)</n-text>
                        <div class="qty-row">
                            <n-input v-model:value="colheitaForm.quantidade" placeholder="Ex: 1.5" :disabled="colheitaCreating" class="qty-input" />
                            <n-select v-model:value="colheitaForm.unidadeId" :options="unidadeSelectOptions" :disabled="colheitaCreating" :loading="unidades.length === 0" placeholder="unidade" clearable filterable class="qty-unit-select" />
                        </div>

                        <input ref="colheitaFileInputRef" type="file" accept="image/*" multiple style="display: none;" @change="onColheitaFileSelected" />
                        <div v-if="colheitaFiles.length > 0" class="multi-photo-preview">
                            <div v-for="(f, i) in colheitaFiles" :key="i" class="multi-photo-thumb">
                                <img :src="colheitaFilePreviews[i]" alt="" />
                                <n-button circle size="tiny" type="error" :disabled="colheitaCreating" class="multi-photo-remove" @click="removeColheitaFileAt(i)">✕</n-button>
                            </div>
                            <n-button class="multi-photo-add" :disabled="colheitaCreating" @click="triggerColheitaFilePicker">+</n-button>
                        </div>
                        <div v-else style="display: flex; justify-content: center; margin-bottom: 50px;">
                            <n-button type="primary" :disabled="colheitaCreating" @click="triggerColheitaFilePicker">
                                <n-icon style="vertical-align: middle;"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 15.2a3.2 3.2 0 0 0 0-6.4 3.2 3.2 0 0 0 0 6.4zM9 2L7.17 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2h-3.17L15 2H9zm3 15c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5z"/></svg></n-icon> <span style="font-weight: 700; margin-left: 6px;">+ foto</span>
                            </n-button>
                        </div>
                        <n-button type="primary" style="width: max-content; display: block; margin: 0 auto;" :loading="colheitaCreating" @click="handleCreateColheita">
                            <n-icon :size="16" style="vertical-align: middle; margin-right: 6px;"><svg viewBox="0 0 128 128"><path fill="currentColor" d="M0 0 C3.296875 0.53515625 3.296875 0.53515625 5.296875 2.53515625 C6.26689678 7.83420087 4.20562207 10.75519272 1.33789062 14.95898438 C0.54415039 16.07950195 0.54415039 16.07950195 -0.265625 17.22265625 C-1.31780329 18.72013369 -2.36125556 20.22379261 -3.39453125 21.734375 C-3.86060791 22.39268311 -4.32668457 23.05099121 -4.80688477 23.72924805 C-6.04367848 25.68849159 -6.04367848 25.68849159 -4.703125 28.53515625 C-0.47145016 28.66011485 3.75920673 28.75012102 7.9921875 28.80981445 C9.42759948 28.8347348 10.86288757 28.868685 12.29785156 28.91235352 C25.53128917 29.30455791 33.86228461 26.3863335 43.671875 17.34765625 C52.37477225 9.47315294 52.37477225 9.47315294 58.171875 9.66015625 C62.29874084 10.32478258 65.1506234 11.70352981 68.296875 14.53515625 C68.93335292 17.25013239 68.63727469 18.91913196 67.29101562 21.35546875 C65.85224102 23.50627926 64.34371888 25.58571743 62.796875 27.66015625 C62.24950684 28.41135742 61.70213867 29.16255859 61.13818359 29.93652344 C60.03897308 31.44369836 58.93535465 32.9476693 57.82714844 34.44824219 C56.50208242 36.25530414 55.20684312 38.07693263 53.9296875 39.91796875 C47.5956538 48.96306746 42.13234268 53.61030565 31.296875 56.53515625 C28.47085627 56.99695269 25.63923737 57.29300967 22.7890625 57.5625 C22.02224152 57.63509033 21.25542053 57.70768066 20.46536255 57.7824707 C18.86073154 57.93251733 17.25607604 58.08230234 15.65139771 58.23184204 C-0.74420368 59.82420245 -12.76137474 63.15726692 -26.88671875 71.8671875 C-29.86338268 73.61717112 -32.05640008 74.63217729 -35.4296875 75.55859375 C-40.95663784 73.83059734 -42.86770046 69.18356025 -45.640625 64.34765625 C-46.22908203 63.38794922 -46.81753906 62.42824219 -47.42382812 61.43945312 C-52.42343259 53.04871159 -52.42343259 53.04871159 -51.703125 48.53515625 C-50.26293945 46.92553711 -50.26293945 46.92553711 -48.25390625 45.5625 C-47.52123535 45.05702637 -46.78856445 44.55155273 -46.03369141 44.03076172 C-43.09937538 42.14770914 -40.13651605 40.31750478 -37.15844727 38.50463867 C-27.06440065 32.2421787 -21.0608848 25.4174582 -14.703125 15.53515625 C-12.82457551 12.69486755 -10.89912176 9.89200214 -8.953125 7.09765625 C-8.529104 6.44047607 -8.10508301 5.7832959 -7.66821289 5.10620117 C-5.2822736 1.67061477 -4.2163401 0.60932341 0 0 Z" transform="translate(55.703125,53.46484375)"/><path fill="currentColor" d="M0 0 C5.43175149 0.94065488 7.86614484 5.27657509 11 9.51953125 C14.49885549 14.63854642 17.7951369 20.12283291 17 26.51953125 C15.22818943 31.72169653 12.7935934 36.02945213 8.75 39.76953125 C5.71438937 42.80514188 5.20049389 44.30915953 5 48.51953125 C6.27875 48.60203125 7.5575 48.68453125 8.875 48.76953125 C17.24658476 49.71725783 24.59656966 53.09053596 31 58.51953125 C31 59.50953125 31 60.49953125 31 61.51953125 C23.21231787 69.16164922 13.58622993 77.6899558 2.234375 77.6171875 C1.34492187 77.61396484 0.45546875 77.61074219 -0.4609375 77.60742188 C-1.84152344 77.59485352 -1.84152344 77.59485352 -3.25 77.58203125 C-4.18585938 77.57751953 -5.12171875 77.57300781 -6.0859375 77.56835938 C-8.39069041 77.55660043 -10.69531227 77.54016551 -13 77.51953125 C-11.77425668 74.23567939 -10.39720122 71.42105903 -8.4375 68.51953125 C-5.76279896 64.34121571 -5.76279896 64.34121571 -5 59.51953125 C-5.66129705 57.41502617 -6.43063704 55.4103499 -7.30859375 53.38671875 C-8 51.51953125 -8 51.51953125 -8 48.51953125 C-6.68 48.51953125 -5.36 48.51953125 -4 48.51953125 C-4.86819364 43.7926992 -5.89178446 41.31839318 -9.4375 38.01953125 C-13.89745051 33.85691078 -15.57509207 30.33454629 -16.5 24.20703125 C-15.40026686 16.09649934 -8.72731844 1.51137155 0 0 Z" transform="translate(72,-0.51953125)"/></svg></n-icon><span style="font-weight: bold;">+ colheita</span>
                        </n-button>
                    </template>
                </n-space>
            </n-card>
        </n-modal>

        <!-- Create plantio modal (inline, attached to the selected plant) -->
        <n-modal v-model:show="showPlantioModal" :mask-closable="!plantioCreating && !linkingExistingPlantio">
            <n-card style="width: 480px" :bordered="false" size="huge" role="dialog" aria-modal="true">
                <template #header>
                    <div style="display: flex; align-items: center; gap: 6px;">
                        <n-icon :size="18">
                            <svg viewBox="0 0 24 24"><path fill="currentColor" d="M17,8C8,10 5.9,16.17 3.82,21.34L5.71,22L6.66,19.7C7.14,19.87 7.64,20 8,20C19,20 22,3 22,3C21,5 14,5.25 9,6.25C4,7.25 2,11.5 2,13.5C2,15.5 3.75,17.25 3.75,17.25C7,8 17,8 17,8Z" /></svg>
                        </n-icon>
                        <span><span style="font-size: 1.5rem; font-weight: 800; line-height: 1;">+</span> plantio</span>
                    </div>
                </template>
                <template #header-extra>
                    <n-button text :disabled="plantioCreating || linkingExistingPlantio" @click="cancelPlantioCreate">
                        <span style="font-size: 2rem; line-height: 1; font-weight: 300;">✕</span>
                    </n-button>
                </template>
                <n-space vertical size="medium">
                    <!-- Plant selector — only when opened from bottom bar -->
                    <template v-if="globalPlantioMode">
                        <div class="plantios-list-header">
                            <span style="display: flex; align-items: center; gap: 6px;">
                                <n-icon :size="16"><span class="planta-solo-icon" /></n-icon>
                                Selecionar espécie cultivada
                            </span>
                        </div>
                        <div style="max-height: 220px; overflow-y: auto; overflow-x: hidden; display: flex; flex-direction: column;">
                            <n-empty v-if="plantas.length === 0" description="Nenhuma planta cadastrada" size="small" style="padding: 8px 0;" />
                            <div
                                v-for="p in plantas"
                                :key="p.id"
                                class="plantio-row plantio-row-clickable"
                                :style="plantioPlanta?.id === p.id ? 'background-color: rgba(24,160,88,0.15); outline: 2px solid rgba(24,160,88,0.6); outline-offset: -2px;' : ''"
                                role="button"
                                tabindex="0"
                                @click="plantioPlanta = plantioPlanta?.id === p.id ? null : p"
                                @keyup.enter="plantioPlanta = plantioPlanta?.id === p.id ? null : p"
                            >
                                <div class="plantio-row-thumb">
                                    <img v-if="p.imagem_url" :src="p.imagem_url" alt="" />
                                    <n-icon v-else :size="32" class="plantio-row-emoji-icon"><span class="planta-solo-icon" /></n-icon>
                                </div>
                                <div class="plantio-row-body">
                                    <div class="plantio-row-meta">
                                        <span class="plantio-row-date" style="font-weight: 600;">{{ p.nome ?? '(sem nome)' }}</span>
                                    </div>
                                    <div v-if="p.especie?.nome_cientifico" class="plantio-row-desc" style="font-style: italic;">{{ p.especie.nome_cientifico }}</div>
                                </div>
                            </div>
                            <div
                                class="plantio-row plantio-row-clickable"
                                role="button"
                                tabindex="0"
                                style="flex-direction: column; align-items: center; justify-content: center; gap: 3px; color: #7fe7c4; border-top: 1px dashed rgba(255,255,255,0.1); padding: 8px 0; margin-top: 60px;"
                                @click="openCreateModal"
                                @keyup.enter="openCreateModal"
                            >
                                <n-icon :size="20"><span class="planta-solo-icon" /></n-icon>
                                <span style="font-size: 0.72rem;">+ espécie cultivada</span>
                            </div>
                        </div>
                    </template>

                    <!-- Mode toggle — only when opened from colheita detail -->
                    <template v-if="colheitaToLinkPlantioId !== null">
                        <n-button-group style="width: 100%;">
                            <n-button
                                :type="plantioFromColheitaMode === 'criar' ? 'primary' : 'default'"
                                style="flex: 1;"
                                :disabled="plantioCreating || linkingExistingPlantio"
                                @click="plantioFromColheitaMode = 'criar'"
                            >+ Criar</n-button>
                            <n-button
                                :type="plantioFromColheitaMode === 'vincular' ? 'primary' : 'default'"
                                style="flex: 1;"
                                :disabled="plantioCreating || linkingExistingPlantio"
                                @click="plantioFromColheitaMode = 'vincular'"
                            >
                                <template #icon>
                                    <n-icon><svg viewBox="0 0 24 24"><path fill="currentColor" d="M3.9 12c0-1.71 1.39-3.1 3.1-3.1h4V7H7c-2.76 0-5 2.24-5 5s2.24 5 5 5h4v-1.9H7c-1.71 0-3.1-1.39-3.1-3.1zM8 13h8v-2H8v2zm9-6h-4v1.9h4c1.71 0 3.1 1.39 3.1 3.1s-1.39 3.1-3.1 3.1h-4V17h4c2.76 0 5-2.24 5-5s-2.24-5-5-5z"/></svg></n-icon>
                                </template>
                                Vincular
                            </n-button>
                        </n-button-group>

                        <template v-if="plantioFromColheitaMode === 'vincular'">
                            <div style="margin-top: 70px; max-height: 220px; overflow-x: hidden; overflow-y: auto; display: flex; flex-direction: column;">
                                <n-empty v-if="linkablePlantiosForColheitaOptions.length === 0" description="Nenhuma plantio disponível" size="small" style="padding: 8px 0;" />
                                <div
                                    v-for="opt in linkablePlantiosForColheitaOptions"
                                    :key="opt.value"
                                    class="plantio-row plantio-row-clickable"
                                    :style="linkExistingPlantioSelectedId === opt.value ? 'background-color: rgba(24,160,88,0.15); outline: 2px solid rgba(24,160,88,0.6); outline-offset: -2px;' : ''"
                                    role="button"
                                    tabindex="0"
                                    @click="linkExistingPlantioSelectedId = linkExistingPlantioSelectedId === opt.value ? null : opt.value"
                                    @keyup.enter="linkExistingPlantioSelectedId = linkExistingPlantioSelectedId === opt.value ? null : opt.value"
                                >
                                    <div class="plantio-row-thumb">
                                        <img v-if="opt.imagem_url" :src="opt.imagem_url" alt="" />
                                        <n-icon v-else :size="32" class="plantio-row-emoji-icon"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M17,8C8,10 5.9,16.17 3.82,21.34L5.71,22L6.66,19.7C7.14,19.87 7.64,20 8,20C19,20 22,3 22,3C21,5 14,5.25 9,6.25C4,7.25 2,11.5 2,13.5C2,15.5 3.75,17.25 3.75,17.25C7,8 17,8 17,8Z"/></svg></n-icon>
                                    </div>
                                    <div class="plantio-row-body">
                                        <div class="plantio-row-meta">
                                            <span class="plantio-row-date">{{ opt.label }}</span>
                                            <UserChip v-if="opt.creator" :user="opt.creator" />
                                        </div>
                                    </div>
                                </div>
                            </div>
                            <n-button
                                type="primary"
                                :block="true"
                                :disabled="!linkExistingPlantioSelectedId"
                                :loading="linkingExistingPlantio"
                                @click="handleLinkExistingPlantioToColheita"
                            >
                                <template #icon>
                                    <n-icon><svg viewBox="0 0 24 24"><path fill="currentColor" d="M3.9 12c0-1.71 1.39-3.1 3.1-3.1h4V7H7c-2.76 0-5 2.24-5 5s2.24 5 5 5h4v-1.9H7c-1.71 0-3.1-1.39-3.1-3.1zM8 13h8v-2H8v2zm9-6h-4v1.9h4c1.71 0 3.1 1.39 3.1 3.1s-1.39 3.1-3.1 3.1h-4V17h4c2.76 0 5-2.24 5-5s-2.24-5-5-5z"/></svg></n-icon>
                                </template>
                                <span style="font-weight: bold;">vincular plantio</span>
                            </n-button>
                        </template>
                    </template>

                    <!-- Create form — always for from-planta, only when mode=criar for from-colheita, and only after plant chosen in global mode -->
                    <template v-if="(colheitaToLinkPlantioId === null || plantioFromColheitaMode === 'criar') && (!globalPlantioMode || plantioPlanta !== null)">
                        <div :style="{ marginTop: colheitaToLinkPlantioId !== null ? '70px' : '50px' }">
                            <n-date-picker v-model:value="plantioForm.data" type="date" :disabled="plantioCreating" format="dd/MM/yyyy" clearable placeholder="Selecionar Data" />
                        </div>

                        <input ref="plantioFileInputRef" type="file" accept="image/*" multiple style="display: none;" @change="onPlantioFileSelected" />
                        <div v-if="plantioFiles.length > 0" class="multi-photo-preview">
                            <div v-for="(f, i) in plantioFiles" :key="i" class="multi-photo-thumb">
                                <img :src="plantioFilePreviews[i]" alt="Pré-visualização" />
                                <n-button circle size="tiny" type="error" :disabled="plantioCreating" class="multi-photo-remove" title="Remover" @click="removePlantioFileAt(i)">✕</n-button>
                            </div>
                            <n-button class="multi-photo-add" :disabled="plantioCreating" @click="triggerPlantioFilePicker">+</n-button>
                        </div>
                        <div v-else style="display: flex; justify-content: center; margin-bottom: 50px;">
                            <n-button type="primary" :disabled="plantioCreating" @click="triggerPlantioFilePicker">
                                <n-icon style="vertical-align: middle;"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 15.2a3.2 3.2 0 0 0 0-6.4 3.2 3.2 0 0 0 0 6.4zM9 2L7.17 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2h-3.17L15 2H9zm3 15c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5z"/></svg></n-icon> <span style="font-weight: 700; margin-left: 6px;">+ foto</span>
                            </n-button>
                        </div>
                        <n-button type="primary" :block="true" :loading="plantioCreating" @click="handleCreatePlantio">
                            <n-icon :size="16" style="vertical-align: middle; margin-right: 6px;"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M17,8C8,10 5.9,16.17 3.82,21.34L5.71,22L6.66,19.7C7.14,19.87 7.64,20 8,20C19,20 22,3 22,3C21,5 14,5.25 9,6.25C4,7.25 2,11.5 2,13.5C2,15.5 3.75,17.25 3.75,17.25C7,8 17,8 17,8Z"/></svg></n-icon><span style="font-weight: bold;">+ plantio</span>
                        </n-button>
                    </template>
                </n-space>
            </n-card>
        </n-modal>

        <!-- Create modal -->
        <n-modal v-model:show="showCreate" :mask-closable="!creating">
            <n-card style="width: 480px" title="Cadastrar planta" :bordered="false" size="huge" role="dialog" aria-modal="true">
                <n-space vertical size="medium">
                    <!-- ── Section 1 — shared botanical identity ─────────────── -->
                    <div class="plantios-list-header">
                        <span style="display: flex; align-items: center; gap: 6px;">
                            <svg viewBox="0 0 24 24" style="width: 18px; height: 18px;"><path fill="currentColor" d="M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M11,17H13V11H11V17M11,9H13V7H11V9Z"/></svg>
                            Que planta é essa?
                        </span>
                    </div>
                    <div style="font-size: 0.78rem; color: rgba(255,255,255,0.55); margin-top: -4px;">
                        Espécie e variedade fazem parte do banco compartilhado — outros usuários verão os mesmos dados.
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
                        <div v-else class="picker-input-wrap">
                            <n-input
                                :value="especieSearch"
                                placeholder="Buscar por nome popular ou científico"
                                :disabled="creating"
                                @update:value="onEspecieSearchInput"
                                @focus="especieDropdownOpen = true"
                            />
                            <div v-if="especieDropdownOpen && (especieSearch.trim().length >= 2 || especieResults.length > 0)" class="picker-dropdown">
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
                        <div v-else class="picker-input-wrap">
                            <n-input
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

                    <!-- ── Section 2 — your personal plant data ──────────────── -->
                    <div class="plantios-list-header" style="margin-top: 24px; border-top: 1px solid rgba(255,255,255,0.1); padding-top: 14px;">
                        <span style="display: flex; align-items: center; gap: 6px;">
                            <svg viewBox="0 0 15 15" fill="none" style="width: 18px; height: 18px;">
                                <path d="M7.5 15V7M7.5 7.5V10.5M7.5 7.5C7.5 5.29086 5.70914 3.5 3.5 3.5H0.5V6.5C0.5 8.70914 2.29086 10.5 4.5 10.5H7.5M7.5 7.5H10.5C12.7091 7.5 14.5 5.70914 14.5 3.5V0.5H11.5C9.29086 0.5 7.5 2.29086 7.5 4.5V7.5ZM7.5 7.5L11.5 3.5M7.5 10.5L3.5 6.5" stroke="currentColor"/>
                            </svg>
                            Sua planta
                        </span>
                    </div>
                    <div style="font-size: 0.78rem; color: rgba(255,255,255,0.55); margin-top: -4px;">
                        Informações pessoais — só você vê até trocar a visibilidade.
                    </div>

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

                    <input
                        ref="fileInputRef"
                        type="file"
                        accept="image/*"
                        multiple
                        style="display: none;"
                        @change="onFileSelected"
                    />
                    <div v-if="files.length > 0" class="multi-photo-preview">
                        <div v-for="(f, i) in files" :key="i" class="multi-photo-thumb">
                            <img :src="filePreviews[i]" alt="Pré-visualização" />
                            <n-button
                                circle
                                size="tiny"
                                type="error"
                                :disabled="creating"
                                class="multi-photo-remove"
                                title="Remover"
                                @click="removeFileAt(i)"
                            >
                                ✕
                            </n-button>
                        </div>
                        <n-button
                            class="multi-photo-add"
                            :disabled="creating"
                            @click="triggerFilePicker"
                        >
                            +
                        </n-button>
                    </div>
                    <div v-else style="display: flex; justify-content: center; margin-bottom: 50px;">
                        <n-button type="primary" :disabled="creating" @click="triggerFilePicker">
                            <n-icon style="vertical-align: middle;"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 15.2a3.2 3.2 0 0 0 0-6.4 3.2 3.2 0 0 0 0 6.4zM9 2L7.17 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2h-3.17L15 2H9zm3 15c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5z"/></svg></n-icon> <span style="font-weight: 700; margin-left: 6px;">+ foto</span>
                        </n-button>
                    </div>


                    <n-space justify="end">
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

        <!-- ── Cadastrar produto artesanal modal ─────────────────────────── -->
        <n-modal v-model:show="showProdutoCreate" :mask-closable="!produtoCreating">
            <n-card style="width: 92vw; max-width: 460px;" :bordered="false" size="huge" role="dialog" aria-modal="true">
                <template #header>
                    <span style="display: flex; align-items: center; gap: 6px;">
                        <n-icon :size="18"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M5.5,21C4.72,21 4.04,20.55 3.71,19.9V19.9L1.1,12.44C1.04,12.31 1,12.16 1,12A1,1 0 0,1 2,11H8.58L11.18,2.43C11.31,2.18 11.57,2 11.88,2C12.19,2 12.45,2.18 12.58,2.43L15.42,11H22A1,1 0 0,1 23,12C23,12.16 22.96,12.31 22.9,12.44L20.29,19.9C19.96,20.55 19.28,21 18.5,21H5.5M12,15A1.5,1.5 0 0,0 13.5,13.5A1.5,1.5 0 0,0 12,12A1.5,1.5 0 0,0 10.5,13.5A1.5,1.5 0 0,0 12,15Z"/></svg></n-icon>
                        <span>Cadastrar produto artesanal</span>
                    </span>
                </template>
                <template #header-extra>
                    <n-button text :disabled="produtoCreating" @click="cancelProdutoCreate">
                        <span style="font-size: 2rem; line-height: 1; font-weight: 300;">✕</span>
                    </n-button>
                </template>
                <n-space vertical size="medium" align="stretch">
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

                    <input
                        ref="produtoFileInputRef"
                        type="file"
                        accept="image/*"
                        multiple
                        style="display: none;"
                        @change="onProdutoFileSelected"
                    />
                    <div v-if="produtoFiles.length > 0" class="multi-photo-preview">
                        <div v-for="(f, i) in produtoFiles" :key="i" class="multi-photo-thumb">
                            <img :src="produtoFilePreviews[i]" alt="Pré-visualização" />
                            <n-button
                                circle
                                size="tiny"
                                type="error"
                                :disabled="produtoCreating"
                                class="multi-photo-remove"
                                title="Remover"
                                @click="removeProdutoFileAt(i)"
                            >
                                ✕
                            </n-button>
                        </div>
                        <n-button
                            class="multi-photo-add"
                            :disabled="produtoCreating"
                            @click="triggerProdutoFilePicker"
                        >
                            +
                        </n-button>
                    </div>
                    <div v-else style="display: flex; justify-content: center; margin-bottom: 50px;">
                        <n-button type="primary" :disabled="produtoCreating" @click="triggerProdutoFilePicker">
                            <n-icon style="vertical-align: middle;"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 15.2a3.2 3.2 0 0 0 0-6.4 3.2 3.2 0 0 0 0 6.4zM9 2L7.17 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2h-3.17L15 2H9zm3 15c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5z"/></svg></n-icon> <span style="font-weight: 700; margin-left: 6px;">+ foto</span>
                        </n-button>
                    </div>

                    <n-space justify="end">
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

        <!-- Plantio annotation modal -->
        <n-modal v-model:show="showPlantioAnotacaoModal" :mask-closable="!comentarioPosting">
            <n-card style="width: 440px;" :bordered="false" size="huge" role="dialog" aria-modal="true">
                <template #header>
                    <span style="display: flex; align-items: center; gap: 6px;">
                        <svg viewBox="0 0 24 24" style="width: 18px; height: 18px;"><path fill="currentColor" d="M17,8C8,10 5.9,16.17 3.82,21.34L5.71,22L6.66,19.7C7.14,19.87 7.64,20 8,20C19,20 22,3 22,3C21,5 14,5.25 9,6.25C4,7.25 2,11.5 2,13.5C2,15.5 3.75,17.25 3.75,17.25C7,8 17,8 17,8Z"/></svg>
                        <span style="font-size: 1rem; font-weight: 600;">+ anotação</span>
                    </span>
                </template>
                <template #header-extra>
                    <n-button text :disabled="comentarioPosting" @click="showPlantioAnotacaoModal = false">
                        <span style="font-size: 2rem; line-height: 1; font-weight: 300;">✕</span>
                    </n-button>
                </template>
                <n-space vertical size="medium">
                    <n-date-picker
                        v-model:value="newComentarioDate"
                        type="date"
                        :disabled="comentarioPosting"
                        format="dd/MM/yyyy"
                        placeholder="Data da anotação (opcional)"
                        clearable
                    />
                    <n-input
                        v-model:value="newComentarioText"
                        type="textarea"
                        placeholder="Escreva uma anotação sobre este plantio..."
                        :disabled="comentarioPosting"
                        :autosize="{ minRows: 3, maxRows: 8 }"
                        maxlength="5000"
                        show-count
                    />
                    <n-button
                        type="primary"
                        block
                        :loading="comentarioPosting"
                        :disabled="!newComentarioText.trim()"
                        @click="postComentario"
                    >
                        + anotação
                    </n-button>
                </n-space>
            </n-card>
        </n-modal>

        <!-- Colheita annotation modal -->
        <n-modal v-model:show="showColheitaAnotacaoModal" :mask-closable="!colheitaComentarioPosting">
            <n-card style="width: 440px;" :bordered="false" size="huge" role="dialog" aria-modal="true">
                <template #header>
                    <span style="display: flex; align-items: center; gap: 6px;">
                        <svg viewBox="0 0 128 128" style="width: 18px; height: 18px;"><path fill="currentColor" d="M0 0 C3.296875 0.53515625 3.296875 0.53515625 5.296875 2.53515625 C6.26689678 7.83420087 4.20562207 10.75519272 1.33789062 14.95898438 C0.54415039 16.07950195 0.54415039 16.07950195 -0.265625 17.22265625 C-1.31780329 18.72013369 -2.36125556 20.22379261 -3.39453125 21.734375 C-3.86060791 22.39268311 -4.32668457 23.05099121 -4.80688477 23.72924805 C-6.04367848 25.68849159 -6.04367848 25.68849159 -4.703125 28.53515625 C-0.47145016 28.66011485 3.75920673 28.75012102 7.9921875 28.80981445 C9.42759948 28.8347348 10.86288757 28.868685 12.29785156 28.91235352 C25.53128917 29.30455791 33.86228461 26.3863335 43.671875 17.34765625 C52.37477225 9.47315294 52.37477225 9.47315294 58.171875 9.66015625 C62.29874084 10.32478258 65.1506234 11.70352981 68.296875 14.53515625 C68.93335292 17.25013239 68.63727469 18.91913196 67.29101562 21.35546875 C65.85224102 23.50627926 64.34371888 25.58571743 62.796875 27.66015625 C62.24950684 28.41135742 61.70213867 29.16255859 61.13818359 29.93652344 C60.03897308 31.44369836 58.93535465 32.9476693 57.82714844 34.44824219 C56.50208242 36.25530414 55.20684312 38.07693263 53.9296875 39.91796875 C47.5956538 48.96306746 42.13234268 53.61030565 31.296875 56.53515625 C28.47085627 56.99695269 25.63923737 57.29300967 22.7890625 57.5625 C22.02224152 57.63509033 21.25542053 57.70768066 20.46536255 57.7824707 C18.86073154 57.93251733 17.25607604 58.08230234 15.65139771 58.23184204 C-0.74420368 59.82420245 -12.76137474 63.15726692 -26.88671875 71.8671875 C-29.86338268 73.61717112 -32.05640008 74.63217729 -35.4296875 75.55859375 C-40.95663784 73.83059734 -42.86770046 69.18356025 -45.640625 64.34765625 C-46.22908203 63.38794922 -46.81753906 62.42824219 -47.42382812 61.43945312 C-52.42343259 53.04871159 -52.42343259 53.04871159 -51.703125 48.53515625 C-50.26293945 46.92553711 -50.26293945 46.92553711 -48.25390625 45.5625 C-47.52123535 45.05702637 -46.78856445 44.55155273 -46.03369141 44.03076172 C-43.09937538 42.14770914 -40.13651605 40.31750478 -37.15844727 38.50463867 C-27.06440065 32.2421787 -21.0608848 25.4174582 -14.703125 15.53515625 C-12.82457551 12.69486755 -10.89912176 9.89200214 -8.953125 7.09765625 C-8.529104 6.44047607 -8.10508301 5.7832959 -7.66821289 5.10620117 C-5.2822736 1.67061477 -4.2163401 0.60932341 0 0 Z" transform="translate(55.703125,53.46484375)"/><path fill="currentColor" d="M0 0 C5.43175149 0.94065488 7.86614484 5.27657509 11 9.51953125 C14.49885549 14.63854642 17.7951369 20.12283291 17 26.51953125 C15.22818943 31.72169653 12.7935934 36.02945213 8.75 39.76953125 C5.71438937 42.80514188 5.20049389 44.30915953 5 48.51953125 C6.27875 48.60203125 7.5575 48.68453125 8.875 48.76953125 C17.24658476 49.71725783 24.59656966 53.09053596 31 58.51953125 C31 59.50953125 31 60.49953125 31 61.51953125 C23.21231787 69.16164922 13.58622993 77.6899558 2.234375 77.6171875 C1.34492187 77.61396484 0.45546875 77.61074219 -0.4609375 77.60742188 C-1.84152344 77.59485352 -1.84152344 77.59485352 -3.25 77.58203125 C-4.18585938 77.57751953 -5.12171875 77.57300781 -6.0859375 77.56835938 C-8.39069041 77.55660043 -10.69531227 77.54016551 -13 77.51953125 C-11.77425668 74.23567939 -10.39720122 71.42105903 -8.4375 68.51953125 C-5.76279896 64.34121571 -5.76279896 64.34121571 -5 59.51953125 C-5.66129705 57.41502617 -6.43063704 55.4103499 -7.30859375 53.38671875 C-8 51.51953125 -8 51.51953125 -8 48.51953125 C-6.68 48.51953125 -5.36 48.51953125 -4 48.51953125 C-4.86819364 43.7926992 -5.89178446 41.31839318 -9.4375 38.01953125 C-13.89745051 33.85691078 -15.57509207 30.33454629 -16.5 24.20703125 C-15.40026686 16.09649934 -8.72731844 1.51137155 0 0 Z" transform="translate(72,-0.51953125)"/></svg>
                        <span style="font-size: 1rem; font-weight: 600;">+ anotação</span>
                    </span>
                </template>
                <template #header-extra>
                    <n-button text :disabled="colheitaComentarioPosting" @click="showColheitaAnotacaoModal = false">
                        <span style="font-size: 2rem; line-height: 1; font-weight: 300;">✕</span>
                    </n-button>
                </template>
                <n-space vertical size="medium">
                    <n-date-picker
                        v-model:value="newColheitaComentarioDate"
                        type="date"
                        :disabled="colheitaComentarioPosting"
                        format="dd/MM/yyyy"
                        placeholder="Data da anotação (opcional)"
                        clearable
                    />
                    <n-input
                        v-model:value="newColheitaComentarioText"
                        type="textarea"
                        placeholder="Escreva uma anotação sobre esta colheita..."
                        :disabled="colheitaComentarioPosting"
                        :autosize="{ minRows: 3, maxRows: 8 }"
                        maxlength="5000"
                        show-count
                    />
                    <n-button
                        type="primary"
                        block
                        :loading="colheitaComentarioPosting"
                        :disabled="!newColheitaComentarioText.trim()"
                        @click="postColheitaComentario"
                    >
                        + anotação
                    </n-button>
                </n-space>
            </n-card>
        </n-modal>

        <!-- ── Processamento detail modal ────────────────────────────────── -->
        <n-modal v-model:show="showProcessamentoDetail" @after-leave="onProcessamentoDetailAfterLeave">
            <ProcessamentoDetailView
                v-if="processamentoDetail"
                :proc="processamentoDetail"
                :esconder-dados-semente="processamentoDetailEhFabricacao"
                :imagens="processamentoImagens"
                :imagens-loading="processamentoImagensLoading"
                :comentarios="processamentoComentarios"
                :comentarios-loading="processamentoComentariosLoading"
                :hide-fields="editingProcFields"
                :show-colheita-vinculada="false"
                closable
                @close="closeProcessamentoDetail"
                @share="shareProcessamento(processamentoDetail.id)"
            >
                <template #visibility-control>
                    <n-dropdown
                        trigger="click"
                        :options="visibilityMenuOptions(processamentoDetail.visibility)"
                        @select="(level) => changeProcDetailVisibility(level as Visibility)"
                    >
                        <n-button text size="small" :loading="procDetailVisSaving">
                            <template #icon>
                                <n-icon :size="16">
                                    <svg v-if="processamentoDetail.visibility === 'private'" viewBox="0 0 24 24"><path style="fill: #FFC107;" d="M12,1L3,5V11C3,16.55 6.84,21.74 12,23C17.16,21.74 21,16.55 21,11V5L12,1M12,7C13.4,7 14.8,8.1 14.8,9.5V11C15.4,11 16,11.6 16,12.3V15.8C16,16.4 15.4,17 14.7,17H9.2C8.6,17 8,16.4 8,15.7V12.2C8,11.6 8.6,11 9.2,11V9.5C9.2,8.1 10.6,7 12,7M12,8.2C11.2,8.2 10.5,8.7 10.5,9.5V11H13.5V9.5C13.5,8.7 12.8,8.2 12,8.2Z"/></svg>
                                    <svg v-else-if="processamentoDetail.visibility === 'public'" viewBox="0 0 24 24"><path style="fill: #FFC107;" d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.89 1.97 2.45 1.97 4.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"/></svg>
                                    <svg v-else viewBox="0 0 24 24"><path style="fill: #FFC107;" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm0-13c-2.76 0-5 2.24-5 5s2.24 5 5 5 5-2.24 5-5-2.24-5-5-5z"/></svg>
                                </n-icon>
                            </template>
                        </n-button>
                    </n-dropdown>
                </template>

                <template #image-extra="{ img }">
                    <n-button v-if="podeEditar" circle size="small" type="error" class="plantio-detail-slide-delete" :loading="procImagemDeletingId === img.id" title="Excluir foto" @click="removeProcImage(img.id)">
                        <template #icon><n-icon><svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z"/></svg></n-icon></template>
                    </n-button>
                </template>

                <template #after-gallery>
                    <input ref="procDetailFileInputRef" type="file" accept="image/*" multiple style="display: none;" @change="onProcDetailFileSelected" />
                    <div v-if="procDetailFiles.length > 0" class="plantio-detail-add-photo">
                        <div class="multi-photo-preview">
                            <div v-for="(f, i) in procDetailFiles" :key="i" class="multi-photo-thumb">
                                <img :src="procDetailFilePreviews[i]" alt="" />
                                <n-button circle size="tiny" type="error" :disabled="procDetailUploading" class="multi-photo-remove" @click="removeProcDetailFileAt(i)">✕</n-button>
                            </div>
                            <n-button class="multi-photo-add" :disabled="procDetailUploading" @click="triggerProcDetailFilePicker">+</n-button>
                        </div>
                        <n-space vertical size="small" style="margin-top: 8px;">
                            <n-date-picker v-model:value="procDetailFileDate" type="date" :disabled="procDetailUploading" format="dd/MM/yyyy" clearable />
                            <div class="foto-picker-acoes">
                                <n-button size="small" :disabled="procDetailUploading" @click="clearProcDetailFile">Cancelar</n-button>
                                <n-button size="small" type="primary" :loading="procDetailUploading" @click="handleAddProcDetailPhotos">Enviar</n-button>
                            </div>
                        </n-space>
                    </div>
                    <div v-else style="display: flex; justify-content: center;">
                        <n-button type="primary" :disabled="procDetailUploading" @click="triggerProcDetailFilePicker">
                            <n-icon style="vertical-align: middle;"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 15.2a3.2 3.2 0 0 0 0-6.4 3.2 3.2 0 0 0 0 6.4zM9 2L7.17 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2h-3.17L15 2H9zm3 15c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5z"/></svg></n-icon> <span style="font-weight: 700; margin-left: 6px;">+ foto</span>
                        </n-button>
                    </div>

                    <AdicionarVideoDoYoutube
                        v-if="processamentoDetail"
                        :attach-url="`/auth/processamentos/${processamentoDetail.id}/imagens`"
                        :disabled="procDetailUploading"
                        @added="loadProcessamentoImagens(processamentoDetail.id)"
                    />
                </template>

                <template #fields-extra>
                    <n-button v-if="podeEditar" text size="tiny" class="inline-edit-pencil" title="Editar" @click="startEditProcFields">
                        <template #icon><n-icon :size="14"><svg viewBox="0 0 24 24"><path fill="#FFC107" d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25z M20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg></n-icon></template>
                    </n-button>
                </template>

                <template #fields-edit>
                    <template v-if="editingProcFields">
                        <n-select v-model:value="procTipoInput" :options="PROCESSAMENTO_TIPOS" size="small" placeholder="Tipo" clearable filterable tag :disabled="savingProcFields" />
                        <n-space :wrap="false" style="gap: 4px;">
                            <n-input v-model:value="procTaxaInput" size="small" placeholder="Germinação % (ex: 95)" :disabled="savingProcFields" />
                            <n-input v-model:value="procLoteInput" size="small" placeholder="Lote" :disabled="savingProcFields" />
                        </n-space>
                        <n-space justify="center" style="gap: 4px;">
                            <n-button size="tiny" type="primary" :loading="savingProcFields" @click="saveProcFields">Salvar</n-button>
                            <n-button size="tiny" :disabled="savingProcFields" @click="cancelEditProcFields">Cancelar</n-button>
                        </n-space>
                        <n-text v-if="processamentoDetail && procTipoInput !== (processamentoDetail.tipo ?? null)" depth="3" style="font-size: 0.72rem;">
                            (O tipo é definido na criação e não é alterado aqui.)
                        </n-text>
                    </template>
                </template>

                <template #comentario-extra="{ comentario }">
                    <n-button v-if="podeEditar" circle size="tiny" type="error" title="Excluir anotação" :loading="procComentarioDeletingId === comentario.id" @click="removeProcComentario(comentario.id)">
                        <template #icon><n-icon><svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z"/></svg></n-icon></template>
                    </n-button>
                </template>

                <template #after-anotacoes>
                    <div style="display: flex; justify-content: center; margin-top: 12px;">
                        <n-button v-if="podeEditar" size="small" type="primary" @click="showProcAnotacaoModal = true">+ anotação</n-button>
                    </div>
                </template>

                <template #gastos>
                    <GastosSection v-if="processamentoDetail && processamentoDetail.is_owner" tipo="processamento" :alvo-id="processamentoDetail.id" />
                </template>

                <template #footer>
                    <div style="display: flex; justify-content: center; margin-top: 12px;">
                        <n-button v-if="podeEditar" size="small" type="error" tertiary @click="removeProcessamento">Excluir processamento</n-button>
                    </div>
                </template>
            </ProcessamentoDetailView>
        </n-modal>

        <!-- ── Processamento create modal (scoped to a colheita) ─────────── -->
        <n-modal v-model:show="showProcessamentoCreateModal" :mask-closable="!processamentoCreating" @after-leave="onProcessamentoCreateAfterLeave">
            <n-card style="width: 480px" :bordered="false" size="huge" role="dialog" aria-modal="true">
                <template #header>
                    <span style="display: flex; align-items: center; gap: 6px;">
                        <n-icon :size="18"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M5,19A1,1 0 0,0 6,20H18A1,1 0 0,0 19,19C19,18.79 18.93,18.59 18.82,18.43L13,8.35V4H11V8.35L5.18,18.43C5.07,18.59 5,18.79 5,19M6,22A3,3 0 0,1 3,19C3,18.4 3.18,17.84 3.5,17.37L9,7.81V6A1,1 0 0,1 8,5V4A2,2 0 0,1 10,2H14A2,2 0 0,1 16,4V5A1,1 0 0,1 15,6V7.81L20.5,17.37C20.82,17.84 21,18.4 21,19A3,3 0 0,1 18,22H6Z"/></svg></n-icon>
                        <span>+ {{ processamentoCreateProdutoId ? 'fabricação' : 'processamento' }}</span>
                    </span>
                </template>
                <template #header-extra>
                    <n-button text :disabled="processamentoCreating" @click="cancelProcessamentoCreate">
                        <span style="font-size: 2rem; line-height: 1; font-weight: 300;">✕</span>
                    </n-button>
                </template>
                <n-space vertical size="medium" align="stretch">
                    <!-- Fabricação: photos first, Mercado's anúncio-modal shape —
                         the artisan sees what they're posting before the fields. -->
                    <template v-if="processamentoCreateProdutoId">
                        <n-carousel
                            v-if="processamentoFilePreviews.length > 0"
                            :show-dots="processamentoFilePreviews.length > 1"
                            :show-arrow="processamentoFilePreviews.length > 1"
                            :autoplay="false"
                            class="novo-foto-carousel carousel-fit"
                        >
                            <div v-for="(src, i) in processamentoFilePreviews" :key="i" class="novo-foto-slide carousel-fit-slide">
                                <img :src="src" alt="Pré-visualização" />
                                <button class="novo-foto-remove" type="button" title="Remover foto" :disabled="processamentoCreating" @click="removeProcessamentoFileAt(i)">×</button>
                            </div>
                        </n-carousel>
                        <div style="display: flex; justify-content: center;">
                            <n-button :disabled="processamentoCreating" @click="triggerProcessamentoFilePicker">
                                <span style="font-weight: 700;">+ foto</span>
                            </n-button>
                        </div>
                    </template>
                    <template v-if="processamentoCreatePickColheita">
                        <n-text depth="3" style="font-size: 0.85rem;">Colheita de origem</n-text>
                        <n-select
                            v-model:value="processamentoCreateColheitaId"
                            :options="processamentoCreateColheitaOptions"
                            :disabled="processamentoCreating"
                            placeholder="Selecione a colheita"
                            :consistent-menu-width="true"
                            :menu-props="{ class: 'proc-select-menu' }"
                        />
                    </template>
                    <n-text depth="3" style="font-size: 0.85rem;">{{ processamentoCreateProdutoId ? 'Tipo de fabricação' : 'Tipo de processamento' }}</n-text>
                    <n-select v-model:value="processamentoForm.tipo" :options="PROCESSAMENTO_TIPOS" :disabled="processamentoCreating" placeholder="Selecione ou digite (opcional)" clearable filterable tag :consistent-menu-width="true" :menu-props="{ class: 'proc-select-menu' }" />
                    <n-date-picker v-model:value="processamentoForm.data" type="date" :disabled="processamentoCreating" format="dd/MM/yyyy" clearable :placeholder="processamentoCreateProdutoId ? 'Data da fabricação' : 'Data do processamento'" />
                    <!-- Seed-processing fields — meaningless for an artisanal fabricação. -->
                    <template v-if="!processamentoCreateProdutoId">
                        <n-text depth="3" style="font-size: 0.85rem;">Taxa de germinação (%) e lote (opcional)</n-text>
                        <n-space :wrap="false" style="gap: 4px;">
                            <n-input v-model:value="processamentoForm.taxa" placeholder="Ex: 95" :disabled="processamentoCreating" />
                            <n-input v-model:value="processamentoForm.lote" placeholder="Lote" :disabled="processamentoCreating" />
                        </n-space>
                    </template>
                    <n-input v-model:value="processamentoForm.descricao" type="textarea" placeholder="Descrição (opcional)" :disabled="processamentoCreating" :autosize="{ minRows: 2, maxRows: 6 }" maxlength="5000" />

                    <input ref="processamentoFileInputRef" type="file" accept="image/*" multiple style="display: none;" @change="onProcessamentoFileSelected" />
                    <div v-if="!processamentoCreateProdutoId && processamentoFiles.length > 0" class="multi-photo-preview">
                        <div v-for="(f, i) in processamentoFiles" :key="i" class="multi-photo-thumb">
                            <img :src="processamentoFilePreviews[i]" alt="" />
                            <n-button circle size="tiny" type="error" :disabled="processamentoCreating" class="multi-photo-remove" @click="removeProcessamentoFileAt(i)">✕</n-button>
                        </div>
                        <n-button class="multi-photo-add" :disabled="processamentoCreating" @click="triggerProcessamentoFilePicker">+</n-button>
                    </div>
                    <div v-else-if="!processamentoCreateProdutoId" style="display: flex; justify-content: center;">
                        <n-button :disabled="processamentoCreating" @click="triggerProcessamentoFilePicker">
                            <n-icon style="vertical-align: middle;"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 15.2a3.2 3.2 0 0 0 0-6.4 3.2 3.2 0 0 0 0 6.4zM9 2L7.17 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2h-3.17L15 2H9zm3 15c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5z"/></svg></n-icon> <span style="font-weight: 700; margin-left: 6px;">+ foto</span>
                        </n-button>
                    </div>

                    <n-button type="primary" style="width: max-content; display: block; margin: 0 auto;" :loading="processamentoCreating" :disabled="processamentoCreatePickColheita && !processamentoCreateColheitaId" @click="handleCreateProcessamento">
                        <span style="font-weight: bold;">+ {{ processamentoCreateProdutoId ? 'fabricação' : 'processamento' }}</span>
                    </n-button>
                </n-space>
            </n-card>
        </n-modal>

        <!-- ── Processamento anotação modal ──────────────────────────────── -->
        <n-modal v-model:show="showProcAnotacaoModal" :mask-closable="!procComentarioPosting">
            <n-card style="width: 440px;" :bordered="false" size="huge" role="dialog" aria-modal="true">
                <template #header>
                    <span style="font-size: 1rem; font-weight: 600;">+ anotação</span>
                </template>
                <template #header-extra>
                    <n-button text :disabled="procComentarioPosting" @click="showProcAnotacaoModal = false">
                        <span style="font-size: 2rem; line-height: 1; font-weight: 300;">✕</span>
                    </n-button>
                </template>
                <n-space vertical size="medium">
                    <n-date-picker v-model:value="newProcComentarioDate" type="date" :disabled="procComentarioPosting" format="dd/MM/yyyy" placeholder="Data da anotação (opcional)" clearable />
                    <n-input v-model:value="newProcComentarioText" type="textarea" placeholder="Escreva uma anotação sobre este processamento..." :disabled="procComentarioPosting" :autosize="{ minRows: 3, maxRows: 8 }" maxlength="5000" show-count />
                    <n-button type="primary" block :loading="procComentarioPosting" :disabled="!newProcComentarioText.trim()" @click="postProcComentario">+ anotação</n-button>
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

                    <n-space justify="end">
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

                    <n-space justify="end">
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

                    <n-space justify="end">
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
                <span>+ produto artesanal</span>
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
 * variedade, fotos, excluir/restaurar, + plantio/colheita/processamento,
 * comentários) renders against this: always in the personal context, and
 * `plantas / gerenciar` under a grupo lens. A `plantas / visualizar` member
 * reads Nossa Produção without a single button that would 403.
 */
const podeEditar = computed(() => podeGerenciar('producao'))
/** Under a grupo lens without any `plantas` grant: the list is a 403, not "empty". */
const semAcessoPlantas = computed(() => !!grupoContexto.value && permissoesProntas.value && !podeVer('producao'))
import { acessoDe, podeGerenciar, podeVer, permissoesProntas } from '../stores/GrupoPermissoes'
import AcessoTag from '../components/AcessoTag.vue'
import TituloSticky from '../components/TituloSticky.vue'
import { useBackButtonClose, topoPilhaBackClose } from '../utils/backButtonClose'
import { persistRef } from '../utils/persistState'
import { copyText, canWebShare } from '../utils/clipboard'
import { useRouter, useRoute } from 'vue-router'
import { useDialog, useMessage } from 'naive-ui'
import { api, getDeviceInfo } from '../utils/api'
import { useAuthStore } from '../stores/AuthStore'
import ENDERECO_DE_REDE_DA_API from '../environment/environment'
import UserChip from '../components/UserChip.vue'
import AdicionarVideoDoYoutube from '../components/AdicionarVideoDoYoutube.vue'
import PlantioDetailView from '../components/PlantioDetailView.vue'
import ColheitaDetailView from '../components/ColheitaDetailView.vue'
import ProcessamentoDetailView from '../components/ProcessamentoDetailView.vue'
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

interface PlantioInline {
  id: string
  planta_ou_semente_id: string | null
  data_plantio: string | null
  descricao: string | null
  visibility: Visibility
  /** @deprecated derived from visibility — kept for back-compat */
  public: boolean
  denounced: boolean
  imagem_url: string | null
  created_at: string
  /** Filled in after fetchPlantioDetail() runs on modal open. */
  creator?: { id: string; username_slug: string | null; nome: string | null } | null
  visibility_creator?: { id: string; username_slug: string | null; nome: string | null } | null
  /** Backend-computed ownership — gates owner-only UI like the gastos section. */
  is_owner?: boolean
}

const VIS_ICONS: Record<Visibility, string> = {
  private:      '🔒',
  public:       '👥',
  super_public: '🌍',
}

const VIS_PATHS: Record<Visibility, string> = {
  private:      'M12,1L3,5V11C3,16.55 6.84,21.74 12,23C17.16,21.74 21,16.55 21,11V5L12,1M12,7C13.4,7 14.8,8.1 14.8,9.5V11C15.4,11 16,11.6 16,12.3V15.8C16,16.4 15.4,17 14.7,17H9.2C8.6,17 8,16.4 8,15.7V12.2C8,11.6 8.6,11 9.2,11V9.5C9.2,8.1 10.6,7 12,7M12,8.2C11.2,8.2 10.5,8.7 10.5,9.5V11H13.5V9.5C13.5,8.7 12.8,8.2 12,8.2Z',
  public:       'M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.89 1.97 2.45 1.97 4.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z',
  super_public: 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm0-13c-2.76 0-5 2.24-5 5s2.24 5 5 5 5-2.24 5-5-2.24-5-5-5z',
}

// Masculine forms for plantio (planta is feminine).
const VIS_LABELS_M: Record<Visibility, string> = {
  private:      'Privado',
  public:       'Amigos',
  super_public: 'Público',
}

type Visibility = 'private' | 'public' | 'super_public'

interface PlantaImagemItem {
  id: string
  url: string
  principal: boolean
  creator: { id: string; username_slug: string | null; nome: string | null } | null
}

interface PlantaListItem {
  id: string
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
  /**
   * False when other users have contributed to this plant's data — in that case
   * sharing it publicly would expose third-party data without consent (LGPD /
   * Marco Civil), so the visibility dropdown locks to `private`.
   */
  can_share: boolean
  plantios: PlantioInline[]
}

/**
 * Handmade product ("produto artesanal") card — same collaborative shape as a
 * planta, but with no espécie/plantio/colheita lineage. Only photos, an
 * editable name + description, a visibility selector and a processamentos
 * section hang off it.
 */
interface ProdutoArtesanalListItem {
  id: string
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
  /** Locks visibility to `private` when other users have contributed (LGPD). */
  can_share: boolean
}

const VIS_LABELS: Record<Visibility, string> = {
  private:      'Privada',
  public:       'Amigos',
  super_public: 'Pública',
}

const VIS_TAG_TYPE: Record<Visibility, 'default' | 'info' | 'success'> = {
  private:      'default',
  public:       'info',
  super_public: 'success',
}

const VIS_DESCRIPTIONS: Record<Visibility, string> = {
  private:      'Apenas você vê esta planta.',
  public:       'Visível para amigos (seguidores mútuos).',
  super_public: 'Visível para qualquer usuário do app.',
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
const mostrarProducao = computed(() => !grupoContexto.value || !permissoesProntas.value || podeVer('producao'))
// Deep link /repasses fora da lente de grupo cai em Plantas em vez de numa
// aba que não existe; deep link /plantas sem o grant, na lente, cai em
// Finanças (a face "minha parte" existe para todo membro).
watch([mostrarRepasses, mostrarProducao, activeSubTab], () => {
    if (activeSubTab.value === 'repasses' && !mostrarRepasses.value) {
        router.replace({ name: 'plantas' })
    } else if (activeSubTab.value === 'plantas' && !mostrarProducao.value) {
        router.replace({ name: 'gastos' })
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
function handleDetailModalPopstate() {
    if (suppressPopstateClose) {
        suppressPopstateClose = false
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
    } else if (showPlantioModal.value) {
        closingDetailModalViaBack = true
        showPlantioModal.value = false
    } else if (showColheitaCreateModal.value) {
        closingDetailModalViaBack = true
        showColheitaCreateModal.value = false
    } else if (showProcessamentoCreateModal.value) {
        closingDetailModalViaBack = true
        showProcessamentoCreateModal.value = false
    } else if (showProcessamentoDetail.value) {
        closingDetailModalViaBack = true
        showProcessamentoDetail.value = false
    } else if (showColheitaDetail.value) {
        closingDetailModalViaBack = true
        showColheitaDetail.value = false
    } else if (showPlantioDetail.value) {
        closingDetailModalViaBack = true
        showPlantioDetail.value = false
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
const showCreate     = ref(false)
const creating       = ref(false)
const publicSavingId = ref<string | null>(null)

// ── Inline name + scientific-name editing on plant cards ────────────────────
const editingNomeForId        = ref<string | null>(null)
const nomeEditInput           = ref('')
const savingNomeId            = ref<string | null>(null)

const editingCientificoForId  = ref<string | null>(null)
const cientificoEditInput     = ref('')
const savingCientificoId      = ref<string | null>(null)

const editingVariedadeForId   = ref<string | null>(null)
const variedadeEditInput      = ref('')
const savingVariedadeId       = ref<string | null>(null)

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

const filteredPlantas = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  if (!q) return plantas.value
  return plantas.value.filter((p) => {
    const popular     = (p.nome ?? '').toLowerCase()
    const cientifico  = (p.especie?.nome_cientifico ?? '').toLowerCase()
    return popular.includes(q) || cientifico.includes(q)
  })
})
const form        = ref({ nome: '', descricao: '' })

// File state for the optional initial photos (multi).
const fileInputRef = ref<HTMLInputElement | null>(null)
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

const variedadeSearch   = ref('')
const variedadeResults  = ref<VariedadeOption[]>([])
const variedadeSearchLoading = ref(false)
const variedadeDropdownOpen  = ref(false)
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
    // Fetch colheitas in parallel after the plant list is loaded — they're a
    // separate endpoint per plant (plantio-linked + standalone via espécie).
    loadColheitasForAllPlantas()
    // Processamentos per plant (hang off the plant's colheitas).
    loadProcessamentosForAllPlantas()
    // Handmade products live alongside the plantas list — load them (and each
    // product's processamentos) on the same pass so both lists populate together.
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

function triggerFilePicker() {
  fileInputRef.value?.click()
}

async function onFileSelected(e: Event) {
  const target = e.target as HTMLInputElement
  // Snapshot into a static array up front: `target.files` is a *live* FileList in
  // Chrome, so the `target.value = ''` reset below (which lets the same file be
  // re-picked) would otherwise empty it before we've read the files.
  const picked = Array.from(target.files ?? [])
  if (!picked || picked.length === 0) return
  target.value = ''
  for (let i = 0; i < picked.length; i++) {
    try {
      const compressed = await compressImage(picked[i])
      files.value.push(compressed)
      filePreviews.value.push(URL.createObjectURL(compressed))
    } catch { message.error(`Erro ao processar "${picked[i].name}"`) }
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
  if (fileInputRef.value) fileInputRef.value.value = ''
}

function openCreateModal() {
  closingDetailModalViaBack = false
  form.value = { nome: '', descricao: '' }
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
  form.value = { nome: '', descricao: '' }
  selectedEspecie.value = null
  selectedVariedade.value = null
  especieSearch.value = ''
  variedadeSearch.value = ''
  clearFile()
  if (closingDetailModalViaBack) closingDetailModalViaBack = false
  else history.back()
}

async function compressImage(file: File): Promise<File> {
  const MAX_BYTES = 3 * 1024 * 1024
  // HEIC/HEIF (common on iPhones) the server can't accept, so always transcode
  // those even when they're small; web-friendly images under the cap pass as-is.
  const isHeic = /heic|heif/i.test(file.type) || /\.(heic|heif)$/i.test(file.name)
  if (file.size <= MAX_BYTES && !isHeic) return file

  // Downscale so the longest side fits a phone/desktop screen. We decode the
  // image *already scaled down* (see decodeScaled) so the full-resolution bitmap
  // is never held in memory — that full decode is what crashes the renderer on
  // Chrome for Android with big phone photos.
  const MAX_DIM = 2048
  const bitmap = await decodeScaled(file, MAX_DIM)

  const canvas = document.createElement('canvas')
  canvas.width = bitmap.width
  canvas.height = bitmap.height
  const ctx = canvas.getContext('2d')
  if (!ctx) { bitmap.close(); throw new Error('Falha ao comprimir imagem') }
  ctx.drawImage(bitmap, 0, 0)
  bitmap.close()

  // Reduce quality until under the size cap (or we hit the floor).
  let quality = 0.85
  for (;;) {
    const blob = await encodeCanvas(canvas, quality)
    if (blob && (blob.size <= MAX_BYTES || quality <= 0.3)) {
      return new File([blob], file.name.replace(/\.[^.]+$/, '.jpg'), { type: 'image/jpeg' })
    }
    if (quality <= 0.3) throw new Error('Falha ao comprimir imagem')
    quality = Math.max(0.3, quality - 0.15)
  }
}

/**
 * Decode an image file into a bitmap whose longest side is at most `maxDim`,
 * asking the browser to scale *during* decode so the full-resolution image is
 * never materialised (which OOM-crashes the renderer on Chrome for Android).
 *
 * A cheap tiny probe first establishes orientation (so we can cap the correct
 * axis), then the real scaled decode runs. Both are wrapped in timeouts so a
 * stalled decode surfaces an error instead of hanging the upload forever.
 */
async function decodeScaled(file: File, maxDim: number): Promise<ImageBitmap> {
  if (typeof createImageBitmap !== 'function') throw new Error('Navegador sem suporte a createImageBitmap')

  const probe = await withTimeout(
    createImageBitmap(file, { resizeWidth: 64, resizeQuality: 'low' }),
    5000, 'probe',
  )
  const landscape = probe.width >= probe.height
  probe.close()

  const opts: ImageBitmapOptions = landscape
    ? { resizeWidth: maxDim, resizeQuality: 'high' }
    : { resizeHeight: maxDim, resizeQuality: 'high' }
  return withTimeout(createImageBitmap(file, opts), 10000, 'decode')
}

function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
  return Promise.race([
    p,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error(`tempo esgotado (${label})`)), ms)),
  ])
}

/**
 * Encode a canvas to a JPEG Blob. `canvas.toBlob` can return null — or, on some
 * Chrome/Android builds, *never invoke its callback at all* for large canvases,
 * which silently stalls the whole upload. So we race it against a watchdog and
 * fall back to the synchronous `toDataURL` path, which is reliable everywhere.
 */
function encodeCanvas(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    let settled = false
    const finish = (b: Blob | null) => { if (!settled) { settled = true; resolve(b) } }
    const fallback = () => finish(dataUrlToBlob(canvas.toDataURL('image/jpeg', quality)))
    const timer = setTimeout(fallback, 2500)
    try {
      canvas.toBlob((b) => {
        clearTimeout(timer)
        if (b) finish(b)
        else fallback()
      }, 'image/jpeg', quality)
    } catch {
      clearTimeout(timer)
      fallback()
    }
  })
}

function dataUrlToBlob(dataUrl: string): Blob | null {
  try {
    const [head, b64] = dataUrl.split(',')
    const mime = /:(.*?);/.exec(head)?.[1] ?? 'image/jpeg'
    const bin = atob(b64)
    const arr = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i)
    return new Blob([arr], { type: mime })
  } catch { return null }
}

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

    const res = await api.post('/auth/plantas', body)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(data?.error ?? data?.details?.[0] ?? 'Erro ao cadastrar planta')
      return
    }
    message.success('Planta cadastrada!')
    cancelCreate()
    await loadPlantas()
  } catch {
    message.error('Erro de conexão')
  } finally {
    creating.value = false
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

// ── Plantio soft-delete + restore ───────────────────────────────────────────
const viewingDeletedFor       = ref<string[]>([])           // plantaIds in deleted-view mode
const deletedPlantiosByPlant  = ref<Record<string, PlantioInline[]>>({})
const deletedLoadingFor       = ref<string[]>([])           // plantaIds currently fetching
const plantioActionId         = ref<string | null>(null)    // plantioId being deleted/restored

function isViewingDeleted(plantaId: string) {
  return viewingDeletedFor.value.includes(plantaId)
}

async function toggleDeletedView(plantaId: string) {
  if (isViewingDeleted(plantaId)) {
    viewingDeletedFor.value = viewingDeletedFor.value.filter((id) => id !== plantaId)
    return
  }
  // First time switching to deleted view: fetch.
  deletedLoadingFor.value = [...deletedLoadingFor.value, plantaId]
  try {
    const res = await api.get(`/auth/plantas/${plantaId}/plantios/deleted`)
    if (!res.ok) {
      message.error('Erro ao carregar plantios excluídos')
      return
    }
    deletedPlantiosByPlant.value = {
      ...deletedPlantiosByPlant.value,
      [plantaId]: await res.json(),
    }
    viewingDeletedFor.value = [...viewingDeletedFor.value, plantaId]
  } catch {
    message.error('Erro de conexão')
  } finally {
    deletedLoadingFor.value = deletedLoadingFor.value.filter((id) => id !== plantaId)
  }
}

async function refreshDeletedFor(plantaId: string) {
  if (!isViewingDeleted(plantaId)) return
  try {
    const res = await api.get(`/auth/plantas/${plantaId}/plantios/deleted`)
    if (res.ok) {
      deletedPlantiosByPlant.value = {
        ...deletedPlantiosByPlant.value,
        [plantaId]: await res.json(),
      }
    }
  } catch { /* silent */ }
}

async function confirmDeletePlantio(plantaId: string, plantioId: string) {
  const confirmed = await new Promise<boolean>((resolve) => {
    dialog.warning({
      title: 'Excluir plantio?',
      content: 'O plantio será movido para "excluídos" e poderá ser recuperado depois.',
      positiveText: 'Excluir',
      negativeText: 'Cancelar',
      onPositiveClick: () => resolve(true),
      onNegativeClick: () => resolve(false),
      onClose:         () => resolve(false),
    })
  })
  if (!confirmed) return

  plantioActionId.value = plantioId
  try {
    const res = await api.delete(`/auth/plantios/${plantioId}`)
    if (!res.ok) {
      message.error('Erro ao excluir plantio')
      return
    }
    message.success('Plantio excluído (pode ser recuperado)')
    await loadPlantas()
    await refreshDeletedFor(plantaId)
  } catch {
    message.error('Erro de conexão')
  } finally {
    plantioActionId.value = null
  }
}

async function restorePlantio(plantaId: string, plantioId: string) {
  plantioActionId.value = plantioId
  try {
    const res = await api.put(`/auth/plantios/${plantioId}/restore`)
    if (!res.ok) {
      message.error('Erro ao restaurar plantio')
      return
    }
    message.success('Plantio restaurado')

    // Optimistic UI: drop the row from the cached deleted list immediately so
    // the user sees it disappear without waiting for the server round-trip.
    const cached = deletedPlantiosByPlant.value[plantaId]
    if (cached) {
      deletedPlantiosByPlant.value = {
        ...deletedPlantiosByPlant.value,
        [plantaId]: cached.filter((pl) => pl.id !== plantioId),
      }
    }

    // Authoritative refresh: source of truth still wins if anything diverged.
    await loadPlantas()
    await refreshDeletedFor(plantaId)
  } catch {
    message.error('Erro de conexão')
  } finally {
    plantioActionId.value = null
  }
}

// ── Plantio detail modal ────────────────────────────────────────────────────
interface UserChip {
  id: string
  username_slug: string | null
  nome: string | null
}

interface PlantioImagemFull {
  id: string
  principal: boolean
  data_da_imagem: string | null
  created_at: string
  imagem: { id: string; imagem_url: string; video_url?: string | null }
  creator: UserChip | null
}

interface PlantioComentario {
  id: string
  comentario: string
  data_do_comentario: string | null
  created_by: string
  created_at: string
  creator: UserChip | null
}

const showPlantioDetail        = ref(false)
const plantioDetail            = ref<PlantioInline | null>(null)

const plantioImagens           = ref<PlantioImagemFull[]>([])
const plantioImagensLoading    = ref(false)
const plantioComentarios       = ref<PlantioComentario[]>([])
const plantioComentariosLoading = ref(false)

const detailFileInputRef       = ref<HTMLInputElement | null>(null)
const detailFiles              = ref<File[]>([])
const detailFilePreviews       = ref<string[]>([])
const detailFileDate           = ref<number | null>(null)
const detailUploading          = ref(false)

const showPlantioAnotacaoModal  = ref(false)
const newComentarioText        = ref('')
const newComentarioDate        = ref<number | null>(null)
const comentarioPosting        = ref(false)
const comentarioDeletingId     = ref<string | null>(null)
const imagemDeletingId         = ref<string | null>(null)
const plantioDetailPublicSaving = ref(false)

async function openPlantioDetail(pl: PlantioInline) {
  guardarScrollDaLista()
  plantioDetail.value = pl
  showPlantioDetail.value = true
  plantioImagens.value = []
  plantioComentarios.value = []
  newComentarioText.value = ''
  newComentarioDate.value = null
  clearDetailFile()
  // Push a history entry so the system back button closes the modal first.
  history.pushState({ ...history.state, detailModal: 'plantio' }, '')
  // Pull the full record (which includes the creator profile) in parallel so
  // the modal's "@username" attributions can render without a second click.
  fetchPlantioDetail(pl.id)
  await Promise.all([loadDetailImagens(pl.id), loadDetailComentarios(pl.id)])
}

async function fetchPlantioDetail(plantioId: string) {
  try {
    const res = await api.get(`/auth/plantios/${plantioId}`)
    if (!res.ok) return
    const full = await res.json()
    if (plantioDetail.value && plantioDetail.value.id === plantioId) {
      plantioDetail.value = { ...plantioDetail.value, ...full }
    }
  } catch { /* silent — modal still works without the creator chip */ }
}

function closePlantioDetail() {
  // Just hide the modal here — clearing state happens after the leave
  // transition (see onPlantioDetailAfterLeave), so the modal's scroll-lock
  // cleanup runs against a fully-rendered card and the page scrolls again.
  showPlantioDetail.value = false
}

function onPlantioDetailAfterLeave() {
  void restaurarScrollDaLista()
  plantioDetail.value = null
  plantioImagens.value = []
  plantioComentarios.value = []
  clearDetailFile()
  newComentarioText.value = ''
  newComentarioDate.value = null
  // If the modal closed via UI (X / mask / Esc), pop the history entry we
  // pushed on open so the back stack stays in sync. The popstate listener
  // sets the flag so we don't double-pop when back was the trigger.
  if (closingDetailModalViaBack) closingDetailModalViaBack = false
  else history.back()
}

async function loadDetailImagens(plantioId: string) {
  plantioImagensLoading.value = true
  try {
    const res = await api.get(`/auth/plantios/${plantioId}/imagens`)
    if (res.ok) plantioImagens.value = await res.json()
  } catch {
    /* silent */
  } finally {
    plantioImagensLoading.value = false
  }
}

async function loadDetailComentarios(plantioId: string) {
  plantioComentariosLoading.value = true
  try {
    const res = await api.get(`/auth/plantios/${plantioId}/comentarios`)
    if (res.ok) plantioComentarios.value = await res.json()
  } catch {
    /* silent */
  } finally {
    plantioComentariosLoading.value = false
  }
}

function triggerDetailFilePicker() {
  detailFileInputRef.value?.click()
}

async function onDetailFileSelected(e: Event) {
  const target = e.target as HTMLInputElement
  // Snapshot into a static array up front: `target.files` is a *live* FileList in
  // Chrome, so the `target.value = ''` reset below (which lets the same file be
  // re-picked) would otherwise empty it before we've read the files.
  const picked = Array.from(target.files ?? [])
  if (!picked || picked.length === 0) return
  target.value = ''
  for (let i = 0; i < picked.length; i++) {
    try {
      const compressed = await compressImage(picked[i])
      detailFiles.value.push(compressed)
      detailFilePreviews.value.push(URL.createObjectURL(compressed))
    } catch { message.error(`Erro ao processar "${picked[i].name}"`) }
  }
}

function removeDetailFileAt(idx: number) {
  const url = detailFilePreviews.value[idx]
  if (url) URL.revokeObjectURL(url)
  detailFiles.value.splice(idx, 1)
  detailFilePreviews.value.splice(idx, 1)
}

function clearDetailFile() {
  for (const url of detailFilePreviews.value) URL.revokeObjectURL(url)
  detailFiles.value = []
  detailFilePreviews.value = []
  detailFileDate.value = null
  if (detailFileInputRef.value) detailFileInputRef.value.value = ''
}

/**
 * Upload all selected files and link each to the plantio with the same
 * data_da_imagem. We can't combine these into a single backend call (the
 * existing /plantios/:id/imagens endpoint takes one image), so we loop —
 * partial success is possible if a request fails midway. The user will see
 * the failure and the photos already saved will remain.
 */
// ── Card-thumbnail refresh after event photo changes ────────────────────────
// A photo add/remove inside an event detail modal changes the event's principal
// image, but the row thumbnail on the planta/produto card behind the modal
// comes from a separate summary collection — refresh just the collection that
// owns the event, silently (no global `loading` flip, no scroll jump). The
// summaries don't carry their parent card's id, so find the owner by scanning
// the per-card maps; fall back to a full sweep if the event isn't in any yet.
async function refreshPlantioThumbs() {
  try {
    const res = await api.get('/auth/plantas')
    if (res.ok) plantas.value = await res.json()
  } catch { /* keep the current list */ }
}

function refreshColheitaThumbs(colheitaId: string) {
  const plantaId = Object.keys(colheitasByPlanta.value)
    .find((pid) => (colheitasByPlanta.value[pid] ?? []).some((c) => c.id === colheitaId))
  return plantaId ? loadColheitasForPlanta(plantaId) : loadColheitasForAllPlantas()
}

function refreshProcessamentoThumbs(processamentoId: string) {
  const plantaId = Object.keys(processamentosByPlanta.value)
    .find((pid) => (processamentosByPlanta.value[pid] ?? []).some((pr) => pr.id === processamentoId))
  if (plantaId) return loadProcessamentosForPlanta(plantaId)
  const produtoId = Object.keys(processamentosByProduto.value)
    .find((pid) => (processamentosByProduto.value[pid] ?? []).some((pr) => pr.id === processamentoId))
  if (produtoId) return loadProcessamentosForProduto(produtoId)
  return Promise.all([loadProcessamentosForAllPlantas(), loadProcessamentosForAllProdutos()])
}

async function handleAddDetailPhotos() {
  if (detailFiles.value.length === 0 || !plantioDetail.value) return
  detailUploading.value = true
  let added = 0
  try {
    for (const f of detailFiles.value) {
      let imagemId: string
      try {
        imagemId = await uploadOneImage(f)
      } catch (err) {
        message.error(`"${f.name}": ${(err as Error).message ?? 'falha no envio'}`)
        continue
      }
      // When the user doesn't pick a date, default to today — the photo is
      // being added now, so "today" is the most useful default. Photos
      // attached at plantio CREATION still leave data_da_imagem null so they
      // can fall back to the plantio's data_plantio.
      const dateMillis = detailFileDate.value ?? Date.now()
      const body: Record<string, unknown> = {
        imagem_id: imagemId,
        data_da_imagem: localISO(dateMillis),
      }
      const linkRes = await api.post(`/auth/plantios/${plantioDetail.value.id}/imagens`, body)
      if (linkRes.ok) added++
      else message.error(`"${f.name}": falha ao vincular ao plantio`)
    }
    clearDetailFile()
    await loadDetailImagens(plantioDetail.value.id)
    if (added > 0) {
      message.success(`${added} ${added === 1 ? 'foto adicionada' : 'fotos adicionadas'}`)
      await refreshPlantioThumbs()
    }
  } catch {
    message.error('Erro de conexão')
  } finally {
    detailUploading.value = false
  }
}

async function postComentario() {
  if (!plantioDetail.value) return
  const text = newComentarioText.value.trim()
  if (!text) return
  comentarioPosting.value = true
  try {
    const body: Record<string, unknown> = { comentario: text }
    if (newComentarioDate.value) {
      body.data_do_comentario = localISO(newComentarioDate.value)
    }
    const res = await api.post(`/auth/plantios/${plantioDetail.value.id}/comentarios`, body)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(data?.error ?? 'Erro ao adicionar comentário')
      return
    }
    plantioComentarios.value = [...plantioComentarios.value, data]
    newComentarioText.value = ''
    newComentarioDate.value = null
    showPlantioAnotacaoModal.value = false
    message.success('Comentário adicionado')
  } catch {
    message.error('Erro de conexão')
  } finally {
    comentarioPosting.value = false
  }
}

async function removeComentario(comentarioId: string) {
  if (!plantioDetail.value) return
  comentarioDeletingId.value = comentarioId
  try {
    const res = await api.delete(`/auth/plantios/${plantioDetail.value.id}/comentarios/${comentarioId}`)
    if (!res.ok) {
      message.error('Erro ao excluir comentário')
      return
    }
    plantioComentarios.value = plantioComentarios.value.filter((c) => c.id !== comentarioId)
    message.success('Comentário excluído')
  } catch {
    message.error('Erro de conexão')
  } finally {
    comentarioDeletingId.value = null
  }
}

async function removePlantioImage(plantioImagemId: string) {
  if (!plantioDetail.value) return
  const confirmed = await new Promise<boolean>((resolve) => {
    dialog.warning({
      title: 'Excluir foto?',
      content: 'Esta foto será removida do plantio. Esta ação não pode ser desfeita.',
      positiveText: 'Excluir',
      negativeText: 'Cancelar',
      onPositiveClick: () => resolve(true),
      onNegativeClick: () => resolve(false),
      onClose:         () => resolve(false),
    })
  })
  if (!confirmed) return

  imagemDeletingId.value = plantioImagemId
  try {
    const res = await api.delete(`/auth/plantios/${plantioDetail.value.id}/imagens/${plantioImagemId}`)
    if (!res.ok) {
      message.error('Erro ao excluir foto')
      return
    }
    plantioImagens.value = plantioImagens.value.filter((i) => i.id !== plantioImagemId)
    message.success('Foto excluída')
    // The inline plantio row may show this photo as its principal thumbnail.
    await refreshPlantioThumbs()
  } catch {
    message.error('Erro de conexão')
  } finally {
    imagemDeletingId.value = null
  }
}

async function changePlantioDetailVisibility(next: Visibility) {
  if (!plantioDetail.value) return
  if (next === plantioDetail.value.visibility) return

  // Confirmation only when sharing more (same logic as plant change).
  const current = plantioDetail.value.visibility
  const isSharingMore =
    (current === 'private' && (next === 'public' || next === 'super_public')) ||
    (current === 'public'  && next === 'super_public')

  if (isSharingMore) {
    const ok = await new Promise<boolean>((resolve) => {
      dialog.warning({
        title:        `Mudar visibilidade do plantio para "${VIS_LABELS_M[next]}"?`,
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

  plantioDetailPublicSaving.value = true
  try {
    const res  = await api.put(`/auth/plantios/${plantioDetail.value.id}/visibility`, { visibility: next })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(data?.error ?? 'Erro ao alterar visibilidade')
      return
    }
    plantioDetail.value.visibility = data.visibility ?? next
    plantioDetail.value.public     = plantioDetail.value.visibility === 'super_public'
    message.success(`Plantio agora é ${VIS_LABELS_M[plantioDetail.value.visibility].toLowerCase()}`)
    // Refresh the modal's full state (so visibility_creator chip updates) and
    // the plant list (so the inline plantio row tag reflects the new level).
    fetchPlantioDetail(plantioDetail.value.id)
    await loadPlantas()
  } catch {
    message.error('Erro de conexão')
  } finally {
    plantioDetailPublicSaving.value = false
  }
}

// ── Inline "Cadastrar plantio" modal ────────────────────────────────────────
const showPlantioModal    = ref(false)
const globalPlantioMode   = ref(false)
const plantioCreating     = ref(false)
const plantioForm         = ref<{ data: number | null; descricao: string }>({ data: null, descricao: '' })
const plantioPlanta       = ref<PlantaListItem | null>(null)
const plantioFileInputRef = ref<HTMLInputElement | null>(null)
const plantioFiles        = ref<File[]>([])
const plantioFilePreviews = ref<string[]>([])
const plantioFromColheitaMode       = ref<'criar' | 'vincular'>('criar')
const linkExistingPlantioSelectedId = ref<string | null>(null)
const linkingExistingPlantio        = ref(false)

const plantioModalTitle = computed(
  () => `Cadastrar plantio: ${plantioPlanta.value?.nome ?? '(sem nome)'}`,
)

function openGlobalPlantioModal() {
  closingDetailModalViaBack = false
  globalPlantioMode.value = true
  plantioPlanta.value = null
  plantioForm.value = { data: null, descricao: '', visibility: 'private' as Visibility }
  plantioFromColheitaMode.value = 'criar'
  linkExistingPlantioSelectedId.value = null
  colheitaToLinkPlantioId.value = null
  clearPlantioFile()
  showPlantioModal.value = true
  history.pushState({ ...history.state, modal: 'plantio-create' }, '')
}

function openPlantioModal(p: PlantaListItem) {
  closingDetailModalViaBack = false
  globalPlantioMode.value = false
  plantioPlanta.value = p
  plantioForm.value = { data: null, descricao: '', visibility: 'private' as Visibility }
  plantioFromColheitaMode.value = 'criar'
  linkExistingPlantioSelectedId.value = null
  clearPlantioFile()
  showPlantioModal.value = true
  history.pushState({ ...history.state, modal: 'plantio-create' }, '')
}

function cancelPlantioCreate() {
  showPlantioModal.value = false
  globalPlantioMode.value = false
  plantioPlanta.value = null
  plantioForm.value = { data: null, descricao: '', visibility: 'private' as Visibility }
  plantioFromColheitaMode.value = 'criar'
  linkExistingPlantioSelectedId.value = null
  colheitaToLinkPlantioId.value = null
  clearPlantioFile()
  if (closingDetailModalViaBack) closingDetailModalViaBack = false
  else history.back()
}

function triggerPlantioFilePicker() {
  plantioFileInputRef.value?.click()
}

async function onPlantioFileSelected(e: Event) {
  const target = e.target as HTMLInputElement
  // Snapshot into a static array up front: `target.files` is a *live* FileList in
  // Chrome, so the `target.value = ''` reset below (which lets the same file be
  // re-picked) would otherwise empty it before we've read the files.
  const picked = Array.from(target.files ?? [])
  if (!picked || picked.length === 0) return
  target.value = ''
  for (let i = 0; i < picked.length; i++) {
    try {
      const compressed = await compressImage(picked[i])
      plantioFiles.value.push(compressed)
      plantioFilePreviews.value.push(URL.createObjectURL(compressed))
    } catch { message.error(`Erro ao processar "${picked[i].name}"`) }
  }
}

function removePlantioFileAt(idx: number) {
  const url = plantioFilePreviews.value[idx]
  if (url) URL.revokeObjectURL(url)
  plantioFiles.value.splice(idx, 1)
  plantioFilePreviews.value.splice(idx, 1)
}

function clearPlantioFile() {
  for (const url of plantioFilePreviews.value) URL.revokeObjectURL(url)
  plantioFiles.value = []
  plantioFilePreviews.value = []
  if (plantioFileInputRef.value) plantioFileInputRef.value.value = ''
}

async function uploadPlantioImages(): Promise<string[]> {
  const ids: string[] = []
  for (const f of plantioFiles.value) {
    ids.push(await uploadOneImage(f))
  }
  return ids
}

async function handleCreatePlantio() {
  if (!plantioPlanta.value) return
  plantioCreating.value = true
  try {
    let imagemIds: string[] = []
    try {
      imagemIds = await uploadPlantioImages()
    } catch (err) {
      message.error((err as Error).message ?? 'Erro ao enviar fotos')
      return
    }

    const body: Record<string, unknown> = { planta_ou_semente_id: plantioPlanta.value.id }
    if (plantioForm.value.data) {
      body.data_plantio = localISO(plantioForm.value.data)
    }
    if (plantioForm.value.descricao.trim()) body.descricao = plantioForm.value.descricao.trim()
    if (colheitaToLinkPlantioId.value) body.visibility = plantioForm.value.visibility
    if (imagemIds.length > 0) body.imagem_ids = imagemIds

    const res = await api.post('/auth/plantios', body)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(data?.error ?? data?.details?.[0] ?? 'Erro ao cadastrar plantio')
      return
    }
    message.success('Plantio cadastrado!')
    const newPlantioId = data?.plantio?.id as string | undefined
    cancelPlantioCreate()
    await loadPlantas()
    if (newPlantioId && colheitaToLinkPlantioId.value) {
      const colheitaId = colheitaToLinkPlantioId.value
      colheitaToLinkPlantioId.value = null
      const linkRes = await api.put(`/auth/colheitas/${colheitaId}/plantio`, { plantio_id: newPlantioId })
      if (linkRes.ok) {
        message.success('Plantio vinculado à colheita!')
        fetchColheitaDetail(colheitaId)
      }
    }
  } catch {
    message.error('Erro de conexão')
  } finally {
    plantioCreating.value = false
  }
}

function goToPlantio(plantioId: string) {
  router.push({ name: 'plantio-detail', params: { plantioId } })
}

function goToColheita(colheitaId: string) {
  router.push({ name: 'colheita-detail', params: { colheitaId } })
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
 * Build a shareable absolute URL for a plantio/colheita and either copy it to
 * the clipboard or fall back to the Web Share API on mobile. Visibility still
 * applies — the recipient must have permission to view.
 */
async function shareUrl(absoluteUrl: string, kind: 'plantio' | 'colheita') {
  const title = kind === 'plantio' ? 'Plantio' : 'Colheita'
  // Prefer the native share sheet on mobile when available (secure context only).
  if (canWebShare()) {
    try {
      await navigator.share({ title, url: absoluteUrl })
      return
    } catch (err) {
      // User cancelled or share unsupported — fall through to clipboard.
      if ((err as Error)?.name === 'AbortError') return
    }
  }
  // copyText falls back to execCommand so it also works over plain http (LAN).
  if (await copyText(absoluteUrl)) message.success('Link copiado!')
  else message.info(absoluteUrl, { duration: 10000 }) // couldn't copy — show it
}

function sharePlantio(plantioId: string) {
  const route = router.resolve({ name: 'plantio-detail', params: { plantioId } })
  shareUrl(window.location.origin + route.href, 'plantio')
}

function shareColheita(colheitaId: string) {
  const route = router.resolve({ name: 'colheita-detail', params: { colheitaId } })
  shareUrl(window.location.origin + route.href, 'colheita')
}

/**
 * Builds the 3-option dropdown for the visibility selector. The current
 * level is shown but disabled so the user knows what's active.
 */
function visibilityMenuOptions(current: Visibility, canShare: boolean = true) {
  const opts: Visibility[] = ['private', 'public', 'super_public']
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
  const sharingMore =
    (p.visibility === 'private' && (next === 'public' || next === 'super_public')) ||
    (p.visibility === 'public'  && next === 'super_public')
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
    p.public     = p.visibility === 'super_public'
    message.success(`Planta agora é ${VIS_LABELS[p.visibility].toLowerCase()}`)
  } catch {
    message.error('Erro de conexão')
  } finally {
    publicSavingId.value = null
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
  if (next !== 'public' && next !== 'super_public') return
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

function startEditCientifico(p: PlantaListItem) {
  cancelEditNome()
  editingCientificoForId.value = p.id
  cientificoEditInput.value = p.especie?.nome_cientifico ?? ''
}

function cancelEditCientifico() {
  editingCientificoForId.value = null
  cientificoEditInput.value = ''
}

async function saveCientifico(p: PlantaListItem) {
  const trimmed = cientificoEditInput.value.trim()
  if (trimmed === (p.especie?.nome_cientifico ?? '').trim()) {
    cancelEditCientifico()
    return
  }
  savingCientificoId.value = p.id
  try {
    const res = await api.put(`/auth/plantas/${p.id}/especie`, {
      especie_nome_cientifico: trimmed,
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(data?.error ?? 'Erro ao salvar nome científico')
      return
    }
    if (p.especie) {
      p.especie.id = data.especie_id
      p.especie.nome_cientifico = data.nome_cientifico
    } else {
      p.especie = { id: data.especie_id, nome_cientifico: data.nome_cientifico, variedade: null, genero: null, familia: null }
    }
    message.success('Nome científico atualizado')
    cancelEditCientifico()
  } catch {
    message.error('Erro de conexão')
  } finally {
    savingCientificoId.value = null
  }
}

function startEditVariedade(p: PlantaListItem) {
  cancelEditNome()
  cancelEditCientifico()
  editingVariedadeForId.value = p.id
  variedadeEditInput.value = p.especie?.variedade ?? ''
}

function cancelEditVariedade() {
  editingVariedadeForId.value = null
  variedadeEditInput.value = ''
}

async function saveVariedade(p: PlantaListItem) {
  const trimmed = variedadeEditInput.value.trim()
  if (trimmed === (p.especie?.variedade ?? '').trim()) {
    cancelEditVariedade()
    return
  }
  savingVariedadeId.value = p.id
  try {
    const res = await api.put(`/auth/plantas/${p.id}/especie`, {
      especie_variedade: trimmed,
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(data?.error ?? 'Erro ao salvar variedade')
      return
    }
    if (p.especie) {
      p.especie.id = data.especie_id
      p.especie.variedade = data.variedade
    } else {
      p.especie = { id: data.especie_id, variedade: data.variedade, nome_cientifico: null, genero: null, familia: null }
    }
    message.success('Variedade atualizada')
    cancelEditVariedade()
  } catch {
    message.error('Erro de conexão')
  } finally {
    savingVariedadeId.value = null
  }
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
  for (let i = 0; i < picked.length; i++) {
    try { validFiles.push(await compressImage(picked[i])) }
    catch { message.error(`Erro ao processar "${picked[i].name}"`) }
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
      content:      `“${nome}” será movida para as plantas excluídas. Você pode recuperá-la depois.`,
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
    message.success('Planta excluída — recuperável em “Plantas excluídas”')
    await loadPlantas()
  } catch {
    message.error('Erro de conexão')
  } finally {
    plantaDeletingId.value = null
  }
}

async function loadDeletedPlantas() {
  deletedLoading.value = true
  try {
    const res = await api.get('/auth/plantas/deleted')
    if (!res.ok) {
      message.error('Erro ao carregar plantas excluídas')
      return
    }
    deletedPlantas.value = await res.json()
  } catch {
    message.error('Erro de conexão')
  } finally {
    deletedLoading.value = false
  }
}

function openDeletedModal() {
  deletedModalVisible.value = true
  loadDeletedPlantas()
}

// ═══════════════════════════════════════════════════════════════════════════
//  Produtos artesanais (handmade products) — sibling of the plantas list.
//  Mirrors the planta card minus espécie/plantio/colheita: photos, editable
//  name + description, a visibility selector and a processamentos section.
// ═══════════════════════════════════════════════════════════════════════════
const produtos               = ref<ProdutoArtesanalListItem[]>([])
const produtoDeletingId      = ref<string | null>(null)
const produtoPublicSavingId  = ref<string | null>(null)

// Create modal
const showProdutoCreate      = ref(false)
const produtoCreating        = ref(false)
const produtoForm            = ref({ nome: '', descricao: '' })
const produtoFileInputRef    = ref<HTMLInputElement | null>(null)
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

// Processamentos hanging off each produto (mirrors processamentosByPlanta).
const processamentosByProduto        = ref<Record<string, ProcessamentoSummary[]>>({})
const processamentosByProdutoLoading = ref<string[]>([])
const deletedProcessamentosByProduto        = ref<Record<string, ProcessamentoSummary[]>>({})
const deletedProcessamentosByProdutoLoading = ref<string[]>([])
const viewingDeletedProcessamentosForProduto = ref<string[]>([])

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
    // Processamentos per produto — same parallel pass the plantas list does.
    loadProcessamentosForAllProdutos()
  } catch {
    message.error('Erro de conexão')
  }
}

async function loadProcessamentosForProduto(produtoId: string) {
  if (processamentosByProdutoLoading.value.includes(produtoId)) return
  processamentosByProdutoLoading.value = [...processamentosByProdutoLoading.value, produtoId]
  try {
    const res = await api.get(`/auth/produtos-artesanais/${produtoId}/processamentos`)
    if (res.ok) {
      processamentosByProduto.value = { ...processamentosByProduto.value, [produtoId]: await res.json() }
    }
  } catch { /* silent */ }
  finally {
    processamentosByProdutoLoading.value = processamentosByProdutoLoading.value.filter((id) => id !== produtoId)
  }
}

async function loadProcessamentosForAllProdutos() {
  await Promise.all(produtos.value.map((pr) => loadProcessamentosForProduto(pr.id)))
}

// ── Deleted / recover processamentos on the produto card (mirrors the planta card) ─
function isViewingDeletedProcessamentosForProduto(produtoId: string) {
  return viewingDeletedProcessamentosForProduto.value.includes(produtoId)
}

async function toggleDeletedProcessamentosViewForProduto(produtoId: string) {
  if (isViewingDeletedProcessamentosForProduto(produtoId)) {
    viewingDeletedProcessamentosForProduto.value = viewingDeletedProcessamentosForProduto.value.filter((id) => id !== produtoId)
    return
  }
  deletedProcessamentosByProdutoLoading.value = [...deletedProcessamentosByProdutoLoading.value, produtoId]
  try {
    const res = await api.get(`/auth/produtos-artesanais/${produtoId}/processamentos/deleted`)
    if (!res.ok) { message.error('Erro ao carregar processamentos excluídos'); return }
    deletedProcessamentosByProduto.value = { ...deletedProcessamentosByProduto.value, [produtoId]: await res.json() }
    viewingDeletedProcessamentosForProduto.value = [...viewingDeletedProcessamentosForProduto.value, produtoId]
  } catch { message.error('Erro de conexão') }
  finally {
    deletedProcessamentosByProdutoLoading.value = deletedProcessamentosByProdutoLoading.value.filter((id) => id !== produtoId)
  }
}

async function restoreProcessamentoForProduto(produtoId: string, processamentoId: string) {
  processamentoActionId.value = processamentoId
  try {
    const res = await api.put(`/auth/processamentos/${processamentoId}/restore`)
    if (!res.ok) { message.error('Erro ao restaurar processamento'); return }
    message.success('Processamento restaurado')
    const cached = deletedProcessamentosByProduto.value[produtoId]
    if (cached) {
      deletedProcessamentosByProduto.value = {
        ...deletedProcessamentosByProduto.value,
        [produtoId]: cached.filter((proc) => proc.id !== processamentoId),
      }
    }
    const [r1, r2] = await Promise.all([
      api.get(`/auth/produtos-artesanais/${produtoId}/processamentos`),
      api.get(`/auth/produtos-artesanais/${produtoId}/processamentos/deleted`),
    ])
    if (r1.ok) processamentosByProduto.value = { ...processamentosByProduto.value, [produtoId]: await r1.json() }
    if (r2.ok) deletedProcessamentosByProduto.value = { ...deletedProcessamentosByProduto.value, [produtoId]: await r2.json() }
  } catch { message.error('Erro de conexão') }
  finally { processamentoActionId.value = null }
}

// ── Create produto ──────────────────────────────────────────────────────────
function triggerProdutoFilePicker() {
  produtoFileInputRef.value?.click()
}

async function onProdutoFileSelected(e: Event) {
  const target = e.target as HTMLInputElement
  // Snapshot into a static array up front: `target.files` is a *live* FileList in
  // Chrome, so the `target.value = ''` reset below (which lets the same file be
  // re-picked) would otherwise empty it before we've read the files.
  const picked = Array.from(target.files ?? [])
  if (!picked || picked.length === 0) return
  target.value = ''
  for (let i = 0; i < picked.length; i++) {
    try {
      const compressed = await compressImage(picked[i])
      produtoFiles.value.push(compressed)
      produtoFilePreviews.value.push(URL.createObjectURL(compressed))
    } catch { message.error(`Erro ao processar "${picked[i].name}"`) }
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
  if (produtoFileInputRef.value) produtoFileInputRef.value.value = ''
}

function openProdutoCreateModal() {
  closingDetailModalViaBack = false
  produtoForm.value = { nome: '', descricao: '' }
  clearProdutoFile()
  showProdutoCreate.value = true
  history.pushState({ ...history.state, modal: 'produto-create' }, '')
}

function cancelProdutoCreate() {
  showProdutoCreate.value = false
  produtoForm.value = { nome: '', descricao: '' }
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

    const res = await api.post('/auth/produtos-artesanais', body)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(data?.error ?? data?.details?.[0] ?? 'Erro ao cadastrar produto artesanal')
      return
    }
    message.success('Produto artesanal cadastrado!')
    cancelProdutoCreate()
    await loadProdutos()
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
  const sharingMore =
    (pr.visibility === 'private' && (next === 'public' || next === 'super_public')) ||
    (pr.visibility === 'public'  && next === 'super_public')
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
    pr.public     = pr.visibility === 'super_public'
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
  for (let i = 0; i < picked.length; i++) {
    try { validFiles.push(await compressImage(picked[i])) }
    catch { message.error(`Erro ao processar "${picked[i].name}"`) }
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
      title:        'Excluir produto artesanal?',
      content:      `“${nome}” será excluído. Você pode recuperá-lo depois.`,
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
    message.success('Produto excluído')
    await loadProdutos()
  } catch {
    message.error('Erro de conexão')
  } finally {
    produtoDeletingId.value = null
  }
}

// ── Produto processamento: delete (reloads the produto's processamentos) ─────
async function confirmDeleteProdutoProcessamento(processamentoId: string, produtoId: string) {
  const ok = await new Promise<boolean>((resolve) => {
    dialog.warning({
      title: 'Excluir processamento?',
      content: 'O processamento será movido para "excluídos" e poderá ser recuperado depois.',
      positiveText: 'Excluir', negativeText: 'Cancelar',
      onPositiveClick: () => resolve(true), onNegativeClick: () => resolve(false), onClose: () => resolve(false),
    })
  })
  if (!ok) return
  processamentoActionId.value = processamentoId
  try {
    const res = await api.delete(`/auth/processamentos/${processamentoId}`)
    if (!res.ok) { message.error('Erro ao excluir processamento'); return }
    message.success('Processamento excluído (pode ser recuperado)')
    await loadProcessamentosForProduto(produtoId)
    if (isViewingDeletedProcessamentosForProduto(produtoId)) {
      const r = await api.get(`/auth/produtos-artesanais/${produtoId}/processamentos/deleted`)
      if (r.ok) deletedProcessamentosByProduto.value = { ...deletedProcessamentosByProduto.value, [produtoId]: await r.json() }
    }
  } catch { message.error('Erro de conexão') }
  finally { processamentoActionId.value = null }
}

async function restorePlantaCard(p: PlantaListItem) {
  plantaRestoringId.value = p.id
  try {
    const res = await api.post(`/auth/plantas/${p.id}/restaurar`, {})
    if (!res.ok) {
      message.error('Erro ao recuperar planta')
      return
    }
    message.success('Planta recuperada')
    await Promise.all([loadDeletedPlantas(), loadPlantas()])
  } catch {
    message.error('Erro de conexão')
  } finally {
    plantaRestoringId.value = null
  }
}

// ── Colheitas (Stage 3) — mirrors plantio behavior under plant cards ───────
interface ColheitaSummary {
  id: string
  especie_id: string | null
  plantio_id: string | null
  data_colheita: string | null
  quantidade_colhida: number | string | null
  unidade_id: string | null
  descricao: string | null
  visibility: Visibility
  public: boolean
  denounced: boolean
  imagem_url: string | null
  created_at: string
  plantio: {
    id: string
    data_plantio: string | null
    descricao: string | null
    visibility: Visibility
    imagem_url: string | null
    creator?: UserChip | null
  } | null
  unidade: { id: string; unidade: string } | null
  creator?: UserChip | null
  visibility_creator?: UserChip | null
  /** Backend-computed ownership — gates owner-only UI like the gastos section. */
  is_owner?: boolean
}

interface UnidadeOption {
  id: string
  unidade: string
}

interface ColheitaImagemFull {
  id: string
  principal: boolean
  data_da_imagem: string | null
  created_at: string
  imagem: { id: string; imagem_url: string; video_url?: string | null }
  creator: UserChip | null
}

interface ColheitaComentarioItem {
  id: string
  comentario: string
  data_do_comentario: string | null
  created_by: string
  created_at: string
  creator: UserChip | null
}

const colheitas             = ref<ColheitaSummary[]>([])
const colheitasLoading      = ref(false)
const deletedColheitas      = ref<ColheitaSummary[]>([])
const deletedColheitasLoading = ref(false)
const viewingDeletedColheitas = ref(false)
const colheitaActionId      = ref<string | null>(null)

// Colheitas keyed by plant id — populated when the plant card needs to render
// the Colheitas section. Loaded eagerly when plants list refreshes.
const colheitasByPlanta     = ref<Record<string, ColheitaSummary[]>>({})
const colheitasByPlantaLoading = ref<string[]>([])

// Plant-card-level "view excluded colheitas" toggle + cache.
const viewingDeletedColheitasFor   = ref<string[]>([])
const deletedColheitasByPlanta     = ref<Record<string, ColheitaSummary[]>>({})
const deletedColheitasByPlantaLoading = ref<string[]>([])

function isViewingDeletedColheitasForPlanta(plantaId: string) {
  return viewingDeletedColheitasFor.value.includes(plantaId)
}

async function toggleDeletedColheitasViewForPlanta(plantaId: string) {
  if (isViewingDeletedColheitasForPlanta(plantaId)) {
    viewingDeletedColheitasFor.value = viewingDeletedColheitasFor.value.filter((id) => id !== plantaId)
    return
  }
  deletedColheitasByPlantaLoading.value = [...deletedColheitasByPlantaLoading.value, plantaId]
  try {
    const res = await api.get(`/auth/plantas/${plantaId}/colheitas/deleted`)
    if (!res.ok) { message.error('Erro ao carregar colheitas excluídas'); return }
    deletedColheitasByPlanta.value = {
      ...deletedColheitasByPlanta.value,
      [plantaId]: await res.json(),
    }
    viewingDeletedColheitasFor.value = [...viewingDeletedColheitasFor.value, plantaId]
  } catch { message.error('Erro de conexão') }
  finally {
    deletedColheitasByPlantaLoading.value = deletedColheitasByPlantaLoading.value.filter((id) => id !== plantaId)
  }
}

async function restoreColheitaForPlanta(plantaId: string, colheitaId: string) {
  colheitaActionId.value = colheitaId
  try {
    const res = await api.put(`/auth/colheitas/${colheitaId}/restore`)
    if (!res.ok) { message.error('Erro ao restaurar colheita'); return }
    message.success('Colheita restaurada')

    // Optimistic prune from the deleted cache so the row vanishes instantly.
    const cached = deletedColheitasByPlanta.value[plantaId]
    if (cached) {
      deletedColheitasByPlanta.value = {
        ...deletedColheitasByPlanta.value,
        [plantaId]: cached.filter((c) => c.id !== colheitaId),
      }
    }

    // Authoritative refresh of both lists.
    const [r1, r2] = await Promise.all([
      api.get(`/auth/plantas/${plantaId}/colheitas`),
      api.get(`/auth/plantas/${plantaId}/colheitas/deleted`),
    ])
    if (r1.ok) {
      colheitasByPlanta.value = { ...colheitasByPlanta.value, [plantaId]: await r1.json() }
    }
    if (r2.ok) {
      deletedColheitasByPlanta.value = { ...deletedColheitasByPlanta.value, [plantaId]: await r2.json() }
    }
  } catch { message.error('Erro de conexão') }
  finally { colheitaActionId.value = null }
}

// ── Processamentos in the plant card (mirrors the colheitas-by-planta block) ─
const processamentosByPlanta        = ref<Record<string, ProcessamentoSummary[]>>({})
const processamentosByPlantaLoading = ref<string[]>([])
const processamentoActionId         = ref<string | null>(null)
const viewingDeletedProcessamentosFor    = ref<string[]>([])
const deletedProcessamentosByPlanta      = ref<Record<string, ProcessamentoSummary[]>>({})
const deletedProcessamentosByPlantaLoading = ref<string[]>([])

async function loadProcessamentosForPlanta(plantaId: string) {
  if (processamentosByPlantaLoading.value.includes(plantaId)) return
  processamentosByPlantaLoading.value = [...processamentosByPlantaLoading.value, plantaId]
  try {
    const res = await api.get(`/auth/plantas/${plantaId}/processamentos`)
    if (res.ok) {
      processamentosByPlanta.value = { ...processamentosByPlanta.value, [plantaId]: await res.json() }
    }
  } catch { /* silent */ }
  finally {
    processamentosByPlantaLoading.value = processamentosByPlantaLoading.value.filter((id) => id !== plantaId)
  }
}

async function loadProcessamentosForAllPlantas() {
  await Promise.all(plantas.value.map((p) => loadProcessamentosForPlanta(p.id)))
}

function isViewingDeletedProcessamentosForPlanta(plantaId: string) {
  return viewingDeletedProcessamentosFor.value.includes(plantaId)
}

async function toggleDeletedProcessamentosViewForPlanta(plantaId: string) {
  if (isViewingDeletedProcessamentosForPlanta(plantaId)) {
    viewingDeletedProcessamentosFor.value = viewingDeletedProcessamentosFor.value.filter((id) => id !== plantaId)
    return
  }
  deletedProcessamentosByPlantaLoading.value = [...deletedProcessamentosByPlantaLoading.value, plantaId]
  try {
    const res = await api.get(`/auth/plantas/${plantaId}/processamentos/deleted`)
    if (!res.ok) { message.error('Erro ao carregar processamentos excluídos'); return }
    deletedProcessamentosByPlanta.value = { ...deletedProcessamentosByPlanta.value, [plantaId]: await res.json() }
    viewingDeletedProcessamentosFor.value = [...viewingDeletedProcessamentosFor.value, plantaId]
  } catch { message.error('Erro de conexão') }
  finally {
    deletedProcessamentosByPlantaLoading.value = deletedProcessamentosByPlantaLoading.value.filter((id) => id !== plantaId)
  }
}

async function confirmDeleteProcessamento(processamentoId: string, plantaId: string) {
  const ok = await new Promise<boolean>((resolve) => {
    dialog.warning({
      title: 'Excluir processamento?',
      content: 'O processamento será movido para "excluídos" e poderá ser recuperado depois.',
      positiveText: 'Excluir', negativeText: 'Cancelar',
      onPositiveClick: () => resolve(true), onNegativeClick: () => resolve(false), onClose: () => resolve(false),
    })
  })
  if (!ok) return
  processamentoActionId.value = processamentoId
  try {
    const res = await api.delete(`/auth/processamentos/${processamentoId}`)
    if (!res.ok) { message.error('Erro ao excluir processamento'); return }
    message.success('Processamento excluído (pode ser recuperado)')
    await loadProcessamentosForPlanta(plantaId)
    if (isViewingDeletedProcessamentosForPlanta(plantaId)) {
      const r = await api.get(`/auth/plantas/${plantaId}/processamentos/deleted`)
      if (r.ok) deletedProcessamentosByPlanta.value = { ...deletedProcessamentosByPlanta.value, [plantaId]: await r.json() }
    }
  } catch { message.error('Erro de conexão') }
  finally { processamentoActionId.value = null }
}

async function restoreProcessamentoForPlanta(plantaId: string, processamentoId: string) {
  processamentoActionId.value = processamentoId
  try {
    const res = await api.put(`/auth/processamentos/${processamentoId}/restore`)
    if (!res.ok) { message.error('Erro ao restaurar processamento'); return }
    message.success('Processamento restaurado')
    const cached = deletedProcessamentosByPlanta.value[plantaId]
    if (cached) {
      deletedProcessamentosByPlanta.value = {
        ...deletedProcessamentosByPlanta.value,
        [plantaId]: cached.filter((pr) => pr.id !== processamentoId),
      }
    }
    const [r1, r2] = await Promise.all([
      api.get(`/auth/plantas/${plantaId}/processamentos`),
      api.get(`/auth/plantas/${plantaId}/processamentos/deleted`),
    ])
    if (r1.ok) processamentosByPlanta.value = { ...processamentosByPlanta.value, [plantaId]: await r1.json() }
    if (r2.ok) deletedProcessamentosByPlanta.value = { ...deletedProcessamentosByPlanta.value, [plantaId]: await r2.json() }
  } catch { message.error('Erro de conexão') }
  finally { processamentoActionId.value = null }
}

// Unit-of-measure catalog. Loaded once on mount.
const unidades                = ref<UnidadeOption[]>([])
const unidadeSelectOptions    = computed(() =>
  unidades.value.map((u) => ({ label: u.unidade, value: u.id })),
)

// Colheita create modal state
const showColheitaCreateModal = ref(false)
const globalColheitaMode      = ref(false)
const colheitaCreating        = ref(false)
const colheitaForm            = ref<{
  data: number | null
  quantidade: string
  unidadeId: string | null
  /** Optional — when context is 'planta', user can pick a plantio of this plant to link. */
  linkedPlantioId: string | null
  descricao: string
  visibility: Visibility
}>({
  data: null, quantidade: '', unidadeId: null, linkedPlantioId: null, descricao: '', visibility: 'private' as Visibility,
})
const colheitaFileInputRef    = ref<HTMLInputElement | null>(null)
const colheitaFiles           = ref<File[]>([])
const colheitaFilePreviews    = ref<string[]>([])

// Colheita detail modal state
const showColheitaDetail            = ref(false)
const colheitaDetail                = ref<ColheitaSummary | null>(null)
const colheitaImagens               = ref<ColheitaImagemFull[]>([])
const colheitaImagensLoading        = ref(false)
const colheitaComentarios           = ref<ColheitaComentarioItem[]>([])
const colheitaComentariosLoading    = ref(false)
const colheitaDetailFileInputRef    = ref<HTMLInputElement | null>(null)
const colheitaDetailFiles           = ref<File[]>([])
const colheitaDetailFilePreviews    = ref<string[]>([])
const colheitaDetailFileDate        = ref<number | null>(null)
const colheitaDetailUploading       = ref(false)
const colheitaImagemDeletingId      = ref<string | null>(null)
const colheitaDetailVisSaving       = ref(false)
const editingColheitaQty            = ref(false)
const colheitaQtyInput              = ref('')
const colheitaUnidadeInput          = ref<string | null>(null)
const savingColheitaQty             = ref(false)
const showColheitaAnotacaoModal     = ref(false)
const newColheitaComentarioText     = ref('')
const newColheitaComentarioDate     = ref<number | null>(null)
const colheitaComentarioPosting     = ref(false)
const colheitaComentarioDeletingId  = ref<string | null>(null)
const colheitaUnlinkingPlantio      = ref(false)

// ── Processamento (seed processing) — nested under a colheita ───────────────
interface ProcessamentoSummary {
  id: string
  colheita_id: string | null
  tipo: string | null
  data_processamento: string | null
  taxa_germinacao: number | string | null
  lote: string | null
  descricao: string | null
  visibility: Visibility
  imagem_url: string | null
  creator: { id: string; username_slug: string | null; nome: string | null } | null
}
// Suggestions only — the selects are `tag`-enabled, so users can also type a
// custom tipo (the backend accepts any label up to 30 chars).
const PROCESSAMENTO_TIPOS = [
  { label: 'Extração',      value: 'extracao' },
  { label: 'Fermentação',   value: 'fermentacao' },
  { label: 'Secagem',       value: 'secagem' },
  { label: 'Limpeza',       value: 'limpeza' },
  { label: 'Tratamento',    value: 'tratamento' },
  { label: 'Armazenamento', value: 'armazenamento' },
  { label: 'Fabricação',    value: 'fabricacao' },
  { label: 'Pintura',       value: 'pintura' },
  { label: 'Outro',         value: 'outro' },
]
const PROCESSAMENTO_TIPO_LABELS: Record<string, string> = Object.fromEntries(
  PROCESSAMENTO_TIPOS.map((t) => [t.value, t.label]),
)
// Per-colheita cache of its processamentos, loaded when a colheita modal opens.
const processamentosByColheita = ref<Record<string, ProcessamentoSummary[]>>({})
const processamentosLoadingId  = ref<string | null>(null)

// Create modal (scoped to a colheita)
const showProcessamentoCreateModal = ref(false)
const processamentoCreating        = ref(false)
const processamentoCreateColheitaId = ref<string | null>(null)
// When the create modal is launched from the planta card (not from inside a
// specific colheita) the user must pick which colheita the processamento hangs
// off of, so we show a colheita picker populated from that planta's colheitas.
const processamentoCreatePickColheita = ref(false)
const processamentoCreateColheitaOptions = ref<{ label: string; value: string }[]>([])
// When the create modal is launched from a produto-artesanal card the
// processamento hangs off the produto instead of a colheita; this holds the
// produto id for that path (mutually exclusive with the colheita id above).
const processamentoCreateProdutoId   = ref<string | null>(null)
const processamentoForm = ref<{ tipo: string | null; data: number | null; taxa: string; lote: string; descricao: string }>(
  { tipo: null, data: null, taxa: '', lote: '', descricao: '' },
)
const processamentoFileInputRef  = ref<HTMLInputElement | null>(null)
const processamentoFiles         = ref<File[]>([])
const processamentoFilePreviews  = ref<string[]>([])

// Detail modal
const showProcessamentoDetail   = ref(false)
const processamentoDetail       = ref<any | null>(null)
const processamentoImagens      = ref<any[]>([])
const processamentoImagensLoading = ref(false)
const processamentoComentarios  = ref<any[]>([])
const processamentoComentariosLoading = ref(false)
const procDetailFileInputRef    = ref<HTMLInputElement | null>(null)
const procDetailFiles           = ref<File[]>([])
const procDetailFilePreviews    = ref<string[]>([])
const procDetailFileDate        = ref<number | null>(null)
const procDetailUploading       = ref(false)
const procImagemDeletingId      = ref<string | null>(null)
const procDetailVisSaving       = ref(false)
const editingProcFields         = ref(false)
const procTipoInput             = ref<string | null>(null)
const procTaxaInput             = ref('')
const procLoteInput             = ref('')
const savingProcFields          = ref(false)
const showProcAnotacaoModal     = ref(false)
const newProcComentarioText     = ref('')
const newProcComentarioDate     = ref<number | null>(null)
const procComentarioPosting     = ref(false)
const procComentarioDeletingId  = ref<string | null>(null)

const linkPlantioSelectedId         = ref<string | null>(null)
const linkingPlantio                = ref(false)
const loadingLinkablePlantios       = ref(false)
const linkablePlantios              = ref<{ id: string; especie_id: string | null; data_plantio: string | null; descricao: string | null; imagem_url: string | null; creator: { id: string; username_slug: string | null; nome: string | null } | null }[]>([])

const linkablePlantiosOptions = computed(() =>
  linkablePlantios.value.map((pl) => ({
    label: pl.data_plantio
      ? new Date(pl.data_plantio).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', timeZone: 'UTC' })
      : 'Sem data',
    value: pl.id,
    imagem_url: pl.imagem_url,
    creator: pl.creator,
  }))
)

function renderSelectOption(option: any, emoji: string) {
  return h('div', { style: 'display: flex; align-items: center; gap: 8px; padding: 2px 0;' }, [
    option.imagem_url
      ? h('img', { src: option.imagem_url, style: 'width: 32px; height: 32px; object-fit: cover; border-radius: 4px; flex-shrink: 0;' })
      : h('span', { style: 'font-size: 1.1rem; width: 32px; text-align: center; flex-shrink: 0;' }, emoji),
    h('div', { style: 'display: flex; flex-direction: column; min-width: 0;' }, [
      h('span', { style: 'font-size: 0.85rem; font-weight: 500;' }, option.label),
      option.creator?.username_slug
        ? h('span', { style: 'font-size: 0.75rem; color: rgba(255,255,255,0.5);' }, `@${option.creator.username_slug}`)
        : null,
    ]),
  ])
}

/** Load colheitas for a given plant card (plantio-linked + standalone-by-espécie). */
async function loadColheitasForPlanta(plantaId: string) {
  if (colheitasByPlantaLoading.value.includes(plantaId)) return
  colheitasByPlantaLoading.value = [...colheitasByPlantaLoading.value, plantaId]
  try {
    const res = await api.get(`/auth/plantas/${plantaId}/colheitas`)
    if (res.ok) {
      colheitasByPlanta.value = {
        ...colheitasByPlanta.value,
        [plantaId]: await res.json(),
      }
    }
  } catch { /* silent */ }
  finally {
    colheitasByPlantaLoading.value = colheitasByPlantaLoading.value.filter((id) => id !== plantaId)
  }
}

/** After loadPlantas refreshes the list, fetch each plant's colheitas in parallel. */
async function loadColheitasForAllPlantas() {
  await Promise.all(plantas.value.map((p) => loadColheitasForPlanta(p.id)))
}

// Load colheitas whenever the plantio detail modal opens / refreshes.
async function loadColheitas() {
  if (!plantioDetail.value) return
  colheitasLoading.value = true
  try {
    const res = await api.get(`/auth/plantios/${plantioDetail.value.id}/colheitas`)
    if (res.ok) colheitas.value = await res.json()
  } catch { /* silent */ }
  finally { colheitasLoading.value = false }
}

async function toggleDeletedColheitasView() {
  if (!plantioDetail.value) return
  if (viewingDeletedColheitas.value) {
    viewingDeletedColheitas.value = false
    return
  }
  deletedColheitasLoading.value = true
  try {
    const res = await api.get(`/auth/plantios/${plantioDetail.value.id}/colheitas/deleted`)
    if (!res.ok) { message.error('Erro ao carregar colheitas excluídas'); return }
    deletedColheitas.value = await res.json()
    viewingDeletedColheitas.value = true
  } catch { message.error('Erro de conexão') }
  finally { deletedColheitasLoading.value = false }
}

// ── Colheita create ────────────────────────────────────────────────────────
function triggerColheitaFilePicker() { colheitaFileInputRef.value?.click() }

async function onColheitaFileSelected(e: Event) {
  const target = e.target as HTMLInputElement
  // Snapshot into a static array up front: `target.files` is a *live* FileList in
  // Chrome, so the `target.value = ''` reset below (which lets the same file be
  // re-picked) would otherwise empty it before we've read the files.
  const picked = Array.from(target.files ?? [])
  if (!picked || picked.length === 0) return
  target.value = ''
  for (let i = 0; i < picked.length; i++) {
    try {
      const compressed = await compressImage(picked[i])
      colheitaFiles.value.push(compressed)
      colheitaFilePreviews.value.push(URL.createObjectURL(compressed))
    } catch { message.error(`Erro ao processar "${picked[i].name}"`) }
  }
}

function removeColheitaFileAt(idx: number) {
  const url = colheitaFilePreviews.value[idx]
  if (url) URL.revokeObjectURL(url)
  colheitaFiles.value.splice(idx, 1)
  colheitaFilePreviews.value.splice(idx, 1)
}

function clearColheitaFiles() {
  for (const u of colheitaFilePreviews.value) URL.revokeObjectURL(u)
  colheitaFiles.value = []
  colheitaFilePreviews.value = []
  if (colheitaFileInputRef.value) colheitaFileInputRef.value.value = ''
}

/** Source context for the colheita create flow.
 *  - { plantio } → linked to that plantio (also inherits its plant indirectly)
 *  - { planta }  → standalone colheita matching the plant's espécie
 */
type ColheitaCreateContext =
  | { kind: 'plantio'; plantioId: string; plantioDate: string | null; plantaName: string | null; plantaId: string | null }
  | { kind: 'planta';  plantaId: string;  especieId: string;          plantaName: string | null }

const colheitaCreateContext = ref<ColheitaCreateContext | null>(null)

// ── Survive a page reload (sessionStorage) ──────────────────────────────────
// Keep whatever modal the user had open — and everything typed/loaded into it —
// across an F5. Detail modals persist their record + sub-data so they re-render
// instantly; create/edit modals persist their form + parent context. The
// matching history entries are re-pushed in onMounted so each modal's close-time
// history.back() balances (see restoreOpenModalHistory below).
// Detail modals + their data:
persistRef('mp:plantioDetail:show', showPlantioDetail)
persistRef('mp:plantioDetail:rec', plantioDetail)
persistRef('mp:plantioDetail:imgs', plantioImagens)
persistRef('mp:plantioDetail:coments', plantioComentarios)
persistRef('mp:plantioDetail:colheitas', colheitas)
persistRef('mp:colheitaDetail:show', showColheitaDetail)
persistRef('mp:colheitaDetail:rec', colheitaDetail)
persistRef('mp:colheitaDetail:imgs', colheitaImagens)
persistRef('mp:colheitaDetail:coments', colheitaComentarios)
persistRef('mp:colheitaDetail:procs', processamentosByColheita)
persistRef('mp:procDetail:show', showProcessamentoDetail)
persistRef('mp:procDetail:rec', processamentoDetail)
persistRef('mp:procDetail:imgs', processamentoImagens)
persistRef('mp:procDetail:coments', processamentoComentarios)
// Anotação sub-modals (the text being typed):
persistRef('mp:plantioAnotacao:show', showPlantioAnotacaoModal)
persistRef('mp:colheitaAnotacao:show', showColheitaAnotacaoModal)
persistRef('mp:colheitaAnotacao:text', newColheitaComentarioText)
persistRef('mp:colheitaAnotacao:date', newColheitaComentarioDate)
persistRef('mp:procAnotacao:show', showProcAnotacaoModal)
persistRef('mp:procAnotacao:text', newProcComentarioText)
persistRef('mp:procAnotacao:date', newProcComentarioDate)
// Create / edit modals + their form + parent context:
persistRef('mp:create:show', showCreate)
persistRef('mp:create:form', form)
persistRef('mp:create:especie', selectedEspecie)
persistRef('mp:create:variedade', selectedVariedade)
persistRef('mp:produtoCreate:show', showProdutoCreate)
persistRef('mp:produtoCreate:form', produtoForm)
persistRef('mp:plantioCreate:show', showPlantioModal)
persistRef('mp:plantioCreate:planta', plantioPlanta)
persistRef('mp:plantioCreate:form', plantioForm)
persistRef('mp:colheitaCreate:show', showColheitaCreateModal)
persistRef('mp:colheitaCreate:ctx', colheitaCreateContext)
persistRef('mp:colheitaCreate:form', colheitaForm)
persistRef('mp:procCreate:show', showProcessamentoCreateModal)
persistRef('mp:procCreate:pick', processamentoCreatePickColheita)
persistRef('mp:procCreate:colheitaId', processamentoCreateColheitaId)
// Without this, restoring a fabricação-create after F5 fell back to the seed
// layout AND handleCreateProcessamento bailed (neither id set) — stuck modal.
persistRef('mp:procCreate:produtoId', processamentoCreateProdutoId)
persistRef('mp:procCreate:form', processamentoForm)
persistRef('mp:novaEspecie:show', showNovaEspecieModal)
persistRef('mp:novaEspecie:form', novaEspecieForm)
persistRef('mp:novaVariedade:show', showNovaVariedadeModal)
persistRef('mp:novaVariedade:form', novaVariedadeForm)
persistRef('mp:plantaNovaVariedade:show', showPlantaNovaVariedadeModal)
persistRef('mp:plantaNovaVariedade:form', plantaNovaVariedadeForm)
persistRef('mp:deleted:show', deletedModalVisible)

// Each modal's open() pushes a history entry that its close() consumes via
// history.back(); a reload restored the modal flags but not those entries, so
// re-push one per restored-open modal to keep that bookkeeping balanced.
function restoreOpenModalHistory() {
  const openCount =
    [
      deletedModalVisible.value,
      showCreate.value, showProdutoCreate.value, showNovaEspecieModal.value, showNovaVariedadeModal.value,
      showPlantaNovaVariedadeModal.value,
      showPlantioModal.value, showColheitaCreateModal.value, showProcessamentoCreateModal.value,
      showPlantioDetail.value, showColheitaDetail.value, showProcessamentoDetail.value,
      showPlantioAnotacaoModal.value, showColheitaAnotacaoModal.value, showProcAnotacaoModal.value,
    ].filter(Boolean).length
  for (let i = 0; i < openCount; i++) {
    history.pushState({ ...history.state, modal: 'restored' }, '')
  }
}
onMounted(restoreOpenModalHistory)

/**
 * Plantios available for linking when the user opens the standalone (planta-context)
 * colheita modal. Empty when context is plantio-bound or no plant is selected.
 */
const colheitaCreatePlantioOptions = computed(() => {
  const ctx = colheitaCreateContext.value
  if (!ctx || ctx.kind !== 'planta') return []
  const planta = plantas.value.find((p) => p.id === ctx.plantaId)
  if (!planta) return []
  return planta.plantios.map((pl) => ({
    label: pl.data_plantio
      ? new Date(pl.data_plantio).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', timeZone: 'UTC' })
      : 'sem data',
    value: pl.id,
    imagem_url: pl.imagem_url,
    creator: pl.creator,
  }))
})



/** Standalone colheitas (no plantio) of the same plant — shown in "link existing" mode. */
const linkableColheitasOptions = computed(() => {
  const ctx = colheitaCreateContext.value
  if (!ctx || ctx.kind !== 'plantio' || !ctx.plantaId) return []
  const list = colheitasByPlanta.value[ctx.plantaId] ?? []
  return list
    .filter((c) => c.plantio_id === null)
    .map((c) => ({
      label: c.data_colheita
        ? new Date(c.data_colheita).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', timeZone: 'UTC' })
        : 'Sem data',
      value: c.id,
      imagem_url: c.imagem_url,
      creator: c.creator,
    }))
})

const colheitaFromPlantioMode        = ref<'criar' | 'vincular'>('criar')
const linkingExistingColheita        = ref(false)
const linkExistingColheitaSelectedId = ref<string | null>(null)

async function handleLinkExistingColheitaToPlantio() {
  const ctx = colheitaCreateContext.value
  if (!ctx || ctx.kind !== 'plantio' || !linkExistingColheitaSelectedId.value) return
  linkingExistingColheita.value = true
  try {
    const res = await api.put(`/auth/colheitas/${linkExistingColheitaSelectedId.value}/plantio`, {
      plantio_id: ctx.plantioId,
    })
    if (!res.ok) { message.error('Erro ao vincular colheita'); return }
    message.success('Colheita vinculada ao plantio!')
    cancelColheitaCreate()
    if (ctx.plantaId) await loadColheitasForPlanta(ctx.plantaId)
    await loadColheitas()
  } catch { message.error('Erro de conexão') }
  finally { linkingExistingColheita.value = false }
}

const colheitaCreateModalTitle = computed(() => {
  const ctx = colheitaCreateContext.value
  if (!ctx) return 'Cadastrar colheita'
  if (ctx.kind === 'plantio') {
    const date = ctx.plantioDate
      ? new Date(ctx.plantioDate).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', timeZone: 'UTC' })
      : 'sem data'
    return `Cadastrar colheita do plantio · ${date}`
  }
  // standalone (planta) colheita — no plantio
  return `Cadastrar colheita avulsa${ctx.plantaName ? ` (${ctx.plantaName})` : ''}`
})

function openGlobalColheitaModal() {
  closingDetailModalViaBack = false
  globalColheitaMode.value = true
  colheitaCreateContext.value = null
  colheitaForm.value = { data: null, quantidade: '', unidadeId: null, linkedPlantioId: null, descricao: '', visibility: 'private' as Visibility }
  colheitaFromPlantioMode.value = 'criar'
  linkExistingColheitaSelectedId.value = null
  clearColheitaFiles()
  showColheitaCreateModal.value = true
  history.pushState({ ...history.state, modal: 'colheita-create' }, '')
  if (unidades.value.length === 0) loadUnidades()
}

function selectGlobalColheitaPlanta(p: PlantaListItem) {
  const ctx = colheitaCreateContext.value
  if (ctx?.kind === 'planta' && ctx.plantaId === p.id) {
    colheitaCreateContext.value = null
  } else {
    colheitaCreateContext.value = { kind: 'planta', plantaId: p.id, especieId: p.especie_id, plantaName: p.nome }
    loadColheitasForPlanta(p.id)
  }
}

function openColheitaCreateModalForPlantio(plantioId: string, plantioDate: string | null, plantaName: string | null = null, plantaId: string | null = null) {
  closingDetailModalViaBack = false
  globalColheitaMode.value = false
  colheitaCreateContext.value = { kind: 'plantio', plantioId, plantioDate, plantaName, plantaId }
  colheitaForm.value = { data: null, quantidade: '', unidadeId: null, linkedPlantioId: null, descricao: '', visibility: 'private' as Visibility }
  colheitaFromPlantioMode.value = 'criar'
  linkExistingColheitaSelectedId.value = null
  clearColheitaFiles()
  showColheitaCreateModal.value = true
  history.pushState({ ...history.state, modal: 'colheita-create' }, '')
  if (unidades.value.length === 0) loadUnidades()
  if (plantaId) loadColheitasForPlanta(plantaId)
}

function openColheitaCreateModalForPlanta(plantaId: string, especieId: string, plantaName: string | null) {
  closingDetailModalViaBack = false
  globalColheitaMode.value = false
  colheitaCreateContext.value = { kind: 'planta', plantaId, especieId, plantaName }
  colheitaForm.value = { data: null, quantidade: '', unidadeId: null, linkedPlantioId: null, descricao: '', visibility: 'private' as Visibility }
  clearColheitaFiles()
  showColheitaCreateModal.value = true
  history.pushState({ ...history.state, modal: 'colheita-create' }, '')
  if (unidades.value.length === 0) loadUnidades()
}

function cancelColheitaCreate() {
  showColheitaCreateModal.value = false
  globalColheitaMode.value = false
  colheitaCreateContext.value = null
  colheitaFromPlantioMode.value = 'criar'
  linkExistingColheitaSelectedId.value = null
  colheitaForm.value = { data: null, quantidade: '', unidadeId: null, linkedPlantioId: null, descricao: '', visibility: 'private' as Visibility }
  clearColheitaFiles()
  if (closingDetailModalViaBack) closingDetailModalViaBack = false
  else history.back()
}

async function uploadColheitaCreateImages(): Promise<string[]> {
  const ids: string[] = []
  for (const f of colheitaFiles.value) ids.push(await uploadOneImage(f))
  return ids
}

async function handleCreateColheita() {
  const ctx = colheitaCreateContext.value
  if (!ctx) return
  colheitaCreating.value = true
  try {
    let imagemIds: string[] = []
    try { imagemIds = await uploadColheitaCreateImages() }
    catch (err) { message.error((err as Error).message ?? 'Erro ao enviar fotos'); return }

    const body: Record<string, unknown> = {}
    if (ctx.kind === 'plantio') {
      body.plantio_id = ctx.plantioId
    } else if (colheitaForm.value.linkedPlantioId) {
      // User opted in to linking this colheita to a specific plantio of the plant.
      body.plantio_id = colheitaForm.value.linkedPlantioId
    } else {
      // Standalone — no plantio_id; tie loosely to the plant via espécie.
      body.especie_id = ctx.especieId
    }
    if (colheitaCreateContext.value?.kind === 'plantio') body.visibility = colheitaForm.value.visibility
    if (colheitaForm.value.data) {
      body.data_colheita = localISO(colheitaForm.value.data)
    }
    if (colheitaForm.value.quantidade.trim()) body.quantidade_colhida = colheitaForm.value.quantidade.trim()
    if (colheitaForm.value.unidadeId) body.unidade_id = colheitaForm.value.unidadeId
    if (colheitaForm.value.descricao.trim()) body.descricao = colheitaForm.value.descricao.trim()
    if (imagemIds.length > 0) body.imagem_ids = imagemIds

    const res = await api.post('/auth/colheitas', body)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(data?.error ?? data?.details?.[0] ?? 'Erro ao cadastrar colheita')
      return
    }
    message.success('Colheita cadastrada!')

    // Refresh: the plant card view AND (if open) the plantio detail's colheitas list.
    const plantaToRefresh =
      ctx.kind === 'planta'
        ? ctx.plantaId
        : findPlantaIdByPlantio(ctx.plantioId)
    cancelColheitaCreate()
    if (plantaToRefresh) await loadColheitasForPlanta(plantaToRefresh)
    if (plantioDetail.value) await loadColheitas() // refresh inline list inside plantio detail modal
  } catch { message.error('Erro de conexão') }
  finally { colheitaCreating.value = false }
}

/** Find which planta a given plantio belongs to, by walking the in-memory list. */
function findPlantaIdByPlantio(plantioId: string): string | null {
  for (const p of plantas.value) {
    if (p.plantios.some((pl) => pl.id === plantioId)) return p.id
  }
  return null
}

// ── Colheita delete + restore ──────────────────────────────────────────────
async function confirmDeleteColheita(colheitaId: string, plantaIdHint?: string) {
  const ok = await new Promise<boolean>((resolve) => {
    dialog.warning({
      title: 'Excluir colheita?',
      content: 'A colheita será movida para "excluídas" e poderá ser recuperada depois.',
      positiveText: 'Excluir',
      negativeText: 'Cancelar',
      onPositiveClick: () => resolve(true),
      onNegativeClick: () => resolve(false),
      onClose: () => resolve(false),
    })
  })
  if (!ok) return
  colheitaActionId.value = colheitaId
  try {
    const res = await api.delete(`/auth/colheitas/${colheitaId}`)
    if (!res.ok) { message.error('Erro ao excluir colheita'); return }
    message.success('Colheita excluída (pode ser recuperada)')

    // Plantio-detail-modal context (if open) — refresh its inline lists.
    if (plantioDetail.value) {
      await loadColheitas()
      if (viewingDeletedColheitas.value) {
        const r = await api.get(`/auth/plantios/${plantioDetail.value.id}/colheitas/deleted`)
        if (r.ok) deletedColheitas.value = await r.json()
      }
    }

    // Plant-card context — refresh active and (if open) deleted lists for the plant.
    const plantaId = plantaIdHint
      ?? (plantioDetail.value ? findPlantaIdByPlantio(plantioDetail.value.id) : null)
    if (plantaId) {
      await loadColheitasForPlanta(plantaId)
      if (isViewingDeletedColheitasForPlanta(plantaId)) {
        const r = await api.get(`/auth/plantas/${plantaId}/colheitas/deleted`)
        if (r.ok) {
          deletedColheitasByPlanta.value = {
            ...deletedColheitasByPlanta.value,
            [plantaId]: await r.json(),
          }
        }
      }
    }
  } catch { message.error('Erro de conexão') }
  finally { colheitaActionId.value = null }
}

async function restoreColheita(colheitaId: string) {
  colheitaActionId.value = colheitaId
  try {
    const res = await api.put(`/auth/colheitas/${colheitaId}/restore`)
    if (!res.ok) { message.error('Erro ao restaurar colheita'); return }
    message.success('Colheita restaurada')
    await loadColheitas()
    const r = await api.get(`/auth/plantios/${plantioDetail.value!.id}/colheitas/deleted`)
    if (r.ok) deletedColheitas.value = await r.json()
    if (plantioDetail.value) {
      const plantaId = findPlantaIdByPlantio(plantioDetail.value.id)
      if (plantaId) await loadColheitasForPlanta(plantaId)
    }
  } catch { message.error('Erro de conexão') }
  finally { colheitaActionId.value = null }
}

// ── Colheita detail modal ──────────────────────────────────────────────────
async function openColheitaDetail(c: ColheitaSummary) {
  guardarScrollDaLista()
  colheitaDetail.value = c
  showColheitaDetail.value = true
  colheitaImagens.value = []
  colheitaComentarios.value = []
  newColheitaComentarioText.value = ''
  newColheitaComentarioDate.value = null
  clearColheitaDetailFile()
  linkablePlantios.value = []
  linkPlantioSelectedId.value = null
  // Push a history entry so the system back button closes the modal first.
  history.pushState({ ...history.state, detailModal: 'colheita' }, '')
  fetchColheitaDetail(c.id)
  const tasks: Promise<unknown>[] = [loadColheitaImagens(c.id), loadColheitaComentarios(c.id), loadProcessamentosForColheita(c.id)]
  if (!c.plantio) tasks.push(loadLinkablePlantios(c.especie_id))
  await Promise.all(tasks)
}

async function fetchColheitaDetail(colheitaId: string) {
  try {
    const res = await api.get(`/auth/colheitas/${colheitaId}`)
    if (!res.ok) return
    const full = await res.json()
    if (colheitaDetail.value && colheitaDetail.value.id === colheitaId) {
      colheitaDetail.value = { ...colheitaDetail.value, ...full }
      if (!full.plantio && linkablePlantios.value.length === 0) {
        loadLinkablePlantios(full.especie_id)
      }
    }
  } catch { /* silent */ }
}

async function loadLinkablePlantios(especieId: string | null | undefined) {
  loadingLinkablePlantios.value = true
  try {
    const res = await api.get('/auth/plantios')
    if (!res.ok) return
    const all = await res.json()
    linkablePlantios.value = especieId
      ? all.filter((pl: any) => pl.especie_id === especieId)
      : all
  } catch { /* silent */ }
  finally { loadingLinkablePlantios.value = false }
}

async function handleLinkPlantio() {
  if (!colheitaDetail.value || !linkPlantioSelectedId.value) return
  linkingPlantio.value = true
  try {
    const res = await api.put(`/auth/colheitas/${colheitaDetail.value.id}/plantio`, {
      plantio_id: linkPlantioSelectedId.value,
    })
    if (!res.ok) { message.error('Erro ao vincular plantio'); return }
    message.success('Plantio vinculado!')
    linkPlantioSelectedId.value = null
    fetchColheitaDetail(colheitaDetail.value.id)
  } catch { message.error('Erro de conexão') }
  finally { linkingPlantio.value = false }
}

const colheitaToLinkPlantioId = ref<string | null>(null)

const linkablePlantiosForColheitaOptions = computed(() => {
  if (!colheitaToLinkPlantioId.value || !plantioPlanta.value) return []
  return plantioPlanta.value.plantios.map((pl) => ({
    label: pl.data_plantio
      ? new Date(pl.data_plantio).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', timeZone: 'UTC' })
      : 'Sem data',
    value: pl.id,
    imagem_url: pl.imagem_url,
    creator: pl.creator ?? null,
  }))
})

async function handleLinkExistingPlantioToColheita() {
  if (!colheitaToLinkPlantioId.value || !linkExistingPlantioSelectedId.value) return
  linkingExistingPlantio.value = true
  try {
    const colheitaId = colheitaToLinkPlantioId.value
    const res = await api.put(`/auth/colheitas/${colheitaId}/plantio`, {
      plantio_id: linkExistingPlantioSelectedId.value,
    })
    if (!res.ok) { message.error('Erro ao vincular plantio'); return }
    message.success('Plantio vinculado à colheita!')
    cancelPlantioCreate()
    fetchColheitaDetail(colheitaId)
  } catch { message.error('Erro de conexão') }
  finally { linkingExistingPlantio.value = false }
}

function openPlantioModalForColheita() {
  if (!colheitaDetail.value) return
  colheitaToLinkPlantioId.value = colheitaDetail.value.id
  const especie = colheitaDetail.value.especie_id
  const matchingPlanta = plantas.value.find((p) => p.especie_id === especie)
  if (matchingPlanta) {
    openPlantioModal(matchingPlanta)
  } else {
    message.info('Nenhuma planta com essa espécie encontrada. Crie o plantio pela planta.')
    colheitaToLinkPlantioId.value = null
  }
}

async function unlinkColheitaPlantio() {
  if (!colheitaDetail.value) return
  colheitaUnlinkingPlantio.value = true
  try {
    const res = await api.delete(`/auth/colheitas/${colheitaDetail.value.id}/plantio`)
    if (!res.ok) { message.error('Erro ao desvincular plantio'); return }
    colheitaDetail.value = { ...colheitaDetail.value, plantio: null }
    message.success('Plantio desvinculado')
  } catch { message.error('Erro de conexão') }
  finally { colheitaUnlinkingPlantio.value = false }
}

async function unlinkColheitaFromPlantio(colheitaId: string) {
  colheitaActionId.value = colheitaId
  try {
    const res = await api.delete(`/auth/colheitas/${colheitaId}/plantio`)
    if (!res.ok) { message.error('Erro ao desvincular colheita'); return }
    message.success('Colheita desvinculada do plantio')
    await loadColheitas()
  } catch { message.error('Erro de conexão') }
  finally { colheitaActionId.value = null }
}

function closeColheitaDetail() {
  showColheitaDetail.value = false
}

function onColheitaDetailAfterLeave() {
  void restaurarScrollDaLista()
  linkablePlantios.value = []
  colheitaDetail.value = null
  colheitaImagens.value = []
  colheitaComentarios.value = []
  clearColheitaDetailFile()
  newColheitaComentarioText.value = ''
  newColheitaComentarioDate.value = null
  if (closingDetailModalViaBack) closingDetailModalViaBack = false
  else history.back()
}

async function loadColheitaImagens(colheitaId: string) {
  colheitaImagensLoading.value = true
  try {
    const res = await api.get(`/auth/colheitas/${colheitaId}/imagens`)
    if (res.ok) colheitaImagens.value = await res.json()
  } catch { /* silent */ }
  finally { colheitaImagensLoading.value = false }
}

async function loadColheitaComentarios(colheitaId: string) {
  colheitaComentariosLoading.value = true
  try {
    const res = await api.get(`/auth/colheitas/${colheitaId}/comentarios`)
    if (res.ok) colheitaComentarios.value = await res.json()
  } catch { /* silent */ }
  finally { colheitaComentariosLoading.value = false }
}

function triggerColheitaDetailFilePicker() { colheitaDetailFileInputRef.value?.click() }

async function onColheitaDetailFileSelected(e: Event) {
  const target = e.target as HTMLInputElement
  // Snapshot into a static array up front: `target.files` is a *live* FileList in
  // Chrome, so the `target.value = ''` reset below (which lets the same file be
  // re-picked) would otherwise empty it before we've read the files.
  const picked = Array.from(target.files ?? [])
  if (!picked || picked.length === 0) return
  target.value = ''
  for (let i = 0; i < picked.length; i++) {
    try {
      const compressed = await compressImage(picked[i])
      colheitaDetailFiles.value.push(compressed)
      colheitaDetailFilePreviews.value.push(URL.createObjectURL(compressed))
    } catch { message.error(`Erro ao processar "${picked[i].name}"`) }
  }
}

function removeColheitaDetailFileAt(idx: number) {
  const u = colheitaDetailFilePreviews.value[idx]
  if (u) URL.revokeObjectURL(u)
  colheitaDetailFiles.value.splice(idx, 1)
  colheitaDetailFilePreviews.value.splice(idx, 1)
}

function clearColheitaDetailFile() {
  for (const u of colheitaDetailFilePreviews.value) URL.revokeObjectURL(u)
  colheitaDetailFiles.value = []
  colheitaDetailFilePreviews.value = []
  colheitaDetailFileDate.value = null
  if (colheitaDetailFileInputRef.value) colheitaDetailFileInputRef.value.value = ''
}

async function handleAddColheitaDetailPhotos() {
  if (colheitaDetailFiles.value.length === 0 || !colheitaDetail.value) return
  colheitaDetailUploading.value = true
  let added = 0
  try {
    for (const f of colheitaDetailFiles.value) {
      let imagemId: string
      try { imagemId = await uploadOneImage(f) }
      catch (err) { message.error(`"${f.name}": ${(err as Error).message ?? 'falha no envio'}`); continue }

      const dateMillis = colheitaDetailFileDate.value ?? Date.now()
      const body: Record<string, unknown> = {
        imagem_id: imagemId,
        data_da_imagem: localISO(dateMillis),
      }
      const linkRes = await api.post(`/auth/colheitas/${colheitaDetail.value.id}/imagens`, body)
      if (linkRes.ok) added++
      else message.error(`"${f.name}": falha ao vincular`)
    }
    clearColheitaDetailFile()
    await loadColheitaImagens(colheitaDetail.value.id)
    if (added > 0) {
      message.success(`${added} ${added === 1 ? 'foto adicionada' : 'fotos adicionadas'}`)
      await refreshColheitaThumbs(colheitaDetail.value.id)
    }
  } catch { message.error('Erro de conexão') }
  finally { colheitaDetailUploading.value = false }
}

async function removeColheitaImage(colheitaImagemId: string) {
  if (!colheitaDetail.value) return
  const ok = await new Promise<boolean>((resolve) => {
    dialog.warning({
      title: 'Excluir foto?',
      content: 'Esta foto será removida da colheita.',
      positiveText: 'Excluir',
      negativeText: 'Cancelar',
      onPositiveClick: () => resolve(true),
      onNegativeClick: () => resolve(false),
      onClose: () => resolve(false),
    })
  })
  if (!ok) return
  colheitaImagemDeletingId.value = colheitaImagemId
  try {
    const res = await api.delete(`/auth/colheitas/${colheitaDetail.value.id}/imagens/${colheitaImagemId}`)
    if (!res.ok) { message.error('Erro ao excluir foto'); return }
    colheitaImagens.value = colheitaImagens.value.filter((i) => i.id !== colheitaImagemId)
    message.success('Foto excluída')
    await Promise.all([loadColheitas(), refreshColheitaThumbs(colheitaDetail.value.id)])
  } catch { message.error('Erro de conexão') }
  finally { colheitaImagemDeletingId.value = null }
}

async function postColheitaComentario() {
  if (!colheitaDetail.value) return
  const text = newColheitaComentarioText.value.trim()
  if (!text) return
  colheitaComentarioPosting.value = true
  try {
    const body: Record<string, unknown> = { comentario: text }
    if (newColheitaComentarioDate.value) {
      body.data_do_comentario = localISO(newColheitaComentarioDate.value)
    }
    const res = await api.post(`/auth/colheitas/${colheitaDetail.value.id}/comentarios`, body)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(data?.error ?? 'Erro ao adicionar comentário'); return }
    colheitaComentarios.value = [...colheitaComentarios.value, data]
    newColheitaComentarioText.value = ''
    newColheitaComentarioDate.value = null
    showColheitaAnotacaoModal.value = false
    message.success('Comentário adicionado')
  } catch { message.error('Erro de conexão') }
  finally { colheitaComentarioPosting.value = false }
}

async function removeColheitaComentario(comentarioId: string) {
  if (!colheitaDetail.value) return
  colheitaComentarioDeletingId.value = comentarioId
  try {
    const res = await api.delete(`/auth/colheitas/${colheitaDetail.value.id}/comentarios/${comentarioId}`)
    if (!res.ok) { message.error('Erro ao excluir comentário'); return }
    colheitaComentarios.value = colheitaComentarios.value.filter((c) => c.id !== comentarioId)
    message.success('Comentário excluído')
  } catch { message.error('Erro de conexão') }
  finally { colheitaComentarioDeletingId.value = null }
}

// ── Processamento handlers (nested under a colheita) ─────────────────────────
function procTipoLabel(tipo: string | null | undefined): string {
  return tipo ? (PROCESSAMENTO_TIPO_LABELS[tipo] ?? tipo) : '—'
}

async function loadProcessamentosForColheita(colheitaId: string) {
  processamentosLoadingId.value = colheitaId
  try {
    const res = await api.get(`/auth/colheitas/${colheitaId}/processamentos`)
    if (res.ok) {
      processamentosByColheita.value = { ...processamentosByColheita.value, [colheitaId]: await res.json() }
    }
  } catch { /* silent */ }
  finally { processamentosLoadingId.value = null }
}

function openProcessamentoCreateForColheita(colheitaId: string) {
  closingDetailModalViaBack = false
  processamentoCreateProdutoId.value = null
  processamentoCreateColheitaId.value = colheitaId
  processamentoCreatePickColheita.value = false // colheita is already known
  processamentoForm.value = { tipo: null, data: null, taxa: '', lote: '', descricao: '' }
  clearProcessamentoCreateFiles()
  showProcessamentoCreateModal.value = true
  history.pushState({ ...history.state, modal: 'processamento-create' }, '')
}

/**
 * Open the processamento create modal from the planta card. A processamento
 * hangs off a colheita, so we surface a picker of this planta's colheitas (the
 * card already loaded them). Pre-selects the only colheita when there's just one.
 */
function openProcessamentoCreateForPlanta(plantaId: string) {
  const colheitas = colheitasByPlanta.value[plantaId] ?? []
  if (colheitas.length === 0) {
    message.warning('Crie uma colheita primeiro — o processamento é registrado a partir de uma colheita.')
    return
  }
  closingDetailModalViaBack = false
  processamentoCreateProdutoId.value = null
  processamentoCreateColheitaOptions.value = colheitas.map((c) => ({
    label: c.data_colheita ? new Date(c.data_colheita).toLocaleDateString('pt-BR', { timeZone: 'UTC' }) : 'Colheita sem data',
    value: c.id,
  }))
  processamentoCreatePickColheita.value = true
  processamentoCreateColheitaId.value = colheitas.length === 1 ? colheitas[0].id : null
  processamentoForm.value = { tipo: null, data: null, taxa: '', lote: '', descricao: '' }
  clearProcessamentoCreateFiles()
  showProcessamentoCreateModal.value = true
  history.pushState({ ...history.state, modal: 'processamento-create' }, '')
}

/**
 * Open the processamento create modal from a produto-artesanal card. No
 * colheita picker — the processamento hangs directly off the produto, so we
 * clear the colheita state and stash the produto id instead.
 */
function openProcessamentoCreateForProduto(produtoId: string) {
  closingDetailModalViaBack = false
  processamentoCreateProdutoId.value = produtoId
  processamentoCreatePickColheita.value = false
  processamentoCreateColheitaId.value = null
  processamentoForm.value = { tipo: null, data: null, taxa: '', lote: '', descricao: '' }
  clearProcessamentoCreateFiles()
  showProcessamentoCreateModal.value = true
  history.pushState({ ...history.state, modal: 'processamento-create' }, '')
}
function cancelProcessamentoCreate() {
  // Just close — onProcessamentoCreateAfterLeave handles cleanup + history.
  showProcessamentoCreateModal.value = false
}
// Stacked on the colheita detail modal, so consume our own history entry on a
// non-back close without cascade-closing the colheita modal underneath.
function onProcessamentoCreateAfterLeave() {
  clearProcessamentoCreateFiles()
  processamentoCreatePickColheita.value = false
  processamentoCreateProdutoId.value = null
  if (closingDetailModalViaBack) closingDetailModalViaBack = false
  else { suppressPopstateClose = true; history.back() }
}
function triggerProcessamentoFilePicker() { processamentoFileInputRef.value?.click() }
async function onProcessamentoFileSelected(e: Event) {
  const target = e.target as HTMLInputElement
  // Snapshot into a static array up front: `target.files` is a *live* FileList in
  // Chrome, so the `target.value = ''` reset below (which lets the same file be
  // re-picked) would otherwise empty it before we've read the files.
  const picked = Array.from(target.files ?? [])
  if (!picked || picked.length === 0) return
  target.value = ''
  for (let i = 0; i < picked.length; i++) {
    try {
      const compressed = await compressImage(picked[i])
      processamentoFiles.value.push(compressed)
      processamentoFilePreviews.value.push(URL.createObjectURL(compressed))
    } catch { message.error(`Erro ao processar "${picked[i].name}"`) }
  }
}
function removeProcessamentoFileAt(idx: number) {
  const u = processamentoFilePreviews.value[idx]
  if (u) URL.revokeObjectURL(u)
  processamentoFiles.value.splice(idx, 1)
  processamentoFilePreviews.value.splice(idx, 1)
}
function clearProcessamentoCreateFiles() {
  for (const u of processamentoFilePreviews.value) URL.revokeObjectURL(u)
  processamentoFiles.value = []
  processamentoFilePreviews.value = []
  if (processamentoFileInputRef.value) processamentoFileInputRef.value.value = ''
}

async function handleCreateProcessamento() {
  // A processamento hangs off EITHER a colheita (plant card) OR a produto
  // artesanal (produto card) — exactly one of these is set when the modal opens.
  const produtoId  = processamentoCreateProdutoId.value
  const colheitaId = processamentoCreateColheitaId.value
  if (!produtoId && !colheitaId) return
  processamentoCreating.value = true
  try {
    const imagemIds: string[] = []
    for (const f of processamentoFiles.value) {
      try { imagemIds.push(await uploadOneImage(f)) }
      catch (err) { message.error(`"${f.name}": ${(err as Error).message ?? 'falha no envio'}`) }
    }
    const body: Record<string, unknown> = produtoId
      ? { produto_artesanal_id: produtoId }
      : { colheita_id: colheitaId }
    if (processamentoForm.value.tipo) body.tipo = processamentoForm.value.tipo
    if (processamentoForm.value.data) body.data_processamento = localISO(processamentoForm.value.data)
    // Seed-only fields: never sent for a fabricação (hidden in that mode, but a
    // persisted form restored across modes could still carry stale values).
    if (!produtoId && processamentoForm.value.taxa.trim()) body.taxa_germinacao = processamentoForm.value.taxa.trim()
    if (!produtoId && processamentoForm.value.lote.trim()) body.lote = processamentoForm.value.lote.trim()
    if (processamentoForm.value.descricao.trim()) body.descricao = processamentoForm.value.descricao.trim()
    if (imagemIds.length) body.imagem_ids = imagemIds
    const res = await api.post('/auth/processamentos', body)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(data?.error ?? 'Erro ao criar processamento'); return }
    message.success(produtoId ? 'Fabricação criada!' : 'Processamento criado!')
    showProcessamentoCreateModal.value = false // onProcessamentoCreateAfterLeave clears files + history
    if (produtoId) {
      await loadProcessamentosForProduto(produtoId)
    } else {
      await loadProcessamentosForColheita(colheitaId!)
      loadProcessamentosForAllPlantas() // keep the plant-card lists in sync
    }
  } catch { message.error('Erro de conexão') }
  finally { processamentoCreating.value = false }
}

// True when the open detail belongs to a produto artesanal (a fabricação):
// seed fields (taxa de germinação / lote) and their editor are hidden there.
const processamentoDetailEhFabricacao = ref(false)

async function openProcessamentoDetail(p: ProcessamentoSummary, deProduto = false) {
  guardarScrollDaLista()
  closingDetailModalViaBack = false
  processamentoDetailEhFabricacao.value = deProduto || !!(p as { produto_artesanal_id?: string | null }).produto_artesanal_id
  processamentoDetail.value = p
  showProcessamentoDetail.value = true
  processamentoImagens.value = []
  processamentoComentarios.value = []
  newProcComentarioText.value = ''
  newProcComentarioDate.value = null
  editingProcFields.value = false
  clearProcDetailFile()
  // Push a history entry so the system back button closes this nested modal
  // first (it sits on top of the still-open colheita detail modal).
  history.pushState({ ...history.state, detailModal: 'processamento' }, '')
  fetchProcessamentoDetail(p.id)
  await Promise.all([loadProcessamentoImagens(p.id), loadProcessamentoComentarios(p.id)])
}
// Cleanup + back-button bookkeeping. Because the processamento modal is stacked
// on the colheita detail modal, a non-back close consumes its own history entry
// via `suppressPopstateClose` so the colheita modal underneath stays open.
function onProcessamentoDetailAfterLeave() {
  void restaurarScrollDaLista()
  processamentoDetail.value = null
  processamentoImagens.value = []
  processamentoComentarios.value = []
  clearProcDetailFile()
  newProcComentarioText.value = ''
  newProcComentarioDate.value = null
  editingProcFields.value = false
  if (closingDetailModalViaBack) closingDetailModalViaBack = false
  else { suppressPopstateClose = true; history.back() }
}
async function fetchProcessamentoDetail(id: string) {
  try {
    const res = await api.get(`/auth/processamentos/${id}`)
    if (!res.ok) return
    const full = await res.json()
    if (processamentoDetail.value && processamentoDetail.value.id === id) {
      processamentoDetail.value = { ...processamentoDetail.value, ...full }
      if (full.produto_artesanal_id) processamentoDetailEhFabricacao.value = true
    }
  } catch { /* silent */ }
}
function closeProcessamentoDetail() { showProcessamentoDetail.value = false }

async function loadProcessamentoImagens(id: string) {
  processamentoImagensLoading.value = true
  try {
    const res = await api.get(`/auth/processamentos/${id}/imagens`)
    if (res.ok) processamentoImagens.value = await res.json()
  } catch { /* silent */ }
  finally { processamentoImagensLoading.value = false }
}
async function loadProcessamentoComentarios(id: string) {
  processamentoComentariosLoading.value = true
  try {
    const res = await api.get(`/auth/processamentos/${id}/comentarios`)
    if (res.ok) processamentoComentarios.value = await res.json()
  } catch { /* silent */ }
  finally { processamentoComentariosLoading.value = false }
}

function triggerProcDetailFilePicker() { procDetailFileInputRef.value?.click() }
async function onProcDetailFileSelected(e: Event) {
  const target = e.target as HTMLInputElement
  // Snapshot into a static array up front: `target.files` is a *live* FileList in
  // Chrome, so the `target.value = ''` reset below (which lets the same file be
  // re-picked) would otherwise empty it before we've read the files.
  const picked = Array.from(target.files ?? [])
  if (!picked || picked.length === 0) return
  target.value = ''
  for (let i = 0; i < picked.length; i++) {
    try {
      const compressed = await compressImage(picked[i])
      procDetailFiles.value.push(compressed)
      procDetailFilePreviews.value.push(URL.createObjectURL(compressed))
    } catch { message.error(`Erro ao processar "${picked[i].name}"`) }
  }
}
function removeProcDetailFileAt(idx: number) {
  const u = procDetailFilePreviews.value[idx]
  if (u) URL.revokeObjectURL(u)
  procDetailFiles.value.splice(idx, 1)
  procDetailFilePreviews.value.splice(idx, 1)
}
function clearProcDetailFile() {
  for (const u of procDetailFilePreviews.value) URL.revokeObjectURL(u)
  procDetailFiles.value = []
  procDetailFilePreviews.value = []
  procDetailFileDate.value = null
  if (procDetailFileInputRef.value) procDetailFileInputRef.value.value = ''
}
async function handleAddProcDetailPhotos() {
  if (procDetailFiles.value.length === 0 || !processamentoDetail.value) return
  procDetailUploading.value = true
  let added = 0
  try {
    for (const f of procDetailFiles.value) {
      let imagemId: string
      try { imagemId = await uploadOneImage(f) }
      catch (err) { message.error(`"${f.name}": ${(err as Error).message ?? 'falha no envio'}`); continue }
      const dateMillis = procDetailFileDate.value ?? Date.now()
      const linkRes = await api.post(`/auth/processamentos/${processamentoDetail.value.id}/imagens`, {
        imagem_id: imagemId,
        data_da_imagem: localISO(dateMillis),
      })
      if (linkRes.ok) added++
      else message.error(`"${f.name}": falha ao vincular`)
    }
    clearProcDetailFile()
    await loadProcessamentoImagens(processamentoDetail.value.id)
    if (added > 0) {
      message.success(`${added} ${added === 1 ? 'foto adicionada' : 'fotos adicionadas'}`)
      await refreshProcessamentoThumbs(processamentoDetail.value.id)
    }
  } catch { message.error('Erro de conexão') }
  finally { procDetailUploading.value = false }
}
async function removeProcImage(imagemId: string) {
  if (!processamentoDetail.value) return
  const ok = await new Promise<boolean>((resolve) => {
    dialog.warning({
      title: 'Excluir foto?', content: 'Esta foto será removida do processamento.',
      positiveText: 'Excluir', negativeText: 'Cancelar',
      onPositiveClick: () => resolve(true), onNegativeClick: () => resolve(false), onClose: () => resolve(false),
    })
  })
  if (!ok) return
  procImagemDeletingId.value = imagemId
  try {
    const res = await api.delete(`/auth/processamentos/${processamentoDetail.value.id}/imagens/${imagemId}`)
    if (!res.ok) { message.error('Erro ao excluir foto'); return }
    processamentoImagens.value = processamentoImagens.value.filter((i) => i.id !== imagemId)
    message.success('Foto excluída')
    await refreshProcessamentoThumbs(processamentoDetail.value.id)
  } catch { message.error('Erro de conexão') }
  finally { procImagemDeletingId.value = null }
}
async function postProcComentario() {
  if (!processamentoDetail.value) return
  const text = newProcComentarioText.value.trim()
  if (!text) return
  procComentarioPosting.value = true
  try {
    const body: Record<string, unknown> = { comentario: text }
    if (newProcComentarioDate.value) body.data_do_comentario = localISO(newProcComentarioDate.value)
    const res = await api.post(`/auth/processamentos/${processamentoDetail.value.id}/comentarios`, body)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(data?.error ?? 'Erro ao adicionar comentário'); return }
    processamentoComentarios.value = [...processamentoComentarios.value, data]
    newProcComentarioText.value = ''
    newProcComentarioDate.value = null
    showProcAnotacaoModal.value = false
    message.success('Comentário adicionado')
  } catch { message.error('Erro de conexão') }
  finally { procComentarioPosting.value = false }
}
async function removeProcComentario(comentarioId: string) {
  if (!processamentoDetail.value) return
  procComentarioDeletingId.value = comentarioId
  try {
    const res = await api.delete(`/auth/processamentos/${processamentoDetail.value.id}/comentarios/${comentarioId}`)
    if (!res.ok) { message.error('Erro ao excluir comentário'); return }
    processamentoComentarios.value = processamentoComentarios.value.filter((c) => c.id !== comentarioId)
    message.success('Comentário excluído')
  } catch { message.error('Erro de conexão') }
  finally { procComentarioDeletingId.value = null }
}
function startEditProcFields() {
  if (!processamentoDetail.value) return
  editingProcFields.value = true
  procTipoInput.value = processamentoDetail.value.tipo ?? null
  procTaxaInput.value = processamentoDetail.value.taxa_germinacao == null ? '' : String(processamentoDetail.value.taxa_germinacao)
  procLoteInput.value = processamentoDetail.value.lote ?? ''
}
function cancelEditProcFields() { editingProcFields.value = false }
async function saveProcFields() {
  if (!processamentoDetail.value) return
  const taxa = procTaxaInput.value.trim()
  if (taxa && !/^\d+(\.\d+)?$/.test(taxa)) { message.warning('Taxa de germinação deve ser um número (ex: 95)'); return }
  savingProcFields.value = true
  try {
    const id = processamentoDetail.value.id
    // tipo lives on the record; persist via a full PUT? There's no generic tipo
    // endpoint — tipo is set at creation. We persist taxa + lote here (the
    // buyer-facing fields) via their dedicated endpoints.
    const taxaRes = await api.put(`/auth/processamentos/${id}/germinacao`, { taxa_germinacao: taxa })
    const taxaData = await taxaRes.json().catch(() => ({}))
    if (!taxaRes.ok) { message.error(taxaData?.error ?? 'Erro ao salvar taxa'); return }
    processamentoDetail.value.taxa_germinacao = taxaData.taxa_germinacao
    const loteRes = await api.put(`/auth/processamentos/${id}/lote`, { lote: procLoteInput.value.trim() })
    const loteData = await loteRes.json().catch(() => ({}))
    if (!loteRes.ok) { message.error(loteData?.error ?? 'Erro ao salvar lote'); return }
    processamentoDetail.value.lote = loteData.lote
    editingProcFields.value = false
    message.success('Processamento atualizado')
    if (processamentoDetail.value.colheita_id) await loadProcessamentosForColheita(processamentoDetail.value.colheita_id)
  } catch { message.error('Erro de conexão') }
  finally { savingProcFields.value = false }
}
async function changeProcDetailVisibility(next: Visibility) {
  if (!processamentoDetail.value) return
  if (next === processamentoDetail.value.visibility) return
  const current = processamentoDetail.value.visibility
  const isSharingMore =
    (current === 'private' && (next === 'public' || next === 'super_public')) ||
    (current === 'public'  && next === 'super_public')
  if (isSharingMore) {
    const ok = await new Promise<boolean>((resolve) => {
      dialog.warning({
        title: `Mudar visibilidade do processamento para "${VIS_LABELS[next]}"?`,
        content: VIS_DESCRIPTIONS[next] + ' Você pode reverter a qualquer momento.',
        positiveText: 'Confirmar', negativeText: 'Cancelar',
        onPositiveClick: () => resolve(true), onNegativeClick: () => resolve(false), onClose: () => resolve(false),
      })
    })
    if (!ok) return
  }
  procDetailVisSaving.value = true
  try {
    const res = await api.put(`/auth/processamentos/${processamentoDetail.value.id}/visibility`, { visibility: next })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(data?.error ?? 'Erro ao alterar visibilidade'); return }
    const newVis = (data.visibility ?? next) as Visibility
    processamentoDetail.value.visibility = newVis
    message.success(`Processamento agora é ${VIS_LABELS[newVis].toLowerCase()}`)
  } catch { message.error('Erro de conexão') }
  finally { procDetailVisSaving.value = false }
}
async function removeProcessamento() {
  if (!processamentoDetail.value) return
  const ok = await new Promise<boolean>((resolve) => {
    dialog.warning({
      title: 'Excluir processamento?', content: 'O registro será movido para a lixeira.',
      positiveText: 'Excluir', negativeText: 'Cancelar',
      onPositiveClick: () => resolve(true), onNegativeClick: () => resolve(false), onClose: () => resolve(false),
    })
  })
  if (!ok) return
  try {
    const colheitaId = processamentoDetail.value.colheita_id
    const res = await api.delete(`/auth/processamentos/${processamentoDetail.value.id}`)
    if (!res.ok) { message.error('Erro ao excluir processamento'); return }
    message.success('Processamento excluído')
    showProcessamentoDetail.value = false
    if (colheitaId) await loadProcessamentosForColheita(colheitaId)
    loadProcessamentosForAllPlantas() // keep the plant-card lists in sync
  } catch { message.error('Erro de conexão') }
}
async function shareProcessamento(id: string) {
  const url = window.location.origin + router.resolve({ name: 'processamento-detail', params: { processamentoId: id } }).href
  if (canWebShare()) {
    try { await navigator.share({ title: 'Processamento', url }); return }
    catch (err) { if ((err as Error)?.name === 'AbortError') return }
  }
  if (await copyText(url)) message.success('Link copiado!')
  else message.info(url, { duration: 10000 })
}

// ── Colheita quantity + unidade inline edit ────────────────────────────────
function startEditColheitaQty() {
  if (!colheitaDetail.value) return
  editingColheitaQty.value = true
  colheitaQtyInput.value = colheitaDetail.value.quantidade_colhida == null
    ? ''
    : String(colheitaDetail.value.quantidade_colhida)
  colheitaUnidadeInput.value = colheitaDetail.value.unidade?.id ?? null
}

function cancelEditColheitaQty() {
  editingColheitaQty.value = false
  colheitaQtyInput.value = ''
  colheitaUnidadeInput.value = null
}

async function saveColheitaQty() {
  if (!colheitaDetail.value) return
  const trimmed = colheitaQtyInput.value.trim()
  if (trimmed && !/^\d+(\.\d+)?$/.test(trimmed)) {
    message.warning('Quantidade deve ser um número (ex: 1.5)')
    return
  }
  savingColheitaQty.value = true
  try {
    // Persist quantity and unidade independently — both endpoints accept null
    // to clear, and we only call the second when the unit changed.
    const qtyRes = await api.put(`/auth/colheitas/${colheitaDetail.value.id}/quantidade`, {
      quantidade_colhida: trimmed,
    })
    const qtyData = await qtyRes.json().catch(() => ({}))
    if (!qtyRes.ok) {
      message.error(qtyData?.error ?? 'Erro ao salvar quantidade')
      return
    }
    colheitaDetail.value.quantidade_colhida = qtyData.quantidade_colhida

    const newUnidadeId = colheitaUnidadeInput.value
    const oldUnidadeId = colheitaDetail.value.unidade?.id ?? null
    if (newUnidadeId !== oldUnidadeId) {
      const uRes = await api.put(`/auth/colheitas/${colheitaDetail.value.id}/unidade`, {
        unidade_id: newUnidadeId,
      })
      const uData = await uRes.json().catch(() => ({}))
      if (!uRes.ok) {
        message.error(uData?.error ?? 'Erro ao salvar unidade')
        return
      }
      colheitaDetail.value.unidade_id = uData.unidade_id ?? null
      colheitaDetail.value.unidade = newUnidadeId
        ? unidades.value.find((u) => u.id === newUnidadeId) ?? null
        : null
    }

    cancelEditColheitaQty()
    message.success('Quantidade atualizada')
    await loadColheitas()
    // Also refresh the plant card colheita list so the chip there reflects the change.
    if (plantioDetail.value) {
      const plantaId = findPlantaIdByPlantio(plantioDetail.value.id)
      if (plantaId) await loadColheitasForPlanta(plantaId)
    }
  } catch {
    message.error('Erro de conexão')
  } finally {
    savingColheitaQty.value = false
  }
}

async function changeColheitaDetailVisibility(next: Visibility) {
  if (!colheitaDetail.value) return
  if (next === colheitaDetail.value.visibility) return

  const current = colheitaDetail.value.visibility
  const isSharingMore =
    (current === 'private' && (next === 'public' || next === 'super_public')) ||
    (current === 'public'  && next === 'super_public')

  if (isSharingMore) {
    const ok = await new Promise<boolean>((resolve) => {
      dialog.warning({
        title: `Mudar visibilidade da colheita para "${VIS_LABELS[next]}"?`,
        content: VIS_DESCRIPTIONS[next] + ' Você pode reverter a qualquer momento.',
        positiveText: 'Confirmar',
        negativeText: 'Cancelar',
        onPositiveClick: () => resolve(true),
        onNegativeClick: () => resolve(false),
        onClose: () => resolve(false),
      })
    })
    if (!ok) return
  }

  colheitaDetailVisSaving.value = true
  try {
    const res = await api.put(`/auth/colheitas/${colheitaDetail.value.id}/visibility`, { visibility: next })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(data?.error ?? 'Erro ao alterar visibilidade'); return }
    const colheitaId = colheitaDetail.value.id
    const newVis = (data.visibility ?? next) as Visibility
    colheitaDetail.value.visibility = newVis
    colheitaDetail.value.public     = newVis === 'super_public'
    message.success(`Colheita agora é ${VIS_LABELS[newVis].toLowerCase()}`)

    // Optimistic: patch the visibility on every cached plant-card list that
    // happens to include this colheita, so the inline tag updates without
    // waiting for a full refresh.
    for (const plantaId of Object.keys(colheitasByPlanta.value)) {
      const list = colheitasByPlanta.value[plantaId]
      if (!list) continue
      const idx = list.findIndex((c) => c.id === colheitaId)
      if (idx >= 0) {
        const updated = [...list]
        updated[idx] = { ...updated[idx], visibility: newVis, public: newVis === 'super_public' }
        colheitasByPlanta.value = { ...colheitasByPlanta.value, [plantaId]: updated }
      }
    }

    // Authoritative refresh of the modal (so visibility_creator chip updates)
    // and of the inline list inside the plantio detail modal (if open).
    fetchColheitaDetail(colheitaId)
    await loadColheitas()
  } catch { message.error('Erro de conexão') }
  finally { colheitaDetailVisSaving.value = false }
}

// Auto-load colheitas whenever a plantio detail modal is opened.
watch(plantioDetail, async (pd) => {
  if (pd) {
    viewingDeletedColheitas.value = false
    await loadColheitas()
  } else {
    colheitas.value = []
    deletedColheitas.value = []
    viewingDeletedColheitas.value = false
  }
})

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

onMounted(() => {
  loadPlantas()
  loadUnidades()
})

// Phone/browser Back closes these modals instead of navigating away.
useBackButtonClose(showCreate)
useBackButtonClose(showProdutoCreate)
useBackButtonClose(showNovaEspecieModal)
useBackButtonClose(showNovaVariedadeModal)
useBackButtonClose(showPlantaNovaVariedadeModal)
useBackButtonClose(showPlantioModal)
useBackButtonClose(showPlantioDetail)
useBackButtonClose(showPlantioAnotacaoModal)
useBackButtonClose(showColheitaCreateModal)
useBackButtonClose(showColheitaDetail)
useBackButtonClose(showColheitaAnotacaoModal)
useBackButtonClose(showProcessamentoCreateModal)
useBackButtonClose(showProcessamentoDetail)
useBackButtonClose(showProcAnotacaoModal)
useBackButtonClose(deletedModalVisible)

// ── Pending-photo selections as back-closable layers ────────────────────────
// "+ foto" inside a detail modal expands an inline picker (previews + date +
// enviar). It isn't an n-modal, so Back used to fall through and close the
// whole detail card, losing the selection. Bridged to boolean refs, Back now
// dismisses the pending selection first.
const plantioFotoPendente = computed<boolean>({
    get: () => detailFiles.value.length > 0,
    set: (v) => { if (!v) clearDetailFile() },
})
const colheitaFotoPendente = computed<boolean>({
    get: () => colheitaDetailFiles.value.length > 0,
    set: (v) => { if (!v) clearColheitaDetailFile() },
})
const procFotoPendente = computed<boolean>({
    get: () => procDetailFiles.value.length > 0,
    set: (v) => { if (!v) clearProcDetailFile() },
})
useBackButtonClose(plantioFotoPendente)
useBackButtonClose(colheitaFotoPendente)
useBackButtonClose(procFotoPendente)

// ── Scroll memory across detail modals ──────────────────────────────────────
// Opening a detail modal (and the modals stacked on it) can shift #app-scroll
// — the modal's own content scrolls it on phones, and list reloads after edits
// re-render the cards. Remember where the LIST was when the first detail modal
// opened, and put it back once the last one closes, so the user lands on the
// same planta/produto card they left from.
let scrollAntesDoDetalhe: number | null = null

function algumDetalheAberto(): boolean {
    return showPlantioDetail.value || showColheitaDetail.value || showProcessamentoDetail.value
}
function guardarScrollDaLista() {
    if (algumDetalheAberto()) return // nested open (proc over colheita) — keep the first snapshot
    scrollAntesDoDetalhe = document.getElementById('app-scroll')?.scrollTop ?? null
}
async function restaurarScrollDaLista() {
    if (algumDetalheAberto()) return // another detail modal is still open underneath
    const alvo = scrollAntesDoDetalhe
    scrollAntesDoDetalhe = null
    if (alvo == null) return
    // Poll briefly: the list may be re-rendering (loads triggered by edits in
    // the modal) and can't take the offset until it is tall enough again.
    for (let tentativa = 0; tentativa < 20; tentativa++) {
        await nextTick()
        const el = document.getElementById('app-scroll')
        if (el && el.scrollHeight - el.clientHeight >= alvo) { el.scrollTop = alvo; return }
        await new Promise((r) => setTimeout(r, 50))
    }
}

// Everything the manual popstate chain closes itself — see CHAIN_REFS above.
CHAIN_REFS.push(
    showNovaEspecieModal, showCreate, showProdutoCreate,
    showPlantioModal, showColheitaCreateModal, showProcessamentoCreateModal,
    showProcessamentoDetail, showColheitaDetail, showPlantioDetail,
)
</script>

<style scoped lang="sass">
// Photo-preview carousel for the fabricação create modal — same shape as
// Mercado's anúncio modal (styles copied; Mercado's are scoped to that view).
:deep(.novo-foto-carousel)
    width: 100%
    min-height: 200px
    // Preview inside a modal, which scrolls — keep the photo well short of
    // filling it so the form fields below stay reachable.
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

// Generic handmade-product avatar (produto artesanal cards).
.produto-avatar
    background-color: rgba(255, 255, 255, 0.08)
    font-size: 0.95rem

// Footer of the inline "+ foto" picker, shared by the plantio, colheita and
// processamento/fabricação detail modals. A plain flex row rather than the
// n-space it replaced: space-around needs the row to span the full width, which
// n-space's shrink-to-fit wrapper does not guarantee. The margin keeps the
// actions off the date field directly above them.
.foto-picker-acoes
    display: flex
    justify-content: space-around
    align-items: center
    gap: 8px
    width: 100%
    margin-top: 14px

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

.plantio-row-deleted
    padding: 6px 8px
    margin: 0 -8px
    opacity: 0.65
    font-style: italic


.plantio-row-action
    align-self: center
    flex-shrink: 0

.plantio-detail-photo-empty
    text-align: center
    font-size: 1rem
    opacity: 0.5
    padding: 2rem 0

.plantio-detail-desc
    font-size: 0.95rem
    white-space: pre-wrap
    word-wrap: break-word
    line-height: 1.5

.plantio-detail-gallery
    width: 100%
    border-radius: 6px
    overflow: hidden
    background-color: rgba(255, 255, 255, 0.05)

// These shadow PlantioDetailView's own carousel rules for the detail views
// rendered inside this page, so they have to track them — a stale fixed height
// here would put the squeezed 320px frame back on this screen only.
:deep(.plantio-detail-carousel)
    width: 100%
    min-height: 320px

:deep(.plantio-detail-slide)
    width: 100%
    position: relative

    img
        display: block
        width: 100%
        height: auto
        max-width: 100%
        max-height: 70vh
        object-fit: contain

.plantio-detail-slide-date
    position: absolute
    top: 8px
    left: 8px
    background: rgba(0, 0, 0, 0.6)
    color: #fff
    font-size: 0.8rem
    padding: 4px 8px
    border-radius: 4px
    z-index: 1

.plantio-detail-slide-author
    margin-top: 2px
    font-size: 0.72rem
    opacity: 0.9

.plantio-detail-slide-delete
    position: absolute
    top: 8px
    right: 8px
    z-index: 2
    opacity: 0.85

    &:hover
        opacity: 1

.plantio-detail-add-photo
    border: 1px dashed rgba(255, 255, 255, 0.15)
    border-radius: 6px
    padding: 10px
    background-color: rgba(255, 255, 255, 0.02)

    img
        max-width: 100%
        max-height: 200px
        object-fit: contain
        display: block
        margin: 0 auto

.plantio-comentarios-list
    display: flex
    flex-direction: column
    gap: 10px

.plantio-comentario-row
    background-color: rgba(255, 255, 255, 0.04)
    padding: 8px 10px
    border-radius: 4px

.plantio-comentario-meta
    display: flex
    justify-content: space-between
    align-items: center
    margin-bottom: 4px

.plantio-comentario-date
    font-size: 0.8rem
    font-weight: 500

.plantio-comentario-date-empty
    font-size: 0.8rem
    color: rgba(255, 255, 255, 0.4)
    font-style: italic

.plantio-comentario-text
    font-size: 0.9rem
    white-space: pre-wrap
    word-wrap: break-word
    line-height: 1.4

.colheita-qty
    display: inline-block
    margin-left: 8px
    padding: 1px 6px
    border-radius: 3px
    background-color: rgba(255, 255, 255, 0.05)
    font-size: 0.8rem

// Modal cards reach the screen edge on narrow viewports; flatten the rounded
// corners and the shadow there so there's no visible gap between card and edge.
.detail-modal-card
    background-color: #101014 !important
    @media (max-width: 640px)
        border-radius: 0
        border: none
        box-shadow: none
        margin: 0
        max-width: 100vw
        width: 100vw

// Enforce the title styling via CSS in case the theme override misses
// (different size prop, slot, etc.). Both modals get the exact same look.
:deep(.detail-modal-card .n-card-header__main)
    font-weight: 700 !important
    font-size: 1.5rem !important

// On phones drop the n-card's huge default horizontal padding to zero so
// content uses the full viewport width.
:deep(.detail-modal-card .n-card-header)
    @media (max-width: 640px)
        padding: 8px 10px

.visibility-share-row
    display: flex
    justify-content: space-between
    align-items: center
    gap: 8px
    flex-wrap: wrap


.modal-title-header
    display: flex
    flex-direction: column
    align-items: flex-start
    gap: 2px

.modal-title-text
    font-size: 16px
    font-weight: 600

.modal-creator-chip
    display: flex
    justify-content: flex-start
    align-items: baseline

:deep(.detail-modal-card .n-card__footer)
    @media (max-width: 640px)
        padding: 6px 0



.modal-date-stamp
    display: flex
    justify-content: center
    align-items: baseline
    gap: 6px
    margin-top: 4px

// Mirrors the n-divider title style so "Plantio:" / "Colheita:" reads the
// same weight/size as the "Anotações" divider beneath it.
.modal-date-stamp-label
    font-size: 14px
    font-weight: 700
    color: rgba(255, 255, 255, 0.82)

.colheita-detail-value
    font-weight: 400
    font-size: 0.95rem
    color: rgba(255, 255, 255, 0.7)

// Light green so the linked plantio date reads as clickable while staying
// visually distinct from the blue @username chips next to it.
.plantio-link
    color: #9be9a8
    text-decoration: none

    &:hover
        text-decoration: underline

.plantio-link-arrow
    color: rgba(255, 255, 255, 0.4)

.qty-row
    display: flex
    gap: 8px
    align-items: stretch

.qty-input
    flex: 1 1 auto
    min-width: 0

.qty-unit-select
    flex: 0 0 140px

.plantio-row-thumb
    width: 40px
    height: 40px
    border-radius: 4px
    overflow: hidden
    background-color: rgba(255, 255, 255, 0.05)
    display: flex
    align-items: center
    justify-content: center
    flex-shrink: 0

    img
        width: 100%
        height: 100%
        object-fit: cover
        display: block

.plantio-row-emoji
    font-size: 1.1rem
    opacity: 0.6

.plantio-row-body
    flex: 1
    min-width: 0

.plantio-row-meta
    display: flex
    align-items: center
    gap: 8px
    font-size: 0.85rem

.plantio-row-date
    font-weight: 500

.plantio-row-date-right
    margin-left: auto
    align-self: center

.plantio-row-meta-right
    margin-left: auto
    display: inline-flex
    align-items: center
    gap: 8px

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

.plantio-row-desc
    margin-top: 2px
    font-size: 0.8rem
    color: rgba(255, 255, 255, 0.6)
    white-space: pre-wrap
    word-wrap: break-word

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

// ── Multi-photo preview (used by all create/add modals) ────────────────
.multi-photo-preview
    display: flex
    flex-wrap: wrap
    gap: 8px

.multi-photo-thumb
    position: relative
    width: 80px
    height: 80px
    border-radius: 4px
    overflow: hidden
    background-color: rgba(255, 255, 255, 0.05)

    img
        width: 100%
        height: 100%
        object-fit: cover
        display: block

.multi-photo-remove
    position: absolute
    top: 2px
    right: 2px
    z-index: 1
    opacity: 0.85

    &:hover
        opacity: 1

.multi-photo-add
    width: 80px
    height: 80px
    font-size: 1.5rem
    border: 1px dashed rgba(255, 255, 255, 0.2)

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
</style>

<!--
  Global override for the processamento modal's select dropdowns. EspecieProfile.vue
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
