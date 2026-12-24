<template>
  <div class="page-container">
    <!-- Sem título no cartão (pedido dela, 2026-12-22): os botões já dizem
         o nome de cada documento. Sem borda também (mesmo dia). -->
    <n-card size="large" :bordered="false">
      <div v-if="loading" class="center">
        <n-spin size="large" />
      </div>

      <template v-else>
        <!-- Sem caixa de aviso nem explicação (pedido de 2026-12-20): os dois
             documentos para ler e um botão que diz o que aceita. -->
        <!-- Um botão por documento; o texto abre em tela inteira (sem scroll
             dentro de scroll). Sem a etiqueta "Aceite pendente" e sem a lista
             "Meus aceites (histórico)" (pedido dela, 2026-12-22): o registro de
             cada aceite continua gravado no servidor (/terms/my-docs). -->
        <div class="docs-legais">
          <DocumentoLegalBotao titulo="Termos de Uso" :texto="termos?.text ?? null" />
          <DocumentoLegalBotao titulo="Política de Privacidade" :texto="politica?.text ?? null" />
        </div>

        <!-- Um clique, os dois documentos (clickwrap). O que o servidor grava
             por aceite está nos próprios documentos (Política 3.3, Termos 16.2),
             não nesta tela: detalhe de prova não se anuncia a quem vai fraudar. -->
        <!-- O rótulo é longo ("Aceitar Termos de Uso e …") e o n-button não quebra
             linha: no celular ele vazava para fora do cartão. A classe
             `aceite-botao` (no máximo a largura do cartão, altura livre, texto
             em várias linhas) resolve; o div centraliza, porque o n-space
             encolhe o filho à largura do conteúdo. -->
        <div v-if="algumPendente" class="aceite-bloco">
          <!-- Azul vazado com fundo preto, como "Ler" e "Sair" (pedido dela,
               2026-12-22). Antes era verde cheio, grande, da largura do cartão. -->
          <n-button
            type="info"
            ghost
            class="aceite-botao"
            :loading="signing"
            data-test="aceitar-documentos"
            @click="handleAceitar"
          >
            {{ rotuloAceite }}
          </n-button>
        </div>

        <!-- Sem botão "Sair" aqui (pedido dela, 2026-12-22): quem não quer
             aceitar sai pelo ícone de sair do menu do topo, que aparece nesta
             tela também. -->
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
import DocumentoLegalBotao from '../components/DocumentoLegalBotao.vue'

const router = useRouter()
const route = useRoute()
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
  if (termosPendente.value && politicaPendente.value) return 'Aceitar Termos de Uso e Política de Privacidade'
  if (termosPendente.value) return 'Aceitar Termos de Uso'
  return 'Aceitar Política de Privacidade'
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
    message.warning('Aceite registrado, mas o servidor ainda mostra pendência. Recarregue a página.')
  } finally {
    signing.value = false
  }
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
.docs-legais { display: flex; flex-direction: column; gap: 24px; padding: 8px 0; }
.aceite-bloco { margin-top: 1rem; display: flex; flex-direction: column; align-items: center; gap: 8px; }
/* Botão com texto em várias linhas: o naive fixa altura e nowrap. */
.aceite-botao { height: auto; min-height: 34px; max-width: 100%; padding: 6px 14px; white-space: normal; background-color: rgb(24, 24, 28); }
.aceite-botao :deep(.n-button__content) { white-space: normal; text-align: center; line-height: 1.35; }
</style>
