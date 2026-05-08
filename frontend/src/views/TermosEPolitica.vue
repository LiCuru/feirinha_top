<template>
  <div class="page-container">
    <n-card title="Aceite os documentos para continuar" size="large">
      <div v-if="loading" class="center">
        <n-spin size="large" />
      </div>

      <template v-else>
        <n-alert v-if="!termosSigned || !politicaSigned" type="warning" style="margin-bottom: 1rem;">
          Para continuar usando o sistema, é necessário aceitar a versão atual dos
          Termos de Uso e da Política de Privacidade.
        </n-alert>

        <!-- Quick path: accept both at once when both are pending -->
        <n-space
          v-if="!termosSigned && !politicaSigned && termos && politica"
          justify="center"
          style="margin-bottom: 1rem;"
        >
          <n-button
            type="primary"
            size="large"
            :loading="signing"
            @click="handleSignBoth"
          >
            Aceitar Termos de Uso e Política de Privacidade
          </n-button>
        </n-space>

        <n-tabs type="line" animated default-value="termos">
          <!-- Termos de Uso -->
          <n-tab-pane name="termos" tab="Termos de Uso">
            <div v-if="!termos" class="center">
              <n-empty description="Nenhum Termos de Uso publicado" />
            </div>
            <template v-else>
              <div class="doc-scroll">
                <pre class="doc-text">{{ termos.text }}</pre>
              </div>
              <n-divider />
              <n-space justify="space-between" align="center" style="flex-wrap: wrap; gap: 12px;">
                <n-tag :type="termosSigned ? 'success' : 'warning'">
                  {{ termosSigned ? 'Aceito' : 'Aceite necessário' }}
                </n-tag>
                <n-button
                  v-if="!termosSigned"
                  type="primary"
                  :loading="signing"
                  @click="handleSignTermos"
                >
                  Aceitar Termos de Uso
                </n-button>
              </n-space>
            </template>
          </n-tab-pane>

          <!-- Política de Privacidade -->
          <n-tab-pane name="politica" tab="Política de Privacidade">
            <div v-if="!politica" class="center">
              <n-empty description="Nenhuma Política de Privacidade publicada" />
            </div>
            <template v-else>
              <div class="doc-scroll">
                <pre class="doc-text">{{ politica.text }}</pre>
              </div>
              <n-divider />
              <n-space justify="space-between" align="center" style="flex-wrap: wrap; gap: 12px;">
                <n-tag :type="politicaSigned ? 'success' : 'warning'">
                  {{ politicaSigned ? 'Aceita' : 'Aceite necessário' }}
                </n-tag>
                <n-button
                  v-if="!politicaSigned"
                  type="primary"
                  :loading="signing"
                  @click="handleSignPolitica"
                >
                  Aceitar Política de Privacidade
                </n-button>
              </n-space>
            </template>
          </n-tab-pane>
        </n-tabs>

        <n-divider />
        <n-space justify="end">
          <n-button @click="handleLogout">Sair</n-button>
        </n-space>
      </template>
    </n-card>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { useMessage } from 'naive-ui'
import { useRouter } from 'vue-router'
import { useAuthStore } from '../stores/AuthStore'
import ENDERECO_DE_REDE_DA_API from '../environment/environment'

const router = useRouter()
const message = useMessage()
const authStore = useAuthStore()

const loading = ref(true)
const signing = ref(false)
const termos = ref<{ id: string; text: string; created_at: string } | null>(null)
const politica = ref<{ id: string; text: string; created_at: string } | null>(null)

const termosSigned = computed(() => {
  const cs = authStore.consentStatus
  return !!cs && !cs.termos.required
})
const politicaSigned = computed(() => {
  const cs = authStore.consentStatus
  return !!cs && !cs.politica.required
})

async function loadAll() {
  loading.value = true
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
    loading.value = false
  }
}

async function handleSignTermos() {
  if (!termos.value) return
  signing.value = true
  try {
    const r = await authStore.signTermos(termos.value.id)
    if (!r.ok) message.error(r.error ?? 'Erro ao aceitar Termos')
  } finally {
    signing.value = false
  }
}

async function handleSignPolitica() {
  if (!politica.value) return
  signing.value = true
  try {
    const r = await authStore.signPolitica(politica.value.id)
    if (!r.ok) message.error(r.error ?? 'Erro ao aceitar Política')
  } finally {
    signing.value = false
  }
}

async function handleSignBoth() {
  if (!termos.value || !politica.value) return
  signing.value = true
  try {
    const t = await authStore.signTermos(termos.value.id)
    if (!t.ok) {
      message.error(t.error ?? 'Erro ao aceitar Termos de Uso')
      return
    }
    const p = await authStore.signPolitica(politica.value.id)
    if (!p.ok) {
      message.error(p.error ?? 'Erro ao aceitar Política de Privacidade')
      return
    }
  } finally {
    signing.value = false
  }
}

async function handleLogout() {
  await authStore.logout()
  router.push({ name: 'login' })
}

// When both docs become signed, send the user to the profile page.
watch(
  () => authStore.consentStatus?.consentRequired,
  (required) => {
    if (required === false) {
      message.success('Aceites confirmados!')
      setTimeout(() => router.push({ name: 'perfil' }), 600)
    }
  },
)

onMounted(loadAll)
</script>

<style scoped>
.page-container { padding: 1.5rem; max-width: 800px; margin: auto; }
.center { display: flex; justify-content: center; padding: 2rem; }
.doc-scroll { max-height: 400px; overflow-y: auto; border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 4px; }
.doc-text { white-space: pre-wrap; font-size: 0.875rem; line-height: 1.6; font-family: inherit; margin: 0; padding: 0.5rem; }
</style>
