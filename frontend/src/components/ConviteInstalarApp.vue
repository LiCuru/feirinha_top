<script setup lang="ts">
// Convite de instalação do app (PWA), mostrado quando a Feirinha abre num
// NAVEGADOR instalável e ainda não instalado.
//
// Chromium/Android dispara `beforeinstallprompt` quando os critérios de
// instalação são atendidos (manifest + SW + https): seguramos o evento,
// mostramos o convite e — se a pessoa topar — chamamos prompt(), que abre o
// diálogo NATIVO de instalação do navegador. Instalar importa aqui: é o que
// coloca a Feirinha na share sheet do Android (comprovante direto do app do
// banco) e na tela inicial.
//
// SÓ NO CELULAR — todo benefício do convite é mobile (share target do
// comprovante, tela inicial na feira); no desktop um PWA instalado é só uma
// janela sem barra, e o próprio Chrome já oferece o ícone discreto de
// instalação na omnibox. Aqui o desktop fica em silêncio total: nem
// preventDefault, para não mexer na oferta nativa do navegador.
//
// CADÊNCIA — o convite insiste: "Agora não" fecha, mas ele volta a cada
// CLIQUES_ENTRE_CONVITES interações enquanto o app não for instalado.
//
// iOS não tem instalação programática nem beforeinstallprompt — lá o convite
// só ensina o caminho manual (Compartilhar → Adicionar à Tela de Início),
// na mesma cadência.
import { onBeforeUnmount, onMounted, ref } from 'vue'

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

/** O convite volta depois deste número de cliques na página. */
const CLIQUES_ENTRE_CONVITES = 10

const mostrar = ref(false)
const ehIos = ref(false)
const promptEvent = ref<BeforeInstallPromptEvent | null>(null)
const instalando = ref(false)
let cliques = 0

/** Já roda como app instalado (Android/desktop ou iOS standalone). */
function emStandalone(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as { standalone?: boolean }).standalone === true
  )
}
/** Avaliado a cada uso (não cacheado): celular = onde o share target existe. */
function ehMobile(): boolean {
  return /android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent)
}
function dispensar() {
  cliques = 0
  mostrar.value = false
}

/** Tem algo a oferecer? (evento segurado no Chromium, instruções no iOS) */
function temConvite(): boolean {
  return promptEvent.value !== null || ehIos.value
}

function onBeforeInstallPrompt(e: Event) {
  // Desktop: silêncio — sem preventDefault, o Chrome mantém o ícone de
  // instalação da omnibox para quem quiser, e o convite não aparece.
  if (emStandalone() || !ehMobile()) return
  // Segura o mini-infobar automático do Chrome mobile — o convite é nosso.
  e.preventDefault()
  promptEvent.value = e as BeforeInstallPromptEvent
  ehIos.value = false
  mostrar.value = true
}

/** Cadência mobile: cada clique na página conta; no limiar, reconvida. */
function onDocumentClick() {
  if (mostrar.value || emStandalone() || !ehMobile() || !temConvite()) return
  cliques++
  if (cliques >= CLIQUES_ENTRE_CONVITES) {
    cliques = 0
    mostrar.value = true
  }
}

async function instalar() {
  const ev = promptEvent.value
  if (!ev) return
  instalando.value = true
  try {
    await ev.prompt()
    const escolha = await ev.userChoice
    if (escolha.outcome !== 'accepted') dispensar()
  } finally {
    instalando.value = false
    mostrar.value = false
    // O evento só serve para UM prompt() — o navegador dispara outro
    // beforeinstallprompt quando puder oferecer de novo.
    promptEvent.value = null
  }
}

onMounted(() => {
  window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt)
  document.addEventListener('click', onDocumentClick, { capture: true, passive: true })
  // iOS Safari fora do app instalado: convite instrucional.
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent)
  if (ios && !emStandalone()) {
    ehIos.value = true
    mostrar.value = true
  }
})
onBeforeUnmount(() => {
  window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt)
  document.removeEventListener('click', onDocumentClick, { capture: true })
})
</script>

<template>
  <n-modal
    v-model:show="mostrar"
    preset="card"
    title="Instalar a Feirinha?"
    style="width: 92vw; max-width: 380px;"
    @close="dispensar"
    @mask-click="dispensar"
  >
    <p class="convite-texto">
      Instalada, a Feirinha abre direto da tela inicial — e no Android o
      comprovante do Pix pode ser <strong>compartilhado do app do banco
      direto para ela</strong>, como no WhatsApp.
    </p>
    <template v-if="ehIos">
      <p class="convite-texto">
        No iPhone: toque em <strong>Compartilhar</strong>
        <span aria-hidden="true">⎋</span> no Safari e escolha
        <strong>Adicionar à Tela de Início</strong>.
      </p>
      <n-button block style="margin-top: 8px;" @click="dispensar">Entendi</n-button>
    </template>
    <template v-else>
      <n-button block type="primary" style="margin-top: 8px;" :loading="instalando" @click="instalar">
        Instalar
      </n-button>
      <n-button block tertiary style="margin-top: 8px;" @click="dispensar">Agora não</n-button>
    </template>
  </n-modal>
</template>

<style scoped>
.convite-texto { margin: 0 0 8px; line-height: 1.5; }
</style>
