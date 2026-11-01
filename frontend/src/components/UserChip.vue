<template>
  <span v-if="!user" class="user-chip user-chip-empty">—</span>
  <!-- Grupo como autor (2026-10-31): logo e nome, link para a vitrine /g/.
       É o que quem é de fora vê numa produção de grupo no lugar do @ do
       membro. Sem slug, só o nome, sem link. -->
  <component
    :is="user.username_slug ? 'router-link' : 'span'"
    v-else-if="user.grupo"
    v-bind="user.username_slug ? { to: { name: 'grupo-publico', params: { slug: user.username_slug } } } : {}"
    class="user-chip user-chip-grupo"
    :class="{ 'user-chip-link': !!user.username_slug }"
    data-test="user-chip-grupo"
    @click.stop
  >
    <img v-if="user.avatar_url" :src="user.avatar_url" alt="" class="user-chip-logo" />
    {{ user.nome ?? (user.username_slug ? '@' + user.username_slug : 'Grupo') }}
  </component>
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
  user: { id: string; username_slug: string | null; nome: string | null; avatar_url?: string | null; grupo?: boolean } | null | undefined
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
.user-chip-grupo {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.user-chip-logo {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  object-fit: cover;
  flex-shrink: 0;
}
</style>
