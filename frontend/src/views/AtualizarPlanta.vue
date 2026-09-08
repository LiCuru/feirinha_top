<template>
    <n-dialog-provider>
        <n-spin v-if="loading" />
        <template v-else-if="planta">
            <div class="container header-container">
                <BotaoDeVoltar class="back-button" @click="goBack" />
                <h1 class="titulo">{{ planta.nome ?? '(sem nome)' }}</h1>
            </div>

            <!-- ── Visibilidade (LGPD) ─────────────────────────────────────── -->
            <div class="container">
                <h2 class="subtitulo">Visibilidade</h2>
            </div>
            <div class="container">
                <n-card size="small" style="max-width: 600px;">
                    <n-space vertical size="small">
                        <n-alert :type="planta.public ? 'warning' : 'info'" :show-icon="false">
                            <template v-if="planta.public">
                                <n-text strong>🌍 Esta planta está pública.</n-text>
                                Outros usuários podem ver suas fotos e descrições.
                            </template>
                            <template v-else>
                                <n-text strong>🔒 Esta planta está privada.</n-text>
                                Apenas você pode vê-la (LGPD: privacidade por padrão).
                            </template>
                        </n-alert>
                        <n-space justify="end">
                            <n-button
                                :type="planta.public ? 'warning' : 'primary'"
                                :loading="savingPublic"
                                @click="togglePublic"
                            >
                                {{ planta.public ? 'Tornar privada' : 'Tornar pública' }}
                            </n-button>
                        </n-space>
                    </n-space>
                </n-card>
            </div>

            <!-- ── Nome ────────────────────────────────────────────────────── -->
            <div class="container">
                <h2 class="subtitulo">Nome popular</h2>
            </div>
            <div class="container">
                <n-card size="small" style="max-width: 600px;">
                    <n-space vertical size="small">
                        <n-input
                            v-model:value="nomeInput"
                            placeholder="Nome popular da planta"
                            :disabled="savingNome"
                            maxlength="255"
                            show-count
                        />
                        <n-text depth="3" style="font-size: 0.85rem;">
                            <em>{{ planta.especie?.nome_cientifico ?? 'Espécie sem nome científico' }}</em>
                        </n-text>
                        <n-space justify="end">
                            <n-button
                                type="primary"
                                :loading="savingNome"
                                :disabled="!nomeChanged"
                                @click="saveNome"
                            >
                                Salvar nome
                            </n-button>
                        </n-space>
                    </n-space>
                </n-card>
            </div>

            <!-- ── Nome científico ─────────────────────────────────────────── -->
            <div class="container">
                <h2 class="subtitulo">Nome científico</h2>
            </div>
            <div class="container">
                <n-card size="small" style="max-width: 600px;">
                    <n-space vertical size="small">
                        <n-input
                            v-model:value="cientificoInput"
                            placeholder="Nome científico (opcional, ex: Solanum lycopersicum)"
                            :disabled="savingCientifico"
                            maxlength="255"
                            show-count
                        />
                        <n-text depth="3" style="font-size: 0.75rem;">
                            Não sabe o nome científico? Tudo bem, pode deixar em branco.
                        </n-text>
                        <n-space justify="end">
                            <n-button
                                type="primary"
                                :loading="savingCientifico"
                                :disabled="!cientificoChanged"
                                @click="saveCientifico"
                            >
                                Salvar nome científico
                            </n-button>
                        </n-space>
                    </n-space>
                </n-card>
            </div>

            <!-- ── Descrição ───────────────────────────────────────────────── -->
            <div class="container">
                <h2 class="subtitulo">Descrição</h2>
            </div>
            <div class="container">
                <n-card size="small" style="max-width: 600px;">
                    <n-space vertical size="small">
                        <n-input
                            v-model:value="descricaoInput"
                            type="textarea"
                            placeholder="Descreva sua planta (opcional)"
                            :disabled="savingDescricao"
                            :autosize="{ minRows: 3, maxRows: 8 }"
                            maxlength="5000"
                            show-count
                        />
                        <n-space justify="end">
                            <n-button
                                type="primary"
                                :loading="savingDescricao"
                                :disabled="descricaoInput.trim() === (planta.descricao ?? '').trim()"
                                @click="saveDescricao"
                            >
                                Salvar descrição
                            </n-button>
                        </n-space>
                    </n-space>
                </n-card>
            </div>

            <!-- ── Imagens ─────────────────────────────────────────────────── -->
            <div class="container">
                <h2 class="subtitulo">Fotos</h2>
            </div>
            <div class="container">
                <n-card size="small" style="max-width: 600px;">
                    <n-spin v-if="imagensLoading" />
                    <template v-else>
                        <n-empty
                            v-if="imagens.length === 0"
                            description="Nenhuma foto enviada"
                            style="margin-bottom: 12px;"
                        />
                        <n-space v-else vertical size="small" style="margin-bottom: 12px;">
                            <n-card v-for="img in imagens" :key="img.id" size="small" :bordered="true">
                                <n-space align="center" style="gap: 12px;">
                                    <img
                                        :src="img.imagem.imagem_url"
                                        alt=""
                                        style="width: 80px; height: 80px; object-fit: cover; border-radius: 4px;"
                                    />
                                    <div style="flex: 1;">
                                        <n-tag v-if="img.principal" type="success" size="small">Principal</n-tag>
                                    </div>
                                    <n-space>
                                        <n-button
                                            v-if="!img.principal"
                                            size="small"
                                            @click="setPrincipal(img.id)"
                                        >
                                            Marcar como principal
                                        </n-button>
                                        <n-button
                                            size="small"
                                            type="error"
                                            @click="removeImage(img.id)"
                                        >
                                            Remover
                                        </n-button>
                                    </n-space>
                                </n-space>
                            </n-card>
                        </n-space>

                        <n-divider style="margin: 12px 0;">Adicionar foto</n-divider>
                        <input
                            ref="fileInputRef"
                            type="file"
                            accept="image/*"
                            style="display: none;"
                            @change="onFileSelected"
                        />
                        <n-space justify="center">
                            <n-button
                                :loading="uploading"
                                :disabled="uploading"
                                @click="triggerFilePicker"
                            >
                                + Enviar foto
                            </n-button>
                        </n-space>
                    </template>
                </n-card>
            </div>

            <!-- ── Plantios ────────────────────────────────────────────────── -->
            <div class="container">
                <h2 class="subtitulo">Plantios</h2>
            </div>
            <div class="container">
                <n-card size="small" style="max-width: 600px;">
                    <n-spin v-if="plantiosLoading" />
                    <template v-else>
                        <n-empty
                            v-if="plantios.length === 0"
                            description="Nenhum plantio cadastrado"
                            style="margin-bottom: 12px;"
                        />
                        <n-space v-else vertical size="small" style="margin-bottom: 12px;">
                            <n-card v-for="pl in plantios" :key="pl.id" size="small" :bordered="true">
                                <n-space align="center" style="flex-wrap: wrap; gap: 12px;">
                                    <div class="plantio-thumb">
                                        <img v-if="pl.imagem_url" :src="pl.imagem_url" alt="" />
                                        <div v-else class="plantio-thumb-placeholder">🌱</div>
                                    </div>
                                    <div style="flex: 1; min-width: 160px;">
                                        <n-text strong>
                                            {{ pl.data
                                                ? new Date(pl.data).toLocaleDateString('pt-BR', { dateStyle: 'medium', timeZone: 'UTC' })
                                                : 'Data não informada' }}
                                        </n-text>
                                        <n-tag
                                            :type="pl.public ? 'success' : 'default'"
                                            size="small"
                                            style="margin-left: 8px;"
                                        >
                                            {{ pl.public ? '🌍 Público' : '🔒 Privado' }}
                                        </n-tag>
                                        <n-text
                                            v-if="pl.descricao"
                                            style="display: block; margin-top: 4px; font-size: 0.85rem; white-space: pre-wrap;"
                                        >
                                            {{ pl.descricao }}
                                        </n-text>
                                    </div>
                                    <n-space>
                                        <n-button
                                            size="small"
                                            :type="pl.public ? 'warning' : 'primary'"
                                            :loading="plantioPublicSavingId === pl.id"
                                            @click="togglePlantioPublic(pl)"
                                        >
                                            {{ pl.public ? 'Tornar privado' : 'Tornar público' }}
                                        </n-button>
                                        <n-button
                                            size="small"
                                            type="error"
                                            :loading="plantioDeletingId === pl.id"
                                            @click="confirmDeletePlantio(pl.id)"
                                        >
                                            Excluir
                                        </n-button>
                                    </n-space>
                                </n-space>
                            </n-card>
                        </n-space>

                        <n-divider style="margin: 12px 0;">Cadastrar plantio</n-divider>
                        <n-button type="primary" block @click="openPlantioModal">
                            + Cadastrar plantio
                        </n-button>
                    </template>
                </n-card>
            </div>

            <!-- Plantio create modal -->
            <n-modal v-model:show="showPlantioModal" :mask-closable="!plantioCreating">
                <n-card style="width: 480px" title="Cadastrar plantio" :bordered="false" size="huge" role="dialog" aria-modal="true">
                    <n-space vertical size="medium">
                        <n-text depth="3" style="font-size: 0.85rem;">
                            Data do plantio (opcional)
                        </n-text>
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
                            placeholder="Descrição do plantio (opcional)"
                            :disabled="plantioCreating"
                            :autosize="{ minRows: 3, maxRows: 6 }"
                            maxlength="5000"
                            show-count
                        />

                        <!-- Photos -->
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
                            <div v-for="(_f, i) in plantioFiles" :key="i" class="multi-photo-thumb">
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
                                Cadastrar
                            </n-button>
                        </n-space>
                    </n-space>
                </n-card>
            </n-modal>

            <!-- ── Excluir ─────────────────────────────────────────────────── -->
            <div class="container">
                <h2 class="subtitulo">Zona de perigo</h2>
            </div>
            <div class="container">
                <n-card size="small" style="max-width: 600px;">
                    <n-space justify="end">
                        <n-button type="error" :loading="deleting" @click="confirmDelete">
                            Excluir planta
                        </n-button>
                    </n-space>
                </n-card>
            </div>
        </template>
    </n-dialog-provider>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useBackButtonClose } from '../utils/backButtonClose'
import { useRoute, useRouter } from 'vue-router'
import { useDialog, useMessage } from 'naive-ui'
import { api, getDeviceInfo } from '../utils/api'
import { useAuthStore } from '../stores/AuthStore'
import ENDERECO_DE_REDE_DA_API from '../environment/environment'
import BotaoDeVoltar from '../components/BotaoDeVoltar.vue'

interface Planta {
  id: string
  nome: string | null
  descricao: string | null
  especie_id: string
  especie: { id: string; nome_cientifico: string | null } | null
  public: boolean
  denounced: boolean
  is_owner: boolean
  created_by: string
  created_at: string
}

interface PlantaImagem {
  id: string
  principal: boolean
  created_at: string
  imagem: { id: string; imagem_url: string }
}

const route     = useRoute()
const router    = useRouter()
const message   = useMessage()
const dialog    = useDialog()
const authStore = useAuthStore()

const plantaId = computed(() => String(route.params.plantaId))

const planta            = ref<Planta | null>(null)
const loading           = ref(true)

const nomeInput         = ref('')
const savingNome        = ref(false)
const cientificoInput   = ref('')
const savingCientifico  = ref(false)
const descricaoInput    = ref('')
const savingDescricao   = ref(false)
const savingPublic      = ref(false)
const deleting          = ref(false)

const imagens           = ref<PlantaImagem[]>([])
const imagensLoading    = ref(true)
const uploading         = ref(false)
const fileInputRef      = ref<HTMLInputElement | null>(null)

const nomeChanged = computed(() => {
  const v = nomeInput.value.trim()
  return v.length >= 2 && v !== (planta.value?.nome ?? '').trim()
})

const cientificoChanged = computed(() => {
  const v = cientificoInput.value.trim()
  return v !== (planta.value?.especie?.nome_cientifico ?? '').trim()
})

async function loadPlanta() {
  loading.value = true
  try {
    const res = await api.get(`/auth/plantas/${plantaId.value}`)
    if (!res.ok) {
      message.error('Erro ao carregar planta')
      router.push({ name: 'plantas' })
      return
    }
    planta.value = await res.json()
    nomeInput.value       = planta.value?.nome ?? ''
    cientificoInput.value = planta.value?.especie?.nome_cientifico ?? ''
    descricaoInput.value  = planta.value?.descricao ?? ''
  } catch {
    message.error('Erro de conexão')
  } finally {
    loading.value = false
  }
}

async function loadImagens() {
  imagensLoading.value = true
  try {
    const res = await api.get(`/auth/plantas/${plantaId.value}/imagens`)
    if (res.ok) imagens.value = await res.json()
  } catch {
    /* silent */
  } finally {
    imagensLoading.value = false
  }
}

async function saveNome() {
  if (!nomeChanged.value) return
  savingNome.value = true
  try {
    const res = await api.put(`/auth/plantas/${plantaId.value}/nome`, { nome: nomeInput.value.trim() })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(data?.error ?? 'Erro ao salvar nome')
      return
    }
    if (planta.value) planta.value.nome = data.nome
    message.success('Nome atualizado')
  } catch {
    message.error('Erro de conexão')
  } finally {
    savingNome.value = false
  }
}

async function saveCientifico() {
  if (!cientificoChanged.value) return
  savingCientifico.value = true
  try {
    const res = await api.put(`/auth/plantas/${plantaId.value}/especie`, {
      especie_nome_cientifico: cientificoInput.value.trim(),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(data?.error ?? 'Erro ao salvar nome científico')
      return
    }
    if (planta.value) {
      planta.value.especie = {
        id: data.especie_id,
        nome_cientifico: data.nome_cientifico,
      }
    }
    cientificoInput.value = data.nome_cientifico ?? ''
    message.success('Nome científico atualizado')
  } catch {
    message.error('Erro de conexão')
  } finally {
    savingCientifico.value = false
  }
}

async function saveDescricao() {
  savingDescricao.value = true
  try {
    const res = await api.put(`/auth/plantas/${plantaId.value}/descricao`, { descricao: descricaoInput.value.trim() })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(data?.error ?? 'Erro ao salvar descrição')
      return
    }
    if (planta.value) planta.value.descricao = data.descricao
    message.success('Descrição atualizada')
  } catch {
    message.error('Erro de conexão')
  } finally {
    savingDescricao.value = false
  }
}

async function togglePublic() {
  if (!planta.value) return
  const next = !planta.value.public
  const confirmAction = () =>
    new Promise<boolean>((resolve) => {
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

  if (!(await confirmAction())) return

  savingPublic.value = true
  try {
    const res = await api.put(`/auth/plantas/${plantaId.value}/public`, { public: next })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(data?.error ?? 'Erro ao alterar visibilidade')
      return
    }
    if (planta.value) planta.value.public = !!data.public
    message.success(next ? 'Planta agora é pública' : 'Planta agora é privada')
  } catch {
    message.error('Erro de conexão')
  } finally {
    savingPublic.value = false
  }
}

function triggerFilePicker() {
  fileInputRef.value?.click()
}

async function onFileSelected(e: Event) {
  const target = e.target as HTMLInputElement
  const file = target.files?.[0]
  if (!file) return
  if (file.size > 10 * 1024 * 1024) {
    message.error('Imagem muito grande (máximo 10MB)')
    target.value = ''
    return
  }

  uploading.value = true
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
    if (!uploadRes.ok) {
      message.error(uploadData?.error ?? 'Falha ao enviar imagem')
      return
    }
    const imagemId = uploadData?.imagem?.id
    if (!imagemId) {
      message.error('Resposta inesperada do servidor de imagens')
      return
    }
    const linkRes = await api.post(`/auth/plantas/${plantaId.value}/imagens`, { imagem_id: imagemId })
    const linkData = await linkRes.json().catch(() => ({}))
    if (!linkRes.ok) {
      message.error(linkData?.error ?? 'Falha ao vincular imagem')
      return
    }
    await loadImagens()
    message.success('Foto adicionada')
  } catch {
    message.error('Erro de conexão')
  } finally {
    uploading.value = false
    target.value = ''
  }
}

async function setPrincipal(plantaImagemId: string) {
  try {
    const res = await api.put(`/auth/plantas/${plantaId.value}/imagens/${plantaImagemId}/principal`)
    if (!res.ok) {
      message.error('Erro ao definir foto principal')
      return
    }
    await loadImagens()
    message.success('Foto principal definida')
  } catch {
    message.error('Erro de conexão')
  }
}

async function removeImage(plantaImagemId: string) {
  const confirmAction = () =>
    new Promise<boolean>((resolve) => {
      dialog.warning({
        title: 'Remover foto?',
        content: 'Esta ação não pode ser desfeita.',
        positiveText: 'Remover',
        negativeText: 'Cancelar',
        onPositiveClick: () => resolve(true),
        onNegativeClick: () => resolve(false),
        onClose:         () => resolve(false),
      })
    })
  if (!(await confirmAction())) return

  try {
    const res = await api.delete(`/auth/plantas/${plantaId.value}/imagens/${plantaImagemId}`)
    if (!res.ok) {
      message.error('Erro ao remover foto')
      return
    }
    await loadImagens()
    message.success('Foto removida')
  } catch {
    message.error('Erro de conexão')
  }
}

async function confirmDelete() {
  const confirmAction = () =>
    new Promise<boolean>((resolve) => {
      dialog.error({
        title: 'Excluir planta?',
        content: `Excluir "${planta.value?.nome ?? 'esta planta'}" removerá toda a informação associada (nomes, descrições, fotos). Esta ação não pode ser desfeita.`,
        positiveText: 'Excluir definitivamente',
        negativeText: 'Cancelar',
        onPositiveClick: () => resolve(true),
        onNegativeClick: () => resolve(false),
        onClose:         () => resolve(false),
      })
    })
  if (!(await confirmAction())) return

  deleting.value = true
  try {
    const res = await api.delete(`/auth/plantas/${plantaId.value}`)
    if (!res.ok) {
      message.error('Erro ao excluir planta')
      return
    }
    message.success('Planta excluída')
    router.push({ name: 'plantas' })
  } catch {
    message.error('Erro de conexão')
  } finally {
    deleting.value = false
  }
}

function goBack() {
  router.push({ name: 'plantas' })
}

// ── Plantios (Stage 2) ──────────────────────────────────────────────────────
// Plantios are `atividade` rows of tipo 'plantio' hanging off this planta
// (GET /auth/plantas/:id/atividades?tipo=plantio). The other tipos (colheita,
// fabricação) are managed from Minha produção.
interface PlantioListItem {
  id: string
  tipo?: 'plantio'
  data: string | null
  descricao: string | null
  public: boolean
  denounced: boolean
  imagem_url: string | null
  created_at: string
}

const plantios               = ref<PlantioListItem[]>([])
const plantiosLoading        = ref(true)
const plantioPublicSavingId  = ref<string | null>(null)
const plantioDeletingId      = ref<string | null>(null)

const showPlantioModal       = ref(false)
const plantioCreating        = ref(false)
const plantioForm            = ref<{ data: number | null; descricao: string }>({ data: null, descricao: '' })
const plantioFileInputRef    = ref<HTMLInputElement | null>(null)
const plantioFiles           = ref<File[]>([])
const plantioFilePreviews    = ref<string[]>([])

async function loadPlantios() {
  plantiosLoading.value = true
  try {
    const res = await api.get(`/auth/plantas/${plantaId.value}/atividades?tipo=plantio`)
    if (res.ok) plantios.value = await res.json()
  } catch {
    /* silent */
  } finally {
    plantiosLoading.value = false
  }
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
    if (!f) continue
    if (f.size > 10 * 1024 * 1024) {
      message.warning(`"${f.name}" foi ignorada (máximo 10MB)`)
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

function openPlantioModal() {
  plantioForm.value = { data: null, descricao: '' }
  clearPlantioFile()
  showPlantioModal.value = true
}

function cancelPlantioCreate() {
  showPlantioModal.value = false
  plantioForm.value = { data: null, descricao: '' }
  clearPlantioFile()
}

async function uploadOnePlantioFile(f: File): Promise<string> {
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
  if (!uploadRes.ok) throw new Error(uploadData?.error ?? `Falha ao enviar "${f.name}"`)
  const imagemId = uploadData?.imagem?.id
  if (!imagemId) throw new Error('Resposta inesperada do servidor de imagens')
  return imagemId
}

async function uploadPlantioImages(): Promise<string[]> {
  const ids: string[] = []
  for (const f of plantioFiles.value) {
    ids.push(await uploadOnePlantioFile(f))
  }
  return ids
}

async function handleCreatePlantio() {
  plantioCreating.value = true
  try {
    let imagemIds: string[] = []
    try {
      imagemIds = await uploadPlantioImages()
    } catch (err) {
      message.error((err as Error).message ?? 'Erro ao enviar fotos')
      return
    }

    const body: Record<string, unknown> = { tipo: 'plantio', planta_ou_semente_id: plantaId.value }
    if (plantioForm.value.data) {
      // n-date-picker yields an epoch at local midnight — build YYYY-MM-DD from
      // LOCAL components; toISOString() (UTC) can shift the calendar day.
      const d = new Date(plantioForm.value.data)
      body.data = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    }
    if (plantioForm.value.descricao.trim()) body.descricao = plantioForm.value.descricao.trim()
    if (imagemIds.length > 0) body.imagem_ids = imagemIds

    const res = await api.post('/auth/atividades', body)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(data?.error ?? data?.details?.[0] ?? 'Erro ao cadastrar plantio')
      return
    }
    message.success('Plantio cadastrado!')
    cancelPlantioCreate()
    await loadPlantios()
  } catch {
    message.error('Erro de conexão')
  } finally {
    plantioCreating.value = false
  }
}

async function togglePlantioPublic(p: PlantioListItem) {
  const next = !p.public
  const confirmAction = () =>
    new Promise<boolean>((resolve) => {
      dialog.warning({
        title: next ? 'Tornar plantio público?' : 'Tornar plantio privado?',
        content: next
          ? 'Outros usuários poderão ver este plantio. Você pode reverter a qualquer momento.'
          : 'Outros usuários não poderão mais ver este plantio.',
        positiveText: 'Confirmar',
        negativeText: 'Cancelar',
        onPositiveClick: () => resolve(true),
        onNegativeClick: () => resolve(false),
        onClose:         () => resolve(false),
      })
    })
  if (!(await confirmAction())) return

  plantioPublicSavingId.value = p.id
  try {
    const res = await api.put(`/auth/atividades/${p.id}/public`, { public: next })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(data?.error ?? 'Erro ao alterar visibilidade')
      return
    }
    p.public = !!data.public
    message.success(next ? 'Plantio agora é público' : 'Plantio agora é privado')
  } catch {
    message.error('Erro de conexão')
  } finally {
    plantioPublicSavingId.value = null
  }
}

async function confirmDeletePlantio(plantioId: string) {
  const confirmAction = () =>
    new Promise<boolean>((resolve) => {
      dialog.error({
        title: 'Excluir plantio?',
        content: 'Esta ação não pode ser desfeita.',
        positiveText: 'Excluir',
        negativeText: 'Cancelar',
        onPositiveClick: () => resolve(true),
        onNegativeClick: () => resolve(false),
        onClose:         () => resolve(false),
      })
    })
  if (!(await confirmAction())) return

  plantioDeletingId.value = plantioId
  try {
    const res = await api.delete(`/auth/atividades/${plantioId}`)
    if (!res.ok) {
      message.error('Erro ao excluir plantio')
      return
    }
    message.success('Plantio excluído')
    await loadPlantios()
  } catch {
    message.error('Erro de conexão')
  } finally {
    plantioDeletingId.value = null
  }
}

onMounted(async () => {
  await loadPlanta()
  await loadImagens()
  await loadPlantios()
})

// Phone/browser Back closes these modals instead of navigating away.
useBackButtonClose(showPlantioModal)
</script>

<style scoped lang="sass">
$tablet: 640px
$desktop: 900px

h1.titulo
    color: white
    text-align: center
    font-weight: bold
    font-size: 1.3rem
    margin-top: 2.5rem

.header-container
    position: relative

    .back-button
        position: absolute
        left: 0
        top: 50%
        transform: translateY(-25%)
        z-index: 1

h2.subtitulo
    color: white
    text-align: center
    font-weight: bold
    font-size: 1rem
    margin-top: 1.5rem
    margin-bottom: 0.5rem

.container
    display: flex
    justify-content: center

@media (max-width: $tablet)
    .container
        width: 100vw
        margin-bottom: 1rem

@media (min-width: $tablet)
    .container
        width: 90vw
        margin: auto
        margin-bottom: 1rem

@media (min-width: $desktop)
    .container
        width: 50vw
        margin: auto
        margin-bottom: 1rem

.plantio-thumb
    width: 56px
    height: 56px
    border-radius: 6px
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

.plantio-thumb-placeholder
    font-size: 1.4rem
    line-height: 1
    opacity: 0.6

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
</style>
