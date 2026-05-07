<template>
  <div class="page-container">
    <n-card title="Termos de Uso e Política de Privacidade" size="large">
      <div v-if="loading" class="center">
        <n-spin size="large" />
      </div>

      <template v-else>
        <n-tabs type="line" animated>
          <!-- Termos de Uso -->
          <n-tab-pane name="termos" tab="Termos de Uso">
            <div v-if="!termos" class="center">
              <n-empty description="Nenhum Termos de Uso publicado" />
            </div>
            <template v-else>
              <n-scrollbar style="max-height: 400px;">
                <pre class="doc-text">{{ termos.text }}</pre>
              </n-scrollbar>
              <n-divider />
              <n-space justify="space-between" align="center">
                <div>
                  <n-tag v-if="termosSignedActive" type="success">Aceito</n-tag>
                  <n-tag v-else type="warning">Não aceito</n-tag>
                  <n-text v-if="termosSignedAt" depth="3" style="margin-left: 8px; font-size: 0.85rem;">
                    em {{ formatDate(termosSignedAt) }}
                  </n-text>
                </div>
                <n-popconfirm
                  v-if="termosSignedActive"
                  @positive-click="handleRevokeTermos"
                  positive-text="Revogar"
                  negative-text="Cancelar"
                  positive-button-props="{ type: 'error' }"
                >
                  <template #trigger>
                    <n-button type="error" ghost :loading="revoking">
                      Revogar aceite
                    </n-button>
                  </template>
                  Ao revogar, você será deslogado imediatamente e precisará aceitar os Termos novamente para entrar. Continuar?
                </n-popconfirm>
              </n-space>
            </template>
          </n-tab-pane>

          <!-- Política de Privacidade -->
          <n-tab-pane name="politica" tab="Política de Privacidade">
            <div v-if="!politica" class="center">
              <n-empty description="Nenhuma Política de Privacidade publicada" />
            </div>
            <template v-else>
              <n-scrollbar style="max-height: 400px;">
                <pre class="doc-text">{{ politica.text }}</pre>
              </n-scrollbar>
              <n-divider />
              <n-space justify="space-between" align="center">
                <div>
                  <n-tag v-if="politicaSignedActive" type="success">Aceita</n-tag>
                  <n-tag v-else type="warning">Não aceita</n-tag>
                  <n-text v-if="politicaSignedAt" depth="3" style="margin-left: 8px; font-size: 0.85rem;">
                    em {{ formatDate(politicaSignedAt) }}
                  </n-text>
                </div>
                <n-popconfirm
                  v-if="politicaSignedActive"
                  @positive-click="handleRevokePolitica"
                  positive-text="Revogar"
                  negative-text="Cancelar"
                  positive-button-props="{ type: 'error' }"
                >
                  <template #trigger>
                    <n-button type="error" ghost :loading="revoking">
                      Revogar aceite
                    </n-button>
                  </template>
                  Ao revogar, você será deslogado imediatamente e precisará aceitar a Política novamente para entrar. Continuar?
                </n-popconfirm>
              </n-space>
            </template>
          </n-tab-pane>
        </n-tabs>
      </template>
    </n-card>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useMessage } from 'naive-ui'
import { useRouter } from 'vue-router'
import { useAuthStore } from '../stores/AuthStore'
import ENDERECO_DE_REDE_DA_API from '../environment/environment'

const router = useRouter()
const message = useMessage()
const authStore = useAuthStore()

const loading = ref(true)
const revoking = ref(false)

const termos = ref<{ id: string; text: string; created_at: string } | null>(null)
const politica = ref<{ id: string; text: string; created_at: string } | null>(null)
const myDocs = ref<{ termosRecords: any[]; politicaRecords: any[] } | null>(null)

const termosSignedActive = computed(() => {
  if (!termos.value || !myDocs.value) return false
  return myDocs.value.termosRecords.some(
    (r: any) => r.termos_de_uso_id === termos.value!.id && r.signed && !r.revoked,
  )
})

const termosSignedAt = computed(() => {
  if (!termos.value || !myDocs.value) return null
  const r = myDocs.value.termosRecords.find(
    (r: any) => r.termos_de_uso_id === termos.value!.id && r.signed && !r.revoked,
  )
  return r?.signed_at ?? null
})

const politicaSignedActive = computed(() => {
  if (!politica.value || !myDocs.value) return false
  return myDocs.value.politicaRecords.some(
    (r: any) => r.politica_de_privacidade_id === politica.value!.id && r.signed && !r.revoked,
  )
})

const politicaSignedAt = computed(() => {
  if (!politica.value || !myDocs.value) return null
  const r = myDocs.value.politicaRecords.find(
    (r: any) => r.politica_de_privacidade_id === politica.value!.id && r.signed && !r.revoked,
  )
  return r?.signed_at ?? null
})

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

async function loadAll() {
  loading.value = true
  try {
    const token = localStorage.getItem('sessionToken')
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    if (token) headers['Authorization'] = `Bearer ${token}`

    const [termosRes, politicaRes, myDocsRes] = await Promise.all([
      fetch(`${ENDERECO_DE_REDE_DA_API}/terms/termos`),
      fetch(`${ENDERECO_DE_REDE_DA_API}/terms/politica`),
      fetch(`${ENDERECO_DE_REDE_DA_API}/terms/my-docs`, { headers }),
    ])

    termos.value = termosRes.ok ? await termosRes.json() : null
    politica.value = politicaRes.ok ? await politicaRes.json() : null
    myDocs.value = myDocsRes.ok ? await myDocsRes.json() : null
  } catch {
    message.error('Erro ao carregar documentos')
  } finally {
    loading.value = false
  }
}

async function handleRevokeTermos() {
  if (!termos.value) return
  revoking.value = true
  try {
    const r = await authStore.revokeTermos(termos.value.id)
    if (r.ok) {
      message.success('Aceite revogado. Você será redirecionado para o login.')
      setTimeout(() => router.push({ name: 'login' }), 1500)
    } else {
      message.error(r.error ?? 'Erro ao revogar')
    }
  } finally {
    revoking.value = false
  }
}

async function handleRevokePolitica() {
  if (!politica.value) return
  revoking.value = true
  try {
    const r = await authStore.revokePolitica(politica.value.id)
    if (r.ok) {
      message.success('Aceite revogado. Você será redirecionado para o login.')
      setTimeout(() => router.push({ name: 'login' }), 1500)
    } else {
      message.error(r.error ?? 'Erro ao revogar')
    }
  } finally {
    revoking.value = false
  }
}

onMounted(loadAll)
</script>

<style scoped>
.page-container { padding: 1.5rem; max-width: 800px; margin: auto; }
.center { display: flex; justify-content: center; padding: 2rem; }
.doc-text { white-space: pre-wrap; font-size: 0.875rem; line-height: 1.6; font-family: inherit; margin: 0; padding: 0.5rem; }
</style>
