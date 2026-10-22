<template>
  <!--
    Foto de uma PESSOA DO GRUPO (D42) — o mesmo avatar redondo dos cards de
    produto do Mercado: a foto da conta vinculada ou, sem foto ou sem conta
    (os "perfis vazios"), as iniciais do nome. Com conta e slug, leva ao
    perfil público; sem, é só a foto. O nome vai no title (toque longo /
    hover) e, opcionalmente, ao lado.
  -->
  <component
    :is="slug ? 'router-link' : 'span'"
    :to="slug ? { name: 'user-profile', params: { slug } } : undefined"
    class="pessoa-avatar"
    :class="{ 'pessoa-avatar-link': !!slug }"
    :title="pessoa.nome"
    @click.stop
  >
    <n-avatar v-if="pessoa.usuario?.avatar_url" round :size="size" :src="pessoa.usuario.avatar_url" object-fit="cover" />
    <n-avatar v-else round :size="size">{{ iniciais }}</n-avatar>
    <span v-if="comNome" class="pessoa-avatar-nome">{{ pessoa.nome }}</span>
  </component>
</template>

<script setup lang="ts">
import { computed } from 'vue'

export interface PessoaAvatarRef {
  id?: string
  nome: string
  sem_conta?: boolean
  usuario?: { username_slug?: string | null; avatar_url?: string | null; nome?: string | null } | null
}

const props = withDefaults(defineProps<{ pessoa: PessoaAvatarRef; size?: number; comNome?: boolean }>(), { size: 28, comNome: false })

const slug = computed(() => props.pessoa.usuario?.username_slug ?? null)
// Mesma regra do Mercado (initialsFromUser): 1ª letra da 1ª e da 2ª palavra.
const iniciais = computed(() => {
  const partes = (props.pessoa.nome ?? '').trim().split(/\s+/).filter(Boolean)
  const a = partes[0]?.[0] ?? ''
  const b = partes[1]?.[0] ?? ''
  return ((a + b) || a || '?').toUpperCase()
})
</script>

<style scoped>
.pessoa-avatar { display: inline-flex; align-items: center; gap: 6px; min-width: 0; text-decoration: none; color: inherit; }
.pessoa-avatar-link { cursor: pointer; }
.pessoa-avatar :deep(.n-avatar) { flex-shrink: 0; }
/* Mesmo nome do vendedor do card de produto (.produto-seller-nome). */
.pessoa-avatar-nome { font-size: 0.85rem; font-weight: 500; color: rgba(255, 255, 255, 0.82); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
</style>
