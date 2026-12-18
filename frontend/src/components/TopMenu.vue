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
            ref="abasPrincipaisRef"
            :value="activeTab"
            justify-content="space-evenly"
            type="line"
            @update:value="handleTabChange"
          >
            <!-- D79: na lente de CONSULTA (prestação de contas do grupo da
                 plataforma) só a aba de Finanças existe — Perfil e Mercado
                 abririam telas do grupo que a pessoa não pode ver. -->
            <n-tab-pane v-if="!emConsultaLente" name="perfil">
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
                <n-icon :size="20" title="Minha produção" style="vertical-align: middle;">
                  <span class="planta-solo-icon" />
                </n-icon>
              </template>
            </n-tab-pane>
            <n-tab-pane v-if="!emConsultaLente" name="mercado">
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
            <n-tab-pane v-if="administracaoVisivel && authStore.hasLegalAccess" name="admin-termos">
              <template #tab>
                <n-icon :size="20" title="Termos (Admin)" style="vertical-align: middle;">
                  <svg viewBox="0 0 24 24">
                    <path fill="currentColor" d="M14,2H6A2,2 0 0,0 4,4V20A2,2 0 0,0 6,22H18A2,2 0 0,0 20,20V8L14,2M18,20H6V4H13V9H18V20M10,19L12,15H9V10H15V15L13,19H10Z" />
                  </svg>
                </n-icon>
              </template>
            </n-tab-pane>
            <n-tab-pane v-if="administracaoVisivel && authStore.isAdmin" name="seguranca">
              <template #tab>
                <n-icon :size="20" title="Segurança" style="vertical-align: middle;">
                  <svg viewBox="0 0 24 24">
                    <path fill="currentColor" d="M12,1L3,5V11C3,16.55 6.84,21.74 12,23C17.16,21.74 21,16.55 21,11V5L12,1M12,7C13.4,7 14.8,8.1 14.8,9.5V11C15.4,11 16,11.6 16,12.3V15.8C16,16.4 15.4,17 14.7,17H9.2C8.6,17 8,16.4 8,15.7V12.2C8,11.6 8.6,11 9.2,11V9.5C9.2,8.1 10.6,7 12,7M12,8.2C11.2,8.2 10.5,8.7 10.5,9.5V11H13.5V9.5C13.5,8.7 12.8,8.2 12,8.2Z" />
                  </svg>
                </n-icon>
              </template>
            </n-tab-pane>
            <!--
              Moderação tab — visible only to users with the `moderacao /
              gerenciar` grant (mirrors how `seguranca` gates the security
              dashboard tab above). Same gavel/justice-scale glyph that
              signals "judging/review queue" in moderation UIs.
            -->
            <n-tab-pane v-if="administracaoVisivel && authStore.hasModerationAccess" name="moderacao">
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
              Mensalidades (2026-11-23) — só para quem tem `mensalidades /
              gerenciar`: conferir os comprovantes das mensalidades, preços e
              cortesias. Glyph de cédula, para não confundir com o das
              Finanças do grupo.
            -->
            <n-tab-pane v-if="administracaoVisivel && authStore.hasMensalidadesAccess" name="mensalidades">
              <template #tab>
                <n-icon :size="20" title="Mensalidades" style="vertical-align: middle;">
                  <svg viewBox="0 0 24 24">
                    <path fill="currentColor" d="M5,6H23V18H5V6M14,9A3,3 0 0,1 17,12A3,3 0 0,1 14,15A3,3 0 0,1 11,12A3,3 0 0,1 14,9M9,8A2,2 0 0,1 7,10V14A2,2 0 0,1 9,16H19A2,2 0 0,1 21,14V10A2,2 0 0,1 19,8H9M1,10H3V20H19V22H1V10Z" />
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
      :mask-closable="false"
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
            <!-- D79 (2026-11-01): prestação de contas — o grupo da plataforma
                 para quem NÃO é membro. Só a aba de Finanças, só leitura. -->
            <template v-if="grupoConsulta && !grupoConsulta.membro">
              <div class="contexto-secao" data-test="contexto-consulta-titulo">Prestação de contas</div>
              <button
                class="contexto-opcao"
                :class="{ ativa: grupoContexto?.id === grupoConsulta.id }"
                data-test="contexto-consulta"
                @click="trocarContexto({ ...grupoConsulta, consulta: true })"
              >
                <n-avatar round :size="34" :src="grupoConsulta.logo_url ?? undefined" object-fit="cover" class="contexto-avatar-grupo">
                  <template v-if="!grupoConsulta.logo_url">{{ inicialDe(grupoConsulta.nome) }}</template>
                </n-avatar>
                <span class="contexto-opcao-nome">{{ grupoConsulta.nome || 'Grupo sem nome' }}<small class="contexto-opcao-sub">as contas do site, para consulta</small></span>
                <span v-if="grupoContexto?.id === grupoConsulta.id" class="contexto-check">✓</span>
              </button>
            </template>
          </template>
        </div>
      </n-drawer-content>
    </n-drawer>
  </n-config-provider>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { useBackButtonClose } from '../utils/backButtonClose'
import { darkTheme, useMessage } from 'naive-ui'
import { useRouter, useRoute } from 'vue-router'
import { useAuthStore } from '../stores/AuthStore'
import { grupoContexto, setGrupoContexto } from '../stores/GrupoContexto'
import { pousoDaAba } from '../utils/subabas'
import { ROTA_DA_CONSULTA } from '../utils/lente'
import { useSubTabSwipe } from '../utils/useSubTabSwipe'
import { api } from '../utils/api'
import { useNotificacoesStore } from '../stores/NotificacoesStore'
import { useCartStore } from '../stores/CartStore'
import { ensureConnection, disconnect } from '../utils/realtime'
import NotificacoesIcon from './NotificacoesIcon.vue'
import CartIcon from './CartIcon.vue'

// Phase 11 UX — confirm-before-logout. The dialog is gated by this ref; the
// icon now opens the dialog, and the dialog's positive button calls performLogout.
const showLogoutConfirm = ref(false)

// ── Lens switcher ────────────────────────────────────────────────────────────
// Current acting-as context + the drawer that switches it. Groups are loaded
// lazily on first open; switching persists to localStorage (GrupoContexto)
// and reloads so every view refetches through the new lens.
interface GrupoResumo { id: string; nome: string | null; logo_url?: string | null; consulta?: boolean }
const showContextoDrawer = ref(false)
useBackButtonClose(showContextoDrawer)
const meusGrupos = ref<GrupoResumo[]>([])
/** D79: o grupo da plataforma, se existe, e se a pessoa já é membro dele. */
const grupoConsulta = ref<(GrupoResumo & { membro: boolean }) | null>(null)
/** A lente atual é a de consulta (marca guardada no contexto). */
const emConsultaLente = computed(() => grupoContexto.value?.consulta === true)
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

// Logo ou nome trocados na tela do grupo chegam pelo contexto; a lista do
// seletor só é buscada uma vez, então a linha desse grupo acompanha aqui.
watch(grupoContexto, (ctx) => {
  const g = ctx && meusGrupos.value.find((m) => m.id === ctx.id)
  if (!ctx || !g) return
  g.nome = ctx.nome
  g.logo_url = ctx.logo_url ?? null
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
    // D79: a entrada de prestação de contas (grupo da plataforma).
    try {
      const rc = await api.get('/auth/grupos/consulta')
      grupoConsulta.value = rc.ok ? ((await rc.json())?.grupo ?? null) : null
    } catch { grupoConsulta.value = null }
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
  setGrupoContexto(g ? { id: g.id, nome: g.nome ?? 'Grupo', logo_url: g.logo_url ?? null, ...(g.consulta ? { consulta: true } : {}) } : null)
  // A rota atual pertence a UM grupo específico (grupoScoped: a página do
  // grupo). Recarregar NELA faz o onMounted daquela página forçar a lente de
  // volta para o grupo dela — anulando a troca (era o bug de "clico no meu
  // nome e volto pro grupo"). Nesses casos, navega para o espaço pessoal.
  // Em qualquer outra rota, o reload no lugar basta: cada view refaz o fetch
  // pela nova lente e o tema troca de forma atômica.
  if (g?.consulta) {
    // D79: na lente de consulta só Finanças existe — entra por ela, de onde estiver.
    window.location.assign(router.resolve({ name: ROTA_DA_CONSULTA }).href)
  } else if (route.meta.grupoScoped) {
    window.location.assign(router.resolve({ name: 'mercado', query: { aba: 'produtos' } }).href)
  } else {
    window.location.reload()
  }
}

// Realtime lifecycle (Phase 11c) — owned by TopMenu, where the bell lives. TopMenu is the natural owner because it
// is mounted whenever the user is authenticated; the original NotificacoesBell
// held this for the same reason.
const notifStore = useNotificacoesStore()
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
  if (route.name === 'mensalidades') return 'mensalidades'
  if (route.name === 'admin-termos') return 'admin-termos'
  // `gastos` (Finanças), `minhas-financas`, `repasses` and `zarc` are
  // sub-tabs inside MinhasPlantas, so the top-level tab that highlights for
  // `/plantas`, `/gastos`, `/minhas-financas`, `/repasses` and `/zarc` is
  // the same: "plantas".
  if (route.name === 'plantas' || route.name === 'gastos' || route.name === 'minhas-financas'
      || route.name === 'repasses' || route.name === 'zarc') return 'plantas'
  // Your own /u/:slug (UserProfile redirects it to the "Meu perfil" sub-tab,
  // but the highlight must not flicker on the way) lives under the Perfil
  // cluster. Other sellers' profiles and single-product pages are part of
  // the marketplace.
  if (route.name === 'user-profile') return ehDonoDoPerfil.value ? 'perfil' : 'mercado'
  // A grupo's PUBLIC storefront (/g/:slug) is a marketplace surface, same as a
  // seller's public profile — distinct from `grupo-perfil`, the members-only
  // "Nosso perfil" that lives under the Perfil cluster below.
  if (route.name === 'mercado' || route.name === 'produto' || route.name === 'grupo-publico') return 'mercado'
  // `grupos` / `atualizar-grupo` are sub-tabs of AtualizarPerfil, so the
  // top-level highlight is "perfil" for the whole Perfil-tab cluster.
  return 'perfil'
})

/**
 * Administração é pessoal (2026-10-25): sob a lente de um grupo as abas de
 * administração da plataforma (termos/compliance, segurança, admin de
 * plantas, moderação) somem — a pessoa está agindo pelo grupo, e
 * grupo não administra nada. O servidor recusa as rotas na mesma condição
 * (middleware/adminAuth.ts); aqui é só para não mostrar o que não abre.
 */
const administracaoVisivel = computed(() => !grupoContexto.value)

const visibleTabs = computed(() => {
  // D79: lente de consulta — só Finanças (dentro de "plantas").
  if (emConsultaLente.value) return ['plantas']
  const tabs = ['perfil', 'plantas', 'mercado']
  if (!administracaoVisivel.value) return tabs
  if (authStore.hasLegalAccess) tabs.push('admin-termos')
  if (authStore.isAdmin) tabs.push('seguranca')
  if (authStore.hasModerationAccess) tabs.push('moderacao')
  if (authStore.hasMensalidadesAccess) tabs.push('mensalidades')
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
  // Lens: in grupo context the leftmost tab opens the GRUPO's profile — its
  // storefront as a buyer sees it (GrupoPerfil, hosted by AtualizarGrupo,
  // whose top sub-tab strip offers Produtos / Membros / Configurações) —
  // instead of the personal profile.
  if (name === 'perfil' && grupoContexto.value) {
    router.push({ name: 'grupo-perfil', params: { grupoId: grupoContexto.value.id } })
    return
  }
  // Pessoa (2026-10-22): a aba Perfil abre "Meu perfil" — a vitrine como o
  // comprador a vê (faixa Grupos | Meu perfil | Configurações desde
  // 2026-10-23), espelho do que a lente faz com o grupo.
  if (name === 'perfil') {
    router.push({ name: 'meu-perfil' })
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

// ── Arrastar entre as abas principais ──────────────────────────────────────
// O gesto em si (seguir o dedo, encaixar ao soltar, deslizar a troca) vive no
// motor único `utils/swipePager.ts`. Aqui só se registra a fita das abas
// principais como o pager de BASE: fica por baixo do pager da tela (a faixa
// de sub-abas), e só recebe o passo quando a faixa está na ponta.
// Cruzar para a aba vizinha cai na sub-aba certa dela:
//   - para a direita (dir = 1): sub-aba mais à ESQUERDA da próxima;
//   - para a esquerda (dir = -1): sub-aba mais à DIREITA da anterior.
// A ordem vive em utils/subabas.ts (a mesma que as telas usam).
const abasPrincipaisRef = ref<{ $el?: HTMLElement } | null>(null)
useSubTabSwipe({
  base: true,
  subViews: () => visibleTabs.value,
  current: () => activeTab.value,
  // O risco das abas principais acompanha o dedo ao cruzar de aba.
  faixa: () => abasPrincipaisRef.value?.$el ?? null,
  // Sob a lente a aba Perfil pousa direto na rota do grupo (pousoDaAba):
  // sem passar pela lista "Meus grupos" nem pelo redirecionamento.
  onChange: (next, dir) => {
    router.push(pousoDaAba(next, dir, grupoContexto.value))
  },
  // Assim que o arrasto trava na horizontal, puxa o módulo da tela vizinha
  // (as rotas são `() => import(...)`): a troca não espera o download no
  // meio do deslize (2026-10-23).
  prefetch: (next, dir) => {
    try {
      for (const m of router.resolve(pousoDaAba(next, dir, grupoContexto.value)).matched) {
        const c = (m.components as Record<string, unknown> | undefined)?.default
        if (typeof c === 'function') void (c as () => Promise<unknown>)()
      }
    } catch { /* rota sem módulo preguiçoso: nada a puxar */ }
  },
})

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
      cartStore.reset()
    }
  },
  { immediate: false },
)

// D71: a aba "Indicações" depende de a pessoa fazer parte do grupo da Feirinha.

onMounted(async () => {
  // Idempotent — `init()` wires the realtime handlers exactly once per store.
  notifStore.init()
  if (authStore.sessionToken) {
    ensureConnection(authStore.sessionToken)
    await Promise.all([notifStore.refreshCount(), cartStore.hydrate()])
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
        let valida = grupos.some((g) => g.id === grupoContexto.value?.id)
        // D79: a lente de consulta não está em /auth/grupos — vale enquanto o
        // grupo da plataforma for esse.
        if (!valida && grupoContexto.value?.consulta) {
          const rc = await api.get('/auth/grupos/consulta')
          const c = rc.ok ? (await rc.json())?.grupo : null
          valida = !!c && c.id === grupoContexto.value?.id
        }
        if (!valida) {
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

// D79: título da seção "Prestação de contas" e a legenda da entrada.

.contexto-secao

  margin: 14px 0 4px

  font-size: 0.78rem

  text-transform: uppercase

  letter-spacing: 0.04em

  opacity: 0.7

.contexto-opcao-sub

  display: block

  font-size: 0.75rem

  opacity: 0.7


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

// Ícone da aba Produção — desde 2026-11-29 o mesmo glifo do botão
// "+ adicionar produção" do rodapé (handmade.png), no lugar da planta no solo.
// Mesma técnica de máscara: a cor acompanha a aba ativa/inativa.
.planta-solo-icon
  display: inline-block
  width: 100%
  height: 100%
  background-color: currentColor
  -webkit-mask: url('/handmade.png') no-repeat center / contain
  mask: url('/handmade.png') no-repeat center / contain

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

// Phase 11 — cart + bell live in a fixed bar directly under the tab strip.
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
