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

        <div class="container">
            <n-card class="plantas-card" size="small">
                <n-spin v-if="loading" />
                <template v-else>
                    <n-empty
                        v-if="plantas.length === 0"
                        description="Você ainda não cadastrou nenhuma planta"
                        style="margin-bottom: 16px;"
                    />
                    <n-space v-else vertical size="medium" style="margin-bottom: 16px;">
                        <n-card v-for="p in plantas" :key="p.id" size="small" :bordered="true">
                            <!-- Photo carousel (or placeholder) -->
                            <n-carousel
                                v-if="p.imagem_urls && p.imagem_urls.length > 0"
                                :show-dots="p.imagem_urls.length > 1"
                                :show-arrow="p.imagem_urls.length > 1"
                                :autoplay="false"
                                class="planta-carousel"
                            >
                                <img
                                    v-for="url in p.imagem_urls"
                                    :key="url"
                                    :src="url"
                                    :alt="p.nome ?? 'Planta'"
                                />
                            </n-carousel>
                            <div v-else class="planta-carousel planta-carousel-empty">
                                <span class="planta-emoji">🌱</span>
                            </div>

                            <!-- Title + tags -->
                            <div
                                style="margin-top: 12px; display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;"
                            >
                                <n-text strong style="font-size: 1.05rem;">{{ p.nome ?? '(sem nome)' }}</n-text>
                                <div style="display: flex; gap: 4px; flex-wrap: wrap;">
                                    <n-tag
                                        :type="p.public ? 'success' : 'default'"
                                        size="small"
                                    >
                                        {{ p.public ? '🌍 Pública' : '🔒 Privada' }}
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

                            <!-- Scientific name -->
                            <div style="margin-top: 4px;">
                                <n-text depth="3" style="font-size: 0.85rem;">
                                    <em>{{ p.especie?.nome_cientifico ?? 'Sem nome científico' }}</em>
                                </n-text>
                            </div>

                            <!-- Description -->
                            <n-text
                                v-if="p.descricao"
                                style="display: block; margin-top: 8px; font-size: 0.9rem; white-space: pre-wrap;"
                            >
                                {{ p.descricao }}
                            </n-text>

                            <!-- Action buttons -->
                            <n-space justify="end" style="margin-top: 12px; gap: 8px; flex-wrap: wrap;">
                                <n-button
                                    size="small"
                                    :type="p.public ? 'warning' : 'success'"
                                    :loading="publicSavingId === p.id"
                                    @click="togglePublic(p)"
                                >
                                    {{ p.public ? '🔒 Tornar privada' : '🌍 Tornar pública' }}
                                </n-button>
                                <n-button size="small" type="primary" @click="goToPlanta(p.id)">
                                    Editar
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

                    <!-- Foto inicial -->
                    <n-divider style="margin: 4px 0;">Foto inicial (opcional)</n-divider>
                    <input
                        ref="fileInputRef"
                        type="file"
                        accept="image/*"
                        style="display: none;"
                        @change="onFileSelected"
                    />
                    <div v-if="filePreview" style="text-align: center;">
                        <img
                            :src="filePreview"
                            alt="Pré-visualização"
                            style="max-width: 100%; max-height: 200px; border-radius: 4px;"
                        />
                        <n-space justify="center" style="margin-top: 8px;">
                            <n-button size="small" @click="clearFile" :disabled="creating">Remover foto</n-button>
                        </n-space>
                    </div>
                    <n-button
                        v-else
                        @click="triggerFilePicker"
                        :disabled="creating"
                        block
                    >
                        + Selecionar foto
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

interface PlantaListItem {
  id: string
  nome: string | null
  descricao: string | null
  imagem_url: string | null
  imagem_urls: string[]
  especie_id: string
  especie: { id: string; nome_cientifico: string | null; genero: string | null; familia: string | null } | null
  public: boolean
  denounced: boolean
  allowed: boolean
  created_at: string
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
const form        = ref({ nome: '', especie_nome_cientifico: '', descricao: '' })

// File state for the optional initial photo.
const fileInputRef = ref<HTMLInputElement | null>(null)
const file         = ref<File | null>(null)
const filePreview  = ref<string | null>(null)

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
  const f = target.files?.[0]
  if (!f) return
  if (f.size > 3 * 1024 * 1024) {
    message.error('Imagem muito grande (máximo 3MB)')
    target.value = ''
    return
  }
  if (filePreview.value) URL.revokeObjectURL(filePreview.value)
  file.value = f
  filePreview.value = URL.createObjectURL(f)
}

function clearFile() {
  if (filePreview.value) URL.revokeObjectURL(filePreview.value)
  file.value = null
  filePreview.value = null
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

async function uploadInitialImage(): Promise<string | null> {
  if (!file.value) return null
  const formData = new FormData()
  formData.append('file', file.value, file.value.name)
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
    throw new Error(uploadData?.error ?? 'Falha ao enviar imagem')
  }
  const imagemId = uploadData?.imagem?.id
  if (!imagemId) throw new Error('Resposta inesperada do servidor de imagens')
  return imagemId
}

async function handleCreate() {
  creating.value = true
  try {
    // Upload the initial image first (if selected) so we can attach it
    // atomically when creating the plant. If the upload fails, abort —
    // the user gets a clear error and can retry without an orphan plant.
    let imagemId: string | null = null
    try {
      imagemId = await uploadInitialImage()
    } catch (err) {
      message.error((err as Error).message ?? 'Erro ao enviar foto')
      return
    }

    const body: Record<string, unknown> = { nome: form.value.nome.trim() }
    const cientifico = form.value.especie_nome_cientifico.trim()
    if (cientifico) body.especie_nome_cientifico = cientifico
    if (form.value.descricao.trim()) body.descricao = form.value.descricao.trim()
    if (imagemId) body.imagem_id = imagemId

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

function goToPlanta(plantaId: string) {
  router.push({ name: 'atualizar-planta', params: { plantaId } })
}

async function togglePublic(p: PlantaListItem) {
  if (publicSavingId.value) return
  const next = !p.public
  const confirmed = await new Promise<boolean>((resolve) => {
    dialog.warning({
      title: next ? 'Tornar planta pública?' : 'Tornar planta privada?',
      content: next
        ? 'Outros usuários poderão ver suas fotos e descrições. Você pode reverter a qualquer momento.'
        : 'Outros usuários não poderão mais ver esta planta.',
      positiveText: 'Confirmar',
      negativeText: 'Cancelar',
      onPositiveClick: () => resolve(true),
      onNegativeClick: () => resolve(false),
      onClose:         () => resolve(false),
    })
  })
  if (!confirmed) return

  publicSavingId.value = p.id
  try {
    const res = await api.put(`/auth/plantas/${p.id}/public`, { public: next })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(data?.error ?? 'Erro ao alterar visibilidade')
      return
    }
    p.public = !!data.public
    message.success(next ? 'Planta agora é pública' : 'Planta agora é privada')
  } catch {
    message.error('Erro de conexão')
  } finally {
    publicSavingId.value = null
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

.planta-carousel-empty
    display: flex
    align-items: center
    justify-content: center

    .planta-emoji
        font-size: 3rem
        opacity: 0.6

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
