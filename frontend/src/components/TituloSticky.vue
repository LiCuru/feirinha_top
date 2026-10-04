<template>
  <!--
    Compact title strip, PERMANENTLY pinned just beneath the top menu. It used
    to appear only after the real in-flow heading scrolled away; now the strip
    IS the title — views pass no visible heading of their own, only the `texto`.

    The strip is position:fixed (out of flow), so the in-flow spacer below
    reserves an equal height and keeps the first row of content from hiding
    under the strip at scroll-top. Tapping the strip returns to the top.
  -->
  <div class="titulo-sticky-spacer" :style="{ height: alturaFaixa + 'px' }" aria-hidden="true" />

  <div
    ref="faixa"
    class="titulo-sticky"
    :style="{ top: menuHeight + 'px' }"
    @click="scrollTop"
  >
    <IconeAba v-if="icone" :nome="icone" class="titulo-sticky-icone" />
    <span class="titulo-sticky-texto">{{ texto }}</span>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { APP_TOP_RESIZED, appTopEl, appTopHeight } from '../utils/appTop'
import IconeAba, { type NomeIconeAba } from './IconeAba.vue'

defineProps<{
  /** The heading text, rendered in the pinned strip. */
  texto: string
  /** Glifo da aba do top menu a que esta tela pertence, antes do texto. */
  icone?: NomeIconeAba
}>()

const faixa = ref<HTMLElement | null>(null)
// Measured height of the app's whole top block so the strip pins to its exact
// bottom edge. That block is a flex child of the app shell (App.vue) whose
// height changes with whatever each view teleports into the icons row, so a
// hardcoded offset would sit wrong on exactly the views that teleport a
// sub-tab strip.
//
// `.app-top`, NOT `.containerDoContainer`: in grupo context the top block also
// holds the "Atuando como <grupo>" lens banner *below* the menu. Measuring only
// the menu parked this strip — opaque, z-index 15 — squarely on top of that
// banner, which is what hid it.
const menuHeight = ref(0)
// The strip's own rendered height, mirrored into the in-flow spacer.
const alturaFaixa = ref(0)
let topoObserver: ResizeObserver | null = null

function medir() {
  menuHeight.value = appTopHeight()
  alturaFaixa.value = faixa.value?.offsetHeight ?? 0
}

function scrollTop() {
  // The app scrolls inside #app-scroll (App.vue flex shell), not the window.
  const el = document.getElementById('app-scroll')
  if (el) el.scrollTo({ top: 0, behavior: 'smooth' })
  else window.scrollTo({ top: 0, behavior: 'smooth' })
}

onMounted(async () => {
  // Wait a tick so the strip is laid out before we read its height.
  await nextTick()
  medir()
  // The top block grows and shrinks under us — a view teleporting its sub-tab
  // strip into the icons row, the lens banner appearing. Watching it beats
  // re-measuring only on resize, which misses both.
  const topo = appTopEl()
  if (topo && typeof ResizeObserver !== 'undefined') {
    topoObserver = new ResizeObserver(() => medir())
    topoObserver.observe(topo)
  }
  window.addEventListener('resize', medir)
  window.addEventListener('orientationchange', medir)
  // Explicit signal for height changes `resize` can't see (the lens banner
  // being dismissed). Belt-and-braces with the observer above.
  window.addEventListener(APP_TOP_RESIZED, medir)
})

onBeforeUnmount(() => {
  topoObserver?.disconnect()
  topoObserver = null
  window.removeEventListener('resize', medir)
  window.removeEventListener('orientationchange', medir)
  window.removeEventListener(APP_TOP_RESIZED, medir)
})
</script>

<style scoped lang="sass">
$tablet: 640px

// In-flow placeholder that reserves the fixed strip's height. Zero content, so
// only the inline `height` matters.
.titulo-sticky-spacer
  flex: none
  width: 100%

// Mirrors NavVisitante's `.nav-visitante-faixa` geometry so the two read as the same
// affordance: full-bleed dark strip on phones, capped to the app's content
// width on tablet and up.
.titulo-sticky
  position: fixed
  left: 50%
  transform: translateX(-50%)
  width: 100vw
  // Above scrolling content, but below AcessoTag (z 20). The two no longer
  // share a band — the badge measures this strip's height and starts below it —
  // so the ordering is now only a safety net for the frame before that
  // measurement lands.
  z-index: 15
  display: flex
  align-items: center
  justify-content: center
  padding: 6px 14px
  background-color: rgb(24, 24, 28)
  cursor: pointer
  gap: 8px
  @media (min-width: $tablet)
    width: 45rem

// Mesmo tom do texto; 1.1em para o glifo ler no mesmo peso da fonte 600.
.titulo-sticky-icone
  font-size: 1.1em
  color: rgba(255, 255, 255, 0.85)

.titulo-sticky-texto
  font-weight: 600
  font-size: 0.9rem
  color: rgba(255, 255, 255, 0.85)
  white-space: nowrap
  overflow: hidden
  text-overflow: ellipsis
</style>
