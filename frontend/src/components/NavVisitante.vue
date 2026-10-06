<template>
  <!--
    Pinned top block of a public page (/u/:slug, /g/:slug). Sticky to the top
    of #app-scroll (the app's only scroll surface), it holds:

      · logged out — the Entrar / Feirinha / Usuários nav, so the page reads as
        part of the tab the visitor came from (`?from=usuarios`, set by the
        Usuários directory and carried between profiles, highlights that tab;
        everything else reads as Feirinha);
      · always — a compact identity strip (the `faixa` slot: avatar + name),
        absolutely positioned at this block's BOTTOM edge and only shown once
        the page's full header (`cabecalho`) has scrolled away. Tapping it
        returns to the top.

    The strip used to be position:fixed with a `top` measured from the nav
    bar's height. On phones that measurement and the real sticky edge
    disagreed by a few px and a strip of scrolling content showed through the
    seam. Anchoring it to the block itself needs no measurement: it is glued
    to whatever this block's bottom edge actually is — the nav when logged
    out, the top of the scroll area (right under the TopMenu) when logged in,
    where this block is a zero-height anchor.

    Must sit OUTSIDE any n-config-provider in the parent — the provider
    renders a real wrapping <div>, and a sticky element can only travel within
    its parent's box (same trap Login.vue documents on its .login-topbar).
  -->
  <div class="nav-visitante" :class="{ 'is-visitante': !authStore.isAuthenticated, recolhido: recolhido && !authStore.isAuthenticated }">
    <!-- Deslogado, a barra se recolhe ao rolar para baixo e volta ao rolar
         para cima, como o TopMenu logado (useMenuRecolhivel): grid 1fr→0fr
         anima a altura sem medir nada. A faixa de identidade, presa à borda
         de baixo do bloco, continua à vista com a barra recolhida. -->
    <div v-if="!authStore.isAuthenticated" class="nav-visitante-recolhivel" :aria-hidden="recolhido ? 'true' : undefined">
      <div ref="abasEl" class="nav-visitante-abas-inner">
        <n-config-provider :theme="darkTheme">
          <div class="nav-visitante-abas">
            <n-tabs :value="aba" type="line" justify-content="space-evenly" @update:value="irParaAba">
              <n-tab-pane name="entrar" tab="Entrar" />
              <n-tab-pane name="produtos">
                <template #tab>
                  <!-- Marca do app (a mesma da aba Mercado do TopMenu logado)
                       ao lado do nome — a vitrine é a cara da Feirinha Top. -->
                  <!-- Num perfil de pessoa ou de grupo esta aba já é a ativa, e o
                       n-tabs não emite nada ao tocar na aba ativa — o toque não
                       levava a lugar nenhum. O click direto manda à feirinha geral. -->
                  <span class="aba-marca" @click="irParaAba('produtos')"><IconeAba nome="mercado" /> Feirinha Top</span>
                </template>
              </n-tab-pane>
              <n-tab-pane name="usuarios" tab="Usuários" />
            </n-tabs>
          </div>
        </n-config-provider>
      </div>
    </div>
    <transition name="faixa-fade">
      <div v-if="mostrarFaixa" class="nav-visitante-faixa" @click="scrollTop">
        <slot name="faixa" />
      </div>
    </transition>
  </div>
</template>

<script setup lang="ts">
import { ref, watch, onMounted, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import { darkTheme } from 'naive-ui'
import { useAuthStore } from '../stores/AuthStore'
import IconeAba from './IconeAba.vue'
import { useMenuRecolhivel } from '../utils/useMenuRecolhivel'

const props = defineProps<{
  /** Which logged-out tab this page is nested under. */
  aba: 'produtos' | 'usuarios'
  /** The page's full header; the strip shows once it has scrolled out of view. */
  cabecalho?: HTMLElement | null
}>()

const router = useRouter()
const authStore = useAuthStore()

// Recolher/mostrar com o scroll — só deslogado (logado é o TopMenu que recolhe).
const abasEl = ref<HTMLElement | null>(null)
const { recolhido } = useMenuRecolhivel(abasEl, () => !authStore.isAuthenticated)

// Returns to the login screen with the right tab selected, so the public page
// reads as part of the Feirinha/Usuários browsing experience.
function irParaAba(v: string | number) {
  router.push({ name: 'login', query: { tab: v } })
}

function scrollTop() {
  // The app scrolls inside #app-scroll (App.vue), not the window.
  const el = document.getElementById('app-scroll')
  if (el) el.scrollTo({ top: 0, behavior: 'smooth' })
  else window.scrollTo({ top: 0, behavior: 'smooth' })
}

// ── Identity strip ─────────────────────────────────────────────────────────
// Fades in once the header leaves the scroll area, so who-you're-looking-at
// stays anchored during a long product scroll without permanently eating
// screen space.
const mostrarFaixa = ref(false)
let observer: IntersectionObserver | null = null
function observar(el: HTMLElement | null | undefined) {
  observer?.disconnect()
  observer = null
  mostrarFaixa.value = false
  if (!el) return
  observer = new IntersectionObserver(
    ([entry]) => { if (entry) mostrarFaixa.value = !entry.isIntersecting },
    // Scrolling happens inside #app-scroll (App.vue flex shell), so observe
    // relative to it. TopMenu sits above that container, so no top rootMargin.
    { root: document.getElementById('app-scroll'), threshold: 0 },
  )
  observer.observe(el)
}
watch(() => props.cabecalho, observar)

// ── Swipe between the logged-out nav tabs ──────────────────────────────────
// TopMenu owns document-level swipe navigation, but it only mounts for
// authenticated users — so public pages need their own handlers when logged
// out. Mirrors Login.vue: the tabs lay out as a flat strip [entrar | produtos
// | usuarios]; a qualifying swipe steps ±1 from the tab this page is nested
// under (`aba`), landing back on the login screen with that tab selected.
const NAV_TABS = ['entrar', 'produtos', 'usuarios'] as const
let swipeStartX = 0
let swipeStartY = 0
let swipeBlocked = false

function hasHorizontalScroll(el: Element | null): boolean {
  while (el && el !== document.body) {
    const { overflowX } = getComputedStyle(el)
    if ((overflowX === 'auto' || overflowX === 'scroll') && el.scrollWidth > el.clientWidth) return true
    el = el.parentElement
  }
  return false
}

// n-carousel (the produto cards' photo slides) swipes via transforms, not
// scroll, so block tab-swipe there too.
function startedInsideCarousel(el: Element | null): boolean {
  while (el && el !== document.body) {
    if (el.classList && el.classList.contains('n-carousel')) return true
    el = el.parentElement
  }
  return false
}

function onSwipeStart(e: TouchEvent) {
  const t = e.touches[0]
  if (!t) return
  swipeStartX = t.clientX
  swipeStartY = t.clientY
  const target = e.target as Element
  swipeBlocked = hasHorizontalScroll(target)
    || startedInsideCarousel(target)
    || !!document.querySelector('.n-modal-mask')
}

function onSwipeEnd(e: TouchEvent) {
  // Authenticated viewers get TopMenu's own swipe navigation; don't double-handle.
  if (authStore.isAuthenticated || swipeBlocked) return
  const t = e.changedTouches[0]
  if (!t) return
  const dx = t.clientX - swipeStartX
  const dy = t.clientY - swipeStartY
  if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy)) return
  const idx = NAV_TABS.indexOf(props.aba)
  if (idx === -1) return
  const next = dx < 0 && idx < NAV_TABS.length - 1 ? NAV_TABS[idx + 1] : dx > 0 && idx > 0 ? NAV_TABS[idx - 1] : undefined
  if (next !== undefined) irParaAba(next)
}

onMounted(() => {
  observar(props.cabecalho)
  document.addEventListener('touchstart', onSwipeStart, { passive: true })
  document.addEventListener('touchend', onSwipeEnd, { passive: true })
})
onBeforeUnmount(() => {
  observer?.disconnect()
  document.removeEventListener('touchstart', onSwipeStart)
  document.removeEventListener('touchend', onSwipeEnd)
})
</script>

<style scoped lang="sass">
$tablet: 640px

// Logged in this is a zero-height anchor: no padding, no background, nothing
// in flow — the strip is the only thing inside, and it is out of flow. Its
// sticky edge is the top of the scroll area, i.e. right under the TopMenu.
//
// Logged out (.is-visitante) it is the Entrar / Feirinha / Usuários bar, the
// same shape as the login screen's .login-topbar: the negative top margin
// cancels the page's 20px top padding so the bar reaches the actual top;
// opaque background (the app's rgb(24,24,28) body colour) so content doesn't
// show through.
.nav-visitante
  position: sticky
  top: 0
  z-index: 1000
  &.is-visitante
    margin: -20px 0 12px
    background: rgb(24, 24, 28)

// Recolhimento (deslogado): grid-template-rows 1fr→0fr anima até zero sem
// saber a altura; o inner (com o padding da barra) encolhe junto.
.nav-visitante-recolhivel
  display: grid
  grid-template-rows: 1fr
  transition: grid-template-rows 0.25s ease
  @media (prefers-reduced-motion: reduce)
    transition: none
  .nav-visitante.recolhido &
    grid-template-rows: 0fr

// Sem padding aqui: com 0fr o padding ainda ocuparia altura. Ele fica no
// bloco das abas, que encolhe junto.
.nav-visitante-abas-inner
  min-height: 0
  overflow: hidden

.nav-visitante-abas
  width: 100%
  max-width: 400px
  margin: 0 auto
  padding: 0.75rem 1rem
  box-sizing: content-box

  :deep(.n-tabs-tab)
    padding-left: 18px
    padding-right: 18px

  // Ícone da marca ao lado de "Feirinha Top": segue a cor e o tamanho do rótulo.
  .aba-marca
    display: inline-flex
    align-items: center
    gap: 0.35em
    .icone-aba
      font-size: 1.25em

// Compact identity strip, glued to the bottom edge of the sticky block — no
// measured offset, so no seam. Full-bleed on phones, capped to the app's
// content width on tablet and up (mirrors TituloSticky so the two read as the
// same affordance across the app).
.nav-visitante-faixa
  position: absolute
  top: 100%
  left: 50%
  transform: translateX(-50%)
  width: 100vw
  display: flex
  align-items: center
  justify-content: center
  gap: 8px
  padding: 6px 14px
  background-color: rgb(24, 24, 28)
  border-bottom: 1px solid rgba(255, 255, 255, 0.1)
  cursor: pointer
  @media (min-width: $tablet)
    width: 45rem

// Name inside the strip — slotted from the parent, hence :deep.
:deep(.nav-visitante-nome)
  font-weight: 600
  font-size: 0.9rem
  color: rgba(255, 255, 255, 0.85)
  white-space: nowrap
  overflow: hidden
  text-overflow: ellipsis

.faixa-fade-enter-active,
.faixa-fade-leave-active
  transition: opacity 0.18s ease, transform 0.18s ease

.faixa-fade-enter-from,
.faixa-fade-leave-to
  opacity: 0
  transform: translate(-50%, -6px)
</style>
