<template>
  <n-modal
    :show="show"
    :mask-closable="false"
    :close-on-esc="false"
    preset="card"
    :title="title"
    style="max-width: 680px; width: 90vw;"
  >
    <div v-if="loading" class="center">
      <n-spin size="large" />
    </div>

    <template v-else>
      <n-alert v-if="gracePeriodExpired" type="error" :title="'Consentimento obrigatório'" style="margin-bottom: 1rem;">
        Para continuar usando o sistema, você precisa aceitar os documentos abaixo.
      </n-alert>
      <n-alert v-else type="warning" :title="`${daysRemaining} dias restantes`" style="margin-bottom: 1rem;">
        Novos documentos foram publicados. Você tem {{ daysRemaining }} dias para aceitar antes de ser bloqueado.
      </n-alert>

      <n-tabs type="line" animated>
        <n-tab-pane v-if="termosRequired" name="termos" tab="Termos de Uso">
          <n-scrollbar style="max-height: 300px;">
            <pre class="doc-text">{{ termosText }}</pre>
          </n-scrollbar>
        </n-tab-pane>
        <n-tab-pane v-if="politicaRequired" name="politica" tab="Política de Privacidade">
          <n-scrollbar style="max-height: 300px;">
            <pre class="doc-text">{{ politicaText }}</pre>
          </n-scrollbar>
        </n-tab-pane>
      </n-tabs>

      <n-divider />

      <n-space justify="space-between" align="center">
        <n-popconfirm
          @positive-click="handleDeleteAccount"
          positive-text="Excluir conta"
          negative-text="Cancelar"
          positive-button-props="{ type: 'error' }"
        >
          <template #trigger>
            <n-button type="error" ghost>Excluir minha conta</n-button>
          </template>
          Sua conta será excluída permanentemente. Tem certeza?
        </n-popconfirm>

        <n-button
          type="primary"
          :loading="signing"
          :disabled="signing"
          @click="handleAccept"
        >
          Aceitar e continuar
        </n-button>
      </n-space>
    </template>
  </n-modal>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useMessage } from 'naive-ui'
import { useAuthStore } from '../stores/AuthStore'
import { useRouter } from 'vue-router'
import ENDERECO_DE_REDE_DA_API from '../environment/environment'
import { api } from '../utils/api'

const props = defineProps<{ show: boolean }>()
const emit = defineEmits<{ (e: 'accepted'): void }>()

const authStore = useAuthStore()
const router = useRouter()
const message = useMessage()

const loading = ref(false)
const signing = ref(false)
const termosText = ref('')
const politicaText = ref('')
const termosId = ref<string | null>(null)
const politicaId = ref<string | null>(null)

const consentStatus = computed(() => authStore.consentStatus)
const termosRequired = computed(() => consentStatus.value?.termos.required ?? false)
const politicaRequired = computed(() => consentStatus.value?.politica.required ?? false)
const gracePeriodExpired = computed(() => consentStatus.value?.gracePeriodExpired ?? false)
const daysRemaining = computed(() => {
  const t = consentStatus.value?.termos.daysRemaining ?? Infinity
  const p = consentStatus.value?.politica.daysRemaining ?? Infinity
  return Math.min(t, p)
})

const title = computed(() =>
  gracePeriodExpired.value ? 'Aceite obrigatório de documentos' : 'Novos documentos disponíveis'
)

async function loadDocuments() {
  loading.value = true
  try {
    const fetches: Promise<void>[] = []

    if (termosRequired.value) {
      fetches.push(
        fetch(`${ENDERECO_DE_REDE_DA_API}/terms/termos`)
          .then(r => r.json())
          .then(d => { termosText.value = d.text ?? ''; termosId.value = d.id ?? null })
          .catch(() => { termosText.value = 'Erro ao carregar' }),
      )
    }

    if (politicaRequired.value) {
      fetches.push(
        fetch(`${ENDERECO_DE_REDE_DA_API}/terms/politica`)
          .then(r => r.json())
          .then(d => { politicaText.value = d.text ?? ''; politicaId.value = d.id ?? null })
          .catch(() => { politicaText.value = 'Erro ao carregar' }),
      )
    }

    await Promise.all(fetches)
  } finally {
    loading.value = false
  }
}

watch(() => props.show, (val) => {
  if (val) loadDocuments()
}, { immediate: true })

async function handleAccept() {
  signing.value = true
  try {
    if (termosRequired.value && termosId.value) {
      const r = await authStore.signTermos(termosId.value)
      if (!r.ok) { message.error(r.error ?? 'Erro ao assinar Termos de Uso'); return }
    }
    if (politicaRequired.value && politicaId.value) {
      const r = await authStore.signPolitica(politicaId.value)
      if (!r.ok) { message.error(r.error ?? 'Erro ao assinar Política de Privacidade'); return }
    }
    message.success('Documentos aceitos com sucesso!')
    emit('accepted')
  } finally {
    signing.value = false
  }
}

async function handleDeleteAccount() {
  try {
    const res = await api.delete('/auth/me')
    if (res.ok) {
      authStore.logout()
      router.push({ name: 'login' })
      message.success('Conta excluída com sucesso.')
    } else {
      const data = await res.json().catch(() => ({}))
      message.error(data?.error ?? 'Erro ao excluir conta')
    }
  } catch {
    message.error('Erro de conexão')
  }
}
</script>

<style scoped>
.center { display: flex; justify-content: center; padding: 2rem; }
.doc-text { white-space: pre-wrap; font-size: 0.875rem; line-height: 1.5; font-family: inherit; margin: 0; padding: 0.5rem; }
</style>
