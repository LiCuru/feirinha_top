<template>
  <!--
    Stepper do carrinho (2026-10-10): "Remover − 1" (vermelho) e "Comprar + 1"
    (azul) são n-buttons IGUAIS ao "Ir para o carrinho" (ghost, fundo preto,
    largura do texto); no meio, o ícone do carrinho e a quantidade, que ainda
    pode ser digitada (teclado numérico). Um só componente para os cards da
    Feirinha e dos perfis, o picker de opções, a página do produto e as linhas
    do carrinho.
  -->
  <div class="stepper-carrinho" data-test="stepper-carrinho">
    <n-button
      type="error"
      ghost
      size="small"
      class="cta-stepper"
      :disabled="disabled || atual <= min"
      data-test="stepper-remover"
      @click.stop="mudar(-1)"
    >
      Remover − 1
    </n-button>
    <span class="stepper-carrinho-quantidade">
      <IconeAba nome="carrinho" />
      <n-input-number
        :value="value"
        :min="min"
        :max="max"
        :disabled="disabled"
        :readonly="readonly"
        :show-button="false"
        size="small"
        class="stepper-carrinho-campo"
        :input-props="readonly ? { inputmode: 'none' } : { inputmode: 'numeric' }"
        @focus="selectOnFocus"
        @update:value="(v: number | null) => emit('update:value', v)"
      />
    </span>
    <n-button
      type="info"
      ghost
      size="small"
      class="cta-stepper"
      :disabled="disabled || atual >= max"
      data-test="stepper-comprar"
      @click.stop="mudar(1)"
    >
      Comprar + 1
    </n-button>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { NButton, NInputNumber } from 'naive-ui'
import IconeAba from './IconeAba.vue'

const props = withDefaults(defineProps<{
  value: number | null
  min?: number
  max: number
  disabled?: boolean
  /** Só os botões mudam a quantidade (sem digitar) — página do produto e
   *  gatilho do picker de opções. */
  readonly?: boolean
}>(), { min: 0, disabled: false, readonly: false })
const emit = defineEmits<{ (e: 'update:value', v: number | null): void }>()

const atual = computed(() => props.value ?? 0)
function mudar(delta: 1 | -1) {
  if (props.disabled) return
  const novo = Math.min(props.max, Math.max(props.min, atual.value + delta))
  if (novo !== atual.value) emit('update:value', novo)
}
/** Ao tocar no número, seleciona tudo: digitar substitui em vez de concatenar. */
function selectOnFocus(e: FocusEvent) {
  const el = e.target as HTMLInputElement | null
  if (el && typeof el.select === 'function') setTimeout(() => el.select(), 0)
}
</script>

<style scoped lang="sass">
.stepper-carrinho
  display: flex
  align-items: center
  justify-content: space-between
  gap: 8px
  width: 100%
  max-width: 360px
  margin: 0 auto

// Mesmo esquema do "Ir para o carrinho" / "Entrar para comprar": ghost com
// fundo preto e largura do texto. A cor (vermelho `error` / azul `info`) vem
// do type do n-button.
.cta-stepper
  flex: 0 0 auto
  width: max-content
  background-color: rgb(24, 24, 28)

.stepper-carrinho-quantidade
  display: inline-flex
  align-items: center
  gap: 4px
  flex: 1 1 auto
  min-width: 0
  justify-content: center
  .icone-aba
    font-size: 1.25em
    flex-shrink: 0

.stepper-carrinho-campo
  width: 56px
  :deep(.n-input__input-el)
    text-align: center
</style>
