<template>
  <span v-if="!tables.length" style="color:var(--n-text-color-disabled)">—</span>
  <span v-else class="table-tags-cell">
    <button
      v-for="t in tables"
      :key="t.tableName + (t.tableId ?? '')"
      type="button"
      :class="t.tableId ? 'table-tag table-tag--clickable' : 'table-tag'"
      :title="t.tableId ? `${t.tableName} · clique para ver registro` : t.tableName"
      @click.stop="t.tableId && $emit('open', t.tableName, t.tableId)"
    >{{ t.tableName }}</button>
  </span>
</template>

<script setup lang="ts">
defineProps<{
  tables: { tableName: string; tableId: string | null }[]
}>()
defineEmits<{
  (e: 'open', tableName: string, tableId: string): void
}>()
</script>
