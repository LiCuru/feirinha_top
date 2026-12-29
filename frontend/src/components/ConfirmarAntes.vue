<script setup lang="ts">
// Confirmação antes de uma ação, na mesma caixa de todo o sistema (2026-12-20,
// pedido dela). Entrou no lugar do balãozinho <n-popconfirm>, com o mesmo
// jeito de usar: o botão vai no slot `#trigger`, o texto da pergunta no slot
// padrão, e `@positive-click` é a ação confirmada.
//
//   <ConfirmarAntes titulo="Tirar o convite?" positive-text="Tirar" @positive-click="remover(c.id)">
//     <template #trigger><n-button>Tirar convite</n-button></template>
//     Quem já foi aprovado continua aprovado.
//   </ConfirmarAntes>
//
// A caixa é um <n-modal preset="dialog">: o desenho vem de style.css
// ("Caixas de confirmação"), o mesmo das caixas abertas por `dialog.warning`.
// Fecha no Voltar do celular, sem executar a ação.
import { computed, ref } from 'vue'
import { NButton, NModal } from 'naive-ui'
import { useBackButtonClose } from '../utils/backButtonClose'

defineOptions({ inheritAttrs: false })
const props = withDefaults(defineProps<{
  /** Título da caixa. Sem ele, é o texto do botão da ação com "?". */
  titulo?: string
  positiveText?: string
  negativeText?: string
  /** Como no n-popconfirm: só o `type` é usado (cor da ação de exclusão). */
  positiveButtonProps?: { type?: string; [k: string]: unknown }
  /** Aceito para a troca ser direta; o Cancelar tem sempre o mesmo desenho. */
  negativeButtonProps?: Record<string, unknown>
}>(), { positiveText: 'Confirmar', negativeText: 'Cancelar' })
const emit = defineEmits<{ 'positive-click': [] }>()

const aberto = ref(false)
useBackButtonClose(aberto)

const tipo = computed<'error' | 'info' | 'success' | 'warning'>(() => {
  const t = props.positiveButtonProps?.type
  return t === 'error' || t === 'info' || t === 'success' ? t : 'warning'
})
const tituloDaCaixa = computed(() => props.titulo ?? `${props.positiveText}?`)

/**
 * Na captura: o botão do gatilho pode ter `@click.stop` (para o toque não
 * chegar ao que está em volta dele), e o toque não passaria daqui para cima.
 * Botão desligado ou carregando não abre nada.
 */
function abrir(e: MouseEvent) {
  const botao = (e.target as Element | null)?.closest?.('button')
  if (botao && (botao.disabled || botao.classList.contains('n-button--disabled') || botao.classList.contains('n-button--loading'))) return
  e.stopPropagation()
  e.preventDefault()
  aberto.value = true
}
function confirmar() {
  aberto.value = false
  emit('positive-click')
}
</script>

<template>
  <span class="confirmar-antes-gatilho" @click.capture="abrir"><slot name="trigger" /></span>
  <n-modal
    v-model:show="aberto"
    preset="dialog"
    :type="tipo"
    :show-icon="false"
    :title="tituloDaCaixa"
    :mask-closable="false"
    data-test="confirmar-antes"
  >
    <slot />
    <template #action>
      <n-button secondary data-test="confirmar-antes-cancelar" @click="aberto = false">{{ negativeText }}</n-button>
      <n-button :type="tipo === 'error' ? 'error' : 'primary'" data-test="confirmar-antes-confirmar" @click="confirmar">{{ positiveText }}</n-button>
    </template>
  </n-modal>
</template>

<style>
.confirmar-antes-gatilho { display: contents; }
</style>
