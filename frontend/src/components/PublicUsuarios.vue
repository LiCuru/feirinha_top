<script setup lang="ts">
// Logged-out user directory shown on the login screen's "Usuários" tab. Lists
// every profile whose owner opted into a public storefront (perfil_publico) as
// full-width cards — one per line, matching the visual weight of the Feirinha
// product cards. The search box narrows the list server-side (debounced) by
// display name or username slug. Tapping a card opens the /u/:slug public
// profile — the same destination the seller header in PublicProdutos links to.
import { ref, watch, onMounted, onBeforeUnmount } from 'vue'
import { darkTheme } from 'naive-ui'
import { useRouter } from 'vue-router'
import API_BASE from '../environment/environment'

/** Grupos the person belongs to — same public affiliation list /u/:slug shows. */
interface GrupoRef { id: string; nome: string | null; username_slug: string | null }

interface PublicUsuario {
  id: string
  username_slug: string | null
  nome: string | null
  avatar_url: string | null
  bio: string | null
  created_at: string
  grupos?: GrupoRef[]
}

const router = useRouter()
const usuarios = ref<PublicUsuario[]>([])
const loading = ref(true)
const erro = ref(false)
const busca = ref('')

function nomeUser(u: PublicUsuario): string { return u.nome ?? u.username_slug ?? 'usuário' }
function initials(u: PublicUsuario): string {
  const name = u.nome ?? u.username_slug ?? ''
  if (!name) return '?'
  const parts = name.trim().split(/\s+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '')).toUpperCase() || '?'
}
function verPerfil(u: PublicUsuario) {
  // `from` tells the profile page which logged-out tab to highlight, so the
  // profile reads as part of the Usuários browsing experience.
  if (u.username_slug) router.push({ name: 'user-profile', params: { slug: u.username_slug }, query: { from: 'usuarios' } })
}
/** Public grupo storefront (/g/:slug). No slug → the name is just a label. */
function verGrupo(g: GrupoRef) {
  if (g.username_slug) router.push({ name: 'grupo-publico', params: { slug: g.username_slug }, query: { from: 'usuarios' } })
}

// Guards against out-of-order responses: a slow request for an old query must
// not overwrite the results of a newer one.
let fetchSeq = 0
async function carregar() {
  const seq = ++fetchSeq
  loading.value = true
  erro.value = false
  try {
    const q = busca.value.trim()
    const url = q
      ? `${API_BASE}/usuarios/publicos?q=${encodeURIComponent(q)}`
      : `${API_BASE}/usuarios/publicos`
    const r = await fetch(url)
    if (seq !== fetchSeq) return
    if (!r.ok) { erro.value = true; return }
    const d = await r.json()
    if (seq !== fetchSeq) return
    usuarios.value = (d.items ?? d ?? []) as PublicUsuario[]
  } catch {
    if (seq === fetchSeq) erro.value = true
  } finally {
    if (seq === fetchSeq) loading.value = false
  }
}

let debounceTimer: number | undefined
watch(busca, () => {
  window.clearTimeout(debounceTimer)
  debounceTimer = window.setTimeout(carregar, 300)
})
onBeforeUnmount(() => window.clearTimeout(debounceTimer))

onMounted(carregar)
</script>

<template>
  <n-config-provider :theme="darkTheme">
    <div class="diretorio">
      <p class="diretorio-hint">Conheça quem faz parte da feirinha. Toque em um perfil para visitá-lo.</p>
      <n-input
        v-model:value="busca"
        class="diretorio-busca"
        placeholder="Buscar usuários por nome..."
        clearable
        round
      >
        <template #prefix>
          <n-icon>
            <svg viewBox="0 0 24 24"><path fill="currentColor" d="M9.5,3A6.5,6.5 0 0,1 16,9.5C16,11.11 15.41,12.59 14.44,13.73L14.71,14H15.5L20.5,19L19,20.5L14,15.5V14.71L13.73,14.44C12.59,15.41 11.11,16 9.5,16A6.5,6.5 0 0,1 3,9.5A6.5,6.5 0 0,1 9.5,3M9.5,5C7,5 5,7 5,9.5C5,12 7,14 9.5,14C12,14 14,12 14,9.5C14,7 12,5 9.5,5Z"/></svg>
          </n-icon>
        </template>
      </n-input>
      <n-spin v-if="loading" />
      <n-empty
        v-else-if="erro || usuarios.length === 0"
        :description="busca.trim() ? 'Nenhum usuário encontrado' : 'Nenhum perfil público no momento'"
      />
      <div v-else class="lista">
        <div v-for="u in usuarios" :key="u.id" class="usuario-card" @click="verPerfil(u)">
          <n-avatar v-if="u.avatar_url" round :size="80" :src="u.avatar_url" object-fit="cover" />
          <n-avatar v-else round :size="80">{{ initials(u) }}</n-avatar>
          <div class="usuario-info">
            <div class="usuario-nome" :class="{ 'is-link': !!u.username_slug }">{{ nomeUser(u) }}</div>
            <div v-if="u.username_slug" class="usuario-slug">@{{ u.username_slug }}</div>
            <!-- One grupo per line, in the app-wide link blue when it opens
                 the grupo's storefront. Tapping a grupo opens ITS storefront,
                 not the person's — hence the stop. -->
            <div v-if="u.grupos?.length" class="usuario-grupos">
              <a
                v-for="g in u.grupos"
                :key="g.id"
                class="usuario-grupo"
                :class="{ 'is-link': !!g.username_slug }"
                @click.stop="verGrupo(g)"
              >{{ g.nome ?? 'Grupo' }}</a>
            </div>
            <p v-if="u.bio" class="usuario-bio">{{ u.bio }}</p>
          </div>
        </div>
      </div>
    </div>
  </n-config-provider>
</template>

<style scoped lang="sass">
.diretorio
  width: 100%
  max-width: 920px
  margin: 0 auto

.diretorio-hint
  text-align: center
  color: rgba(255, 255, 255, 0.75)
  margin: 8px 0 16px

.diretorio-busca
  margin-bottom: 16px

.lista
  display: flex
  flex-direction: column
  gap: 14px

// One full-width card per user — same visual weight as the Feirinha product
// cards: dark rounded surface, big avatar on the left, text block filling the
// remaining width.
.usuario-card
  background-color: rgba(255, 255, 255, 0.04)
  border-radius: 10px
  padding: 16px
  display: flex
  align-items: center
  gap: 16px
  cursor: pointer
  // Long bios/names must not squeeze the avatar.
  :deep(.n-avatar)
    flex-shrink: 0
  &:hover .usuario-nome
    text-decoration: underline

.usuario-info
  display: flex
  flex-direction: column
  gap: 4px
  min-width: 0

.usuario-nome
  font-weight: 600
  font-size: 1.05rem
  color: rgba(255, 255, 255, 0.9)
  // O card inteiro abre o perfil: o nome diz isso na cor de link.
  &.is-link
    color: var(--cor-link)
  overflow: hidden
  text-overflow: ellipsis
  white-space: nowrap

.usuario-slug
  font-size: 0.85rem
  color: rgba(255, 255, 255, 0.5)
  overflow: hidden
  text-overflow: ellipsis
  white-space: nowrap

// Mirrors UserProfile's .seller-grupos / .seller-grupo so the association
// reads the same in the directory and on the profile it leads to.
.usuario-grupos
  display: flex
  flex-direction: column
  align-items: flex-start
  gap: 2px
  margin-top: 2px

.usuario-grupo
  font-size: 0.78rem
  font-weight: 600
  color: rgba(255, 255, 255, 0.7)
  &.is-link
    color: var(--cor-link)
    cursor: pointer
    &:hover
      text-decoration: underline

.usuario-bio
  font-size: 0.9rem
  color: rgba(255, 255, 255, 0.6)
  margin: 4px 0 0
  display: -webkit-box
  -webkit-line-clamp: 2
  -webkit-box-orient: vertical
  overflow: hidden
</style>
