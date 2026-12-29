<template>
  <div class="user-profile-page">
    <!-- Logged-out nav (Entrar / Feirinha / Usuários) + the compact seller
         strip that fades in once the full header scrolls away. See
         NavVisitante for why it is one sticky block. -->
    <NavVisitante aba="produtos" :cabecalho="headerRef">
      <template #faixa>
        <n-avatar v-if="avatarUrl" round :size="24" :src="avatarUrl" object-fit="cover" />
        <n-avatar v-else-if="perfilPrivado" round :size="24"><svg viewBox="0 0 24 24" style="width: 14px; height: 14px;"><path fill="currentColor" :d="LOCK_PATH" /></svg></n-avatar>
        <n-avatar v-else round :size="24">{{ initials }}</n-avatar>
        <span class="nav-visitante-nome">{{ nome }}</span>
      </template>
    </NavVisitante>

    <!--
      Authenticated viewer on someone else's profile → surface Mercado's
      "Sementes & Produtos" sub-tab strip in the TopMenu, so this seller's
      storefront reads as nested inside that sub-menu (Produtos active).
    -->
    <Teleport v-if="authStore.isAuthenticated && !isOwner" to="#topmenu-actions-slot">
      <AbasMenu
        value="produtos"
        :abas="abasCompra"
        class="perfil-mercado-subtabs"
        @update:value="onMercadoSubtab"
        @repetir="onMercadoSubtab"
      />
    </Teleport>

    <div class="container seller-identidade">
      <div ref="headerRef" class="seller-header">
        <!--
          Vendor's on-display avatar (from `/auth/profile/avatar`). Rendered
          conditionally — Naive UI's n-avatar prioritizes a default slot over
          the `src` prop, so we render the image-only variant when the URL is
          present and the initials slot when it isn't, instead of mixing both
          (which would always show the initials).
        -->
        <n-avatar
          v-if="avatarUrl"
          round
          :size="48"
          class="seller-avatar"
          :src="avatarUrl"
          object-fit="cover"
        />
        <!-- Perfil privado: a foto fica escondida; um cadeado no lugar. -->
        <n-avatar
          v-else-if="perfilPrivado"
          round
          :size="48"
          class="seller-avatar"
          title="Perfil privado"
        ><svg viewBox="0 0 24 24" style="width: 24px; height: 24px;"><path fill="currentColor" :d="LOCK_PATH" /></svg></n-avatar>
        <n-avatar
          v-else
          round
          :size="48"
          class="seller-avatar"
        >{{ initials }}</n-avatar>
        <div>
          <div class="seller-nome">{{ nome }}</div>
          <div class="seller-handle">@{{ slug }}</div>
          <!--
            Every grupo this person belongs to — active membership, grupos they
            created, and any they have published listings under (see
            UserService.getUserByUsernameSlug, which unions the three).

            Since 2026-10-31 the server returns this list ONLY when the person
            authorized it (perfil_mostra_grupos, in Configurações) and the
            profile is public; the same authorization lets the listings they
            post through a grupo appear on this shelf. Without it: personal
            listings only, no grupos — the association is personal data and
            the grupo is the seller of record of its own listings.
            Azul `info` (o mesmo do botão Compartilhar) quando o nome leva à
            vitrine do grupo — é clicável, e a cor diz isso.
          -->
          <div v-if="grupos.length" class="seller-grupos">
            <a
              v-for="g in grupos"
              :key="g.id"
              class="seller-grupo"
              :class="{ 'is-link': !!g.username_slug }"
              :style="g.username_slug ? estiloLink : undefined"
              @click="goToGrupo(g)"
            >{{ g.nome ?? 'Grupo' }}</a>
          </div>
        </div>
        <!--
          O toggle público/privado saiu daqui: mora na EDIÇÃO do perfil
          (AtualizarPerfil), junto do resto do que se configura sobre a conta.
          Esta página é a vitrine que ele controla, não o painel de controle.
        -->
      </div>
      <p v-if="bio" class="seller-bio">{{ bio }}</p>

      <!--
        Contacts this person marked público. The API double-gates them (the
        contact must be público AND `perfil_publico` on), so anything that
        arrives here is already cleared for public view — no filtering to do
        client-side. Same layout as PerfilHeader's read-only contact block, so
        a person and a grupo storefront read identically.
      -->
      <div v-if="temContatos" class="seller-contatos">
        <a
          v-for="w in whatsapps"
          :key="'w-' + w.id"
          class="seller-contato seller-contato-link"
          :href="linkWhatsapp(w.whatsapp_number)"
          target="_blank"
          rel="noopener"
        >
          <span class="seller-contato-icone"><svg viewBox="0 0 24 24" fill="currentColor"><path :d="WHATSAPP_PATH" /></svg></span>
          <span class="seller-contato-texto">{{ formatarTelefone(w.whatsapp_number) }}</span>
        </a>

        <component
          :is="linkSocial(s.social_profile) ? 'a' : 'div'"
          v-for="s in redesSociais"
          :key="'s-' + s.id"
          class="seller-contato"
          :class="{ 'seller-contato-link': !!linkSocial(s.social_profile) }"
          :href="linkSocial(s.social_profile) ?? undefined"
          :target="linkSocial(s.social_profile) ? '_blank' : undefined"
          rel="noopener"
        >
          <span class="seller-contato-icone"><RedeSocialIcone :perfil="s.social_profile" /></span>
          <span class="seller-contato-texto">{{ rotuloSocial(s.social_profile) }}</span>
        </component>

        <div v-for="e in enderecos" :key="'e-' + e.id" class="seller-contato">
          <span class="seller-contato-icone"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12,11.5A2.5,2.5 0 0,1 9.5,9A2.5,2.5 0 0,1 12,6.5A2.5,2.5 0 0,1 14.5,9A2.5,2.5 0 0,1 12,11.5M12,2A7,7 0 0,0 5,9C5,14.25 12,22 12,22C12,22 19,14.25 19,9A7,7 0 0,0 12,2Z" /></svg></span>
          <span class="seller-contato-texto">{{ textoEndereco(e) }}</span>
        </div>
      </div>

      <!-- Boca a boca: manda o link da vitrine no WhatsApp (com prévia de
           foto e nome — ver /previa/u/:slug na API). Última linha do bloco
           de identidade, à direita, antes do respiro para os produtos.
           Perfil privado não tem o que compartilhar. -->
      <div v-if="!perfilPrivado" class="seller-acoes">
        <!-- Linha de visitas só para a dona, à esquerda do Compartilhar. -->
        <VisitasVitrineLinha v-if="isOwner" tipo="usuario" :slug="slug" />
        <DenunciarBotao v-if="authStore.isAuthenticated && !isOwner && perfil?.id" tipo="usuario" :alvo-id="perfil.id" :nome="nome" />
        <BotaoCompartilhar titulo="Compartilhar esta vitrine" @click="compartilhar" />
      </div>
    </div>

    <div class="container">
      <!-- Filtros de preço e de etiqueta (2026-12-20), os mesmos da vitrine
           da feirinha. Ficam à vista enquanto há anúncios ou um filtro
           ligado, para o filtro que esvaziou a lista poder ser desfeito. -->
      <FiltrosDoPerfil
        v-if="podeVer && (temAnuncios || temFiltroAtivo(filtros))"
        v-model="filtros"
        :etiquetas="etiquetasDoPerfil"
        @mudou="loadProdutos"
      />
      <n-spin v-if="loading" />
      <n-empty v-else-if="!podeVer" description="Este perfil é privado." />
      <n-empty
        v-else-if="produtos.length === 0"
        :description="temFiltroAtivo(filtros) ? 'Nenhum anúncio com esses filtros' : 'Nenhum produto à venda neste perfil'"
      />
      <div v-else class="grid">
        <ProdutoCard
          v-for="p in produtos"
          :key="p.id"
          :produto="p"
          :data-produto-id="p.id"
          :is-own="p.vendedor?.id === authStore.user?.id"
          show-compartilhar
          :compartilhar-pagina="!authStore.isAuthenticated"
          etiquetas-filtram
          @filtrar-etiqueta="filtrarPelaEtiquetaDoCard"
          @ver-produto="abrirNoMercado"
          @ver-provenancia="onVerProvenancia"
          @go-grupo="goToGrupo"
        />
      </div>
    </div>

    <!--
      2026-10-22: a barra de baixo da dona (Configurações | Meu perfil) saiu.
      A própria vitrine agora é a subaba "Meu perfil" da aba Perfil
      (AtualizarPerfil embute esta view com o @ por prop), e as outras subabas
      ficam na faixa do topo. Abrir /u/<meu @> redireciona para lá (init).
    -->
  </div>
</template>

<script setup lang="ts">
import AbasMenu, { abasCompra } from '../components/AbasMenu.vue'
import { NOME_DA_FEIRINHA } from '../utils/nomeDaFeirinha'
import { ref, computed, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useMessage, useThemeVars } from 'naive-ui'
import { api } from '../utils/api'
import { useAuthStore } from '../stores/AuthStore'
import ProdutoCard from '../components/ProdutoCard.vue'
import FiltrosDoPerfil, { paramsDosFiltros, temFiltroAtivo, type FiltrosDoPerfilValor } from '../components/FiltrosDoPerfil.vue'
import type { EtiquetaDaFeira } from '../components/FiltroEtiquetas.vue'
import DenunciarBotao from '../components/DenunciarBotao.vue'
import BotaoCompartilhar from '../components/BotaoCompartilhar.vue'
import NavVisitante from '../components/NavVisitante.vue'
import API_BASE from '../environment/environment'
import { formatarTelefone, linkWhatsapp, linkSocial } from '../utils/contatoFormat'
import { rotuloSocial } from '../utils/redeSocial'
import RedeSocialIcone from '../components/RedeSocialIcone.vue'
import { compartilharLink } from '../utils/compartilhar'
import { registrarVisitaVitrine } from '../utils/visitaVitrine'
import VisitasVitrineLinha from '../components/VisitasVitrineLinha.vue'
import { rolarAteProduto } from '../utils/rolarAteProduto'

interface UserRef { id: string; username_slug: string | null; nome: string | null; avatar_url: string | null }
interface ProdutoImg { id: string; imagem_url: string | null; principal: boolean }
interface ProdutoVariante {
  id: string; unidade: string | null; quantidade_por_unidade: number | null;
  rotulo: string | null; preco: number | null; disponivel: number; ativo: boolean;
}
interface Produto {
  id: string
  titulo: string | null
  descricao: string | null
  preco: number | null
  unidade: string | null
  quantidade_disponivel: number
  variantes: ProdutoVariante[]
  vendedor: UserRef | null
  imagens: ProdutoImg[]
  avaliacao_media: number | null
  avaliacao_count: number
  // Provenance (N:N): the atividades (produção) this product came from.
  atividade_ids: string[]
  atividades: AtividadeRef[]
}
interface AtividadeRef { id: string; tipo: 'producao'; subtipo?: string | null; data?: string | null; imagem_url?: string | null }

const route = useRoute()
const router = useRouter()
const message = useMessage()
const authStore = useAuthStore()

/**
 * `slug` por prop: AtualizarPerfil embute esta view na subaba "Meu perfil",
 * fora da rota /u/:slug. Sem prop, o @ vem da rota (visitante, comprador).
 */
const props = defineProps<{ slug?: string | null }>()


// Public-profile state. `perfilPublico` is this profile's opt-in flag (fetched
// from the public by-slug endpoint). Logged-out visitors only see the storefront
// when it's public.
const perfilPublico = ref<boolean | null>(null)
const perfil = ref<{ id: string | null; nome: string | null; avatar_url: string | null } | null>(null)
const bio = ref<string | null>(null)
// Owner check is synchronous (compares the route slug to the viewer's own slug
// from /auth/me), matching TopMenu's `ehDonoDoPerfil`.
const isOwner = computed(() =>
  authStore.isAuthenticated && !!authStore.user?.username_slug
  && authStore.user.username_slug === slug.value,
)
const podeVer = computed(() => authStore.isAuthenticated || perfilPublico.value === true)

const slug = computed(() => {
  if (props.slug) return props.slug
  const v = route.params.slug
  return typeof v === 'string' ? v : ''
})

const produtos = ref<Produto[]>([])
// Filtros da vitrine do perfil (2026-12-20): preço e etiqueta. `temAnuncios`
// lembra que o perfil TEM anúncios mesmo quando o filtro esvazia a lista.
const filtros = ref<FiltrosDoPerfilValor>({ precoMin: null, precoMax: null, etiqueta: null })
const etiquetasDoPerfil = ref<EtiquetaDaFeira[]>([])
const temAnuncios = ref(false)
function filtrarPelaEtiquetaDoCard(nome: string) {
  filtros.value = { ...filtros.value, etiqueta: nome.trim().replace(/\s+/g, ' ').toLowerCase() }
  void loadProdutos()
}
const loading  = ref(true)

// `vendedor` carries the *display* identity (id, slug, nome). It's lifted off
// the first listing because the marketplace endpoint already embeds it on
// every item — saving us an extra "fetch user by slug" round-trip.
const vendedor = ref<UserRef | null>(null)

/** Grupos this seller publishes listings under (public: derived from listings). */
interface GrupoRef { id: string; nome: string | null; username_slug: string | null }
const grupos = ref<GrupoRef[]>([])

// Contacts the person opted into publishing. The API only ever sends the ones
// marked público (and only while perfil_publico is on), so these arrive
// pre-filtered — see UserService.getUserByUsernameSlug.
interface WhatsappPublico { id: string; whatsapp_number: string }
interface SocialPublico { id: string; social_profile: string }
interface EnderecoPublico {
  id: string
  logradouro?: string | null
  bairro?: string | null
  localidade?: string | null
  uf?: string | null
  nome?: string | null
}
const whatsapps = ref<WhatsappPublico[]>([])
const redesSociais = ref<SocialPublico[]>([])
const enderecos = ref<EnderecoPublico[]>([])
const temContatos = computed(() =>
  whatsapps.value.length > 0 || redesSociais.value.length > 0 || enderecos.value.length > 0,
)

// Official WhatsApp glyph — same path PerfilHeader uses.
const WHATSAPP_PATH = 'M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z'

/** "Apelido — Logradouro, Bairro, Cidade/UF", skipping whatever is missing. */
function textoEndereco(e: EnderecoPublico): string {
  const partes = [
    e.logradouro,
    e.bairro,
    e.localidade && e.uf ? `${e.localidade}/${e.uf}` : (e.localidade || e.uf),
  ].filter(Boolean)
  const corpo = partes.length ? partes.join(', ') : 'Endereço sem detalhes'
  return e.nome ? `${e.nome} — ${corpo}` : corpo
}

// The full seller header; NavVisitante watches it to fade its compact strip
// in once this scrolls away.
const headerRef = ref<HTMLElement | null>(null)
// Identidade do cabeçalho. O endpoint por slug devolve nome + avatar só
// quando o perfil é público; privado → o @ fica, o nome vira "Perfil Privado"
// e a foto some (o dono continua vendo a própria identidade, via /auth/me).
const perfilPrivado = computed(() => perfilPublico.value === false && !isOwner.value)
const nome = computed(() => {
  if (perfilPrivado.value) return 'Perfil Privado'
  if (isOwner.value && authStore.user?.nome) return authStore.user.nome
  return perfil.value?.nome ?? vendedor.value?.nome ?? slug.value
})
const avatarUrl = computed<string | null>(() => {
  if (perfilPrivado.value) return null
  if (isOwner.value && authStore.user?.avatar_url) return authStore.user.avatar_url
  return perfil.value?.avatar_url ?? vendedor.value?.avatar_url ?? null
})
const LOCK_PATH = 'M12,17A2,2 0 0,0 14,15C14,13.89 13.1,13 12,13A2,2 0 0,0 10,15A2,2 0 0,0 12,17M18,8A2,2 0 0,1 20,10V20A2,2 0 0,1 18,22H6A2,2 0 0,1 4,20V10C4,8.89 4.9,8 6,8H7V6A5,5 0 0,1 12,1A5,5 0 0,1 17,6V8H18M12,3A3,3 0 0,0 9,6V8H15V6A3,3 0 0,0 12,3Z'
/** Link da vitrine + uma linha de texto ("Vitrine de Dona Maria na Feirinha Top:"). */
async function compartilhar() {
  // Dona de perfil privado: o link chegaria "cego" (prévia só com o @, sem
  // foto nem nome; a página mostra um cadeado a quem não está logado).
  // Avisa onde ligar a vitrine em vez de mandar um link que não vende.
  if (isOwner.value && perfilPublico.value === false) {
    message.warning('Seu perfil está privado: quem abrir o link vê só o @, sem foto nem nome. Para compartilhar a vitrine, ligue "Perfil público" em Editar perfil.', { duration: 8000 })
    return
  }
  // O link é SEMPRE o público da pessoa (/u/@). Esta tela também aparece
  // dentro da aba "Meu perfil" (/meu-perfil): usar o endereço da página mandava
  // /meu-perfil, que para quem recebe abre o perfil DELE (ou o login), não o
  // de quem compartilhou.
  if (!slug.value) {
    message.warning('Defina o seu @ em Configurações para ter um link de vitrine para compartilhar.', { duration: 8000 })
    return
  }
  const url = `${window.location.origin}/u/${encodeURIComponent(slug.value)}`
  const quem = nome.value && nome.value !== 'Perfil Privado' ? nome.value : `@${slug.value}`
  const r = await compartilharLink({ titulo: quem, texto: `Vitrine de ${quem} na ${NOME_DA_FEIRINHA}:`, url })
  if (r === 'copiado') message.success('Link copiado! É só colar no WhatsApp.')
  else if (r === 'falhou') message.info(url, { duration: 10000 })
}

const initials = computed(() => {
  const name = nome.value ?? ''
  if (!name) return '?'
  const parts = name.trim().split(/\s+/).filter(Boolean)
  const first  = parts[0]?.[0] ?? ''
  const second = parts[1]?.[0] ?? ''
  return ((first + second) || first || '?').toUpperCase()
})

async function loadProdutos() {
  if (!slug.value) return
  loading.value = true
  try {
    const filtrando = temFiltroAtivo(filtros.value)
    const qs = `vendedor_slug=${encodeURIComponent(slug.value)}&page_size=60${paramsDosFiltros(filtros.value)}`
    // Authed viewers use the authed listing endpoint (per-viewer rating etc.);
    // logged-out viewers use the public storefront endpoint.
    let data: any = { items: [] }
    if (authStore.isAuthenticated) {
      const r = await api.get(`/auth/produtos?${qs}`)
      if (r.ok) data = await r.json()
    } else {
      const r = await fetch(`${API_BASE}/produtos?${qs}`)
      if (r.ok) data = await r.json()
    }
    produtos.value = data.items ?? []
    etiquetasDoPerfil.value = Array.isArray(data.etiquetas) ? data.etiquetas : []
    if (filtros.value.etiqueta && typeof data.etiqueta_chave === 'string') filtros.value = { ...filtros.value, etiqueta: data.etiqueta_chave }
    // Com filtro ligado a lista vazia não diz nada sobre o perfil: o nome de
    // quem vende e o "tem anúncios" só mudam numa busca sem filtro.
    if (!filtrando) { temAnuncios.value = produtos.value.length > 0; vendedor.value = produtos.value[0]?.vendedor ?? null }
    else if (produtos.value[0]?.vendedor) vendedor.value = produtos.value[0].vendedor
  } catch {
    produtos.value = []
  } finally {
    loading.value = false
  }
}

// Public by-slug lookup → the profile's opt-in flag + id (to detect the owner).
async function carregarPerfil() {
  perfilPublico.value = null
  perfil.value = null
  bio.value = null
  grupos.value = []
  whatsapps.value = []
  redesSociais.value = []
  enderecos.value = []
  if (!slug.value) return
  try {
    const r = await fetch(`${API_BASE}/usuarios/username/${encodeURIComponent(slug.value)}`)
    if (r.ok) {
      const u = await r.json()
      perfilPublico.value = !!u.perfil_publico
      perfil.value = { id: u.id ?? null, nome: u.nome ?? null, avatar_url: u.avatar_url ?? null }
      bio.value = u.bio ?? null
      grupos.value = Array.isArray(u.grupos) ? u.grupos : []
      whatsapps.value = Array.isArray(u.whatsapps) ? u.whatsapps : []
      redesSociais.value = Array.isArray(u.redes_sociais) ? u.redes_sociais : []
      enderecos.value = Array.isArray(u.enderecos) ? u.enderecos : []
    } else {
      perfilPublico.value = false
    }
  } catch {
    perfilPublico.value = false
  }
}

/** Public grupo storefront (/g/:slug). No slug → nothing to navigate to. */
// Azul `info` do tema (o do botão Compartilhar) para o nome de grupo clicável.
const themeVars = useThemeVars()
const estiloLink = computed(() => ({ color: themeVars.value.infoColor }))
function goToGrupo(g: GrupoRef | null) {
  if (!g?.username_slug) return
  router.push({ name: 'grupo-publico', params: { slug: g.username_slug } })
}

async function init() {
  // Outro perfil (troca de @): os filtros do anterior não valem aqui.
  filtros.value = { precoMin: null, precoMax: null, etiqueta: null }
  // A dona abrindo o próprio /u/<@> (toque no nome num card, link antigo):
  // a casa dela é a subaba "Meu perfil", onde a faixa do topo existe.
  // replace, para o Voltar não quicar aqui. A query (?produto=) vai junto.
  if (isOwner.value && route.name === 'user-profile') {
    router.replace({ name: 'meu-perfil', query: route.query })
    return
  }
  await carregarPerfil()
  // Origem da visita (POSICIONAMENTO §11). A dona vendo a própria vitrine
  // não é visita; perfil inexistente ou privado para quem não pode ver, idem.
  if (perfil.value && podeVer.value && !isOwner.value) {
    registrarVisitaVitrine({
      tipo: 'usuario', slug: slug.value, logado: authStore.isAuthenticated,
      produtoId: typeof route.query.produto === 'string' ? route.query.produto : null,
      query: route.query as Record<string, unknown>,
    })
  }
  if (podeVer.value) await loadProdutos()
  else loading.value = false
  void rolarAteProdutoDaQuery()
}

/** Título do card → página do anúncio (/produto/:id), que fica sob a aba Feirinha Top. */
function abrirNoMercado(produtoId: string) {
  router.push({ name: 'produto', params: { id: produtoId } })
}

// The card's provenance slide opens the atividade page (one route for every tipo).
function onVerProvenancia(payload: { kind: 'producao'; id: string }) {
  router.push(`/atividades/${payload.id}`)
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

// A non-owner profile is nested under Mercado's "Sementes & Produtos" sub-tab;
// these strip buttons jump back into the marketplace's comprar sub-views.
function onMercadoSubtab(v: string | number) {
  router.push({ name: 'mercado', query: { aba: v === 'compras' ? 'compras' : 'produtos' } })
}

watch(slug, init)
// Embutida em AtualizarPerfil, a sessão pode chegar depois do mount (F5 em
// /meu-perfil): quando o @ da dona aparece, a página carrega.
watch(() => authStore.user?.username_slug, (novo, antigo) => { if (novo && !antigo && props.slug) void init() })
onMounted(init)


</script>

<style scoped lang="sass">
$tablet: 640px
$desktop: 900px

.user-profile-page
  // 20px top padding matches AtualizarPlanta's `.especie-profile` so the
  // seller header (the visible "title" of this view) sits clear of the
  // icons row in the fixed TopMenu — same clearance every view in the
  // app aims for.
  padding: 20px 0
  padding-bottom: 20px

.container
  width: 50%
  margin: 0 auto
  padding: 0 var(--n-padding-left, 16px)
  @media (max-width: $tablet)
    width: 100vw
  @media (min-width: $tablet)
    width: 45rem

.seller-header
  display: flex
  align-items: center
  gap: 14px
  // 8px top padding gives the visible seller name ~28px of clearance to
  // the icons row above (root padding 20px + this 8px) — same effective
  // offset AtualizarPlanta's h1 lands at via `padding: 20px` + the h1's
  // own `margin-top: 0.5rem`.
  padding: 8px 4px 16px

// Botão de compartilhar encostado à direita da faixa de identidade.
// Linha do "Compartilhar": fim do bloco de identidade, encostada à direita.
// Linha de visitas (só a dona) à esquerda, Compartilhar à direita.
.seller-acoes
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

// 50px entre a descrição/contatos e a prateleira de produtos.
.seller-identidade
  padding-bottom: 50px

.seller-nome
  font-size: 1.1rem
  font-weight: 600
  color: rgba(255, 255, 255, 0.82)

.seller-handle
  font-size: 0.85rem
  color: rgba(255, 255, 255, 0.5)
  margin-top: 2px

.seller-bio
  margin: 4px 4px 0
  color: rgba(255, 255, 255, 0.75)
  font-size: 0.9rem
  line-height: 1.4
  white-space: pre-wrap  // preserve the line breaks the seller typed

// Público contacts under the bio — mirrors PerfilHeader's .ph-contato block so
// a person's storefront and a grupo's read the same.
.seller-contatos
  display: flex
  flex-direction: column
  gap: 6px
  margin-top: 10px
  padding: 0 4px

.seller-contato
  display: flex
  align-items: center
  gap: 8px
  min-width: 0
  font-size: 0.85rem
  color: rgba(255, 255, 255, 0.75)
  text-decoration: none

.seller-contato-link
  cursor: pointer

  &:hover .seller-contato-texto
    color: #fff
    text-decoration: underline

.seller-contato-icone
  display: flex
  flex: none
  color: rgba(255, 255, 255, 0.55)

  svg
    width: 16px
    height: 16px

.seller-contato-texto
  min-width: 0
  overflow-wrap: anywhere

// ── Mirrors Mercado.vue's grid + produto-card system ─────────────────────────
// Kept self-contained in this file (rather than imported) because the styles
// are scoped — Mercado's `.produto-*` rules live behind that component's hash
// and don't leak here. The shapes/colors/clamps are deliberately identical.

.grid
  display: grid
  // Match Mercado's grid exactly: two products per line, one per line on mobile.
  grid-template-columns: repeat(2, 1fr)
  gap: 20px
  @media (max-width: $tablet)
    grid-template-columns: 1fr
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

.produto-card
  overflow: hidden

// These `:deep` rules reach into the ProdutoCard children rendered below, so
// they have to track that component's own carousel styling — a stale fixed
// height here would put the cropped 200px landscape frame back on this page
// only. Sizing now comes from `` + the global `.carousel-fit*`
// classes; see the .carousel-fit* rules in style.css.
:deep(.produto-carousel)
  width: 100%
  min-height: 200px
  // Shelf cards live in a scrollable list, so the photo has to leave room for
  // the title, price and buy controls beneath it — an uncapped portrait shot
  // pushed them off the bottom of the card. Bounded by both the viewport and an
  // absolute ceiling so it behaves on a tall desktop window too.
  --carousel-fit-max-h: min(48vh, 360px)
  // Fill the frame rather than letterboxing: a portrait photo tall enough to
  // hit the ceiling above gets its top and bottom cropped instead of showing
  // bars, so the shelf reads as a solid grid. Photos shorter than the ceiling
  // are untouched either way.
  --carousel-fit-fit: cover
  background-color: rgba(255, 255, 255, 0.05)

.produto-carousel-slide
  cursor: pointer

.produto-carousel-empty
  display: flex
  align-items: center
  justify-content: center
  height: 200px
  background-color: rgba(255, 255, 255, 0.05)
  cursor: pointer

  .produto-emoji
    font-size: 3rem

.produto-info
  padding: 8px 10px

.produto-titulo
  font-weight: 600
  font-size: 0.9rem
  color: rgba(255, 255, 255, 0.82)

.produto-titulo.clickable
  cursor: pointer
  &:hover
    color: rgba(255, 255, 255, 1)

.produto-preco
  color: #36ad6a
  font-weight: 700
  margin-top: 2px

.produto-unidade
  color: rgba(255, 255, 255, 0.5)
  font-weight: 400
  font-size: 0.8rem

.produto-descricao
  font-size: 0.82rem
  color: rgba(255, 255, 255, 0.65)
  margin: 6px 0 4px
  white-space: pre-wrap
  display: -webkit-box
  -webkit-line-clamp: 4
  -webkit-box-orient: vertical
  overflow: hidden

.produto-nota
  font-size: 0.78rem
  color: #f0a020

.produto-nota.muted
  color: rgba(255, 255, 255, 0.4)

.produto-rating-row
  display: flex
  align-items: center
  gap: 10px
  flex-wrap: wrap
  margin-top: 6px

.ver-avaliacoes
  font-size: 0.78rem

.avaliacoes-inline
  margin-top: 8px
  padding: 8px 10px
  background-color: rgba(255, 255, 255, 0.03)
  border-radius: 4px
  max-height: 220px
  overflow-y: auto
  display: flex
  flex-direction: column
  gap: 8px

  .muted
    color: rgba(255, 255, 255, 0.5)
    font-size: 0.8rem
    text-align: center

.avaliacao-item
  background-color: rgba(255, 255, 255, 0.04)
  border-radius: 6px
  padding: 8px 10px

.avaliacao-topo
  display: flex
  justify-content: space-between
  align-items: center

.avaliacao-estrelas
  color: #f0a020
  letter-spacing: 1px

.avaliacao-autor
  font-size: 0.78rem
  color: rgba(255, 255, 255, 0.55)

.avaliacao-comentario
  font-size: 0.82rem
  color: rgba(255, 255, 255, 0.8)
  margin-top: 4px

.produto-provenancia
  display: flex
  flex-wrap: wrap
  gap: 12px
  margin: 4px 0 6px

.provenancia-link
  color: #63e2b7
  font-size: 0.8rem

.produto-acoes-inline
  display: flex
  justify-content: center
  align-items: center
  margin-top: 10px

  :deep(.n-input__input-el)
    text-align: center

// One grupo per line. They used to sit inline and wrap, which read as a single
// run-on list once someone belonged to more than one — the names are free text
// and easily long enough to be mistaken for each other mid-wrap.
.seller-grupos
  display: flex
  flex-direction: column
  align-items: flex-start
  gap: 2px
  margin-top: 2px

// Clicável → azul `info` inline (estiloLink), o mesmo do Compartilhar e do
// nome do grupo no produto card; sem vitrine fica neutro.
.seller-grupo
  font-size: 0.78rem
  font-weight: 600
  color: rgba(255, 255, 255, 0.7)

  &.is-link
    cursor: pointer
    &:hover
      text-decoration: underline

</style>
