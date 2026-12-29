<script setup lang="ts">
// "Perfil do grupo" — the grupo's profile view, hosted by AtualizarGrupo.vue
// and reached via the Perfil tab (under the lens) and its top sub-tab strip
// (Perfil | Configurações). It is the grupo's storefront exactly
// as a buyer sees it: the SAME page a buyer reaches by tapping the grupo's
// name on a product card (GrupoPublico — read-only header with the público
// contacts, share line, the grupo's shelf, the members). 2026-10-22: the
// header stopped being editable here (no pencils, no privacy switch) — what
// the grupo publishes is edited in Configurações, like a person edits theirs
// in Perfil → Configurações. 2026-12-07: a barra de baixo Produtos | Membros
// saiu, a pedido — a vitrine mostra só os anúncios; os membros ficam em
// Configurações.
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

interface GrupoInfo {
  id: string
  nome: string | null
  username_slug: string | null
  bio: string | null
  /** Creator, root admin, or holder of a perfil/gerenciar grant — sees the visits line. */
  can_manage: boolean
}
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

async function load() {
  loading.value = true
  try {
    const [gRes, logoRes] = await Promise.all([
      api.get(`/auth/grupos/${grupoId.value}`),
      api.get(`/auth/grupos/${grupoId.value}/logo`),
    ])
    if (!gRes.ok) { message.error('Erro ao carregar o grupo'); return }
    grupo.value = await gRes.json()
    if (logoRes.ok) {
      const logoData = await logoRes.json().catch(() => ({}))
      logoUrl.value = logoData?.logo_url ?? null
    }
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
      <div class="container grupo-secao" data-test="secao-produtos">
        <h2 class="grupo-subtitulo">Anúncios do grupo</h2>
        <n-empty
          v-if="produtos.length === 0"
          description="Este grupo ainda não tem anúncios"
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
  // Mesma largura do cabeçalho (PerfilHeader: 600px no meio), para as visitas
  // e o Compartilhar não escaparem para as bordas na tela cheia (2026-12-24).
  width: 100%
  max-width: 600px
  box-sizing: border-box
  margin: 8px auto 0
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

// Mesma coluna da página pública.
.grupo-produtos
  width: 100%
  max-width: 600px
  margin: 0 auto
  // Mesma grade do feed da feirinha: um por linha no celular, dois por linha
  // a partir do tablet (coluna de 45rem, como lá).
  display: grid
  grid-template-columns: 1fr
  gap: 20px
  @media (min-width: $tablet)
    max-width: 45rem
    grid-template-columns: repeat(2, 1fr)
  // Tela cheia (2026-12-24, pedido dela): só a parte dos cards fica larga
  // como a aba Segurança (80vw, ver App.vue), saindo da coluna estreita pelo
  // meio; os cards têm o tamanho e a disposição do feed da feirinha
  // (ComprarFeirinha.vue).
  @media (min-width: $desktop)
    width: 80vw
    max-width: none
    margin-left: calc(50% - 40vw)
    margin-right: 0
    grid-template-columns: repeat(auto-fill, minmax(20rem, 1fr))

</style>
