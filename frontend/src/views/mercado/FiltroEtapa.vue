<template>
  <select :aria-label="rotulo" :value="etapa ?? ''" @change="etapa = ($event.target as HTMLSelectElement).value || null">
    <option v-for="opt in opcoes" :key="opt.value ?? 'all'" :value="opt.value ?? ''">
      {{ opt.value ? opt.label : todas }} ({{ opt.count }})
    </option>
  </select>
</template>

<script setup lang="ts">
// O filtro de etapa e nota fiscal de Vendas feitas, Entregas pendentes e
// Histórico de entregas. O estilo vem de pedidosVendedor.sass.
const etapa = defineModel<string | null>({ required: true })
withDefaults(defineProps<{
  opcoes: { label: string; value: string | null; count: number }[]
  rotulo?: string
  todas?: string
}>(), { rotulo: 'Filtrar por etapa ou nota fiscal', todas: 'Todas as etapas' })
</script>
