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
    <span class="titulo-sticky-texto">{{ texto }}</span>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, nextTick } from 'vue'

defineProps<{
  /** The heading text, rendered in the pinned strip. */
  texto: string
}>()

const faixa = ref<HTMLElement | null>(null)
// Measured top-menu height so the strip pins to its exact bottom edge. The menu
// is a flex child of the app shell (App.vue) whose height changes with whatever
// each view teleports into its icons row, so a hardcoded offset would sit wrong
// on exactly the views that teleport a sub-tab strip.
const menuHeight = ref(0)
// The strip's own rendered height, mirrored into the in-flow spacer.
const alturaFaixa = ref(0)

function medir() {
  const menu = document.querySelector('.containerDoContainer') as HTMLElement | null
  menuHeight.value = menu ? menu.getBoundingClientRect().height : 0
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
  window.addEventListener('resize', medir)
  window.addEventListener('orientationchange', medir)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', medir)
  window.removeEventListener('orientationchange', medir)
})
</script>

<style scoped lang="sass">
$tablet: 640px

// In-flow placeholder that reserves the fixed strip's height. Zero content, so
// only the inline `height` matters.
.titulo-sticky-spacer
  flex: none
  width: 100%

// Mirrors UserProfile's `.sticky-seller` geometry so the two read as the same
// affordance: full-bleed dark strip on phones, capped to the app's content
// width on tablet and up.
.titulo-sticky
  position: fixed
  left: 50%
  transform: translateX(-50%)
  width: 100vw
  // Above scrolling content, but BELOW AcessoTag (z 20) so a screen's access
  // badge (top-right, same band) stays visible over the strip instead of being
  // covered by it.
  z-index: 15
  display: flex
  align-items: center
  justify-content: center
  padding: 6px 14px
  background-color: rgb(24, 24, 28)
  cursor: pointer
  @media (min-width: $tablet)
    width: 45rem

.titulo-sticky-texto
  font-weight: 600
  font-size: 0.9rem
  color: rgba(255, 255, 255, 0.85)
  white-space: nowrap
  overflow: hidden
  text-overflow: ellipsis
</style>
