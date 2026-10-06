<template>
  <span v-if="!user" class="user-chip user-chip-empty">—</span>
  <router-link
    v-else-if="user.username_slug"
    :to="{ name: 'user-profile', params: { slug: user.username_slug } }"
    class="user-chip user-chip-link"
    @click.stop
  >
    @{{ user.username_slug }}<span v-if="showName && user.nome" class="user-chip-name"> · {{ user.nome }}</span>
  </router-link>
  <span v-else class="user-chip">
    {{ user.nome ?? '(sem nome)' }}
  </span>
</template>

<script setup lang="ts">
defineProps<{
  user: { id: string; username_slug: string | null; nome: string | null } | null | undefined
  showName?: boolean
}>()
</script>

<style scoped>
.user-chip {
  font-size: 0.78rem;
  display: inline-block;
}
.user-chip-empty {
  color: rgba(255, 255, 255, 0.35);
  font-style: italic;
}
.user-chip-link {
  color: var(--cor-link);
  text-decoration: none;
}
.user-chip-link:hover {
  text-decoration: underline;
}
.user-chip-name {
  color: rgba(255, 255, 255, 0.55);
  font-weight: 400;
}
</style>
