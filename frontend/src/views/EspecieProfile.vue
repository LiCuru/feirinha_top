<template>
  <div class="especie-profile">
    <div class="container">
      <TituloSticky texto="Dicas de cultivo" />
    </div>
    <n-card class="profile-card" :bordered="false" size="huge">
      <div class="rows">
        <p class="intro">
          Compartilhe dicas cultivo para que outras pessoas também possam plantar.
        </p>

        <div class="campo">
          <label class="campo-label">Espécie</label>

          <!-- Chip when selected. -->
          <div v-if="selectedEspecie" class="picker-chip">
            <div class="picker-chip-body">
              <div class="picker-chip-primary">
                {{ selectedEspecie.nome_popular ?? selectedEspecie.nome_cientifico ?? 'Espécie selecionada' }}
              </div>
              <div class="picker-chip-secondary">
                <i>{{ selectedEspecie.nome_cientifico }}</i>
                <span v-if="selectedEspecie.familia"> · {{ selectedEspecie.familia }}</span>
              </div>
            </div>
            <n-button text title="Trocar espécie" @click="clearSelectedEspecie">
              <template #icon>
                <n-icon>
                  <svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,6.41L17.59,5L12,10.59L6.41,5L5,6.41L10.59,12L5,17.59L6.41,19L12,13.41L17.59,19L19,17.59L13.41,12L19,6.41Z"/></svg>
                </n-icon>
              </template>
            </n-button>
          </div>

          <!-- Search input + custom dropdown otherwise. -->
          <div v-else ref="especieWrapRef" class="picker-input-wrap">
            <n-input
              :value="especieSearch"
              placeholder="Buscar por nome popular ou científico"
              @update:value="onEspecieSearchInput"
              @focus="especieDropdownOpen = true"
            />
            <div
              v-if="especieDropdownOpen && (especieSearch.trim().length >= 2 || especieSearchResults.length > 0)"
              class="picker-dropdown"
            >
              <div v-if="especieSearchLoading" class="picker-empty">Buscando…</div>
              <template v-else>
                <div
                  v-for="e in especieSearchResults"
                  :key="e.id"
                  class="plantio-row plantio-row-clickable"
                  style="padding: 10px 12px;"
                  @click="selectEspecie(e)"
                >
                  <div class="plantio-row-body">
                    <div style="font-weight: 600;">
                      {{ e.nome_popular ?? e.nome_cientifico ?? 'Sem nome' }}
                    </div>
                    <div style="font-size: 0.78rem; color: rgba(255,255,255,0.55);">
                      <i>{{ e.nome_cientifico }}</i>
                      <span v-if="e.familia"> · {{ e.familia }}</span>
                    </div>
                  </div>
                </div>
                <div v-if="especieSearchResults.length === 0 && especieSearch.trim().length >= 2" class="picker-empty">
                  Nenhuma espécie encontrada.
                </div>
                <!-- + Cadastrar nova espécie — always at the bottom of the dropdown -->
                <div
                  class="plantio-row plantio-row-clickable picker-create-row"
                  style="flex-direction: column; align-items: center; justify-content: center; gap: 4px; color: #7fe7c4; border-top: 1px dashed rgba(255,255,255,0.1); padding: 10px 0; margin-top: 6px;"
                  @click="openNovaEspecieModal"
                >
                  <n-icon :size="20" style="color: #7fe7c4;">
                    <svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,13H13V19H11V13H5V11H11V5H13V11H19V13Z"/></svg>
                  </n-icon>
                  <span style="font-size: 0.78rem;">cadastrar nova espécie</span>
                </div>
              </template>
            </div>
          </div>
        </div>

        <div v-if="selectedEspecieId" class="campo">
          <label class="campo-label">Variedade (opcional)</label>

          <div v-if="selectedVariedade" class="picker-chip">
            <div class="picker-chip-body">
              <div class="picker-chip-primary">
                {{ selectedVariedade.nome ?? 'Variedade sem nome' }}
                <span v-if="selectedVariedade.is_crioula" style="color: #7fe7c4; font-size: 0.72rem; margin-left: 6px;">crioula</span>
              </div>
            </div>
            <n-button text title="Remover variedade" @click="selectVariedade(null)">
              <template #icon>
                <n-icon>
                  <svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,6.41L17.59,5L12,10.59L6.41,5L5,6.41L10.59,12L5,17.59L6.41,19L12,13.41L17.59,19L19,17.59L13.41,12L19,6.41Z"/></svg>
                </n-icon>
              </template>
            </n-button>
          </div>

          <div v-else ref="variedadeWrapRef" class="picker-input-wrap">
            <n-input
              :value="variedadeSearch"
              placeholder="Toda a espécie — selecione uma variedade para o nível de variedade"
              @update:value="onVariedadeSearchInput"
              @focus="openVariedadeDropdown"
            />
            <div v-if="variedadeDropdownOpen" class="picker-dropdown">
              <div v-if="variedadeSearchLoading" class="picker-empty">Buscando…</div>
              <template v-else>
                <div
                  v-for="v in variedadeSearchResults"
                  :key="v.id"
                  class="plantio-row plantio-row-clickable"
                  style="padding: 10px 12px;"
                  @click="selectVariedade(v)"
                >
                  <div class="plantio-row-body">
                    <div style="font-weight: 600;">
                      {{ v.nome ?? 'Variedade sem nome' }}
                      <span v-if="v.is_crioula" style="color: #7fe7c4; font-size: 0.72rem; margin-left: 6px;">crioula</span>
                    </div>
                  </div>
                </div>
                <div v-if="variedadeSearchResults.length === 0" class="picker-empty">
                  Nenhuma variedade cadastrada para esta espécie.
                </div>
                <div
                  class="plantio-row plantio-row-clickable picker-create-row"
                  style="flex-direction: column; align-items: center; justify-content: center; gap: 4px; color: #7fe7c4; border-top: 1px dashed rgba(255,255,255,0.1); padding: 10px 0; margin-top: 6px;"
                  @click="openNovaVariedadeModal"
                >
                  <n-icon :size="20" style="color: #7fe7c4;">
                    <svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,13H13V19H11V13H5V11H11V5H13V11H19V13Z"/></svg>
                  </n-icon>
                  <span style="font-size: 0.78rem;">cadastrar nova variedade</span>
                </div>
              </template>
            </div>
          </div>
        </div>

        <div v-if="fotos.length > 0" class="campo">
          <label class="campo-label">Fotos públicas desta espécie</label>
          <n-carousel
            class="fotos-carousel carousel-fit"
            :show-dots="fotos.length > 1"
            :show-arrow="fotos.length > 1"
            :autoplay="fotos.length > 1"
            :interval="4000"
          >
            <div v-for="(url, i) in fotos" :key="i" class="foto-slide carousel-fit-slide">
              <img :src="url" alt="Foto pública contribuída para esta espécie" />
            </div>
          </n-carousel>
        </div>

        <n-spin v-if="loading" />

        <template v-else-if="profile">
          <n-divider style="margin: 0;" />
          <p class="escopo">
            Contribuindo para:
            <strong>{{ profile.especie.nome_cientifico ?? 'espécie sem nome' }}</strong>
            <span v-if="escopoVariedade"> · variedade <strong>{{ escopoVariedade }}</strong></span>
            <span v-else> · nível da espécie</span>
          </p>

          <div v-for="cat in orderedCategorias" :key="cat.key" class="categoria">
            <div class="categoria-titulo">{{ cat.label }}</div>

            <n-empty
              v-if="cat.entries.length === 0"
              size="small"
              description="Nenhum dado ainda — seja o primeiro a contribuir."
            />
            <ul v-else class="entry-list">
              <li v-for="(e, idx) in cat.entries" :key="e.id" class="entry">
                <template v-if="cat.shape === 'dica_cultivo'">
                  <div class="dica-entry">
                    <div v-if="youtubeEmbedUrl(e.video_url)" class="dica-video">
                      <iframe
                        :src="youtubeEmbedUrl(e.video_url)!"
                        title="Vídeo da dica de cultivo"
                        frameborder="0"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowfullscreen
                      />
                    </div>
                    <a
                      v-else-if="e.video_url"
                      :href="e.video_url"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="dica-video-link"
                    >▶ {{ e.video_url }}</a>
                    <span v-if="e.valor" class="entry-valor dica-texto">{{ e.valor }}</span>
                  </div>
                </template>
                <span v-else class="entry-valor">{{ entryLabel(cat, e) }}</span>
                <span v-if="e.descricao" class="entry-desc">{{ e.descricao }}</span>
                <!--
                  Phase 5 consensus signal: shown once per cluster, on the
                  first entry of the cluster (entries are server-sorted so
                  cluster members are contiguous). Carries the contributor
                  count + the UFs covered. No score number, by design —
                  factual counts only ("3 contribuintes em SP, MG").
                -->
                <n-tag
                  v-if="isFirstOfCluster(cat, idx) && e.consensus && e.consensus.cluster_contributor_count > 1"
                  size="tiny" type="default" round
                  class="consensus-pill"
                >
                  👥 {{ e.consensus.cluster_contributor_count }} contribuintes<template
                    v-if="e.consensus.cluster_regions.length > 0"
                  > em {{ e.consensus.cluster_regions.join(', ') }}</template>
                </n-tag>
                <n-tag
                  v-if="e.consensus?.cluster_viewer_region_match && isFirstOfCluster(cat, idx)"
                  size="tiny" type="primary" round
                  class="consensus-pill"
                >🗺 sua região</n-tag>
                <!--
                  Marco Legal source-type badge:
                    - `fonte_publicada` — green tag + tooltip with the citation
                    - `experiencia_pessoal` — no badge (the default; would be noise)
                -->
                <n-tooltip v-if="e.tipo_conhecimento === 'fonte_publicada'" trigger="hover" placement="top">
                  <template #trigger>
                    <n-tag size="tiny" type="info" round>📚 fonte publicada</n-tag>
                  </template>
                  <div style="max-width: 320px; line-height: 1.4; font-size: 0.78rem;">
                    {{ e.fonte_citacao ?? '—' }}
                  </div>
                </n-tooltip>
                <!--
                  Credentialed-reviewer badge (Phase 4). Shown only when
                  `revisor` is hydrated server-side. Tooltip carries the
                  reviewer's note when present.
                -->
                <n-tooltip v-if="e.revisor" trigger="hover" placement="top">
                  <template #trigger>
                    <n-tag size="tiny" type="success" round>
                      ✓ confirmado por <UserChip :user="e.revisor" />
                    </n-tag>
                  </template>
                  <div style="max-width: 320px; line-height: 1.4; font-size: 0.78rem;">
                    <div v-if="e.revisor_validated_at">
                      em {{ new Date(e.revisor_validated_at).toLocaleDateString('pt-BR') }}
                    </div>
                    <div v-if="e.revisor_nota" style="margin-top: 4px;">
                      <em>"{{ e.revisor_nota }}"</em>
                    </div>
                  </div>
                </n-tooltip>
                <span class="entry-author">por <UserChip :user="e.creator ?? null" /></span>
                <n-button
                  v-if="e.creator && currentUserId === e.creator.id"
                  text
                  size="tiny"
                  type="error"
                  class="entry-delete"
                  title="Remover esta contribuição"
                  @click="deleteEntry(cat, e)"
                >
                  <template #icon>
                    <n-icon :size="14">
                      <svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z"/></svg>
                    </n-icon>
                  </template>
                </n-button>
                <!--
                  Reviewer-only actions. Authenticated `revisor_botanico`
                  reviewers see one button (confirm if not yet validated,
                  unconfirm if validated). Non-reviewers see nothing.
                -->
                <n-button
                  v-if="authStore.hasRevisorBotanicoAccess && !e.revisor"
                  text size="tiny" type="success"
                  class="entry-review"
                  title="Confirmar como revisor botânico credenciado"
                  @click="confirmEntry(cat, e)"
                >
                  ✓ confirmar
                </n-button>
                <n-button
                  v-else-if="authStore.hasRevisorBotanicoAccess && e.revisor"
                  text size="tiny" type="warning"
                  class="entry-review"
                  title="Remover confirmação"
                  @click="openUnconfirmModal(cat, e)"
                >
                  ✕ remover confirmação
                </n-button>
              </li>
            </ul>

            <!-- ── Add form (varies by category shape) ───────────────────── -->
            <div class="addform">
              <div class="addform-inputs">
                <template v-if="cat.shape === 'ref'">
                  <n-select
                    v-model:value="forms[cat.key].ref"
                    filterable
                    tag
                    clearable
                    class="grow"
                    placeholder="Selecione uma opção ou digite uma nova"
                    :options="opcoes[cat.key] ?? []"
                    :render-label="renderOpcaoLabel"
                    @focus="loadOpcoes(cat.key)"
                  />
                </template>

                <template v-else-if="cat.shape === 'texto'">
                  <n-input
                    v-model:value="forms[cat.key].texto"
                    class="grow"
                    placeholder="Descreva a preferência de solo"
                    maxlength="500"
                  />
                </template>

                <template v-else-if="cat.shape === 'dica_cultivo'">
                  <div class="dica-form grow">
                    <n-input
                      v-model:value="forms[cat.key].video_url"
                      placeholder="Link de um vídeo do YouTube (opcional)"
                      clearable
                    />
                    <n-input
                      v-model:value="forms[cat.key].texto"
                      type="textarea"
                      :autosize="{ minRows: 2, maxRows: 6 }"
                      placeholder="Escreva uma dica de cultivo (opcional se houver vídeo)"
                      maxlength="2000"
                    />
                  </div>
                </template>

                <template v-else-if="cat.shape === 'mes_evento'">
                  <n-select
                    v-model:value="forms[cat.key].tipo"
                    :options="TIPO_EVENTO_OPTIONS"
                    placeholder="Evento"
                    class="input-evento"
                  />
                  <n-select
                    v-model:value="forms[cat.key].mes"
                    :options="MES_OPTIONS"
                    placeholder="Mês"
                    class="input-mes"
                  />
                </template>

                <template v-else>
                  <n-input-number
                    v-model:value="forms[cat.key].dias_min"
                    :min="0"
                    placeholder="dias mín."
                    class="input-dias"
                  />
                  <n-input-number
                    v-model:value="forms[cat.key].dias_max"
                    :min="0"
                    placeholder="dias máx."
                    class="input-dias"
                  />
                  <n-select
                    v-model:value="forms[cat.key].parte"
                    :options="opcoes[cat.key] ?? []"
                    clearable
                    placeholder="Parte da planta (opcional)"
                    class="input-parte"
                    @focus="loadOpcoes(cat.key)"
                  />
                </template>
              </div>

              <!--
                Marco Legal taxonomy widget (Phase 3 of the crowdsourcing
                strategy). Required for every contribution. Renders compactly
                below the shape-specific inputs so it's visible but doesn't
                dominate the form. The radio group + attestation tick are
                gated by buildPayload (and the server).
              -->
              <div class="addform-marco-legal">
                <!--
                  Only the two supported tipos are surfaced. The third
                  Marco Legal category (conhecimento_tradicional / CTA)
                  is intentionally not displayed — the platform doesn't
                  have the institutional capacity to verify Consentimento
                  Prévio Informado responsibly. See
                  API/docs/politica_conhecimento_tradicional.md § 1.3.
                  parseTaxonomy still rejects the tipo defensively for any
                  direct-API attempt.
                -->
                <n-radio-group
                  v-model:value="forms[cat.key].tipo_conhecimento"
                  size="small"
                >
                  <n-space :size="6" wrap>
                    <n-radio value="experiencia_pessoal">Experiência pessoal</n-radio>
                    <n-radio value="fonte_publicada">Citando uma fonte publicada</n-radio>
                  </n-space>
                </n-radio-group>

                <n-input
                  v-if="forms[cat.key].tipo_conhecimento === 'fonte_publicada'"
                  v-model:value="forms[cat.key].fonte_citacao"
                  class="addform-citacao"
                  size="small"
                  placeholder="Ex.: EMBRAPA Hortaliças, Calendário de Plantio (2022)"
                  maxlength="2000"
                />

                <n-checkbox v-model:checked="forms[cat.key].declaracao_marco_legal" size="small">
                  <span class="addform-declaracao-text">
                    Declaro conformidade com a <strong>Lei nº 13.123/2015</strong>
                    e o direito de compartilhar esta contribuição.
                  </span>
                </n-checkbox>
              </div>

              <n-button
                type="primary"
                size="small"
                :disabled="!forms[cat.key].declaracao_marco_legal"
                :loading="submitting[cat.key]"
                @click="submitEntry(cat)"
              >
                Adicionar
              </n-button>
            </div>

            <!--
              Phase 6 — botanical discussion. Collapsible section per
              categoria; defaults closed. Toggling open lazy-loads the
              thread from /auth/especies/:id/discussao/:dimensao.
            -->
            <div class="discussao">
              <n-button
                text size="small"
                class="discussao-toggle"
                @click="toggleDiscussao(cat.key)"
              >
                💬 Discussão{{ discussao[cat.key]?.count
                  ? ` (${discussao[cat.key].count})` : '' }}
                <span class="discussao-toggle-chev">{{ discussao[cat.key]?.open ? '▾' : '▸' }}</span>
              </n-button>
              <div v-if="discussao[cat.key]?.open" class="discussao-panel">
                <n-spin v-if="discussao[cat.key].loading" size="small" />
                <div v-else-if="discussao[cat.key].messages.length === 0" class="discussao-empty">
                  Nenhuma mensagem ainda — seja o primeiro a discutir.
                </div>
                <ul v-else class="discussao-list">
                  <li
                    v-for="m in discussao[cat.key].tree"
                    :key="m.id"
                    class="discussao-msg"
                    :class="{ 'discussao-reply': m.depth > 0 }"
                    :style="{ marginLeft: m.depth * 16 + 'px' }"
                  >
                    <div class="discussao-msg-head">
                      <UserChip :user="m.criador ?? null" />
                      <span class="discussao-msg-when">{{ formatDateTime(m.criado_em) }}</span>
                      <n-button
                        v-if="!m.removido && (currentUserId === m.criador?.id || authStore.hasModerationAccess)"
                        text size="tiny" type="error"
                        title="Remover esta mensagem"
                        @click="removeMessage(cat.key, m.id)"
                      >✕</n-button>
                    </div>
                    <div v-if="m.removido" class="discussao-msg-body discussao-msg-removed">
                      [mensagem removida]
                    </div>
                    <div v-else class="discussao-msg-body">{{ m.corpo }}</div>
                    <n-button
                      v-if="!m.removido && replyingTo[cat.key] !== m.id"
                      text size="tiny"
                      class="discussao-reply-btn"
                      @click="replyingTo[cat.key] = m.id"
                    >Responder</n-button>
                  </li>
                </ul>
                <div class="discussao-compose">
                  <div v-if="replyingTo[cat.key]" class="discussao-replying-to">
                    Respondendo a uma mensagem
                    <n-button text size="tiny" @click="replyingTo[cat.key] = null">cancelar</n-button>
                  </div>
                  <n-input
                    v-model:value="discussaoDrafts[cat.key]"
                    type="textarea"
                    :autosize="{ minRows: 2, maxRows: 5 }"
                    :maxlength="4000"
                    placeholder="Compartilhe um comentário ou pergunta"
                    show-count
                  />
                  <n-button
                    type="primary" size="small"
                    :disabled="(discussaoDrafts[cat.key]?.trim().length ?? 0) < 2"
                    :loading="postingDiscussao[cat.key]"
                    @click="postMessage(cat)"
                  >Publicar</n-button>
                </div>
              </div>
            </div>
          </div>
        </template>
      </div>
    </n-card>

    <!-- ── Cadastrar nova espécie modal ────────────────────────────────── -->
    <n-modal v-model:show="showNovaEspecieModal" :mask-closable="!novaEspecieCreating">
      <n-card style="width: 460px" title="Cadastrar nova espécie" :bordered="false" size="huge" role="dialog" aria-modal="true">
        <n-space vertical size="medium">
          <div style="font-size: 0.78rem; color: rgba(255,255,255,0.65); line-height: 1.4;">
            Você está contribuindo com o banco compartilhado. Verifique se a
            espécie já existe antes de cadastrar — dados incorretos afetam
            outros usuários.
          </div>

          <div>
            <label class="campo-label">Nome popular *</label>
            <n-input
              v-model:value="novaEspecieForm.nome_popular"
              placeholder="ex: Tomate, Alface, Mandioca"
              :disabled="novaEspecieCreating"
              maxlength="255"
            />
          </div>
          <div>
            <label class="campo-label">Nome científico *</label>
            <n-input
              v-model:value="novaEspecieForm.nome_cientifico"
              placeholder="Gênero espécie (ex: Solanum lycopersicum)"
              :disabled="novaEspecieCreating"
              maxlength="255"
            />
          </div>
          <div>
            <label class="campo-label">Família (opcional)</label>
            <n-input
              v-model:value="novaEspecieForm.familia"
              placeholder="ex: Solanaceae"
              :disabled="novaEspecieCreating"
              maxlength="100"
            />
          </div>
          <div>
            <label class="campo-label">Gênero (opcional)</label>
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

    <!-- ── Cadastrar nova variedade modal ──────────────────────────────── -->
    <n-modal v-model:show="showNovaVariedadeModal" :mask-closable="!novaVariedadeCreating">
      <n-card style="width: 420px" title="Cadastrar nova variedade" :bordered="false" size="huge" role="dialog" aria-modal="true">
        <n-space vertical size="medium">
          <div style="font-size: 0.78rem; color: rgba(255,255,255,0.65); line-height: 1.4;">
            A variedade ficará vinculada à espécie atualmente selecionada.
          </div>

          <div>
            <label class="campo-label">Nome da variedade *</label>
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

    <!--
      Unconfirm-confirmation modal (Phase 4). Visible to reviewers only;
      collects the required motivo before posting to the unconfirm endpoint.
    -->
    <n-modal v-model:show="unconfirmModal.open" :mask-closable="true">
      <n-card style="max-width: 480px;" title="Remover confirmação" closable @close="unconfirmModal.open = false">
        <n-space vertical size="medium">
          <n-text style="font-size: 0.85rem;">
            Descreva o motivo da remoção. O registro permanece visível, mas
            sem o selo de confirmação por revisor.
          </n-text>
          <n-input
            v-model:value="unconfirmModal.motivo"
            type="textarea"
            placeholder="Ex.: nova evidência publicada contradiz o registro"
            :autosize="{ minRows: 3, maxRows: 6 }"
            maxlength="500"
            show-count
          />
          <n-space justify="end">
            <n-button @click="unconfirmModal.open = false">Cancelar</n-button>
            <n-button type="warning" @click="submitUnconfirm">Remover confirmação</n-button>
          </n-space>
        </n-space>
      </n-card>
    </n-modal>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, watch, onMounted, onBeforeUnmount, h } from 'vue'
import { useBackButtonClose } from '../utils/backButtonClose'
import { useRoute, useRouter } from 'vue-router'
import { useMessage, useDialog } from 'naive-ui'
import type { SelectOption } from 'naive-ui'
import { api } from '../utils/api'
import { useAuthStore } from '../stores/AuthStore'
import UserChip from '../components/UserChip.vue'
import TituloSticky from '../components/TituloSticky.vue'

type Shape = 'ref' | 'texto' | 'mes_evento' | 'dias' | 'dica_cultivo'

interface Entry {
  id: string
  valor?: string | null
  descricao?: string | null
  /** dica_cultivo shape: optional YouTube link accompanying the tip text (valor). */
  video_url?: string | null
  tipo_evento?: string
  mes?: number
  dias_min?: number | null
  dias_max?: number | null
  parte?: string | null
  /** Marco Legal taxonomy — surfaced as a source badge on every entry. */
  tipo_conhecimento?: 'experiencia_pessoal' | 'fonte_publicada' | 'conhecimento_tradicional' | null
  fonte_citacao?: string | null
  attestation_at?: string | null
  /**
   * Credentialed-reviewer confirmation (Phase 4). When set, the entry shows
   * a verified-by badge with the reviewer's name. Confirm/Unconfirm actions
   * are only shown to users with `hasRevisorBotanicoAccess`.
   */
  revisor_validated_at?: string | null
  revisor_nota?: string | null
  revisor?: { id: string; username_slug: string | null; nome: string | null } | null
  /**
   * Phase 5 cluster summary: how many independent contributors land in the
   * same cluster as this entry, which UFs they're in, and whether the
   * cluster has a credentialed reviewer or the viewer's own UF. Identical
   * for every entry in the cluster — the UI uses `isFirstOfCluster` to
   * show the pill only once.
   */
  consensus?: {
    cluster_id: string
    cluster_contributor_count: number
    cluster_regions: string[]
    cluster_has_revisor_confirmation: boolean
    cluster_viewer_region_match: boolean
  } | null
  /** Public profile of whoever contributed this entry — drives the UserChip. */
  creator?: { id: string; username_slug: string | null; nome: string | null } | null
}
interface Categoria {
  key: string
  label: string
  shape: Shape
  entries: Entry[]
}
interface Profile {
  especie: {
    id: string
    nome_cientifico: string | null
    nome_popular: string | null
    genero: string | null
    familia: string | null
  }
  variedade_id: string | null
  /**
   * Viewer's UF resolved server-side from their latest endereço (Phase 5).
   * Drives the `🗺 sua região` pill — null when the viewer has no address
   * registered, in which case the boost was skipped server-side too.
   */
  viewer_uf: string | null
  categorias: Categoria[]
}
interface Opcao {
  label: string
  value: string
  /** Reference-vocabulary description (polinização, habitat, etc.). */
  descricao?: string | null
  /** Espécie option fields — feed the two-line render-label (Cadastrar-Planta style). */
  nome_popular?: string | null
  nome_cientifico?: string | null
  familia?: string | null
}

const route = useRoute()
const router = useRouter()
const message = useMessage()
const dialog = useDialog()
const authStore = useAuthStore()
const currentUserId = computed(() => authStore.user?.id ?? null)

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
const MES_OPTIONS = MESES.map((m, i) => ({ label: m, value: i + 1 }))
const TIPO_EVENTO_OPTIONS = [
  { label: 'Floração', value: 'floracao' },
  { label: 'Frutificação', value: 'frutificacao' },
]

// ── Picker state (Cadastrar-Planta-style: chip when selected, otherwise a
// search input + custom dropdown). `selectedEspecieId` / `selectedVariedadeId`
// are still the canonical IDs used by loadProfile/loadFotos/loadVariedades —
// the chip objects below carry the display fields for the picker UI.
interface EspecieOption {
  id: string
  nome_cientifico: string | null
  nome_popular: string | null
  familia: string | null
}
interface VariedadeOption {
  id: string
  nome: string | null
  is_crioula?: boolean
}

const selectedEspecieId = ref<string | null>(null)
const selectedVariedadeId = ref<string | null>(null)

const selectedEspecie = ref<EspecieOption | null>(null)
const especieSearch = ref('')
const especieDropdownOpen = ref(false)
const especieSearchResults = ref<EspecieOption[]>([])
const especieSearchLoading = ref(false)
let especieSearchTimer: ReturnType<typeof setTimeout> | null = null
const especieWrapRef = ref<HTMLElement | null>(null)

const selectedVariedade = ref<VariedadeOption | null>(null)
const variedadeSearch = ref('')
const variedadeDropdownOpen = ref(false)
const variedadeSearchResults = ref<VariedadeOption[]>([])
const variedadeSearchLoading = ref(false)
let variedadeSearchTimer: ReturnType<typeof setTimeout> | null = null
const variedadeWrapRef = ref<HTMLElement | null>(null)

const profile = ref<Profile | null>(null)
const loading = ref(false)
/** Up to 7 random public-plant pictures for the selected species. */
const fotos = ref<string[]>([])

// ── Nova-espécie / nova-variedade modals (mirror MinhasPlantas.vue) ─────────
const showNovaEspecieModal = ref(false)
const novaEspecieCreating = ref(false)
const novaEspecieForm = ref({ nome_cientifico: '', nome_popular: '', familia: '', genero: '' })

const showNovaVariedadeModal = ref(false)
const novaVariedadeCreating = ref(false)
const novaVariedadeForm = ref({ nome: '', is_crioula: false })
/** Per-category add-form models, reference-option caches and submitting flags. */
const forms = reactive<Record<string, any>>({})
const opcoes = reactive<Record<string, Opcao[]>>({})
const submitting = reactive<Record<string, boolean>>({})

/**
 * Phase 6 discussion state. One bucket per categoria key, populated on demand
 * when the user toggles the panel open. `tree` is the flat list rendered with
 * depth (manual indent — keeps the markup simple), `messages` is the raw
 * server response cached for re-rendering after a post or removal.
 */
interface DiscussaoMessage {
  id: string
  criado_em: string
  corpo: string | null
  em_resposta_a: string | null
  removido: boolean
  criador: { id: string; username_slug: string | null; nome: string | null } | null
}
interface DiscussaoNode extends DiscussaoMessage {
  depth: number
}
interface DiscussaoState {
  open: boolean
  loading: boolean
  messages: DiscussaoMessage[]
  tree: DiscussaoNode[]
  count: number
}
const discussao = reactive<Record<string, DiscussaoState>>({})
const discussaoDrafts = reactive<Record<string, string>>({})
const replyingTo = reactive<Record<string, string | null>>({})
const postingDiscussao = reactive<Record<string, boolean>>({})

const escopoVariedade = computed(() => selectedVariedade.value?.nome ?? null)

// Only "Dicas de cultivo" is surfaced for now — the other botanical-data
// categories (germinação, floração, solo, …) are hidden client-side; their
// data, forms and endpoints stay intact, so restoring them is just widening
// this filter again.
const orderedCategorias = computed(() => {
  const cats = profile.value?.categorias ?? []
  return cats.filter((c) => c.key === 'dicas_cultivo')
})

function blankForm() {
  return {
    ref: null, texto: '', tipo: null, mes: null,
    dias_min: null, dias_max: null, parte: null,
    // dica_cultivo shape: optional YouTube link (texto above carries the tip).
    video_url: '',
    // Marco Legal taxonomy fields — see Phase 3 in
    // API/docs/CROWDSOURCING_BOTANICAL_DATA_STRATEGY.md
    tipo_conhecimento: 'experiencia_pessoal' as 'experiencia_pessoal' | 'fonte_publicada',
    fonte_citacao: '',
    declaracao_marco_legal: false,
  }
}

/** Combined species label: popular name + scientific name when both exist. */
function especieLabel(popular: string | null | undefined, cientifico: string | null | undefined): string {
  const p = popular?.trim()
  const c = cientifico?.trim()
  if (p && c) return `${p} — ${c}`
  return p || c || 'Espécie sem nome'
}

/** Human-readable text for one entry, by category shape. */
function entryLabel(cat: Categoria, e: Entry): string {
  if (cat.shape === 'mes_evento') {
    const tipo = e.tipo_evento === 'floracao' ? 'Floração' : 'Frutificação'
    return `${tipo} — ${MESES[(e.mes ?? 1) - 1] ?? '?'}`
  }
  if (cat.shape === 'dias') {
    const faixa = `${e.dias_min ?? '?'}–${e.dias_max ?? '?'} dias`
    return e.parte ? `${faixa} (${e.parte})` : faixa
  }
  return e.valor ?? '—'
}

/** Extract the 11-char YouTube video id from common URL forms; null if not one. */
function youtubeVideoId(url: string | null | undefined): string | null {
  if (!url) return null
  const m = url.match(/(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/|v\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/)
  return m ? m[1] : null
}
/** Privacy-friendly embed URL for a YouTube link, or null when it isn't one. */
function youtubeEmbedUrl(url: string | null | undefined): string | null {
  const id = youtubeVideoId(url)
  return id ? `https://www.youtube-nocookie.com/embed/${id}` : null
}

/**
 * Phase 5: entries are server-sorted such that cluster members are
 * contiguous. The consensus pill / region-match tag only render on the
 * first entry of each cluster — that's what this helper detects. The
 * first entry overall is always "first of its cluster"; subsequent entries
 * are "first" only when their cluster_id differs from the previous one's.
 */
function isFirstOfCluster(cat: Categoria, idx: number): boolean {
  if (idx === 0) return true
  const here = cat.entries[idx]?.consensus?.cluster_id
  const prev = cat.entries[idx - 1]?.consensus?.cluster_id
  if (!here) return false
  return here !== prev
}

// Inline styles for render-label outputs. We use h() instead of templates so
// Vue's scoped-CSS attribute (`data-v-…`) is NOT applied to these nodes —
// any scoped stylesheet rule misses them. Inline styles always apply.
const OPT_WRAP_STYLE
  = 'display: flex; flex-direction: column; gap: 4px;'
  + ' padding: 18px 10px;'
  + ' border-bottom: 1px solid rgba(255, 255, 255, 0.08);'
const OPT_PRIMARY_STYLE = 'font-weight: 600; line-height: 1.25;'
const OPT_SECONDARY_STYLE
  = 'font-size: 0.8rem; color: rgba(255, 255, 255, 0.6);'
  + ' line-height: 1.4; white-space: normal;'

/**
 * Espécie option renderer — matches the two-line layout used by Cadastrar
 * Planta: popular name in bold on top, scientific name italicised with
 * optional family in a dimmer second line.
 */
function renderEspecieLabel(option: SelectOption) {
  const o = option as Opcao
  const primary = o.nome_popular?.trim() || o.nome_cientifico?.trim() || 'Sem nome'
  const secondary: (string | ReturnType<typeof h>)[] = []
  if (o.nome_cientifico) secondary.push(h('i', null, o.nome_cientifico))
  if (o.familia) secondary.push(` · ${o.familia}`)
  return h('div', { style: OPT_WRAP_STYLE }, [
    h('div', { style: OPT_PRIMARY_STYLE }, primary),
    secondary.length ? h('div', { style: OPT_SECONDARY_STYLE }, secondary) : null,
  ])
}

/**
 * Reference-option renderer (polinização, habitat, etc.): the (often
 * technical) term on top, plain-language description below it, so
 * contributors know what each one means.
 */
function renderOpcaoLabel(option: SelectOption) {
  const descricao = (option as Opcao).descricao
  if (!descricao) return String(option.label ?? '')
  return h('div', { style: OPT_WRAP_STYLE }, [
    h('div', { style: OPT_PRIMARY_STYLE }, String(option.label ?? '')),
    h('div', { style: OPT_SECONDARY_STYLE }, descricao),
  ])
}

// ── Espécie picker (Cadastrar-Planta-style) ────────────────────────────────
function onEspecieSearchInput(value: string) {
  especieSearch.value = value
  especieDropdownOpen.value = true
  if (especieSearchTimer) clearTimeout(especieSearchTimer)
  especieSearchTimer = setTimeout(() => runEspecieSearch(value), 250)
}

async function runEspecieSearch(q: string) {
  if (q.trim().length < 2) { especieSearchResults.value = []; return }
  especieSearchLoading.value = true
  try {
    const res = await api.get(`/auth/especies/search?q=${encodeURIComponent(q.trim())}`)
    if (!res.ok) { especieSearchResults.value = []; return }
    const data = await res.json()
    especieSearchResults.value = (data ?? []).map((e: any) => ({
      id: e.id,
      nome_cientifico: e.nome_cientifico ?? null,
      nome_popular: e.nomes_populares?.[0] ?? null,
      familia: e.familia ?? null,
    }))
  } catch {
    especieSearchResults.value = []
  } finally {
    especieSearchLoading.value = false
  }
}

function selectEspecie(e: EspecieOption) {
  selectedEspecie.value = e
  especieSearch.value = ''
  especieSearchResults.value = []
  especieDropdownOpen.value = false
  // Mutating selectedEspecieId triggers the watch → loadVariedades/Fotos/Profile.
  selectedEspecieId.value = e.id
}

function clearSelectedEspecie() {
  selectedEspecie.value = null
  selectedVariedade.value = null
  selectedEspecieId.value = null   // triggers watch → clears everything
}

/** Random sample of public plant pictures from this species (up to 7). */
async function loadFotos(especieId: string) {
  fotos.value = []
  try {
    const res = await api.get(`/auth/especies/${especieId}/profile/fotos`)
    if (!res.ok) return
    const data = await res.json()
    if (Array.isArray(data)) fotos.value = data
  } catch {
    /* ignore — carousel just stays hidden */
  }
}

async function loadVariedades(especieId: string) {
  variedadeSearchResults.value = []
  try {
    const res = await api.get(`/auth/especies/${especieId}/variedades`)
    if (!res.ok) return
    const data = await res.json()
    variedadeSearchResults.value = (data ?? []).map((v: any) => ({
      id: v.id,
      nome: v.nome ?? null,
      is_crioula: !!v.is_crioula,
    }))
  } catch {
    /* ignore */
  }
}

// ── Variedade picker (Cadastrar-Planta-style) ──────────────────────────────
function onVariedadeSearchInput(value: string) {
  variedadeSearch.value = value
  variedadeDropdownOpen.value = true
  if (variedadeSearchTimer) clearTimeout(variedadeSearchTimer)
  variedadeSearchTimer = setTimeout(() => runVariedadeSearch(value), 250)
}

async function runVariedadeSearch(q: string) {
  const especieId = selectedEspecieId.value
  if (!especieId) { variedadeSearchResults.value = []; return }
  variedadeSearchLoading.value = true
  try {
    const url = `/auth/especies/${especieId}/variedades${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`
    const res = await api.get(url)
    if (!res.ok) { variedadeSearchResults.value = []; return }
    const data = await res.json()
    variedadeSearchResults.value = (data ?? []).map((v: any) => ({
      id: v.id, nome: v.nome ?? null, is_crioula: !!v.is_crioula,
    }))
  } catch {
    variedadeSearchResults.value = []
  } finally {
    variedadeSearchLoading.value = false
  }
}

function openVariedadeDropdown() {
  if (!selectedEspecieId.value) return
  variedadeDropdownOpen.value = true
  // Pre-fill with full list on first focus so the user sees what's available.
  if (variedadeSearchResults.value.length === 0) runVariedadeSearch('')
}

function selectVariedade(v: VariedadeOption | null) {
  selectedVariedade.value = v
  variedadeDropdownOpen.value = false
  variedadeSearch.value = ''
  selectedVariedadeId.value = v?.id ?? null
  // The n-select v-model previously rescoped via @update:value; do it manually.
  if (selectedEspecieId.value) loadProfile()
}

/** Load the profile for the current species + variety scope. */
async function loadProfile() {
  const eid = selectedEspecieId.value
  if (!eid) { profile.value = null; return }
  loading.value = true
  profile.value = null
  try {
    const vid = selectedVariedadeId.value
    const url = vid
      ? `/auth/especies/${eid}/profile?variedade_id=${encodeURIComponent(vid)}`
      : `/auth/especies/${eid}/profile`
    const res = await api.get(url)
    if (!res.ok) {
      message.error('Erro ao carregar as dicas de cultivo')
      return
    }
    const data: Profile = await res.json()
    for (const cat of data.categorias) forms[cat.key] = blankForm()
    profile.value = data
    // Hydrate the picker chip from the authoritative API record. Lets a fresh
    // page load (via route param) immediately show a populated chip instead of
    // the bare search input.
    selectedEspecie.value = {
      id: data.especie.id,
      nome_popular: data.especie.nome_popular,
      nome_cientifico: data.especie.nome_cientifico,
      familia: data.especie.familia,
    }
  } catch {
    message.error('Erro de conexão')
  } finally {
    loading.value = false
  }
}

async function loadOpcoes(key: string) {
  if (opcoes[key]) return
  try {
    const res = await api.get(`/auth/especies/profile/${key}/opcoes`)
    if (!res.ok) return
    const data = await res.json()
    opcoes[key] = (data ?? []).map((o: any) => ({
      label: o.nome, value: o.id, descricao: o.descricao ?? null,
    }))
  } catch {
    /* ignore */
  }
}

/** Build the request payload for one category from its form model. */
function buildPayload(cat: Categoria): Record<string, unknown> | null {
  const f = forms[cat.key]

  // Marco Legal taxonomy gate — same checks the server enforces, replicated
  // here so the user sees a clear message instead of a 400.
  if (!f.declaracao_marco_legal) {
    message.warning('Marque a declaração de conformidade com a Lei nº 13.123/2015.')
    return null
  }
  if (f.tipo_conhecimento === 'fonte_publicada' && (f.fonte_citacao?.trim() ?? '').length < 10) {
    message.warning('Para citar uma fonte publicada, descreva a referência (mín. 10 caracteres).')
    return null
  }
  const taxonomy: Record<string, unknown> = {
    tipo_conhecimento: f.tipo_conhecimento,
    declaracao_marco_legal: true,
    ...(f.tipo_conhecimento === 'fonte_publicada' ? { fonte_citacao: f.fonte_citacao.trim() } : {}),
  }
  const base: Record<string, unknown> = { variedade_id: selectedVariedadeId.value, ...taxonomy }

  if (cat.shape === 'ref') {
    if (!f.ref) { message.warning('Selecione ou digite um valor'); return null }
    const known = (opcoes[cat.key] ?? []).some((o) => o.value === f.ref)
    return { ...base, ...(known ? { ref_id: f.ref } : { novo_nome: f.ref }) }
  }
  if (cat.shape === 'texto') {
    if (!f.texto.trim()) { message.warning('Preencha o campo'); return null }
    return { ...base, texto: f.texto.trim() }
  }
  if (cat.shape === 'dica_cultivo') {
    const video = (f.video_url ?? '').trim()
    const texto = (f.texto ?? '').trim()
    if (!video && !texto) {
      message.warning('Informe um vídeo do YouTube e/ou um texto com a dica'); return null
    }
    if (video && !youtubeVideoId(video)) {
      message.warning('O vídeo deve ser um link válido do YouTube'); return null
    }
    return { ...base, video_url: video || null, texto: texto || null }
  }
  if (cat.shape === 'mes_evento') {
    if (!f.tipo || !f.mes) { message.warning('Escolha o evento e o mês'); return null }
    return { ...base, tipo_evento: f.tipo, mes: f.mes }
  }
  if (f.dias_min == null && f.dias_max == null) {
    message.warning('Informe os dias mínimo e/ou máximo'); return null
  }
  return { ...base, dias_min: f.dias_min, dias_max: f.dias_max, parte_da_planta_id: f.parte }
}

/**
 * Delete one crowdsourced entry. The backend rejects requests from anyone
 * who isn't the row's creator, but we also hide the delete button client-side
 * for the same case so users don't see an action they can't perform.
 */
function deleteEntry(cat: Categoria, e: Entry) {
  if (!profile.value) return
  const especieId = profile.value.especie.id
  dialog.warning({
    title: 'Remover este registro?',
    content: 'A informação será excluída do banco compartilhado.',
    positiveText: 'Remover',
    negativeText: 'Cancelar',
    onPositiveClick: async () => {
      try {
        const res = await api.delete(`/auth/especies/${especieId}/profile/${cat.key}/${e.id}`)
        if (!res.ok) {
          const data = await res.json().catch(() => ({}))
          message.error(data?.error ?? 'Erro ao remover o registro')
          return
        }
        message.success('Registro removido')
        await loadProfile()
      } catch {
        message.error('Erro de conexão')
      }
    },
  })
}

/**
 * Phase 4 reviewer actions. Both confirm and unconfirm hit the backend's
 * revisor_botanico-gated routes; the server enforces the grant via
 * `requireGrant`, so a user without it gets a 403 even if they call manually.
 *
 * confirmEntry runs straight off the button (optional note can be added in
 * a future revision); openUnconfirmModal collects a required reason first.
 */
function confirmEntry(cat: Categoria, e: Entry) {
  if (!profile.value) return
  const especieId = profile.value.especie.id
  dialog.success({
    title: 'Confirmar este registro?',
    content: 'A confirmação será exibida publicamente associada ao seu perfil.',
    positiveText: 'Confirmar',
    negativeText: 'Cancelar',
    onPositiveClick: async () => {
      try {
        const res = await api.post(
          `/auth/especies/${especieId}/profile/${cat.key}/${e.id}/confirm`,
          {},
        )
        if (!res.ok) {
          const data = await res.json().catch(() => ({}))
          message.error(data?.error ?? 'Erro ao confirmar o registro')
          return
        }
        message.success('Registro confirmado')
        await loadProfile()
      } catch {
        message.error('Erro de conexão')
      }
    },
  })
}

const unconfirmModal = ref<{ open: boolean; cat: Categoria | null; entry: Entry | null; motivo: string }>({
  open: false, cat: null, entry: null, motivo: '',
})

function openUnconfirmModal(cat: Categoria, e: Entry) {
  unconfirmModal.value = { open: true, cat, entry: e, motivo: '' }
}

async function submitUnconfirm() {
  if (!profile.value) return
  const { cat, entry, motivo } = unconfirmModal.value
  if (!cat || !entry) return
  if (motivo.trim().length < 10) {
    message.warning('Descreva o motivo da remoção com pelo menos 10 caracteres')
    return
  }
  const especieId = profile.value.especie.id
  try {
    const res = await api.post(
      `/auth/especies/${especieId}/profile/${cat.key}/${entry.id}/unconfirm`,
      { motivo: motivo.trim() },
    )
    if (!res.ok) {
      const data = await res.json().catch(() => ({}))
      message.error(data?.error ?? 'Erro ao remover a confirmação')
      return
    }
    message.success('Confirmação removida')
    unconfirmModal.value = { open: false, cat: null, entry: null, motivo: '' }
    await loadProfile()
  } catch {
    message.error('Erro de conexão')
  }
}

async function submitEntry(cat: Categoria) {
  if (!profile.value) return
  const payload = buildPayload(cat)
  if (!payload) return

  submitting[cat.key] = true
  try {
    const res = await api.post(
      `/auth/especies/${profile.value.especie.id}/profile/${cat.key}`,
      payload,
    )
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(data?.error ?? 'Erro ao adicionar o dado')
      return
    }
    message.success('Contribuição adicionada')
    await loadProfile()
  } catch {
    message.error('Erro de conexão')
  } finally {
    submitting[cat.key] = false
  }
}

// ── Phase 6: botanical discussion ──────────────────────────────────────────

/**
 * Build the depth-aware render tree from the flat list. Walks each top-level
 * message and its replies in chronological order. Reply chains land beneath
 * their parent with a manual indent (`depth * 16px` in the template) — no
 * recursion in the template, which keeps the markup linear and predictable.
 * A reply pointing at an unknown parent (parent removed before children
 * loaded, or a stale id) renders as a top-level message.
 */
function buildDiscussaoTree(messages: DiscussaoMessage[]): DiscussaoNode[] {
  const byId = new Map(messages.map((m) => [m.id, m]))
  const childrenOf = new Map<string | null, DiscussaoMessage[]>()
  for (const m of messages) {
    const parent = m.em_resposta_a && byId.has(m.em_resposta_a) ? m.em_resposta_a : null
    const list = childrenOf.get(parent) ?? []
    list.push(m)
    childrenOf.set(parent, list)
  }
  const out: DiscussaoNode[] = []
  const walk = (parent: string | null, depth: number) => {
    const kids = childrenOf.get(parent) ?? []
    for (const k of kids) {
      out.push({ ...k, depth })
      walk(k.id, depth + 1)
    }
  }
  walk(null, 0)
  return out
}

function ensureDiscussao(key: string): DiscussaoState {
  if (!discussao[key]) {
    discussao[key] = { open: false, loading: false, messages: [], tree: [], count: 0 }
    discussaoDrafts[key] = discussaoDrafts[key] ?? ''
    replyingTo[key] = replyingTo[key] ?? null
    postingDiscussao[key] = postingDiscussao[key] ?? false
  }
  return discussao[key]
}

async function loadDiscussao(key: string) {
  if (!profile.value) return
  const state = ensureDiscussao(key)
  state.loading = true
  try {
    const res = await api.get(
      `/auth/especies/${profile.value.especie.id}/discussao/${key}`,
    )
    if (!res.ok) {
      const data = await res.json().catch(() => ({}))
      message.error(data?.error ?? 'Erro ao carregar discussão')
      return
    }
    const list = (await res.json()) as DiscussaoMessage[]
    state.messages = list
    state.tree = buildDiscussaoTree(list)
    state.count = list.filter((m) => !m.removido).length
  } catch {
    message.error('Erro de conexão')
  } finally {
    state.loading = false
  }
}

async function toggleDiscussao(key: string) {
  const state = ensureDiscussao(key)
  state.open = !state.open
  // Lazy-load on first open; subsequent toggles reuse the cached list.
  if (state.open && state.messages.length === 0 && !state.loading) {
    await loadDiscussao(key)
  }
}

async function postMessage(cat: Categoria) {
  if (!profile.value) return
  const state = ensureDiscussao(cat.key)
  const body = (discussaoDrafts[cat.key] ?? '').trim()
  if (body.length < 2) return
  postingDiscussao[cat.key] = true
  try {
    const res = await api.post(
      `/auth/especies/${profile.value.especie.id}/discussao/${cat.key}`,
      {
        corpo: body,
        em_resposta_a: replyingTo[cat.key] ?? null,
      },
    )
    if (!res.ok) {
      const data = await res.json().catch(() => ({}))
      message.error(data?.error ?? 'Erro ao publicar mensagem')
      return
    }
    discussaoDrafts[cat.key] = ''
    replyingTo[cat.key] = null
    await loadDiscussao(cat.key)
    state.open = true
  } catch {
    message.error('Erro de conexão')
  } finally {
    postingDiscussao[cat.key] = false
  }
}

function removeMessage(key: string, messageId: string) {
  dialog.warning({
    title: 'Remover esta mensagem?',
    content: 'A mensagem fica oculta e marcada como removida.',
    positiveText: 'Remover',
    negativeText: 'Cancelar',
    onPositiveClick: async () => {
      try {
        const res = await api.delete(`/auth/discussao/${messageId}`)
        if (!res.ok) {
          const data = await res.json().catch(() => ({}))
          message.error(data?.error ?? 'Erro ao remover mensagem')
          return
        }
        message.success('Mensagem removida')
        await loadDiscussao(key)
      } catch {
        message.error('Erro de conexão')
      }
    },
  })
}

function formatDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('pt-BR', {
      day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit',
    })
  } catch {
    return iso
  }
}

// ── Nova-espécie modal handlers ────────────────────────────────────────────
function openNovaEspecieModal() {
  novaEspecieForm.value = { nome_cientifico: '', nome_popular: '', familia: '', genero: '' }
  showNovaEspecieModal.value = true
}

function cancelNovaEspecie() {
  if (novaEspecieCreating.value) return
  showNovaEspecieModal.value = false
  novaEspecieForm.value = { nome_cientifico: '', nome_popular: '', familia: '', genero: '' }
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
    const body: Record<string, unknown> = { nome_cientifico: nc, nome_popular: np }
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
    // Hydrate the picker chip immediately so the user sees the new species
    // selected (loadProfile inside the watch will refresh from the API).
    selectedEspecie.value = {
      id: data.id,
      nome_popular: np,
      nome_cientifico: nc,
      familia: fam || null,
    }
    // Switching to a different id triggers the watch which does loadVariedades
    // + loadFotos + loadProfile. When the create endpoint resolved to an
    // already-selected id (it dedupes by nome_cientifico) the watch wouldn't
    // fire — do the work explicitly so the user still sees a refresh.
    const sameAsCurrent = selectedEspecieId.value === data.id
    selectedEspecieId.value = data.id
    if (sameAsCurrent) {
      await Promise.all([
        loadVariedades(data.id),
        loadFotos(data.id),
        loadProfile(),
      ])
    }
    message.success('Espécie cadastrada e selecionada')
    showNovaEspecieModal.value = false
    novaEspecieForm.value = { nome_cientifico: '', nome_popular: '', familia: '', genero: '' }
  } catch {
    message.error('Erro de conexão')
  } finally {
    novaEspecieCreating.value = false
  }
}

// ── Nova-variedade modal handlers ──────────────────────────────────────────
function openNovaVariedadeModal() {
  if (!selectedEspecieId.value) {
    message.warning('Selecione uma espécie antes de cadastrar uma variedade')
    return
  }
  novaVariedadeForm.value = { nome: '', is_crioula: false }
  showNovaVariedadeModal.value = true
}

function cancelNovaVariedade() {
  if (novaVariedadeCreating.value) return
  showNovaVariedadeModal.value = false
  novaVariedadeForm.value = { nome: '', is_crioula: false }
}

async function handleCreateVariedade() {
  const especieId = selectedEspecieId.value
  if (!especieId) return
  const nm = novaVariedadeForm.value.nome.trim()
  if (nm.length < 1) {
    message.warning('Informe o nome da variedade')
    return
  }
  novaVariedadeCreating.value = true
  try {
    const res = await api.post(`/auth/especies/${especieId}/variedades`, {
      nome: nm,
      is_crioula: novaVariedadeForm.value.is_crioula,
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(data?.error ?? 'Erro ao cadastrar variedade')
      return
    }
    // Append to the local list and select it immediately.
    const created: VariedadeOption = {
      id: data.id, nome: nm, is_crioula: novaVariedadeForm.value.is_crioula,
    }
    variedadeSearchResults.value = [...variedadeSearchResults.value, created]
    selectedVariedade.value = created
    selectedVariedadeId.value = data.id
    await loadProfile()
    message.success('Variedade cadastrada e selecionada')
    showNovaVariedadeModal.value = false
    novaVariedadeForm.value = { nome: '', is_crioula: false }
  } catch {
    message.error('Erro de conexão')
  } finally {
    novaVariedadeCreating.value = false
  }
}

/** Sync URL to the current (especie, variedade) selection. */
function syncRouteToSelection() {
  const eid = selectedEspecieId.value
  if (!eid) return
  const vid = selectedVariedadeId.value
  router.replace({
    name: 'perfil-especie',
    params: { especieId: eid },
    query: vid ? { variedade_id: vid } : {},
  })
}

// Changing the species resets the variety scope and reloads everything.
watch(selectedEspecieId, async (id) => {
  selectedVariedadeId.value = null
  selectedVariedade.value = null
  variedadeSearchResults.value = []
  variedadeSearch.value = ''
  if (!id) {
    selectedEspecie.value = null
    profile.value = null
    fotos.value = []
    return
  }
  syncRouteToSelection()
  // Varieties, photos and profile are independent — fetch in parallel.
  await Promise.all([loadVariedades(id), loadFotos(id), loadProfile()])
})

// Keep `?variedade_id=` in the URL in sync with the variety scope so a fresh
// reload restores the same view (and a newly-created variedade survives F5).
watch(selectedVariedadeId, () => {
  if (selectedEspecieId.value) syncRouteToSelection()
})

// Close picker dropdowns when the user clicks anywhere outside their wrappers.
function onDocumentMousedown(e: MouseEvent) {
  const t = e.target as Node
  if (especieDropdownOpen.value
      && especieWrapRef.value && !especieWrapRef.value.contains(t)) {
    especieDropdownOpen.value = false
  }
  if (variedadeDropdownOpen.value
      && variedadeWrapRef.value && !variedadeWrapRef.value.contains(t)) {
    variedadeDropdownOpen.value = false
  }
}

onMounted(() => {
  document.addEventListener('mousedown', onDocumentMousedown)
  const id = route.params.especieId
  if (typeof id !== 'string' || !id) return
  selectedEspecieId.value = id
  // Restore the variety scope from `?variedade_id=` once the watch has loaded
  // the species' variedades. The setTimeout(0) defers past the watcher's
  // initial async chain so loadProfile re-runs with the variety applied.
  const qVid = route.query.variedade_id
  if (typeof qVid === 'string' && qVid) {
    setTimeout(() => {
      if (selectedEspecieId.value !== id) return // user switched away meanwhile
      const match = variedadeSearchResults.value.find((v) => v.id === qVid)
      if (match) selectedVariedade.value = match
      selectedVariedadeId.value = qVid
      loadProfile()
    }, 0)
  }
})

onBeforeUnmount(() => {
  document.removeEventListener('mousedown', onDocumentMousedown)
})

// Phone/browser Back closes these modals instead of navigating away.
useBackButtonClose(showNovaEspecieModal)
useBackButtonClose(showNovaVariedadeModal)
// unconfirmModal is an object-wrapping ref; bridge its `.open` to a boolean ref.
useBackButtonClose(computed({
  get: () => unconfirmModal.value.open,
  set: (v) => { unconfirmModal.value.open = v },
}))
</script>

<style scoped lang="sass">
// Local breakpoint matches the rest of the views (MinhasPlantas, Mercado,
// TopMenu, etc. all declare $tablet: 640px). Used by the mobile-overrides
// block at the bottom.
$tablet: 640px

.especie-profile
  // 20px breathing room around the whole view so the card/title don't run
  // flush against the screen edges on mobile widths.
  padding: 20px

  // Input click-targets are enlarged for easier tapping — was 3× the Naive
  // default (102px), now reduced by ~1/3 (≈68px ⇒ 2× the default). Only the
  // click-target itself grows — dropdown option rows are untouched (their
  // padding/height is managed via the inline render-label styles).
  :deep(.n-base-selection)
    --n-height: 68px !important
  :deep(.n-input)
    --n-height: 68px !important
  :deep(.n-input-number)
    --n-height: 68px !important

// Title row — mirrors MinhasPlantas: a centered h1.titulo wrapped in a
// flex .container.
h1
  color: white
  text-align: center
  font-weight: bold
  font-size: 1.3rem
  margin-top: 0.5rem
  margin-bottom: 0.22rem

.container
  display: flex
  justify-content: center

// Same effective max-width as MinhasPlantas's .plantas-card (600px) so both
// views feel the same width across breakpoints.
.profile-card
  width: 100%
  max-width: 600px
  margin: 0 auto

  // Naive UI's n-card sets its padding via inline CSS vars on the card root,
  // which outweigh class-selector overrides. Target the padded children
  // directly with :deep so both header and content sit flush.
  :deep(.n-card__content)
    padding: 0
  :deep(.n-card-header)
    padding: 0

// The .rows wrapper carries display/flex/gap inline (see template) so child
// `margin: 0` rules can't undo it. Nothing else needed here for layout.

// Forced bottom margin on every child of .rows — !important so they cannot
// be defeated by later `margin: 0` rules of equal specificity (Vue scoped
// styles inherit source-order ties).
.intro,
.campo,
.escopo,
.categoria
  margin-bottom: 48px !important

.intro
  font-size: 0.9rem
  line-height: 1.5
  color: rgba(255, 255, 255, 0.75)
  margin-top: 0

.campo
  display: flex
  flex-direction: column
  gap: 6px

.campo-label
  font-size: 0.85rem
  font-weight: 500
  color: rgba(255, 255, 255, 0.7)

// Picker UI — ported from MinhasPlantas (Cadastrar Planta) so this view's
// Espécie/Variedade pickers behave identically: a chip when something is
// selected, otherwise an input with a custom dropdown that includes a
// "+ cadastrar nova …" row at the bottom.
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
  font-size: 0.95rem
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
  max-height: min(60vh, 600px)
  overflow-y: auto
  background-color: #18181c
  border: 1px solid rgba(255, 255, 255, 0.1)
  border-radius: 4px
  padding: 4px
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45)

.picker-empty
  padding: 12px
  text-align: center
  font-size: 0.85rem
  color: rgba(255, 255, 255, 0.5)

.picker-create-row
  &:hover
    background-color: rgba(127, 231, 196, 0.08) !important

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

  &:hover
    background-color: rgba(255, 255, 255, 0.04)

.plantio-row-body
  flex: 1
  min-width: 0

.escopo
  font-size: 0.85rem
  color: rgba(255, 255, 255, 0.7)
  margin-top: 0

.categoria
  padding-bottom: 28px
  border-bottom: 1px solid rgba(255, 255, 255, 0.08)

.categoria-titulo
  font-size: 1rem
  font-weight: 600
  margin-bottom: 6px

.entry-list
  list-style: none
  margin: 0 0 8px
  padding: 0
  display: flex
  flex-direction: column
  gap: 4px

.entry
  display: flex
  align-items: center
  flex-wrap: wrap
  gap: 8px
  font-size: 0.9rem

.entry-valor
  font-weight: 600

// "Dicas de cultivo" entry: a YouTube embed and/or a text tip stacked in a
// full-width block so the badges/author wrap onto the line below it.
.dica-entry
  display: flex
  flex-direction: column
  gap: 6px
  width: 100%

.dica-video
  position: relative
  width: 100%
  max-width: 480px
  aspect-ratio: 16 / 9
  border-radius: 8px
  overflow: hidden
  background: rgba(0, 0, 0, 0.3)

  iframe
    width: 100%
    height: 100%
    display: block
    border: 0

.dica-video-link
  color: #63e2b7
  word-break: break-all
  font-size: 0.82rem

.dica-texto
  font-weight: 400
  white-space: pre-wrap
  line-height: 1.45

// Stacked inputs (YouTube link + textarea) in the dica add-form.
.dica-form
  display: flex
  flex-direction: column
  gap: 8px
  width: 100%

.entry-desc
  font-size: 0.78rem
  color: rgba(255, 255, 255, 0.55)

.entry-author
  font-size: 0.72rem
  color: rgba(255, 255, 255, 0.45)
  margin-left: auto

.entry-delete
  margin-left: 4px

// Phase 5 consensus pills (👥 contribuintes, 🗺 sua região). Smaller margin
// so they sit close to the entry value, distinct from author/action buttons.
.consensus-pill
  margin-left: 4px

// Phase 6 — discussion panel. Mounts inside each categoria card, below the
// add-form. Closed by default; messages are lazy-loaded on toggle.
.discussao
  margin-top: 14px
  padding-top: 10px
  border-top: 1px solid rgba(255, 255, 255, 0.08)

.discussao-toggle
  font-size: 0.82rem
  color: rgba(255, 255, 255, 0.75)

.discussao-toggle-chev
  margin-left: 6px
  font-size: 0.72rem
  opacity: 0.7

.discussao-panel
  margin-top: 10px
  display: flex
  flex-direction: column
  gap: 12px

.discussao-empty
  font-size: 0.78rem
  color: rgba(255, 255, 255, 0.5)
  font-style: italic

.discussao-list
  list-style: none
  padding: 0
  margin: 0
  display: flex
  flex-direction: column
  gap: 8px

.discussao-msg
  background: rgba(255, 255, 255, 0.03)
  border-radius: 6px
  padding: 8px 10px
  font-size: 0.82rem

.discussao-reply
  border-left: 2px solid rgba(255, 255, 255, 0.12)
  background: rgba(255, 255, 255, 0.02)

.discussao-msg-head
  display: flex
  flex-wrap: wrap
  align-items: center
  gap: 8px
  margin-bottom: 4px

.discussao-msg-when
  font-size: 0.72rem
  color: rgba(255, 255, 255, 0.45)

.discussao-msg-body
  line-height: 1.4
  white-space: pre-wrap
  word-break: break-word

.discussao-msg-removed
  font-style: italic
  color: rgba(255, 255, 255, 0.4)

.discussao-reply-btn
  margin-top: 4px
  font-size: 0.72rem

.discussao-compose
  display: flex
  flex-direction: column
  align-items: stretch
  gap: 6px

.discussao-replying-to
  font-size: 0.74rem
  color: rgba(255, 255, 255, 0.55)
  display: flex
  align-items: center
  gap: 8px

.addform
  display: flex
  flex-direction: column
  align-items: center
  gap: 16px
  margin-top: 14px

.addform-inputs
  display: flex
  flex-wrap: wrap
  justify-content: center
  align-items: center
  gap: 14px
  width: 100%

.grow
  flex: 1
  min-width: 200px

// Add-form input widths — were previously inline `style="width: …px"`;
// extracted to classes so the mobile media query can collapse them to
// flex-fluid widths (inline styles outrank scoped CSS).
.input-evento
  width: 150px
.input-mes
  width: 140px
.input-dias
  width: 120px
.input-parte
  width: 200px

// Marco Legal taxonomy block — sits between the shape-specific inputs and
// the Adicionar button. Compact, three-line layout (radio row, optional
// citation, attestation tick). Border to read as a deliberate "legal" zone
// without using n-alert (which has its own padding/icon that don't fit
// inline with form controls).
.addform-marco-legal
  width: 100%
  display: flex
  flex-direction: column
  gap: 8px
  padding: 8px 12px
  border: 1px solid rgba(240, 160, 32, 0.25)
  background-color: rgba(240, 160, 32, 0.04)
  border-radius: 6px
  font-size: 0.82rem

.addform-citacao
  width: 100%

.addform-declaracao-text
  font-size: 0.78rem
  line-height: 1.4
  color: rgba(255, 255, 255, 0.8)

// Padding inside each rendered option pushes the option rows taller, which
// is the only reliable lever — `.n-base-select-option` is teleported to body
// so scoped/`:deep` rules from this card can't reach it. Generous vertical
// padding plus a hairline separator stops `.opcao-desc` from blending into
// the next option's name.
.esp-opt
  display: flex
  flex-direction: column
  gap: 4px
  padding: 18px 8px
  border-bottom: 1px solid rgba(255, 255, 255, 0.06)

.esp-opt-primary
  font-weight: 600
  line-height: 1.2

.esp-opt-secondary
  font-size: 0.78rem
  color: rgba(255, 255, 255, 0.55)
  line-height: 1.2

.opcao-label
  display: flex
  flex-direction: column
  gap: 4px
  padding: 18px 8px
  border-bottom: 1px solid rgba(255, 255, 255, 0.06)

.opcao-nome
  font-weight: 500
  line-height: 1.25

.opcao-desc
  font-size: 0.78rem
  color: rgba(255, 255, 255, 0.55)
  line-height: 1.45
  white-space: normal
  padding-bottom: 4px

.fotos-carousel
  width: 100%
  border-radius: 6px
  overflow: hidden

// Height now follows the photo: `` stamps the carousel with its
// aspect ratio, so a portrait shot fills the width instead of shrinking inside
// a 280px landscape frame. The 280px stays as the resting height.
// Sizing comes from the global `.carousel-fit-slide` rules (style.css): the
// photo renders at full width in its own aspect ratio, so a portrait shot fills
// the card instead of shrinking inside a 280px landscape frame.
.foto-slide
  background: rgba(0, 0, 0, 0.25)

// ──────────────────────────────────────────────────────────────────────────
// Mobile overrides (≤ $tablet). Same breakpoint TopMenu/Mercado/MinhasPlantas
// use. Most of this view is fluid by default; the rules below target the
// known overflow sites:
//   - .entry rows (multiple badges + author chip + 2–3 action buttons can't
//     fit a 360px viewport in one line)
//   - the add-form's fixed-width inputs (mes_evento, dias_plantio_colheita)
//   - the photos carousel taking too much vertical space above the fold
// ──────────────────────────────────────────────────────────────────────────
@media (max-width: $tablet)
  .especie-profile
    // 20px → 12px so the card edges sit closer to the screen on phones.
    padding: 12px

  // Tighter inter-section spacing — 48px reads as a gap on desktop but
  // wastes scroll on mobile.
  .intro,
  .campo,
  .escopo,
  .categoria
    margin-bottom: 32px !important

  .intro
    font-size: 0.85rem

  // Entry row — let multi-badge / action-button overflow wrap to a second
  // line. The auto-margin on `.entry-author` is what blocks the natural
  // wrap (it forces the chip to the far right) — drop it and let the
  // author chip land on its own line beneath the value + badges.
  .entry
    flex-wrap: wrap
    row-gap: 6px
    font-size: 0.85rem

  .entry-author
    margin-left: 0
    width: 100%
    margin-top: 2px

  // Smaller consensus / review pills so a typical entry row's badges still
  // read at a glance.
  .consensus-pill,
  .entry-review,
  .entry-delete
    margin-left: 2px

  // Form inputs — collapse rigid pixel widths to flex-fluid widths so a
  // 360px-wide viewport doesn't push the third input off-screen.
  .input-evento,
  .input-mes,
  .input-dias,
  .input-parte
    width: auto
    flex: 1 1 140px
    min-width: 0

  // The `.grow` select (ref / texto shapes) keeps stretching; lifting its
  // 200px minimum lets it shrink to the available column instead of
  // forcing a horizontal scroll on small phones.
  .grow
    min-width: 0

  .addform
    gap: 12px

  .addform-inputs
    gap: 10px

  // Marco Legal block — tighter padding so the three radio labels stack
  // without pushing the Adicionar button below the fold.
  .addform-marco-legal
    padding: 8px 10px
    font-size: 0.78rem

  // Discussion thread — reduce per-message padding; keep word-break so
  // long messages wrap inside the bubble.
  .discussao
    margin-top: 10px

  .discussao-msg
    padding: 6px 8px
    font-size: 0.78rem

  .discussao-msg-head
    gap: 6px

  .discussao-msg-when
    font-size: 0.68rem

  // Photos carousel — the resting height drops on a phone so a card with no
  // photo loaded yet doesn't dominate the fold. Once a photo reports its size
  // the carousel's own aspect-ratio takes over (capped at 70vh).
  .foto-slide
    min-height: 200px

  .categoria-titulo
    font-size: 0.95rem

// Naive UI renders the card body as `.n-card > .n-card-content` (hyphen form,
// not the BEM `__content` targeted above), with its padding driven by inline
// CSS vars on the card root that outweigh class selectors — so override the
// content child directly with :deep to remove the padding entirely.
:deep(.n-card > .n-card-content)
  padding: 0
</style>

<!--
  Global (unscoped) overrides for Naive UI's teleported select menu — the
  dropdown lives directly under <body>, so it cannot be reached from a scoped
  block. Affects every n-select dropdown in the app: a roomier popup and a
  little more inner padding around the option list.
-->
<style>
.n-base-select-menu {
  /* Scale with viewport so the popup is genuinely tall on any screen,
     with a generous floor for very tall monitors. */
  max-height: min(80vh, 800px) !important;
  min-width: 320px;
}

.n-base-select-menu .n-base-select-option {
  padding: 0 !important; /* let our render-label inline padding own spacing */
}

/* Naive renders options inside a virtual list whose own max-height caps the
   visible area — bump it too, otherwise the outer menu has room but the
   scroller inside still shows only ~3–4 rows. */
.n-base-select-menu .n-virtual-list,
.n-base-select-menu .n-scrollbar,
.n-base-select-menu .n-scrollbar-container,
.n-base-select-menu .n-scrollbar-content {
  max-height: min(80vh, 800px) !important;
}
</style>

