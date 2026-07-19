<template>
  <!--
    Access tag — the "what may I do on this screen" badge, pinned to the
    viewport's top-right corner rather than sitting inline next to a title.
    Inline, a long grupo/section name pushed the tag around (and the tag pushed
    the centred title off-centre); pinned, the two never contend for the same
    row.

    Renders nothing outside a grupo lens: in the personal context there are no
    grants to report, and nothing to disambiguate.
  -->
  <n-tag
    v-if="nivel"
    class="acesso-tag"
    :style="{ top: tagTop }"
    :type="nivel === 'gerenciar' ? 'success' : 'info'"
    size="small"
  >
    {{ rotulo }}
  </n-tag>
</template>

<script setup lang="ts">
import { computed, ref, onMounted, onBeforeUnmount } from 'vue'
import { NTag } from 'naive-ui'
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
}>(), {
  rotuloGerenciar: 'Você pode gerenciar',
  rotuloVisualizar: 'Você pode visualizar',
})

const rotulo = computed(() =>
  props.nivel === 'gerenciar' ? props.rotuloGerenciar : props.rotuloVisualizar,
)

// The tag is position:fixed, so its `top` has to clear the top menu — which is
// a normal flex child of the app shell (App.vue), not a fixed bar, and whose
// height varies with what each view teleports into its icons row. Measuring
// where #app-scroll actually starts gives that offset exactly, instead of the
// hardcoded clearances scattered around the individual views.
const tagTop = ref('5.5rem')

function syncTagTop() {
  const scroller = document.getElementById('app-scroll')
  if (scroller) tagTop.value = `${scroller.getBoundingClientRect().top + 8}px`
}

onMounted(() => {
  syncTagTop()
  window.addEventListener('resize', syncTagTop)
  window.addEventListener('orientationchange', syncTagTop)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', syncTagTop)
  window.removeEventListener('orientationchange', syncTagTop)
})
</script>

<style scoped lang="sass">
.acesso-tag
  position: fixed
  right: 12px
  // Above page content, below the top menu's own stacking context (1000).
  z-index: 20
</style>
