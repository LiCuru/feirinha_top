<template>
  <!--
    Compact title strip just beneath the top menu. Since 2026-10-23 it is a
    normal flex child of the app shell: each view teleports its strip into
    `#app-titulo-slot` (App.vue), between the top block and #app-scroll. It
    used to be position:fixed inside the scroll area with an in-flow spacer —
    every horizontal swipe gave the scrolling wrapper a transform, which made
    it the containing block of the fixed strip (the strip jumped), and kept the
    wrapper from being a permanent compositor layer (the stutter on the first
    move). Views still pass only `texto` (+ `icone`); tapping returns to the top.

    Without the slot (logged-out shells, component tests) it renders in place.
  -->
  <Teleport :to="alvo ?? 'body'" :disabled="!alvo">
    <div class="titulo-sticky" @click="scrollTop">
      <IconeAba v-if="icone" :nome="icone" class="titulo-sticky-icone" />
      <span class="titulo-sticky-texto">{{ texto }}</span>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import IconeAba, { type NomeIconeAba } from './IconeAba.vue'

defineProps<{
  /** The heading text, rendered in the strip. */
  texto: string
  /** Glifo da aba do top menu a que esta tela pertence, antes do texto. */
  icone?: NomeIconeAba
}>()

const TITULO_SLOT_ID = 'app-titulo-slot'
// Resolvido uma vez, na montagem: o slot é parte da casca (App.vue) e existe
// antes de qualquer tela montar. Sem ele, fica no lugar.
const alvo = typeof document !== 'undefined' && document.getElementById(TITULO_SLOT_ID) ? `#${TITULO_SLOT_ID}` : null

function scrollTop() {
  // The app scrolls inside #app-scroll (App.vue flex shell), not the window.
  const el = document.getElementById('app-scroll')
  if (el) el.scrollTo({ top: 0, behavior: 'smooth' })
  else window.scrollTo({ top: 0, behavior: 'smooth' })
}
</script>

<style scoped lang="sass">
$tablet: 640px

// Mirrors NavVisitante's `.nav-visitante-faixa` geometry so the two read as the
// same affordance: full-bleed dark strip on phones, capped to the app's
// content width on tablet and up.
.titulo-sticky
  width: 100%
  display: flex
  align-items: center
  justify-content: center
  padding: 6px 14px
  background-color: rgb(24, 24, 28)
  cursor: pointer
  gap: 8px
  @media (min-width: $tablet)
    width: 45rem
    margin: 0 auto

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
