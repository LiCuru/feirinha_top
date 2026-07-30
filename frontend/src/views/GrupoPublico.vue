<template>
  <!--
    Public grupo storefront — the counterpart of UserProfile's /u/:slug page.
    Reachable by anyone (logged in or not), because product cards credit the
    grupo that listed them and those cards are themselves public. Shows only
    the grupo's public identity plus its approved shelf; everything members-only
    (CNPJ, PIX, addresses, the member roster) stays behind /auth/grupos.
  -->
  <div class="grupo-publico">
    <!--
      Same "Sementes & Produtos" strip UserProfile teleports into the TopMenu's
      icons row, with Feirinha active: a grupo's public storefront is a
      marketplace surface, so it reads as nested inside that sub-menu rather
      than floating outside the app's navigation. Authenticated viewers only —
      logged-out visitors have no TopMenu to teleport into.
    -->
    <Teleport v-if="authStore.isAuthenticated" to="#topmenu-actions-slot">
      <n-tabs value="produtos" type="line" justify-content="space-evenly" class="grupo-mercado-subtabs" @update:value="onMercadoSubtab">
        <n-tab-pane name="produtos">
          <template #tab>
            <n-icon :size="20" title="Sementes & Produtos" style="vertical-align: middle;">
              <!-- Icon version of /favicon.png — same brand mark Mercado's
                   "Produtos" sub-tab and UserProfile's strip use. Mask id must
                   be unique per instance or the first one wins for both. -->
              <svg viewBox="0 0 24 24">
                <mask id="fav-thumb-grupopublico">
                  <rect width="24" height="24" fill="white" />
                  <path transform="translate(4.8,5.4) scale(0.6)" fill="black" d="M23,10C23,8.89 22.1,8 21,8H14.68L15.64,3.43C15.66,3.33 15.67,3.22 15.67,3.11C15.67,2.7 15.5,2.32 15.23,2.05L14.17,1L7.59,7.58C7.22,7.95 7,8.45 7,9V19A2,2 0 0,0 9,21H18C18.83,21 19.54,20.5 19.84,19.78L22.86,12.73C22.95,12.5 23,12.26 23,12V10M1,21H5V9H1V21Z" />
                </mask>
                <circle cx="12" cy="12" r="11" fill="currentColor" mask="url(#fav-thumb-grupopublico)" />
              </svg>
            </n-icon>
          </template>
        </n-tab-pane>
        <n-tab-pane name="compras">
          <template #tab>
            <n-icon :size="20" title="Compras feitas" style="vertical-align: middle;">
              <!-- Stacked-cash glyph — same one Mercado's "Compras"/"Minhas
                   vendas" sub-tabs use. -->
              <svg viewBox="0 0 24 24"><path fill="currentColor" d="M5,6H23V18H5V6M14,9A3,3 0 0,1 17,12A3,3 0 0,1 14,15A3,3 0 0,1 11,12A3,3 0 0,1 14,9M9,8A2,2 0 0,1 7,10V14A2,2 0 0,1 9,16H19A2,2 0 0,1 21,14V10A2,2 0 0,1 19,8H9M1,10H3V20H19V22H1V10Z"/></svg>
            </n-icon>
          </template>
        </n-tab-pane>
      </n-tabs>
    </Teleport>

    <n-spin v-if="loading" style="display: flex; justify-content: center; padding: 40px;" />

    <template v-else-if="grupo">
      <TituloSticky :texto="nome" />
      <!--
        Header laid out like UserProfile's seller header (avatar + nome +
        @slug in a row, bio below) — read-only here, so no pencils.
      -->
      <PerfilHeader
        :avatar-url="grupo.logo_url"
        :nome="grupo.nome ?? grupo.username_slug"
        :slug="grupo.username_slug"
        :bio="grupo.bio"
        com-contatos
        com-endereco-principal
        :whatsapps="whatsappsPublicos"
        :redes-sociais="sociaisPublicas"
        :enderecos="enderecosPublicos"
      />

      <div class="grupo-secao">
        <h2 class="grupo-subtitulo">Anúncios do grupo</h2>
        <n-empty v-if="produtos.length === 0" description="Este grupo ainda não tem anúncios" />
        <div v-else class="grupo-produtos">
          <ProdutoCard
            v-for="p in produtos"
            :key="p.id"
            :produto="p"
            :show-stepper="false"
            :show-avaliar="false"
            :show-reviews="false"
            :show-denounce="false"
            @ver-produto="verProduto"
            @go-vendedor="goToVendedor"
            @go-grupo="() => {}"
          />
        </div>
      </div>
    </template>

    <div v-else class="grupo-vazio">
      <h1 class="grupo-nome">Grupo não encontrado</h1>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { NEmpty, NSpin, NTabs, NTabPane, NIcon } from 'naive-ui'
import { api } from '../utils/api'
import API_BASE from '../environment/environment'
import { useAuthStore } from '../stores/AuthStore'
import ProdutoCard from '../components/ProdutoCard.vue'
import TituloSticky from '../components/TituloSticky.vue'
import PerfilHeader from '../components/PerfilHeader.vue'

interface EnderecoPublico {
  logradouro?: string | null
  bairro?: string | null
  localidade?: string | null
  uf?: string | null
  horario?: string | null
}
interface GrupoPublicoInfo {
  id: string
  nome: string | null
  username_slug: string | null
  bio: string | null
  logo_url: string | null
  is_vendedor: boolean
  whatsapps?: { id: string; whatsapp_number: string }[]
  redes_sociais?: { id: string; social_profile: string }[]
  endereco?: EnderecoPublico | null
}

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()

const slug = computed(() => String(route.params.slug ?? ''))
const grupo = ref<GrupoPublicoInfo | null>(null)
const produtos = ref<any[]>([])
const loading = ref(true)

const nome = computed(() => grupo.value?.nome ?? grupo.value?.username_slug ?? 'Grupo')

// ── Public contacts → the header's read-only rows ──
const whatsappsPublicos = computed(() =>
  (grupo.value?.whatsapps ?? []).map((w) => ({ id: w.id, numero: w.whatsapp_number, publico: true })),
)
const sociaisPublicas = computed(() =>
  (grupo.value?.redes_sociais ?? []).map((r) => ({ id: r.id, perfil: r.social_profile, publico: true })),
)
function formatEnderecoPublico(e: EnderecoPublico): string {
  const partes = [
    e.logradouro,
    e.bairro,
    e.localidade && e.uf ? `${e.localidade}/${e.uf}` : (e.localidade || e.uf),
  ].filter(Boolean)
  const base = partes.length ? partes.join(', ') : 'Endereço sem detalhes'
  return e.horario ? `${base} · ${e.horario}` : base
}
const enderecosPublicos = computed(() =>
  grupo.value?.endereco
    ? [{ id: 'principal', texto: formatEnderecoPublico(grupo.value.endereco), publico: true, principal: true }]
    : [],
)
/** Selecting a tab in the teleported strip returns to Mercado on that sub-view. */
function onMercadoSubtab(v: string | number) {
  router.push({ name: 'mercado', query: { aba: v === 'compras' ? 'compras' : 'produtos' } })
}

function verProduto(id: string) {
  router.push({ name: 'produto', params: { id } })
}
function goToVendedor(v: { username_slug?: string | null } | null) {
  if (v?.username_slug) router.push({ name: 'user-profile', params: { slug: v.username_slug } })
}

async function carregar() {
  if (!slug.value) return
  loading.value = true
  try {
    const r = await fetch(`${API_BASE}/grupos/username/${encodeURIComponent(slug.value)}`)
    grupo.value = r.ok ? await r.json() : null
  } catch {
    grupo.value = null
  }

  try {
    const qs = `grupo_slug=${encodeURIComponent(slug.value)}&page_size=60`
    // Same split UserProfile uses: authed viewers get the authed endpoint (it
    // carries per-viewer extras), logged-out visitors the public one.
    let data: any = { items: [] }
    if (authStore.isAuthenticated) {
      const res = await api.get(`/auth/produtos?${qs}`)
      if (res.ok) data = await res.json()
    } else {
      const res = await fetch(`${API_BASE}/produtos?${qs}`)
      if (res.ok) data = await res.json()
    }
    produtos.value = data.items ?? []
  } catch {
    produtos.value = []
  } finally {
    loading.value = false
  }
}

onMounted(carregar)
watch(slug, carregar)
</script>

<style scoped lang="sass">
$tablet: 640px

.grupo-publico
  padding: 20px 0

// Teleported into the TopMenu — mirrors UserProfile's `.perfil-mercado-subtabs`
// (scoped styles travel with teleported markup, so they must live here).
.grupo-mercado-subtabs
  flex: 1
  min-width: 0

  :deep(.n-tabs-nav)
    padding-bottom: 0

  :deep(.n-tabs-tab)
    padding-left: 6px
    padding-right: 6px

.grupo-nome
  color: white
  text-align: center
  font-weight: bold
  font-size: 1.3rem
  margin: 8px 0 0

.grupo-secao
  margin-top: 28px
  padding: 0 12px

.grupo-subtitulo
  color: white
  text-align: center
  font-weight: bold
  font-size: 1.1rem
  margin-bottom: 12px

.grupo-produtos
  display: flex
  flex-direction: column
  align-items: center
  gap: 16px

.grupo-vazio
  padding: 40px 16px
</style>
