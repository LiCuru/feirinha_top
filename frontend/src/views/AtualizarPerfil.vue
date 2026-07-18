<template>
    <n-dialog-provider>
        <!--
          Sub-tab strip teleported into TopMenu's icons row (same
          #topmenu-actions-slot Mercado and MinhasPlantas use for their own
          sub-tabs). Two views share this host component:
            • perfil → the original AtualizarPerfil content below
            • grupos → the embedded `<MeusGrupos />` component
          Both routes (`/perfil` and `/grupos`) map to AtualizarPerfil in
          router.ts; `activeSubTab` reads `route.name` so direct deep-links
          to `/grupos` open with the correct sub-tab pre-selected.
        -->
        <!--
          Lens: in grupo context the strip is hidden entirely — the personal
          perfil option doesn't apply, and a lone "grupos" tab would be
          navigation to nowhere. The view below still renders (MeusGrupos).
        -->
        <Teleport v-if="!grupoContexto" to="#topmenu-actions-slot">
            <n-tabs
                :value="activeSubTab"
                type="line"
                justify-content="space-evenly"
                class="perfil-subtabs"
                @update:value="onSubTabChange"
            >
                <!-- Lens: in grupo context the personal perfil option is
                     hidden — the identity in play is the grupo's, so only
                     the grupos sub-tab remains. -->
                <n-tab-pane v-if="!grupoContexto" name="perfil">
                    <template #tab>
                        <n-icon :size="20" title="Perfil" style="vertical-align: middle;">
                            <svg viewBox="0 0 24 24"><path fill="currentColor" d="M12,4A4,4 0 0,1 16,8A4,4 0 0,1 12,12A4,4 0 0,1 8,8A4,4 0 0,1 12,4M12,14C16.42,14 20,15.79 20,18V20H4V18C4,15.79 7.58,14 12,14Z"/></svg>
                        </n-icon>
                    </template>
                </n-tab-pane>
                <n-tab-pane name="grupos">
                    <template #tab>
                        <n-icon :size="20" title="Meus grupos" style="vertical-align: middle;">
                            <svg viewBox="0 0 24 24"><path fill="currentColor" d="M16,13C15.71,13 15.38,13 15.03,13.05C16.19,13.89 17,15 17,16.5V19H23V16.5C23,14.17 18.33,13 16,13M8,13C5.67,13 1,14.17 1,16.5V19H15V16.5C15,14.17 10.33,13 8,13M8,11A3,3 0 0,0 11,8A3,3 0 0,0 8,5A3,3 0 0,0 5,8A3,3 0 0,0 8,11M16,11A3,3 0 0,0 19,8A3,3 0 0,0 16,5A3,3 0 0,0 13,8A3,3 0 0,0 16,11Z"/></svg>
                        </n-icon>
                    </template>
                </n-tab-pane>
            </n-tabs>
        </Teleport>

        <!--
          Sub-tab "grupos" → render `<MeusGrupos />` and *only* that.
          Everything below `v-else` is the original AtualizarPerfil content;
          wrapping the whole tree in v-if keeps the two sub-views fully
          separate (no shared state leaks, no stale DOM between tabs).
        -->
        <MeusGrupos v-if="activeSubTab === 'grupos'" />
        <template v-else>
        <div class='container'>
            <h1 class='titulo'>Perfil</h1>
        </div>
        <div class='container'>
            <div class="avatar-wrap">
                <n-avatar
                    round
                    :size="120"
                    :src="avatarPreview || avatarUrl || undefined"
                    fallback-src="/logo.png"
                    object-fit="cover"
                />
            </div>
        </div>
        <div class='container'>
            <input
                ref="avatarFileInput"
                type="file"
                accept="image/jpeg,image/png,image/gif,image/webp"
                style="display: none;"
                @change="handleAvatarFileChange"
            />
            <!--
              One-click avatar update: picking a file triggers the upload + the
              `/auth/profile/avatar` PUT immediately (see handleAvatarFileChange).
              Was a three-button strip ("Escolher imagem" → "Salvar foto" → "Cancelar")
              that almost everyone double-tapped through anyway, leaving the
              "Salvar" button as an extra step rather than a confirmation gate.
              The button shows a spinner during the upload so the action is
              still observable.
            -->
            <n-button
                type="primary"
                :loading="avatarSaving"
                :disabled="avatarSaving"
                @click="triggerAvatarFilePicker"
            >
                Escolher imagem
            </n-button>
        </div>

        <div class='container'>
            <h1 class='titulo'>Nome</h1>
        </div>
        <div class='container'>
            <n-input
                class="profile-input"
                v-model:value="nomeInput"
                placeholder="Seu nome"
                :disabled="profileLoading || nomeSaving"
                maxlength="255"
                show-count
            />
        </div>
        <div class='container'>
            <n-button
                type="primary"
                :loading="nomeSaving"
                :disabled="profileLoading || !nomeChanged"
                @click="handleSaveNome"
            >
                Salvar nome
            </n-button>
        </div>

        <div class='container'>
            <h1 class='titulo'>@ do perfil</h1>
        </div>
        <div class='container'>
            <n-text class="profile-input" depth="3" style="font-size: 0.85rem; text-align: center;">
                URL pública: feirinhadesementes.com/<strong>{{ slugInput || 'seu-slug' }}</strong>
                <br/>
                Apenas letras minúsculas, números e hifens. Mínimo 2 caracteres.
            </n-text>
        </div>
        <div class='container'>
            <n-input
                class="profile-input"
                v-model:value="slugInput"
                placeholder="meu-slug"
                :disabled="profileLoading || slugSaving"
                maxlength="100"
                show-count
            />
        </div>
        <div class='container'>
            <n-button
                type="primary"
                :loading="slugSaving"
                :disabled="profileLoading || !slugChanged"
                @click="handleSaveSlug"
            >
                Salvar slug
            </n-button>
        </div>

        <div class='container'>
            <h1 class='titulo'>Bio</h1>
        </div>
        <div class='container'>
            <n-input
                class="profile-input"
                v-model:value="bioInput"
                type="textarea"
                placeholder="Conte um pouco sobre você e o que você vende"
                :autosize="{ minRows: 3, maxRows: 8 }"
                :disabled="profileLoading || bioSaving"
                maxlength="2000"
                show-count
            />
        </div>
        <div class='container'>
            <n-button
                type="primary"
                :loading="bioSaving"
                :disabled="profileLoading || !bioChanged"
                @click="handleSaveBio"
            >
                Salvar bio
            </n-button>
        </div>

        <div class='container'>
            <h1 class='titulo'>Endereços</h1>
        </div>
        <div class='container'>
            <n-card class="endereco-card" size="small">
                <n-spin v-if="enderecosLoading" />
                <template v-else>
                    <n-empty
                        v-if="enderecos.length === 0"
                        description="Nenhum endereço cadastrado"
                        style="margin-bottom: 12px;"
                    />
                    <n-space v-else vertical size="medium" style="margin-bottom: 16px;">
                        <n-card
                            v-for="end in enderecos"
                            :key="end.id"
                            size="small"
                            :bordered="true"
                        >
                            <n-space justify="space-between" align="start" style="flex-wrap: wrap; gap: 12px;">
                                <div style="flex: 1; min-width: 220px;">
                                    <n-text strong v-if="end.nome">{{ end.nome }}</n-text>
                                    <n-text v-if="end.nome" depth="3"> — </n-text>
                                    <n-text>{{ formatEndereco(end) }}</n-text>
                                    <br/>
                                    <n-text depth="3" style="font-size: 0.85rem;">
                                        CEP {{ formatCep(end.cep) }}
                                        <span v-if="end.complemento"> · {{ end.complemento }}</span>
                                    </n-text>
                                </div>
                                <n-button
                                    size="small"
                                    type="error"
                                    quaternary
                                    :loading="enderecoRemovingId === end.id"
                                    :disabled="enderecoRemovingId !== null"
                                    @click="handleRemoveEndereco(end.id)"
                                >
                                    Remover
                                </n-button>
                            </n-space>
                        </n-card>
                    </n-space>

                    <n-space vertical size="medium">
                        <n-input
                            v-model:value="newCepInput"
                            placeholder="CEP (apenas números)"
                            :disabled="enderecoSaving || cepPreviewLoading"
                            maxlength="9"
                            @blur="handleCepPreview"
                        />
                        <n-text v-if="cepPreview" depth="3" style="font-size: 0.85rem;">
                            {{ formatEndereco(cepPreview) }}
                        </n-text>
                        <n-input
                            v-model:value="newComplementoInput"
                            placeholder="Complemento (opcional, ex: Apt 42)"
                            :disabled="enderecoSaving"
                            maxlength="255"
                        />
                        <n-input
                            v-model:value="newNomeInput"
                            placeholder="Apelido para este endereço (opcional, ex: Casa)"
                            :disabled="enderecoSaving"
                            maxlength="255"
                        />
                        <n-space justify="center">
                            <n-button
                                type="primary"
                                :loading="enderecoSaving"
                                :disabled="!newCepInput.trim() || !cepPreview"
                                @click="handleAddEndereco"
                            >
                                Adicionar endereço
                            </n-button>
                        </n-space>
                    </n-space>
                </template>
            </n-card>
        </div>

        <div class='container'>
            <h1 class='titulo'>Redes sociais</h1>
        </div>
        <div class='container'>
            <n-card class="endereco-card" size="small">
                <n-spin v-if="socialsLoading" />
                <template v-else>
                    <n-empty
                        v-if="socials.length === 0"
                        description="Nenhuma rede social cadastrada"
                        style="margin-bottom: 12px;"
                    />
                    <n-space v-else vertical size="small" style="margin-bottom: 16px;">
                        <n-card
                            v-for="s in socials"
                            :key="s.id"
                            size="small"
                            :bordered="true"
                        >
                            <n-space justify="space-between" align="center" style="flex-wrap: wrap; gap: 12px;">
                                <n-text style="word-break: break-all;">{{ s.social_profile }}</n-text>
                                <n-button
                                    size="small"
                                    type="error"
                                    quaternary
                                    :loading="socialRemovingId === s.id"
                                    :disabled="socialRemovingId !== null"
                                    @click="handleRemoveSocial(s.id)"
                                >
                                    Remover
                                </n-button>
                            </n-space>
                        </n-card>
                    </n-space>

                    <n-space vertical size="medium">
                        <n-input
                            v-model:value="newSocialInput"
                            placeholder="URL ou @usuario (ex: instagram.com/feirinhadesementes)"
                            :disabled="socialSaving"
                            maxlength="255"
                            show-count
                            @keyup.enter="handleAddSocial"
                        />
                        <n-space justify="center">
                            <n-button
                                type="primary"
                                :loading="socialSaving"
                                :disabled="!newSocialInput.trim()"
                                @click="handleAddSocial"
                            >
                                Adicionar rede social
                            </n-button>
                        </n-space>
                    </n-space>
                </template>
            </n-card>
        </div>

        <div class='container'>
            <h1 class='titulo'>
                <!-- Official WhatsApp glyph (24x24 viewBox, `currentColor` fill
                     so it adopts the h1's white). Inline icon + text inside the
                     h1's `text-align: center` rule keeps the pair centered. -->
                <n-icon class="titulo-icon">
                    <svg viewBox="0 0 24 24" fill="currentColor">
                        <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z"/>
                    </svg>
                </n-icon>
                WhatsApp
            </h1>
        </div>
        <div class='container'>
            <n-card class="endereco-card" size="small">
                <n-spin v-if="whatsappsLoading" />
                <template v-else>
                    <n-empty
                        v-if="whatsapps.length === 0"
                        description="Nenhum número cadastrado"
                        style="margin-bottom: 12px;"
                    />
                    <n-space v-else vertical size="small" style="margin-bottom: 16px;">
                        <n-card
                            v-for="w in whatsapps"
                            :key="w.id"
                            size="small"
                            :bordered="true"
                        >
                            <n-space justify="space-between" align="center" style="flex-wrap: wrap; gap: 12px;">
                                <n-text>{{ formatPhone(w.whatsapp_number) }}</n-text>
                                <n-button
                                    size="small"
                                    type="error"
                                    quaternary
                                    :loading="whatsappRemovingId === w.id"
                                    :disabled="whatsappRemovingId !== null"
                                    @click="handleRemoveWhatsapp(w.id)"
                                >
                                    Remover
                                </n-button>
                            </n-space>
                        </n-card>
                    </n-space>

                    <n-space vertical size="medium">
                        <n-input
                            v-model:value="newWhatsappInput"
                            placeholder="Ex: (11) 91234-5678"
                            :disabled="whatsappSaving"
                            maxlength="20"
                            @keyup.enter="handleAddWhatsapp"
                        />
                        <n-text depth="3" style="font-size: 0.85rem;">
                            DDD + número. Pode incluir +55 (código do país).
                        </n-text>
                        <n-space justify="center">
                            <n-button
                                type="primary"
                                :loading="whatsappSaving"
                                :disabled="!newWhatsappInput.trim()"
                                @click="handleAddWhatsapp"
                            >
                                Adicionar WhatsApp
                            </n-button>
                        </n-space>
                    </n-space>
                </template>
            </n-card>
        </div>

        <div class='container'>
            <h1 class='titulo'>Alterar Senha</h1>
        </div>
        <div class='container'>
            <n-card class="senha-card" size="small">
                <n-form
                    ref="passwordFormRef"
                    :model="passwordData"
                    :rules="passwordRules"
                    label-placement="top"
                    @submit.prevent="handleChangePassword"
                >
                    <n-form-item label="Senha atual" path="senhaAtual">
                        <n-input
                            v-model:value="passwordData.senhaAtual"
                            type="password"
                            show-password-on="click"
                            placeholder="Digite sua senha atual"
                            :maxlength="128"
                            :disabled="passwordSaving"
                        />
                    </n-form-item>
                    <n-form-item label="Nova senha" path="novaSenha">
                        <n-input
                            v-model:value="passwordData.novaSenha"
                            type="password"
                            show-password-on="click"
                            placeholder="Mínimo 8 caracteres, com maiúscula, minúscula, número e símbolo"
                            :maxlength="128"
                            :disabled="passwordSaving"
                        />
                    </n-form-item>
                    <n-form-item label="Confirme a nova senha" path="confirmarNovaSenha">
                        <n-input
                            v-model:value="passwordData.confirmarNovaSenha"
                            type="password"
                            show-password-on="click"
                            placeholder="Repita a nova senha"
                            :maxlength="128"
                            :disabled="passwordSaving"
                            @keyup.enter="handleChangePassword"
                        />
                    </n-form-item>
                    <n-space justify="center">
                        <n-button
                            type="primary"
                            :loading="passwordSaving"
                            :disabled="!passwordFormFilled"
                            @click="handleChangePassword"
                        >
                            Alterar senha
                        </n-button>
                    </n-space>
                </n-form>
            </n-card>
        </div>

        <!-- ── Autenticação em dois fatores ── -->
        <div class='container'>
            <h1 class='titulo'>Autenticação em dois fatores (2FA)</h1>
        </div>

        <!-- Mobile (celular) 2FA card -->
        <div class='container'>
            <n-card class="twofa-card" size="small">
                <template #header>2FA via celular (aplicativo autenticador)</template>
                <n-spin v-if="statusLoading" />

                <template v-else>
                    <n-space class="twofa-status-row" align="center" justify="space-between" style="flex-wrap: wrap; gap: 12px;">
                        <n-space class="twofa-status-info" align="center">
                            <n-tag :type="mobileEnabled ? 'success' : 'warning'" size="large">
                                {{ mobileEnabled ? '2FA via celular ativado' : '2FA via celular desativado' }}
                            </n-tag>
                            <n-text v-if="mobileEnabled" depth="3">
                                {{ backupCodesRemaining }} código(s) de backup restante(s)
                            </n-text>
                        </n-space>
                        <n-space class="twofa-status-actions">
                            <n-button
                                v-if="!mobileEnabled"
                                type="primary"
                                size="small"
                                :loading="actionLoading"
                                @click="startSetup"
                            >
                                Ativar 2FA via celular
                            </n-button>
                            <template v-else>
                                <n-button
                                    size="small"
                                    :loading="actionLoading"
                                    @click="startRegenBackup"
                                >
                                    Gerar novos códigos de backup
                                </n-button>
                                <n-button
                                    type="error"
                                    size="small"
                                    :loading="actionLoading"
                                    @click="startDisable"
                                >
                                    Desativar 2FA via celular
                                </n-button>
                            </template>
                        </n-space>
                    </n-space>

                    <n-alert v-if="mobileEnabled" type="info" style="margin-top: 14px" :show-icon="false">
                        <n-text>
                            O 2FA via celular protege sua conta mesmo que sua senha seja comprometida.
                            Guarde seus códigos de backup em local seguro — eles permitem acesso de emergência caso perca o dispositivo autenticador.
                        </n-text>
                    </n-alert>
                </template>
            </n-card>
        </div>

        <!-- Email 2FA card — `margin-top` adds extra breathing room above so
             this card reads as a sibling option to the celular 2FA card above
             it, not a continuation of it. (The `.container`'s own
             `margin-bottom` already gives a small gap, but the two cards belong
             to the same "Autenticação em dois fatores" section heading, so a
             larger break makes the separation visible.) -->
        <div class='container' style="margin-top: 1.5rem;">
            <n-card class="twofa-card" size="small">
                <template #header>2FA via email</template>
                <n-spin v-if="statusLoading" />

                <template v-else>
                    <n-space class="twofa-status-row" align="center" justify="space-between" style="flex-wrap: wrap; gap: 12px;">
                        <n-space class="twofa-status-info" align="center">
                            <n-tag :type="emailEnabled ? 'success' : 'warning'" size="large">
                                {{ emailEnabled ? '2FA via email ativado' : '2FA via email desativado' }}
                            </n-tag>
                        </n-space>
                        <n-space class="twofa-status-actions">
                            <n-button
                                v-if="!emailEnabled"
                                type="primary"
                                size="small"
                                :loading="emailActionLoading"
                                @click="startEnableEmail"
                            >
                                Ativar 2FA via email
                            </n-button>
                            <n-button
                                v-else
                                type="error"
                                size="small"
                                :loading="emailActionLoading"
                                @click="startDisableEmail"
                            >
                                Desativar 2FA via email
                            </n-button>
                        </n-space>
                    </n-space>

                    <n-alert v-if="emailEnabled" type="info" style="margin-top: 14px" :show-icon="false">
                        <n-text>
                            A cada login será enviado um código de verificação para o seu email cadastrado.
                        </n-text>
                    </n-alert>
                    <n-alert v-else type="default" style="margin-top: 14px" :show-icon="false">
                        <n-text depth="3">
                            Ao ativar, um código será enviado ao seu email em cada login. Não é necessário aplicativo autenticador.
                        </n-text>
                    </n-alert>
                </template>
            </n-card>
        </div>

        <!-- ── Modal: Confirmar senha antes de ativar 2FA ── -->
        <n-modal v-model:show="showSetupPasswordModal" :mask-closable="false" :closable="false">
            <n-card style="width: 400px" title="Confirmar identidade" :bordered="false" size="huge" role="dialog" aria-modal="true">
                <n-space vertical size="large">
                    <n-text depth="3">Confirme sua senha para começar a configuração do 2FA.</n-text>
                    <n-form ref="setupPasswordFormRef" :model="setupPasswordData" :rules="setupPasswordRules" @submit.prevent="confirmSetupPassword">
                        <n-form-item label="Sua senha" path="senha">
                            <n-input
                                v-model:value="setupPasswordData.senha"
                                type="password"
                                show-password-on="click"
                                placeholder="Digite sua senha atual"
                                @keyup.enter="confirmSetupPassword"
                            />
                        </n-form-item>
                    </n-form>
                    <n-alert v-if="setupPasswordError" type="error" :title="setupPasswordError" closable @close="setupPasswordError = null" />
                    <n-space justify="end">
                        <n-button :disabled="setupPasswordLoading" @click="showSetupPasswordModal = false; setupPasswordData.senha = ''; setupPasswordError = null">Cancelar</n-button>
                        <n-button type="primary" :loading="setupPasswordLoading" @click="confirmSetupPassword">Continuar</n-button>
                    </n-space>
                </n-space>
            </n-card>
        </n-modal>

        <!-- ── Modal: Ativar 2FA — passo 1: QR code ── -->
        <n-modal v-model:show="showSetupModal" :mask-closable="false" :closable="false">
            <n-card style="width: 480px" title="Ativar autenticação em dois fatores" :bordered="false" size="huge" role="dialog" aria-modal="true">
                <n-spin v-if="setupLoading" style="display: flex; justify-content: center; padding: 24px;" />

                <template v-else-if="setupStep === 'qr'">
                    <n-space vertical size="large">
                        <n-text>
                            Escaneie o QR code abaixo com o seu aplicativo autenticador
                            (Google Authenticator, Authy, etc.).
                        </n-text>

                        <div style="display: flex; justify-content: center;">
                            <img :src="qrCodeUrl" alt="QR Code 2FA" style="width: 200px; height: 200px; border-radius: 8px;" />
                        </div>

                        <n-collapse>
                            <n-collapse-item title="Não consigo escanear o QR code">
                                <n-text depth="3" style="word-break: break-all; font-family: monospace;">
                                    {{ twoFASecret }}
                                </n-text>
                                <br />
                                <n-text depth="3">Insira esta chave manualmente no seu aplicativo.</n-text>
                            </n-collapse-item>
                        </n-collapse>

                        <n-space justify="end">
                            <n-button :disabled="setupLoading" @click="cancelSetup">Cancelar</n-button>
                            <n-button type="primary" @click="setupStep = 'verify'">
                                Já escaneei — verificar código
                            </n-button>
                        </n-space>
                    </n-space>
                </template>

                <template v-else-if="setupStep === 'verify'">
                    <n-space vertical size="large">
                        <n-text>
                            Digite o código de 6 dígitos exibido no seu aplicativo para confirmar que o 2FA foi configurado corretamente.
                        </n-text>
                        <n-form ref="verifyFormRef" :model="verifyData" :rules="codeRules" @submit.prevent="confirmSetup">
                            <n-form-item label="Código do aplicativo" path="code">
                                <n-input
                                    v-model:value="verifyData.code"
                                    placeholder="000000"
                                    maxlength="6"
                                    @keyup.enter="confirmSetup"
                                />
                            </n-form-item>
                        </n-form>
                        <n-alert v-if="setupError" type="error" :title="setupError" closable @close="setupError = null" />
                        <n-space justify="end">
                            <n-button @click="setupStep = 'qr'">Voltar</n-button>
                            <n-button type="primary" :loading="setupLoading" @click="confirmSetup">Ativar 2FA</n-button>
                        </n-space>
                    </n-space>
                </template>

                <template v-else-if="setupStep === 'done'">
                    <n-space vertical size="large">
                        <n-result status="success" title="2FA ativado com sucesso!" />

                        <n-alert type="warning" title="Salve seus códigos de backup agora">
                            <n-text>
                                Se você perder acesso ao seu aplicativo autenticador, precisará desses códigos para entrar na sua conta.
                                Guarde-os em local seguro — eles <n-text strong>não serão exibidos novamente</n-text>.
                            </n-text>
                        </n-alert>

                        <n-card size="small" style="background: #1a1a2e;">
                            <n-grid :cols="2" :x-gap="8" :y-gap="4">
                                <n-gi v-for="code in setupBackupCodes" :key="code">
                                    <n-text style="font-family: monospace; font-size: 0.9rem;">{{ code }}</n-text>
                                </n-gi>
                            </n-grid>
                        </n-card>

                        <n-button block @click="copyBackupCodes">
                            Copiar códigos de backup
                        </n-button>

                        <n-space justify="end">
                            <n-button type="primary" @click="closeSetup">Já salvei meus códigos — fechar</n-button>
                        </n-space>
                    </n-space>
                </template>
            </n-card>
        </n-modal>

        <!-- ── Modal: Desativar 2FA ── -->
        <n-modal v-model:show="showDisableModal" :mask-closable="false" :closable="false">
            <n-card style="width: 400px" title="Desativar autenticação em dois fatores" :bordered="false" size="huge" role="dialog" aria-modal="true">
                <n-space vertical size="large">
                    <n-alert type="warning" title="Atenção">
                        Desativar o 2FA reduz a segurança da sua conta.
                        Confirme sua senha para continuar.
                    </n-alert>
                    <n-form ref="disableFormRef" :model="disableData" :rules="disableRules" @submit.prevent="confirmDisable">
                        <n-form-item label="Sua senha" path="senha">
                            <n-input
                                v-model:value="disableData.senha"
                                type="password"
                                show-password-on="click"
                                placeholder="Digite sua senha atual"
                                @keyup.enter="confirmDisable"
                            />
                        </n-form-item>
                    </n-form>
                    <n-alert v-if="disableError" type="error" :title="disableError" closable @close="disableError = null" />
                    <n-space justify="end">
                        <n-button :disabled="disableLoading" @click="showDisableModal = false; disableData.senha = ''; disableError = null">Cancelar</n-button>
                        <n-button type="error" :loading="disableLoading" @click="confirmDisable">Desativar 2FA</n-button>
                    </n-space>
                </n-space>
            </n-card>
        </n-modal>

        <!-- ── Modal: Confirmar ativação de email 2FA ── -->
        <n-modal v-model:show="showEnableEmailModal" :mask-closable="false" :closable="false">
            <n-card style="width: 400px" title="Ativar 2FA via email" :bordered="false" size="huge" role="dialog" aria-modal="true">
                <n-space vertical size="large">
                    <n-text depth="3">
                        Ao ativar, um código de verificação será enviado ao seu email em cada login.
                        Você não precisará de um aplicativo autenticador.
                    </n-text>
                    <n-alert v-if="enableEmailError" type="error" :title="enableEmailError" closable @close="enableEmailError = null" />
                    <n-space justify="end">
                        <n-button :disabled="emailActionLoading" @click="showEnableEmailModal = false; enableEmailError = null">Cancelar</n-button>
                        <n-button type="primary" :loading="emailActionLoading" @click="confirmEnableEmail">Ativar 2FA via email</n-button>
                    </n-space>
                </n-space>
            </n-card>
        </n-modal>

        <!-- ── Modal: Desativar email 2FA (confirmação de senha) ── -->
        <n-modal v-model:show="showDisableEmailModal" :mask-closable="false" :closable="false">
            <n-card style="width: 400px" title="Desativar 2FA via email" :bordered="false" size="huge" role="dialog" aria-modal="true">
                <n-space vertical size="large">
                    <n-alert type="warning" title="Atenção">
                        Desativar o 2FA por email reduz a segurança da sua conta.
                        Confirme sua senha para continuar.
                    </n-alert>
                    <n-form ref="disableEmailFormRef" :model="disableEmailData" :rules="disableEmailRules" @submit.prevent="confirmDisableEmail">
                        <n-form-item label="Sua senha" path="senha">
                            <n-input
                                v-model:value="disableEmailData.senha"
                                type="password"
                                show-password-on="click"
                                placeholder="Digite sua senha atual"
                                @keyup.enter="confirmDisableEmail"
                            />
                        </n-form-item>
                    </n-form>
                    <n-alert v-if="disableEmailError" type="error" :title="disableEmailError" closable @close="disableEmailError = null" />
                    <n-space justify="end">
                        <n-button :disabled="emailActionLoading" @click="showDisableEmailModal = false; disableEmailData.senha = ''; disableEmailError = null">Cancelar</n-button>
                        <n-button type="error" :loading="emailActionLoading" @click="confirmDisableEmail">Desativar 2FA via email</n-button>
                    </n-space>
                </n-space>
            </n-card>
        </n-modal>

        <!-- ── Modal: Confirmar senha para novos códigos de backup ── -->
        <n-modal v-model:show="showBackupConfirmModal" :mask-closable="false" :closable="false">
            <n-card style="width: 400px" title="Confirmar identidade" :bordered="false" size="huge" role="dialog" aria-modal="true">
                <n-space vertical size="large">
                    <n-alert type="warning" :show-icon="true">
                        Gerar novos códigos <n-text strong>invalida todos os códigos anteriores</n-text>.
                        Confirme sua senha para continuar.
                    </n-alert>
                    <n-form ref="regenFormRef" :model="regenData" :rules="regenRules" @submit.prevent="confirmRegen">
                        <n-form-item label="Sua senha" path="senha">
                            <n-input
                                v-model:value="regenData.senha"
                                type="password"
                                show-password-on="click"
                                placeholder="Digite sua senha atual"
                                @keyup.enter="confirmRegen"
                            />
                        </n-form-item>
                    </n-form>
                    <n-alert v-if="regenError" type="error" :title="regenError" closable @close="regenError = null" />
                    <n-space justify="end">
                        <n-button :disabled="regenLoading" @click="showBackupConfirmModal = false; regenData.senha = ''; regenError = null">Cancelar</n-button>
                        <n-button type="primary" :loading="regenLoading" @click="confirmRegen">Gerar novos códigos</n-button>
                    </n-space>
                </n-space>
            </n-card>
        </n-modal>

        <!-- ── Modal: Novos códigos de backup ── -->
        <n-modal v-model:show="showBackupModal" :mask-closable="false" :closable="false">
            <n-card style="width: 440px" title="Novos códigos de backup" :bordered="false" size="huge" role="dialog" aria-modal="true">
                <n-space vertical size="large">
                    <n-alert type="warning" title="Os códigos anteriores foram invalidados">
                        Guarde estes novos códigos em local seguro.
                        Eles <n-text strong>não serão exibidos novamente</n-text>.
                    </n-alert>
                    <n-card size="small" style="background: #1a1a2e;">
                        <n-grid :cols="2" :x-gap="8" :y-gap="4">
                            <n-gi v-for="code in newBackupCodes" :key="code">
                                <n-text style="font-family: monospace; font-size: 0.9rem;">{{ code }}</n-text>
                            </n-gi>
                        </n-grid>
                    </n-card>
                    <n-button block @click="copyNewBackupCodes">Copiar códigos</n-button>
                    <n-space justify="end">
                        <n-button type="primary" @click="showBackupModal = false; refreshStatus()">Fechar</n-button>
                    </n-space>
                </n-space>
            </n-card>
        </n-modal>

        <!-- ── Termos de Uso e Política de Privacidade ── -->
        <div class='container'>
            <h1 class='titulo'>Termos de Uso e Política de Privacidade</h1>
        </div>

        <div class='container'>
            <n-card class="terms-card" size="small">
                <n-spin v-if="termsLoading" />

                <template v-else>
                    <n-tabs type="line" animated>
                        <n-tab-pane name="termos" tab="Termos de Uso">
                            <div v-if="!termos">
                                <n-empty description="Nenhum Termos de Uso publicado" />
                            </div>
                            <template v-else>
                                <div class="doc-scroll">
                                    <pre class="doc-text">{{ termos.text }}</pre>
                                </div>
                                <n-divider />
                                <n-space justify="space-between" align="center" style="flex-wrap: wrap; gap: 12px;">
                                    <n-space align="center">
                                        <n-tag :type="termosSignedActive ? 'success' : 'warning'">
                                            {{ termosSignedActive ? 'Aceito' : 'Não aceito' }}
                                        </n-tag>
                                    </n-space>
                                    <n-space>
                                        <n-popconfirm
                                            v-if="termosSignedActive"
                                            @positive-click="handleRevokeTermos"
                                            positive-text="Revogar"
                                            negative-text="Cancelar"
                                            :positive-button-props="{ type: 'error' }"
                                        >
                                            <template #trigger>
                                                <n-button type="error" ghost size="small" :loading="termsActionLoading">
                                                    Revogar aceite
                                                </n-button>
                                            </template>
                                            Para usar o sistema, é obrigatório aceitar os Termos de Uso. Ao revogar,
                                            você será desconectado e só poderá voltar após aceitar a versão atual.
                                            Continuar?
                                        </n-popconfirm>
                                        <n-button
                                            v-else
                                            type="primary"
                                            size="small"
                                            :loading="termsActionLoading"
                                            @click="handleSignTermos"
                                        >
                                            Aceitar Termos de Uso
                                        </n-button>
                                    </n-space>
                                </n-space>
                            </template>
                        </n-tab-pane>

                        <n-tab-pane name="politica" tab="Política de Privacidade">
                            <div v-if="!politica">
                                <n-empty description="Nenhuma Política de Privacidade publicada" />
                            </div>
                            <template v-else>
                                <div class="doc-scroll">
                                    <pre class="doc-text">{{ politica.text }}</pre>
                                </div>
                                <n-divider />
                                <n-space justify="space-between" align="center" style="flex-wrap: wrap; gap: 12px;">
                                    <n-space align="center">
                                        <n-tag :type="politicaSignedActive ? 'success' : 'warning'">
                                            {{ politicaSignedActive ? 'Aceita' : 'Não aceita' }}
                                        </n-tag>
                                    </n-space>
                                    <n-space>
                                        <n-popconfirm
                                            v-if="politicaSignedActive"
                                            @positive-click="handleRevokePolitica"
                                            positive-text="Revogar"
                                            negative-text="Cancelar"
                                            :positive-button-props="{ type: 'error' }"
                                        >
                                            <template #trigger>
                                                <n-button type="error" ghost size="small" :loading="termsActionLoading">
                                                    Revogar aceite
                                                </n-button>
                                            </template>
                                            Para usar o sistema, é obrigatório aceitar a Política de Privacidade.
                                            Ao revogar, você será desconectado e só poderá voltar após aceitar a
                                            versão atual. Continuar?
                                        </n-popconfirm>
                                        <n-button
                                            v-else
                                            type="primary"
                                            size="small"
                                            :loading="termsActionLoading"
                                            @click="handleSignPolitica"
                                        >
                                            Aceitar Política de Privacidade
                                        </n-button>
                                    </n-space>
                                </n-space>
                            </template>
                        </n-tab-pane>
                    </n-tabs>
                </template>
            </n-card>
        </div>

        <!-- ── Post-revoke explanation modal ── -->
        <n-modal
            v-model:show="showRevokeNotice"
            preset="card"
            :title="`Você revogou: ${revokedDocLabel}`"
            :mask-closable="false"
            :closable="false"
            style="max-width: 480px;"
        >
            <n-alert type="warning" :show-icon="false" style="margin-bottom: 12px;">
                Você não poderá mais utilizar o sistema porque o uso depende de aceitar
                {{ revokedDocLabel }} na versão atual.
            </n-alert>
            <p style="margin: 0 0 8px 0;">
                Sua sessão foi encerrada em todos os dispositivos. Para continuar usando o
                sistema, faça login novamente e aceite a versão atual de {{ revokedDocLabel }}.
            </p>
            <template #footer>
                <n-space justify="end">
                    <n-button type="primary" @click="finishRevokeRedirect">Entendi</n-button>
                </n-space>
            </template>
        </n-modal>
        </template>

        <!--
          Bottom navbar — same layout as Mercado.vue's `.bottom-action-bar`.
          "Meu perfil" jumps to the owner's public profile (/u/<slug>);
          "Configurações" is this very view (so it stays the active button).
        -->
        <Teleport to="#app-bottom-slot">
        <div class="bottom-action-bar">
            <button class="bottom-action-btn active">
                <n-icon :size="20">
                    <svg viewBox="0 0 24 24"><path fill="currentColor" d="M12,15.5A3.5,3.5 0 0,1 8.5,12A3.5,3.5 0 0,1 12,8.5A3.5,3.5 0 0,1 15.5,12A3.5,3.5 0 0,1 12,15.5M19.43,12.97C19.47,12.65 19.5,12.33 19.5,12C19.5,11.67 19.47,11.34 19.43,11L21.54,9.37C21.73,9.22 21.78,8.95 21.66,8.73L19.66,5.27C19.54,5.05 19.27,4.96 19.05,5.05L16.56,6.05C16.04,5.66 15.5,5.32 14.87,5.07L14.5,2.42C14.46,2.18 14.25,2 14,2H10C9.75,2 9.54,2.18 9.5,2.42L9.13,5.07C8.5,5.32 7.96,5.66 7.44,6.05L4.95,5.05C4.73,4.96 4.46,5.05 4.34,5.27L2.34,8.73C2.21,8.95 2.27,9.22 2.46,9.37L4.57,11C4.53,11.34 4.5,11.67 4.5,12C4.5,12.33 4.53,12.65 4.57,12.97L2.46,14.63C2.27,14.78 2.21,15.05 2.34,15.27L4.34,18.73C4.46,18.95 4.73,19.03 4.95,18.95L7.44,17.94C7.96,18.34 8.5,18.68 9.13,18.93L9.5,21.58C9.54,21.82 9.75,22 10,22H14C14.25,22 14.46,21.82 14.5,21.58L14.87,18.93C15.5,18.67 16.04,18.34 16.56,17.94L19.05,18.95C19.27,19.03 19.54,18.95 19.66,18.73L21.66,15.27C21.78,15.05 21.73,14.78 21.54,14.63L19.43,12.97Z"/></svg>
                </n-icon>
                <span>Configurações</span>
            </button>
            <button class="bottom-action-btn" @click="irMeuPerfil">
                <n-icon :size="20">
                    <svg viewBox="0 0 24 24"><path fill="currentColor" d="M12,4A4,4 0 0,1 16,8A4,4 0 0,1 12,12A4,4 0 0,1 8,8A4,4 0 0,1 12,4M12,14C16.42,14 20,15.79 20,18V20H4V18C4,15.79 7.58,14 12,14Z"/></svg>
                </n-icon>
                <span>Meu perfil</span>
            </button>
        </div>
        </Teleport>
    </n-dialog-provider>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue'
import { useBackButtonClose } from '../utils/backButtonClose'
import { useMessage } from 'naive-ui'
import { useRouter, useRoute } from 'vue-router'
import type { FormInst, FormRules } from 'naive-ui'
import { useAuthStore } from '../stores/AuthStore'
import { grupoContexto } from '../stores/GrupoContexto'
import ENDERECO_DE_REDE_DA_API from '../environment/environment'
import { api, getDeviceInfo } from '../utils/api'
// MeusGrupos lives in its own file but is hosted here as a sub-tab so the
// "Perfil" top-tab in TopMenu covers both this view *and* the user's
// groups list. Vue Router reuses AtualizarPerfil across `/perfil` and
// `/grupos`, so this child mounts/unmounts only when the user flips tabs.
import MeusGrupos from './MeusGrupos.vue'
import { useSubTabSwipe } from '../utils/useSubTabSwipe'

const authStore = useAuthStore()
const message = useMessage()
const router = useRouter()
const route = useRoute()

// Bottom navbar — "Meu perfil" jumps to the owner's public storefront. Uses the
// *saved* slug (originalSlug); if none is set yet, nudge the user to set one.
function irMeuPerfil() {
  if (originalSlug.value) router.push({ name: 'user-profile', params: { slug: originalSlug.value } })
  else message.warning('Defina um slug de URL pública (abaixo) antes de ver seu perfil.')
}

// ── Sub-tab strip (teleported into TopMenu's icons row) ─────────────────────
// `route.name` is the source of truth — driven by router pushes from the
// tab @update:value handler below. Direct deep-links to either route open
// with the correct sub-tab pre-selected because the computed reads from
// `route` reactively, same way MinhasPlantas's activeSubTab works.
const activeSubTab = computed<'perfil' | 'grupos'>(() => {
    // Lens: with the personal perfil option hidden in grupo context, the
    // grupos sub-tab is the only one — deep links to /perfil land there too.
    if (grupoContexto.value) return 'grupos'
    return route.name === 'grupos' || route.name === 'atualizar-grupo' ? 'grupos' : 'perfil'
})

// Lens: in grupo context the personal perfil cluster (/perfil, /grupos)
// doesn't exist — the group is already "selected" by the lens, so both
// routes land straight on the grupo's own page (AtualizarGrupo, whose
// bottom bar is Configurações / Nosso perfil). replace (not push) keeps
// Back from bouncing through the redirect.
watch(
    () => [grupoContexto.value?.id, route.name] as const,
    ([ctxId, name]) => {
        if (ctxId && (name === 'perfil' || name === 'grupos')) {
            router.replace({ name: 'atualizar-grupo', params: { grupoId: ctxId } })
        }
    },
    { immediate: true },
)
function onSubTabChange(name: string | number) {
    const target = String(name) as 'perfil' | 'grupos'
    if (target === activeSubTab.value) return
    router.push({ name: target })
}
// Sideways swipe between the two sub-tabs — same shape Mercado/MinhasPlantas
// use. Capture-phase listener so it pre-empts TopMenu's bubble-phase route
// swipe; `current` is read off `activeSubTab` so editing a single group
// (`atualizar-grupo`) is treated as the grupos sub-tab too — swipe right
// from there steps to perfil, same as on the grupos list.
useSubTabSwipe({
    subViews: () => ['perfil', 'grupos'] as const,
    current: () => activeSubTab.value,
    onChange: (next) => router.push({ name: next }),
})

// ── Profile (nome + slug) ────────────────────────────────────────────────────
const profileLoading = ref(true)
const nomeInput      = ref('')
const slugInput      = ref('')
const bioInput       = ref('')
const originalNome   = ref('')
const originalSlug   = ref('')
const originalBio    = ref('')
const nomeSaving     = ref(false)
const slugSaving     = ref(false)
const bioSaving      = ref(false)

const nomeChanged = computed(() => nomeInput.value.trim() !== originalNome.value && nomeInput.value.trim().length >= 2)
const bioChanged = computed(() => bioInput.value.trim() !== originalBio.value)
const slugChanged = computed(() => {
  const v = slugInput.value.trim().toLowerCase()
  return v !== originalSlug.value && v.length >= 2 && /^[a-z0-9-]+$/.test(v)
})

// ── Avatar ───────────────────────────────────────────────────────────────────
const avatarUrl       = ref<string | null>(null)
const avatarFile      = ref<File | null>(null)
const avatarPreview   = ref<string | null>(null)
const avatarSaving    = ref(false)
const avatarFileInput = ref<HTMLInputElement | null>(null)

function triggerAvatarFilePicker() {
  avatarFileInput.value?.click()
}

function handleAvatarFileChange(e: Event) {
  const target = e.target as HTMLInputElement
  const file = target.files?.[0]
  if (!file) return
  if (file.size > 3 * 1024 * 1024) {
    message.error('Imagem muito grande (máximo 3MB)')
    target.value = ''
    return
  }
  // Revoke any previous preview URL before we overwrite it — repeated picks
  // would otherwise leak object URLs (the browser keeps them alive until the
  // page unloads).
  if (avatarPreview.value) URL.revokeObjectURL(avatarPreview.value)
  avatarFile.value    = file
  avatarPreview.value = URL.createObjectURL(file)
  // Auto-save: picking the file *is* the save action. No "Salvar foto" button
  // to click anymore — the upload + `/auth/profile/avatar` PUT kicks off here.
  // handleSaveAvatar is async; we deliberately don't await it so the file
  // input's change handler can return synchronously (the n-button spinner +
  // its own message.success/error calls give the user the result).
  void handleSaveAvatar()
}

function cancelAvatarSelection() {
  if (avatarPreview.value) URL.revokeObjectURL(avatarPreview.value)
  avatarPreview.value = null
  avatarFile.value    = null
  if (avatarFileInput.value) avatarFileInput.value.value = ''
}

async function handleSaveAvatar() {
  if (!avatarFile.value) return
  avatarSaving.value = true
  try {
    const formData = new FormData()
    formData.append('file', avatarFile.value, avatarFile.value.name)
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
      message.error(uploadData?.error ?? 'Falha ao enviar imagem')
      return
    }
    const imagemId = uploadData?.imagem?.id
    if (!imagemId) {
      message.error('Resposta inesperada do servidor de imagens')
      return
    }
    const linkRes = await api.put('/auth/profile/avatar', { imagem_id: imagemId })
    const linkData = await linkRes.json().catch(() => ({}))
    if (!linkRes.ok) {
      message.error(linkData?.error ?? 'Falha ao definir foto de perfil')
      return
    }
    avatarUrl.value = uploadData.imagem.imagem_url
    cancelAvatarSelection()
    message.success('Foto de perfil atualizada')
  } catch {
    message.error('Erro de conexão')
  } finally {
    avatarSaving.value = false
  }
}

async function loadProfile() {
  profileLoading.value = true
  try {
    const res = await api.get('/auth/profile/full')
    if (!res.ok) {
      message.error('Erro ao carregar perfil')
      return
    }
    const data = await res.json()
    nomeInput.value    = data.nome ?? ''
    slugInput.value    = data.username_slug ?? ''
    bioInput.value     = data.bio ?? ''
    avatarUrl.value    = data.avatar_url ?? null
    originalNome.value = data.nome ?? ''
    originalSlug.value = data.username_slug ?? ''
    originalBio.value  = data.bio ?? ''
  } catch {
    message.error('Erro de conexão ao carregar perfil')
  } finally {
    profileLoading.value = false
  }
}

async function handleSaveNome() {
  nomeSaving.value = true
  try {
    const res = await api.put('/auth/profile/nome', { nome: nomeInput.value.trim() })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(data?.error ?? 'Erro ao salvar nome')
      return
    }
    originalNome.value = data.nome
    nomeInput.value    = data.nome
    message.success('Nome atualizado')
  } catch {
    message.error('Erro de conexão')
  } finally {
    nomeSaving.value = false
  }
}

async function handleSaveBio() {
  bioSaving.value = true
  try {
    const res = await api.put('/auth/profile/bio', { bio: bioInput.value.trim() })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(data?.error ?? 'Erro ao salvar bio')
      return
    }
    originalBio.value = data.bio
    bioInput.value    = data.bio
    message.success('Bio atualizada')
  } catch {
    message.error('Erro de conexão')
  } finally {
    bioSaving.value = false
  }
}

async function handleSaveSlug() {
  slugSaving.value = true
  try {
    const res = await api.put('/auth/profile/slug', { slug: slugInput.value.trim().toLowerCase() })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(data?.error ?? 'Erro ao salvar slug')
      return
    }
    originalSlug.value = data.username_slug
    slugInput.value    = data.username_slug
    message.success('Slug atualizado')
  } catch {
    message.error('Erro de conexão')
  } finally {
    slugSaving.value = false
  }
}

// ── Endereços ────────────────────────────────────────────────────────────────
interface EnderecoItem {
  id: string
  cep: string
  logradouro?: string | null
  complemento?: string | null
  bairro?: string | null
  localidade?: string | null
  uf?: string | null
  estado?: string | null
  regiao?: string | null
  nome?: string | null
}

const enderecos             = ref<EnderecoItem[]>([])
const enderecosLoading      = ref(true)
const enderecoSaving        = ref(false)
const enderecoRemovingId    = ref<string | null>(null)
const newCepInput           = ref('')
const newComplementoInput   = ref('')
const newNomeInput          = ref('')
const cepPreview            = ref<EnderecoItem | null>(null)
const cepPreviewLoading     = ref(false)
let lastPreviewedCep        = ''

function normalizeCep(cep: string): string {
  return cep.replace(/\D/g, '')
}

function formatCep(cep: string | null | undefined): string {
  if (!cep) return ''
  const n = normalizeCep(cep)
  if (n.length !== 8) return cep
  return `${n.slice(0, 5)}-${n.slice(5)}`
}

function formatEndereco(end: Partial<EnderecoItem>): string {
  const parts = [
    end.logradouro,
    end.bairro,
    end.localidade && end.uf ? `${end.localidade}/${end.uf}` : (end.localidade || end.uf),
  ].filter(Boolean)
  return parts.length ? parts.join(', ') : 'Endereço sem detalhes'
}

async function loadEnderecos() {
  enderecosLoading.value = true
  try {
    const res = await api.get('/auth/profile/enderecos')
    if (!res.ok) {
      message.error('Erro ao carregar endereços')
      return
    }
    enderecos.value = await res.json()
  } catch {
    message.error('Erro de conexão ao carregar endereços')
  } finally {
    enderecosLoading.value = false
  }
}

async function handleCepPreview() {
  const normalized = normalizeCep(newCepInput.value)
  if (normalized.length !== 8) {
    cepPreview.value = null
    lastPreviewedCep = ''
    return
  }
  if (normalized === lastPreviewedCep) return

  cepPreviewLoading.value = true
  try {
    const res = await api.post('/auth/profile/enderecos/preview', { cep: normalized })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      cepPreview.value = null
      message.error(data?.error ?? 'CEP não encontrado')
      return
    }
    cepPreview.value = data
    lastPreviewedCep = normalized
  } catch {
    cepPreview.value = null
    message.error('Erro de conexão ao buscar CEP')
  } finally {
    cepPreviewLoading.value = false
  }
}

async function handleAddEndereco() {
  enderecoSaving.value = true
  try {
    const res = await api.post('/auth/profile/enderecos', {
      cep: normalizeCep(newCepInput.value),
      complemento: newComplementoInput.value.trim() || undefined,
      nome: newNomeInput.value.trim() || undefined,
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(data?.error ?? 'Erro ao adicionar endereço')
      return
    }
    enderecos.value = [data.endereco, ...enderecos.value]
    newCepInput.value         = ''
    newComplementoInput.value = ''
    newNomeInput.value        = ''
    cepPreview.value          = null
    lastPreviewedCep          = ''
    message.success('Endereço adicionado')
  } catch {
    message.error('Erro de conexão')
  } finally {
    enderecoSaving.value = false
  }
}

async function handleRemoveEndereco(enderecoId: string) {
  enderecoRemovingId.value = enderecoId
  try {
    const res = await api.delete(`/auth/profile/enderecos/${enderecoId}`)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(data?.error ?? 'Erro ao remover endereço')
      return
    }
    enderecos.value = enderecos.value.filter((e) => e.id !== enderecoId)
    message.success('Endereço removido')
  } catch {
    message.error('Erro de conexão')
  } finally {
    enderecoRemovingId.value = null
  }
}

// ── Redes sociais ───────────────────────────────────────────────────────────
interface SocialProfileItem {
  id: string
  social_profile: string
  added_at: string
}

const socials            = ref<SocialProfileItem[]>([])
const socialsLoading     = ref(true)
const socialSaving       = ref(false)
const socialRemovingId   = ref<string | null>(null)
const newSocialInput     = ref('')

async function loadSocials() {
  socialsLoading.value = true
  try {
    const res = await api.get('/auth/profile/social-profiles')
    if (!res.ok) {
      message.error('Erro ao carregar redes sociais')
      return
    }
    socials.value = await res.json()
  } catch {
    message.error('Erro de conexão ao carregar redes sociais')
  } finally {
    socialsLoading.value = false
  }
}

async function handleAddSocial() {
  const value = newSocialInput.value.trim()
  if (!value) return
  socialSaving.value = true
  try {
    const res = await api.post('/auth/profile/social-profiles', { social_profile: value })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(data?.error ?? 'Erro ao adicionar rede social')
      return
    }
    socials.value = [data.social_profile, ...socials.value]
    newSocialInput.value = ''
    message.success('Rede social adicionada')
  } catch {
    message.error('Erro de conexão')
  } finally {
    socialSaving.value = false
  }
}

async function handleRemoveSocial(id: string) {
  socialRemovingId.value = id
  try {
    const res = await api.delete(`/auth/profile/social-profiles/${id}`)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(data?.error ?? 'Erro ao remover rede social')
      return
    }
    socials.value = socials.value.filter((s) => s.id !== id)
    message.success('Rede social removida')
  } catch {
    message.error('Erro de conexão')
  } finally {
    socialRemovingId.value = null
  }
}

// ── WhatsApp ────────────────────────────────────────────────────────────────
interface WhatsappItem {
  id: string
  whatsapp_number: string
  added_at: string
}

const whatsapps           = ref<WhatsappItem[]>([])
const whatsappsLoading    = ref(true)
const whatsappSaving      = ref(false)
const whatsappRemovingId  = ref<string | null>(null)
const newWhatsappInput    = ref('')

function formatPhone(digits: string): string {
  const d = (digits ?? '').replace(/\D/g, '')
  // With country code: +55 (DD) NNNNN-NNNN  (12 or 13 digits)
  if (d.length === 13) {
    return `+${d.slice(0, 2)} (${d.slice(2, 4)}) ${d.slice(4, 9)}-${d.slice(9)}`
  }
  if (d.length === 12) {
    return `+${d.slice(0, 2)} (${d.slice(2, 4)}) ${d.slice(4, 8)}-${d.slice(8)}`
  }
  // Without country code: (DD) NNNNN-NNNN  (10 or 11 digits)
  if (d.length === 11) {
    return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
  }
  if (d.length === 10) {
    return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  }
  return digits
}

async function loadWhatsapps() {
  whatsappsLoading.value = true
  try {
    const res = await api.get('/auth/profile/whatsapp')
    if (!res.ok) {
      message.error('Erro ao carregar WhatsApp')
      return
    }
    whatsapps.value = await res.json()
  } catch {
    message.error('Erro de conexão ao carregar WhatsApp')
  } finally {
    whatsappsLoading.value = false
  }
}

async function handleAddWhatsapp() {
  const value = newWhatsappInput.value.trim()
  if (!value) return
  whatsappSaving.value = true
  try {
    const res = await api.post('/auth/profile/whatsapp', { whatsapp_number: value })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(data?.error ?? 'Erro ao adicionar WhatsApp')
      return
    }
    whatsapps.value = [data.whatsapp, ...whatsapps.value]
    newWhatsappInput.value = ''
    message.success('WhatsApp adicionado')
  } catch {
    message.error('Erro de conexão')
  } finally {
    whatsappSaving.value = false
  }
}

async function handleRemoveWhatsapp(id: string) {
  whatsappRemovingId.value = id
  try {
    const res = await api.delete(`/auth/profile/whatsapp/${id}`)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(data?.error ?? 'Erro ao remover WhatsApp')
      return
    }
    whatsapps.value = whatsapps.value.filter((w) => w.id !== id)
    message.success('WhatsApp removido')
  } catch {
    message.error('Erro de conexão')
  } finally {
    whatsappRemovingId.value = null
  }
}

// ── Alterar senha ───────────────────────────────────────────────────────────
const passwordFormRef = ref<FormInst | null>(null)
const passwordSaving  = ref(false)
const passwordData    = ref({
  senhaAtual: '',
  novaSenha: '',
  confirmarNovaSenha: '',
})

const PASSWORD_PATTERN = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]+$/

const passwordRules: FormRules = {
  senhaAtual: [
    { required: true, message: 'Senha atual é obrigatória', trigger: ['blur', 'input'] },
  ],
  novaSenha: [
    { required: true, message: 'Nova senha é obrigatória', trigger: ['blur', 'input'] },
    {
      validator: (_r, v: string) => {
        if (!v) return true
        if (v.length < 8) return new Error('Mínimo 8 caracteres')
        if (v.length > 128) return new Error('Máximo 128 caracteres')
        if (!PASSWORD_PATTERN.test(v))
          return new Error('Use ao menos: 1 minúscula, 1 maiúscula, 1 número e 1 símbolo (@$!%*?&)')
        return true
      },
      trigger: ['blur', 'input'],
    },
  ],
  confirmarNovaSenha: [
    { required: true, message: 'Confirme a nova senha', trigger: ['blur', 'input'] },
    {
      validator: (_r, v: string) =>
        v === passwordData.value.novaSenha ? true : new Error('As senhas não coincidem'),
      trigger: ['blur', 'input'],
    },
  ],
}

const passwordFormFilled = computed(
  () =>
    !!passwordData.value.senhaAtual &&
    !!passwordData.value.novaSenha &&
    !!passwordData.value.confirmarNovaSenha,
)

async function handleChangePassword() {
  if (passwordSaving.value) return
  try {
    await passwordFormRef.value?.validate()
  } catch {
    return
  }

  passwordSaving.value = true
  try {
    const res = await api.put('/auth/change-password', {
      senhaAtual: passwordData.value.senhaAtual,
      novaSenha: passwordData.value.novaSenha,
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      const detail = Array.isArray(data?.details) ? data.details.join(' ') : ''
      message.error(data?.error ? `${data.error}${detail ? ' — ' + detail : ''}` : 'Erro ao alterar senha')
      return
    }
    passwordData.value.senhaAtual = ''
    passwordData.value.novaSenha = ''
    passwordData.value.confirmarNovaSenha = ''
    passwordFormRef.value?.restoreValidation()
    message.success('Senha alterada com sucesso')
  } catch {
    message.error('Erro de conexão')
  } finally {
    passwordSaving.value = false
  }
}

// ── 2FA state ────────────────────────────────────────────────────────────────
const statusLoading     = ref(true)
const actionLoading     = ref(false)
const emailActionLoading = ref(false)
const mobileEnabled     = ref(false)
const emailEnabled      = ref(false)
const backupCodesRemaining = ref(0)

// Setup password-confirm modal
const showSetupPasswordModal  = ref(false)
const setupPasswordLoading    = ref(false)
const setupPasswordError      = ref<string | null>(null)
const setupPasswordFormRef    = ref<FormInst | null>(null)
const setupPasswordData       = ref({ senha: '' })
const setupPasswordRules: FormRules = {
  senha: [{ required: true, message: 'Senha é obrigatória', trigger: 'blur' }],
}

// Setup QR/verify modal
const showSetupModal  = ref(false)
const setupLoading    = ref(false)
const setupStep       = ref<'qr' | 'verify' | 'done'>('qr')
const qrCodeUrl       = ref('')
const twoFASecret     = ref('')
const setupBackupCodes = ref<string[]>([])
const setupError      = ref<string | null>(null)
const verifyFormRef   = ref<FormInst | null>(null)
const verifyData      = ref({ code: '' })

// Disable mobile 2FA modal
const showDisableModal = ref(false)
const disableLoading   = ref(false)
const disableError     = ref<string | null>(null)
const disableFormRef   = ref<FormInst | null>(null)
const disableData      = ref({ senha: '' })

// Enable/disable email 2FA modals
const showEnableEmailModal  = ref(false)
const enableEmailError      = ref<string | null>(null)
const showDisableEmailModal = ref(false)
const disableEmailError     = ref<string | null>(null)
const disableEmailFormRef   = ref<FormInst | null>(null)
const disableEmailData      = ref({ senha: '' })
const disableEmailRules: FormRules = {
  senha: [{ required: true, message: 'Senha é obrigatória', trigger: 'blur' }],
}

// Backup codes password-confirm modal
const showBackupConfirmModal = ref(false)
const regenLoading           = ref(false)
const regenError             = ref<string | null>(null)
const regenFormRef           = ref<FormInst | null>(null)
const regenData              = ref({ senha: '' })
const regenRules: FormRules  = {
  senha: [{ required: true, message: 'Senha é obrigatória', trigger: 'blur' }],
}

// Backup codes result modal
const showBackupModal  = ref(false)
const newBackupCodes   = ref<string[]>([])

const codeRules: FormRules = {
  code: [
    { required: true, message: 'Código é obrigatório', trigger: 'blur' },
    { pattern: /^\d{6}$/, message: 'O código deve ter 6 dígitos numéricos', trigger: ['blur', 'input'] },
  ],
}

const disableRules: FormRules = {
  senha: [
    { required: true, message: 'Senha é obrigatória', trigger: 'blur' },
  ],
}

async function refreshStatus() {
  statusLoading.value = true
  const status = await authStore.get2FAStatus()
  if (status) {
    mobileEnabled.value        = status.mobile_enabled
    emailEnabled.value         = status.email_enabled
    backupCodesRemaining.value = status.backupCodesRemaining
  }
  statusLoading.value = false
}

onMounted(() => { loadProfile(); refreshStatus(); loadEnderecos(); loadSocials(); loadWhatsapps(); })

// ── Enable flow ───────────────────────────────────────────────────────────────

function startSetup() {
  setupPasswordData.value.senha = ''
  setupPasswordError.value      = null
  showSetupPasswordModal.value  = true
}

async function confirmSetupPassword() {
  if (!setupPasswordFormRef.value) return
  try { await setupPasswordFormRef.value.validate() } catch { return }
  setupPasswordLoading.value = true
  setupPasswordError.value   = null
  const result = await authStore.setup2FA(setupPasswordData.value.senha)
  setupPasswordLoading.value = false
  if (!result.ok) {
    setupPasswordError.value = result.error ?? 'Erro ao iniciar configuração do 2FA'
    return
  }
  showSetupPasswordModal.value  = false
  setupPasswordData.value.senha = ''
  qrCodeUrl.value               = result.qrCodeUrl!
  twoFASecret.value             = result.secret!
  setupBackupCodes.value        = result.backupCodes!
  setupError.value              = null
  verifyData.value.code         = ''
  setupStep.value               = 'qr'
  showSetupModal.value          = true
}

async function confirmSetup() {
  if (!verifyFormRef.value) return
  try { await verifyFormRef.value.validate() } catch { return }
  setupLoading.value = true
  setupError.value   = null
  const result = await authStore.verifySetup2FA(verifyData.value.code)
  setupLoading.value = false
  if (!result.ok) {
    setupError.value = result.error ?? 'Código inválido'
    return
  }
  setupStep.value            = 'done'
  mobileEnabled.value        = true
  backupCodesRemaining.value = setupBackupCodes.value.length
}

function cancelSetup() {
  showSetupModal.value   = false
  setupBackupCodes.value = []
  qrCodeUrl.value        = ''
  twoFASecret.value      = ''
  verifyData.value.code  = ''
  setupError.value       = null
}

function closeSetup() {
  showSetupModal.value = false
  refreshStatus()
}

function copyBackupCodes() {
  navigator.clipboard.writeText(setupBackupCodes.value.join('\n'))
  message.success('Códigos copiados!')
}

// ── Disable flow ──────────────────────────────────────────────────────────────

function startDisable() {
  disableData.value.senha = ''
  disableError.value      = null
  showDisableModal.value  = true
}

async function confirmDisable() {
  if (!disableFormRef.value) return
  try { await disableFormRef.value.validate() } catch { return }
  disableLoading.value = true
  disableError.value   = null
  const result = await authStore.disable2FA(disableData.value.senha)
  disableLoading.value = false
  if (!result.ok) {
    disableError.value = result.error ?? 'Erro ao desativar 2FA'
    return
  }
  showDisableModal.value     = false
  disableData.value.senha    = ''
  mobileEnabled.value        = false
  backupCodesRemaining.value = 0
  message.success('2FA via celular desativado com sucesso')
}

// ── Email 2FA flow ────────────────────────────────────────────────────────────

function startEnableEmail() {
  enableEmailError.value     = null
  showEnableEmailModal.value = true
}

async function confirmEnableEmail() {
  emailActionLoading.value = true
  enableEmailError.value   = null
  const result = await authStore.enableEmail2FA()
  emailActionLoading.value = false
  if (!result.ok) {
    enableEmailError.value = result.error ?? 'Erro ao ativar 2FA por email'
    return
  }
  showEnableEmailModal.value = false
  emailEnabled.value         = true
  message.success('2FA via email ativado com sucesso')
}

function startDisableEmail() {
  disableEmailData.value.senha = ''
  disableEmailError.value      = null
  showDisableEmailModal.value  = true
}

async function confirmDisableEmail() {
  if (!disableEmailFormRef.value) return
  try { await disableEmailFormRef.value.validate() } catch { return }
  emailActionLoading.value    = true
  disableEmailError.value     = null
  const result = await authStore.disableEmail2FA(disableEmailData.value.senha)
  emailActionLoading.value    = false
  if (!result.ok) {
    disableEmailError.value = result.error ?? 'Erro ao desativar 2FA por email'
    return
  }
  showDisableEmailModal.value  = false
  disableEmailData.value.senha = ''
  emailEnabled.value           = false
  message.success('2FA via email desativado com sucesso')
}

// ── Regenerate backup codes ───────────────────────────────────────────────────

function startRegenBackup() {
  regenData.value.senha = ''
  regenError.value      = null
  showBackupConfirmModal.value = true
}

async function confirmRegen() {
  if (!regenFormRef.value) return
  try { await regenFormRef.value.validate() } catch { return }
  regenLoading.value = true
  regenError.value   = null
  const result = await authStore.regenerateBackupCodes(regenData.value.senha)
  regenLoading.value = false
  if (!result.ok) {
    regenError.value = result.error ?? 'Erro ao gerar códigos de backup'
    return
  }
  showBackupConfirmModal.value = false
  regenData.value.senha        = ''
  newBackupCodes.value         = result.backupCodes!
  showBackupModal.value        = true
}

function copyNewBackupCodes() {
  navigator.clipboard.writeText(newBackupCodes.value.join('\n'))
  message.success('Códigos copiados!')
}

// ── Termos de Uso & Política de Privacidade ──────────────────────────────────

const termsLoading = ref(true)
const termsActionLoading = ref(false)
const termos = ref<{ id: string; text: string; created_at: string } | null>(null)
const politica = ref<{ id: string; text: string; created_at: string } | null>(null)

const termosSignedActive = computed(() => {
  const cs = authStore.consentStatus
  return !!cs && !!cs.termos.signedActiveVersionId
    && (!cs.termos.latestId || cs.termos.signedActiveVersionId === cs.termos.latestId)
})

const politicaSignedActive = computed(() => {
  const cs = authStore.consentStatus
  return !!cs && !!cs.politica.signedActiveVersionId
    && (!cs.politica.latestId || cs.politica.signedActiveVersionId === cs.politica.latestId)
})

async function loadTerms() {
  termsLoading.value = true
  try {
    const [termosRes, politicaRes] = await Promise.all([
      fetch(`${ENDERECO_DE_REDE_DA_API}/terms/termos`),
      fetch(`${ENDERECO_DE_REDE_DA_API}/terms/politica`),
    ])
    termos.value = termosRes.ok ? await termosRes.json() : null
    politica.value = politicaRes.ok ? await politicaRes.json() : null
    await authStore.refreshConsentStatus()
  } catch {
    message.error('Erro ao carregar documentos')
  } finally {
    termsLoading.value = false
  }
}

async function handleSignTermos() {
  if (!termos.value) return
  termsActionLoading.value = true
  try {
    const r = await authStore.signTermos(termos.value.id)
    if (r.ok) {
      message.success('Termos de Uso aceitos')
    } else {
      message.error(r.error ?? 'Erro ao aceitar')
    }
  } finally {
    termsActionLoading.value = false
  }
}

async function handleSignPolitica() {
  if (!politica.value) return
  termsActionLoading.value = true
  try {
    const r = await authStore.signPolitica(politica.value.id)
    if (r.ok) {
      message.success('Política de Privacidade aceita')
    } else {
      message.error(r.error ?? 'Erro ao aceitar')
    }
  } finally {
    termsActionLoading.value = false
  }
}

// ── Post-revoke notice modal ──
const showRevokeNotice = ref(false)
const revokedDocLabel = ref('')

async function handleRevokeTermos() {
  if (!termos.value) return
  termsActionLoading.value = true
  try {
    const r = await authStore.revokeTermos(termos.value.id)
    if (r.ok) {
      revokedDocLabel.value = 'os Termos de Uso'
      showRevokeNotice.value = true
    } else {
      message.error(r.error ?? 'Erro ao revogar')
    }
  } finally {
    termsActionLoading.value = false
  }
}

async function handleRevokePolitica() {
  if (!politica.value) return
  termsActionLoading.value = true
  try {
    const r = await authStore.revokePolitica(politica.value.id)
    if (r.ok) {
      revokedDocLabel.value = 'a Política de Privacidade'
      showRevokeNotice.value = true
    } else {
      message.error(r.error ?? 'Erro ao revogar')
    }
  } finally {
    termsActionLoading.value = false
  }
}

function finishRevokeRedirect() {
  showRevokeNotice.value = false
  router.push({ name: 'login' })
}

onMounted(loadTerms)

// Phone/browser Back closes these modals instead of navigating away.
useBackButtonClose(showSetupModal)
useBackButtonClose(showSetupPasswordModal)
useBackButtonClose(showDisableModal)
useBackButtonClose(showEnableEmailModal)
useBackButtonClose(showDisableEmailModal)
useBackButtonClose(showBackupModal)
useBackButtonClose(showBackupConfirmModal)
useBackButtonClose(showRevokeNotice)
</script>

<style scoped lang="sass">
// Inline icon (e.g. the WhatsApp glyph next to its h1) sits on the title's
// optical centerline — n-icon's default vertical-align renders slightly low
// against a 1.3rem bold heading. Same pattern used in OQuePlantar and
// RiscoZarcEspecie for their plant-sprout titles.
.titulo-icon
    vertical-align: middle
    margin-right: 6px

h1
    color: white
    text-align: center
    font-weight: bold
    font-size: 1.3rem
    // 28px clearance above each heading — matches MeusGrupos's h1 rule
    // (and EspecieProfile's effective offset via `padding: 20px` +
    // h1 `margin-top: 0.5rem`). Gives the first title ("Perfil") the
    // same distance to the icons row that MeusGrupos's "Meus grupos"
    // title has, while also providing useful section-break breathing
    // room for the remaining headings further down the page.
    margin-top: 1.75rem
    // Tighten the gap below the heading (browser default ≈ 0.67em → 1/3).
    margin-bottom: 0.22rem

$tablet: 640px
$desktop: 900px

.container
    display: flex
    justify-content: center

.profile-input
    width: 100%
    max-width: 600px

// Side padding on the container that wraps a .profile-input so the input
// doesn't run flush to the screen edges on mobile (where the container is
// 100vw). Same `var(--n-padding-*)` pattern used in MinhasPlantas's search
// container, with fallbacks because these elements are outside an n-card.
.container:has(> .profile-input)
    padding: 0 var(--n-padding-left, 20px) var(--n-padding-bottom, 16px) var(--n-padding-left, 20px)

.avatar-wrap
    display: flex
    justify-content: center
    align-items: center
    padding: 0.5rem

// Match MinhasPlantas's .plantas-card width (max-width: 600px) so every card
// on this page lines up at the same width, even though the wrapping
// .container goes wider on tablet/desktop (90vw / 50vw).
.endereco-card
    width: 100%
    max-width: 600px

.senha-card
    width: 100%
    max-width: 600px

.twofa-card
    width: 100%
    max-width: 600px

.terms-card
    width: 100%
    max-width: 600px

.doc-scroll
    max-height: 320px
    overflow-y: auto
    border: 1px solid rgba(255, 255, 255, 0.08)
    border-radius: 4px

.doc-text
    white-space: pre-wrap
    font-size: 0.875rem
    line-height: 1.6
    font-family: inherit
    margin: 0
    padding: 0.5rem
    color: white

//phone
@media (max-width: $tablet)
    .container
        width: 100vw
        margin-bottom: 1rem

    // 2FA card layout on phones: stack status above buttons (was status-left,
    // buttons-right via flex-wrap+space-between, which on a phone leaves the
    // status pinned to the left edge and the buttons to the right edge of the
    // wrapped row). Forcing the outer to column + centering its children gives
    // both lines the same horizontal centerline; the inner spaces also center
    // their own content so a multi-button action strip (Gerar / Desativar)
    // sits centered instead of leaning into one edge. `!important` because
    // Naive UI applies the n-space `justify` prop as an inline style and we
    // need to override it for this breakpoint only.
    .twofa-status-row
        flex-direction: column !important
        align-items: center !important
        justify-content: center !important
    .twofa-status-info,
    .twofa-status-actions
        justify-content: center !important

//tablet
@media (min-width: $tablet)
    .container
        width: 90vw
        margin: auto
        margin-bottom: 3rem

//desktop
@media (min-width: $desktop)
    .container
        width: 50vw
        margin: auto
        margin-bottom: 3rem

// Teleported sub-tab strip — same shape Mercado / MinhasPlantas use for
// their sub-tabs. Lives in scoped CSS but applies through the Teleport
// because Vue stamps the scope attribute on the element before teleport.
// Trim the n-tabs internal padding so the strip fits inside the iconsRow's
// height; hide the empty `n-tab-pane` content area the component injects
// below the nav — only the nav strip belongs here, the actual pane
// content is rendered further down via the perfil/grupos v-if.
.perfil-subtabs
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

// ── Bottom navbar (mirrors Mercado.vue's `.bottom-action-bar`) ───────────────
.perfil-filler
    height: 84px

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

.bottom-action-btn
    position: relative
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

    &::before
        content: ''
        position: absolute
        top: 0
        left: 0
        right: 0
        height: 2px
        background-color: transparent
        transition: background-color 0.15s

    &:hover
        background-color: rgba(255, 255, 255, 0.06)
        color: #fff

    &:active
        background-color: rgba(255, 255, 255, 0.1)

    &.active
        color: #7fe7c4

        &::before
            background-color: #7fe7c4
</style>
