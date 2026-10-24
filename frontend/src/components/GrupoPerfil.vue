<script setup lang="ts">
// "Perfil do grupo" — the grupo's profile view, hosted by AtualizarGrupo.vue
// and reached via the Perfil tab (under the lens) and its top sub-tab strip
// (Produtos | Membros | Configurações). It is the grupo's storefront exactly
// as a buyer sees it: the SAME page a buyer reaches by tapping the grupo's
// name on a product card (GrupoPublico — read-only header with the público
// contacts, share line, the grupo's shelf, the members). 2026-10-22: the
// header stopped being editable here (no pencils, no privacy switch) — what
// the grupo publishes is edited in Configurações, like a person edits theirs
// in Perfil → Configurações. 2026-10-23: Produtos | Membros is this view's own
// bottom bar (teleported to #app-bottom-slot), the same bar GrupoPublico draws
// — the host's top strip is just Perfil | Configurações. `aba` is only the
// starting half (deep link ?aba=membros); taps on the bar switch locally.
import { ref, computed, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useMessage } from 'naive-ui'
import { api } from '../utils/api'
import PerfilHeader from './PerfilHeader.vue'
import ProdutoCard from './ProdutoCard.vue'
import TituloSticky from './TituloSticky.vue'
import BotaoCompartilhar from './BotaoCompartilhar.vue'
import VisitasVitrineLinha from './VisitasVitrineLinha.vue'
import { compartilharLink } from '../utils/compartilhar'
import { useGrupoContatos } from '../utils/useGrupoContatos'
import { grupoContexto } from '../stores/GrupoContexto'

interface GrupoInfo {
  id: string
  nome: string | null
  username_slug: string | null
  bio: string | null
  /** Creator, root admin, or holder of a perfil/gerenciar grant — sees the visits line. */
  can_manage: boolean
  /** D48: repasse atrasado tira os anúncios do grupo da vitrine. */
  vendas_suspensas?: boolean
}
interface MembroPerfil {
  id: string
  email: string
  nome: string | null
  username_slug: string | null
  avatar_url: string | null
  bio: string | null
  is_creator: boolean
}

/** Metade da vitrine com que abrir (?aba=membros no deep link); depois a barra de baixo manda. */
const props = withDefaults(defineProps<{ aba?: 'produtos' | 'membros' }>(), { aba: 'produtos' })
const aba = ref<'produtos' | 'membros'>(props.aba)
watch(() => props.aba, (v) => { aba.value = v })

const route = useRoute()
const router = useRouter()
const message = useMessage()

const grupoId = computed(() => String(route.params.grupoId))

// Contact block (WhatsApp / redes sociais / endereço) — the same composable the
// settings screen uses, but here only the contacts marked PÚBLICO are shown:
// that is what the public page (/g/:slug) publishes, and this view must read
// exactly like it. (The public endpoint needs an @; the grupo may have none
// yet, so the lists come by id and are filtered client-side.)
const contatos = useGrupoContatos(grupoId)
const whatsappsPublicos = computed(() => contatos.whatsappsHeader.value.filter((w) => w.publico))
const sociaisPublicas = computed(() => contatos.sociaisHeader.value.filter((s) => s.publico))
const enderecosPublicos = computed(() => contatos.enderecosHeader.value.filter((e) => e.publico))

const grupo = ref<GrupoInfo | null>(null)
const logoUrl = ref<string | null>(null)
const membros = ref<MembroPerfil[]>([])
const produtos = ref<any[]>([])
const loading = ref(true)

const nomeGrupo = computed(() => grupo.value?.nome ?? grupo.value?.username_slug ?? 'Grupo')
const slugGrupo = computed(() => grupo.value?.username_slug ?? null)

// ── Vitrine: os mesmos cards e rotas da página pública do grupo ──
function verProduto(id: string) { router.push({ name: 'produto', params: { id } }) }
function goToVendedor(v: { username_slug?: string | null } | null) {
  if (v?.username_slug) router.push({ name: 'user-profile', params: { slug: v.username_slug } })
}
function onVerProvenancia(payload: { kind: 'producao'; id: string }) {
  router.push({ name: 'atividade-detail', params: { atividadeId: payload.id } })
}
/** Link público da vitrine (/g/@) — o mesmo que a página pública compartilha. Sem @, não há link. */
async function compartilhar() {
  if (!slugGrupo.value) return
  const url = `${window.location.origin}/g/${encodeURIComponent(slugGrupo.value)}`
  const r = await compartilharLink({ titulo: nomeGrupo.value, url })
  if (r === 'copiado') message.success('Link copiado! É só colar no WhatsApp.')
  else if (r === 'falhou') message.info(url, { duration: 10000 })
}
/** A prateleira do grupo pelo id (o grupo pode ainda não ter @) — só anúncios aprovados e com estoque, como na vitrine. */
async function carregarProdutos() {
  try {
    const res = await api.get(`/auth/produtos?grupo_id=${encodeURIComponent(grupoId.value)}&page_size=60`)
    const data = res.ok ? await res.json() : { items: [] }
    produtos.value = Array.isArray(data?.items) ? data.items : []
  } catch {
    produtos.value = []
  }
}

function nomeMembro(m: MembroPerfil): string { return m.nome ?? m.username_slug ?? m.email }
function initialsMembro(m: MembroPerfil): string {
  const name = m.nome ?? m.username_slug ?? m.email
  if (!name) return '?'
  const parts = name.trim().split(/\s+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '')).toUpperCase() || '?'
}
function verMembro(m: MembroPerfil) {
  if (m.username_slug) router.push({ name: 'user-profile', params: { slug: m.username_slug } })
}

async function load() {
  loading.value = true
  try {
    const [gRes, logoRes, mRes] = await Promise.all([
      api.get(`/auth/grupos/${grupoId.value}`),
      api.get(`/auth/grupos/${grupoId.value}/logo`),
      api.get(`/auth/grupos/${grupoId.value}/members`),
    ])
    if (!gRes.ok) { message.error('Erro ao carregar o grupo'); return }
    grupo.value = await gRes.json()
    if (logoRes.ok) {
      const logoData = await logoRes.json().catch(() => ({}))
      logoUrl.value = logoData?.logo_url ?? null
    }
    if (mRes.ok) membros.value = await mRes.json()
    // Contacts load for every member; only the público ones are drawn.
    void contatos.carregar()
    void carregarProdutos()
  } catch {
    message.error('Erro de conexão')
  } finally {
    loading.value = false
  }
}

watch(grupoId, load)
onMounted(load)

</script>

<template>
  <div class="grupo-perfil">
    <n-spin v-if="loading" style="display: flex; justify-content: center; padding: 40px;" />
    <n-empty v-else-if="!grupo" description="Grupo não encontrado" style="margin-top: 30px;" />
    <template v-else>
      <TituloSticky :texto="nomeGrupo" icone="grupos" />
      <!--
        Identity header — the SAME component the public page (GrupoPublico)
        draws, with the same props: read-only (no pencils, no privacy switch)
        and only the público contacts. What a member sees here is what a
        buyer sees at /g/:slug. Editing lives in Configurações.
      -->
      <div class="container">
        <PerfilHeader
          :avatar-url="logoUrl"
          :nome="grupo.nome ?? grupo.username_slug"
          :slug="grupo.username_slug"
          :bio="grupo.bio"
          com-contatos
          com-endereco-principal
          :whatsapps="whatsappsPublicos"
          :redes-sociais="sociaisPublicas"
          :enderecos="enderecosPublicos"
        />
        <!-- Mesma linha da página pública: visitas (quem gere) à esquerda,
             Compartilhar à direita. As duas precisam do @ do grupo — sem @
             não existe link público ainda, e a linha diz isso. -->
        <div class="grupo-acoes">
          <template v-if="slugGrupo">
            <VisitasVitrineLinha v-if="grupo.can_manage" tipo="grupo" :slug="slugGrupo" />
            <BotaoCompartilhar titulo="Compartilhar a vitrine do grupo" @click="compartilhar" />
          </template>
          <span v-else class="grupo-sem-slug" data-test="sem-slug">
            Defina o @ do grupo para a vitrine ter um link para compartilhar.
          </span>
        </div>
      </div>

      <!-- Anúncios do grupo — os mesmos cards da página pública (com o
           controle de quantidade, como lá para quem está logado). -->
      <div v-if="aba === 'produtos'" class="container grupo-secao" data-test="secao-produtos">
        <h2 class="grupo-subtitulo">Anúncios do grupo</h2>
        <n-empty
          v-if="produtos.length === 0"
          :description="grupo.vendas_suspensas
            ? 'Os anúncios deste grupo estão suspensos no momento'
            : 'Este grupo ainda não tem anúncios'"
        />
        <div v-else class="grupo-produtos">
          <ProdutoCard
            v-for="p in produtos"
            :key="p.id"
            :produto="p"
            :data-produto-id="p.id"
            :show-avaliar="false"
            :show-reviews="false"
            :show-denounce="false"
            :grupo-da-pagina="slugGrupo"
            show-compartilhar
            @ver-produto="verProduto"
            @ver-provenancia="onVerProvenancia"
            @go-vendedor="goToVendedor"
            @go-grupo="() => {}"
          />
        </div>
      </div>

      <!-- Membros — same full-width cards as the logged-out Usuários directory. -->
      <div v-else class="container grupo-secao" data-test="secao-membros">
        <h2 class="grupo-subtitulo">Membros</h2>
        <n-empty v-if="membros.length === 0" description="Nenhum membro" />
        <div v-else class="membro-lista">
          <div v-for="m in membros" :key="m.id" class="membro-card" @click="verMembro(m)">
            <n-avatar v-if="m.avatar_url" round :size="80" :src="m.avatar_url" object-fit="cover" />
            <n-avatar v-else round :size="80">{{ initialsMembro(m) }}</n-avatar>
            <div class="membro-info">
              <div class="membro-nome" :class="{ 'is-link': !!m.username_slug }">
                {{ nomeMembro(m) }}
                <n-tag v-if="m.is_creator" type="success" size="small" style="margin-left: 6px;">Criador</n-tag>
              </div>
              <div v-if="m.username_slug" class="membro-slug">@{{ m.username_slug }}</div>
              <p v-if="m.bio" class="membro-bio">{{ m.bio }}</p>
            </div>
          </div>
        </div>
      </div>

      <!-- Barra inferior Produtos | Membros — a MESMA da página pública
           (GrupoPublico), para a vitrine ler igual vista pela aba Perfil ou
           pelo Mercado. Teleportada para fora da área de rolagem. -->
      <Teleport to="#app-bottom-slot">
        <div class="bottom-action-bar" :class="{ 'lens-grupo': !!grupoContexto }">
          <button class="bottom-action-btn" :class="{ active: aba === 'produtos' }" data-test="barra-produtos" @click="aba = 'produtos'">
            <n-icon :size="20">
              <svg viewBox="0 0 24 24"><path fill="currentColor" d="M5,6H23V18H5V6M14,9A3,3 0 0,1 17,12A3,3 0 0,1 14,15A3,3 0 0,1 11,12A3,3 0 0,1 14,9M9,8A2,2 0 0,1 7,10V14A2,2 0 0,1 9,16H19A2,2 0 0,1 21,14V10A2,2 0 0,1 19,8H9M1,10H3V20H19V22H1V10Z"/></svg>
            </n-icon>
            <span>Produtos</span>
          </button>
          <button class="bottom-action-btn" :class="{ active: aba === 'membros' }" data-test="barra-membros" @click="aba = 'membros'">
            <n-icon :size="20">
              <svg viewBox="0 0 24 24"><path fill="currentColor" d="M16,13C15.71,13 15.38,13 15.03,13.05C16.19,13.89 17,15 17,16.5V19H23V16.5C23,14.17 18.33,13 16,13M8,13C5.67,13 1,14.17 1,16.5V19H15V16.5C15,14.17 10.33,13 8,13M8,11A3,3 0 0,0 11,8A3,3 0 0,0 8,5A3,3 0 0,0 5,8A3,3 0 0,0 8,11M16,11A3,3 0 0,0 19,8A3,3 0 0,0 16,5A3,3 0 0,0 13,8A3,3 0 0,0 16,11Z"/></svg>
            </n-icon>
            <span>Membros</span>
          </button>
        </div>
      </Teleport>
    </template>
  </div>
</template>

<style scoped lang="sass">
$tablet: 640px
$desktop: 900px

.grupo-perfil
  padding-top: 20px

.container
  width: 100%
  max-width: 720px
  margin: 0 auto 20px
  padding: 0 14px
  box-sizing: border-box

// Header styling lives in PerfilHeader (shared with UserProfile / GrupoPublico).

// Linha do Compartilhar — igual à página pública: visitas à esquerda (quando
// há), Compartilhar sempre preso à direita.
.grupo-acoes
  display: flex
  align-items: center
  justify-content: flex-end
  gap: 10px
  padding: 0 4px
  margin-top: 8px
  > :last-child
    margin-left: auto

.grupo-sem-slug
  font-size: 0.85rem
  color: rgba(255, 255, 255, 0.55)

.grupo-secao
  margin-top: 8px

.grupo-subtitulo
  color: white
  text-align: center
  font-weight: bold
  font-size: 1.1rem
  margin-bottom: 12px

// Mesma coluna da página pública: cards de produto e de membro na mesma largura.
.grupo-produtos
  width: 100%
  max-width: 600px
  margin: 0 auto
  display: flex
  flex-direction: column
  gap: 16px

// Member cards — same look as PublicUsuarios' one-per-line cards.
.membro-lista
  max-width: 600px
  margin: 0 auto

  display: flex
  flex-direction: column
  gap: 14px

.membro-card
  background-color: rgba(255, 255, 255, 0.04)
  border-radius: 10px
  padding: 16px
  display: flex
  align-items: center
  gap: 16px
  cursor: pointer
  :deep(.n-avatar)
    flex-shrink: 0
  &:hover .membro-nome
    text-decoration: underline

.membro-info
  display: flex
  flex-direction: column
  gap: 4px
  min-width: 0

.membro-nome
  font-weight: 600
  font-size: 1.05rem
  color: rgba(255, 255, 255, 0.9)
  // O card abre o perfil do membro: nome na cor de link quando há perfil.
  &.is-link
    color: var(--cor-link)

.membro-slug
  font-size: 0.85rem
  color: rgba(255, 255, 255, 0.5)
  overflow: hidden
  text-overflow: ellipsis
  white-space: nowrap

.membro-bio
  font-size: 0.9rem
  color: rgba(255, 255, 255, 0.6)
  margin: 4px 0 0
  display: -webkit-box
  -webkit-line-clamp: 2
  -webkit-box-orient: vertical
  overflow: hidden

// ── Barra inferior — copiada de GrupoPublico (mesmo markup, mesmas cores).
// Estilos escopados acompanham o markup teleportado, então vivem aqui.
.bottom-action-bar
  width: 100%
  background-color: rgb(24, 24, 28)
  border-top: 1px solid rgba(255, 255, 255, 0.1)
  display: flex
  justify-content: space-evenly
  align-items: stretch
  height: 64px
  @media (min-width: $tablet)
    max-width: 45rem
    margin: 0 auto

.bottom-action-btn
  position: relative
  flex: 1
  display: flex
  flex-direction: column
  align-items: center
  justify-content: center
  gap: 3px
  background: none
  border: none
  cursor: pointer
  color: rgba(255, 255, 255, 0.75)
  font-size: 0.72rem
  font-family: inherit
  padding: 0
  transition: background-color 0.15s, color 0.15s

  &::before
    content: ''
    position: absolute
    top: 0
    left: 0
    right: 0
    height: 2px
    background-color: transparent
    transition: background-color 0.15s

  &:hover
    background-color: rgba(255, 255, 255, 0.06)
    color: #fff

  &:active
    background-color: rgba(255, 255, 255, 0.1)

  &.active
    color: #7fe7c4

    &::before
      background-color: #7fe7c4

// Lente (contexto de grupo): o destaque acompanha o âmbar do topo.
.bottom-action-bar.lens-grupo
  .bottom-action-btn.active
    color: #e8a24a

    &::before
      background-color: #e8a24a
</style>
