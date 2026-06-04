import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import { useAuthStore } from './stores/AuthStore'
import Login from './views/Login.vue'
import AtualizarPerfil from './views/AtualizarPerfil.vue'
// MeusGrupos is no longer routed directly — AtualizarPerfil now hosts it as
// a sub-tab. The import lives inside AtualizarPerfil.vue.
import AtualizarGrupo from './views/AtualizarGrupo.vue'
import MinhasPlantas from './views/MinhasPlantas.vue'
import AtualizarPlanta from './views/AtualizarPlanta.vue'
import PlantioDetail from './views/PlantioDetail.vue'
import ColheitaDetail from './views/ColheitaDetail.vue'
import UserProfile from './views/UserProfile.vue'
import SecurityDashboard from './views/SecurityDashboard.vue'
import Moderacao from './views/Moderacao.vue'
import ResetPassword from './views/ResetPassword.vue'
import TwoFactorRecovery from './views/TwoFactorRecovery.vue'
import VerifyEmail from './views/VerifyEmail.vue'
import TermosEPolitica from './views/TermosEPolitica.vue'
import AdminTermos from './views/AdminTermos.vue'
import PlantaAdmin from './views/PlantaAdmin.vue'
// EspecieProfile is no longer routed directly — MinhasPlantas now hosts it
// as a sub-tab. The import lives inside MinhasPlantas.vue.
import OQuePlantar from './views/OQuePlantar.vue'
import RiscoZarcEspecie from './views/RiscoZarcEspecie.vue'
import Mercado from './views/Mercado.vue'

declare module 'vue-router' {
  interface RouteMeta {
    requiresAuth?: boolean
    requiresAdmin?: boolean
    requiresLegal?: boolean
    requiresPlantaAdmin?: boolean
    requiresModeration?: boolean
    requiresGuest?: boolean
  }
}

const routes: RouteRecordRaw[] = [
  { path: '/', redirect: '/perfil' },
  { path: '/login',           name: 'login',           component: Login,             meta: { requiresGuest: true } },
  { path: '/perfil',          name: 'perfil',          component: AtualizarPerfil,   meta: { requiresAuth: true } },
  // `grupos` is now a sub-tab inside AtualizarPerfil. Same host component
  // serves both routes; AtualizarPerfil inspects `route.name` to pick the
  // sub-view. Preserving the URL (`/grupos`) keeps any external links and
  // the swipe-between-tabs behavior intact.
  { path: '/grupos',          name: 'grupos',          component: AtualizarPerfil,   meta: { requiresAuth: true } },
  { path: '/grupos/:grupoId', name: 'atualizar-grupo', component: AtualizarGrupo,    meta: { requiresAuth: true } },
  { path: '/plantas',           name: 'plantas',           component: MinhasPlantas,    meta: { requiresAuth: true } },
  { path: '/plantas/:plantaId', name: 'atualizar-planta',  component: AtualizarPlanta,  meta: { requiresAuth: true } },
  // perfil-especie now lives as a sub-tab inside MinhasPlantas — same host
  // component, the `route.name` determines which sub-view renders. Keeping
  // the URL shape (and the `:especieId?` param) preserves existing deep
  // links (e.g. from `goToEspecieProfile` in Mercado/UserProfile). The
  // imported `EspecieProfile` symbol is still used as a child component
  // inside MinhasPlantas, so the import stays in this file.
  { path: '/perfil-especie/:especieId?', name: 'perfil-especie', component: MinhasPlantas, meta: { requiresAuth: true } },
  { path: '/mercado',           name: 'mercado',           component: Mercado,          meta: { requiresAuth: true } },
  { path: '/o-que-plantar',     name: 'o-que-plantar',     component: OQuePlantar,      meta: { requiresAuth: true } },
  { path: '/risco-zarc-especie', name: 'risco-zarc-especie', component: RiscoZarcEspecie, meta: { requiresAuth: true } },
  { path: '/plantios/:plantioId',  name: 'plantio-detail',  component: PlantioDetail,  meta: { requiresAuth: true } },
  { path: '/colheitas/:colheitaId', name: 'colheita-detail', component: ColheitaDetail, meta: { requiresAuth: true } },
  { path: '/u/:slug',                name: 'user-profile',    component: UserProfile,    meta: { requiresAuth: true } },
  { path: '/seguranca',       name: 'seguranca',       component: SecurityDashboard, meta: { requiresAuth: true, requiresAdmin: true } },
  { path: '/moderacao',       name: 'moderacao',       component: Moderacao,         meta: { requiresAuth: true, requiresModeration: true } },
  { path: '/reset-password',  name: 'reset-password',  component: ResetPassword },
  { path: '/2fa-recovery',    name: '2fa-recovery',    component: TwoFactorRecovery },
  { path: '/verify-email',    name: 'verify-email',    component: VerifyEmail },
  { path: '/termos',          name: 'termos',          component: TermosEPolitica, meta: { requiresAuth: true } },
  { path: '/admin/termos',    name: 'admin-termos',    component: AdminTermos,     meta: { requiresAuth: true, requiresLegal: true } },
  { path: '/admin/plantas',   name: 'planta-admin',    component: PlantaAdmin,     meta: { requiresAuth: true, requiresPlantaAdmin: true } },
]

export const router = createRouter({
  history: createWebHistory(),
  routes,
})

let authInitialized = false

router.beforeEach(async (to) => {
  const authStore = useAuthStore()

  if (!authInitialized) {
    await authStore.checkAuth()
    authInitialized = true
  }

  if (to.meta.requiresAuth && !authStore.isAuthenticated) {
    return { name: 'login' }
  }
  if (to.meta.requiresAdmin && !authStore.isAdmin) {
    return { name: 'perfil' }
  }
  if (to.meta.requiresLegal && !authStore.hasLegalAccess) {
    return { name: 'perfil' }
  }
  if (to.meta.requiresPlantaAdmin && !authStore.hasPlantaAdminAccess) {
    return { name: 'perfil' }
  }
  if (to.meta.requiresModeration && !authStore.hasModerationAccess) {
    return { name: 'perfil' }
  }
  if (to.meta.requiresGuest && authStore.isAuthenticated) {
    return { name: 'perfil' }
  }

  // Force the consent gate when authenticated user owes a sign-off.
  if (
    to.meta.requiresAuth &&
    authStore.isAuthenticated &&
    authStore.consentStatus?.consentRequired &&
    to.name !== 'termos'
  ) {
    return { name: 'termos' }
  }
})
