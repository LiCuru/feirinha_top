<template>
  <div class="page-container">
    <n-card title="Leia e aceite para continuar" size="large">
      <div v-if="loading" class="center">
        <n-spin size="large" />
      </div>

      <template v-else>
        <n-alert v-if="algumPendente" type="warning" style="margin-bottom: 1rem;">
          Para usar o Feirinha, é necessário aceitar a versão atual dos
          Termos de Uso e da Política de Privacidade. Leia os dois documentos
          abaixo; um único botão aceita os dois.
        </n-alert>

        <n-tabs v-model:value="aba" type="line" animated>
          <n-tab-pane name="termos" :tab="termosSigned ? 'Termos de Uso ✓' : 'Termos de Uso'">
            <div v-if="!termos" class="center">
              <n-empty description="Nenhum Termos de Uso publicado" />
            </div>
            <template v-else>
              <div class="doc-scroll">
                <pre class="doc-text">{{ termos.text }}</pre>
              </div>
              <n-tag size="small" :type="termosSigned ? 'success' : 'warning'" style="margin-top: 8px;">
                {{ termosSigned ? 'Versão atual aceita' : 'Aceite pendente' }}
              </n-tag>
            </template>
          </n-tab-pane>

          <n-tab-pane name="politica" :tab="politicaSigned ? 'Política de Privacidade ✓' : 'Política de Privacidade'">
            <div v-if="!politica" class="center">
              <n-empty description="Nenhuma Política de Privacidade publicada" />
            </div>
            <template v-else>
              <div class="doc-scroll">
                <pre class="doc-text">{{ politica.text }}</pre>
              </div>
              <n-tag size="small" :type="politicaSigned ? 'success' : 'warning'" style="margin-top: 8px;">
                {{ politicaSigned ? 'Versão atual aceita' : 'Aceite pendente' }}
              </n-tag>
            </template>
          </n-tab-pane>
        </n-tabs>

        <!-- Um clique, os dois documentos (clickwrap). O que o servidor grava
             por aceite está nos próprios documentos (Política 3.3, Termos 16.2),
             não nesta tela: detalhe de prova não se anuncia a quem vai fraudar. -->
        <!-- O rótulo é longo ("Li e aceito os dois: …") e o n-button não quebra
             linha: no celular ele vazava para fora do cartão. `block` + a classe
             `aceite-botao` (largura do cartão, altura livre, texto em várias
             linhas) resolvem; n-space trocado por um div, porque o n-space
             encolhe o filho à largura do conteúdo. -->
        <div v-if="algumPendente" class="aceite-bloco">
          <n-button
            type="primary"
            size="large"
            block
            class="aceite-botao"
            :loading="signing"
            data-test="aceitar-documentos"
            @click="handleAceitar"
          >
            {{ rotuloAceite }}
          </n-button>
          <span class="aceite-nota" data-test="aceite-nota">{{ notaAceite }}</span>
        </div>

        <n-divider />
        <!-- Meus aceites (C2): a pessoa vê a própria trilha de consentimento — prova LGPD do lado dela. -->
        <n-collapse v-if="meusDocs" data-test="meus-aceites">
          <n-collapse-item title="Meus aceites (histórico)" name="aceites">
            <n-empty v-if="meusDocs.termosRecords.length === 0 && meusDocs.politicaRecords.length === 0" description="Nenhum aceite registrado ainda" />
            <template v-else>
              <div v-for="r in meusDocs.termosRecords" :key="'t' + r.id" class="aceite-linha">
                <n-tag size="tiny" :type="r.revoked ? 'warning' : 'success'">{{ r.revoked ? 'revogado' : 'aceito' }}</n-tag>
                Termos de Uso (versão de {{ fmt(r.termos_de_uso?.created_at) }}) ·
                {{ r.revoked ? fmt(r.revoked_at) : fmt(r.signed_at) }}
                <span v-if="r.signed_text_sha256" class="aceite-hash" :title="r.signed_text_sha256">· hash {{ r.signed_text_sha256.slice(0, 10) }}…</span>
              </div>
              <div v-for="r in meusDocs.politicaRecords" :key="'p' + r.id" class="aceite-linha">
                <n-tag size="tiny" :type="r.revoked ? 'warning' : 'success'">{{ r.revoked ? 'revogado' : 'aceito' }}</n-tag>
                Política de Privacidade (versão de {{ fmt(r.politica_de_privacidade?.created_at) }}) ·
                {{ r.revoked ? fmt(r.revoked_at) : fmt(r.signed_at) }}
                <span v-if="r.signed_text_sha256" class="aceite-hash" :title="r.signed_text_sha256">· hash {{ r.signed_text_sha256.slice(0, 10) }}…</span>
              </div>
            </template>
          </n-collapse-item>
        </n-collapse>
        <n-space justify="end" style="margin-top: 12px;">
          <n-button @click="handleLogout">Sair</n-button>
        </n-space>
      </template>
    </n-card>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { useMessage } from 'naive-ui'
import { useRouter, useRoute } from 'vue-router'
import { redirectSeguro } from '../router'
import { useAuthStore } from '../stores/AuthStore'
import ENDERECO_DE_REDE_DA_API from '../environment/environment'
import { api } from '../utils/api'

const router = useRouter()
const route = useRoute()
const message = useMessage()
const authStore = useAuthStore()

const loading = ref(true)
const signing = ref(false)
interface AceiteRec { id: string; signed_at: string | null; revoked: boolean; revoked_at: string | null; signed_text_sha256?: string | null; termos_de_uso?: { created_at: string }; politica_de_privacidade?: { created_at: string } }
const meusDocs = ref<{ termosRecords: AceiteRec[]; politicaRecords: AceiteRec[] } | null>(null)
function fmt(iso?: string | null): string { return iso ? new Date(iso).toLocaleString('pt-BR') : '—' }
async function loadMeusDocs() {
  try {
    const r = await api.get('/terms/my-docs')
    meusDocs.value = r.ok ? await r.json() : null
  } catch { meusDocs.value = null }
}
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

// A aba aberta é a do documento pendente: quem acabou de publicar a Política
// (ou só ela mudou) cai direto nela, não nos Termos.
const aba = ref<'termos' | 'politica'>('termos')
function abrirAbaPendente() {
  aba.value = termosPendente.value ? 'termos' : politicaPendente.value ? 'politica' : 'termos'
}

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
    abrirAbaPendente()
    await loadMeusDocs()
  } catch (e: any) {
    message.error(`Erro ao carregar documentos${e?.message ? ` — ${e.message}` : ''}`)
  } finally {
    loading.value = false
  }
}

// Só o que está pendente vai no pedido: numa versão nova de um documento só,
// o outro aceite (ainda válido) não é repetido.
const termosPendente = computed(() => !termosSigned.value && !!termos.value)
const politicaPendente = computed(() => !politicaSigned.value && !!politica.value)
const algumPendente = computed(() => termosPendente.value || politicaPendente.value)
// O rótulo diz exatamente o que o clique registra: os dois documentos, ou só o
// que está pendente (o outro aceite ainda vale pela tolerância de 30 dias).
const rotuloAceite = computed(() => {
  if (termosPendente.value && politicaPendente.value) return 'Li e aceito os dois: Política de Privacidade e Termos de Uso'
  if (termosPendente.value) return 'Li e aceito a nova versão dos Termos de Uso'
  return 'Li e aceito a nova versão da Política de Privacidade'
})
const notaAceite = computed(() => {
  if (termosPendente.value && politicaPendente.value) return 'Um clique registra DOIS aceites, um para cada documento.'
  if (termosPendente.value) return 'Só os Termos de Uso estão pendentes; o seu aceite da Política de Privacidade continua válido.'
  return 'Só a Política de Privacidade está pendente; o seu aceite dos Termos de Uso continua válido.'
})

// Sai da tela assim que o aceite é confirmado (2026-10-10): direto no clique,
// sem esperar o observador do consentStatus (que só dispara numa MUDANÇA de
// pendente → ok) nem os 600 ms que havia. `saindo` evita duas navegações
// quando o observador também dispara.
let saindo = false
function sairDepoisDoAceite() {
  if (saindo) return
  saindo = true
  message.success('Aceites confirmados!')
  const destino = redirectSeguro(route.query.redirect)
  // Replace: a tela de Termos sai do histórico, então o Voltar a partir do
  // destino cai no que havia antes dela (o feed, quando veio do login).
  void router.replace(destino ?? { name: 'mercado', query: { aba: 'produtos' } })
}

async function handleAceitar() {
  if (!algumPendente.value) return
  signing.value = true
  try {
    const r = await authStore.aceitarDocumentos({
      termosId: termosPendente.value ? termos.value!.id : undefined,
      politicaId: politicaPendente.value ? politica.value!.id : undefined,
    })
    if (!r.ok) { message.error(r.error ?? 'Erro ao aceitar os documentos'); return }
    if (!authStore.consentStatus?.consentRequired) { sairDepoisDoAceite(); return }
    // O servidor ainda devolveu "pendente" (cache do consentimento): confere
    // de novo antes de deixar a pessoa presa aqui.
    await new Promise((r) => setTimeout(r, 500))
    await authStore.refreshConsentStatus()
    if (!authStore.consentStatus?.consentRequired) { sairDepoisDoAceite(); return }
    await loadMeusDocs()
    message.warning('Aceite registrado, mas o servidor ainda mostra pendência. Recarregue a página.')
  } finally {
    signing.value = false
  }
}

async function handleLogout() {
  await authStore.logout()
  router.push({ name: 'login' })
}

// Com os dois documentos assinados: volta ao destino que trouxe a pessoa até
// aqui (?redirect=, vindo do login ou da guarda de consentimento — por
// exemplo a vitrine com o anúncio que ela tocou) ou, sem destino, ao feed da
// Feirinha Top (a mesma HOME de um login comum — ver router.ts).
watch(
  () => authStore.consentStatus?.consentRequired,
  (required, antes) => {
    // Só a transição pendente → ok (não o carregamento inicial já em ok).
    if (required === false && antes === true) sairDepoisDoAceite()
  },
)

onMounted(loadAll)
</script>

<style scoped>
.page-container { padding: 1.5rem; max-width: 800px; margin: auto; }
.center { display: flex; justify-content: center; padding: 2rem; }
.doc-scroll { max-height: 400px; overflow-y: auto; border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 4px; }
.doc-text { white-space: pre-wrap; font-size: 0.875rem; line-height: 1.6; font-family: inherit; margin: 0; padding: 0.5rem; }
.aceite-linha { font-size: 0.85rem; padding: 3px 0; display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.aceite-hash { opacity: 0.6; font-family: monospace; font-size: 0.75rem; }
.aceite-bloco { margin-top: 1rem; display: flex; flex-direction: column; align-items: center; gap: 8px; }
/* Botão com texto em várias linhas: o naive fixa altura e nowrap. */
.aceite-botao { height: auto; min-height: 44px; padding: 10px 16px; white-space: normal; }
.aceite-botao :deep(.n-button__content) { white-space: normal; text-align: center; line-height: 1.35; }
.aceite-nota { font-size: 0.8rem; opacity: 0.7; text-align: center; max-width: 480px; }
</style>
