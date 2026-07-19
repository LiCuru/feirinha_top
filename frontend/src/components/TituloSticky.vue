<template>
  <!--
    View title that leaves a compact copy of itself pinned under the top menu
    once the real heading scrolls away — the same affordance UserProfile gives
    the seller header, so "where am I" survives a long scroll on every screen
    that has a title.

    The real heading goes in the default slot and keeps the host view's own
    scoped styling (slot content compiles in the parent's scope). Only the
    pinned copy is styled here, and it is deliberately a compact strip rather
    than a clone of the h1 — a full-size heading pinned to the viewport eats
    too much of a phone screen.
  -->
  <div ref="ancora">
    <slot />
  </div>

  <transition name="titulo-sticky-fade">
    <div
      v-if="fixado"
      class="titulo-sticky"
      :style="{ top: menuHeight + 'px' }"
      @click="scrollTop"
    >
      <span class="titulo-sticky-texto">{{ texto }}</span>
    </div>
  </transition>
</template>

<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from 'vue'

defineProps<{
  /** Plain-text form of the heading, rendered in the pinned strip. */
  texto: string
}>()

const ancora = ref<HTMLElement | null>(null)
const fixado = ref(false)
// Measured top-menu height so the strip pins to its exact bottom edge. The menu
// is a flex child of the app shell (App.vue) whose height changes with whatever
// each view teleports into its icons row, so a hardcoded offset would sit wrong
// on exactly the views that teleport a sub-tab strip.
const menuHeight = ref(0)
let observer: IntersectionObserver | null = null

function measureMenu() {
  const el = document.querySelector('.containerDoContainer') as HTMLElement | null
  menuHeight.value = el ? el.getBoundingClientRect().height : 0
}

function scrollTop() {
  // The app scrolls inside #app-scroll (App.vue flex shell), not the window.
  const el = document.getElementById('app-scroll')
  if (el) el.scrollTo({ top: 0, behavior: 'smooth' })
  else window.scrollTo({ top: 0, behavior: 'smooth' })
}

onMounted(() => {
  measureMenu()
  if (!ancora.value) return
  observer = new IntersectionObserver(
    ([entry]) => { fixado.value = !entry?.isIntersecting },
    // Scrolling happens inside #app-scroll, so observe relative to it. The top
    // menu sits above that container, hence no top rootMargin.
    { root: document.getElementById('app-scroll'), threshold: 0 },
  )
  observer.observe(ancora.value)
  window.addEventListener('resize', measureMenu)
  window.addEventListener('orientationchange', measureMenu)
})

onBeforeUnmount(() => {
  observer?.disconnect()
  window.removeEventListener('resize', measureMenu)
  window.removeEventListener('orientationchange', measureMenu)
})
</script>

<style scoped lang="sass">
$tablet: 640px

// Mirrors UserProfile's `.sticky-seller` geometry so the two read as the same
// affordance: full-bleed dark strip on phones, capped to the app's content
// width on tablet and up.
.titulo-sticky
  position: fixed
  left: 50%
  transform: translateX(-50%)
  width: 100vw
  z-index: 999
  display: flex
  align-items: center
  justify-content: center
  padding: 6px 14px
  background-color: rgb(24, 24, 28)
  border-bottom: 1px solid rgba(255, 255, 255, 0.1)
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

.titulo-sticky-fade-enter-active,
.titulo-sticky-fade-leave-active
  transition: opacity 0.18s ease, transform 0.18s ease

.titulo-sticky-fade-enter-from,
.titulo-sticky-fade-leave-to
  opacity: 0
  transform: translate(-50%, -6px)
</style>
