<template>
  <!--
    Access tag — the "what may I do on this screen" badge, pinned to the
    top-right rather than sitting inline next to a title. Inline, a long
    grupo/section name pushed the tag around (and the tag pushed the centred
    title off-centre); pinned, the two never contend for the same row.

    It sits BENEATH the pinned title strip (TituloSticky), not over it: `top`
    clears the strip's measured height, so the badge starts where the title ends
    instead of floating across it. On a screen with no strip it falls back to
    the top of the scroll area.

    Being fixed, the badge is out of flow and would otherwise sit on top of the
    view's first row of content — so, exactly as TituloSticky does for its
    strip, an in-flow spacer reserves an equal band and pushes the content
    clear. The spacer only exists when the badge does.

    Renders nothing outside a grupo lens: in the personal context there are no
    grants to report, and nothing to disambiguate.

    `semAcesso` is the third state: the person IS under a lens, the grants
    are known, and they hold nothing on this surface — say so in words
    ("Você não tem acesso") instead of leaving the screen unlabeled. The
    caller decides (it knows which funcionalidade the surface is), so the
    personal context and the still-loading state never show it.
  -->
  <template v-if="nivel || semAcesso">
    <div class="acesso-tag-spacer" :style="{ height: alturaReservada + 'px' }" aria-hidden="true" />

    <n-tag
      ref="tagRef"
      class="acesso-tag"
      :class="{ 'acesso-tag--sem': !nivel && semAcesso }"
      :style="{ top: tagTop }"
      :type="nivel === 'gerenciar' ? 'success' : nivel ? 'info' : 'error'"
      size="small"
    >
      {{ rotulo }}
    </n-tag>
  </template>
</template>

<script setup lang="ts">
import { computed, ref, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { NTag } from 'naive-ui'
import { APP_TOP_RESIZED } from '../utils/appTop'
import type { NivelAcesso } from '../stores/GrupoPermissoes'

const props = withDefaults(defineProps<{
  /**
   * Effective access on the surface. `null` hides the tag entirely — pass the
   * result of `acessoDe(...)` straight through.
   */
  nivel: NivelAcesso
  /** Overrides the default wording (used by the "aprovar" surfaces). */
  rotuloGerenciar?: string
  rotuloVisualizar?: string
  /** Under a lens with NO grant on this surface: show "Você não tem acesso" — always this wording. */
  semAcesso?: boolean
}>(), {
  rotuloGerenciar: 'Você pode gerenciar',
  rotuloVisualizar: 'Você pode visualizar',
  semAcesso: false,
})

const rotulo = computed(() =>
  props.nivel === 'gerenciar' ? props.rotuloGerenciar
    : props.nivel === 'visualizar' ? props.rotuloVisualizar
    : 'Você não tem acesso',
)

// The tag is position:fixed, so its `top` has to clear two things:
//
//  1. the top menu — a normal flex child of the app shell (App.vue), not a
//     fixed bar, whose height varies with what each view teleports into its
//     icons row. Measuring where #app-scroll actually starts gives that offset
//     exactly, instead of the hardcoded clearances scattered around the views;
//  2. the pinned title strip, which is fixed in that same band. Adding its
//     height is what puts the badge BELOW the title rather than across it.
const tagTop = ref('5.5rem')

/** Breathing space above and below the badge. */
const GAP = 8

// Height the in-flow spacer reserves: the gap, the badge itself, and a second
// gap so the view's first row doesn't butt against it. Derived from the same
// GAP as `tagTop`, so the reserved band and the badge's actual position cannot
// drift apart.
const alturaReservada = ref(0)

const tagRef = ref<{ $el?: HTMLElement } | null>(null)
let observer: ResizeObserver | null = null

/** The pinned title strip, when the current screen renders one. */
function faixaTitulo(): HTMLElement | null {
  // Views put TituloSticky behind mutually exclusive v-if branches, so at most
  // one strip is ever in the DOM.
  return document.querySelector('.titulo-sticky')
}

/**
 * Pure measurement: reads the DOM, writes the two refs, and observes NOTHING.
 *
 * Keeping the observer wiring out of here is load-bearing, not tidiness.
 * ResizeObserver fires its callback once immediately for every element passed
 * to observe(), so a medir() that also (re)subscribed would call itself:
 * measure → observe → callback → measure → observe → … an unbounded loop that
 * pegs the tab on every screen carrying an access tag.
 */
function medir() {
  const scroller = document.getElementById('app-scroll')
  if (!scroller) return
  const faixa = faixaTitulo()
  // offsetHeight, not a stored value: each element owns its own measurement and
  // we only need the number it happens to render at right now.
  const alturaFaixa = faixa?.offsetHeight ?? 0
  const alturaTag = tagRef.value?.$el?.offsetHeight ?? 0

  tagTop.value = `${scroller.getBoundingClientRect().top + alturaFaixa + GAP}px`
  alturaReservada.value = GAP + alturaTag + GAP
}

/**
 * Subscribe once, on mount, so the badge follows the strip or its own label
 * wrapping to a second line.
 *
 * Safe against feedback because medir() only writes `tagTop` and
 * `alturaReservada`: the first is a fixed element's offset, the second the
 * in-flow spacer's height. Neither resizes an OBSERVED element (the strip and
 * the badge), so a measurement can't retrigger the observer.
 */
function observar() {
  if (typeof ResizeObserver === 'undefined') return
  observer?.disconnect()
  observer = new ResizeObserver(() => medir())
  const faixa = faixaTitulo()
  if (faixa) observer.observe(faixa)
  const el = tagRef.value?.$el
  if (el) observer.observe(el)
}

onMounted(async () => {
  // The strip is a sibling rendered after this component, so wait for layout
  // before reading its height — otherwise the first measurement misses it and
  // the badge lands back on top of the title.
  await nextTick()
  medir()
  observar()
  window.addEventListener('resize', medir)
  window.addEventListener('orientationchange', medir)
  // The top block growing/shrinking (lens banner, teleported sub-tabs) moves
  // the strip, so the badge has to follow — same signal TituloSticky uses.
  window.addEventListener(APP_TOP_RESIZED, medir)
})

onBeforeUnmount(() => {
  observer?.disconnect()
  observer = null
  window.removeEventListener('resize', medir)
  window.removeEventListener('orientationchange', medir)
  window.removeEventListener(APP_TOP_RESIZED, medir)
})
</script>

<style scoped lang="sass">
// `$content` is the app's content column — the same 45rem TopMenu's
// `.container`, TituloSticky and the lens banner cap themselves to.
$content: 45rem

// In-flow placeholder reserving the band the fixed badge floats in, so the
// view's first row starts below it instead of underneath it. Zero content, so
// only the inline `height` matters — same pattern as .titulo-sticky-spacer.
.acesso-tag-spacer
  flex: none
  width: 100%

.acesso-tag
  position: fixed
  // Pin to the right edge of that column, not of the window. `right: 12px`
  // alone parked the tag against the far edge of a wide desktop viewport,
  // stranded well away from the content it describes. Below the column's width
  // the calc goes negative, so `max` collapses it to the plain 12px inset and
  // phones keep the full-bleed behaviour they had.
  right: max(12px, calc(50vw - #{$content * 0.5} + 12px))
  // Never wider than the column it sits in.
  max-width: calc(min(100vw, #{$content}) - 24px)
  // Above page content, below the top menu's own stacking context (1000).
  z-index: 20

// "Você não tem acesso": red by its own rule, not by theme variables — the
// lens theme override recolours tags and this one must read as a lock.
.acesso-tag--sem
  --n-text-color: #e88080
  --n-border: 1px solid rgba(232, 128, 128, 0.6)
  --n-color: rgba(232, 128, 128, 0.12)
  color: #e88080
</style>
