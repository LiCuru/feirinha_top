<template>
    <n-dialog-provider>
        <div class="container">
            <h1 class="titulo">Minhas plantas</h1>
        </div>

        <div class="container">
            <n-alert type="info" style="max-width: 600px; margin-bottom: 16px;">
                Suas plantas são <n-text strong>privadas por padrão</n-text> (LGPD). Você pode marcá-las como públicas individualmente.
            </n-alert>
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
            <n-card class="plantas-card" size="small">
                <n-spin v-if="loading" />
                <template v-else>
                    <n-empty
                        v-if="plantas.length === 0"
                        description="Você ainda não cadastrou nenhuma planta"
                        style="margin-bottom: 16px;"
                    />
                    <n-empty
                        v-else-if="filteredPlantas.length === 0"
                        :description="`Nenhuma planta encontrada para “${searchQuery}”`"
                        style="margin-bottom: 16px;"
                    />
                    <n-space v-else-if="filteredPlantas.length > 0" vertical size="medium" style="margin-bottom: 16px;">
                        <n-card v-for="p in filteredPlantas" :key="p.id" size="small" :bordered="true">
                            <!-- Photo carousel with per-slide delete buttons -->
                            <n-carousel
                                v-if="p.imagens.length > 0"
                                :show-dots="p.imagens.length > 1"
                                :show-arrow="p.imagens.length > 1"
                                :autoplay="false"
                                class="planta-carousel"
                            >
                                <div v-for="img in p.imagens" :key="img.id" class="planta-carousel-slide">
                                    <img :src="img.url" :alt="p.nome ?? 'Planta'" />
                                    <n-button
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
                            <n-space justify="end" style="margin-top: 6px;">
                                <n-button
                                    size="tiny"
                                    :loading="plantaPhotoUploadingId === p.id"
                                    @click="triggerPlantaPhotoPicker(p.id)"
                                >
                                    + Adicionar foto
                                </n-button>
                            </n-space>

                            <!-- Title + edit pencil + tags -->
                            <div
                                style="margin-top: 12px; display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;"
                            >
                                <!-- Editable popular name -->
                                <div style="flex: 1; min-width: 200px;">
                                    <template v-if="editingNomeForId !== p.id">
                                        <n-text strong style="font-size: 1.05rem;">{{ p.nome ?? '(sem nome)' }}</n-text>
                                        <n-button
                                            text
                                            size="tiny"
                                            class="inline-edit-pencil"
                                            title="Editar nome"
                                            @click="startEditNome(p)"
                                        >
                                            ✏️
                                        </n-button>
                                    </template>
                                    <template v-else>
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
                                            <n-button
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
                                    </template>
                                </div>

                                <div style="display: flex; gap: 4px; flex-wrap: wrap;">
                                    <n-tag
                                        :type="VIS_TAG_TYPE[p.visibility]"
                                        size="small"
                                    >
                                        {{ VIS_LABELS[p.visibility] }}
                                    </n-tag>
                                    <n-tag
                                        v-if="p.denounced"
                                        type="error"
                                        size="small"
                                    >
                                        Denunciada
                                    </n-tag>
                                </div>
                            </div>

                            <!-- Editable scientific name -->
                            <div style="margin-top: 4px;">
                                <template v-if="editingCientificoForId !== p.id">
                                    <n-text depth="3" style="font-size: 0.85rem;">
                                        <em>{{ p.especie?.nome_cientifico ?? 'Sem nome científico' }}</em>
                                    </n-text>
                                    <n-button
                                        text
                                        size="tiny"
                                        class="inline-edit-pencil"
                                        title="Editar nome científico"
                                        @click="startEditCientifico(p)"
                                    >
                                        ✏️
                                    </n-button>
                                </template>
                                <template v-else>
                                    <n-input
                                        v-model:value="cientificoEditInput"
                                        size="small"
                                        :disabled="savingCientificoId === p.id"
                                        maxlength="255"
                                        placeholder="Nome científico (deixe em branco se desconhecido)"
                                        @keyup.enter="saveCientifico(p)"
                                        @keyup.escape="cancelEditCientifico"
                                        style="max-width: 320px;"
                                    />
                                    <n-space style="margin-top: 4px; gap: 4px;">
                                        <n-button
                                            size="tiny"
                                            type="primary"
                                            :loading="savingCientificoId === p.id"
                                            @click="saveCientifico(p)"
                                        >
                                            Salvar
                                        </n-button>
                                        <n-button size="tiny" :disabled="savingCientificoId === p.id" @click="cancelEditCientifico">
                                            Cancelar
                                        </n-button>
                                    </n-space>
                                </template>
                            </div>

                            <!-- Description -->
                            <n-text
                                v-if="p.descricao"
                                style="display: block; margin-top: 8px; font-size: 0.9rem; white-space: pre-wrap;"
                            >
                                {{ p.descricao }}
                            </n-text>

                            <!-- Plantios — active OR recently-deleted view -->
                            <div
                                v-if="(p.plantios && p.plantios.length > 0) || isViewingDeleted(p.id)"
                                class="plantios-list"
                            >
                                <div class="plantios-list-header">
                                    <span>
                                        🌱 Plantios{{ isViewingDeleted(p.id) ? ' excluídos' : '' }}
                                        ({{ isViewingDeleted(p.id) ? (deletedPlantiosByPlant[p.id]?.length ?? 0) : p.plantios.length }})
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
                                    <div
                                        v-for="pl in p.plantios"
                                        :key="pl.id"
                                        class="plantio-row plantio-row-clickable"
                                        role="button"
                                        tabindex="0"
                                        @click="openPlantioDetail(pl)"
                                        @keyup.enter="openPlantioDetail(pl)"
                                    >
                                        <div class="plantio-row-thumb">
                                            <img v-if="pl.imagem_url" :src="pl.imagem_url" alt="" />
                                            <span v-else class="plantio-row-emoji">🌱</span>
                                        </div>
                                        <div class="plantio-row-body">
                                            <div class="plantio-row-meta">
                                                <span class="plantio-row-date">
                                                    {{ pl.data_plantio
                                                        ? new Date(pl.data_plantio).toLocaleDateString('pt-BR', { dateStyle: 'medium' })
                                                        : 'Data não informada' }}
                                                </span>
                                                <n-tag
                                                    :type="VIS_TAG_TYPE[pl.visibility]"
                                                    size="tiny"
                                                    :title="VIS_LABELS[pl.visibility]"
                                                >
                                                    {{ VIS_ICONS[pl.visibility] }}
                                                </n-tag>
                                            </div>
                                            <div v-if="pl.descricao" class="plantio-row-desc">
                                                {{ pl.descricao }}
                                            </div>
                                        </div>
                                        <n-button
                                            text
                                            size="tiny"
                                            type="error"
                                            class="plantio-row-action"
                                            title="Excluir plantio"
                                            :loading="plantioActionId === pl.id"
                                            @click.stop="confirmDeletePlantio(p.id, pl.id)"
                                        >
                                            🗑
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
                                        <div class="plantio-row-thumb">
                                            <img v-if="pl.imagem_url" :src="pl.imagem_url" alt="" />
                                            <span v-else class="plantio-row-emoji">🌱</span>
                                        </div>
                                        <div class="plantio-row-body">
                                            <div class="plantio-row-meta">
                                                <span class="plantio-row-date">
                                                    {{ pl.data_plantio
                                                        ? new Date(pl.data_plantio).toLocaleDateString('pt-BR', { dateStyle: 'medium' })
                                                        : 'Data não informada' }}
                                                </span>
                                            </div>
                                            <div v-if="pl.descricao" class="plantio-row-desc">
                                                {{ pl.descricao }}
                                            </div>
                                        </div>
                                        <n-button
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

                            <!-- Action buttons -->
                            <n-space justify="end" style="margin-top: 12px; gap: 8px; flex-wrap: wrap;">
                                <n-button
                                    size="small"
                                    @click="openPlantioModal(p)"
                                >
                                    🌱 Cadastrar plantio
                                </n-button>
                                <n-dropdown
                                    trigger="click"
                                    :options="visibilityMenuOptions(p.visibility)"
                                    @select="(level) => changeVisibility(p, level as Visibility)"
                                >
                                    <n-button
                                        size="small"
                                        :type="VIS_TAG_TYPE[p.visibility]"
                                        :loading="publicSavingId === p.id"
                                    >
                                        {{ VIS_LABELS[p.visibility] }} ▾
                                    </n-button>
                                </n-dropdown>
                                <n-button
                                    size="small"
                                    type="primary"
                                    title="Editar planta"
                                    @click="goToPlanta(p.id)"
                                >
                                    <template #icon>
                                        <n-icon>
                                            <svg viewBox="0 0 24 24">
                                                <path
                                                    fill="currentColor"
                                                    d="M20.71,7.04C21.1,6.65 21.1,6 20.71,5.63L18.37,3.29C18,2.9 17.35,2.9 16.96,3.29L15.12,5.12L18.87,8.87M3,17.25V21H6.75L17.81,9.93L14.06,6.18L3,17.25Z"
                                                />
                                            </svg>
                                        </n-icon>
                                    </template>
                                </n-button>
                            </n-space>
                        </n-card>
                    </n-space>

                    <n-divider style="margin: 12px 0;">Cadastrar nova planta</n-divider>

                    <n-button type="primary" block @click="openCreateModal">
                        + Cadastrar planta
                    </n-button>
                </template>
            </n-card>
        </div>

        <!-- Plantio detail modal -->
        <n-modal v-model:show="showPlantioDetail" @after-leave="onPlantioDetailAfterLeave">
            <n-card
                v-if="plantioDetail"
                style="width: 560px; max-width: 95vw;"
                :title="plantioDetailTitle"
                :bordered="false"
                size="huge"
                role="dialog"
                aria-modal="true"
                closable
                @close="closePlantioDetail"
            >
                <n-space vertical size="medium">
                    <!-- Status + visibility selector (3-way) -->
                    <n-space justify="end" align="center" style="gap: 8px; flex-wrap: wrap;">
                        <n-tag :type="VIS_TAG_TYPE[plantioDetail.visibility]" size="small">
                            {{ VIS_LABELS_M[plantioDetail.visibility] }}
                        </n-tag>
                        <n-tag v-if="plantioDetail.denounced" type="error" size="small">
                            Denunciado
                        </n-tag>
                        <n-dropdown
                            trigger="click"
                            :options="visibilityMenuOptions(plantioDetail.visibility)"
                            @select="(level) => changePlantioDetailVisibility(level as Visibility)"
                        >
                            <n-button
                                size="tiny"
                                :type="VIS_TAG_TYPE[plantioDetail.visibility]"
                                :loading="plantioDetailPublicSaving"
                            >
                                Mudar visibilidade ▾
                            </n-button>
                        </n-dropdown>
                    </n-space>

                    <!-- Description -->
                    <div v-if="plantioDetail.descricao" class="plantio-detail-desc">
                        {{ plantioDetail.descricao }}
                    </div>

                    <!-- Image carousel -->
                    <n-divider style="margin: 4px 0;">Fotos</n-divider>
                    <n-spin v-if="plantioImagensLoading" />
                    <template v-else>
                        <div v-if="plantioImagens.length > 0" class="plantio-detail-gallery">
                            <n-carousel
                                :show-dots="plantioImagens.length > 1"
                                :show-arrow="plantioImagens.length > 1"
                                :autoplay="false"
                                class="plantio-detail-carousel"
                            >
                                <div
                                    v-for="img in plantioImagens"
                                    :key="img.id"
                                    class="plantio-detail-slide"
                                >
                                    <img :src="img.imagem.imagem_url" alt="" />
                                    <div class="plantio-detail-slide-date">
                                        {{ new Date(img.data_da_imagem ?? plantioDetail?.data_plantio ?? img.created_at)
                                            .toLocaleDateString('pt-BR', { dateStyle: 'medium' }) }}
                                    </div>
                                    <n-button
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
                        </div>
                        <div v-else class="plantio-detail-photo-empty">🌱 Nenhuma foto ainda</div>
                    </template>

                    <!-- Add new photos (one or many, sharing the same date) -->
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
                            <n-button class="multi-photo-add" :disabled="detailUploading" @click="triggerDetailFilePicker">+</n-button>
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
                            <n-space justify="end">
                                <n-button size="small" :disabled="detailUploading" @click="clearDetailFile">Cancelar</n-button>
                                <n-button
                                    size="small"
                                    type="primary"
                                    :loading="detailUploading"
                                    @click="handleAddDetailPhotos"
                                >
                                    Enviar {{ detailFiles.length === 1 ? 'foto' : `${detailFiles.length} fotos` }}
                                </n-button>
                            </n-space>
                        </n-space>
                    </div>
                    <n-button v-else block size="small" @click="triggerDetailFilePicker">
                        + Adicionar foto
                    </n-button>

                    <!-- Comments -->
                    <n-divider style="margin: 4px 0;">Comentários</n-divider>
                    <n-spin v-if="plantioComentariosLoading" />
                    <template v-else>
                        <n-empty
                            v-if="plantioComentarios.length === 0"
                            description="Nenhum comentário ainda"
                            size="small"
                        />
                        <div v-else class="plantio-comentarios-list">
                            <div v-for="c in plantioComentarios" :key="c.id" class="plantio-comentario-row">
                                <div class="plantio-comentario-meta">
                                    <span v-if="c.data_do_comentario" class="plantio-comentario-date">
                                        {{ new Date(c.data_do_comentario).toLocaleDateString('pt-BR', { dateStyle: 'medium' }) }}
                                    </span>
                                    <span v-else class="plantio-comentario-date-empty">sem data</span>
                                    <n-button
                                        text
                                        size="tiny"
                                        type="error"
                                        :loading="comentarioDeletingId === c.id"
                                        @click="removeComentario(c.id)"
                                    >
                                        Excluir
                                    </n-button>
                                </div>
                                <div class="plantio-comentario-text">{{ c.comentario }}</div>
                            </div>
                        </div>
                    </template>

                    <!-- Add comment -->
                    <n-space vertical size="small">
                        <n-text depth="3" style="font-size: 0.8rem;">Data do comentário (opcional)</n-text>
                        <n-date-picker
                            v-model:value="newComentarioDate"
                            type="date"
                            :disabled="comentarioPosting"
                            format="dd/MM/yyyy"
                            clearable
                        />
                        <n-input
                            v-model:value="newComentarioText"
                            type="textarea"
                            placeholder="Escreva um comentário sobre este plantio..."
                            :disabled="comentarioPosting"
                            :autosize="{ minRows: 2, maxRows: 5 }"
                            maxlength="5000"
                            show-count
                        />
                        <n-space justify="end">
                            <n-button
                                size="small"
                                type="primary"
                                :loading="comentarioPosting"
                                :disabled="!newComentarioText.trim()"
                                @click="postComentario"
                            >
                                Adicionar comentário
                            </n-button>
                        </n-space>
                    </n-space>
                </n-space>
            </n-card>
        </n-modal>

        <!-- Create plantio modal (inline, attached to the selected plant) -->
        <n-modal v-model:show="showPlantioModal" :mask-closable="!plantioCreating">
            <n-card style="width: 480px" :title="plantioModalTitle" :bordered="false" size="huge" role="dialog" aria-modal="true">
                <n-space vertical size="medium">
                    <n-text depth="3" style="font-size: 0.85rem;">Data do plantio (opcional)</n-text>
                    <n-date-picker
                        v-model:value="plantioForm.data"
                        type="date"
                        :disabled="plantioCreating"
                        format="dd/MM/yyyy"
                        clearable
                    />

                    <n-input
                        v-model:value="plantioForm.descricao"
                        type="textarea"
                        placeholder="Descrição do plantio (opcional, ex: canteiro 3, profundidade ~1cm, espaçamento 30cm)"
                        :disabled="plantioCreating"
                        :autosize="{ minRows: 3, maxRows: 6 }"
                        maxlength="5000"
                        show-count
                    />

                    <n-divider style="margin: 4px 0;">Fotos do plantio (opcional)</n-divider>
                    <input
                        ref="plantioFileInputRef"
                        type="file"
                        accept="image/*"
                        multiple
                        style="display: none;"
                        @change="onPlantioFileSelected"
                    />
                    <div v-if="plantioFiles.length > 0" class="multi-photo-preview">
                        <div v-for="(f, i) in plantioFiles" :key="i" class="multi-photo-thumb">
                            <img :src="plantioFilePreviews[i]" alt="Pré-visualização" />
                            <n-button
                                circle
                                size="tiny"
                                type="error"
                                :disabled="plantioCreating"
                                class="multi-photo-remove"
                                title="Remover"
                                @click="removePlantioFileAt(i)"
                            >
                                ✕
                            </n-button>
                        </div>
                        <n-button class="multi-photo-add" :disabled="plantioCreating" @click="triggerPlantioFilePicker">+</n-button>
                    </div>
                    <n-button v-else block :disabled="plantioCreating" @click="triggerPlantioFilePicker">
                        + Selecionar fotos
                    </n-button>

                    <n-alert type="info" :show-icon="false" style="font-size: 0.8rem;">
                        Plantios começam <strong>privados</strong>. Você pode torná-los públicos depois.
                    </n-alert>

                    <n-space justify="end">
                        <n-button :disabled="plantioCreating" @click="cancelPlantioCreate">Cancelar</n-button>
                        <n-button
                            type="primary"
                            :loading="plantioCreating"
                            @click="handleCreatePlantio"
                        >
                            Cadastrar plantio
                        </n-button>
                    </n-space>
                </n-space>
            </n-card>
        </n-modal>

        <!-- Create modal -->
        <n-modal v-model:show="showCreate" :mask-closable="!creating">
            <n-card style="width: 480px" title="Cadastrar planta" :bordered="false" size="huge" role="dialog" aria-modal="true">
                <n-space vertical size="medium">
                    <n-input
                        v-model:value="form.nome"
                        placeholder="Nome popular (ex: Tomate cereja, Alface roxa)"
                        :disabled="creating"
                        maxlength="255"
                        show-count
                    />
                    <n-input
                        v-model:value="form.especie_nome_cientifico"
                        placeholder="Nome científico (opcional, ex: Solanum lycopersicum)"
                        :disabled="creating"
                        maxlength="255"
                        show-count
                    />
                    <n-text depth="3" style="font-size: 0.75rem; margin-top: -8px;">
                        Não sabe o nome científico? Tudo bem, pode deixar em branco.
                    </n-text>
                    <n-input
                        v-model:value="form.descricao"
                        type="textarea"
                        placeholder="Descrição (opcional)"
                        :disabled="creating"
                        :autosize="{ minRows: 3, maxRows: 6 }"
                        maxlength="5000"
                        show-count
                    />

                    <!-- Fotos iniciais -->
                    <n-divider style="margin: 4px 0;">Fotos iniciais (opcional)</n-divider>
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
                    <n-button
                        v-else
                        @click="triggerFilePicker"
                        :disabled="creating"
                        block
                    >
                        + Selecionar fotos
                    </n-button>

                    <n-alert type="info" :show-icon="false" style="font-size: 0.8rem;">
                        Esta planta começará como <strong>privada</strong>. Você pode torná-la pública depois.
                    </n-alert>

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
    </n-dialog-provider>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useDialog, useMessage } from 'naive-ui'
import { api, getDeviceInfo } from '../utils/api'
import { useAuthStore } from '../stores/AuthStore'
import ENDERECO_DE_REDE_DA_API from '../environment/environment'

interface PlantioInline {
  id: string
  data_plantio: string | null
  descricao: string | null
  visibility: Visibility
  /** @deprecated derived from visibility — kept for back-compat */
  public: boolean
  denounced: boolean
  imagem_url: string | null
  created_at: string
}

const VIS_ICONS: Record<Visibility, string> = {
  private:      '🔒',
  public:       '👥',
  super_public: '🌍',
}

// Masculine forms for plantio (planta is feminine).
const VIS_LABELS_M: Record<Visibility, string> = {
  private:      '🔒 Privado',
  public:       '👥 Amigos',
  super_public: '🌍 Público',
}

type Visibility = 'private' | 'public' | 'super_public'

interface PlantaImagemItem {
  id: string
  url: string
  principal: boolean
}

interface PlantaListItem {
  id: string
  nome: string | null
  descricao: string | null
  imagem_url: string | null
  imagem_urls: string[]
  imagens: PlantaImagemItem[]
  especie_id: string
  especie: { id: string; nome_cientifico: string | null; genero: string | null; familia: string | null } | null
  visibility: Visibility
  /** @deprecated derived from visibility — kept for back-compat in some helpers */
  public: boolean
  denounced: boolean
  allowed: boolean
  created_at: string
  plantios: PlantioInline[]
}

const VIS_LABELS: Record<Visibility, string> = {
  private:      '🔒 Privada',
  public:       '👥 Amigos',
  super_public: '🌍 Pública',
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
const message   = useMessage()
const dialog    = useDialog()
const authStore = useAuthStore()

const plantas        = ref<PlantaListItem[]>([])
const loading        = ref(true)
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
const form        = ref({ nome: '', especie_nome_cientifico: '', descricao: '' })

// File state for the optional initial photos (multi).
const fileInputRef = ref<HTMLInputElement | null>(null)
const files        = ref<File[]>([])
const filePreviews = ref<string[]>([])

const canSubmit = computed(() => form.value.nome.trim().length >= 2)

async function loadPlantas() {
  loading.value = true
  try {
    const res = await api.get('/auth/plantas')
    if (!res.ok) {
      message.error('Erro ao carregar plantas')
      return
    }
    plantas.value = await res.json()
  } catch {
    message.error('Erro de conexão')
  } finally {
    loading.value = false
  }
}

function triggerFilePicker() {
  fileInputRef.value?.click()
}

function onFileSelected(e: Event) {
  const target = e.target as HTMLInputElement
  const picked = target.files
  if (!picked || picked.length === 0) return
  for (let i = 0; i < picked.length; i++) {
    const f = picked[i]
    if (f.size > 3 * 1024 * 1024) {
      message.warning(`"${f.name}" foi ignorada (máximo 3MB)`)
      continue
    }
    files.value.push(f)
    filePreviews.value.push(URL.createObjectURL(f))
  }
  target.value = ''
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
  form.value = { nome: '', especie_nome_cientifico: '', descricao: '' }
  clearFile()
  showCreate.value = true
}

function cancelCreate() {
  showCreate.value = false
  form.value = { nome: '', especie_nome_cientifico: '', descricao: '' }
  clearFile()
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

/** Upload all selected photos in sequence. Returns the array of imagem_ids
 *  so they can be attached atomically when creating the parent record. */
async function uploadInitialImages(): Promise<string[]> {
  const ids: string[] = []
  for (const f of files.value) {
    ids.push(await uploadOneImage(f))
  }
  return ids
}

async function handleCreate() {
  creating.value = true
  try {
    let imagemIds: string[] = []
    try {
      imagemIds = await uploadInitialImages()
    } catch (err) {
      message.error((err as Error).message ?? 'Erro ao enviar fotos')
      return
    }

    const body: Record<string, unknown> = { nome: form.value.nome.trim() }
    const cientifico = form.value.especie_nome_cientifico.trim()
    if (cientifico) body.especie_nome_cientifico = cientifico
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
    await loadPlantas()
    await refreshDeletedFor(plantaId)
  } catch {
    message.error('Erro de conexão')
  } finally {
    plantioActionId.value = null
  }
}

// ── Plantio detail modal ────────────────────────────────────────────────────
interface PlantioImagemFull {
  id: string
  principal: boolean
  data_da_imagem: string | null
  created_at: string
  imagem: { id: string; imagem_url: string }
}

interface PlantioComentario {
  id: string
  comentario: string
  data_do_comentario: string | null
  created_by: string
  created_at: string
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

const newComentarioText        = ref('')
const newComentarioDate        = ref<number | null>(null)
const comentarioPosting        = ref(false)
const comentarioDeletingId     = ref<string | null>(null)
const imagemDeletingId         = ref<string | null>(null)
const plantioDetailPublicSaving = ref(false)

const plantioDetailTitle = computed(() => {
  const pl = plantioDetail.value
  if (!pl) return ''
  return pl.data_plantio
    ? `Plantio · ${new Date(pl.data_plantio).toLocaleDateString('pt-BR', { dateStyle: 'medium' })}`
    : 'Plantio · sem data'
})

async function openPlantioDetail(pl: PlantioInline) {
  plantioDetail.value = pl
  showPlantioDetail.value = true
  plantioImagens.value = []
  plantioComentarios.value = []
  newComentarioText.value = ''
  newComentarioDate.value = null
  clearDetailFile()
  await Promise.all([loadDetailImagens(pl.id), loadDetailComentarios(pl.id)])
}

function closePlantioDetail() {
  // Just hide the modal here — clearing state happens after the leave
  // transition (see onPlantioDetailAfterLeave), so the modal's scroll-lock
  // cleanup runs against a fully-rendered card and the page scrolls again.
  showPlantioDetail.value = false
}

function onPlantioDetailAfterLeave() {
  plantioDetail.value = null
  plantioImagens.value = []
  plantioComentarios.value = []
  clearDetailFile()
  newComentarioText.value = ''
  newComentarioDate.value = null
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

function onDetailFileSelected(e: Event) {
  const target = e.target as HTMLInputElement
  const picked = target.files
  if (!picked || picked.length === 0) return
  for (let i = 0; i < picked.length; i++) {
    const f = picked[i]
    if (f.size > 3 * 1024 * 1024) {
      message.warning(`"${f.name}" foi ignorada (máximo 3MB)`)
      continue
    }
    detailFiles.value.push(f)
    detailFilePreviews.value.push(URL.createObjectURL(f))
  }
  target.value = ''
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
        data_da_imagem: new Date(dateMillis).toISOString().slice(0, 10),
      }
      const linkRes = await api.post(`/auth/plantios/${plantioDetail.value.id}/imagens`, body)
      if (linkRes.ok) added++
      else message.error(`"${f.name}": falha ao vincular ao plantio`)
    }
    clearDetailFile()
    await loadDetailImagens(plantioDetail.value.id)
    if (added > 0) message.success(`${added} ${added === 1 ? 'foto adicionada' : 'fotos adicionadas'}`)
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
      body.data_do_comentario = new Date(newComentarioDate.value).toISOString().slice(0, 10)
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
    // Refresh the plant list since the inline plantio card may show this photo
    // as its principal thumbnail.
    await loadPlantas()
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
    // Sync the inline plantio badge in the plant list.
    await loadPlantas()
  } catch {
    message.error('Erro de conexão')
  } finally {
    plantioDetailPublicSaving.value = false
  }
}

// ── Inline "Cadastrar plantio" modal ────────────────────────────────────────
const showPlantioModal    = ref(false)
const plantioCreating     = ref(false)
const plantioForm         = ref<{ data: number | null; descricao: string }>({ data: null, descricao: '' })
const plantioPlanta       = ref<PlantaListItem | null>(null)
const plantioFileInputRef = ref<HTMLInputElement | null>(null)
const plantioFiles        = ref<File[]>([])
const plantioFilePreviews = ref<string[]>([])

const plantioModalTitle = computed(
  () => `Cadastrar plantio: ${plantioPlanta.value?.nome ?? '(sem nome)'}`,
)

function openPlantioModal(p: PlantaListItem) {
  plantioPlanta.value = p
  plantioForm.value = { data: null, descricao: '' }
  clearPlantioFile()
  showPlantioModal.value = true
}

function cancelPlantioCreate() {
  showPlantioModal.value = false
  plantioPlanta.value = null
  plantioForm.value = { data: null, descricao: '' }
  clearPlantioFile()
}

function triggerPlantioFilePicker() {
  plantioFileInputRef.value?.click()
}

function onPlantioFileSelected(e: Event) {
  const target = e.target as HTMLInputElement
  const picked = target.files
  if (!picked || picked.length === 0) return
  for (let i = 0; i < picked.length; i++) {
    const f = picked[i]
    if (f.size > 3 * 1024 * 1024) {
      message.warning(`"${f.name}" foi ignorada (máximo 3MB)`)
      continue
    }
    plantioFiles.value.push(f)
    plantioFilePreviews.value.push(URL.createObjectURL(f))
  }
  target.value = ''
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
      body.data_plantio = new Date(plantioForm.value.data).toISOString().slice(0, 10)
    }
    if (plantioForm.value.descricao.trim()) body.descricao = plantioForm.value.descricao.trim()
    if (imagemIds.length > 0) body.imagem_ids = imagemIds

    const res = await api.post('/auth/plantios', body)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(data?.error ?? data?.details?.[0] ?? 'Erro ao cadastrar plantio')
      return
    }
    message.success('Plantio cadastrado!')
    cancelPlantioCreate()
    await loadPlantas()
  } catch {
    message.error('Erro de conexão')
  } finally {
    plantioCreating.value = false
  }
}

function goToPlanta(plantaId: string) {
  router.push({ name: 'atualizar-planta', params: { plantaId } })
}

/**
 * Builds the 3-option dropdown for the visibility selector. The current
 * level is shown but disabled so the user knows what's active.
 */
function visibilityMenuOptions(current: Visibility) {
  const opts: Visibility[] = ['private', 'public', 'super_public']
  return opts.map((level) => ({
    key:      level,
    label:    `${VIS_LABELS[level]} — ${VIS_DESCRIPTIONS[level]}`,
    disabled: level === current,
  }))
}

async function changeVisibility(p: PlantaListItem, next: Visibility) {
  if (publicSavingId.value) return
  if (next === p.visibility) return

  // Confirmation only when sharing more (private → friends, anything → super).
  // Going more private (super → friends, friends → private) is one-tap.
  const isSharingMore =
    (p.visibility === 'private'      && (next === 'public' || next === 'super_public')) ||
    (p.visibility === 'public'       && next === 'super_public')

  if (isSharingMore) {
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
      p.especie = { id: data.especie_id, nome_cientifico: data.nome_cientifico, genero: null, familia: null }
    }
    message.success('Nome científico atualizado')
    cancelEditCientifico()
  } catch {
    message.error('Erro de conexão')
  } finally {
    savingCientificoId.value = null
  }
}

// ── Plant photo: add ───────────────────────────────────────────────────────
function triggerPlantaPhotoPicker(plantaId: string) {
  plantaPhotoInputRefs.value[plantaId]?.click()
}

async function onPlantaPhotoSelected(p: PlantaListItem, e: Event) {
  const target = e.target as HTMLInputElement
  const picked = target.files
  if (!picked || picked.length === 0) return

  const validFiles: File[] = []
  for (let i = 0; i < picked.length; i++) {
    const f = picked[i]
    if (f.size > 3 * 1024 * 1024) {
      message.warning(`"${f.name}" foi ignorada (máximo 3MB)`)
      continue
    }
    validFiles.push(f)
  }
  target.value = ''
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
      await loadPlantas()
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

onMounted(loadPlantas)
</script>

<style scoped lang="sass">
$tablet: 640px
$desktop: 900px

h1
    color: white
    text-align: center
    font-weight: bold
    font-size: 1.3rem
    margin-top: 2.5rem

.container
    display: flex
    justify-content: center

:deep(.planta-carousel)
    width: 100%
    height: 240px
    border-radius: 6px
    overflow: hidden
    background-color: rgba(255, 255, 255, 0.05)

    img
        width: 100%
        height: 240px
        object-fit: contain
        display: block

.planta-carousel-slide
    position: relative
    width: 100%
    height: 240px

.planta-carousel-delete
    position: absolute
    top: 8px
    right: 8px
    z-index: 2
    opacity: 0.85

    &:hover
        opacity: 1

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

:deep(.plantio-detail-carousel)
    width: 100%
    height: 320px

.plantio-detail-slide
    width: 100%
    height: 320px
    position: relative
    display: flex
    align-items: center
    justify-content: center

    img
        max-width: 100%
        max-height: 320px
        object-fit: contain
        display: block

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

.plantio-row-desc
    margin-top: 2px
    font-size: 0.8rem
    color: rgba(255, 255, 255, 0.6)
    white-space: pre-wrap
    word-wrap: break-word

.search-container
    margin-bottom: 16px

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
        margin-bottom: 1rem

@media (min-width: $tablet)
    .container
        width: 90vw
        margin: auto
        margin-bottom: 3rem

@media (min-width: $desktop)
    .container
        width: 50vw
        margin: auto
        margin-bottom: 3rem
</style>
