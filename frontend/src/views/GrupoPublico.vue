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
      Logged-out visitors arrive here from the Feirinha tab (grupo credit on a
      product card) or the Usuários tab (a person's profile, or the directory
      card); keep that nav so the grupo page reads as part of them. The
      compact strip (logo + name) fades in once the header scrolls away —
      same behaviour as the person's profile under the same tab. Logged in,
      TituloSticky below plays that role instead.
    -->
    <NavVisitante v-if="!authStore.isAuthenticated" :aba="navTab" :cabecalho="cabecalhoEl">
      <template #faixa>
        <n-avatar v-if="grupo?.logo_url" round :size="24" :src="grupo.logo_url" object-fit="cover" />
        <n-avatar v-else round :size="24">{{ iniciaisGrupo }}</n-avatar>
        <span class="nav-visitante-nome">{{ nome }}</span>
      </template>
    </NavVisitante>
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
            <!-- "produtos" já é a sub-aba ativa aqui, e o n-tabs não emite
                 nada ao tocar na aba ativa — o logo não levava a lugar nenhum.
                 O click direto manda à feirinha geral. -->
            <n-icon :size="20" title="Sementes & Produtos" style="vertical-align: middle;" @click="onMercadoSubtab('produtos')">
              <!-- Icon version of /favicon.png — same brand mark Mercado's
                   "Produtos" sub-tab and UserProfile's strip use. -->
              <svg viewBox="0 0 24 24">
                <path fill="currentColor" fill-rule="evenodd" d="M12,1A11,11 0 1,0 12,23A11,11 0 1,0 12,1ZM18.6,11.4C18.6,10.73 18.06,10.2 17.4,10.2H13.61L14.18,7.46C14.2,7.4 14.2,7.33 14.2,7.27C14.2,7.02 14.1,6.79 13.94,6.63L13.3,6L9.35,9.95C9.13,10.17 9,10.47 9,10.8V16.8A1.2,1.2 0 0,0 10.2,18H15.6C16.1,18 16.52,17.7 16.7,17.27L18.52,13.04C18.57,12.9 18.6,12.76 18.6,12.6V11.4M5.4,18H7.8V10.8H5.4V18Z" />
              </svg>
            </n-icon>
          </template>
        </n-tab-pane>
        <n-tab-pane name="compras">
          <template #tab>
            <n-icon :size="20" title="Minhas Compras" style="vertical-align: middle;">
              <!-- Stacked-cash glyph — same one Mercado's "Compras"/"Minhas
                   vendas" sub-tabs use. -->
              <svg viewBox="0 0 24 24"><path fill="currentColor" d="M5,6H23V18H5V6M14,9A3,3 0 0,1 17,12A3,3 0 0,1 14,15A3,3 0 0,1 11,12A3,3 0 0,1 14,9M9,8A2,2 0 0,1 7,10V14A2,2 0 0,1 9,16H19A2,2 0 0,1 21,14V10A2,2 0 0,1 19,8H9M1,10H3V20H19V22H1V10Z"/></svg>
            </n-icon>
          </template>
        </n-tab-pane>
      </n-tabs>
    </Teleport>

    <n-spin v-if="loading" style="display: flex; justify-content: center; padding: 40px;" />

    <template v-else-if="grupo && podeVer">
      <TituloSticky v-if="authStore.isAuthenticated" :texto="nome" icone="mercado" />
      <!--
        Header laid out like UserProfile's seller header (avatar + nome +
        @slug in a row, bio below) — read-only here, so no pencils. The
        wrapper is what NavVisitante watches (logged out).
      -->
      <div ref="cabecalhoEl">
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
      </div>
      <!-- Boca a boca: a gestora manda o link da vitrine do grupo no
           WhatsApp (prévia com logo e nome vem de /previa/g/:slug). Abaixo
           da descrição e dos contatos, à direita — igual à vitrine da pessoa. -->
      <div class="grupo-acoes">
        <!-- Linha de visitas só para quem gere o grupo (o servidor decide:
             403 → a linha não aparece). Visitante vê só o Compartilhar. -->
        <VisitasVitrineLinha v-if="authStore.isAuthenticated && grupo" tipo="grupo" :slug="slug" />
        <BotaoCompartilhar titulo="Compartilhar a vitrine do grupo" @click="compartilhar" />
      </div>

      <div v-if="aba === 'produtos'" class="grupo-secao">
        <h2 class="grupo-subtitulo">Anúncios do grupo</h2>
        <!-- D48: com repasse atrasado a vitrine esconde os anúncios do grupo;
             dizer "ainda não tem anúncios" seria mentira. Sem valores: a
             dívida do grupo é assunto de quem gere (Repasses do grupo). -->
        <n-empty
          v-if="produtos.length === 0"
          :description="grupo.vendas_suspensas
            ? 'Os anúncios deste grupo estão suspensos no momento'
            : 'Este grupo ainda não tem anúncios'"
        />
        <div v-else class="grupo-produtos">
          <!-- Logado, o card traz o controle de quantidade (carrinho), como
               no Mercado; deslogado, no lugar dele vai "Entrar para comprar". -->
          <ProdutoCard
            v-for="p in produtos"
            :key="p.id"
            :produto="p"
            :data-produto-id="p.id"
            :login-redirect="redirectPosLogin(p.id)"
            :show-stepper="authStore.isAuthenticated"
            :show-avaliar="false"
            :show-reviews="false"
            :show-denounce="false"
            :grupo-da-pagina="slug"
            show-compartilhar
            :compartilhar-pagina="!authStore.isAuthenticated"
            @ver-produto="verProduto"
            @ver-provenancia="onVerProvenancia"
            @go-vendedor="goToVendedor"
            @go-grupo="() => {}"
          >
            <!-- Deslogado: convite para entrar — depois do login a pessoa
                 volta a ESTA vitrine, rolada até o anúncio que tocou. -->
            <template v-if="!authStore.isAuthenticated" #footer>
              <n-button size="small" type="info" ghost class="cta-entrar" data-test="cta-entrar" @click="entrarParaComprar(p.id, p.titulo)">
                Entrar para comprar
              </n-button>
            </template>
          </ProdutoCard>
        </div>
      </div>

      <!--
        Membros — mesmos cartões do "Nosso Perfil". A lista vem já filtrada do
        backend: só entram membros que optaram por perfil público, então pode
        ficar vazia mesmo num grupo cheio.
      -->
      <div v-else class="grupo-secao">
        <h2 class="grupo-subtitulo">Membros</h2>
        <n-empty
          v-if="membros.length === 0"
          description="Nenhum membro com perfil público"
        />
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

      <!-- Barra inferior no mesmo padrão das outras telas: teleportada para
           fora da área de rolagem (#app-bottom-slot), que existe também para
           quem não está logado. -->
      <Teleport to="#app-bottom-slot">
        <div class="bottom-action-bar" :class="{ 'lens-grupo': !!grupoContexto }">
          <button class="bottom-action-btn" :class="{ active: aba === 'produtos' }" @click="aba = 'produtos'">
            <n-icon :size="20">
              <svg viewBox="0 0 24 24"><path fill="currentColor" d="M5,6H23V18H5V6M14,9A3,3 0 0,1 17,12A3,3 0 0,1 14,15A3,3 0 0,1 11,12A3,3 0 0,1 14,9M9,8A2,2 0 0,1 7,10V14A2,2 0 0,1 9,16H19A2,2 0 0,1 21,14V10A2,2 0 0,1 19,8H9M1,10H3V20H19V22H1V10Z"/></svg>
            </n-icon>
            <span>Produtos</span>
          </button>
          <button class="bottom-action-btn" :class="{ active: aba === 'membros' }" @click="aba = 'membros'">
            <n-icon :size="20">
              <svg viewBox="0 0 24 24"><path fill="currentColor" d="M16,13C15.71,13 15.38,13 15.03,13.05C16.19,13.89 17,15 17,16.5V19H23V16.5C23,14.17 18.33,13 16,13M8,13C5.67,13 1,14.17 1,16.5V19H15V16.5C15,14.17 10.33,13 8,13M8,11A3,3 0 0,0 11,8A3,3 0 0,0 8,5A3,3 0 0,0 5,8A3,3 0 0,0 8,11M16,11A3,3 0 0,0 19,8A3,3 0 0,0 16,5A3,3 0 0,0 13,8A3,3 0 0,0 16,11Z"/></svg>
            </n-icon>
            <span>Membros</span>
          </button>
        </div>
      </Teleport>
    </template>

    <!--
      Grupo privado visto por quem não está logado: mesma resposta que o perfil
      pessoal dá — a página existe, mas não é pública. Quem está logado
      continua vendo (a privacidade fecha a vitrine para fora, não para dentro
      da feirinha).
    -->
    <div v-else-if="grupo && !podeVer" class="grupo-vazio">
      <h1 class="grupo-nome">Este grupo não é público</h1>
      <p class="grupo-vazio-sub">Entre na feirinha para ver a página do grupo.</p>
    </div>

    <div v-else class="grupo-vazio">
      <h1 class="grupo-nome">Grupo não encontrado</h1>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { guardarIntencaoDeCompra } from '../utils/intencaoDeCompra'
import { useRoute, useRouter } from 'vue-router'
import { NEmpty, NSpin, NTabs, NTabPane, NIcon, NAvatar, useMessage } from 'naive-ui'
import { api } from '../utils/api'
import API_BASE from '../environment/environment'
import { useAuthStore } from '../stores/AuthStore'
import { grupoContexto } from '../stores/GrupoContexto'
import ProdutoCard from '../components/ProdutoCard.vue'
import TituloSticky from '../components/TituloSticky.vue'
import NavVisitante from '../components/NavVisitante.vue'
import PerfilHeader from '../components/PerfilHeader.vue'
import BotaoCompartilhar from '../components/BotaoCompartilhar.vue'
import { compartilharLink } from '../utils/compartilhar'
import { registrarVisitaVitrine } from '../utils/visitaVitrine'
import VisitasVitrineLinha from '../components/VisitasVitrineLinha.vue'
import { rolarAteProduto } from '../utils/rolarAteProduto'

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
  perfil_publico?: boolean
  /** D48: repasse atrasado tira o grupo da vitrine (só o booleano é público). */
  vendas_suspensas?: boolean
  membros?: MembroPublico[]
  whatsapps?: { id: string; whatsapp_number: string }[]
  redes_sociais?: { id: string; social_profile: string }[]
  endereco?: EnderecoPublico | null
}

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()

/** Membro na vitrine pública — sem e-mail (ver GrupoService.membrosPublicos). */
interface MembroPublico {
  id: string
  nome: string | null
  username_slug: string | null
  avatar_url: string | null
  bio: string | null
  is_creator: boolean
}

const aba = ref<'produtos' | 'membros'>('produtos')
const slug = computed(() => String(route.params.slug ?? ''))
const grupo = ref<GrupoPublicoInfo | null>(null)
const produtos = ref<any[]>([])
const loading = ref(true)

const nome = computed(() => grupo.value?.nome ?? grupo.value?.username_slug ?? 'Grupo')
const iniciaisGrupo = computed(() => {
  const partes = nome.value.trim().split(/\s+/).filter(Boolean)
  return ((partes[0]?.[0] ?? '') + (partes.length > 1 ? (partes[partes.length - 1]?.[0] ?? '') : '')).toUpperCase() || '?'
})
// Logged-out nav: which tab this page is nested under (Usuários directory and
// person profiles reached from it set ?from=usuarios; Feirinha otherwise).
const navTab = computed<'produtos' | 'usuarios'>(() => route.query.from === 'usuarios' ? 'usuarios' : 'produtos')
const cabecalhoEl = ref<HTMLElement | null>(null)
const membros = computed<MembroPublico[]>(() => grupo.value?.membros ?? [])

function nomeMembro(m: MembroPublico): string { return m.nome ?? m.username_slug ?? 'Pessoa' }
function initialsMembro(m: MembroPublico): string {
  const nome = m.nome ?? m.username_slug ?? ''
  if (!nome) return '?'
  const partes = nome.trim().split(/\s+/).filter(Boolean)
  return ((partes[0]?.[0] ?? '') + (partes.length > 1 ? (partes[partes.length - 1]?.[0] ?? '') : '')).toUpperCase() || '?'
}
function verMembro(m: MembroPublico) {
  if (!m.username_slug) return
  // Carry the logged-out tab along so the person's page nests under the same one.
  router.push({ name: 'user-profile', params: { slug: m.username_slug }, query: navTab.value === 'usuarios' ? { from: 'usuarios' } : {} })
}

// Mesma regra do UserProfile: quem está logado vê qualquer grupo; visitante
// deslogado só vê os que optaram pela vitrine pública. `perfil_publico` vem
// como true por padrão do banco, então grupo antigo continua aberto.
const podeVer = computed(() => authStore.isAuthenticated || grupo.value?.perfil_publico === true)
const message = useMessage()

/** Link da vitrine do grupo — só o link, sem texto antes (a prévia com foto e nome vem do /previa/g/:slug). */
async function compartilhar() {
  const url = window.location.origin + window.location.pathname
  const r = await compartilharLink({ titulo: nome.value, url })
  if (r === 'copiado') message.success('Link copiado! É só colar no WhatsApp.')
  else if (r === 'falhou') message.info(url, { duration: 10000 })
}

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
/** Deslogado: entra pela aba Entrar e volta ao anúncio depois do login (mesmo caminho da tela de entrada). */
/** Depois do login, de volta a esta vitrine com o anúncio tocado na tela (ver `rolarAteProdutoDaQuery`). */
function redirectPosLogin(id: string): string {
  return `/g/${encodeURIComponent(slug.value)}?produto=${encodeURIComponent(id)}`
}
function entrarParaComprar(id: string, titulo?: string | null) {
  // Guarda o anúncio: depois do login ele vai sozinho para o carrinho.
  guardarIntencaoDeCompra(id, titulo)
  router.push({ name: 'login', query: { tab: 'entrar', redirect: redirectPosLogin(id) } })
}
/** `?produto=<id>` (link compartilhado do card, volta do login): rola até o
 *  card e limpa a query para o reload não rolar de novo. Se o card não está na
 *  vitrine — estoque zerado sai da prateleira (2026-10-20), anúncio pausado,
 *  fora da área de entrega — o link não pode morrer em silêncio: abre a página
 *  do anúncio, que mostra o produto, diz por que não dá para comprar agora e
 *  trava carrinho e compra (2026-11-19). `replace`, para o Voltar não quicar. */
async function rolarAteProdutoDaQuery() {
  const produtoId = typeof route.query.produto === 'string' ? route.query.produto : null
  if (!produtoId) return
  const achou = await rolarAteProduto(produtoId)
  if (achou) router.replace({ query: { ...route.query, produto: undefined } })
  else router.replace({ name: 'produto', params: { id: produtoId } })
}
function goToVendedor(v: { username_slug?: string | null } | null) {
  if (v?.username_slug) router.push({ name: 'user-profile', params: { slug: v.username_slug } })
}
// Plantio / colheita / fabricação do anúncio: a mesma rota pública das outras
// vitrines (/atividades/:id) — sem este handler o toque na lâmina não ia a lugar
// nenhum na vitrine deslogada do grupo.
function onVerProvenancia(payload: { kind: 'producao'; id: string }) {
  router.push({ name: 'atividade-detail', params: { atividadeId: payload.id } })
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

  // @ antigo (o grupo trocou de nome depois de o link ser espalhado — bio do
  // Instagram, WhatsApp): a API resolve pelo histórico e devolve o @ atual.
  // Troca o endereço da barra pelo atual, mantendo a query (utm, produto);
  // o `watch(slug)` recarrega tudo com o @ certo, e o `loading` segue até lá.
  const atual = grupo.value?.username_slug
  if (atual && atual !== slug.value) {
    router.replace({ name: 'grupo-publico', params: { slug: atual }, query: route.query })
    return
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
  // Origem da visita (POSICIONAMENTO §11). Só vitrine que existe e é visível;
  // visita do próprio membro logado conta como "logado" e o resumo separa.
  if (grupo.value && podeVer.value) {
    registrarVisitaVitrine({
      tipo: 'grupo', slug: slug.value, logado: authStore.isAuthenticated,
      produtoId: typeof route.query.produto === 'string' ? route.query.produto : null,
      query: route.query as Record<string, unknown>,
    })
  }
  void rolarAteProdutoDaQuery()
}

onMounted(carregar)
watch(slug, carregar)
</script>

<style scoped lang="sass">
// Convite de compra na vitrine deslogada — mesmo respiro da tela de entrada.
// Esquema invertido: fundo preto (o mesmo da página) e letras/borda no azul
// `info` — o `ghost` do Naive dá texto e borda azuis sobre fundo transparente;
// o preto é forçado aqui para não herdar o fundo translúcido do card.
.cta-entrar
  display: flex
  margin: 10px auto 0
  width: max-content
  background-color: rgb(24, 24, 28)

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

// Linha do "Compartilhar": abaixo da descrição/contatos, encostada à direita.
// Linha de visitas (só gestora) à esquerda, Compartilhar à direita.
.grupo-acoes
  display: flex
  align-items: center
  justify-content: flex-end
  gap: 10px
  padding: 0 4px
  margin-top: 8px
  // O Compartilhar é sempre o último filho e fica preso à direita, com ou
  // sem a linha de visitas antes dele (que, quando existe, fica à esquerda).
  > :last-child
    margin-left: auto

.grupo-secao
  margin-top: 28px
  padding: 0 12px

.grupo-subtitulo
  color: white
  text-align: center
  font-weight: bold
  font-size: 1.1rem
  margin-bottom: 12px

// Produtos e membros compartilham a MESMA coluna: sem uma largura declarada
// os cartões de produto ficavam com largura de conteúdo (align-items: center)
// enquanto os de membro esticavam a seção inteira, e as duas abas não batiam.
.grupo-produtos,
.membro-lista
  width: 100%
  max-width: 600px
  margin: 0 auto

.grupo-produtos
  display: flex
  flex-direction: column
  gap: 16px

// ── Membros — mesmos cartões do "Nosso Perfil" ─────────────────────────────
.membro-lista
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
  margin: 4px 0 0
  font-size: 0.9rem
  color: rgba(255, 255, 255, 0.7)

// ── Barra inferior — mesmo padrão de AtualizarPerfil/AtualizarGrupo/Mercado.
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

// Lente (contexto de grupo): o destaque acompanha o âmbar do topo, em vez de
// deixar a barra como o único elemento preso no verde da marca.
.bottom-action-bar.lens-grupo
  .bottom-action-btn.active
    color: #e8a24a

    &::before
      background-color: #e8a24a

.grupo-vazio
  padding: 40px 16px

.grupo-vazio-sub
  margin: 8px 0 0
  font-size: 0.9rem
  opacity: 0.7
</style>
