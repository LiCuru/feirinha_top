<template>
  <n-tabs
    :value="value"
    type="bar"
    justify-content="space-evenly"
    class="abas-menu"
    :class="{ 'com-texto': sempreMostrarTexto }"
    :data-quantidade="visiveis.length"
    @update:value="emit('update:value', String($event))"
  >
    <n-tab v-for="{ nome, aba } in visiveis" :key="nome" :name="nome">
      <button
        type="button"
        class="aba-menu"
        :title="aba.titulo || aba.rotulo"
        :aria-label="aba.titulo || aba.rotulo"
        :aria-current="value === nome ? 'page' : undefined"
        @click="value === nome && emit('repetir', nome)"
      >
        <IconeAba v-if="aba.icone" :nome="aba.icone" class="aba-icone" />
        <span class="aba-rotulo">{{ aba.rotulo }}</span>
      </button>
    </n-tab>
  </n-tabs>
</template>

<script lang="ts">
import type { NomeIconeAba } from './IconeAba.vue'
import { NOME_DA_FEIRINHA } from '../utils/nomeDaFeirinha'

export interface AbaMenu {
  icone?: NomeIconeAba
  rotulo: string
  titulo?: string
}

export const abasCompra = {
  produtos: { icone: 'mercado', rotulo: 'Produtos' },
  compras: { icone: 'compras', rotulo: 'Compras' },
} as const
export const abasVisitante = {
  entrar: { rotulo: 'Entrar' },
  produtos: { icone: 'mercado', rotulo: NOME_DA_FEIRINHA },
} as const
</script>

<script setup lang="ts">
import { computed } from 'vue'
import { NTab, NTabs } from 'naive-ui'
import IconeAba from './IconeAba.vue'

const props = defineProps<{
  value: string
  abas: Record<string, AbaMenu>
  /** Quando a faixa tem permissões ou segue um gesto, usa a mesma lista da navegação. */
  ordem?: readonly string[]
  sempreMostrarTexto?: boolean
}>()
const emit = defineEmits<{
  'update:value': [nome: string]
  repetir: [nome: string]
}>()
const visiveis = computed(() => (props.ordem ?? Object.keys(props.abas)).flatMap(nome => {
  const aba = props.abas[nome]
  return aba ? [{ nome, aba }] : []
}))
</script>

<style scoped lang="sass">
.abas-menu
  flex: 1
  min-width: 0
  container-type: inline-size
  :deep(.n-tabs-wrapper)
    gap: clamp(3px, 1.3cqi, 6px)
  :deep(.n-tabs-tab-wrapper)
    flex: 1 1 0
    min-width: 0
  :deep(.n-tabs-tab), :deep(.n-tabs-tab__label)
    width: 100%
    min-width: 0
    padding: 0

  // O indicador nativo acompanha o dedo ao deslizar entre as abas.
  :deep(.n-tabs-bar)
    top: 0
    z-index: 2
    height: 3px
    background: var(--janela-destaque)
    pointer-events: none

.aba-menu
  display: flex
  align-items: center
  justify-content: center
  gap: 6px
  width: 100%
  min-height: 40px
  padding: 2px 4px
  border: 1px solid var(--janela-borda)
  border-radius: 7px
  background: var(--janela-fundo)
  color: #c1c9ca
  font: 500 .8rem/1.3 var(--janela-fonte)
  cursor: pointer
  &:hover, &:focus-visible, &[aria-current]
    color: var(--janela-destaque)
    border-color: currentColor
  &[aria-current]
    background: color-mix(in srgb, currentColor 10%, var(--janela-fundo))
    border-radius: 3px 3px 7px 7px
  &:focus-visible
    outline: 2px solid currentColor
    outline-offset: -5px

.aba-icone
  font-size: 20px

.aba-rotulo
  display: none
  overflow: hidden
  white-space: normal
  text-wrap: balance

// Considera a largura que sobrou depois do avatar, carrinho e sino.
.com-texto .aba-rotulo
  display: block
.com-texto :deep(.n-tabs-tab-wrapper:has(.aba-icone))
  flex-grow: 1.6
@container (min-width: 26rem)
  .abas-menu:is([data-quantidade="1"], [data-quantidade="2"], [data-quantidade="3"]) .aba-rotulo
    display: block
@container (min-width: 36rem)
  .abas-menu:is([data-quantidade="4"], [data-quantidade="5"]) .aba-rotulo
    display: block
</style>
