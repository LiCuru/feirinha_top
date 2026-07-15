<template>
  <!--
    Chat modal for a single thread (order-scoped or a direct "Falar com o
    vendedor" thread). ChatStore is the single source of truth so the realtime
    handlers update visible messages in place. Header actions let a user block
    or report the other participant; each own message can be deleted within
    15 minutes of sending.
  -->
  <n-modal
    :show="show"
    @update:show="$emit('update:show', $event)"
    preset="card"
    style="width: 92vw; max-width: 520px;"
    :title="title"
    :close-on-esc="true"
    :mask-closable="true"
  >
    <template #header-extra>
      <n-dropdown
        v-if="outroId"
        trigger="click"
        :options="acoesOptions"
        @select="onAcaoSelect"
      >
        <n-button text title="Ações">
          <template #icon>
            <n-icon :size="20"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12,16A2,2 0 0,1 14,18A2,2 0 0,1 12,20A2,2 0 0,1 10,18A2,2 0 0,1 12,16M12,10A2,2 0 0,1 14,12A2,2 0 0,1 12,14A2,2 0 0,1 10,12A2,2 0 0,1 12,10M12,4A2,2 0 0,1 14,6A2,2 0 0,1 12,8A2,2 0 0,1 10,6A2,2 0 0,1 12,4Z"/></svg></n-icon>
          </template>
        </n-button>
      </n-dropdown>
    </template>

    <div v-if="chatStore.loadingMensagens" class="muted">Carregando…</div>
    <div v-else class="thread" ref="threadEl">
      <div v-if="chatStore.currentMensagens.length === 0" class="muted">
        Nenhuma mensagem ainda. Diga algo!
      </div>
      <div v-else class="msg-list">
        <div
          v-for="m in chatStore.currentMensagens"
          :key="m.id"
          class="msg"
          :class="{ mine: isMine(m), removed: m.deleted }"
        >
          <div v-if="m.deleted" class="msg-corpo msg-removida">🚫 mensagem removida</div>
          <div v-else class="msg-corpo">{{ m.corpo }}</div>
          <div class="msg-meta">
            <span>{{ formatRelativeTime(m.created_at) }}</span>
            <n-button
              v-if="canDelete(m)"
              text
              size="tiny"
              class="msg-action"
              title="Apagar mensagem (até 15 min)"
              @click="apagar(m)"
            >Apagar</n-button>
            <n-button
              v-else-if="!m.deleted && !isMine(m)"
              text
              size="tiny"
              class="msg-action"
              title="Denunciar esta mensagem"
              @click="abrirDenuncia(m.id)"
            >Denunciar</n-button>
          </div>
        </div>
      </div>
    </div>

    <template #footer>
      <div class="composer">
        <n-input
          v-model:value="rascunho"
          type="textarea"
          :autosize="{ minRows: 1, maxRows: 4 }"
          placeholder="Digite uma mensagem…"
          :disabled="chatStore.sending"
          @keydown="onKey"
        />
        <n-button type="primary" :loading="chatStore.sending" :disabled="!rascunho.trim()" @click="enviar">
          Enviar
        </n-button>
      </div>
    </template>

    <!-- Report sub-modal -->
    <n-modal v-model:show="showDenuncia" preset="card" style="width: 92vw; max-width: 420px;" title="Denunciar usuário">
      <n-space vertical size="medium">
        <n-select v-model:value="denMotivo" :options="motivoOptions" placeholder="Motivo" />
        <n-input
          v-model:value="denDetalhe"
          type="textarea"
          :autosize="{ minRows: 2, maxRows: 5 }"
          placeholder="Detalhes (opcional)"
          maxlength="2000"
          show-count
        />
        <n-text v-if="denMensagemId" depth="3" style="font-size: 0.8rem;">
          A mensagem selecionada será anexada à denúncia.
        </n-text>
        <n-space justify="end">
          <n-button :disabled="enviandoDenuncia" @click="showDenuncia = false">Cancelar</n-button>
          <n-button type="error" :loading="enviandoDenuncia" :disabled="!denMotivo" @click="enviarDenuncia">
            Enviar denúncia
          </n-button>
        </n-space>
      </n-space>
    </n-modal>
  </n-modal>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useBackButtonClose } from '../utils/backButtonClose'
import { useMessage, useDialog } from 'naive-ui'
import { useChatStore, type Mensagem } from '../stores/ChatStore'
import { useAuthStore } from '../stores/AuthStore'
import { api } from '../utils/api'
import { formatRelativeTime } from '../utils/formatTime'

defineProps<{ show: boolean }>()
defineEmits<{ (e: 'update:show', v: boolean): void }>()

const chatStore = useChatStore()
const authStore = useAuthStore()
const message = useMessage()
const dialog = useDialog()

const rascunho = ref('')
const threadEl = ref<HTMLElement | null>(null)

// Sender can delete within 15 minutes of sending (server enforces this too).
const DELETE_WINDOW_MS = 15 * 60 * 1000

const outroId = computed(() => chatStore.currentConversa?.outro_participante?.id ?? null)
const outroNome = computed(() =>
  chatStore.currentConversa?.outro_participante?.nome
  || chatStore.currentConversa?.outro_participante?.username_slug
  || 'usuário',
)

const title = computed(() => {
  if (!chatStore.currentConversa) return 'Conversa'
  return `Conversa com ${outroNome.value}`
})

function isMine(m: Mensagem): boolean {
  return m.remetente?.id === authStore.user?.id
}
function canDelete(m: Mensagem): boolean {
  return isMine(m) && !m.deleted && (Date.now() - new Date(m.created_at).getTime() < DELETE_WINDOW_MS)
}

async function enviar() {
  const ok = await chatStore.send(rascunho.value)
  if (ok) rascunho.value = ''
  else message.error('Não foi possível enviar a mensagem.')
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); enviar() }
}

async function apagar(m: Mensagem) {
  const ok = await chatStore.deleteMensagem(m.id)
  if (ok) message.success('Mensagem apagada')
  else message.error('Não foi possível apagar (o prazo de 15 min pode ter passado).')
}

// ── Block + report ──────────────────────────────────────────────────────────
const acoesOptions = [
  { label: 'Bloquear usuário', key: 'block' },
  { label: 'Denunciar usuário', key: 'report' },
]
function onAcaoSelect(key: string) {
  if (key === 'block') confirmarBloqueio()
  else if (key === 'report') abrirDenuncia(null)
}

function confirmarBloqueio() {
  if (!outroId.value) return
  dialog.warning({
    title: `Bloquear ${outroNome.value}?`,
    content: 'Vocês não poderão mais trocar mensagens. Você pode desfazer depois nas configurações.',
    positiveText: 'Bloquear',
    negativeText: 'Cancelar',
    onPositiveClick: async () => {
      try {
        const r = await api.post(`/auth/block/${outroId.value}`, {})
        if (r.ok) message.success('Usuário bloqueado')
        else message.error('Não foi possível bloquear')
      } catch { message.error('Erro de conexão') }
    },
  })
}

const showDenuncia = ref(false)
const denMotivo = ref<string | null>(null)
const denDetalhe = ref('')
const denMensagemId = ref<string | null>(null)
const enviandoDenuncia = ref(false)
const motivoOptions = [
  { label: 'Conteúdo ofensivo', value: 'ofensivo' },
  { label: 'Assédio', value: 'assedio' },
  { label: 'Spam', value: 'spam' },
  { label: 'Golpe / fraude', value: 'golpe' },
  { label: 'Outro', value: 'outro' },
]
function abrirDenuncia(mensagemId: string | null) {
  denMotivo.value = null
  denDetalhe.value = ''
  denMensagemId.value = mensagemId
  showDenuncia.value = true
}
async function enviarDenuncia() {
  if (!outroId.value || !denMotivo.value) return
  enviandoDenuncia.value = true
  try {
    const r = await api.post(`/auth/usuarios/${outroId.value}/denuncias`, {
      motivo: denMotivo.value,
      detalhe: denDetalhe.value.trim() || null,
      mensagem_id: denMensagemId.value,
      conversa_id: chatStore.currentConversa?.id ?? null,
    })
    const body = await r.json().catch(() => ({}))
    if (r.ok) { message.success('Denúncia enviada à moderação'); showDenuncia.value = false }
    else message.error(body?.error ?? 'Não foi possível enviar a denúncia')
  } catch { message.error('Erro de conexão') }
  finally { enviandoDenuncia.value = false }
}

// Reset the composer whenever a different thread is opened.
watch(() => chatStore.currentConversa?.id, () => { rascunho.value = '' })

// Phone/browser Back closes these modals instead of navigating away.
useBackButtonClose(showDenuncia)
</script>

<style scoped>
.thread {
  max-height: 50vh;
  overflow-y: auto;
  padding: 4px 2px;
}
.msg-list {
  display: flex;
  flex-direction: column-reverse;  /* newest-first array, newest-at-bottom view */
  gap: 6px;
}
.msg {
  align-self: flex-start;
  background: rgba(255, 255, 255, 0.05);
  border-radius: 10px;
  padding: 6px 10px;
  max-width: 80%;
}
.msg.mine {
  align-self: flex-end;
  background: rgba(98, 159, 255, 0.18);
}
.msg.removed {
  opacity: 0.7;
}
.msg-corpo {
  white-space: pre-wrap;
  word-wrap: break-word;
}
.msg-removida {
  font-style: italic;
  color: #999;
}
.msg-meta {
  font-size: 0.7em;
  color: #888;
  margin-top: 2px;
  display: flex;
  align-items: center;
  gap: 8px;
}
.msg-action {
  font-size: 0.95em;
}
.composer {
  display: flex;
  gap: 8px;
  align-items: flex-end;
}
.muted {
  color: #888;
  padding: 12px;
  text-align: center;
}
</style>
