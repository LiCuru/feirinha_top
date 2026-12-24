<template>
  <!--
    Identity header — avatar + nome + @slug with the bio underneath, laid out
    exactly like UserProfile's seller header so a person, a grupo's settings
    page and a grupo's public storefront all read as the same thing.

    `editavel` adds a pencil per field: nome/slug/bio open an edit MODAL (one
    window for the three, the input shape being the only difference), the
    avatar pencil opens a file picker. The component owns only the drafts —
    validation and the API calls stay with the parent via the `salvar` /
    `trocar-avatar` / `remover-avatar` events, because each host saves to a
    different endpoint.

    `comContatos` adds the contact block: WhatsApp numbers (clickable wa.me
    links), social profiles and ONE display address, each added through a modal
    with a público/privado toggle (turning público asks for confirmation, since
    it publishes the data on the public profile). All modals close on the
    mobile back button.
  -->
  <div class="ph-root">
    <!--
      Faixa própria no topo, alinhada à direita — hoje o toggle de privacidade
      das telas de edição. Linha separada de propósito: dentro de `.ph-header`
      ele era um item flex e comprimia o nome/avatar, e absoluto passaria por
      cima deles em nome longo.
    -->
    <div v-if="$slots.acoes" class="ph-acoes">
      <slot name="acoes" />
    </div>

    <div class="ph-header">
      <div
        class="ph-avatar-wrap"
        :class="{ 'ph-avatar-clicavel': editavel && !salvando }"
        @click="abrirSeletor"
      >
        <n-avatar v-if="avatarUrl" round :size="48" :src="avatarUrl" object-fit="cover" />
        <n-avatar v-else round :size="48">{{ iniciais }}</n-avatar>
        <template v-if="editavel">
          <input
            ref="arquivoInput"
            type="file"
            accept="image/*"
            style="display: none;"
            @change="onArquivoEscolhido"
          />
          <span class="ph-badge ph-badge-trocar" title="Trocar imagem">
            <svg viewBox="0 0 24 24"><path fill="currentColor" d="M20.71,7.04C21.1,6.65 21.1,6 20.71,5.63L18.37,3.29C18,2.9 17.35,2.9 16.96,3.29L15.12,5.12L18.87,8.87M3,17.25V21H6.75L17.81,9.93L14.06,6.18L3,17.25Z" /></svg>
          </span>
          <!-- @click.stop so opening the confirm doesn't also open the file picker. -->
          <ConfirmarAntes titulo="Remover a imagem?"
            v-if="podeRemoverAvatar && avatarUrl"
            positive-text="Remover"
            negative-text="Cancelar"
            :positive-button-props="{ type: 'error' }"
            @positive-click="emit('remover-avatar')"
          >
            <template #trigger>
              <button class="ph-badge ph-badge-remover" type="button" title="Remover imagem" :disabled="salvando" @click.stop>
                <svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z" /></svg>
              </button>
            </template>
            Remover a imagem?
          </ConfirmarAntes>
        </template>
      </div>

      <div class="ph-textos">
        <!-- Nome -->
        <div class="ph-linha">
          <span class="ph-nome">{{ nome || '(sem nome)' }}</span>
          <button v-if="editavel" class="ph-editar ph-lapis" type="button" title="Editar nome" :disabled="salvando" @click="comecarEdicao('nome')">
            <svg viewBox="0 0 24 24"><path fill="currentColor" d="M20.71,7.04C21.1,6.65 21.1,6 20.71,5.63L18.37,3.29C18,2.9 17.35,2.9 16.96,3.29L15.12,5.12L18.87,8.87M3,17.25V21H6.75L17.81,9.93L14.06,6.18L3,17.25Z" /></svg>
          </button>
        </div>

        <!-- @slug — hidden entirely on read-only headers without one. -->
        <div v-if="slug || editavel" class="ph-linha">
          <span v-if="slug" class="ph-slug">@{{ slug }}</span>
          <span v-else class="ph-slug ph-vazio">definir @</span>
          <button v-if="editavel" class="ph-editar ph-lapis" type="button" title="Editar @" :disabled="salvando" @click="comecarEdicao('slug')">
            <svg viewBox="0 0 24 24"><path fill="currentColor" d="M20.71,7.04C21.1,6.65 21.1,6 20.71,5.63L18.37,3.29C18,2.9 17.35,2.9 16.96,3.29L15.12,5.12L18.87,8.87M3,17.25V21H6.75L17.81,9.93L14.06,6.18L3,17.25Z" /></svg>
          </button>
        </div>
      </div>
    </div>

    <!-- Bio -->
    <div class="ph-bio-linha">
      <p v-if="bio" class="ph-bio">{{ bio }}</p>
      <p v-else-if="editavel" class="ph-bio ph-vazio">Adicionar descrição…</p>
      <button v-if="editavel" class="ph-editar ph-lapis" type="button" title="Editar descrição" :disabled="salvando" @click="comecarEdicao('bio')">
        <svg viewBox="0 0 24 24"><path fill="currentColor" d="M20.71,7.04C21.1,6.65 21.1,6 20.71,5.63L18.37,3.29C18,2.9 17.35,2.9 16.96,3.29L15.12,5.12L18.87,8.87M3,17.25V21H6.75L17.81,9.93L14.06,6.18L3,17.25Z" /></svg>
      </button>
    </div>

    <!-- ══════════ Contatos (WhatsApp · redes sociais · endereço) ══════════ -->
    <template v-if="comContatos">
      <div v-if="whatsapps.length || redesSociais.length || enderecosVisiveis.length" class="ph-contatos">
        <!-- WhatsApp — each number opens a wa.me conversation. -->
        <a
          v-for="w in whatsapps"
          :key="'w-' + w.id"
          class="ph-contato ph-contato-link"
          :href="linkWhatsapp(w.numero)"
          target="_blank"
          rel="noopener"
        >
          <span class="ph-contato-icone"><svg viewBox="0 0 24 24" fill="currentColor"><path :d="WHATSAPP_PATH" /></svg></span>
          <span class="ph-contato-texto">{{ formatarTelefone(w.numero) }}</span>
          <!-- Chave público/privado do contato já cadastrado (2026-11-27).
               O span segura o clique: dentro de um link ele abriria o link. -->
          <span v-if="editavel && contatosPublicaveis" class="ph-publico" @click.prevent.stop>
            <n-switch size="small" :value="w.publico" :disabled="salvando" data-test="ph-publico-whatsapp" @update:value="(v: boolean) => onAlterarPublico('whatsapp', w.id, v)">
              <template #checked>Público</template>
              <template #unchecked>Privado</template>
            </n-switch>
          </span>
          <button v-if="editavel" class="ph-editar" type="button" title="Remover" :disabled="salvando" @click.prevent.stop="pedirRemocao('whatsapp', w.id, formatarTelefone(w.numero))">
            <svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,6.41L17.59,5L12,10.59L6.41,5L5,6.41L10.59,12L5,17.59L6.41,19L12,13.41L17.59,19L19,17.59L13.41,12L19,6.41Z" /></svg>
          </button>
        </a>

        <!-- Redes sociais — linked when the text looks like a URL. -->
        <component
          :is="linkSocial(s.perfil) ? 'a' : 'div'"
          v-for="s in redesSociais"
          :key="'s-' + s.id"
          class="ph-contato"
          :class="{ 'ph-contato-link': !!linkSocial(s.perfil) }"
          :href="linkSocial(s.perfil) ?? undefined"
          :target="linkSocial(s.perfil) ? '_blank' : undefined"
          rel="noopener"
        >
          <span class="ph-contato-icone"><RedeSocialIcone :perfil="s.perfil" /></span>
          <span class="ph-contato-texto">{{ rotuloSocial(s.perfil) }}</span>
          <!-- Chave público/privado do contato já cadastrado (2026-11-27).
               O span segura o clique: dentro de um link ele abriria o link. -->
          <span v-if="editavel && contatosPublicaveis" class="ph-publico" @click.prevent.stop>
            <n-switch size="small" :value="s.publico" :disabled="salvando" data-test="ph-publico-social" @update:value="(v: boolean) => onAlterarPublico('social', s.id, v)">
              <template #checked>Público</template>
              <template #unchecked>Privado</template>
            </n-switch>
          </span>
          <button v-if="editavel" class="ph-editar" type="button" title="Remover" :disabled="salvando" @click.prevent.stop="pedirRemocao('social', s.id, rotuloSocial(s.perfil))">
            <svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,6.41L17.59,5L12,10.59L6.41,5L5,6.41L10.59,12L5,17.59L6.41,19L12,13.41L17.59,19L19,17.59L13.41,12L19,6.41Z" /></svg>
          </button>
        </component>

        <!--
          Endereços — read-only shows only the chosen display address; editable
          lists them all, with the pin picking which one the header shows.
        -->
        <div v-for="e in enderecosVisiveis" :key="'e-' + e.id" class="ph-contato">
          <span class="ph-contato-icone"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12,11.5A2.5,2.5 0 0,1 9.5,9A2.5,2.5 0 0,1 12,6.5A2.5,2.5 0 0,1 14.5,9A2.5,2.5 0 0,1 12,11.5M12,2A7,7 0 0,0 5,9C5,14.25 12,22 12,22C12,22 19,14.25 19,9A7,7 0 0,0 12,2Z" /></svg></span>
          <span class="ph-contato-texto">{{ e.texto }}</span>
          <!-- Chave público/privado do contato já cadastrado (2026-11-27).
               O span segura o clique: dentro de um link ele abriria o link. -->
          <span v-if="editavel && contatosPublicaveis" class="ph-publico" @click.prevent.stop>
            <n-switch size="small" :value="e.publico" :disabled="salvando" data-test="ph-publico-endereco" @update:value="(v: boolean) => onAlterarPublico('endereco', e.id, v)">
              <template #checked>Público</template>
              <template #unchecked>Privado</template>
            </n-switch>
          </span>
          <button
            v-if="editavel && comEnderecoPrincipal"
            class="ph-editar ph-estrela"
            :class="{ ativa: e.principal }"
            type="button"
            :title="e.principal ? 'Exibido no perfil' : 'Exibir este endereço no perfil'"
            :disabled="salvando || e.principal"
            @click="emit('endereco-principal', e.id)"
          >
            <svg viewBox="0 0 24 24"><path fill="currentColor" d="M12,17.27L18.18,21L16.54,13.97L22,9.24L14.81,8.62L12,2L9.19,8.62L2,9.24L7.45,13.97L5.82,21L12,17.27Z" /></svg>
          </button>
          <button v-if="editavel" class="ph-editar" type="button" title="Remover" :disabled="salvando" @click="pedirRemocao('endereco', e.id, e.texto)">
            <svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,6.41L17.59,5L12,10.59L6.41,5L5,6.41L10.59,12L5,17.59L6.41,19L12,13.41L17.59,19L19,17.59L13.41,12L19,6.41Z" /></svg>
          </button>
        </div>
      </div>

      <!-- Add buttons — same chrome as the bottom action bar. -->
      <div v-if="editavel" class="ph-contato-botoes">
        <button class="ph-add-btn" type="button" :disabled="salvando" @click="abrirModal('whatsapp')">
          + <svg viewBox="0 0 24 24" fill="currentColor"><path :d="WHATSAPP_PATH" /></svg>
        </button>
        <button class="ph-add-btn" type="button" :disabled="salvando" @click="abrirModal('social')">+ rede social</button>
        <button class="ph-add-btn" type="button" :disabled="salvando" @click="abrirModal('endereco')">+ Endereço</button>
      </div>
    </template>

    <!-- ══════════ Horários (pedidos · entregas) ══════════ -->
    <template v-if="comHorarios">
      <div v-if="horarioPedidos || horarioEntregas || editavel" class="ph-contatos">
        <!-- Horário dos pedidos — gates the seller's listings in the feirinha. -->
        <div v-if="horarioPedidos || editavel" class="ph-contato">
          <span class="ph-contato-icone"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12,20A8,8 0 0,1 4,12A8,8 0 0,1 12,4A8,8 0 0,1 20,12A8,8 0 0,1 12,20M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M12.5,7H11V13L16.25,16.15L17,14.92L12.5,12.25V7Z" /></svg></span>
          <span class="ph-contato-texto" :class="{ 'ph-vazio': !horarioPedidos }">
            {{ horarioPedidos ? `Horário dos pedidos: ${formatarJanela(horarioPedidos)}` : 'Definir horário dos pedidos…' }}
          </span>
          <button v-if="editavel" class="ph-editar ph-lapis" type="button" title="Editar horário dos pedidos" :disabled="salvando" @click="abrirModalHorario('pedidos')">
            <svg viewBox="0 0 24 24"><path fill="currentColor" d="M20.71,7.04C21.1,6.65 21.1,6 20.71,5.63L18.37,3.29C18,2.9 17.35,2.9 16.96,3.29L15.12,5.12L18.87,8.87M3,17.25V21H6.75L17.81,9.93L14.06,6.18L3,17.25Z" /></svg>
          </button>
        </div>

        <!-- Horário das entregas — informational. -->
        <div v-if="horarioEntregas || editavel" class="ph-contato">
          <span class="ph-contato-icone"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M3,4A2,2 0 0,0 1,6V17H3A3,3 0 0,0 6,20A3,3 0 0,0 9,17H15A3,3 0 0,0 18,20A3,3 0 0,0 21,17H23V12L20,8H17V4M10,6L14,10L10,14V11H4V9H10M17,9.5H19.5L21.47,12H17M6,15.5A1.5,1.5 0 0,1 7.5,17A1.5,1.5 0 0,1 6,18.5A1.5,1.5 0 0,1 4.5,17A1.5,1.5 0 0,1 6,15.5M18,15.5A1.5,1.5 0 0,1 19.5,17A1.5,1.5 0 0,1 18,18.5A1.5,1.5 0 0,1 16.5,17A1.5,1.5 0 0,1 18,15.5Z" /></svg></span>
          <span class="ph-contato-texto" :class="{ 'ph-vazio': !horarioEntregas }">
            {{ horarioEntregas ? `Horário das entregas: ${formatarJanela(horarioEntregas)}` : 'Definir horário das entregas…' }}
          </span>
          <button v-if="editavel" class="ph-editar ph-lapis" type="button" title="Editar horário das entregas" :disabled="salvando" @click="abrirModalHorario('entregas')">
            <svg viewBox="0 0 24 24"><path fill="currentColor" d="M20.71,7.04C21.1,6.65 21.1,6 20.71,5.63L18.37,3.29C18,2.9 17.35,2.9 16.96,3.29L15.12,5.12L18.87,8.87M3,17.25V21H6.75L17.81,9.93L14.06,6.18L3,17.25Z" /></svg>
          </button>
        </div>
      </div>
    </template>

    <!-- ══════════ Modais de adição ══════════ -->
    <!--
      Editor de nome / @slug / descrição — one window for the three header
      fields, since only the input shape differs. Modal instead of an inline
      input so the mobile back button closes it (useBackButtonClose) like every
      other modal here, rather than leaving a half-typed field behind and
      navigating the user off the page.
    -->
    <n-modal :mask-closable="false"
      v-model:show="showModalCampo"
      preset="card"
      :title="tituloEdicao"
      style="width: min(92vw, 420px);"
      size="small"
      :bordered="false"
      @after-enter="focarCampo"
    >
      <div class="ph-modal-form">
        <n-input
          v-if="editando === 'bio'"
          ref="inputCampo"
          v-model:value="rascunho"
          type="textarea"
          :autosize="{ minRows: 3, maxRows: 10 }"
          maxlength="2000"
          placeholder="Descrição"
          :disabled="salvando"
        />
        <n-input
          v-else-if="editando === 'slug'"
          ref="inputCampo"
          :value="rascunho"
          maxlength="100"
          placeholder="meu-arroba"
          data-test="ph-arroba"
          @update:value="(t: string) => { rascunho = formatarArroba(t) }"
          :disabled="salvando"
          @keyup.enter="confirmarEdicao"
        >
          <template #prefix>@</template>
        </n-input>
        <n-input
          v-else
          ref="inputCampo"
          v-model:value="rascunho"
          maxlength="255"
          placeholder="Nome"
          :disabled="salvando"
          @keyup.enter="confirmarEdicao"
        />
        <span v-if="editando === 'slug' && slugHint" class="ph-hint">{{ slugHint }}</span>
        <div class="ph-editor-acoes">
          <n-button size="small" secondary :disabled="salvando" @click="cancelarEdicao">Cancelar</n-button>
          <n-button size="small" type="primary" :disabled="salvando" @click="confirmarEdicao">Salvar</n-button>
        </div>
      </div>
    </n-modal>

    <n-modal :mask-closable="false" v-model:show="showModalWhatsapp" preset="card" title="Adicionar WhatsApp" style="width: min(92vw, 420px);" size="small" :bordered="false">
      <div class="ph-modal-form">
        <!--
          `type=tel` + `inputmode=tel` so mobile opens the phone keypad instead
          of the full keyboard. 'tel' rather than 'numeric' because the field
          accepts the punctuation in the placeholder — the dial pad keeps
          `+ ( ) -` reachable, and submeterWhatsapp strips it all to digits
          anyway.
        -->
        <n-input
          :value="wForm.numero"
          placeholder="Ex: (11) 91234-5678"
          maxlength="20"
          :disabled="salvando"
          :input-props="{ type: 'tel', inputmode: 'tel', autocomplete: 'tel' }"
          @update:value="onNumeroInput"
          @keyup.enter="submeterWhatsapp"
        />
        <div v-if="contatosPublicaveis" class="ph-toggle-linha">
          <n-switch :value="wForm.publico" :disabled="salvando" @update:value="(v: boolean) => onTogglePublico('whatsapp', v)">
            <template #checked>Público</template>
            <template #unchecked>Privado</template>
          </n-switch>
          <span class="ph-hint">{{ wForm.publico ? 'Visível no perfil público' : 'Dado privado' }}</span>
        </div>
        <div class="ph-editor-acoes">
          <n-button size="small" secondary :disabled="salvando" @click="showModalWhatsapp = false">Cancelar</n-button>
          <n-button size="small" type="primary" :disabled="salvando || !whatsappValido" @click="submeterWhatsapp">Adicionar</n-button>
        </div>
      </div>
    </n-modal>

    <n-modal :mask-closable="false" v-model:show="showModalSocial" preset="card" title="Adicionar rede social" style="width: min(92vw, 420px);" size="small" :bordered="false">
      <div class="ph-modal-form">
        <!-- Só endereço (URL): é ele que vira link e ganha a logo da rede. -->
        <n-input v-model:value="sForm.perfil" placeholder="https://instagram.com/seuperfil" maxlength="255" :disabled="salvando" :status="sForm.perfil.trim() && !socialUrl ? 'error' : undefined" :input-props="{ type: 'url', inputmode: 'url', autocapitalize: 'off', autocomplete: 'off', spellcheck: false }" data-test="ph-social-input" @keyup.enter="submeterSocial">
          <template v-if="socialUrl" #prefix><span class="ph-contato-icone"><RedeSocialIcone :perfil="socialUrl" /></span></template>
        </n-input>
        <span class="ph-hint" data-test="ph-social-hint">
          {{ sForm.perfil.trim() && !socialUrl
            ? 'Cole o endereço completo do perfil — por exemplo https://instagram.com/seuperfil. Só o @ não serve.'
            : 'Cole o endereço (link) do seu perfil ou página.' }}
        </span>
        <div v-if="contatosPublicaveis" class="ph-toggle-linha">
          <n-switch :value="sForm.publico" :disabled="salvando" @update:value="(v: boolean) => onTogglePublico('social', v)">
            <template #checked>Público</template>
            <template #unchecked>Privado</template>
          </n-switch>
          <span class="ph-hint">{{ sForm.publico ? 'Visível no perfil público' : 'Dado privado' }}</span>
        </div>
        <div class="ph-editor-acoes">
          <n-button size="small" secondary :disabled="salvando" @click="showModalSocial = false">Cancelar</n-button>
          <n-button size="small" type="primary" :disabled="salvando || !socialUrl" data-test="ph-social-adicionar" @click="submeterSocial">Adicionar</n-button>
        </div>
      </div>
    </n-modal>

    <n-modal :mask-closable="false" v-model:show="showModalEndereco" preset="card" title="Adicionar endereço" style="width: min(92vw, 420px);" size="small" :bordered="false">
      <div class="ph-modal-form">
        <!-- inputmode=numeric: a CEP is digits only, so mobile gets the keypad. -->
        <n-input
          :value="eForm.cep"
          placeholder="CEP — ex: 01001-000"
          maxlength="9"
          :disabled="salvando"
          :input-props="{ inputmode: 'numeric', autocomplete: 'postal-code' }"
          @update:value="onCepInput"
        />
        <div v-if="buscandoCep" class="ph-hint" role="status">Consultando CEP…</div>
        <div v-else-if="eForm.preview" class="ph-hint" role="status">{{ eForm.preview }}</div>
        <n-button v-else-if="eForm.cep.length === 9" ghost type="warning" @click="consultarCep">Consultar CEP de novo</n-button>
        <n-input v-model:value="eForm.complemento" placeholder="Complemento (opcional)" maxlength="255" :disabled="salvando" />
        <n-input v-model:value="eForm.nome" placeholder="Apelido do endereço (opcional)" maxlength="255" :disabled="salvando" />
        <div v-if="contatosPublicaveis" class="ph-toggle-linha">
          <n-switch :value="eForm.publico" :disabled="salvando" @update:value="(v: boolean) => onTogglePublico('endereco', v)">
            <template #checked>Público</template>
            <template #unchecked>Privado</template>
          </n-switch>
          <span class="ph-hint">{{ eForm.publico ? 'Visível no perfil público' : 'Dado privado' }}</span>
        </div>
        <div class="ph-editor-acoes">
          <n-button size="small" secondary :disabled="salvando" @click="showModalEndereco = false">Cancelar</n-button>
          <n-button size="small" type="primary" :disabled="salvando || buscandoCep || !eForm.preview" @click="submeterEndereco">Adicionar</n-button>
        </div>
      </div>
    </n-modal>

    <!-- Editor de horário (pedidos/entregas) — same window shape for both. -->
    <n-modal :mask-closable="false"
      v-model:show="showModalHorario"
      preset="card"
      :title="horarioTipo === 'pedidos' ? 'Horário dos pedidos' : 'Horário das entregas'"
      style="width: min(92vw, 420px);"
      size="small"
      :bordered="false"
    >
      <div class="ph-modal-form">
        <span class="ph-hint">
          {{ horarioTipo === 'pedidos'
            ? 'Dias e horário em que você recebe pedidos. Fora deles seus produtos ficam ocultos na feirinha.'
            : 'Dias e horário em que você realiza entregas (informativo, exibido no perfil).' }}
        </span>
        <!-- Dias da semana — all on = every day; hours alone also work. -->
        <div class="ph-dias">
          <button
            v-for="(sigla, d) in DIAS_SIGLA"
            :key="d"
            type="button"
            class="ph-dia-chip"
            :class="{ ativo: hDias[d] }"
            :disabled="salvando"
            @click="hDias[d] = !hDias[d]"
          >{{ sigla }}</button>
        </div>
        <span v-if="!hDias.some(Boolean)" class="ph-hint">Selecione ao menos um dia.</span>
        <div class="ph-horario-inputs">
          <n-time-picker
            v-model:formatted-value="hForm.inicio"
            value-format="HH:mm"
            format="HH:mm"
            placeholder="Início"
            :disabled="salvando"
            style="flex: 1;"
          />
          <span class="ph-horario-sep">às</span>
          <n-time-picker
            v-model:formatted-value="hForm.fim"
            value-format="HH:mm"
            format="HH:mm"
            placeholder="Fim"
            :disabled="salvando"
            style="flex: 1;"
          />
        </div>
        <span v-if="hForm.inicio && hForm.fim && hForm.inicio > hForm.fim" class="ph-hint">
          Início depois do fim: a janela atravessa a meia-noite ({{ hForm.inicio }} às {{ hForm.fim }} do dia seguinte).
        </span>
        <span v-if="(hForm.inicio && !hForm.fim) || (!hForm.inicio && hForm.fim)" class="ph-hint">
          Preencha início e fim — ou deixe os dois vazios para valer o dia inteiro.
        </span>
        <div class="ph-editor-acoes">
          <n-button v-if="horarioAtualDefinido" size="small" secondary type="error" :disabled="salvando" @click="limparHorario">
            Limpar
          </n-button>
          <n-button size="small" secondary :disabled="salvando" @click="showModalHorario = false">Cancelar</n-button>
          <n-button size="small" type="primary" :disabled="salvando || !horarioFormValido" @click="submeterHorario">Salvar</n-button>
        </div>
      </div>
    </n-modal>

    <!--
      Setting the horário dos pedidos hides the seller's listings outside the
      window — warn before it takes. Closable with the mobile back button
      (useBackButtonClose), like every other modal here.
    -->
    <n-modal :mask-closable="false"
      v-model:show="confirmPedidosOpen"
      preset="dialog"
      type="warning"
      title="Definir horário dos pedidos?"
      :content="`Fora de ${descricaoJanelaForm}, seus produtos NÃO serão exibidos na feirinha. Dentro desse horário, tudo volta a aparecer normalmente. Confirmar?`"
      positive-text="Definir horário"
      negative-text="Cancelar"
      @positive-click="confirmarHorarioPedidos"
    />

    <!--
      Turning a contact público publishes it — confirm before the switch takes.
      Cancel/close leaves the toggle on Privado (the switch only flips on
      positive-click, never optimistically).
    -->
    <n-modal :mask-closable="false"
      v-model:show="confirmPublicoOpen"
      preset="dialog"
      type="warning"
      title="Tornar público?"
      content="Este dado ficará visível para qualquer pessoa que abrir o perfil público. Confirmar?"
      positive-text="Tornar público"
      negative-text="Cancelar"
      @positive-click="confirmarPublico"
    />

    <!--
      Remover um contato (WhatsApp, rede social, endereço) sempre pede
      confirmação (2026-10-10): o X fica colado ao texto e um toque em falso
      no celular apagava o dado na hora, sem volta. O emit só sai no
      positive-click; o pai continua sendo quem chama a API.
    -->
    <n-modal :mask-closable="false"
      v-model:show="confirmRemocaoOpen"
      preset="dialog"
      type="error"
      :title="tituloRemocao"
      :content="removendo?.rotulo"
      positive-text="Remover"
      negative-text="Cancelar"
      data-test="confirm-remocao"
      @positive-click="confirmarRemocao"
    />
  </div>
</template>

<script setup lang="ts">
import ConfirmarAntes from './ConfirmarAntes.vue'
import { ref, computed } from 'vue'
import { useBackButtonClose } from '../utils/backButtonClose'
import { formatarArroba, arrobaPronto } from '../utils/arroba'
import { mascaraTelefone, formatarTelefone, linkWhatsapp, linkSocial, mascaraCep } from '../utils/contatoFormat'
import { normalizarUrlSocial, rotuloSocial } from '../utils/redeSocial'
import RedeSocialIcone from './RedeSocialIcone.vue'

type Campo = 'nome' | 'slug' | 'bio'
type TipoContato = 'whatsapp' | 'social' | 'endereco'
type TipoHorario = 'pedidos' | 'entregas'

interface ContatoWhatsapp { id: string; numero: string; publico: boolean }
interface ContatoSocial { id: string; perfil: string; publico: boolean }
interface ContatoEndereco { id: string; texto: string; publico: boolean; principal: boolean }
/**
 * A working-hours window: optional 'HH:MM' pair (inicio > fim crosses
 * midnight) + optional weekday subset (0 = domingo … 6 = sábado, null =
 * every day). At least one of the two is set — hosts pass null when the
 * window doesn't exist at all.
 */
interface JanelaHorario { inicio: string | null; fim: string | null; dias: number[] | null }

// Official WhatsApp glyph (same path AtualizarPerfil's heading used).
const WHATSAPP_PATH = 'M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z'

const props = withDefaults(defineProps<{
  avatarUrl?: string | null
  nome?: string | null
  slug?: string | null
  bio?: string | null
  editavel?: boolean
  /** True while the parent is persisting any field — disables the pencils. */
  salvando?: boolean
  podeRemoverAvatar?: boolean
  /** Shown under the slug editor (format rules differ per host). */
  slugHint?: string | null
  /** Enables the contact block (WhatsApp / redes sociais / endereço). */
  comContatos?: boolean
  /**
   * Whether this host's contacts carry a público/privado flag. True for both a
   * grupo and a person: each contact is private by default and only reaches the
   * public profile once its owner flips it (and, for a person, only while their
   * `perfil_publico` master switch is on too).
   */
  contatosPublicaveis?: boolean
  /**
   * Whether ONE address can be starred as the header's display address.
   *
   * Grupo-only. Kept apart from `contatosPublicaveis` because a person has no
   * `/auth/profile/enderecos/:id/principal` route — their público addresses all
   * show — so rendering the star there would give a control that 404s.
   */
  comEnderecoPrincipal?: boolean
  whatsapps?: ContatoWhatsapp[]
  redesSociais?: ContatoSocial[]
  enderecos?: ContatoEndereco[]
  /** CEP → formatted preview (or null on miss); the parent owns the endpoint. */
  buscarCep?: ((cep: string) => Promise<string | null>) | null
  /**
   * Enables the horários block: 'horário dos pedidos' (the daily window in
   * which the seller accepts orders — outside it their listings are hidden
   * from the feirinha) and 'horário das entregas' (informational). Null =
   * not set = listings always visible.
   */
  comHorarios?: boolean
  horarioPedidos?: JanelaHorario | null
  horarioEntregas?: JanelaHorario | null
}>(), {
  avatarUrl: null,
  nome: null,
  slug: null,
  bio: null,
  editavel: false,
  salvando: false,
  podeRemoverAvatar: false,
  slugHint: null,
  comContatos: false,
  contatosPublicaveis: true,
  comEnderecoPrincipal: false,
  whatsapps: () => [],
  redesSociais: () => [],
  enderecos: () => [],
  buscarCep: null,
  comHorarios: false,
  horarioPedidos: null,
  horarioEntregas: null,
})

const emit = defineEmits<{
  (e: 'salvar', payload: { campo: Campo; valor: string }): void
  (e: 'trocar-avatar', file: File): void
  (e: 'remover-avatar'): void
  (e: 'adicionar-whatsapp', payload: { numero: string; publico: boolean }): void
  (e: 'remover-whatsapp', id: string): void
  (e: 'adicionar-social', payload: { perfil: string; publico: boolean }): void
  (e: 'remover-social', id: string): void
  (e: 'adicionar-endereco', payload: { cep: string; complemento: string; nome: string; publico: boolean }): void
  (e: 'remover-endereco', id: string): void
  (e: 'endereco-principal', id: string): void
  /** Contato já cadastrado passa a público ou privado. */
  (e: 'alterar-publico', payload: { tipo: TipoContato; id: string; publico: boolean }): void
  /** All-null payload clears the window; dias null = every day. */
  (e: 'salvar-horario', payload: { tipo: TipoHorario; inicio: string | null; fim: string | null; dias: number[] | null }): void
}>()

const arquivoInput = ref<HTMLInputElement | null>(null)
const editando = ref<Campo | null>(null)
const rascunho = ref('')
const inputCampo = ref<{ focus: () => void } | null>(null)

// `editando` IS the modal's open state — bridge it to a writable computed so
// useBackButtonClose can close it (mobile back button) and so the modal's own
// mask/close-X route through the same reset as Cancelar.
const showModalCampo = computed<boolean>({
  get: () => editando.value !== null,
  set: (v) => { if (!v) editando.value = null },
})
useBackButtonClose(showModalCampo)

const tituloEdicao = computed(() =>
  editando.value === 'nome' ? 'Editar nome' : editando.value === 'slug' ? 'Editar @' : 'Editar descrição',
)

// Focus after the open transition — focusing while the modal is still animating
// gets undone by n-modal's own focus trap.
function focarCampo() { inputCampo.value?.focus() }

const iniciais = computed(() => {
  const n = props.nome ?? props.slug ?? ''
  if (!n) return '?'
  const parts = n.trim().split(/\s+/).filter(Boolean)
  const primeira = parts[0]?.[0] ?? ''
  const ultima = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : ''
  return (primeira + ultima).toUpperCase() || '?'
})

function comecarEdicao(campo: Campo) {
  rascunho.value = campo === 'nome' ? (props.nome ?? '') : campo === 'slug' ? (props.slug ?? '') : (props.bio ?? '')
  editando.value = campo
}
function cancelarEdicao() { editando.value = null }
function confirmarEdicao() {
  if (!editando.value) return
  // O @ é corrigido enquanto se digita (utils/arroba.ts), como ao criar grupo;
  // o hífen que sobrou no fim sai na hora de salvar.
  emit('salvar', { campo: editando.value, valor: editando.value === 'slug' ? arrobaPronto(rascunho.value) : rascunho.value })
  // Close optimistically: the header renders the PROPS, so a successful save
  // shows the new value and a failed one falls back to the old — either way
  // there is no stale draft to reconcile.
  editando.value = null
}

function abrirSeletor() {
  if (props.editavel && !props.salvando) arquivoInput.value?.click()
}
function onArquivoEscolhido(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (file) emit('trocar-avatar', file)
  // Reset so picking the same file again still fires change.
  input.value = ''
}

// ── Contatos ────────────────────────────────────────────────────────────────
/**
 * Read-only headers show only the address chosen for display — but only where
 * that choice EXISTS. A person has no `principal` flag (every público address
 * of theirs shows), so filtering on it there would hide all of them.
 */
const enderecosVisiveis = computed(() =>
  props.editavel || !props.comEnderecoPrincipal
    ? props.enderecos
    : props.enderecos.filter((e) => e.principal),
)

/**
 * Re-masks the number field on every keystroke.
 *
 * Backspacing over a separator ('(11) ' → '(11)') removes no DIGIT, so
 * re-masking would put the separator straight back and the field would look
 * stuck — when the input got shorter but the digits didn't change, drop the
 * last digit instead.
 */
function onNumeroInput(bruto: string) {
  const digitosAntes = wForm.value.numero.replace(/\D/g, '')
  let digitos = bruto.replace(/\D/g, '')
  if (bruto.length < wForm.value.numero.length && digitos === digitosAntes) {
    digitos = digitos.slice(0, -1)
  }
  wForm.value.numero = mascaraTelefone(digitos)
}

// Modal state — one boolean per modal so each closes on the mobile back button
// (useBackButtonClose keeps a stack: the confirm closes before the add modal).
const showModalWhatsapp = ref(false)
const showModalSocial = ref(false)
const showModalEndereco = ref(false)
useBackButtonClose(showModalWhatsapp)
useBackButtonClose(showModalSocial)
useBackButtonClose(showModalEndereco)

const wForm = ref({ numero: '', publico: false })
const sForm = ref({ perfil: '', publico: false })
const eForm = ref({ cep: '', complemento: '', nome: '', publico: false, preview: null as string | null })
const buscandoCep = ref(false)

function abrirModal(tipo: TipoContato) {
  if (tipo === 'whatsapp') { wForm.value = { numero: '', publico: false }; showModalWhatsapp.value = true }
  else if (tipo === 'social') { sForm.value = { perfil: '', publico: false }; showModalSocial.value = true }
  else { buscandoCep.value = false; eForm.value = { cep: '', complemento: '', nome: '', publico: false, preview: null }; showModalEndereco.value = true }
}

// Público confirmation — the switch flips only on positive-click.
const confirmandoPublico = ref<TipoContato | null>(null)
// Contato JÁ cadastrado que a pessoa pediu para tornar público — mesma
// confirmação; o emit só sai no "Tornar público".
const publicandoContato = ref<{ tipo: TipoContato; id: string } | null>(null)
const confirmPublicoOpen = computed<boolean>({
  get: () => confirmandoPublico.value !== null || publicandoContato.value !== null,
  set: (v) => { if (!v) { confirmandoPublico.value = null; publicandoContato.value = null } },
})
useBackButtonClose(confirmPublicoOpen)

// Confirmação de remoção — um só modal para os três tipos de contato.
const removendo = ref<{ tipo: TipoContato; id: string; rotulo: string } | null>(null)
const confirmRemocaoOpen = computed<boolean>({
  get: () => removendo.value !== null,
  set: (v) => { if (!v) removendo.value = null },
})
useBackButtonClose(confirmRemocaoOpen)
const tituloRemocao = computed(() => {
  const t = removendo.value?.tipo
  return t === 'whatsapp' ? 'Remover este WhatsApp?'
    : t === 'social' ? 'Remover esta rede social?'
    : 'Remover este endereço?'
})
function pedirRemocao(tipo: TipoContato, id: string, rotulo: string) {
  removendo.value = { tipo, id, rotulo }
}
function confirmarRemocao() {
  const r = removendo.value
  removendo.value = null
  if (!r) return
  if (r.tipo === 'whatsapp') emit('remover-whatsapp', r.id)
  else if (r.tipo === 'social') emit('remover-social', r.id)
  else emit('remover-endereco', r.id)
}

function onTogglePublico(tipo: TipoContato, valor: boolean) {
  if (!valor) {
    if (tipo === 'whatsapp') wForm.value.publico = false
    else if (tipo === 'social') sForm.value.publico = false
    else eForm.value.publico = false
    return
  }
  confirmandoPublico.value = tipo
}
/** Chave de um contato da lista: privado sai na hora; público pede confirmação. */
function onAlterarPublico(tipo: TipoContato, id: string, valor: boolean) {
  if (!valor) { emit('alterar-publico', { tipo, id, publico: false }); return }
  publicandoContato.value = { tipo, id }
}
function confirmarPublico() {
  const alvo = publicandoContato.value
  if (alvo) {
    publicandoContato.value = null
    emit('alterar-publico', { ...alvo, publico: true })
    return
  }
  const tipo = confirmandoPublico.value
  confirmandoPublico.value = null
  if (tipo === 'whatsapp') wForm.value.publico = true
  else if (tipo === 'social') sForm.value.publico = true
  else if (tipo === 'endereco') eForm.value.publico = true
}

const whatsappValido = computed(() => {
  const d = wForm.value.numero.replace(/\D/g, '')
  return d.length >= 10 && d.length <= 13
})

// ── Horários (pedidos / entregas) ───────────────────────────────────────────
const DIAS_SIGLA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'] as const

const showModalHorario = ref(false)
const horarioTipo = ref<TipoHorario>('pedidos')
const hForm = ref<{ inicio: string | null; fim: string | null }>({ inicio: null, fim: null })
// One toggle per weekday (index 0 = domingo). All on = every day.
const hDias = ref<boolean[]>(Array(7).fill(true))
// Warning before the pedidos window takes effect (it hides listings outside
// it). Both close on the mobile back button, one level per press.
const confirmPedidosOpen = ref(false)
useBackButtonClose(showModalHorario)
useBackButtonClose(confirmPedidosOpen)

const horarioAtualDefinido = computed(() =>
  horarioTipo.value === 'pedidos' ? !!props.horarioPedidos : !!props.horarioEntregas,
)

/** "Seg a Sex" for a consecutive run, "Seg, Qua, Sáb" otherwise, null = every day. */
function formatarDias(dias: number[] | null): string | null {
  if (!dias || dias.length === 0 || dias.length === 7) return null
  const orden = [...dias].sort((a, b) => a - b)
  const consecutivos = orden.length >= 3 && orden.every((d, i) => i === 0 || d === orden[i - 1]! + 1)
  if (consecutivos) return `${DIAS_SIGLA[orden[0]!]} a ${DIAS_SIGLA[orden[orden.length - 1]!]}`
  return orden.map((d) => DIAS_SIGLA[d]).join(', ')
}

/** Header line for a window: "Seg a Sex, 08:00 às 18:00" / "Sáb" / "08:00 às 18:00". */
function formatarJanela(j: JanelaHorario): string {
  const partes: string[] = []
  const dias = formatarDias(j.dias)
  if (dias) partes.push(dias)
  if (j.inicio && j.fim) partes.push(`${j.inicio} às ${j.fim}`)
  return partes.join(', ')
}

function abrirModalHorario(tipo: TipoHorario) {
  horarioTipo.value = tipo
  const atual = tipo === 'pedidos' ? props.horarioPedidos : props.horarioEntregas
  hForm.value = { inicio: atual?.inicio ?? null, fim: atual?.fim ?? null }
  hDias.value = Array.from({ length: 7 }, (_, d) => !atual?.dias || atual.dias.includes(d))
  showModalHorario.value = true
}

/** Selected days → payload: null when all 7 are on (no day restriction). */
function diasSelecionados(): number[] | null {
  const sel = hDias.value.flatMap((on, d) => (on ? [d] : []))
  return sel.length === 7 ? null : sel
}

// Hours must come as a pair (or not at all) and at least one day must be on.
const horarioFormValido = computed(() => {
  if ((hForm.value.inicio && !hForm.value.fim) || (!hForm.value.inicio && hForm.value.fim)) return false
  return hDias.value.some(Boolean)
})

/** Human description of the drafted window — feeds the warning modal text. */
const descricaoJanelaForm = computed(() => {
  const partes: string[] = []
  const dias = formatarDias(diasSelecionados())
  if (dias) partes.push(dias)
  if (hForm.value.inicio && hForm.value.fim) partes.push(`${hForm.value.inicio} às ${hForm.value.fim}`)
  return partes.join(', ') || 'todos os dias'
})

function payloadHorario(): { inicio: string | null; fim: string | null; dias: number[] | null } {
  const temHoras = !!(hForm.value.inicio && hForm.value.fim)
  return {
    inicio: temHoras ? hForm.value.inicio : null,
    fim: temHoras ? hForm.value.fim : null,
    dias: diasSelecionados(),
  }
}

function submeterHorario() {
  if (!horarioFormValido.value) return
  const payload = payloadHorario()
  const restringe = !!(payload.inicio || payload.dias)
  if (horarioTipo.value === 'pedidos' && restringe) {
    // The pedidos window changes what buyers can see — confirm first.
    confirmPedidosOpen.value = true
    return
  }
  // Entregas, or a pedidos draft with no restriction at all (= clearing).
  emit('salvar-horario', { tipo: horarioTipo.value, ...payload })
  showModalHorario.value = false
}

function confirmarHorarioPedidos() {
  emit('salvar-horario', { tipo: 'pedidos', ...payloadHorario() })
  confirmPedidosOpen.value = false
  showModalHorario.value = false
}

/** Clears the window entirely — listings become always visible. */
function limparHorario() {
  emit('salvar-horario', { tipo: horarioTipo.value, inicio: null, fim: null, dias: null })
  showModalHorario.value = false
}

// No backspace-over-separator guard here (unlike onNumeroInput): the mask only
// emits the hyphen when a digit follows it, so the value never ENDS in one and
// there is no separator for a backspace to get stuck on.
function onCepInput(bruto: string) {
  eForm.value.cep = mascaraCep(bruto)
  eForm.value.preview = null
  void consultarCep()
}

let consultaCep = 0
async function consultarCep() {
  const atual = ++consultaCep
  const form = eForm.value
  const digits = form.cep.replace(/\D/g, '')
  if (digits.length !== 8 || !props.buscarCep) { buscandoCep.value = false; return }
  buscandoCep.value = true
  try {
    const preview = await props.buscarCep(digits)
    if (atual === consultaCep) form.preview = preview
  } catch {
    if (atual === consultaCep) form.preview = null
  } finally {
    if (atual === consultaCep) buscandoCep.value = false
  }
}

// Submits close optimistically (same contract as the field edits): the parent
// persists, toasts, and refreshes the arrays this component renders.
function submeterWhatsapp() {
  if (!whatsappValido.value) return
  emit('adicionar-whatsapp', { numero: wForm.value.numero.trim(), publico: wForm.value.publico })
  showModalWhatsapp.value = false
}
// Só endereço (URL) entra: null enquanto o digitado não for um.
const socialUrl = computed(() => normalizarUrlSocial(sForm.value.perfil))
function submeterSocial() {
  const perfil = socialUrl.value
  if (!perfil) return
  emit('adicionar-social', { perfil, publico: sForm.value.publico })
  showModalSocial.value = false
}
function submeterEndereco() {
  if (!eForm.value.preview) return
  emit('adicionar-endereco', {
    cep: eForm.value.cep.replace(/\D/g, ''),
    complemento: eForm.value.complemento.trim(),
    nome: eForm.value.nome.trim(),
    publico: eForm.value.publico,
  })
  showModalEndereco.value = false
}
</script>

<style scoped lang="sass">
// Sizes and colours mirror UserProfile's .seller-header / .seller-nome /
// .seller-handle / .seller-bio, so the three hosts and the public profile
// stay visually interchangeable.
.ph-root
  width: 100%
  max-width: 600px
  margin: 0 auto
  padding: 0 16px
  box-sizing: border-box

.ph-header
  display: flex
  align-items: center
  gap: 14px
  padding: 8px 4px 0

.ph-avatar-wrap
  position: relative
  flex: none

.ph-avatar-clicavel
  cursor: pointer

.ph-badge
  position: absolute
  display: flex
  align-items: center
  justify-content: center
  width: 20px
  height: 20px
  border-radius: 50%
  background-color: rgb(24, 24, 28)
  border: 1px solid rgba(255, 255, 255, 0.25)
  color: rgba(255, 255, 255, 0.8)
  padding: 0
  cursor: pointer

  svg
    width: 12px
    height: 12px

.ph-badge-trocar
  bottom: -2px
  right: -2px

.ph-badge-remover
  top: -2px
  right: -2px

  &:hover
    color: #e88080

.ph-acoes
  display: flex
  flex-direction: column
  align-items: flex-end
  gap: 4px
  padding: 0 4px 6px

.ph-textos
  display: flex
  flex-direction: column
  min-width: 0
  flex: 1

.ph-linha
  display: flex
  align-items: center
  gap: 6px
  min-width: 0

.ph-nome
  font-size: 1.1rem
  font-weight: 600
  color: rgba(255, 255, 255, 0.82)
  overflow-wrap: anywhere

.ph-slug
  font-size: 0.85rem
  color: rgba(255, 255, 255, 0.5)
  margin-top: 2px
  overflow-wrap: anywhere

.ph-vazio
  font-style: italic
  color: rgba(255, 255, 255, 0.35)

.ph-editar
  background: none
  border: none
  padding: 2px
  display: flex
  align-items: center
  color: rgba(255, 255, 255, 0.45)
  cursor: pointer

  svg
    width: 14px
    height: 14px

  &:hover
    color: #fff

  &:disabled
    opacity: 0.4
    cursor: default

// The EDIT pencils, matching MinhasPlantas' .inline-edit-pencil: amber glyph at
// 0.6 opacity, full on hover. Only the pencils — the "Remover" X buttons and
// the ph-estrela star share .ph-editar for layout but mean different things, so
// they keep the neutral white (destructive) and green (active) they had.
.ph-lapis
  color: #FFC107
  opacity: 0.6

  &:hover
    color: #FFC107
    opacity: 1

// Same treatment for the pencil badge on the avatar — it is the avatar's edit
// affordance, so it reads as one of the pencils rather than as chrome.
.ph-badge-trocar svg
  color: #FFC107

// Shared by every modal in this component (field editor, contatos, horários).
// Every modal's footer row (field editor, contatos, horários): the actions
// spread across the width rather than hugging the right edge, so Cancelar and
// Adicionar/Salvar are equally reachable with either thumb on a phone.
.ph-editor-acoes
  display: flex
  justify-content: space-around
  gap: 8px

.ph-hint
  font-size: 0.72rem
  color: rgba(255, 255, 255, 0.5)
  margin-bottom: 4px

.ph-bio-linha
  display: flex
  align-items: flex-start
  gap: 6px
  padding: 0 4px

.ph-bio
  flex: 1
  min-width: 0
  margin: 4px 0 0
  color: rgba(255, 255, 255, 0.75)
  font-size: 0.9rem
  line-height: 1.4
  white-space: pre-wrap  // preserve the line breaks the author typed
  overflow-wrap: anywhere

// ── Contatos ────────────────────────────────────────────────────────────────
.ph-contatos
  display: flex
  flex-direction: column
  gap: 6px
  margin-top: 10px
  padding: 0 4px

.ph-contato
  display: flex
  align-items: center
  gap: 8px
  min-width: 0
  font-size: 0.85rem
  color: rgba(255, 255, 255, 0.75)
  text-decoration: none

.ph-contato-link
  cursor: pointer

  &:hover .ph-contato-texto
    color: #fff
    text-decoration: underline

.ph-contato-icone
  display: flex
  flex: none
  color: rgba(255, 255, 255, 0.55)

  svg
    width: 16px
    height: 16px

.ph-contato-texto
  min-width: 0
  overflow-wrap: anywhere

// Pin/star that picks the header's display address — active matches the
// bottom bar's green accent.
.ph-estrela.ativa
  color: #7fe7c4
  opacity: 1

// "+ whatsapp / + rede social / + Endereço" — same chrome as the
// bottom-action-bar buttons (AtualizarGrupo): dark band, hairline border,
// muted-white text that lights up on hover.
.ph-publico
  display: inline-flex
  align-items: center
  flex-shrink: 0

.ph-contato-botoes
  display: flex
  flex-wrap: wrap
  gap: 8px
  margin-top: 10px
  padding: 0 4px

.ph-add-btn
  display: inline-flex
  align-items: center
  gap: 6px
  padding: 6px 12px
  border-radius: 8px
  background-color: rgb(24, 24, 28)
  border: 1px solid rgba(255, 255, 255, 0.1)
  color: rgba(255, 255, 255, 0.75)
  font-size: 0.8rem
  font-family: inherit
  cursor: pointer
  transition: background-color 0.15s, color 0.15s

  svg
    width: 16px
    height: 16px

  &:hover
    background-color: rgba(255, 255, 255, 0.06)
    color: #fff

  &:active
    background-color: rgba(255, 255, 255, 0.1)

  &:disabled
    opacity: 0.5
    cursor: default

.ph-modal-form
  display: flex
  flex-direction: column
  gap: 12px

.ph-toggle-linha
  display: flex
  align-items: center
  gap: 10px

.ph-horario-inputs
  display: flex
  align-items: center
  gap: 8px

// Weekday chips — same chrome as .ph-add-btn, with the bottom bar's green
// accent when the day is on.
.ph-dias
  display: flex
  flex-wrap: wrap
  gap: 6px

.ph-dia-chip
  padding: 5px 0
  flex: 1
  min-width: 38px
  border-radius: 8px
  background-color: rgb(24, 24, 28)
  border: 1px solid rgba(255, 255, 255, 0.1)
  color: rgba(255, 255, 255, 0.45)
  font-size: 0.75rem
  font-family: inherit
  cursor: pointer
  transition: background-color 0.15s, color 0.15s, border-color 0.15s

  &.ativo
    color: #7fe7c4
    border-color: rgba(127, 231, 196, 0.45)
    background-color: rgba(127, 231, 196, 0.08)

  &:disabled
    opacity: 0.5
    cursor: default

.ph-horario-sep
  flex: none
  font-size: 0.85rem
  color: rgba(255, 255, 255, 0.6)
</style>
