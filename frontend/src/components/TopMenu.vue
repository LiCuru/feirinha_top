<template>
  <n-config-provider :theme="darkTheme">
    <div class="containerDoContainer">
      <div class="container">
        <n-card title="" style="border-style: none; position: relative;" :content-style="{ padding: '0' }">
          <!--
            Logout stays absolutely positioned in the top-right corner. The chat
            and notification icons moved into the tab strip's `#prefix` slot so
            they live as part of the menu itself rather than floating next to
            logout. Clicking logout opens a confirmation modal instead of
            triggering the logout immediately.
          -->
          <!--
            Lens switcher — top-LEFT corner, symmetric with logout on the
            right. The avatar shows who the user is acting as (themselves or
            a grupo); tapping opens the drawer with the bigger avatar, the
            name, and the list of identities to switch between. Group context
            also tints the whole app (see App.vue's theme-overrides).
          -->
          <div style="position: absolute; top: 4px; left: 8px; z-index: 1;">
            <n-button text :title="grupoContexto ? `Atuando como ${grupoContexto.nome}` : 'Seu perfil'" @click="abrirContextoDrawer">
              <n-avatar
                round
                :size="30"
                :src="contextoAvatarUrl ?? undefined"
                object-fit="cover"
                :class="grupoContexto ? 'contexto-avatar-grupo' : 'contexto-avatar-pessoal'"
              >
                <!-- Slot só sem imagem: no Naive o slot de texto vence o src. -->
                <template v-if="!contextoAvatarUrl">{{ contextoInicial }}</template>
              </n-avatar>
            </n-button>
          </div>
          <div style="position: absolute; top: 6px; right: 8px; z-index: 1;">
            <n-button
              text
              style="color: #fff;"
              title="Sair"
              @click="showLogoutConfirm = true"
              :loading="authStore.isLoading"
            >
              <template #icon>
                <n-icon>
                  <svg viewBox="0 0 24 24"><path fill="currentColor" d="M16 17v-3H9v-4h7V7l5 5-5 5M14 2a2 2 0 0 1 2 2v2h-2V4H4v16h10v-2h2v2a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h10Z"/></svg>
                </n-icon>
              </template>
            </n-button>
          </div>
          <n-tabs
            :value="activeTab"
            justify-content="space-evenly"
            type="line"
            @update:value="handleTabChange"
          >
            <n-tab-pane name="perfil">
              <template #tab>
                <!--
                  Lens: in grupo context the leftmost tab IS the grupo — the
                  two-people glyph (same one the Meus-grupos sub-tab uses) and
                  it routes to the grupo's settings/perfil instead of the
                  personal /perfil (see handleTabChange).
                -->
                <n-icon :size="20" :title="grupoContexto ? grupoContexto.nome : 'Perfil'" style="vertical-align: middle;">
                  <svg v-if="grupoContexto" viewBox="0 0 24 24">
                    <path fill="currentColor" d="M16,13C15.71,13 15.38,13 15.03,13.05C16.19,13.89 17,15 17,16.5V19H23V16.5C23,14.17 18.33,13 16,13M8,13C5.67,13 1,14.17 1,16.5V19H15V16.5C15,14.17 10.33,13 8,13M8,11A3,3 0 0,0 11,8A3,3 0 0,0 8,5A3,3 0 0,0 5,8A3,3 0 0,0 8,11M16,11A3,3 0 0,0 19,8A3,3 0 0,0 16,5A3,3 0 0,0 13,8A3,3 0 0,0 16,11Z" />
                  </svg>
                  <svg v-else viewBox="0 0 24 24">
                    <path fill="currentColor" d="M12,4A4,4 0 0,1 16,8A4,4 0 0,1 12,12A4,4 0 0,1 8,8A4,4 0 0,1 12,4M12,14C16.42,14 20,15.79 20,18V20H4V18C4,15.79 7.58,14 12,14Z" />
                  </svg>
                </n-icon>
              </template>
            </n-tab-pane>
            <!--
              Grupos no longer lives as a top-level tab — it's now a
              sub-tab inside AtualizarPerfil (see AtualizarPerfil.vue's
              Teleport into #topmenu-actions-slot). Deep-links to `/grupos`
              and `/grupos/:grupoId` still work; they open the Perfil
              top-tab with the *grupos* sub-tab pre-selected.
            -->
            <n-tab-pane name="plantas">
              <template #tab>
                <n-icon :size="20" title="Minhas plantas" style="vertical-align: middle;">
                  <span class="planta-solo-icon" />
                </n-icon>
              </template>
            </n-tab-pane>
            <!--
              Perfil-da-espécie no longer lives as a top-level tab — it's
              now a sub-tab inside MinhasPlantas (see MinhasPlantas.vue's
              Teleport into #topmenu-actions-slot). Deep-links to
              `/perfil-especie/:especieId?` still work; they just open
              MinhasPlantas with the perfil-especie sub-tab selected.
            -->
            <n-tab-pane name="mercado">
              <template #tab>
                <!-- Numa vitrine (/u/:slug, /g/:slug) ou na página do anúncio
                     a aba Mercado já está ativa, e o n-tabs não emite nada ao
                     tocar na aba ativa — o logo parecia morto. Este click leva
                     à feirinha geral nesses casos (ver irParaFeirinhaGeral). -->
                <n-icon :size="20" title="Mercado" style="vertical-align: middle;" @click="irParaFeirinhaGeral">
                  <!--
                    Icon version of /favicon.png (the app's thumbs-up-in-a-
                    circle brand mark): one evenodd path — circle subpath +
                    thumb subpath as a hole — so active/inactive tab colors
                    keep working. NOT an SVG <mask>: aggressive mobile
                    force-dark (Samsung Internet) rewrites the mask's
                    black fill and the mark collapses into a solid circle.
                  -->
                  <svg viewBox="0 0 24 24">
                    <path fill="currentColor" fill-rule="evenodd" d="M12,1A11,11 0 1,0 12,23A11,11 0 1,0 12,1ZM18.6,11.4C18.6,10.73 18.06,10.2 17.4,10.2H13.61L14.18,7.46C14.2,7.4 14.2,7.33 14.2,7.27C14.2,7.02 14.1,6.79 13.94,6.63L13.3,6L9.35,9.95C9.13,10.17 9,10.47 9,10.8V16.8A1.2,1.2 0 0,0 10.2,18H15.6C16.1,18 16.52,17.7 16.7,17.27L18.52,13.04C18.57,12.9 18.6,12.76 18.6,12.6V11.4M5.4,18H7.8V10.8H5.4V18Z" />
                  </svg>
                </n-icon>
              </template>
            </n-tab-pane>
            <n-tab-pane v-if="authStore.hasLegalAccess" name="admin-termos">
              <template #tab>
                <n-icon :size="20" title="Termos (Admin)" style="vertical-align: middle;">
                  <svg viewBox="0 0 24 24">
                    <path fill="currentColor" d="M14,2H6A2,2 0 0,0 4,4V20A2,2 0 0,0 6,22H18A2,2 0 0,0 20,20V8L14,2M18,20H6V4H13V9H18V20M10,19L12,15H9V10H15V15L13,19H10Z" />
                  </svg>
                </n-icon>
              </template>
            </n-tab-pane>
            <n-tab-pane v-if="authStore.isAdmin" name="seguranca">
              <template #tab>
                <n-icon :size="20" title="Segurança" style="vertical-align: middle;">
                  <svg viewBox="0 0 24 24">
                    <path fill="currentColor" d="M12,1L3,5V11C3,16.55 6.84,21.74 12,23C17.16,21.74 21,16.55 21,11V5L12,1M12,7C13.4,7 14.8,8.1 14.8,9.5V11C15.4,11 16,11.6 16,12.3V15.8C16,16.4 15.4,17 14.7,17H9.2C8.6,17 8,16.4 8,15.7V12.2C8,11.6 8.6,11 9.2,11V9.5C9.2,8.1 10.6,7 12,7M12,8.2C11.2,8.2 10.5,8.7 10.5,9.5V11H13.5V9.5C13.5,8.7 12.8,8.2 12,8.2Z" />
                  </svg>
                </n-icon>
              </template>
            </n-tab-pane>
            <n-tab-pane v-if="authStore.hasPlantaAdminAccess" name="planta-admin">
              <template #tab>
                <n-icon :size="20" title="Admin de plantas" style="vertical-align: middle;">
                  <span class="clipboard-icon" />
                </n-icon>
              </template>
            </n-tab-pane>
            <!--
              Moderação tab — visible only to users with the `moderacao /
              gerenciar` grant (mirrors how `seguranca` gates the security
              dashboard tab above). Same gavel/justice-scale glyph that
              signals "judging/review queue" in moderation UIs.
            -->
            <n-tab-pane v-if="authStore.hasModerationAccess" name="moderacao">
              <template #tab>
                <n-icon :size="20" title="Moderação" style="vertical-align: middle;">
                  <svg viewBox="0 0 24 24">
                    <path fill="currentColor" d="M12,3L2,12H5V20H10V14H14V20H19V12H22L12,3Z" style="display:none" />
                    <path fill="currentColor" d="M12,1L9,9L12,8L15,9L12,1M3.5,11L1,21H8L5.5,11H3.5M18.5,11L16,21H23L20.5,11H18.5M11,9V22H13V9H11Z" />
                  </svg>
                </n-icon>
              </template>
            </n-tab-pane>
            <!--
              Financeiro tab — visible only with the `financeiro / gerenciar`
              grant (same pattern as moderação above). Cash glyph; opens the
              platform-commission admin.
            -->
            <n-tab-pane v-if="authStore.hasFinanceiroAccess" name="financeiro">
              <template #tab>
                <n-icon :size="20" title="Financeiro" style="vertical-align: middle;">
                  <svg viewBox="0 0 24 24">
                    <path fill="currentColor" d="M3,6H21V18H3V6M12,9A3,3 0 0,1 15,12A3,3 0 0,1 12,15A3,3 0 0,1 9,12A3,3 0 0,1 12,9M7,8A2,2 0 0,1 5,10V14A2,2 0 0,1 7,16H17A2,2 0 0,1 19,14V10A2,2 0 0,1 17,8H7Z" />
                  </svg>
                </n-icon>
              </template>
            </n-tab-pane>
          </n-tabs>
        </n-card>
        <!--
          Chat + notification icons live in their own row directly under the tab
          strip, inside `.containerDoContainer` — which is the in-flow top of the
          App.vue flex shell, so the whole menu stays at the top of the viewport
          without scrolling away. They are *not* tab-panes — clicking just opens
          their popover.

          The leading `#topmenu-actions-slot` is a Teleport target. Per-view
          components (Mercado.vue at the moment) teleport their own sub-tab
          strip into it, so view-specific navigation lands in the *remaining
          space to the left of the icons* instead of taking its own row
          beneath the bar. Empty target is fine: it just consumes no width
          when no view is teleporting.
        -->
        <div v-if="authStore.isAuthenticated" class="iconsRow">
          <div id="topmenu-actions-slot" class="topmenu-actions-slot"></div>
          <CartIcon />
          <ChatIcon />
          <NotificacoesIcon />
        </div>
      </div>
    </div>

    <!--
      Logout confirmation. The dialog preset handles the confirm/cancel buttons
      and closes automatically on either click; we wire the positive click to
      the actual logout so a stray tap on the icon can't sign the user out by
      accident. The button is painted in the error palette so the destructive
      action reads as destructive.
    -->
    <n-modal
      v-model:show="showLogoutConfirm"
      preset="dialog"
      type="warning"
      title="Sair da conta"
      content="Tem certeza que deseja sair? Você precisará entrar novamente para acessar sua conta."
      positive-text="Sair"
      negative-text="Cancelar"
      :positive-button-props="{ type: 'error', loading: authStore.isLoading }"
      :mask-closable="!authStore.isLoading"
      :close-on-esc="!authStore.isLoading"
      @positive-click="performLogout"
    />

    <!--
      Lens drawer — the identity switcher. Shows the current context big
      (avatar + name), then the identities the user can act as: their own
      profile and each grupo they belong to. Switching persists the context
      and reloads so every view refetches through the new lens.
    -->
    <n-drawer v-model:show="showContextoDrawer" placement="left" :width="300">
      <n-drawer-content title="Quem está usando?" closable>
        <div class="contexto-atual">
          <n-avatar round :size="72" :src="contextoAvatarUrl ?? undefined" object-fit="cover" :class="grupoContexto ? 'contexto-avatar-grupo' : 'contexto-avatar-pessoal'">
            <template v-if="!contextoAvatarUrl">{{ contextoInicial }}</template>
          </n-avatar>
          <div class="contexto-atual-nome">{{ grupoContexto?.nome ?? nomePessoa }}</div>
          <div class="contexto-atual-tipo">{{ grupoContexto ? 'atuando como grupo' : 'seu perfil pessoal' }}</div>
        </div>

        <n-divider style="margin: 12px 0;" />

        <div class="contexto-lista">
          <button class="contexto-opcao" :class="{ ativa: !grupoContexto }" @click="trocarContexto(null)">
            <n-avatar round :size="34" :src="authStore.user?.avatar_url ?? undefined" object-fit="cover" class="contexto-avatar-pessoal">
              <template v-if="!authStore.user?.avatar_url">{{ inicialDe(authStore.user?.nome || authStore.user?.username_slug || authStore.user?.email) }}</template>
            </n-avatar>
            <span class="contexto-opcao-nome">{{ nomePessoa }}</span>
            <span v-if="!grupoContexto" class="contexto-check">✓</span>
          </button>

          <n-spin v-if="carregandoGrupos" size="small" style="margin: 10px auto; display: block;" />
          <template v-else>
            <button
              v-for="g in meusGrupos"
              :key="g.id"
              class="contexto-opcao"
              :class="{ ativa: grupoContexto?.id === g.id }"
              @click="trocarContexto(g)"
            >
              <n-avatar round :size="34" :src="g.logo_url ?? undefined" object-fit="cover" class="contexto-avatar-grupo">
                <template v-if="!g.logo_url">{{ inicialDe(g.nome) }}</template>
              </n-avatar>
              <span class="contexto-opcao-nome">{{ g.nome || 'Grupo sem nome' }}</span>
              <span v-if="grupoContexto?.id === g.id" class="contexto-check">✓</span>
            </button>
            <div v-if="meusGrupos.length === 0" class="contexto-vazio">
              Você ainda não participa de nenhum grupo.
            </div>
          </template>
        </div>
      </n-drawer-content>
    </n-drawer>
  </n-config-provider>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue'
import { useBackButtonClose } from '../utils/backButtonClose'
import { darkTheme, useMessage } from 'naive-ui'
import { useRouter, useRoute } from 'vue-router'
import { useAuthStore } from '../stores/AuthStore'
import { grupoContexto, setGrupoContexto } from '../stores/GrupoContexto'
import { api } from '../utils/api'
import { useNotificacoesStore } from '../stores/NotificacoesStore'
import { useChatStore } from '../stores/ChatStore'
import { useCartStore } from '../stores/CartStore'
import { ensureConnection, disconnect } from '../utils/realtime'
import ChatIcon from './ChatIcon.vue'
import NotificacoesIcon from './NotificacoesIcon.vue'
import CartIcon from './CartIcon.vue'

// Phase 11 UX — confirm-before-logout. The dialog is gated by this ref; the
// icon now opens the dialog, and the dialog's positive button calls performLogout.
const showLogoutConfirm = ref(false)

// ── Lens switcher ────────────────────────────────────────────────────────────
// Current acting-as context + the drawer that switches it. Groups are loaded
// lazily on first open; switching persists to localStorage (GrupoContexto)
// and reloads so every view refetches through the new lens.
interface GrupoResumo { id: string; nome: string | null; logo_url?: string | null }
const showContextoDrawer = ref(false)
useBackButtonClose(showContextoDrawer)
const meusGrupos = ref<GrupoResumo[]>([])
const carregandoGrupos = ref(false)
let gruposCarregados = false

const contextoInicial = computed(() =>
  grupoContexto.value ? inicialDe(grupoContexto.value.nome) : inicialDe(authStore.user?.nome || authStore.user?.username_slug || authStore.user?.email),
)
/** Nome da pessoa no seletor: o nome cadastrado; sem nome, o @slug; sem slug, o e-mail. Nunca "Meu perfil". */
const nomePessoa = computed(() =>
  authStore.user?.nome?.trim() || (authStore.user?.username_slug ? `@${authStore.user.username_slug}` : authStore.user?.email) || 'Você',
)
/** Imagem do avatar do contexto atual: logo do grupo (da lista carregada ou do contexto) ou foto da pessoa. */
const contextoAvatarUrl = computed(() => {
  if (grupoContexto.value) {
    return meusGrupos.value.find((g) => g.id === grupoContexto.value?.id)?.logo_url ?? grupoContexto.value.logo_url ?? null
  }
  return authStore.user?.avatar_url ?? null
})

function inicialDe(nome?: string | null): string {
  const n = (nome ?? '').trim()
  return n ? n[0]!.toLocaleUpperCase('pt-BR') : '?'
}

async function abrirContextoDrawer() {
  showContextoDrawer.value = true
  if (gruposCarregados) return
  carregandoGrupos.value = true
  try {
    const res = await api.get('/auth/grupos')
    if (res.ok) {
      meusGrupos.value = await res.json()
      gruposCarregados = true
    }
  } catch {
    /* silent — the drawer just shows no groups */
  } finally {
    carregandoGrupos.value = false
  }
}

function trocarContexto(g: GrupoResumo | null) {
  const alvoId = g?.id ?? null
  if ((grupoContexto.value?.id ?? null) === alvoId) {
    showContextoDrawer.value = false
    return
  }
  setGrupoContexto(g ? { id: g.id, nome: g.nome ?? 'Grupo', logo_url: g.logo_url ?? null } : null)
  // A rota atual pertence a UM grupo específico (grupoScoped: a página do
  // grupo). Recarregar NELA faz o onMounted daquela página forçar a lente de
  // volta para o grupo dela — anulando a troca (era o bug de "clico no meu
  // nome e volto pro grupo"). Nesses casos, navega para o espaço pessoal.
  // Em qualquer outra rota, o reload no lugar basta: cada view refaz o fetch
  // pela nova lente e o tema troca de forma atômica.
  if (route.meta.grupoScoped) {
    window.location.assign(router.resolve({ name: 'mercado', query: { aba: 'produtos' } }).href)
  } else {
    window.location.reload()
  }
}

// Realtime lifecycle (Phase 11c) — owned by TopMenu now that the bell + chat
// are split into two tab-pane icons. TopMenu is the natural owner because it
// is mounted whenever the user is authenticated; the original NotificacoesBell
// held this for the same reason.
const notifStore = useNotificacoesStore()
const chatStore = useChatStore()
const cartStore = useCartStore()

const router = useRouter()
const route = useRoute()
const authStore = useAuthStore()
const message = useMessage()

// True when the viewer is looking at *their own* /u/:slug profile.
const ehDonoDoPerfil = computed(() =>
  route.name === 'user-profile'
  && !!authStore.user?.username_slug
  && route.params.slug === authStore.user.username_slug,
)

const activeTab = computed(() => {
  if (route.name === 'seguranca') return 'seguranca'
  if (route.name === 'moderacao') return 'moderacao'
  if (route.name === 'financeiro') return 'financeiro'
  if (route.name === 'admin-termos') return 'admin-termos'
  if (route.name === 'planta-admin') return 'planta-admin'
  // `gastos` (Finanças), `repasses`, `perfil-especie` and `zarc` are sub-tabs
  // inside MinhasPlantas, so the top-level tab that highlights for `/plantas`,
  // `/gastos`, `/repasses`, `/perfil-especie/*` and `/zarc` is the same: "plantas".
  if (route.name === 'plantas' || route.name === 'atualizar-planta'
      || route.name === 'perfil-especie' || route.name === 'gastos'
      || route.name === 'repasses' || route.name === 'zarc') return 'plantas'
  // Your own profile lives under the Perfil cluster (reached via the "Meu
  // perfil" bottom-menu option), so the Perfil tab highlights there. Other
  // sellers' profiles and single-product pages are part of the marketplace.
  if (route.name === 'user-profile') return ehDonoDoPerfil.value ? 'perfil' : 'mercado'
  // A grupo's PUBLIC storefront (/g/:slug) is a marketplace surface, same as a
  // seller's public profile — distinct from `grupo-perfil`, the members-only
  // "Nosso perfil" that lives under the Perfil cluster below.
  if (route.name === 'mercado' || route.name === 'produto' || route.name === 'grupo-publico') return 'mercado'
  // `grupos` / `atualizar-grupo` are sub-tabs of AtualizarPerfil, so the
  // top-level highlight is "perfil" for the whole Perfil-tab cluster.
  return 'perfil'
})

const visibleTabs = computed(() => {
  const tabs = ['perfil', 'plantas', 'mercado']
  if (authStore.hasLegalAccess) tabs.push('admin-termos')
  if (authStore.isAdmin) tabs.push('seguranca')
  if (authStore.hasPlantaAdminAccess) tabs.push('planta-admin')
  if (authStore.hasModerationAccess) tabs.push('moderacao')
  if (authStore.hasFinanceiroAccess) tabs.push('financeiro')
  return tabs
})

/**
 * Toque no logo (aba Mercado) quando ela JÁ é a aba ativa mas a tela não é a
 * feirinha geral: perfil de vendedor, vitrine de grupo, página do anúncio.
 * O n-tabs só emite update:value ao trocar de aba, então sem isto o logo não
 * fazia nada nessas telas. Já na feirinha não faz nada (o toque na aba ativa
 * é inerte, como nas outras abas).
 */
function irParaFeirinhaGeral() {
  if (activeTab.value !== 'mercado' || route.name === 'mercado') return
  router.push({ name: 'mercado', query: { aba: 'produtos' } })
}

function handleTabChange(name: string) {
  // Lens: in grupo context the leftmost tab opens the GRUPO's settings
  // (AtualizarGrupo, whose bottom bar offers Configurações / Nosso perfil)
  // instead of the personal /perfil.
  if (name === 'perfil' && grupoContexto.value) {
    router.push({ name: 'atualizar-grupo', params: { grupoId: grupoContexto.value.id } })
    return
  }
  router.push({ name })
}

async function performLogout() {
  try {
    const servidorRevogou = await authStore.logout()
    // Close the confirm modal BEFORE navigating: TopMenu unmounts as soon as
    // the store drops the session (App.vue's showShell), and useBackButtonClose
    // only reclaims its history entry while the modal is still open — leaving
    // it open here would have that cleanup fire after the push and bounce the
    // user back off the login page.
    showLogoutConfirm.value = false
    // `replace`, not `push`: the authenticated view behind us is dead once the
    // session is gone (its route guard would just bounce back here), so it has
    // no business sitting in the back stack.
    await router.replace({ name: 'login' })
    if (servidorRevogou) {
      message.success('Logout realizado com sucesso!')
    } else {
      // Local state is cleared, but the API never confirmed the revogation
      // (offline / tunnel down / stale token) — the session will keep showing
      // as ATIVA em /seguranca until it expires. Without this warning the user
      // has no way of knowing the difference.
      message.warning(
        'Você saiu deste aparelho, mas o servidor não confirmou o encerramento da sessão. ' +
        'Ela pode continuar aparecendo como ativa em Segurança — revogue-a por lá após entrar novamente.',
        { duration: 8000 },
      )
    }
  } catch {
    // Leave the modal open on failure so the user can retry without re-confirming.
    message.error('Erro ao fazer logout')
  }
}

// ── Swipe between tabs ─────────────────────────────────────────────────────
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

// Naive UI's n-carousel handles its own horizontal swipe via transforms, not
// scroll — so `hasHorizontalScroll` can't see it. Walk up the ancestor chain
// looking for an n-carousel and block the tab-swipe there so the user's
// finger gesture goes to the carousel instead of the route navigation.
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

// Per top-tab: the rightmost sub-route within that tab's host view. Used on
// *backward* swipes (right swipe, new view enters from the left edge). The
// app's hosts + sub-tabs lay out as one flat strip:
//
//   [Perfil | Grupos] [Plantas | Finanças | Repasses? | Dicas | ZARC] [Mercado]
//   (Repasses appears only in group lens or when a produtor has repasses.)
//
// and the user expects each swipe to step ±1 position along that strip,
// crossing host boundaries seamlessly. The composable in each host already
// handles within-host steps; at a host edge the swipe propagates here, so
// TopMenu owns the *cross-host* step.
//
// Forward swipes (left swipe, new page enters from the right) already land
// on the next host's leftmost sub-route via `router.push({ name: nextTab })`
// — every host's top-tab name happens to be its leftmost sub-route, so no
// symmetric map is needed. Backward swipes need this map to find the
// previous host's rightmost sub.
//
// Tabs without sub-routes (mercado, admin tabs) aren't in the map and fall
// through to their own name via the `??` below.
const SUB_RIGHTMOST: Record<string, string> = {
  perfil: 'grupos',
  // `zarc`, not `gastos`: Finanças sits second in MinhasPlantas' strip (right
  // after Plantas), so ZARC is the rightmost sub — that's what a swipe back off
  // Mercado has to land on.
  plantas: 'zarc',
}

function onSwipeEnd(e: TouchEvent) {
  if (swipeBlocked) return
  const t = e.changedTouches[0]
  if (!t) return
  const dx = t.clientX - swipeStartX
  const dy = t.clientY - swipeStartY
  if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy)) return
  const tabs = visibleTabs.value
  const idx = tabs.indexOf(activeTab.value)
  if (idx === -1) return
  if (dx < 0 && idx < tabs.length - 1) {
    // Forward swipe — page enters from the right; next host's leftmost
    // (= the tab's own name).
    router.push({ name: tabs[idx + 1] })
  } else if (dx > 0 && idx > 0) {
    // Backward swipe — page enters from the left; previous host's
    // rightmost sub (`SUB_RIGHTMOST` lookup). Tabs not in the map fall
    // back to the tab's own name (e.g. mercado, admin tabs).
    const prev = tabs[idx - 1]
    if (!prev) return
    router.push({ name: SUB_RIGHTMOST[prev] ?? prev })
  }
}

// Realtime: open the SSE connection while we have a token, tear it down when
// the user logs out. Same contract the old NotificacoesBell had — moved here
// because the icons are now two separate components and one of them shouldn't
// be the lifecycle owner over the other.
watch(
  () => authStore.sessionToken,
  (token) => {
    if (token) {
      ensureConnection(token)
      // Force a re-hydrate on every token flip so a login switch picks up
      // the new user's persistent cart instead of carrying over stale items.
      cartStore.hydrate(true)
    } else {
      disconnect()
      notifStore.reset()
      chatStore.reset()
      cartStore.reset()
    }
  },
  { immediate: false },
)

onMounted(async () => {
  document.addEventListener('touchstart', onSwipeStart, { passive: true })
  document.addEventListener('touchend', onSwipeEnd, { passive: true })

  // Idempotent — `init()` wires the realtime handlers exactly once per store.
  notifStore.init()
  chatStore.init()
  if (authStore.sessionToken) {
    ensureConnection(authStore.sessionToken)
    await Promise.all([notifStore.refreshCount(), chatStore.refreshUnread(), cartStore.hydrate()])
  }

  // Lens self-heal: the persisted context can outlive the grupo (deleted, or
  // the dev DB reset) or the user's access (grant revoked). Validate it once
  // per session against the user's real grupo list; if it no longer resolves,
  // drop the lens instead of letting every grupo request error out.
  if (grupoContexto.value && authStore.sessionToken) {
    try {
      const res = await api.get('/auth/grupos')
      if (res.ok) {
        const grupos: { id: string }[] = await res.json()
        if (!grupos.some((g) => g.id === grupoContexto.value?.id)) {
          setGrupoContexto(null)
          message.warning('O grupo do contexto não está mais disponível — voltando ao seu perfil.')
          window.location.reload()
        }
      }
    } catch {
      /* offline — keep the lens; the next mount revalidates */
    }
  }
})

onBeforeUnmount(() => {
  document.removeEventListener('touchstart', onSwipeStart)
  document.removeEventListener('touchend', onSwipeEnd)
})

// Phone/browser Back closes these modals instead of navigating away.
useBackButtonClose(showLogoutConfirm)
</script>

<style scoped lang="sass">
$tablet: 640px
$desktop: 900px

// ── Lens switcher ────────────────────────────────────────────────────────────
// Personal context: brand-green initial avatar. Group context: the same warm
// amber that tints the whole app (App.vue theme-overrides) — the avatar is the
// anchor of the "you are acting as the group" signal.
.contexto-avatar-pessoal
  background-color: rgba(99, 226, 183, 0.25)
  color: #63e2b7
  font-weight: 700

.contexto-avatar-grupo
  background-color: rgba(232, 162, 74, 0.3)
  color: #e8a24a
  font-weight: 700

.contexto-atual
  display: flex
  flex-direction: column
  align-items: center
  gap: 6px
  padding-top: 4px

.contexto-atual-nome
  font-weight: 700
  font-size: 1.05rem
  text-align: center
  word-break: break-word

.contexto-atual-tipo
  font-size: 0.78rem
  opacity: 0.65

.contexto-lista
  display: flex
  flex-direction: column
  gap: 4px

.contexto-opcao
  display: flex
  align-items: center
  gap: 10px
  width: 100%
  padding: 8px 10px
  border: none
  border-radius: 8px
  background: none
  color: inherit
  font-family: inherit
  font-size: 0.95rem
  text-align: left
  cursor: pointer
  transition: background-color 0.15s

  &:hover
    background-color: rgba(255, 255, 255, 0.08)

  &.ativa
    background-color: rgba(255, 255, 255, 0.06)

.contexto-opcao-nome
  flex: 1
  word-break: break-word

.contexto-check
  opacity: 0.8

.contexto-vazio
  padding: 10px
  font-size: 0.85rem
  opacity: 0.6
  text-align: center

// clipboard.svg rendered as a mask so it picks up the tab's currentColor,
// matching the other top-menu icons (including the active/inactive states).
.clipboard-icon
  display: inline-block
  width: 100%
  height: 100%
  background-color: currentColor
  -webkit-mask: url('/clipboard.svg') no-repeat center / contain
  mask: url('/clipboard.svg') no-repeat center / contain

// `.planta-especie-icon` lived here for the "Perfil da espécie" top-tab
// that was removed when perfil-especie became a sub-tab inside
// MinhasPlantas. The matching rule was moved to MinhasPlantas.vue's
// scoped block where it now drives the sub-tab icon.

// Plain plant icon for the "Minhas plantas" tab — same mask technique so the
// stroke colour follows the active/inactive tab state.
.planta-solo-icon
  display: inline-block
  width: 100%
  height: 100%
  background-color: currentColor
  -webkit-mask: url('/planta_solo.svg') no-repeat center / contain
  mask: url('/planta_solo.svg') no-repeat center / contain

.containerDoContainer
  // A normal in-flow block at the top of the App.vue flex shell (NOT fixed) —
  // see App.vue. Being a real flex child means the mobile dynamic toolbar can't
  // shift it the way it shifts position:fixed layers in Firefox for Android.
  z-index: 1000
  width: 100%
  background-color: rgb(24, 24, 28)

.container
  width: 50%
  margin: auto

// Phase 11 — chat + bell live in a fixed bar directly under the tab strip.
// Hosted by `.containerDoContainer` (already fixed, full-width, dark), so the
// row inherits the menu's geometry and pins to the top of the viewport. No
// separator — visually flows straight from the tab strip into this row. The
// SVG icons fill with `currentColor`, so setting a color here propagates to
// them; rgba(255, 255, 255, 0.82) is the Naive UI dark-theme inactive-tab
// text color, matching the look of the icons in `<n-tabs>` above.
.iconsRow
  display: flex
  align-items: center
  gap: 18px
  padding: 6px 12px
  color: rgba(255, 255, 255, 0.82)

// Teleport landing zone for view-specific sub-tabs (Mercado's
// Produtos/Minhas-compras and Meus-anúncios/Minhas-vendas strips). Grows to
// consume whatever width is left after the icons pack on the right; this is
// what pushes the icons to flex-end without needing `justify-content`. When
// nothing teleports in, the slot is empty and contributes zero visual
// weight — same as before the slot existed.
.topmenu-actions-slot
  flex: 1
  min-width: 0  // allow n-tabs inside to shrink instead of overflowing
  display: flex
  align-items: center
  overflow: hidden

@media (max-width: $tablet)
  .container
    width: 100vw
    margin: auto

@media (min-width: $tablet)
  .container
    width: 45rem
    margin: auto

@media (min-width: $desktop)
  .container
    width: 45rem
    margin: auto
</style>
