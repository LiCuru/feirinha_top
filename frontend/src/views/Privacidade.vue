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

      <AbasMenu
        :value="aba"
        :abas="documentos"
        class="abas-legais"
        sempre-mostrar-texto
        @update:value="trocarAba"
      />
      <n-spin v-if="carregando" size="small" />
      <template v-else-if="aba === 'privacidade'">
        <template v-if="politica">
          <n-text depth="3" class="legal-versao">Versão publicada em {{ fmt(politica.created_at) }}</n-text>
          <pre class="doc-text" data-test="politica-texto">{{ politica.text }}</pre>
        </template>
        <!-- Sem versão publicada: mostra o texto redigido, com aviso. A versão
             oficial (a que o aceite exige) é a publicada em /admin/termos. -->
        <template v-else>
          <n-alert type="warning" :show-icon="false" class="legal-aviso" data-test="politica-rascunho">
            Texto em revisão (redigido em {{ DATA_REDACAO }}). A versão oficial aparece
            aqui quando for publicada pela administração.
          </n-alert>
          <pre class="doc-text">{{ TEXTO_POLITICA_DE_PRIVACIDADE }}</pre>
        </template>
      </template>
      <template v-else>
        <template v-if="termos">
          <n-text depth="3" class="legal-versao">Versão publicada em {{ fmt(termos.created_at) }}</n-text>
          <pre class="doc-text" data-test="termos-texto">{{ termos.text }}</pre>
        </template>
        <template v-else>
          <n-alert type="warning" :show-icon="false" class="legal-aviso" data-test="termos-rascunho">
            Texto em revisão (redigido em {{ DATA_REDACAO }}). A versão oficial aparece
            aqui quando for publicada pela administração.
          </n-alert>
          <pre class="doc-text">{{ TEXTO_TERMOS_DE_USO }}</pre>
        </template>
      </template>
    </n-card>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import AbasMenu from '../components/AbasMenu.vue'
import { useRoute, useRouter } from 'vue-router'
import ENDERECO_DE_REDE_DA_API from '../environment/environment'
import { TEXTO_TERMOS_DE_USO, TEXTO_POLITICA_DE_PRIVACIDADE, DATA_REDACAO } from '../legal'

interface Doc { id: string; text: string; created_at: string }

const documentos = {
  privacidade: { rotulo: 'Privacidade', titulo: 'Política de Privacidade' },
  termos: { rotulo: 'Termos de Uso' },
}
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
.abas-legais { margin-bottom: 16px; }
@media (max-width: 480px) {
  .legal :deep(.n-card-header), .legal :deep(.n-card__content) { padding-inline: 12px; }
}
.legal-topo { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; flex-wrap: wrap; }
.legal-titulo { font-weight: 700; font-size: 1.1rem; }
.legal-voltar { font-size: 0.85rem; }
.legal-versao { display: block; margin-bottom: 8px; font-size: 0.85rem; }
.legal-aviso { margin-bottom: 12px; font-size: 0.85rem; }
.doc-text { white-space: pre-wrap; word-break: break-word; font-family: inherit; line-height: 1.5; }
</style>
