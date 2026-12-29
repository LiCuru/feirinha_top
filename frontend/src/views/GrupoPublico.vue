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
    <NavVisitante v-if="!authStore.isAuthenticated" aba="produtos" :cabecalho="cabecalhoEl">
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
      <AbasMenu
        value="produtos"
        :abas="abasCompra"
        class="grupo-mercado-subtabs"
        @update:value="onMercadoSubtab"
        @repetir="onMercadoSubtab"
      />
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
        <DenunciarBotao v-if="authStore.isAuthenticated" tipo="grupo" :alvo-id="grupo.id" :nome="nome" />
        <BotaoCompartilhar titulo="Compartilhar a vitrine do grupo" @click="compartilhar" />
      </div>

      <div class="grupo-secao">
        <h2 class="grupo-subtitulo">Anúncios do grupo</h2>
        <!-- Filtros de preço e de etiqueta (2026-12-20), os mesmos da
             vitrine da pessoa e da feirinha. -->
        <FiltrosDoPerfil
          class="grupo-filtros"
          v-if="temAnuncios || temFiltroAtivo(filtros)"
          v-model="filtros"
          :etiquetas="etiquetasDoGrupo"
          @mudou="carregarProdutos"
        />
        <n-spin v-if="carregandoProdutos" />
        <n-empty
          v-else-if="produtos.length === 0"
          :description="temFiltroAtivo(filtros)
            ? 'Nenhum anúncio com esses filtros'
            : 'Este grupo ainda não tem anúncios'"
        />
        <div v-else class="grupo-produtos">
          <!-- O card traz o controle de quantidade, como no Mercado;
               deslogado, ele mexe no carrinho de visitante (prévia). -->
          <ProdutoCard
            v-for="p in produtos"
            :key="p.id"
            :produto="p"
            :data-produto-id="p.id"
            :show-avaliar="false"
            :show-reviews="false"
            :grupo-da-pagina="slug"
            show-compartilhar
            :compartilhar-pagina="!authStore.isAuthenticated"
            etiquetas-filtram
            @filtrar-etiqueta="filtrarPelaEtiquetaDoCard"
            @ver-produto="verProduto"
            @ver-provenancia="onVerProvenancia"
            @go-vendedor="goToVendedor"
            @go-grupo="() => {}"
          />
        </div>
      </div>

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
import AbasMenu, { abasCompra } from '../components/AbasMenu.vue'
import { ref, computed, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { NEmpty, NSpin, NAvatar, useMessage } from 'naive-ui'
import { api } from '../utils/api'
import API_BASE from '../environment/environment'
import { useAuthStore } from '../stores/AuthStore'
import ProdutoCard from '../components/ProdutoCard.vue'
import FiltrosDoPerfil, { paramsDosFiltros, temFiltroAtivo, type FiltrosDoPerfilValor } from '../components/FiltrosDoPerfil.vue'
import type { EtiquetaDaFeira } from '../components/FiltroEtiquetas.vue'
import TituloSticky from '../components/TituloSticky.vue'
import NavVisitante from '../components/NavVisitante.vue'
import PerfilHeader from '../components/PerfilHeader.vue'
import DenunciarBotao from '../components/DenunciarBotao.vue'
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
// Filtros da vitrine do grupo (2026-12-20): preço e etiqueta. `temAnuncios`
// lembra que o grupo TEM anúncios mesmo quando o filtro esvazia a lista.
const filtros = ref<FiltrosDoPerfilValor>({ precoMin: null, precoMax: null, etiqueta: null })
const etiquetasDoGrupo = ref<EtiquetaDaFeira[]>([])
const temAnuncios = ref(false)
const carregandoProdutos = ref(false)
function filtrarPelaEtiquetaDoCard(nome: string) {
  filtros.value = { ...filtros.value, etiqueta: nome.trim().replace(/\s+/g, ' ').toLowerCase() }
  void carregarProdutos()
}
/** Busca só os anúncios (a troca de filtro não recarrega a página do grupo). */
async function buscarProdutos() {
  const filtrando = temFiltroAtivo(filtros.value)
  try {
    const qs = `grupo_slug=${encodeURIComponent(slug.value)}&page_size=60${paramsDosFiltros(filtros.value)}`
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
    etiquetasDoGrupo.value = Array.isArray(data.etiquetas) ? data.etiquetas : []
    if (filtros.value.etiqueta && typeof data.etiqueta_chave === 'string') filtros.value = { ...filtros.value, etiqueta: data.etiqueta_chave }
    if (!filtrando) temAnuncios.value = produtos.value.length > 0
  } catch {
    produtos.value = []
  }
}
async function carregarProdutos() {
  carregandoProdutos.value = true
  try { await buscarProdutos() } finally { carregandoProdutos.value = false }
}
const loading = ref(true)

const nome = computed(() => grupo.value?.nome ?? grupo.value?.username_slug ?? 'Grupo')
const iniciaisGrupo = computed(() => {
  const partes = nome.value.trim().split(/\s+/).filter(Boolean)
  return ((partes[0]?.[0] ?? '') + (partes.length > 1 ? (partes[partes.length - 1]?.[0] ?? '') : '')).toUpperCase() || '?'
})
const cabecalhoEl = ref<HTMLElement | null>(null)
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

  // Outro grupo (troca de @): os filtros do anterior não valem aqui.
  filtros.value = { precoMin: null, precoMax: null, etiqueta: null }
  try {
    await buscarProdutos()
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
$tablet: 640px
$desktop: 900px

.grupo-publico
  padding: 20px 0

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
  // Mesma largura do cabeçalho (PerfilHeader: 600px no meio), para as visitas
  // e o Compartilhar não escaparem para as bordas na tela cheia (2026-12-24).
  width: 100%
  max-width: 600px
  box-sizing: border-box
  margin: 8px auto 0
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

// Largura declarada: sem ela os cartões de produto ficavam com largura de
// conteúdo (align-items: center).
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

// Os filtros na mesma largura da coluna de anúncios.
.grupo-filtros
  width: 100%
  max-width: 600px
  margin: 0 auto 12px

.grupo-vazio
  padding: 40px 16px

.grupo-vazio-sub
  margin: 8px 0 0
  font-size: 0.9rem
  opacity: 0.7
</style>
