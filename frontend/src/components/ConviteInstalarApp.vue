<script setup lang="ts">
import { NOME_DA_FEIRINHA } from '../utils/nomeDaFeirinha'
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
//
// FIREFOX ANDROID (e qualquer navegador mobile sem beforeinstallprompt —
// o evento é família-Chromium apenas): também não há prompt programático,
// então o convite ensina o caminho pelo menu do navegador, na mesma cadência.
// Detecção por capacidade ('onbeforeinstallprompt' in window), não por UA:
// cobre qualquer navegador nessa situação sem lista de nomes.
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useMessage } from 'naive-ui'
import { useBackButtonClose } from '../utils/backButtonClose'

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

// Evento segurado pelo stub inline do index.html quando `beforeinstallprompt`
// dispara ANTES deste componente montar (revisita com SW já ativo: o Chrome
// dispara enquanto o bundle ainda carrega). Sem o stub, o evento se perdia e
// o convite nunca aparecia no celular.
declare global {
  interface Window { __bipEvent?: BeforeInstallPromptEvent | null }
}

/** O convite volta depois deste número de cliques na página. */
const CLIQUES_ENTRE_CONVITES = 10

const message = useMessage()
const mostrar = ref(false)
// Voltar do celular fecha o convite (2026-10-10) — mesma pilha dos outros
// modais, em vez de sair da página com o convite ainda aberto. Fechar por
// qualquer caminho (Voltar, X, fora, "Agora não") zera a cadência de cliques,
// como o "Agora não".
useBackButtonClose(mostrar)
watch(mostrar, (aberto) => { if (!aberto) cliques = 0 })
const ehIos = ref(false)
// Navegador mobile SEM beforeinstallprompt (Firefox Android & cia): convite
// instrucional — o caminho é o menu do próprio navegador.
const semPromptNativo = ref(false)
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

/** Tem algo a oferecer? (evento segurado no Chromium, instruções no resto) */
function temConvite(): boolean {
  return promptEvent.value !== null || ehIos.value || semPromptNativo.value
}

// Instalação CONCLUÍDA — o Chrome Android dispara `appinstalled` DUAS vezes:
// a primeira na hora em que a pessoa aceita (o app ainda não existe) e a
// segunda quando o WebAPK termina de instalar, segundos depois. Só a segunda
// é verdade; a primeira é segurada em silêncio. Como nem todo navegador manda
// as duas, a primeira arma um prazo: se a segunda não vier, o aviso sai
// sozinho ao fim dele — uma mensagem só, nunca duas. Mesma regra do convite:
// só no celular — no desktop o componente fica em silêncio.
const ESPERA_SEGUNDO_APPINSTALLED_MS = 30_000
let esperaInstalado: ReturnType<typeof setTimeout> | null = null
let avisouInstalado = false

function avisarInstalado() {
  if (esperaInstalado) { clearTimeout(esperaInstalado); esperaInstalado = null }
  if (avisouInstalado) return
  avisouInstalado = true
  message.success(`${NOME_DA_FEIRINHA} instalado! O ícone já está na sua tela inicial.`, { duration: 6000 })
}

function onAppInstalled() {
  mostrar.value = false
  promptEvent.value = null
  if (!ehMobile() || avisouInstalado) return
  // Segundo evento: a instalação terminou de verdade.
  if (esperaInstalado) { avisarInstalado(); return }
  // Primeiro evento: só o aceite. Espera o segundo (ou o prazo).
  esperaInstalado = setTimeout(avisarInstalado, ESPERA_SEGUNDO_APPINSTALLED_MS)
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
    window.__bipEvent = null
  }
}

onMounted(() => {
  window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt)
  window.addEventListener('appinstalled', onAppInstalled)
  // O evento pode já ter disparado antes deste mount — o stub do index.html
  // o segurou em window.__bipEvent. Reaproveita o mesmo handler.
  if (window.__bipEvent) onBeforeInstallPrompt(window.__bipEvent)
  document.addEventListener('click', onDocumentClick, { capture: true, passive: true })
  // iOS Safari fora do app instalado: convite instrucional.
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent)
  if (ios && !emStandalone()) {
    ehIos.value = true
    mostrar.value = true
  } else if (ehMobile() && !emStandalone() && !('onbeforeinstallprompt' in window)) {
    // Firefox Android & cia: o beforeinstallprompt nunca vai disparar (é
    // Chromium-only), então sem este ramo o convite ficava mudo para sempre.
    semPromptNativo.value = true
    mostrar.value = true
  }
})
onBeforeUnmount(() => {
  window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt)
  window.removeEventListener('appinstalled', onAppInstalled)
  if (esperaInstalado) { clearTimeout(esperaInstalado); esperaInstalado = null }
  document.removeEventListener('click', onDocumentClick, { capture: true })
})
</script>

<template>
  <n-modal :mask-closable="false"
    v-model:show="mostrar"
    preset="card"
    title="Instalar a Feirinha?"
    style="width: 92vw; max-width: 380px;"
    @close="dispensar"
    @mask-click="dispensar"
  >
    <!-- Introdução só nos ramos instrucionais (iOS / Firefox & cia) — no
         Chromium o texto do convite é o do ramo v-else abaixo. -->
    <p v-if="ehIos || semPromptNativo" class="convite-texto">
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
    <template v-else-if="semPromptNativo">
      <p class="convite-texto">
        Toque no menu <strong>⋮</strong> do navegador e escolha
        <strong>Instalar</strong> (ou <strong>Adicionar à tela de início</strong>).
      </p>
      <p class="convite-texto">
        Dica: instalando pelo <strong>Chrome</strong>, o comprovante do Pix pode
        ser compartilhado do app do banco direto para a Feirinha.
      </p>
      <n-button block style="margin-top: 8px;" @click="dispensar">Entendi</n-button>
    </template>
    <template v-else>
      <p class="convite-texto">
        Instale o aplicativo {{ NOME_DA_FEIRINHA }} para receber notificações e enviar
        comprovante Pix.
      </p>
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
