<template>
  <!--
    "+ foto" / "+ comprovante" único do app (2026-10-27, pedido da operadora):
    o estilo do card de produto da aba Produção — botão laranja (primary) com
    a câmera e o rótulo em negrito, sempre centrado na linha.

    Dois modos:
    - com arquivo (padrão): o botão é um <label> ligado a um <input type=file>
      escondido aqui dentro; quem usa recebe o `change` cru, como antes, e
      segue com o próprio handler. `data-test` e afins caem no invólucro,
      que contém o input (os testes procuram `[data-test] input[type=file]`).
    - só clique (`somente-clique`): sem input; emite `click` e quem usa abre
      o próprio seletor. Os atributos caem no próprio botão.
  -->
  <div v-if="!somenteClique" class="baf" v-bind="$attrs">
    <input
      :id="inputId"
      type="file"
      :accept="accept"
      :multiple="multiple"
      hidden
      :disabled="disabled || loading"
      @change="(e: Event) => emit('change', e)"
    />
    <n-button
      type="primary"
      :size="size"
      tag="label"
      :for="inputId"
      :loading="loading"
      :disabled="disabled"
      class="baf-btn"
    >
      <template #icon>
        <n-icon><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 15.2a3.2 3.2 0 0 0 0-6.4 3.2 3.2 0 0 0 0 6.4zM9 2L7.17 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2h-3.17L15 2H9zm3 15c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5z" /></svg></n-icon>
      </template>
      <span class="baf-texto">{{ rotulo }}</span>
    </n-button>
  </div>
  <div v-else class="baf">
    <n-button
      type="primary"
      :size="size"
      :loading="loading"
      :disabled="disabled"
      class="baf-btn"
      v-bind="$attrs"
      @click="emit('click')"
    >
      <template #icon>
        <n-icon><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 15.2a3.2 3.2 0 0 0 0-6.4 3.2 3.2 0 0 0 0 6.4zM9 2L7.17 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2h-3.17L15 2H9zm3 15c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5z" /></svg></n-icon>
      </template>
      <span class="baf-texto">{{ rotulo }}</span>
    </n-button>
  </div>
</template>

<script setup lang="ts">
import { NButton, NIcon } from 'naive-ui'

defineOptions({ inheritAttrs: false })

withDefaults(defineProps<{
  rotulo?: string
  accept?: string
  multiple?: boolean
  disabled?: boolean
  loading?: boolean
  size?: 'tiny' | 'small' | 'medium' | 'large'
  /** Sem input próprio: só emite `click`. */
  somenteClique?: boolean
}>(), { rotulo: '+ foto', accept: 'image/*', multiple: false, disabled: false, loading: false, size: 'medium', somenteClique: false })

const emit = defineEmits<{ (e: 'change', ev: Event): void; (e: 'click'): void }>()

let seq = 0
const inputId = `baf-input-${Date.now().toString(36)}-${++seq}-${Math.random().toString(36).slice(2, 7)}`
</script>

<style scoped>
.baf {
  display: flex;
  justify-content: center;
  margin: 8px 0;
}
.baf-texto {
  font-weight: 700;
  margin-left: 6px;
}
</style>
