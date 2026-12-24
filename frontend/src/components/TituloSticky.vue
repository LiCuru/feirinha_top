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
.titulo-sticky
  display: flex
  align-items: center
  justify-content: center
  cursor: pointer
  gap: 8px
  width: min(45rem, 100% - 24px)
  margin: 4px auto 0
  padding: 8px 10px
  background: var(--janela-fundo)
  border: 1px solid var(--janela-borda)
  border-top: 3px solid var(--janela-destaque)
  border-radius: 12px
  color: var(--janela-destaque)
  font: 600 clamp(.95rem, 4.5vw, 1.22rem)/1.3 var(--janela-fonte)
  letter-spacing: -.025em
  .titulo-sticky-icone
    font-size: 1.1em
  .titulo-sticky-texto
    font: inherit
    text-align: center
    display: -webkit-box
    -webkit-box-orient: vertical
    -webkit-line-clamp: 2
    overflow: hidden
    overflow-wrap: anywhere
</style>
