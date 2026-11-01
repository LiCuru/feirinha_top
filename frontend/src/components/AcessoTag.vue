<template>
  <!--
    Access tag — the "what may I do on this screen" badge, right-aligned in its
    own row just beneath the title strip. Since 2026-10-23 it is a normal flex
    child of the app shell: the view teleports it into `#app-acesso-slot`
    (App.vue), which sits right after the title slot — so it is always below
    the title and never over the view's first row, with no measuring, no
    spacer and no position:fixed (fixed elements inside the swiped wrapper
    jumped on every horizontal drag and kept the wrapper from being a
    permanent compositor layer).

    Renders nothing outside a grupo lens: in the personal context there are no
    grants to report, and nothing to disambiguate.

    `semAcesso` is the third state: the person IS under a lens, the grants
    are known, and they hold nothing on this surface — say so in words
    ("Você não tem acesso") instead of leaving the screen unlabeled. The
    caller decides (it knows which funcionalidade the surface is), so the
    personal context and the still-loading state never show it.
  -->
  <Teleport v-if="nivel || semAcesso" :to="alvo ?? 'body'" :disabled="!alvo">
    <div class="acesso-tag-linha">
      <n-tag
        class="acesso-tag"
        :class="{ 'acesso-tag--sem': !nivel && semAcesso }"
        :type="nivel ? 'success' : 'error'"
        size="small"
      >
        {{ rotulo }}
      </n-tag>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { computed } from 'vue'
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
    // D79: prestação de contas do grupo da plataforma — quem não é membro consulta.
    : props.nivel === 'consultar' ? 'Prestação de contas: você pode consultar'
    : 'Você não tem acesso',
)

const ACESSO_SLOT_ID = 'app-acesso-slot'
// Resolvido uma vez: o slot é parte da casca (App.vue), logo abaixo do slot do
// título — por isso a etiqueta sempre fica SOB a faixa, sem medir nada. Sem o
// slot (testes, casca de visitante), fica no lugar.
const alvo = typeof document !== 'undefined' && document.getElementById(ACESSO_SLOT_ID) ? `#${ACESSO_SLOT_ID}` : null
</script>

<style scoped lang="sass">
// `$content` is the app's content column — the same 45rem TopMenu's
// `.container`, TituloSticky and the lens banner cap themselves to.
$content: 45rem

// Linha própria, alinhada à direita da coluna de conteúdo, com respiro.
.acesso-tag-linha
  width: 100%
  max-width: $content
  margin: 0 auto
  display: flex
  justify-content: flex-end
  padding: 8px 12px

.acesso-tag
  // Never wider than the column it sits in.
  max-width: calc(min(100vw, #{$content}) - 24px)

// "Você não tem acesso": a mesma etiqueta, no tom de erro — ver o template.
.acesso-tag--sem
  opacity: 0.95
</style>
