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
                <TituloSticky texto="Grupo não encontrado" />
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
                <TituloSticky :texto="grupo.nome ?? '(sem nome)'" />
            </div>

            <!--
              ── Identidade ──
              UserProfile-style header (logo + nome + @slug + descrição)
              replacing the old "Logo do grupo" / "Nome do grupo" / "Descrição"
              form sections — each field edits inline via its pencil. The slug
              moved here from Dados básicos so the grupo's identity lives in
              one place.
            -->
            <div class="container">
                <PerfilHeader
                    :avatar-url="logoUrl"
                    :nome="grupo.nome"
                    :slug="grupo.username_slug"
                    :bio="bioAtual"
                    :editavel="grupo.can_manage"
                    :salvando="identidadeSaving"
                    :pode-remover-avatar="true"
                    slug-hint="Apenas letras minúsculas, números e hifens. Mínimo 2 caracteres."
                    com-contatos
                    com-endereco-principal
                    :whatsapps="whatsappsHeader"
                    :redes-sociais="sociaisHeader"
                    :enderecos="enderecosHeader"
                    :buscar-cep="buscarCepHeader"
                    com-horarios
                    :horario-pedidos="horarioPedidos"
                    :horario-entregas="horarioEntregas"
                    @salvar="onSalvarIdentidade"
                    @trocar-avatar="handleTrocarLogo"
                    @remover-avatar="handleClearLogo"
                    @adicionar-whatsapp="handleAddWhatsapp"
                    @remover-whatsapp="handleRemoveWhatsapp"
                    @adicionar-social="handleAddSocial"
                    @remover-social="handleRemoveSocial"
                    @adicionar-endereco="handleAddEndereco"
                    @remover-endereco="handleRemoveEndereco"
                    @endereco-principal="handleSetEnderecoPrincipal"
                    @salvar-horario="salvarHorario"
                />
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
            <!-- ── Outros dados (CNPJ, PIX, vendedor) ── -->
            <div class="container">
                <h2 class="subtitulo">Outros dados</h2>
            </div>
            <div class="container">
                <n-card class="grupo-card" size="small">
                    <n-space vertical size="medium">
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
                        <n-input
                            v-model:value="basicForm.efi_conta"
                            placeholder="Conta Efí (opcional — habilita o split automático no Pix)"
                            :disabled="!grupo.can_manage || basicSaving"
                            maxlength="25"
                        />
                        <!-- Entrega: taxa fixa da entrega local + opt-in Correios. -->
                        <n-space align="center">
                            <n-checkbox v-model:checked="basicForm.entrega_local_ativa" :disabled="!grupo.can_manage || basicSaving">
                                Fazemos entrega local
                            </n-checkbox>
                            <n-input-number
                                v-if="basicForm.entrega_local_ativa"
                                v-model:value="basicForm.entrega_local_valor"
                                :min="0"
                                :step="0.5"
                                :disabled="!grupo.can_manage || basicSaving"
                                placeholder="0 = grátis"
                                style="width: 160px;"
                            >
                                <template #prefix>R$</template>
                            </n-input-number>
                        </n-space>
                        <template v-if="basicForm.entrega_local_ativa">
                            <p class="split-explicacao" style="margin: 0;">
                                Cidades onde o grupo entrega — além do próprio município (do
                                endereço do grupo). O comprador só vê a entrega local se
                                estiver numa delas.
                            </p>
                            <EntregaCidadesPicker
                                v-model="basicForm.entrega_cidades"
                                :disabled="!grupo.can_manage || basicSaving"
                            />
                        </template>
                        <n-checkbox v-model:checked="basicForm.envio_correios" :disabled="!grupo.can_manage || basicSaving">
                            Despachamos pelos Correios (produtos não perecíveis)
                        </n-checkbox>
                        <!-- Retirada: frete 0, na MESMA área da entrega do grupo
                             (município do grupo + cidades declaradas) — cobre
                             até os perecíveis de quem está nessa região. -->
                        <n-checkbox v-model:checked="basicForm.retirada_local" :disabled="!grupo.can_manage || basicSaving">
                            Aceitamos retirada no local (o comprador busca no endereço do grupo)
                        </n-checkbox>
                        <p v-if="basicForm.retirada_local" class="split-explicacao" style="margin: 0;">
                            Sem frete, para compradores do município do grupo e das
                            cidades que vocês atendem. O endereço do grupo aparece
                            para o comprador na hora de escolher a entrega.
                        </p>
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

            <!-- ── Split de pagamento (comissão do grupo) ── -->
            <div class="container">
                <h2 class="subtitulo">Split de pagamento</h2>
            </div>
            <div class="container">
                <n-card class="grupo-card" size="small">
                    <n-space vertical size="medium">
                        <p class="split-explicacao">
                            Em cada venda com a marca do grupo, esta porcentagem fica com o
                            <strong>grupo</strong> e o restante vai para o
                            <strong>produtor</strong> que anunciou. A divisão de cada pedido é
                            congelada no momento da compra — mudar o percentual não afeta
                            vendas passadas.
                        </p>
                        <n-space align="center">
                            <n-input-number
                                v-model:value="comissaoForm"
                                :min="0"
                                :max="100"
                                :step="0.5"
                                :disabled="!grupo.can_manage || comissaoSaving"
                                style="width: 140px;"
                            >
                                <template #suffix>%</template>
                            </n-input-number>
                            <n-tag type="info">Grupo: {{ comissaoForm ?? 0 }}%</n-tag>
                            <n-tag type="success">Produtor: {{ (100 - (comissaoForm ?? 0)).toFixed(1).replace(/\.0$/, '') }}%</n-tag>
                        </n-space>
                        <n-button
                            v-if="grupo.can_manage"
                            type="primary"
                            :loading="comissaoSaving"
                            :disabled="comissaoForm === comissaoOriginal || comissaoForm == null"
                            @click="salvarComissao"
                        >
                            Salvar split
                        </n-button>
                    </n-space>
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
import { useGrupoContatos } from '../utils/useGrupoContatos'
import { useGrupoHorarios } from '../utils/useGrupoHorarios'
import ENDERECO_DE_REDE_DA_API from '../environment/environment'
import GrupoPerfil from '../components/GrupoPerfil.vue'
import AcessoTag from '../components/AcessoTag.vue'
import EntregaCidadesPicker, { type EntregaCidade } from '../components/EntregaCidadesPicker.vue'
import TituloSticky from '../components/TituloSticky.vue'
import PerfilHeader from '../components/PerfilHeader.vue'

interface GrupoData {
  id: string
  username_slug: string | null
  cnpj: string | null
  created_by: string | null
  pix_key: string | null
  pix_key_type: string | null
  efi_conta: string | null
  entrega_local_valor: number | string | null
  envio_correios: boolean
  retirada_local: boolean
  is_vendedor: boolean
  nome: string | null
  can_manage: boolean
}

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

// Current bio (the header edits it inline and re-reads it from here).
const bioAtual   = ref('')
const nomeSaving = ref(false)
const bioSaving  = ref(false)
const slugSaving = ref(false)

// One flag for the header: any identity/contact save in flight disables it.
const identidadeSaving = computed(() =>
  nomeSaving.value || bioSaving.value || slugSaving.value || logoSaving.value
  || contatosSalvando.value || horariosSalvando.value,
)


/** Dispatch the header's inline edits to the per-field endpoints. */
function onSalvarIdentidade({ campo, valor }: { campo: 'nome' | 'slug' | 'bio'; valor: string }) {
  if (campo === 'nome') void handleSaveNome(valor)
  else if (campo === 'slug') void handleSaveSlug(valor)
  else void handleSaveBio(valor)
}

const basicForm = ref({
  cnpj: '',
  pix_key: '',
  pix_key_type: null as string | null,
  efi_conta: '',
  is_vendedor: false,
  // Entrega: ativa + valor (null no backend = não oferece; 0 = grátis).
  entrega_local_ativa: true,
  entrega_local_valor: 0 as number | null,
  envio_correios: false,
  // Retirada no local: o comprador busca no endereço do grupo.
  retirada_local: false,
  // Cidades atendidas na entrega local (replace-all no PUT).
  entrega_cidades: [] as EntregaCidade[],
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
const logoUrl    = ref<string | null>(null)
const logoSaving = ref(false)

// ── Contatos (endereços / redes sociais / WhatsApp) ──
// Shared with GrupoPerfil ("Nosso perfil"), which shows the same header for the
// same grupo — see utils/useGrupoContatos.ts.
const {
  enderecosLoading, socialsLoading, whatsappsLoading,
  whatsappsHeader, sociaisHeader, enderecosHeader,
  salvando: contatosSalvando,
  carregar: loadContatos,
  buscarCepHeader,
  handleAddEndereco, handleSetEnderecoPrincipal, handleRemoveEndereco,
  handleAddSocial, handleRemoveSocial,
  handleAddWhatsapp, handleRemoveWhatsapp,
} = useGrupoContatos(grupoId)

// ── Horários (pedidos / entregas) — shared with GrupoPerfil ──
const {
  horarioPedidos, horarioEntregas,
  salvando: horariosSalvando,
  aplicarDoGrupo: aplicarHorariosDoGrupo,
  salvarHorario,
} = useGrupoHorarios(grupoId)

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
    bioAtual.value = data.bio ?? ''
    aplicarHorariosDoGrupo(data)
    basicForm.value = {
      cnpj:         data.cnpj ?? '',
      pix_key:      data.pix_key ?? '',
      pix_key_type: data.pix_key_type ?? null,
      efi_conta:    data.efi_conta ?? '',
      is_vendedor:  Boolean(data.is_vendedor),
      entrega_local_ativa: data.entrega_local_valor != null,
      entrega_local_valor: data.entrega_local_valor != null ? Number(data.entrega_local_valor) : 0,
      envio_correios: Boolean(data.envio_correios),
      retirada_local: Boolean(data.retirada_local),
      entrega_cidades: Array.isArray(data.entrega_cidades) ? data.entrega_cidades : [],
    }
    originalBasic.value = { ...basicForm.value }
    // Split de pagamento — getById já devolve o percentual vigente.
    comissaoForm.value = Number(data.comissao_percent ?? 0)
    comissaoOriginal.value = comissaoForm.value
  } catch {
    message.error('Erro de conexão')
  } finally {
    grupoLoading.value = false
  }
}

// ── Split de pagamento (comissão do grupo) ──
const comissaoForm = ref<number | null>(0)
const comissaoOriginal = ref<number | null>(0)
const comissaoSaving = ref(false)

async function salvarComissao() {
  if (comissaoForm.value == null) return
  comissaoSaving.value = true
  try {
    const res = await api.put(`/auth/grupos/${grupoId.value}/comissao`, { percentual_grupo: comissaoForm.value })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(data?.error ?? 'Erro ao salvar split'); return }
    comissaoForm.value = Number(data.percentual_grupo ?? comissaoForm.value)
    comissaoOriginal.value = comissaoForm.value
    message.success('Split de pagamento atualizado')
  } catch { message.error('Erro de conexão') }
  finally  { comissaoSaving.value = false }
}

async function loadLogo() {
  try {
    const res = await api.get(`/auth/grupos/${grupoId.value}/logo`)
    if (!res.ok) return
    const data = await res.json()
    logoUrl.value = data.logo_url ?? null
  } catch {/* ignore */}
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
async function handleSaveNome(valor: string) {
  const nome = valor.trim()
  if (nome === (grupo.value?.nome ?? '')) return
  if (nome.length < 2) { message.error('Nome deve ter ao menos 2 caracteres'); return }
  nomeSaving.value = true
  try {
    const res = await api.put(`/auth/grupos/${grupoId.value}/nome`, { nome })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(data?.error ?? 'Erro ao salvar nome'); return }
    if (grupo.value) grupo.value.nome = nome
    message.success('Nome atualizado')
  } catch { message.error('Erro de conexão') }
  finally  { nomeSaving.value = false }
}

async function handleSaveBio(valor: string) {
  const bio = valor.trim()
  if (bio === bioAtual.value) return
  bioSaving.value = true
  try {
    const res = await api.put(`/auth/grupos/${grupoId.value}/bio`, { bio })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(data?.error ?? 'Erro ao salvar descrição'); return }
    bioAtual.value = bio
    message.success('Descrição atualizada')
  } catch { message.error('Erro de conexão') }
  finally  { bioSaving.value = false }
}

/** Slug lives in the identity header now — saved alone via the same PUT Dados básicos uses. */
async function handleSaveSlug(valor: string) {
  const slug = valor.trim().toLowerCase()
  if (slug === (grupo.value?.username_slug ?? '')) return
  if (slug.length < 2 || !/^[a-z0-9-]+$/.test(slug)) {
    message.error('Slug inválido — apenas letras minúsculas, números e hifens (mínimo 2)')
    return
  }
  slugSaving.value = true
  try {
    const res = await api.put(`/auth/grupos/${grupoId.value}`, { slug })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(data?.error ?? data?.details?.[0] ?? 'Erro ao salvar slug'); return }
    if (grupo.value) grupo.value.username_slug = data.grupo?.username_slug ?? slug
    message.success('Slug atualizado')
  } catch { message.error('Erro de conexão') }
  finally  { slugSaving.value = false }
}

async function handleSaveBasic() {
  basicSaving.value = true
  try {
    const body: Record<string, unknown> = {}
    if (basicForm.value.cnpj         !== originalBasic.value.cnpj)         body.cnpj         = basicForm.value.cnpj.trim()         || null
    if (basicForm.value.pix_key      !== originalBasic.value.pix_key)      body.pix_key      = basicForm.value.pix_key.trim()      || null
    if (basicForm.value.pix_key_type !== originalBasic.value.pix_key_type) body.pix_key_type = basicForm.value.pix_key_type        || null
    if (basicForm.value.efi_conta    !== originalBasic.value.efi_conta)    body.efi_conta    = basicForm.value.efi_conta.trim()    || null
    if (basicForm.value.is_vendedor  !== originalBasic.value.is_vendedor)  body.is_vendedor  = basicForm.value.is_vendedor
    // Entrega: desmarcar "entrega local" grava null (não oferece).
    if (basicForm.value.entrega_local_ativa !== originalBasic.value.entrega_local_ativa
        || basicForm.value.entrega_local_valor !== originalBasic.value.entrega_local_valor) {
      body.entrega_local_valor = basicForm.value.entrega_local_ativa ? (basicForm.value.entrega_local_valor ?? 0) : null
    }
    if (basicForm.value.envio_correios !== originalBasic.value.envio_correios) body.envio_correios = basicForm.value.envio_correios
    if (basicForm.value.retirada_local !== originalBasic.value.retirada_local) body.retirada_local = basicForm.value.retirada_local
    if (JSON.stringify(basicForm.value.entrega_cidades) !== JSON.stringify(originalBasic.value.entrega_cidades)) {
      body.entrega_cidades = basicForm.value.entrega_cidades
    }

    const res = await api.put(`/auth/grupos/${grupoId.value}`, body)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(data?.error ?? data?.details?.[0] ?? 'Erro ao salvar'); return }
    if (grupo.value) Object.assign(grupo.value, data.grupo)
    basicForm.value = {
      cnpj:         data.grupo.cnpj ?? '',
      pix_key:      data.grupo.pix_key ?? '',
      pix_key_type: data.grupo.pix_key_type ?? null,
      efi_conta:    data.grupo.efi_conta ?? '',
      is_vendedor:  Boolean(data.grupo.is_vendedor),
      entrega_local_ativa: data.grupo.entrega_local_valor != null,
      entrega_local_valor: data.grupo.entrega_local_valor != null ? Number(data.grupo.entrega_local_valor) : 0,
      envio_correios: Boolean(data.grupo.envio_correios),
      retirada_local: Boolean(data.grupo.retirada_local),
      entrega_cidades: Array.isArray(data.grupo.entrega_cidades) ? data.grupo.entrega_cidades : [],
    }
    originalBasic.value = { ...basicForm.value }
    message.success('Dados atualizados')
  } catch { message.error('Erro de conexão') }
  finally  { basicSaving.value = false }
}

// ── Logo ──
// Picking the file IS the save action (same one-click flow AtualizarPerfil's
// avatar uses) — the header's pencil opens the picker, this uploads and links.
async function handleTrocarLogo(file: File) {
  if (file.size > 3 * 1024 * 1024) { message.error('Imagem muito grande (máximo 3MB)'); return }
  logoSaving.value = true
  try {
    const formData = new FormData()
    formData.append('file', file, file.name)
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
/** CEP → formatted preview for the header's add-modal (null on miss). */
/** Pick which address the identity header displays. */

// ── Redes sociais ──

// ── WhatsApp ──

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
      loadContatos(),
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

// Section titles now carry the divider mark themselves: a horizontal rule on
// each side of the heading (── Título ──), the same look the in-card dividers
// used to have. `::before`/`::after` are flex:1 so they fill whatever space the
// label leaves. Width mirrors `.grupo-card` so the lines span the content column.
.subtitulo
    display: flex
    align-items: center
    gap: 12px
    width: 100%
    max-width: 600px
    // 16px side padding so the flanking lines end where the card content does —
    // the horizontal padding of naive's `.n-card__content` at size="small"
    // (`paddingSmall: 12px 16px 12px`). box-sizing keeps that 16px inside the
    // 600px, matching the card's total width.
    box-sizing: border-box
    padding: 0 16px
    color: white
    font-weight: bold
    font-size: 1.1rem
    margin-top: 2rem

    &::before,
    &::after
        content: ''
        flex: 1
        height: 1px
        background-color: rgba(255, 255, 255, 0.2)

// Cards read as plain panels now — no outline box. Applies to the section cards
// AND the item cards nested inside them (members, endereços, redes, WhatsApp);
// scope to `.grupo-card` if the inner lists need their separators back.
:deep(.n-card.n-card--bordered)
    border: none

// The sub-section dividers inside cards ("Adicionar endereço", "Conceder
// acesso", …) keep their centred label but lose the horizontal rule — the
// section-title underline above is the only divider mark now. The line is a
// 1px element painted via background-color; clearing it leaves the flex spacers
// that keep the label centred.
:deep(.n-divider:not(.n-divider--vertical) .n-divider__line)
    background-color: transparent

.container
    display: flex
    justify-content: center

.grupo-card
    width: 100%
    max-width: 600px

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

.split-explicacao
    margin: 0
    font-size: 0.9rem
    opacity: 0.85
</style>
