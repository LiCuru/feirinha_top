<template>
  <!-- Página PÚBLICA da Política de Privacidade e dos Termos de Uso (2026-09-04):
       exigida pela tela de consentimento do Google e pela LGPD — qualquer
       pessoa lê sem login. O aceite continua em /termos (logado). -->
  <div class="page-container legal">
    <n-card size="large">
      <template #header>
        <div class="legal-topo">
          <span class="legal-titulo">{{ aba === 'termos' ? 'Termos de Uso' : 'Política de Privacidade' }}</span>
          <router-link :to="{ name: 'login' }" class="legal-voltar">Voltar ao início</router-link>
        </div>
      </template>

      <n-tabs type="line" animated :value="aba" @update:value="trocarAba">
        <n-tab-pane name="privacidade" tab="Política de Privacidade">
          <n-spin v-if="carregando" size="small" />
          <template v-else-if="politica">
            <n-text depth="3" class="legal-versao">Versão publicada em {{ fmt(politica.created_at) }}</n-text>
            <pre class="doc-text" data-test="politica-texto">{{ politica.text }}</pre>
          </template>
          <n-empty v-else description="A Política de Privacidade ainda não foi publicada." data-test="politica-vazia" />
        </n-tab-pane>
        <n-tab-pane name="termos" tab="Termos de Uso">
          <n-spin v-if="carregando" size="small" />
          <template v-else-if="termos">
            <n-text depth="3" class="legal-versao">Versão publicada em {{ fmt(termos.created_at) }}</n-text>
            <pre class="doc-text" data-test="termos-texto">{{ termos.text }}</pre>
          </template>
          <n-empty v-else description="Os Termos de Uso ainda não foram publicados." data-test="termos-vazio" />
        </n-tab-pane>
      </n-tabs>
    </n-card>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import ENDERECO_DE_REDE_DA_API from '../environment/environment'

interface Doc { id: string; text: string; created_at: string }

const route = useRoute()
const router = useRouter()
const aba = ref<'privacidade' | 'termos'>(route.name === 'termos-de-uso' ? 'termos' : 'privacidade')
const carregando = ref(true)
const politica = ref<Doc | null>(null)
const termos = ref<Doc | null>(null)

function fmt(iso: string): string {
  return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

/** Endpoints públicos (sem login): 404 quando ainda não há versão publicada. */
async function buscar(caminho: string): Promise<Doc | null> {
  try {
    const r = await fetch(`${ENDERECO_DE_REDE_DA_API}${caminho}`)
    return r.ok ? await r.json() : null
  } catch { return null }
}

function trocarAba(v: string) {
  aba.value = v === 'termos' ? 'termos' : 'privacidade'
  router.replace({ name: aba.value === 'termos' ? 'termos-de-uso' : 'privacidade' }).catch(() => {})
}

onMounted(async () => {
  ;[politica.value, termos.value] = await Promise.all([buscar('/terms/politica'), buscar('/terms/termos')])
  carregando.value = false
})
</script>

<style scoped>
.legal { max-width: 52rem; margin: 16px auto; padding: 0 8px; }
.legal-topo { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; flex-wrap: wrap; }
.legal-titulo { font-weight: 700; font-size: 1.1rem; }
.legal-voltar { font-size: 0.85rem; }
.legal-versao { display: block; margin-bottom: 8px; font-size: 0.85rem; }
.doc-text { white-space: pre-wrap; word-break: break-word; font-family: inherit; line-height: 1.5; }
</style>
