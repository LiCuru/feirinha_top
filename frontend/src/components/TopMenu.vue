<template>
  <n-config-provider :theme="darkTheme">
    <div class="containerDoContainer">
      <div class="container">
        <div class="menu-principal">
          <n-button text :title="rotuloSeletor" :aria-label="rotuloSeletor" @click="abrirContextoDrawer">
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
          <AbasMenu
            ref="abasPrincipaisRef"
            :value="activeTab"
            :ordem="visibleTabs"
            :abas="abasPrincipais"
            @update:value="handleTabChange"
            @repetir="irParaFeirinhaGeral"
          />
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
      :negative-button-props="{ secondary: true, ghost: false }"
      type="warning"
      title="Sair da conta?"
      content="Você precisará entrar de novo para acessar sua conta."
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
          <div class="contexto-atual-tipo">{{ grupoContexto ? 'Perfil do grupo' : 'Seu perfil pessoal' }}</div>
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
import AbasMenu from './AbasMenu.vue'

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
const rotuloSeletor = computed(() =>
  grupoContexto.value ? `Trocar perfil (grupo ${grupoContexto.value.nome})` : 'Trocar perfil (perfil pessoal)',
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

const abasPrincipais = computed(() => ({
  perfil: { icone: grupoContexto.value ? 'grupos' : 'perfil', rotulo: 'Perfil', titulo: grupoContexto.value ? 'Perfil do grupo' : 'Perfil' },
  plantas: { icone: 'plantas', rotulo: emConsultaLente.value ? 'Finanças' : 'Produção', titulo: emConsultaLente.value ? 'Finanças do grupo' : 'Produção e finanças' },
  mercado: { icone: 'mercado', rotulo: 'Mercado' },
  'admin-termos': { icone: 'termos', rotulo: 'Termos' },
  seguranca: { icone: 'seguranca', rotulo: 'Segurança' },
  moderacao: { icone: 'moderacao', rotulo: 'Moderação' },
  mensalidades: { icone: 'compras', rotulo: 'Mensalidades' },
} as const))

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

.menu-principal
  display: flex
  align-items: center
  gap: 8px
  padding: 6px 8px 0
  > .n-button
    flex: none
    min-width: 30px
    min-height: 40px

.containerDoContainer
  // A normal in-flow block at the top of the App.vue flex shell (NOT fixed) —
  // see App.vue. Being a real flex child means the mobile dynamic toolbar can't
  // shift it the way it shifts position:fixed layers in Firefox for Android.
  z-index: 1000
  width: 100%
  background-color: rgb(24, 24, 28)

.container
  width: min(100%, 45rem)
  margin: auto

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

</style>
