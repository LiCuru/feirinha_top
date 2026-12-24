<template>
  <div class="section">
    <!-- ── Publish form ── -->
    <n-card :title="`Publicar nova versão de ${docLabel}`" size="small" class="card">
      <n-alert v-if="publishError" type="error" :title="publishError" style="margin-bottom: 12px;" />
      <n-input
        v-model:value="newText"
        type="textarea"
        :placeholder="`Texto completo da nova versão de ${docLabel.toLowerCase()}…`"
        :autosize="{ minRows: 8, maxRows: 18 }"
        show-count
      />
      <p class="help">
        Ao publicar, a versão atual é revogada e TODAS as pessoas, inclusive você, precisam aceitar a nova
        antes de seguir. Você será levada ao aceite logo depois de publicar.
        <span :class="{ 'help-curto': newText.trim().length < DOC_MIN_CHARS }" data-test="doc-min">
          Mínimo {{ DOC_MIN_CHARS }} caracteres ({{ newText.trim().length }}).
        </span>
      </p>
      <!-- Campos entre colchetes que a responsável precisa preencher (nome,
           e-mail, foro). Publicar com eles no texto seria publicar um modelo. -->
      <n-alert v-if="pendentes.length" type="warning" :show-icon="false" style="margin-top: 8px;" data-test="doc-placeholders">
        Preencha antes de publicar: {{ pendentes.join(', ') }}
      </n-alert>
      <n-space justify="space-between" style="margin-top: 12px; flex-wrap: wrap;">
        <n-button
          v-if="draftText"
          type="info"
          ghost
          :disabled="publishing"
          data-test="carregar-redigido"
          @click="carregarRedigido"
        >
          Carregar texto redigido ({{ draftDate }})
        </n-button>
        <span v-else />
        <n-space>
          <n-button @click="newText = ''" :disabled="!newText.trim() || publishing">
            Limpar
          </n-button>
          <ConfirmarAntes titulo="Publicar esta versão?" @positive-click="handlePublish">
            <template #trigger>
              <n-button
                type="primary"
                :loading="publishing"
                :disabled="!newText.trim() || newText.trim().length < DOC_MIN_CHARS || pendentes.length > 0"
              >
                Publicar
              </n-button>
            </template>
            Tem certeza? A versão atual será revogada e a nova exigirá novo aceite de
            todas as pessoas na próxima ação delas, inclusive de você, agora.
          </ConfirmarAntes>
        </n-space>
      </n-space>
    </n-card>

    <!-- ── History ── -->
    <n-card :title="`Histórico de ${docLabel}`" size="small" class="card">
      <div class="toolbar">
        <n-button :loading="loading" @click="fetchHistory()" type="primary" ghost size="small">
          Atualizar
        </n-button>
        <n-text depth="3" v-if="history.length > 0">
          {{ history.length }} versão(ões) registrada(s)
        </n-text>
      </div>

      <n-alert v-if="error" type="error" :title="error" style="margin-bottom: 12px;" />

      <n-spin :show="loading">
        <n-empty v-if="!loading && history.length === 0" description="Nenhuma versão publicada ainda." />

        <div v-else class="history-list">
          <n-card
            v-for="(item, idx) in history"
            :key="item.id"
            size="small"
            class="version-card"
            :class="{ 'version-current': idx === 0 && !item.revoked }"
          >
            <template #header>
              <div class="version-header">
                <n-tag :type="versionTagType(item, idx)" size="small">
                  {{ versionStatus(item, idx) }}
                </n-tag>
                <n-text strong>Versão {{ history.length - idx }}</n-text>
              </div>
            </template>

            <n-descriptions :column="1" size="small" label-placement="left" bordered>
              <n-descriptions-item label="Criada em">
                {{ formatDate(item.created_at) }}
              </n-descriptions-item>
              <n-descriptions-item label="Criada por">
                {{ formatUser(item.creator) }}
              </n-descriptions-item>
              <n-descriptions-item v-if="item.revoked" label="Revogada em">
                {{ formatDate(item.revoked_at) }}
              </n-descriptions-item>
              <n-descriptions-item v-if="item.revoked" label="Revogada por">
                {{ formatUser(item.revoker) }}
              </n-descriptions-item>
              <n-descriptions-item v-if="item.data_limite" label="Validade até">
                {{ formatDate(item.data_limite) }}
                <n-text v-if="dataLimiteExpired(item.data_limite)" depth="3" style="margin-left: 8px;">
                  (expirada)
                </n-text>
              </n-descriptions-item>
            </n-descriptions>

            <n-collapse style="margin-top: 12px;">
              <n-collapse-item title="Ver texto" :name="item.id">
                <n-scrollbar style="max-height: 320px;">
                  <pre class="doc-text">{{ item.text }}</pre>
                </n-scrollbar>
              </n-collapse-item>
            </n-collapse>
          </n-card>
        </div>
      </n-spin>
    </n-card>
  </div>
</template>

<script setup lang="ts">
import ConfirmarAntes from '../ConfirmarAntes.vue'
import { ref, computed, onMounted } from 'vue'
import { useMessage } from 'naive-ui'
import { useRoute } from 'vue-router'
import { api } from '../../utils/api'
import { abrirComGuardado, buscarEGuardar, type Buscar } from '../../utils/leituraGuardada'
import { placeholdersPendentes } from '../../legal'

interface UserRef {
  id: string
  email: string
  nome: string | null
}

interface DocVersion {
  id: string
  text: string
  created_at: string
  data_limite: string | null
  revoked: boolean
  revoked_at: string | null
  creator: UserRef | null
  revoker: UserRef | null
}

const props = defineProps<{
  docLabel: string
  publishEndpoint: string
  historyEndpoint: string
  /** Texto redigido (frontend/src/legal/*.txt) que o botão carrega no editor. */
  draftText?: string
  draftDate?: string
}>()

const message = useMessage()
const route = useRoute()

const history = ref<DocVersion[]>([])
const loading = ref(false)
const error = ref<string | null>(null)

/** Mesmo mínimo do backend (termsService.DOC_MIN_CHARS): um documento real tem parágrafos. */
const DOC_MIN_CHARS = 200
const newText = ref('')
const publishing = ref(false)
const publishError = ref<string | null>(null)
const pendentes = computed(() => placeholdersPendentes(newText.value))

function carregarRedigido() {
  if (!props.draftText) return
  newText.value = props.draftText
  publishError.value = null
  message.info(`Texto carregado. Preencha os campos entre colchetes e publique.`)
}

async function fetchHistory(silencioso = false, buscar: Buscar = buscarEGuardar) {
  if (!silencioso) loading.value = true
  error.value = null
  try {
    const res = await buscar(props.historyEndpoint)
    if (!res.ok) {
      const data = await res.json().catch(() => ({}))
      error.value = data?.error ?? 'Erro ao carregar histórico'
      return
    }
    history.value = await res.json()
  } catch {
    error.value = 'Erro de conexão'
  } finally {
    loading.value = false
  }
}

async function handlePublish() {
  if (!newText.value.trim()) return
  if (newText.value.trim().length < DOC_MIN_CHARS) {
    publishError.value = `Texto muito curto (mínimo ${DOC_MIN_CHARS} caracteres)`
    return
  }
  if (pendentes.value.length) {
    publishError.value = `Preencha antes de publicar: ${pendentes.value.join(', ')}`
    return
  }
  publishing.value = true
  publishError.value = null
  try {
    const res = await api.post(props.publishEndpoint, { text: newText.value.trim() })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      publishError.value = data?.error ?? `Erro ao publicar ${props.docLabel}`
      return
    }
    message.success(`${props.docLabel} publicada com sucesso`)
    newText.value = ''
    // Publicar deixa TODO MUNDO pendente, inclusive quem publicou. Recarrega o
    // navegador direto no portão de aceite; depois do aceite a tela de Termos
    // volta para cá (para publicar o outro documento).
    window.location.assign(`/termos?redirect=${encodeURIComponent(route.fullPath)}`)
  } catch {
    publishError.value = 'Erro de conexão'
  } finally {
    publishing.value = false
  }
}

function formatDate(value: string | null): string {
  if (!value) return '—'
  try {
    return new Date(value).toLocaleString('pt-BR')
  } catch {
    return value
  }
}

function formatUser(u: UserRef | null): string {
  if (!u) return '—'
  if (u.nome) return `${u.nome} (${u.email})`
  return u.email
}

function dataLimiteExpired(value: string | null): boolean {
  if (!value) return false
  return new Date(value).getTime() < Date.now()
}

function versionStatus(item: DocVersion, idx: number): string {
  if (idx === 0 && !item.revoked) return 'Atual'
  if (item.revoked && item.data_limite && !dataLimiteExpired(item.data_limite)) {
    return 'Em tolerância'
  }
  if (item.revoked) return 'Revogada'
  return 'Antiga'
}

function versionTagType(item: DocVersion, idx: number): 'success' | 'warning' | 'default' | 'error' {
  if (idx === 0 && !item.revoked) return 'success'
  if (item.revoked && item.data_limite && !dataLimiteExpired(item.data_limite)) return 'warning'
  if (item.revoked) return 'error'
  return 'default'
}

// 2026-12-18: abre com o histórico guardado e confere em silêncio (leituraGuardada.ts).
onMounted(() => abrirComGuardado([props.historyEndpoint], fetchHistory))
</script>

<style scoped>
.section {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}
.card {
  background: rgba(255, 255, 255, 0.02);
}
.help {
  font-size: 0.85rem;
  color: rgba(255, 255, 255, 0.55);
  margin: 8px 0 0 0;
}
.toolbar {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 12px;
}
.history-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.version-card {
  border-left: 3px solid rgba(255, 255, 255, 0.1);
}
.version-current {
  border-left-color: #18a058;
}
.version-header {
  display: flex;
  align-items: center;
  gap: 10px;
}
.doc-text {
  white-space: pre-wrap;
  font-size: 0.85rem;
  line-height: 1.55;
  font-family: inherit;
  margin: 0;
  padding: 8px 0;
}
.help-curto { color: #d9534f; }
</style>
