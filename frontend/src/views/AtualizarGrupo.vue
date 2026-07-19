<template>
    <n-dialog-provider>
        <!--
          Sub-tab strip teleported into TopMenu's icons row — the same
          Perfil/Meus-grupos strip AtualizarPerfil shows, with "Meus grupos"
          active so this grupo page reads as nested inside that option.
          Clicking a tab navigates back to the corresponding /perfil or
          /grupos view.
        -->
        <!--
          Lens: in grupo context the nested strip disappears entirely — the
          identity in play IS this grupo, so there's no personal/grupos pair
          to navigate; the bottom bar (Configurações / Nosso perfil) is the
          grupo's own menu.
        -->
        <Teleport v-if="!grupoContexto" to="#topmenu-actions-slot">
            <n-tabs
                value="grupos"
                type="line"
                justify-content="space-evenly"
                class="perfil-subtabs"
                @update:value="onSubTabChange"
            >
                <n-tab-pane name="perfil">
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
          Bottom menu — Configurações (this settings view) and Nosso perfil
          (the grupo's profile). Same layout as AtualizarPerfil's bar; the
          "Nosso perfil" button reuses the Meus-grupos two-people glyph.
        -->
        <Teleport to="#app-bottom-slot">
            <div class="bottom-action-bar" :class="{ 'lens-grupo': !!grupoContexto }">
                <button class="bottom-action-btn" :class="{ active: !isPerfilView }" @click="irConfiguracoesGrupo">
                    <n-icon :size="20">
                        <svg viewBox="0 0 24 24"><path fill="currentColor" d="M12,15.5A3.5,3.5 0 0,1 8.5,12A3.5,3.5 0 0,1 12,8.5A3.5,3.5 0 0,1 15.5,12A3.5,3.5 0 0,1 12,15.5M19.43,12.97C19.47,12.65 19.5,12.33 19.5,12C19.5,11.67 19.47,11.34 19.43,11L21.54,9.37C21.73,9.22 21.78,8.95 21.66,8.73L19.66,5.27C19.54,5.05 19.27,4.96 19.05,5.05L16.56,6.05C16.04,5.66 15.5,5.32 14.87,5.07L14.5,2.42C14.46,2.18 14.25,2 14,2H10C9.75,2 9.54,2.18 9.5,2.42L9.13,5.07C8.5,5.32 7.96,5.66 7.44,6.05L4.95,5.05C4.73,4.96 4.46,5.05 4.34,5.27L2.34,8.73C2.21,8.95 2.27,9.22 2.46,9.37L4.57,11C4.53,11.34 4.5,11.67 4.5,12C4.5,12.33 4.53,12.65 4.57,12.97L2.46,14.63C2.27,14.78 2.21,15.05 2.34,15.27L4.34,18.73C4.46,18.95 4.73,19.03 4.95,18.95L7.44,17.94C7.96,18.34 8.5,18.68 9.13,18.93L9.5,21.58C9.54,21.82 9.75,22 10,22H14C14.25,22 14.46,21.82 14.5,21.58L14.87,18.93C15.5,18.67 16.04,18.34 16.56,17.94L19.05,18.95C19.27,19.03 19.54,18.95 19.66,18.73L21.66,15.27C21.78,15.05 21.73,14.78 21.54,14.63L19.43,12.97Z"/></svg>
                    </n-icon>
                    <span>Configurações</span>
                </button>
                <button class="bottom-action-btn" :class="{ active: isPerfilView }" @click="irNossoPerfil">
                    <n-icon :size="20">
                        <svg viewBox="0 0 24 24"><path fill="currentColor" d="M16,13C15.71,13 15.38,13 15.03,13.05C16.19,13.89 17,15 17,16.5V19H23V16.5C23,14.17 18.33,13 16,13M8,13C5.67,13 1,14.17 1,16.5V19H15V16.5C15,14.17 10.33,13 8,13M8,11A3,3 0 0,0 11,8A3,3 0 0,0 8,5A3,3 0 0,0 5,8A3,3 0 0,0 8,11M16,11A3,3 0 0,0 19,8A3,3 0 0,0 16,5A3,3 0 0,0 13,8A3,3 0 0,0 16,11Z"/></svg>
                    </n-icon>
                    <span>Nosso Perfil</span>
                </button>
            </div>
        </Teleport>

        <!-- "Nosso perfil" sub-view — everything below is the settings view. -->
        <GrupoPerfil v-if="isPerfilView" />
        <template v-else>
        <!-- Back to the Meus grupos list (/grupos). Hidden in grupo context:
             the lens pre-selects this grupo, and /grupos redirects right back
             here — the button would be a loop. -->
        <div v-if="!grupoContexto" class="container voltar-container">
            <n-button strong secondary type="primary" size="small" @click="router.push({ name: 'grupos' })">
                <template #icon>
                    <n-icon>
                        <svg viewBox="0 0 512 512"><path fill="none" stroke="currentColor" stroke-linecap="square" stroke-miterlimit="10" stroke-width="48" d="M244 400L100 256l144-144"/><path fill="none" stroke="currentColor" stroke-linecap="square" stroke-miterlimit="10" stroke-width="48" d="M120 256h292"/></svg>
                    </n-icon>
                </template>
                Voltar
            </n-button>
        </div>
        <n-spin v-if="grupoLoading" style="display: flex; justify-content: center; padding: 40px;" />
        <template v-else-if="!grupo">
            <div class="container">
                <h1 class="titulo">Grupo não encontrado</h1>
            </div>
        </template>
        <template v-else>
            <!--
              Access tag. This screen is the grupo's own settings, so the level
              comes straight from `can_manage` (the perfil/gerenciar grant)
              rather than from a funcionalidade lookup — and unlike the other
              surfaces it shows even outside the grupo lens, since you can open
              a grupo's settings from /grupos while acting as yourself.
            -->
            <AcessoTag :nivel="grupo.can_manage ? 'gerenciar' : 'visualizar'" />
            <div class="container">
                <h1 class="titulo">{{ grupo.nome ?? '(sem nome)' }}</h1>
            </div>

            <!-- ── Logo ── -->
            <div class="container">
                <h2 class="subtitulo">Logo do grupo</h2>
            </div>
            <div class="container">
                <div class="avatar-wrap">
                    <n-avatar
                        round
                        :size="120"
                        :src="logoPreview || logoUrl || undefined"
                        fallback-src="/logo.png"
                    />
                </div>
            </div>
            <div v-if="grupo.can_manage" class="container">
                <input
                    ref="logoFileInput"
                    type="file"
                    accept="image/jpeg,image/png,image/gif,image/webp"
                    style="display: none;"
                    @change="handleLogoFileChange"
                />
                <n-space>
                    <n-button :disabled="logoSaving" @click="triggerLogoFilePicker">Escolher imagem</n-button>
                    <n-button type="primary" :loading="logoSaving" :disabled="!logoFile" @click="handleSaveLogo">
                        Salvar logo
                    </n-button>
                    <n-button v-if="logoFile" quaternary :disabled="logoSaving" @click="cancelLogoSelection">
                        Cancelar
                    </n-button>
                    <n-popconfirm
                        v-if="logoUrl && !logoFile"
                        @positive-click="handleClearLogo"
                        positive-text="Remover"
                        negative-text="Cancelar"
                        :positive-button-props="{ type: 'error' }"
                    >
                        <template #trigger>
                            <n-button type="error" ghost :loading="logoSaving">Remover logo</n-button>
                        </template>
                        Remover o logo do grupo?
                    </n-popconfirm>
                </n-space>
            </div>

            <!-- ── Nome ── -->
            <div class="container">
                <h2 class="subtitulo">Nome do grupo</h2>
            </div>
            <div class="container">
                <n-input
                    class="profile-input"
                    v-model:value="nomeInput"
                    placeholder="Nome do grupo"
                    :disabled="!grupo.can_manage || nomeSaving"
                    maxlength="255"
                    show-count
                />
            </div>
            <div v-if="grupo.can_manage" class="container">
                <n-button
                    type="primary"
                    :loading="nomeSaving"
                    :disabled="!nomeChanged"
                    @click="handleSaveNome"
                >
                    Salvar nome
                </n-button>
            </div>

            <!-- ── Descrição ── -->
            <div class="container">
                <h2 class="subtitulo">Descrição</h2>
            </div>
            <div class="container">
                <n-input
                    class="profile-input"
                    v-model:value="bioInput"
                    type="textarea"
                    placeholder="Descrição do grupo (aparece no Nosso perfil)"
                    :disabled="!grupo.can_manage || bioSaving"
                    :autosize="{ minRows: 2, maxRows: 6 }"
                    maxlength="2000"
                    show-count
                />
            </div>
            <div v-if="grupo.can_manage" class="container">
                <n-button
                    type="primary"
                    :loading="bioSaving"
                    :disabled="!bioChanged"
                    @click="handleSaveBio"
                >
                    Salvar descrição
                </n-button>
            </div>

            <!-- ── Dados básicos ── -->
            <div class="container">
                <h2 class="subtitulo">Dados básicos</h2>
            </div>
            <div class="container">
                <n-card class="grupo-card" size="small">
                    <n-space vertical size="medium">
                        <n-input
                            v-model:value="basicForm.slug"
                            placeholder="Slug do grupo (apenas letras minúsculas, números e hifens)"
                            :disabled="!grupo.can_manage || basicSaving"
                            maxlength="100"
                            show-count
                        />
                        <n-input
                            v-model:value="basicForm.cnpj"
                            placeholder="CNPJ (opcional)"
                            :disabled="!grupo.can_manage || basicSaving"
                            maxlength="18"
                        />
                        <n-space align="center">
                            <n-select
                                v-model:value="basicForm.pix_key_type"
                                :options="pixTypeOptions"
                                placeholder="Tipo de chave PIX"
                                :disabled="!grupo.can_manage || basicSaving"
                                clearable
                                style="width: 200px;"
                            />
                            <n-input
                                v-model:value="basicForm.pix_key"
                                placeholder="Chave PIX"
                                :disabled="!grupo.can_manage || basicSaving"
                                maxlength="255"
                                style="flex: 1; min-width: 200px;"
                            />
                        </n-space>
                        <n-switch v-model:value="basicForm.is_vendedor" :disabled="!grupo.can_manage || basicSaving">
                            <template #checked>É vendedor</template>
                            <template #unchecked>Não é vendedor</template>
                        </n-switch>

                        <n-button
                            v-if="grupo.can_manage"
                            type="primary"
                            :loading="basicSaving"
                            :disabled="!basicChanged"
                            @click="handleSaveBasic"
                        >
                            Salvar dados básicos
                        </n-button>
                    </n-space>
                </n-card>
            </div>

            <!-- ── Endereços ── -->
            <div class="container">
                <h2 class="subtitulo">Endereços</h2>
            </div>
            <div class="container">
                <n-card class="grupo-card" size="small">
                    <n-spin v-if="enderecosLoading" />
                    <template v-else>
                        <n-empty v-if="enderecos.length === 0" description="Nenhum endereço cadastrado" style="margin-bottom: 12px;" />
                        <n-space v-else vertical size="small" style="margin-bottom: 16px;">
                            <n-card v-for="end in enderecos" :key="end.id" size="small" :bordered="true">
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
                                        v-if="grupo.can_manage"
                                        size="small" type="error" quaternary
                                        :loading="enderecoRemovingId === end.id"
                                        :disabled="enderecoRemovingId !== null"
                                        @click="handleRemoveEndereco(end.id)"
                                    >
                                        Remover
                                    </n-button>
                                </n-space>
                            </n-card>
                        </n-space>

                        <template v-if="grupo.can_manage">
                            <n-divider style="margin: 12px 0;">Adicionar endereço</n-divider>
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
                                <n-input v-model:value="newComplementoInput" placeholder="Complemento (opcional)" :disabled="enderecoSaving" maxlength="255" />
                                <n-input v-model:value="newNomeEnderecoInput" placeholder="Apelido do endereço (opcional)" :disabled="enderecoSaving" maxlength="255" />
                                <n-button
                                    type="primary"
                                    :loading="enderecoSaving"
                                    :disabled="!newCepInput.trim() || !cepPreview"
                                    @click="handleAddEndereco"
                                >
                                    Adicionar endereço
                                </n-button>
                            </n-space>
                        </template>
                    </template>
                </n-card>
            </div>

            <!-- ── Redes sociais ── -->
            <div class="container">
                <h2 class="subtitulo">Redes sociais</h2>
            </div>
            <div class="container">
                <n-card class="grupo-card" size="small">
                    <n-spin v-if="socialsLoading" />
                    <template v-else>
                        <n-empty v-if="socials.length === 0" description="Nenhuma rede social cadastrada" style="margin-bottom: 12px;" />
                        <n-space v-else vertical size="small" style="margin-bottom: 16px;">
                            <n-card v-for="s in socials" :key="s.id" size="small" :bordered="true">
                                <n-space justify="space-between" align="center" style="flex-wrap: wrap; gap: 12px;">
                                    <n-text style="word-break: break-all;">{{ s.social_profile }}</n-text>
                                    <n-button
                                        v-if="grupo.can_manage"
                                        size="small" type="error" quaternary
                                        :loading="socialRemovingId === s.id"
                                        :disabled="socialRemovingId !== null"
                                        @click="handleRemoveSocial(s.id)"
                                    >
                                        Remover
                                    </n-button>
                                </n-space>
                            </n-card>
                        </n-space>

                        <template v-if="grupo.can_manage">
                            <n-divider style="margin: 12px 0;">Adicionar rede social</n-divider>
                            <n-space vertical size="medium">
                                <n-input
                                    v-model:value="newSocialInput"
                                    placeholder="URL ou @usuario"
                                    :disabled="socialSaving"
                                    maxlength="255"
                                    show-count
                                    @keyup.enter="handleAddSocial"
                                />
                                <n-button type="primary" :loading="socialSaving" :disabled="!newSocialInput.trim()" @click="handleAddSocial">
                                    Adicionar
                                </n-button>
                            </n-space>
                        </template>
                    </template>
                </n-card>
            </div>

            <!-- ── WhatsApp ── -->
            <div class="container">
                <h2 class="subtitulo">WhatsApp</h2>
            </div>
            <div class="container">
                <n-card class="grupo-card" size="small">
                    <n-spin v-if="whatsappsLoading" />
                    <template v-else>
                        <n-empty v-if="whatsapps.length === 0" description="Nenhum número cadastrado" style="margin-bottom: 12px;" />
                        <n-space v-else vertical size="small" style="margin-bottom: 16px;">
                            <n-card v-for="w in whatsapps" :key="w.id" size="small" :bordered="true">
                                <n-space justify="space-between" align="center" style="flex-wrap: wrap; gap: 12px;">
                                    <n-text>{{ formatPhone(w.whatsapp_number) }}</n-text>
                                    <n-button
                                        v-if="grupo.can_manage"
                                        size="small" type="error" quaternary
                                        :loading="whatsappRemovingId === w.id"
                                        :disabled="whatsappRemovingId !== null"
                                        @click="handleRemoveWhatsapp(w.id)"
                                    >
                                        Remover
                                    </n-button>
                                </n-space>
                            </n-card>
                        </n-space>

                        <template v-if="grupo.can_manage">
                            <n-divider style="margin: 12px 0;">Adicionar WhatsApp</n-divider>
                            <n-space vertical size="medium">
                                <n-input
                                    v-model:value="newWhatsappInput"
                                    placeholder="Ex: (11) 91234-5678"
                                    :disabled="whatsappSaving"
                                    maxlength="20"
                                    @keyup.enter="handleAddWhatsapp"
                                />
                                <n-button type="primary" :loading="whatsappSaving" :disabled="!newWhatsappInput.trim()" @click="handleAddWhatsapp">
                                    Adicionar
                                </n-button>
                            </n-space>
                        </template>
                    </template>
                </n-card>
            </div>

            <!-- ── Membros ── -->
            <div class="container">
                <h2 class="subtitulo">Membros</h2>
            </div>
            <div class="container">
                <n-card class="grupo-card" size="small">
                    <n-spin v-if="membersLoading" />
                    <template v-else>
                        <n-empty v-if="members.length === 0" description="Nenhum membro" style="margin-bottom: 12px;" />
                        <n-space v-else vertical size="medium" style="margin-bottom: 16px;">
                            <n-card v-for="m in members" :key="m.id" size="small" :bordered="true">
                                <n-space vertical size="small">
                                    <n-space justify="space-between" align="center" style="flex-wrap: wrap; gap: 8px;">
                                        <div>
                                            <n-text strong>{{ m.nome ?? m.email }}</n-text>
                                            <n-tag v-if="m.is_creator" type="success" size="small" style="margin-left: 8px;">
                                                Criador
                                            </n-tag>
                                            <br v-if="m.nome"/>
                                            <n-text v-if="m.nome" depth="3" style="font-size: 0.85rem;">{{ m.email }}</n-text>
                                        </div>
                                    </n-space>
                                    <n-space v-if="m.grants.length > 0" size="small" style="flex-wrap: wrap;">
                                        <n-tag
                                            v-for="g in m.grants" :key="g.id"
                                            type="info" :closable="grupo.can_manage"
                                            @close="handleRevokeGrant(g.id)"
                                        >
                                            {{ g.funcionalidade.funcionalidade }} / {{ g.acesso.acesso }}
                                        </n-tag>
                                    </n-space>
                                    <n-text v-else-if="m.is_creator && m.grants.length === 0" depth="3" style="font-size: 0.85rem;">
                                        Acesso total como criador
                                    </n-text>
                                </n-space>
                            </n-card>
                        </n-space>

                        <template v-if="grupo.can_manage">
                            <n-divider style="margin: 12px 0;">Conceder acesso a um usuário</n-divider>
                            <n-form label-placement="top" style="margin-bottom: 12px;">
                                <n-form-item label="Usuário">
                                    <n-auto-complete
                                        v-model:value="userSearchQuery"
                                        :options="userSearchOptions"
                                        :loading="userSearchLoading"
                                        placeholder="Digite ao menos 2 caracteres do email ou nome"
                                        :input-props="{ autocomplete: 'off' }"
                                        @update:value="onUserSearchInput"
                                        @select="onUserSelected"
                                    />
                                </n-form-item>
                                <n-form-item label="Funcionalidade">
                                    <n-select
                                        v-model:value="grantForm.funcionalidadeId"
                                        :options="funcionalidadeOptions"
                                        placeholder="Selecione a funcionalidade"
                                        clearable
                                    />
                                </n-form-item>
                                <n-form-item label="Nível de acesso">
                                    <n-select
                                        v-model:value="grantForm.acessoId"
                                        :options="acessoOptions"
                                        placeholder="Selecione o nível"
                                        clearable
                                    />
                                </n-form-item>
                                <n-button
                                    type="primary"
                                    :loading="grantSaving"
                                    :disabled="!grantForm.targetUserId || !grantForm.funcionalidadeId || !grantForm.acessoId"
                                    @click="handleGrantAccess"
                                >
                                    Conceder acesso
                                </n-button>
                            </n-form>
                        </template>
                    </template>
                </n-card>
            </div>
        </template>
        </template>
    </n-dialog-provider>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useMessage } from 'naive-ui'
import { api, getDeviceInfo } from '../utils/api'
import { useAuthStore } from '../stores/AuthStore'
import { grupoContexto } from '../stores/GrupoContexto'
import ENDERECO_DE_REDE_DA_API from '../environment/environment'
import GrupoPerfil from '../components/GrupoPerfil.vue'
import AcessoTag from '../components/AcessoTag.vue'

interface GrupoData {
  id: string
  username_slug: string | null
  cnpj: string | null
  created_by: string | null
  pix_key: string | null
  pix_key_type: string | null
  is_vendedor: boolean
  nome: string | null
  can_manage: boolean
}

interface EnderecoItem {
  id: string
  cep: string
  logradouro?: string | null
  complemento?: string | null
  bairro?: string | null
  localidade?: string | null
  uf?: string | null
  estado?: string | null
  nome?: string | null
}

interface SocialItem  { id: string; social_profile: string;  added_at: string }
interface WhatsItem   { id: string; whatsapp_number: string; added_at: string }
interface CatalogItem { id: string; funcionalidade?: string; acesso?: string }
interface MemberGrant {
  id: string
  funcionalidade: { id: string; funcionalidade: string }
  acesso: { id: string; acesso: string }
}
interface Member {
  id: string
  email: string
  nome: string | null
  is_creator: boolean
  grants: MemberGrant[]
}

const route     = useRoute()
const router    = useRouter()
const message   = useMessage()
const authStore = useAuthStore()

const grupoId = computed(() => String(route.params.grupoId))

// Both /grupos/:grupoId (settings) and /grupos/:grupoId/perfil (Nosso perfil)
// map to this component; route.name picks the sub-view.
const isPerfilView = computed(() => route.name === 'grupo-perfil')

// Top strip — jump back to the Perfil-cluster views.
function onSubTabChange(name: string | number) {
    router.push({ name: name === 'perfil' ? 'perfil' : 'grupos' })
}

// Bottom menu — flip between the settings and profile sub-views.
function irConfiguracoesGrupo() {
    if (route.name !== 'atualizar-grupo') router.push({ name: 'atualizar-grupo', params: { grupoId: grupoId.value } })
}
function irNossoPerfil() {
    if (route.name !== 'grupo-perfil') router.push({ name: 'grupo-perfil', params: { grupoId: grupoId.value } })
}

// ── Grupo core ──
const grupo        = ref<GrupoData | null>(null)
const grupoLoading = ref(true)

const nomeInput    = ref('')
const originalNome = ref('')
const nomeSaving   = ref(false)
const nomeChanged  = computed(() => nomeInput.value.trim() !== originalNome.value && nomeInput.value.trim().length >= 2)

const bioInput    = ref('')
const originalBio = ref('')
const bioSaving   = ref(false)
const bioChanged  = computed(() => bioInput.value.trim() !== originalBio.value)

const basicForm = ref({
  slug: '',
  cnpj: '',
  pix_key: '',
  pix_key_type: null as string | null,
  is_vendedor: false,
})
const originalBasic = ref({ ...basicForm.value })
const basicSaving = ref(false)
const basicChanged = computed(() => JSON.stringify(basicForm.value) !== JSON.stringify(originalBasic.value))

const pixTypeOptions = [
  { label: 'CPF',         value: 'cpf' },
  { label: 'CNPJ',        value: 'cnpj' },
  { label: 'Email',       value: 'email' },
  { label: 'Telefone',    value: 'telefone' },
  { label: 'Aleatória',   value: 'aleatoria' },
]

// ── Logo ──
const logoUrl       = ref<string | null>(null)
const logoFile      = ref<File | null>(null)
const logoPreview   = ref<string | null>(null)
const logoSaving    = ref(false)
const logoFileInput = ref<HTMLInputElement | null>(null)

// ── Endereços ──
const enderecos             = ref<EnderecoItem[]>([])
const enderecosLoading      = ref(true)
const enderecoSaving        = ref(false)
const enderecoRemovingId    = ref<string | null>(null)
const newCepInput           = ref('')
const newComplementoInput   = ref('')
const newNomeEnderecoInput  = ref('')
const cepPreview            = ref<EnderecoItem | null>(null)
const cepPreviewLoading     = ref(false)
let lastPreviewedCep        = ''

// ── Redes sociais / WhatsApp ──
const socials             = ref<SocialItem[]>([])
const socialsLoading      = ref(true)
const socialSaving        = ref(false)
const socialRemovingId    = ref<string | null>(null)
const newSocialInput      = ref('')

const whatsapps           = ref<WhatsItem[]>([])
const whatsappsLoading    = ref(true)
const whatsappSaving      = ref(false)
const whatsappRemovingId  = ref<string | null>(null)
const newWhatsappInput    = ref('')

// ── Members / access ──
const members             = ref<Member[]>([])
const membersLoading      = ref(true)
const grantSaving         = ref(false)
const funcionalidades     = ref<CatalogItem[]>([])
const acessos             = ref<CatalogItem[]>([])
const userSearchQuery     = ref('')
const userSearchOptions   = ref<{ label: string; value: string; userId: string }[]>([])
const userSearchLoading   = ref(false)
let userSearchTimer: ReturnType<typeof setTimeout> | null = null

const grantForm = ref<{ targetUserId: string | null; funcionalidadeId: string | null; acessoId: string | null }>({
  targetUserId: null,
  funcionalidadeId: null,
  acessoId: null,
})

// `perfil` (+ acesso `gerenciar`) is what GrupoAuthService.canManage checks —
// granting it lets a member manage the grupo (settings + Nosso perfil edits).
const GRUPO_FUNCIONALIDADES = new Set(['plantas', 'produtos', 'financeiro', 'pessoas', 'perfil'])

const funcionalidadeOptions = computed(() =>
  funcionalidades.value
    .filter((f) => GRUPO_FUNCIONALIDADES.has(f.funcionalidade!))
    .map((f) => ({ label: f.funcionalidade!, value: f.id }))
)
const acessoOptions = computed(() => acessos.value.map((a) => ({ label: a.acesso!, value: a.id })))

// ── Helpers ──
function formatCep(cep: string | null | undefined): string {
  if (!cep) return ''
  const n = (cep ?? '').replace(/\D/g, '')
  return n.length === 8 ? `${n.slice(0, 5)}-${n.slice(5)}` : cep
}
function formatEndereco(end: Partial<EnderecoItem>): string {
  const parts = [
    end.logradouro,
    end.bairro,
    end.localidade && end.uf ? `${end.localidade}/${end.uf}` : (end.localidade || end.uf),
  ].filter(Boolean)
  return parts.length ? parts.join(', ') : 'Endereço sem detalhes'
}
function formatPhone(digits: string): string {
  const d = (digits ?? '').replace(/\D/g, '')
  if (d.length === 13) return `+${d.slice(0, 2)} (${d.slice(2, 4)}) ${d.slice(4, 9)}-${d.slice(9)}`
  if (d.length === 12) return `+${d.slice(0, 2)} (${d.slice(2, 4)}) ${d.slice(4, 8)}-${d.slice(8)}`
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return digits
}

// ── Loaders ──
async function loadGrupo() {
  grupoLoading.value = true
  try {
    const res = await api.get(`/auth/grupos/${grupoId.value}`)
    if (!res.ok) {
      message.error('Erro ao carregar grupo')
      return
    }
    const data = await res.json()
    grupo.value = data
    nomeInput.value     = data.nome ?? ''
    originalNome.value  = data.nome ?? ''
    bioInput.value      = data.bio ?? ''
    originalBio.value   = data.bio ?? ''
    basicForm.value = {
      slug:         data.username_slug ?? '',
      cnpj:         data.cnpj ?? '',
      pix_key:      data.pix_key ?? '',
      pix_key_type: data.pix_key_type ?? null,
      is_vendedor:  Boolean(data.is_vendedor),
    }
    originalBasic.value = { ...basicForm.value }
  } catch {
    message.error('Erro de conexão')
  } finally {
    grupoLoading.value = false
  }
}

async function loadLogo() {
  try {
    const res = await api.get(`/auth/grupos/${grupoId.value}/logo`)
    if (!res.ok) return
    const data = await res.json()
    logoUrl.value = data.logo_url ?? null
  } catch {/* ignore */}
}

async function loadEnderecos() {
  enderecosLoading.value = true
  try {
    const res = await api.get(`/auth/grupos/${grupoId.value}/enderecos`)
    if (!res.ok) { message.error('Erro ao carregar endereços'); return }
    enderecos.value = await res.json()
  } catch { message.error('Erro de conexão') }
  finally  { enderecosLoading.value = false }
}

async function loadSocials() {
  socialsLoading.value = true
  try {
    const res = await api.get(`/auth/grupos/${grupoId.value}/social-profiles`)
    if (!res.ok) { message.error('Erro ao carregar redes sociais'); return }
    socials.value = await res.json()
  } catch { message.error('Erro de conexão') }
  finally  { socialsLoading.value = false }
}

async function loadWhatsapps() {
  whatsappsLoading.value = true
  try {
    const res = await api.get(`/auth/grupos/${grupoId.value}/whatsapp`)
    if (!res.ok) { message.error('Erro ao carregar WhatsApp'); return }
    whatsapps.value = await res.json()
  } catch { message.error('Erro de conexão') }
  finally  { whatsappsLoading.value = false }
}

async function loadMembers() {
  membersLoading.value = true
  try {
    const res = await api.get(`/auth/grupos/${grupoId.value}/members`)
    if (!res.ok) { message.error('Erro ao carregar membros'); return }
    members.value = await res.json()
  } catch { message.error('Erro de conexão') }
  finally  { membersLoading.value = false }
}

async function loadCatalogs() {
  try {
    const [fRes, aRes] = await Promise.all([
      api.get('/auth/access/funcionalidades'),
      api.get('/auth/access/acessos'),
    ])
    if (fRes.ok) funcionalidades.value = await fRes.json()
    if (aRes.ok) acessos.value         = await aRes.json()
  } catch {/* ignore — picker will be empty */}
}

// ── Save handlers — basic + nome ──
async function handleSaveNome() {
  nomeSaving.value = true
  try {
    const res = await api.put(`/auth/grupos/${grupoId.value}/nome`, { nome: nomeInput.value.trim() })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(data?.error ?? 'Erro ao salvar nome'); return }
    originalNome.value = nomeInput.value.trim()
    if (grupo.value) grupo.value.nome = nomeInput.value.trim()
    message.success('Nome atualizado')
  } catch { message.error('Erro de conexão') }
  finally  { nomeSaving.value = false }
}

async function handleSaveBio() {
  bioSaving.value = true
  try {
    const res = await api.put(`/auth/grupos/${grupoId.value}/bio`, { bio: bioInput.value.trim() })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(data?.error ?? 'Erro ao salvar descrição'); return }
    originalBio.value = bioInput.value.trim()
    message.success('Descrição atualizada')
  } catch { message.error('Erro de conexão') }
  finally  { bioSaving.value = false }
}

async function handleSaveBasic() {
  basicSaving.value = true
  try {
    const body: Record<string, unknown> = {}
    if (basicForm.value.slug         !== originalBasic.value.slug)         body.slug         = basicForm.value.slug.trim()         || null
    if (basicForm.value.cnpj         !== originalBasic.value.cnpj)         body.cnpj         = basicForm.value.cnpj.trim()         || null
    if (basicForm.value.pix_key      !== originalBasic.value.pix_key)      body.pix_key      = basicForm.value.pix_key.trim()      || null
    if (basicForm.value.pix_key_type !== originalBasic.value.pix_key_type) body.pix_key_type = basicForm.value.pix_key_type        || null
    if (basicForm.value.is_vendedor  !== originalBasic.value.is_vendedor)  body.is_vendedor  = basicForm.value.is_vendedor

    const res = await api.put(`/auth/grupos/${grupoId.value}`, body)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(data?.error ?? data?.details?.[0] ?? 'Erro ao salvar'); return }
    if (grupo.value) Object.assign(grupo.value, data.grupo)
    basicForm.value = {
      slug:         data.grupo.username_slug ?? '',
      cnpj:         data.grupo.cnpj ?? '',
      pix_key:      data.grupo.pix_key ?? '',
      pix_key_type: data.grupo.pix_key_type ?? null,
      is_vendedor:  Boolean(data.grupo.is_vendedor),
    }
    originalBasic.value = { ...basicForm.value }
    message.success('Dados atualizados')
  } catch { message.error('Erro de conexão') }
  finally  { basicSaving.value = false }
}

// ── Logo ──
function triggerLogoFilePicker() { logoFileInput.value?.click() }
function handleLogoFileChange(e: Event) {
  const target = e.target as HTMLInputElement
  const file = target.files?.[0]
  if (!file) return
  if (file.size > 3 * 1024 * 1024) { message.error('Imagem muito grande (máximo 3MB)'); target.value = ''; return }
  logoFile.value    = file
  logoPreview.value = URL.createObjectURL(file)
}
function cancelLogoSelection() {
  if (logoPreview.value) URL.revokeObjectURL(logoPreview.value)
  logoPreview.value = null
  logoFile.value    = null
  if (logoFileInput.value) logoFileInput.value.value = ''
}
async function handleSaveLogo() {
  if (!logoFile.value) return
  logoSaving.value = true
  try {
    const formData = new FormData()
    formData.append('file', logoFile.value, logoFile.value.name)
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
    if (!uploadRes.ok) { message.error(uploadData?.error ?? 'Falha ao enviar imagem'); return }
    const imagemId = uploadData?.imagem?.id
    if (!imagemId) { message.error('Resposta inesperada do servidor de imagens'); return }
    const linkRes = await api.put(`/auth/grupos/${grupoId.value}/logo`, { imagem_id: imagemId })
    const linkData = await linkRes.json().catch(() => ({}))
    if (!linkRes.ok) { message.error(linkData?.error ?? 'Falha ao definir logo'); return }
    logoUrl.value = uploadData.imagem.imagem_url
    cancelLogoSelection()
    message.success('Logo atualizado')
  } catch { message.error('Erro de conexão') }
  finally  { logoSaving.value = false }
}
async function handleClearLogo() {
  logoSaving.value = true
  try {
    const res = await api.delete(`/auth/grupos/${grupoId.value}/logo`)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(data?.error ?? 'Erro ao remover logo'); return }
    logoUrl.value = null
    message.success('Logo removido')
  } catch { message.error('Erro de conexão') }
  finally  { logoSaving.value = false }
}

// ── Endereços ──
function normalizeCepStr(c: string) { return c.replace(/\D/g, '') }
async function handleCepPreview() {
  const normalized = normalizeCepStr(newCepInput.value)
  if (normalized.length !== 8) { cepPreview.value = null; lastPreviewedCep = ''; return }
  if (normalized === lastPreviewedCep) return
  cepPreviewLoading.value = true
  try {
    const res = await api.post(`/auth/grupos/${grupoId.value}/enderecos/preview`, { cep: normalized })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { cepPreview.value = null; message.error(data?.error ?? 'CEP não encontrado'); return }
    cepPreview.value = data
    lastPreviewedCep = normalized
  } catch { cepPreview.value = null; message.error('Erro de conexão') }
  finally  { cepPreviewLoading.value = false }
}
async function handleAddEndereco() {
  enderecoSaving.value = true
  try {
    const res = await api.post(`/auth/grupos/${grupoId.value}/enderecos`, {
      cep: normalizeCepStr(newCepInput.value),
      complemento: newComplementoInput.value.trim() || undefined,
      nome:         newNomeEnderecoInput.value.trim() || undefined,
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(data?.error ?? 'Erro ao adicionar endereço'); return }
    enderecos.value = [data.endereco, ...enderecos.value]
    newCepInput.value = ''
    newComplementoInput.value = ''
    newNomeEnderecoInput.value = ''
    cepPreview.value = null
    lastPreviewedCep = ''
    message.success('Endereço adicionado')
  } catch { message.error('Erro de conexão') }
  finally  { enderecoSaving.value = false }
}
async function handleRemoveEndereco(enderecoId: string) {
  enderecoRemovingId.value = enderecoId
  try {
    const res = await api.delete(`/auth/grupos/${grupoId.value}/enderecos/${enderecoId}`)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(data?.error ?? 'Erro ao remover'); return }
    enderecos.value = enderecos.value.filter((e) => e.id !== enderecoId)
    message.success('Endereço removido')
  } catch { message.error('Erro de conexão') }
  finally  { enderecoRemovingId.value = null }
}

// ── Redes sociais ──
async function handleAddSocial() {
  const v = newSocialInput.value.trim()
  if (!v) return
  socialSaving.value = true
  try {
    const res = await api.post(`/auth/grupos/${grupoId.value}/social-profiles`, { social_profile: v })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(data?.error ?? 'Erro ao adicionar'); return }
    socials.value = [data.social_profile, ...socials.value]
    newSocialInput.value = ''
    message.success('Rede social adicionada')
  } catch { message.error('Erro de conexão') }
  finally  { socialSaving.value = false }
}
async function handleRemoveSocial(id: string) {
  socialRemovingId.value = id
  try {
    const res = await api.delete(`/auth/grupos/${grupoId.value}/social-profiles/${id}`)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(data?.error ?? 'Erro ao remover'); return }
    socials.value = socials.value.filter((s) => s.id !== id)
    message.success('Removido')
  } catch { message.error('Erro de conexão') }
  finally  { socialRemovingId.value = null }
}

// ── WhatsApp ──
async function handleAddWhatsapp() {
  const v = newWhatsappInput.value.trim()
  if (!v) return
  whatsappSaving.value = true
  try {
    const res = await api.post(`/auth/grupos/${grupoId.value}/whatsapp`, { whatsapp_number: v })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(data?.error ?? 'Erro ao adicionar'); return }
    whatsapps.value = [data.whatsapp, ...whatsapps.value]
    newWhatsappInput.value = ''
    message.success('WhatsApp adicionado')
  } catch { message.error('Erro de conexão') }
  finally  { whatsappSaving.value = false }
}
async function handleRemoveWhatsapp(id: string) {
  whatsappRemovingId.value = id
  try {
    const res = await api.delete(`/auth/grupos/${grupoId.value}/whatsapp/${id}`)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(data?.error ?? 'Erro ao remover'); return }
    whatsapps.value = whatsapps.value.filter((w) => w.id !== id)
    message.success('Removido')
  } catch { message.error('Erro de conexão') }
  finally  { whatsappRemovingId.value = null }
}

// ── Members ──
function onUserSearchInput(value: string) {
  if (userSearchTimer) clearTimeout(userSearchTimer)
  // Picking an option also fires update:value (with the option's full label),
  // AFTER @select already stored the user id — blindly nulling here wiped the
  // selection and left "Conceder acesso" permanently disabled. Only clear the
  // target when the text no longer matches a listed option.
  const match = userSearchOptions.value.find((o) => o.value === value)
  grantForm.value.targetUserId = match?.userId ?? null
  if (match) return
  if (!value || value.trim().length < 2) {
    userSearchOptions.value = []
    return
  }
  userSearchTimer = setTimeout(async () => {
    userSearchLoading.value = true
    try {
      const res = await api.get(`/auth/grupos/${grupoId.value}/members/search?q=${encodeURIComponent(value.trim())}`)
      if (!res.ok) { userSearchOptions.value = []; return }
      const users: { id: string; email: string; nome: string | null }[] = await res.json()
      userSearchOptions.value = users.map((u) => ({
        label: u.nome ? `${u.nome} (${u.email})` : u.email,
        value: u.nome ? `${u.nome} (${u.email})` : u.email,
        userId: u.id,
      }))
    } catch { userSearchOptions.value = [] }
    finally  { userSearchLoading.value = false }
  }, 300)
}
function onUserSelected(value: string) {
  const opt = userSearchOptions.value.find((o) => o.value === value)
  grantForm.value.targetUserId = opt?.userId ?? null
}

async function handleGrantAccess() {
  if (!grantForm.value.targetUserId || !grantForm.value.funcionalidadeId || !grantForm.value.acessoId) return
  grantSaving.value = true
  try {
    const res = await api.post(`/auth/grupos/${grupoId.value}/grants`, {
      targetUserId:     grantForm.value.targetUserId,
      funcionalidadeId: grantForm.value.funcionalidadeId,
      acessoId:         grantForm.value.acessoId,
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(data?.error ?? data?.details?.[0] ?? 'Erro ao conceder acesso'); return }
    // First grant for a non-member creates a pending invitation — the user
    // only appears in the members list after accepting it in /grupos.
    if (data?.pending) message.success('Convite enviado — o usuário poderá aceitá-lo em Meus grupos')
    else message.success('Acesso concedido')
    grantForm.value = { targetUserId: null, funcionalidadeId: null, acessoId: null }
    userSearchQuery.value = ''
    userSearchOptions.value = []
    await loadMembers()
  } catch { message.error('Erro de conexão') }
  finally  { grantSaving.value = false }
}

async function handleRevokeGrant(grantId: string) {
  try {
    const res = await api.delete(`/auth/grupos/${grupoId.value}/grants/${grantId}`)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(data?.error ?? 'Erro ao revogar'); return }
    message.success('Permissão revogada')
    await loadMembers()
  } catch { message.error('Erro de conexão') }
}

onMounted(async () => {
  await loadGrupo()
  if (grupo.value) {
    await Promise.all([
      loadLogo(),
      loadEnderecos(),
      loadSocials(),
      loadWhatsapps(),
      loadMembers(),
      loadCatalogs(),
    ])
  } else {
    enderecosLoading.value = false
    socialsLoading.value   = false
    whatsappsLoading.value = false
    membersLoading.value   = false
  }
})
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

.subtitulo
    color: white
    text-align: center
    font-weight: bold
    font-size: 1.1rem
    margin-top: 2rem

.container
    display: flex
    justify-content: center

.profile-input, .grupo-card
    width: 100%
    max-width: 600px

// Nome / Descrição inputs: no top padding, keeping naive's own horizontal and
// bottom spacing. `--n-padding-bottom` doesn't exist in naive-ui's input theme
// (it defines --n-padding-left / --n-padding-right / --n-padding-vertical), and
// an undefined var makes the whole shorthand invalid — so the bottom uses
// --n-padding-vertical, which is the value naive itself applies there.
.profile-input
    :deep(.n-input-wrapper)
        padding: 0 var(--n-padding-left) var(--n-padding-vertical) var(--n-padding-left)

.avatar-wrap
    display: flex
    justify-content: center
    align-items: center
    padding: 0.5rem

// "Voltar" row — left-aligned inside the same centered column the rest of
// the page uses, with clearance to the icons row above.
.voltar-container
    justify-content: flex-start
    margin-top: 1.25rem
    margin-bottom: 0

// Teleported sub-tab strip — same sizing AtualizarPerfil gives its strip
// (scoped styles travel with the teleported markup, so they must live here).
.perfil-subtabs
    flex: 1
    min-width: 0
    :deep(.n-tabs-nav)
        padding-bottom: 0
    :deep(.n-tabs-tab)
        padding-left: 6px
        padding-right: 6px

// ── Bottom navbar (mirrors AtualizarPerfil/Mercado's `.bottom-action-bar`) ──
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

// Lens (grupo context): the active accent matches the top menu's amber
// (App.vue's lens theme override tints the whole app), instead of the brand
// green — so the bottom bar stops being the one element stuck on green.
.bottom-action-bar.lens-grupo
    .bottom-action-btn.active
        color: #e8a24a

        &::before
            background-color: #e8a24a

@media (max-width: $tablet)
    .container
        width: 100vw
        margin-bottom: 1rem

@media (min-width: $tablet)
    .container
        width: 90vw
        margin: auto
        margin-bottom: 2rem

@media (min-width: $desktop)
    .container
        width: 50vw
        margin: auto
        margin-bottom: 2rem
</style>
