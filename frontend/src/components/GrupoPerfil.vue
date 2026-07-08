<script setup lang="ts">
// "Nosso perfil" — the grupo's profile view, hosted by AtualizarGrupo.vue and
// reached via the bottom menu. Header mirrors the public user profile (photo,
// name, @slug, description); the body lists the grupo's members with the same
// full-width cards the logged-out "Usuários" directory uses (avatar, name,
// @slug, bio — tapping opens the member's /u/:slug profile).
import { ref, computed, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useMessage } from 'naive-ui'
import { api, getDeviceInfo } from '../utils/api'
import { useAuthStore } from '../stores/AuthStore'
import ENDERECO_DE_REDE_DA_API from '../environment/environment'

interface GrupoInfo {
  id: string
  nome: string | null
  username_slug: string | null
  bio: string | null
  /** Creator, root admin, or holder of a perfil/gerenciar grant — may edit. */
  can_manage: boolean
}
interface MembroPerfil {
  id: string
  email: string
  nome: string | null
  username_slug: string | null
  avatar_url: string | null
  bio: string | null
  is_creator: boolean
}

const route = useRoute()
const router = useRouter()
const message = useMessage()
const authStore = useAuthStore()

const grupoId = computed(() => String(route.params.grupoId))

const grupo = ref<GrupoInfo | null>(null)
const logoUrl = ref<string | null>(null)
const membros = ref<MembroPerfil[]>([])
const loading = ref(true)

const grupoInitials = computed(() => {
  const name = grupo.value?.nome ?? grupo.value?.username_slug ?? ''
  if (!name) return '?'
  const parts = name.trim().split(/\s+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || '?'
})

function nomeMembro(m: MembroPerfil): string { return m.nome ?? m.username_slug ?? m.email }
function initialsMembro(m: MembroPerfil): string {
  const name = m.nome ?? m.username_slug ?? m.email
  if (!name) return '?'
  const parts = name.trim().split(/\s+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || '?'
}
function verMembro(m: MembroPerfil) {
  if (m.username_slug) router.push({ name: 'user-profile', params: { slug: m.username_slug } })
}

async function load() {
  loading.value = true
  try {
    const [gRes, logoRes, mRes] = await Promise.all([
      api.get(`/auth/grupos/${grupoId.value}`),
      api.get(`/auth/grupos/${grupoId.value}/logo`),
      api.get(`/auth/grupos/${grupoId.value}/members`),
    ])
    if (!gRes.ok) { message.error('Erro ao carregar o grupo'); return }
    grupo.value = await gRes.json()
    if (logoRes.ok) {
      const logoData = await logoRes.json().catch(() => ({}))
      logoUrl.value = logoData?.logo_url ?? null
    }
    if (mRes.ok) membros.value = await mRes.json()
  } catch {
    message.error('Erro de conexão')
  } finally {
    loading.value = false
  }
}

watch(grupoId, load)
onMounted(load)

// ── Edit mode (can_manage only; the API re-enforces via assertCanManage) ────
const editing = ref(false)
const editSaving = ref(false)
const editForm = ref({ nome: '', slug: '', bio: '' })
const editLogoFile = ref<File | null>(null)
const editLogoPreview = ref<string | null>(null)
const logoInputRef = ref<HTMLInputElement | null>(null)

function clearLogoSelection() {
  if (editLogoPreview.value) URL.revokeObjectURL(editLogoPreview.value)
  editLogoPreview.value = null
  editLogoFile.value = null
  if (logoInputRef.value) logoInputRef.value.value = ''
}
function startEdit() {
  editForm.value = {
    nome: grupo.value?.nome ?? '',
    slug: grupo.value?.username_slug ?? '',
    bio: grupo.value?.bio ?? '',
  }
  clearLogoSelection()
  editing.value = true
}
function cancelEdit() {
  editing.value = false
  clearLogoSelection()
}
function pickLogo() { logoInputRef.value?.click() }
function onLogoFileChange(e: Event) {
  const target = e.target as HTMLInputElement
  const file = target.files?.[0]
  if (!file) return
  if (file.size > 3 * 1024 * 1024) { message.error('Imagem muito grande (máximo 3MB)'); target.value = ''; return }
  if (editLogoPreview.value) URL.revokeObjectURL(editLogoPreview.value)
  editLogoFile.value = file
  editLogoPreview.value = URL.createObjectURL(file)
}

// Persist each changed field through its dedicated endpoint (nome / slug /
// bio / logo) — same routes the settings page uses, so permissions and
// validation stay in one place server-side.
async function saveEdit() {
  if (!grupo.value) return
  const nome = editForm.value.nome.trim()
  if (nome.length < 2) { message.warning('Nome deve ter ao menos 2 caracteres'); return }
  editSaving.value = true
  try {
    if (nome !== (grupo.value.nome ?? '')) {
      const r = await api.put(`/auth/grupos/${grupoId.value}/nome`, { nome })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) { message.error(d?.error ?? 'Erro ao salvar nome'); return }
    }
    const slug = editForm.value.slug.trim().toLowerCase()
    if (slug !== (grupo.value.username_slug ?? '')) {
      const r = await api.put(`/auth/grupos/${grupoId.value}`, { slug: slug || null })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) { message.error(d?.error ?? d?.details?.[0] ?? 'Erro ao salvar slug'); return }
    }
    const bio = editForm.value.bio.trim()
    if (bio !== (grupo.value.bio ?? '')) {
      const r = await api.put(`/auth/grupos/${grupoId.value}/bio`, { bio })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) { message.error(d?.error ?? 'Erro ao salvar descrição'); return }
    }
    if (editLogoFile.value) {
      const formData = new FormData()
      formData.append('file', editLogoFile.value, editLogoFile.value.name)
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
    }
    message.success('Perfil atualizado')
    editing.value = false
    clearLogoSelection()
    await load()
  } catch {
    message.error('Erro de conexão')
  } finally {
    editSaving.value = false
  }
}
</script>

<template>
  <div class="grupo-perfil">
    <n-spin v-if="loading" style="display: flex; justify-content: center; padding: 40px;" />
    <n-empty v-else-if="!grupo" description="Grupo não encontrado" style="margin-top: 30px;" />
    <template v-else>
      <!-- Header — same anatomy as the public user profile's seller header.
           Managers (creator / perfil-gerenciar grant) can flip into an inline
           edit form covering photo, name, slug and description. -->
      <div class="container">
        <template v-if="!editing">
          <div class="grupo-header">
            <n-avatar v-if="logoUrl" round :size="48" class="grupo-avatar" :src="logoUrl" object-fit="cover" />
            <n-avatar v-else round :size="48" class="grupo-avatar">{{ grupoInitials }}</n-avatar>
            <div>
              <div class="grupo-nome">{{ grupo.nome ?? '(sem nome)' }}</div>
              <div v-if="grupo.username_slug" class="grupo-handle">@{{ grupo.username_slug }}</div>
            </div>
            <n-button v-if="grupo.can_manage" size="small" tertiary class="editar-btn" @click="startEdit">
              ✎ Editar
            </n-button>
          </div>
          <p v-if="grupo.bio" class="grupo-bio">{{ grupo.bio }}</p>
        </template>

        <div v-else class="edit-card">
          <input
            ref="logoInputRef"
            type="file"
            accept="image/jpeg,image/png,image/gif,image/webp"
            style="display: none;"
            @change="onLogoFileChange"
          />
          <div class="edit-logo-row">
            <n-avatar v-if="editLogoPreview || logoUrl" round :size="64" :src="editLogoPreview || logoUrl || undefined" object-fit="cover" />
            <n-avatar v-else round :size="64">{{ grupoInitials }}</n-avatar>
            <n-button size="small" :disabled="editSaving" @click="pickLogo">Trocar foto</n-button>
          </div>
          <n-input v-model:value="editForm.nome" placeholder="Nome do grupo" :disabled="editSaving" maxlength="255" show-count />
          <n-input v-model:value="editForm.slug" placeholder="Slug (ex: feirinha-da-vila)" :disabled="editSaving" maxlength="100">
            <template #prefix>@</template>
          </n-input>
          <n-input
            v-model:value="editForm.bio"
            type="textarea"
            placeholder="Descrição do grupo"
            :disabled="editSaving"
            :autosize="{ minRows: 2, maxRows: 6 }"
            maxlength="2000"
            show-count
          />
          <n-space justify="end">
            <n-button :disabled="editSaving" @click="cancelEdit">Cancelar</n-button>
            <n-button type="primary" :loading="editSaving" :disabled="editForm.nome.trim().length < 2" @click="saveEdit">
              Salvar
            </n-button>
          </n-space>
        </div>
      </div>

      <!-- Members — same full-width cards as the logged-out Usuários directory. -->
      <div class="container">
        <n-empty v-if="membros.length === 0" description="Nenhum membro" />
        <div v-else class="membro-lista">
          <div v-for="m in membros" :key="m.id" class="membro-card" @click="verMembro(m)">
            <n-avatar v-if="m.avatar_url" round :size="80" :src="m.avatar_url" object-fit="cover" />
            <n-avatar v-else round :size="80">{{ initialsMembro(m) }}</n-avatar>
            <div class="membro-info">
              <div class="membro-nome">
                {{ nomeMembro(m) }}
                <n-tag v-if="m.is_creator" type="success" size="small" style="margin-left: 6px;">Criador</n-tag>
              </div>
              <div v-if="m.username_slug" class="membro-slug">@{{ m.username_slug }}</div>
              <p v-if="m.bio" class="membro-bio">{{ m.bio }}</p>
            </div>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped lang="sass">
$tablet: 640px
$desktop: 900px

.grupo-perfil
  padding-top: 20px

.container
  width: 100%
  max-width: 720px
  margin: 0 auto 20px
  padding: 0 14px
  box-sizing: border-box

// Header — mirrors UserProfile's .seller-header proportions.
.grupo-header
  display: flex
  align-items: center
  gap: 12px

.grupo-avatar
  flex-shrink: 0

.grupo-nome
  font-weight: 700
  font-size: 1.1rem
  color: rgba(255, 255, 255, 0.92)

.grupo-handle
  font-size: 0.85rem
  color: rgba(255, 255, 255, 0.55)

.editar-btn
  margin-left: auto

// Inline edit form (managers only).
.edit-card
  display: flex
  flex-direction: column
  gap: 12px
  background-color: rgba(255, 255, 255, 0.04)
  border-radius: 10px
  padding: 16px

.edit-logo-row
  display: flex
  align-items: center
  gap: 12px

.grupo-bio
  margin: 10px 0 0
  font-size: 0.92rem
  line-height: 1.5
  color: rgba(255, 255, 255, 0.7)
  white-space: pre-wrap

// Member cards — same look as PublicUsuarios' one-per-line cards.
.membro-lista
  display: flex
  flex-direction: column
  gap: 14px

.membro-card
  background-color: rgba(255, 255, 255, 0.04)
  border-radius: 10px
  padding: 16px
  display: flex
  align-items: center
  gap: 16px
  cursor: pointer
  :deep(.n-avatar)
    flex-shrink: 0
  &:hover .membro-nome
    text-decoration: underline

.membro-info
  display: flex
  flex-direction: column
  gap: 4px
  min-width: 0

.membro-nome
  font-weight: 600
  font-size: 1.05rem
  color: rgba(255, 255, 255, 0.9)

.membro-slug
  font-size: 0.85rem
  color: rgba(255, 255, 255, 0.5)
  overflow: hidden
  text-overflow: ellipsis
  white-space: nowrap

.membro-bio
  font-size: 0.9rem
  color: rgba(255, 255, 255, 0.6)
  margin: 4px 0 0
  display: -webkit-box
  -webkit-line-clamp: 2
  -webkit-box-orient: vertical
  overflow: hidden
</style>
