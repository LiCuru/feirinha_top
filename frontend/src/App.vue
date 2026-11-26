<template>
  <n-config-provider :theme="darkTheme" :theme-overrides="lensThemeOverrides">
    <n-message-provider>
      <n-dialog-provider>
        <!--
          App shell as a flex column that fills the viewport (100dvh). The menus
          are NORMAL flex children (NOT position:fixed) and only the middle
          (#app-scroll) scrolls. Mobile browsers shift/repaint `position: fixed`
          layers when their dynamic toolbar collapses (Firefox for Android keeps
          them mis-pinned) — making the bars plain flex children sidesteps that
          entirely: the shell tracks the visual viewport, so the bars always sit
          flush at the top and bottom edges.

          TopMenu renders at the top; per-view bottom bars teleport into
          #app-bottom-slot so they live OUTSIDE the scroll area (and so each
          view keeps owning its own bar's markup + handlers).
        -->
        <div class="app-shell">
          <div v-if="showShell" class="app-top">
            <!--
              O menu se recolhe ao rolar o conteúdo para baixo e volta ao rolar
              para cima (ver utils/menuRecolhivel.ts). Grid 1fr→0fr anima a
              altura sem medir nada; como é filho normal do flex, a área de
              scroll ganha o espaço liberado. O banner da lente fica fora: é o
              aviso de "você está agindo pelo grupo" e precisa continuar à vista.
            -->
            <div
              class="app-top-menu"
              :class="{ recolhido: menuRecolhido }"
              :aria-hidden="menuRecolhido ? 'true' : undefined"
              @transitionend.self="onMenuTransicao"
            >
              <div ref="menuWrapEl" class="app-top-menu-inner">
                <TopMenu />
              </div>
            </div>
            <!--
              Lens banner — the loud "you are acting as the group" cue. The
              avatar swap alone is too quiet to prevent posting into the wrong
              ledger; this strip stays visible on every screen while the
              context is active.
            -->
            <div v-if="grupoContexto && !lensBannerOculto" class="lens-banner">
              <span class="lens-banner-texto">
                Atuando como <strong>{{ grupoContexto.nome }}</strong>
              </span>
              <button
                type="button"
                class="lens-banner-fechar"
                title="Ocultar aviso"
                aria-label="Ocultar aviso"
                @click="fecharLensBanner"
              >×</button>
            </div>
          </div>
          <!--
            Faixa do título (TituloSticky) e etiqueta de acesso (AcessoTag) das
            telas: filhos NORMAIS do flex, fora da área que rola e desliza
            (2026-10-23). Eram position:fixed dentro de #app-scroll — a cada
            arrasto entre abas o invólucro ganhava transform, virava o bloco de
            referência dos fixos e a faixa pulava; e o invólucro só podia virar
            camada na hora do gesto (a "travadinha" no primeiro movimento).
            Cada tela teleporta o seu para cá; vazios têm altura zero.
          -->
          <div id="app-titulo-slot" class="app-faixa-slot" />
          <!-- Filtro de período de Finanças (2026-10-27): logo abaixo do
               título, fixo como ele — a tela teleporta os botões e os
               seletores de data para cá. -->
          <div id="app-filtro-slot" class="app-faixa-slot" />
          <div id="app-acesso-slot" class="app-faixa-slot" />
          <div id="app-scroll" ref="scrollEl" class="app-scroll" @scroll.passive="onScrollConteudo">
            <!-- O invólucro é o que desliza no arrastar entre abas/sub-abas
                 (utils/swipePager.ts): segue o dedo, encaixa ao soltar e
                 anima a troca. #app-scroll corta o que sai pela lateral.
                 `swipe-page` o mantém como camada própria o tempo todo. -->
            <div ref="pagerEl" class="swipe-page" :class="{ telaPrincipal: showShell }">
              <RouterView />
            </div>
          </div>
          <div id="app-bottom-slot" class="app-bottom-slot" />
          <!-- App-wide photo lightbox (see FotoLightbox.vue): any carousel
               image click expands full-screen; mobile back closes it. -->
          <FotoLightbox />
          <!-- Convite de instalação do PWA (beforeinstallprompt / iOS manual). -->
          <ConviteInstalarApp />
          <!-- "É este arquivo mesmo?" — preview antes de subir comprovante
               (ver utils/confirmarArquivo.ts). -->
          <ConfirmarArquivo />
          <!-- Portão da lente: documento de identidade aprovado ou nada de
               agir pelo grupo (o servidor trava; este modal explica e coleta). -->
          <IdentidadeGate v-if="showShell" />
          <!-- Anúncio tocado antes de entrar: vai para o carrinho depois do login. -->
          <IntencaoDeCompra />
        </div>
      </n-dialog-provider>
    </n-message-provider>
  </n-config-provider>
</template>

<script setup lang="ts">
import { computed, ref, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { renovarPushSeAtivo } from './utils/push'
import { useRoute, RouterView } from 'vue-router'
import TopMenu from './components/TopMenu.vue'
import FotoLightbox from './components/FotoLightbox.vue'
import ConviteInstalarApp from './components/ConviteInstalarApp.vue'
import ConfirmarArquivo from './components/ConfirmarArquivo.vue'
import IdentidadeGate from './components/IdentidadeGate.vue'
import IntencaoDeCompra from './components/IntencaoDeCompra.vue'
import { darkTheme, type GlobalThemeOverrides } from 'naive-ui'
import { useAuthStore } from './stores/AuthStore'
import { grupoContexto } from './stores/GrupoContexto'
import { APP_TOP_RESIZED } from './utils/appTop'
import { decidirMenu, TRAVA_MS } from './utils/menuRecolhivel'
import { instalarSwipePager } from './utils/swipePager'

// Lens tint: in grupo context the whole app shifts from the brand green to a
// warm amber — the color IS the context indicator, on every button and tab.
const lensThemeOverrides = computed<GlobalThemeOverrides | undefined>(() =>
  grupoContexto.value
    ? {
        common: {
          primaryColor: '#e8a24a',
          primaryColorHover: '#f0b46a',
          primaryColorPressed: '#d18f35',
          primaryColorSuppl: '#e8a24a',
        },
      }
    : undefined,
)

// The lens banner can be dismissed for the current session. Deliberately NOT
// persisted: it exists to stop someone posting into the wrong ledger, so it
// comes back on a reload and on any change of lens — dismissing it silences the
// strip you just read, not the warning itself.
const lensBannerOculto = ref(false)
watch(grupoContexto, () => { lensBannerOculto.value = false })

async function fecharLensBanner() {
  lensBannerOculto.value = true
  // Strips that pin themselves to the bottom of this top block (TituloSticky,
  // UserProfile's sticky seller row) re-measure on mount and on window resize.
  // Losing the banner is neither, so say so explicitly once the DOM has
  // settled — otherwise they'd hang 26px low, over the gap the banner left.
  await nextTick()
  window.dispatchEvent(new Event(APP_TOP_RESIZED))
}

const authStore = useAuthStore()
const route = useRoute()
// Logged in AND not on a guest route (login). Keeps the menu off the login page
// even in the brief authenticated-but-not-yet-redirected window after sign-in.
const showShell = computed(() => authStore.isAuthenticated && !route.meta.requiresGuest)

// ── Menu que se recolhe com o scroll ─────────────────────────────────────────
// Rolar o conteúdo para baixo esconde o TopMenu e entrega sua altura à área de
// scroll; rolar para cima traz o menu de volta. A decisão (limiar, zona do
// topo, "há conteúdo suficiente abaixo?") está em utils/menuRecolhivel.ts.
const menuRecolhido = ref(false)
const scrollEl = ref<HTMLElement | null>(null)
const pagerEl = ref<HTMLElement | null>(null)
let desligarSwipePager: (() => void) | null = null
const menuWrapEl = ref<HTMLElement | null>(null)
let ultimoTop = 0
let travadoAte = 0

function onScrollConteudo() {
  const el = scrollEl.value
  if (!el || !showShell.value) return
  const top = el.scrollTop
  // Logo após recolher/mostrar, o navegador reajusta o scrollTop porque a área
  // mudou de altura; isso não é gesto — só realinha a referência.
  if (performance.now() < travadoAte) { ultimoTop = top; return }
  const { acao, referencia } = decidirMenu({
    top,
    max: el.scrollHeight - el.clientHeight,
    ultimoTop,
    recolhido: menuRecolhido.value,
    alturaMenu: menuWrapEl.value?.offsetHeight ?? 0,
  })
  ultimoTop = referencia
  if (acao === null) return
  menuRecolhido.value = acao === 'recolher'
  travadoAte = performance.now() + TRAVA_MS
}

// Fim da animação de altura: as faixas fixas que se medem contra `.app-top`
// (TituloSticky, AcessoTag) precisam reposicionar. TituloSticky já observa o
// bloco com ResizeObserver; AcessoTag só ouve este evento.
function onMenuTransicao() {
  window.dispatchEvent(new Event(APP_TOP_RESIZED))
}

// Trocar de tela começa com o menu à vista — é nele que a pessoa se orienta.
watch(() => route.fullPath, () => {
  menuRecolhido.value = false
  ultimoTop = scrollEl.value?.scrollTop ?? 0
})

// Pin the app-shell height to the visually-visible viewport. visualViewport
// reports the real visible area (excluding the collapsing browser toolbar, the
// system nav bar, and any open keyboard); CSS 100dvh/100vh can transiently
// overshoot it on Chrome for Android, which clipped the bottom bar. Kept in
// sync on the events that change that height.
function syncViewportHeight() {
  const h = window.visualViewport?.height ?? window.innerHeight
  document.documentElement.style.setProperty('--app-vh', `${h}px`)
  // Deslocamento do topo da área visível em relação ao layout: com o teclado
  // aberto o Chrome (Android) pode "panorâmicar" a janela visual para baixo
  // dentro do layout, e um elemento fixed em top:0 sai da tela. Os modais do
  // Naive (style.css) usam este valor para se manterem na área visível.
  document.documentElement.style.setProperty('--app-vv-top', `${window.visualViewport?.offsetTop ?? 0}px`)
}

const vv = typeof window !== 'undefined' ? window.visualViewport : null

onMounted(() => {
  syncViewportHeight()
  desligarSwipePager = instalarSwipePager(pagerEl.value)
  // Se o invólucro for recriado, o motor passa a deslizar o novo.
  watch(pagerEl, (el) => { if (el) instalarSwipePager(el) })
  vv?.addEventListener('resize', syncViewportHeight)
  vv?.addEventListener('scroll', syncViewportHeight)
  window.addEventListener('resize', syncViewportHeight)
  window.addEventListener('orientationchange', syncViewportHeight)
  // Push já autorizado neste navegador: re-registra a assinatura para o
  // usuário logado (endpoints rotacionam; a conta pode ter trocado). Nunca
  // pede permissão — isso só acontece por gesto, no convite de Vendas feitas.
  if (authStore.sessionToken) void renovarPushSeAtivo()
})

onBeforeUnmount(() => {
  desligarSwipePager?.()
  desligarSwipePager = null
  vv?.removeEventListener('resize', syncViewportHeight)
  vv?.removeEventListener('scroll', syncViewportHeight)
  window.removeEventListener('resize', syncViewportHeight)
  window.removeEventListener('orientationchange', syncViewportHeight)
})
</script>

<style scoped lang="sass">
// Lens banner: warm amber strip matching the group-context theme tint. Sized to
// the app's content column — same 100vw / 45rem pair TopMenu's `.container` and
// TituloSticky use — so it lines up with the menu above it instead of bleeding
// the full window width on a desktop.
.lens-banner
  position: relative
  box-sizing: border-box
  width: 100vw
  margin: 0 auto
  display: flex
  align-items: center
  justify-content: center
  background: rgba(232, 162, 74, 0.18)
  border: none
  color: #f0c288
  font-size: 0.8rem
  // Right padding clears the × so a long grupo name can't run under it.
  padding: 3px 32px

  @media (min-width: 640px)
    width: 45rem

.lens-banner-texto
  text-align: center
  overflow: hidden
  text-overflow: ellipsis
  white-space: nowrap

// Absolutely placed so the text stays centred on the strip rather than being
// pushed off-centre by the button's width.
.lens-banner-fechar
  position: absolute
  top: 50%
  right: 4px
  transform: translateY(-50%)
  display: flex
  align-items: center
  justify-content: center
  // Comfortably tappable without making the strip taller — the box overflows
  // the 3px padding band, which is empty either side of the text anyway.
  width: 28px
  height: 28px
  border: none
  background: none
  color: inherit
  font-size: 1.05rem
  line-height: 1
  cursor: pointer
  opacity: 0.75
  touch-action: manipulation
  -webkit-tap-highlight-color: transparent

  &:hover
    opacity: 1

.app-shell
  display: flex
  flex-direction: column
  // `--app-vh` is set from window.visualViewport.height (see script) so the
  // shell matches the *actually-visible* area. Chrome for Android reports
  // 100dvh/100vh taller than the visible viewport during toolbar/system-bar
  // transitions; with `overflow: hidden` that pushed the last flex child (the
  // teleported bottom bar) below the fold and clipped it — the intermittent
  // "hidden bottom menu". 100vh/100dvh remain as fallbacks before the script
  // runs or where visualViewport is unavailable.
  height: 100vh
  height: 100dvh
  height: var(--app-vh, 100dvh)
  overflow: hidden

// TopMenu wrapper — fixed-height top of the shell.
.app-top
  flex: 0 0 auto

// Recolhimento do menu: grid-template-rows 1fr→0fr anima até zero sem precisar
// saber a altura. O inner tem min-height 0 + overflow hidden para encolher
// junto; os popovers do menu são teleportados para o body, então não cortam.
.app-top-menu
  display: grid
  grid-template-rows: 1fr
  transition: grid-template-rows 0.25s ease
  @media (prefers-reduced-motion: reduce)
    transition: none

  &.recolhido
    grid-template-rows: 0fr

.app-top-menu-inner
  min-height: 0
  overflow: hidden

// The single scroll surface. `min-height: 0` lets it shrink within the flex
// column so its own overflow scrolls (instead of the column overflowing).
.app-scroll
  flex: 1 1 auto
  min-height: 0
  overflow-y: auto
  overflow-x: hidden
  -webkit-overflow-scrolling: touch
  // O navegador cuida do pan vertical sozinho (sem esperar o JS); o pan
  // horizontal fica para o motor do arrastar (swipePager.ts), que cancela o
  // touchmove quando trava na horizontal.
  touch-action: pan-y pinch-zoom

// Teleport landing zone for per-view bottom bars. Zero height when empty.
.app-bottom-slot
  flex: 0 0 auto

// Faixa do título e etiqueta de acesso (2026-10-23): fora da área que desliza.
.app-faixa-slot
  flex: 0 0 auto

// O invólucro que desliza é camada própria o tempo todo: promover só no
// gesto custava uma pintura inteira no primeiro movimento (a travadinha).
// Sem position:fixed lá dentro (ver os slots acima), isto não muda nada.
.swipe-page
  will-change: transform

$tablet: 640px
$desktop: 900px

@media (max-width: $tablet)
  .telaPrincipal
    width: 100vw

@media (min-width: $tablet)
  .telaPrincipal
    width: 90vw
    margin: auto

@media (min-width: $desktop)
  .telaPrincipal
    width: 80vw
    margin: auto
</style>
