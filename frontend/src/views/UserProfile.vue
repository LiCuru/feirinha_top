<template>
  <div class="user-profile-page">
    <!-- Compact sticky seller strip — fades in after the full header scrolls
         under the TopMenu; tapping it returns to the top. -->
    <transition name="sticky-fade">
      <div
        v-if="showStickyStrip"
        class="sticky-seller"
        :style="{ top: menuHeight + 'px' }"
        @click="scrollTop"
      >
        <n-avatar v-if="avatarUrl" round :size="24" :src="avatarUrl" object-fit="cover" />
        <n-avatar v-else-if="perfilPrivado" round :size="24"><svg viewBox="0 0 24 24" style="width: 14px; height: 14px;"><path fill="currentColor" :d="LOCK_PATH" /></svg></n-avatar>
        <n-avatar v-else round :size="24">{{ initials }}</n-avatar>
        <span class="sticky-seller-nome">{{ nome }}</span>
      </div>
    </transition>

    <!-- Logged-out visitors arrive here from the login screen's Feirinha or
         Usuários tabs; keep that nav so the profile reads as part of them.
         `?from=usuarios` (set by the Usuários directory) highlights that tab;
         everything else (seller links on product cards) reads as Feirinha.

         The sticky wrapper must sit OUTSIDE the n-config-provider — the
         provider renders a real wrapping <div>, and a sticky element can only
         travel within its parent's box (same trap Login.vue documents on its
         .login-topbar). This keeps the nav pinned to the top of #app-scroll
         while the profile scrolls under it. -->
    <div v-if="!authStore.isAuthenticated" ref="topbarRef" class="profile-topbar">
      <n-config-provider :theme="darkTheme">
        <div class="profile-navtabs">
          <n-tabs :value="navTab" type="line" justify-content="space-evenly" @update:value="onNavTab">
            <n-tab-pane name="entrar" tab="Entrar" />
            <n-tab-pane name="produtos" tab="Feirinha" />
            <n-tab-pane name="usuarios" tab="Usuários" />
          </n-tabs>
        </div>
      </n-config-provider>
    </div>

    <!--
      Authenticated viewer on someone else's profile → surface Mercado's
      "Sementes & Produtos" sub-tab strip in the TopMenu, so this seller's
      storefront reads as nested inside that sub-menu (Produtos active).
    -->
    <Teleport v-if="authStore.isAuthenticated && !isOwner" to="#topmenu-actions-slot">
      <n-tabs value="produtos" type="line" justify-content="space-evenly" class="perfil-mercado-subtabs" @update:value="onMercadoSubtab">
        <n-tab-pane name="produtos">
          <template #tab>
            <n-icon :size="20" title="Sementes & Produtos" style="vertical-align: middle;">
              <!-- Icon version of /favicon.png — same brand mark Mercado's
                   "Produtos" sub-tab uses, so this teleported strip matches. -->
              <svg viewBox="0 0 24 24">
                <path fill="currentColor" fill-rule="evenodd" d="M12,1A11,11 0 1,0 12,23A11,11 0 1,0 12,1ZM18.6,11.4C18.6,10.73 18.06,10.2 17.4,10.2H13.61L14.18,7.46C14.2,7.4 14.2,7.33 14.2,7.27C14.2,7.02 14.1,6.79 13.94,6.63L13.3,6L9.35,9.95C9.13,10.17 9,10.47 9,10.8V16.8A1.2,1.2 0 0,0 10.2,18H15.6C16.1,18 16.52,17.7 16.7,17.27L18.52,13.04C18.57,12.9 18.6,12.76 18.6,12.6V11.4M5.4,18H7.8V10.8H5.4V18Z" />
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

            This list used to come from published listings ALONE, because that
            association was already public and so revealed nothing new. It now
            publishes membership itself — but only for a profile its owner has
            opted public: on a private one the server returns just the
            listings-derived grupos, since membership is otherwise private and
            this endpoint takes no authentication.
            Amber matches App.vue's grupo lens override, the app-wide colour for
            "acting as a grupo".
          -->
          <div v-if="grupos.length" class="seller-grupos">
            <a
              v-for="g in grupos"
              :key="g.id"
              class="seller-grupo"
              :class="{ 'is-link': !!g.username_slug }"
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
          <span class="seller-contato-icone"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M10.59,13.41C11,13.8 11,14.44 10.59,14.83C10.2,15.22 9.56,15.22 9.17,14.83C7.22,12.88 7.22,9.71 9.17,7.76V7.76L12.71,4.22C14.66,2.27 17.83,2.27 19.78,4.22C21.73,6.17 21.73,9.34 19.78,11.29L18.29,12.78C18.3,11.96 18.17,11.14 17.89,10.36L18.36,9.88C19.54,8.71 19.54,6.81 18.36,5.64C17.19,4.46 15.29,4.46 14.12,5.64L10.59,9.17C9.41,10.34 9.41,12.24 10.59,13.41M13.41,9.17C13.8,8.78 14.44,8.78 14.83,9.17C16.78,11.12 16.78,14.29 14.83,16.24V16.24L11.29,19.78C9.34,21.73 6.17,21.73 4.22,19.78C2.27,17.83 2.27,14.66 4.22,12.71L5.71,11.22C5.7,12.04 5.83,12.86 6.11,13.65L5.64,14.12C4.46,15.29 4.46,17.19 5.64,18.36C6.81,19.54 8.71,19.54 9.88,18.36L13.41,14.83C14.59,13.66 14.59,11.76 13.41,10.59C13,10.2 13,9.56 13.41,9.17Z" /></svg></span>
          <span class="seller-contato-texto">{{ s.social_profile }}</span>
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
        <BotaoCompartilhar titulo="Compartilhar esta vitrine" @click="compartilhar" />
      </div>
    </div>

    <div class="container">
      <n-spin v-if="loading" />
      <n-empty v-else-if="!podeVer" description="Este perfil é privado." />
      <n-empty v-else-if="produtos.length === 0" description="Este vendedor ainda não tem produtos à venda" />
      <div v-else class="grid">
        <ProdutoCard
          v-for="p in produtos"
          :key="p.id"
          :produto="p"
          :is-own="p.vendedor?.id === authStore.user?.id"
          @ver-produto="abrirNoMercado"
          @ver-provenancia="onVerProvenancia"
          @conversar="conversar"
          @go-grupo="goToGrupo"
        />
      </div>
    </div>

    <!--
      Owner-only bottom navbar — same as AtualizarPerfil's, with the inverted
      order: Configurações (→ settings) then Meu perfil (this view, active).
    -->
    <template v-if="isOwner">
      <Teleport to="#app-bottom-slot">
      <div class="bottom-action-bar">
        <button class="bottom-action-btn" @click="irConfiguracoes">
          <n-icon :size="20">
            <svg viewBox="0 0 24 24"><path fill="currentColor" d="M12,15.5A3.5,3.5 0 0,1 8.5,12A3.5,3.5 0 0,1 12,8.5A3.5,3.5 0 0,1 15.5,12A3.5,3.5 0 0,1 12,15.5M19.43,12.97C19.47,12.65 19.5,12.33 19.5,12C19.5,11.67 19.47,11.34 19.43,11L21.54,9.37C21.73,9.22 21.78,8.95 21.66,8.73L19.66,5.27C19.54,5.05 19.27,4.96 19.05,5.05L16.56,6.05C16.04,5.66 15.5,5.32 14.87,5.07L14.5,2.42C14.46,2.18 14.25,2 14,2H10C9.75,2 9.54,2.18 9.5,2.42L9.13,5.07C8.5,5.32 7.96,5.66 7.44,6.05L4.95,5.05C4.73,4.96 4.46,5.05 4.34,5.27L2.34,8.73C2.21,8.95 2.27,9.22 2.46,9.37L4.57,11C4.53,11.34 4.5,11.67 4.5,12C4.5,12.33 4.53,12.65 4.57,12.97L2.46,14.63C2.27,14.78 2.21,15.05 2.34,15.27L4.34,18.73C4.46,18.95 4.73,19.03 4.95,18.95L7.44,17.94C7.96,18.34 8.5,18.68 9.13,18.93L9.5,21.58C9.54,21.82 9.75,22 10,22H14C14.25,22 14.46,21.82 14.5,21.58L14.87,18.93C15.5,18.67 16.04,18.34 16.56,17.94L19.05,18.95C19.27,19.03 19.54,18.95 19.66,18.73L21.66,15.27C21.78,15.05 21.73,14.78 21.54,14.63L19.43,12.97Z"/></svg>
          </n-icon>
          <span>Configurações</span>
        </button>
        <button class="bottom-action-btn active">
          <n-icon :size="20">
            <svg viewBox="0 0 24 24"><path fill="currentColor" d="M12,4A4,4 0 0,1 16,8A4,4 0 0,1 12,12A4,4 0 0,1 8,8A4,4 0 0,1 12,4M12,14C16.42,14 20,15.79 20,18V20H4V18C4,15.79 7.58,14 12,14Z"/></svg>
          </n-icon>
          <span>Meu perfil</span>
        </button>
      </div>
      </Teleport>
    </template>
    <ChatModal v-model:show="showChat" />
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue'
import { useBackButtonClose } from '../utils/backButtonClose'
import { useRoute, useRouter } from 'vue-router'
import { darkTheme, useMessage } from 'naive-ui'
import { api } from '../utils/api'
import { useAuthStore } from '../stores/AuthStore'
import { APP_TOP_RESIZED, appTopHeight } from '../utils/appTop'
import { useChatStore } from '../stores/ChatStore'
import ProdutoCard from '../components/ProdutoCard.vue'
import BotaoCompartilhar from '../components/BotaoCompartilhar.vue'
import ChatModal from '../components/ChatModal.vue'
import API_BASE from '../environment/environment'
import { formatarTelefone, linkWhatsapp, linkSocial } from '../utils/contatoFormat'
import { compartilharLink } from '../utils/compartilhar'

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
  // Provenance (N:N): the atividades (plantio/colheita/fabricação) this product came from.
  atividade_ids: string[]
  atividades: AtividadeRef[]
}
interface AtividadeRef { id: string; tipo: 'plantio' | 'colheita' | 'fabricacao'; subtipo?: string | null; data?: string | null; especie_nome: string | null; imagem_url?: string | null }

const route = useRoute()
const router = useRouter()
const message = useMessage()
const authStore = useAuthStore()
const chatStore = useChatStore()

// Direct chat thread with this seller, opened from a card's "Falar com
// vendedor" button. Reuses the same ChatModal drawer as the rest of the app.
const showChat = ref(false)
async function conversar(produto: { vendedor?: { id: string } | null }) {
  if (!produto.vendedor?.id) return
  // Logged-out visitor (public profile) — chat requires an account.
  if (!authStore.isAuthenticated) { message.info('Faça login para mandar mensagem'); return }
  const conv = await chatStore.openComVendedor(produto.vendedor.id)
  if (!conv) { message.error('Não foi possível abrir a conversa'); return }
  showChat.value = true
}

// Public-profile state. `perfilPublico` is this profile's opt-in flag (fetched
// from the public by-slug endpoint). Logged-out visitors only see the storefront
// when it's public.
const perfilPublico = ref<boolean | null>(null)
const perfil = ref<{ nome: string | null; avatar_url: string | null } | null>(null)
const bio = ref<string | null>(null)
// Owner check is synchronous (compares the route slug to the viewer's own slug
// from /auth/me), matching TopMenu's `ehDonoDoPerfil`.
const isOwner = computed(() =>
  authStore.isAuthenticated && !!authStore.user?.username_slug
  && authStore.user.username_slug === slug.value,
)
const podeVer = computed(() => authStore.isAuthenticated || perfilPublico.value === true)

const slug = computed(() => {
  const v = route.params.slug
  return typeof v === 'string' ? v : ''
})

const produtos = ref<Produto[]>([])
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

// Compact sticky seller strip — fades in once the full seller header scrolls
// out from under the fixed TopMenu, so who-you're-buying-from stays anchored
// during a long product scroll without permanently eating screen space.
const headerRef = ref<HTMLElement | null>(null)
const showStickyStrip = ref(false)
// Measured height of the app's whole top block, so the strip pins exactly to
// its bottom edge (a hardcoded offset got hidden under the menu when the
// teleported sub-tabs made it taller). Logged out there is no TopMenu, but the
// sticky Entrar/Feirinha/Usuários topbar takes its place — measure that
// instead so the strip pins below it rather than underneath it.
//
// `.app-top`, NOT `.containerDoContainer`: in grupo context the top block also
// holds the "Atuando como <grupo>" lens banner below the menu, and measuring
// only the menu parks this opaque strip on top of it.
const menuHeight = ref(0)
const topbarRef = ref<HTMLElement | null>(null)
let headerObserver: IntersectionObserver | null = null
function measureMenu() {
  menuHeight.value = authStore.isAuthenticated
    ? appTopHeight()
    : (topbarRef.value?.offsetHeight ?? 0)
}
function scrollTop() {
  // The app scrolls inside #app-scroll (App.vue), not the window.
  const el = document.getElementById('app-scroll')
  if (el) el.scrollTo({ top: 0, behavior: 'smooth' })
  else window.scrollTo({ top: 0, behavior: 'smooth' })
}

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
  const url = window.location.origin + window.location.pathname
  const quem = nome.value && nome.value !== 'Perfil Privado' ? nome.value : `@${slug.value}`
  const r = await compartilharLink({ titulo: quem, texto: `Vitrine de ${quem} na Feirinha Top:`, url })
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
    const qs = `vendedor_slug=${encodeURIComponent(slug.value)}&page_size=60`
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
    vendedor.value = produtos.value[0]?.vendedor ?? null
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
      perfil.value = { nome: u.nome ?? null, avatar_url: u.avatar_url ?? null }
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
function goToGrupo(g: GrupoRef | null) {
  if (!g) return
  if (!g.username_slug) return
  router.push({ name: 'grupo-publico', params: { slug: g.username_slug } })
}

async function init() {
  await carregarPerfil()
  if (podeVer.value) await loadProdutos()
  else loading.value = false
}

function abrirNoMercado(produtoId: string) {
  router.push({ name: 'mercado', query: { produto: produtoId } })
}

// Logged-out nav: which tab the visitor came from (Usuários directory sets
// ?from=usuarios; seller links on Feirinha cards leave it unset → Feirinha).
const navTab = computed(() => route.query.from === 'usuarios' ? 'usuarios' : 'produtos')

// Logged-out nav: returns to the login screen with the right tab selected, so
// a public profile reads as part of the Feirinha/Usuários browsing experience.
function onNavTab(v: string | number) {
  router.push({ name: 'login', query: { tab: v } })
}

// ── Swipe between the logged-out nav tabs ──────────────────────────────────
// TopMenu owns document-level swipe navigation, but it only mounts for
// authenticated users — so the logged-out profile page needs its own handlers.
// Mirrors Login.vue: the tabs lay out as a flat strip [entrar | produtos |
// usuarios]; a qualifying swipe steps ±1 from the tab this profile is nested
// under (navTab), landing back on the login screen with that tab selected.
const NAV_TABS = ['entrar', 'produtos', 'usuarios'] as const
let swipeStartX = 0
let swipeStartY = 0
let swipeBlocked = false

function hasHorizontalScroll(el: Element | null): boolean {
  while (el && el !== document.body) {
    const { overflowX } = getComputedStyle(el)
    if ((overflowX === 'auto' || overflowX === 'scroll') && el.scrollWidth > el.clientWidth) return true
    el = el.parentElement
  }
  return false
}

// n-carousel (the produto cards' photo slides) swipes via transforms, not
// scroll, so block tab-swipe there too.
function startedInsideCarousel(el: Element | null): boolean {
  while (el && el !== document.body) {
    if (el.classList && el.classList.contains('n-carousel')) return true
    el = el.parentElement
  }
  return false
}

function onSwipeStart(e: TouchEvent) {
  const t = e.touches[0]
  if (!t) return
  swipeStartX = t.clientX
  swipeStartY = t.clientY
  const target = e.target as Element
  swipeBlocked = hasHorizontalScroll(target)
    || startedInsideCarousel(target)
    || !!document.querySelector('.n-modal-mask')
}

function onSwipeEnd(e: TouchEvent) {
  // Authenticated viewers get TopMenu's own swipe navigation; don't double-handle.
  if (authStore.isAuthenticated || swipeBlocked) return
  const t = e.changedTouches[0]
  if (!t) return
  const dx = t.clientX - swipeStartX
  const dy = t.clientY - swipeStartY
  if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy)) return
  const idx = NAV_TABS.indexOf(navTab.value)
  if (idx === -1) return
  const next = dx < 0 && idx < NAV_TABS.length - 1 ? NAV_TABS[idx + 1] : dx > 0 && idx > 0 ? NAV_TABS[idx - 1] : undefined
  if (next !== undefined) onNavTab(next)
}

// Owner bottom-navbar: jump to the settings view (the original AtualizarPerfil).
function irConfiguracoes() {
  router.push({ name: 'perfil' })
}

// The card's provenance slide opens the atividade page (one route for every tipo).
function onVerProvenancia(payload: { kind: 'plantio' | 'colheita' | 'fabricacao'; id: string }) {
  router.push(`/atividades/${payload.id}`)
}

// A non-owner profile is nested under Mercado's "Sementes & Produtos" sub-tab;
// these strip buttons jump back into the marketplace's comprar sub-views.
function onMercadoSubtab(v: string | number) {
  router.push({ name: 'mercado', query: { aba: v === 'compras' ? 'compras' : 'produtos' } })
}

watch(slug, init)
onMounted(init)

onMounted(() => {
  measureMenu()
  if (!headerRef.value) return
  headerObserver = new IntersectionObserver(
    ([entry]) => { if (entry) showStickyStrip.value = !entry.isIntersecting },
    // Scrolling now happens inside #app-scroll (App.vue flex shell), so observe
    // relative to it. TopMenu sits above that container, so no top rootMargin.
    { root: document.getElementById('app-scroll'), threshold: 0 },
  )
  headerObserver.observe(headerRef.value)
  window.addEventListener('resize', measureMenu)
  // Height changes `resize` can't see — the lens banner being dismissed.
  window.addEventListener(APP_TOP_RESIZED, measureMenu)
})
onMounted(() => {
  document.addEventListener('touchstart', onSwipeStart, { passive: true })
  document.addEventListener('touchend', onSwipeEnd, { passive: true })
})
onBeforeUnmount(() => {
  headerObserver?.disconnect()
  window.removeEventListener('resize', measureMenu)
  window.removeEventListener(APP_TOP_RESIZED, measureMenu)
  document.removeEventListener('touchstart', onSwipeStart)
  document.removeEventListener('touchend', onSwipeEnd)
})

// Phone/browser Back closes these modals instead of navigating away.
useBackButtonClose(showChat)
</script>

<style scoped lang="sass">
$tablet: 640px

.user-profile-page
  // 20px top padding matches EspecieProfile's `.especie-profile` so the
  // seller header (the visible "title" of this view) sits clear of the
  // icons row in the fixed TopMenu — same clearance every view in the
  // app aims for.
  padding: 20px 0
  padding-bottom: 20px

// Logged-out nav strip (Entrar / Feirinha / Usuários) — same shape as the
// login screen so a public profile feels like part of the Produtos tab.
// Sticky full-bleed bar (mirrors Login.vue's .login-topbar): pins to the top
// of #app-scroll while the profile scrolls under it. The negative top margin
// cancels .user-profile-page's 20px padding so the bar reaches the actual top;
// opaque background (the app's rgb(24,24,28) body colour) so content doesn't
// show through. z-index above the fixed .sticky-seller strip (999), which
// pins just below this bar via the measured menuHeight.
.profile-topbar
  position: sticky
  top: 0
  z-index: 1000
  margin: -20px 0 12px
  padding: 0.75rem 1rem
  background: rgb(24, 24, 28)

.profile-navtabs
  width: 100%
  max-width: 400px
  margin: 0 auto

  :deep(.n-tabs-tab)
    padding-left: 28px
    padding-right: 28px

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
  // offset EspecieProfile's h1 lands at via `padding: 20px` + the h1's
  // own `margin-top: 0.5rem`.
  padding: 8px 4px 16px

// Botão de compartilhar encostado à direita da faixa de identidade.
// Linha do "Compartilhar": fim do bloco de identidade, encostada à direita.
.seller-acoes
  display: flex
  justify-content: flex-end
  padding: 0 4px
  margin-top: 8px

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
  gap: 12px
  @media (max-width: $tablet)
    grid-template-columns: 1fr

.produto-card
  background-color: rgba(255, 255, 255, 0.04)
  border-radius: 8px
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

// ── Owner bottom navbar (mirrors Mercado.vue / AtualizarPerfil) ──────────────
.perfil-filler
  height: 84px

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

  &.active
    color: #7fe7c4

    &::before
      background-color: #7fe7c4

// Teleported into the TopMenu — mirrors Mercado's `.mercado-subtabs` so the
// "Sementes & Produtos" strip sits right in the icons row.
.perfil-mercado-subtabs
  flex: 1
  min-width: 0

  :deep(.n-tabs-nav)
    padding-bottom: 0

  :deep(.n-tabs-tab)
    padding-left: 6px
    padding-right: 6px

// Compact sticky seller strip (avatar + name), pinned just under the fixed
// TopMenu (top: 0 when logged-out, where there is no TopMenu).
.sticky-seller
  position: fixed
  // `top` is set inline from the measured TopMenu height so the strip pins to
  // its exact bottom edge (0 when logged out).
  left: 50%
  transform: translateX(-50%)
  width: 100vw
  z-index: 999
  display: flex
  align-items: center
  // Centred, matching TituloSticky's pinned strip so the two read as the same
  // affordance across the app (this one was left-aligned by default).
  justify-content: center
  gap: 8px
  padding: 6px 14px
  background-color: rgb(24, 24, 28)
  border-bottom: 1px solid rgba(255, 255, 255, 0.1)
  cursor: pointer
  @media (min-width: $tablet)
    width: 45rem

// One grupo per line. They used to sit inline and wrap, which read as a single
// run-on list once someone belonged to more than one — the names are free text
// and easily long enough to be mistaken for each other mid-wrap.
.seller-grupos
  display: flex
  flex-direction: column
  align-items: flex-start
  gap: 2px
  margin-top: 2px

// Amber matches App.vue's grupo lens override (#e8a24a) and the grupo credit on
// the produto card, so the association reads the same everywhere.
.seller-grupo
  font-size: 0.78rem
  font-weight: 600
  color: #e8a24a

  &.is-link
    cursor: pointer
    &:hover
      text-decoration: underline

.sticky-seller-nome
  font-weight: 600
  font-size: 0.9rem
  color: rgba(255, 255, 255, 0.85)
  white-space: nowrap
  overflow: hidden
  text-overflow: ellipsis

.sticky-fade-enter-active,
.sticky-fade-leave-active
  transition: opacity 0.18s ease, transform 0.18s ease

.sticky-fade-enter-from,
.sticky-fade-leave-to
  opacity: 0
  transform: translate(-50%, -6px)
</style>
