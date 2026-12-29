<template>
  <n-input v-model:value="busca" clearable :placeholder="placeholder"
    :input-props="{ 'aria-label': placeholder, inputmode: 'search', autocomplete: 'off' }">
    <template #prefix><SearchOutline aria-hidden="true" class="lupa" /></template>
  </n-input>
</template>

<script setup lang="ts">
import { SearchOutline } from '@vicons/ionicons5'
const busca = defineModel<string>({ required: true })
defineProps<{ placeholder: string }>()
</script>

<style scoped>
.lupa { color: #abb9be; width: 18px; height: 18px; margin-right: 4px; }
</style>
