<template>
  <!--
    App-wide photo lightbox. Mounted ONCE in App.vue; a document-level click
    listener (capture phase) opens any image inside an n-carousel full-screen,
    so every carousel — produto cards, detail-modal galleries, create-modal
    previews, and any future one — gets the behaviour without per-carousel
    wiring. The mobile back button closes it (useBackButtonClose), as does
    tapping anywhere or the ✕.

    Opt-in outside carousels: any <img data-lightbox> (e.g. the comprovantes
    do Pix in Meus repasses) opens the same way — one lightbox, one Back
    behaviour, everywhere a photo is tapped.

    Opt-outs: slides marked `data-sem-lightbox`, and the produto card's
    provenance slides (`.produto-prov-slide`) — those are labelled "Ver
    atividade" (plantio / colheita / fabricação) CTAs whose click must keep
    navigating.
  -->
  <Teleport to="body">
    <div v-if="aberto" class="lightbox" role="dialog" aria-modal="true" @click="fechar">
      <img class="lightbox-img" :src="src" alt="" />
      <button class="lightbox-fechar" type="button" title="Fechar" @click.stop="fechar">✕</button>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { useBackButtonClose } from '../utils/backButtonClose'

const aberto = ref(false)
const src = ref('')

// Mobile/system back closes the lightbox instead of navigating. Registering
// through the shared helper also puts it on the modal STACK, so a lightbox
// opened over a detail modal closes first and the modal underneath survives.
useBackButtonClose(aberto)

function fechar() { aberto.value = false }

function onDocumentClick(e: MouseEvent) {
  if (aberto.value) return
  const alvo = e.target as HTMLElement | null
  if (!alvo || alvo.tagName !== 'IMG') return
  // Images living inside a carousel, or explicitly opted in; honour the opt-outs.
  if (!alvo.closest('.n-carousel') && !alvo.hasAttribute('data-lightbox')) return
  if (alvo.closest('[data-sem-lightbox]') || alvo.closest('.produto-prov-slide')) return
  const url = (alvo as HTMLImageElement).currentSrc || (alvo as HTMLImageElement).src
  if (!url) return
  // Capture phase + stop: the slide underneath may have its own click
  // navigation (e.g. ProdutoCard's ver-produto) — the photo tap now means
  // "see the photo"; the card's title still navigates.
  e.preventDefault()
  e.stopPropagation()
  src.value = url
  aberto.value = true
}

onMounted(() => document.addEventListener('click', onDocumentClick, { capture: true }))
onBeforeUnmount(() => document.removeEventListener('click', onDocumentClick, { capture: true }))
</script>

<style scoped lang="sass">
.lightbox
  position: fixed
  inset: 0
  // Above naive's modals (n-modal containers sit around z 2000+), so a photo
  // inside a detail modal still expands on top of it.
  z-index: 4000
  display: flex
  align-items: center
  justify-content: center
  background-color: rgba(0, 0, 0, 0.92)
  cursor: zoom-out

.lightbox-img
  max-width: 100vw
  max-height: 100vh
  object-fit: contain

.lightbox-fechar
  position: absolute
  top: max(12px, env(safe-area-inset-top))
  right: 16px
  width: 40px
  height: 40px
  border: none
  border-radius: 50%
  background: rgba(255, 255, 255, 0.12)
  color: #fff
  font-size: 1.2rem
  line-height: 1
  cursor: pointer
</style>
