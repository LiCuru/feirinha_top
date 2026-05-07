import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import { useAuthStore } from './stores/AuthStore'
import Login from './views/Login.vue'
import AtualizarPerfil from './views/AtualizarPerfil.vue'
import SecurityDashboard from './views/SecurityDashboard.vue'
import ResetPassword from './views/ResetPassword.vue'
import TwoFactorRecovery from './views/TwoFactorRecovery.vue'
import VerifyEmail from './views/VerifyEmail.vue'
import TermosEPolitica from './views/TermosEPolitica.vue'

declare module 'vue-router' {
  interface RouteMeta {
    requiresAuth?: boolean
    requiresAdmin?: boolean
    requiresGuest?: boolean
  }
}

const routes: RouteRecordRaw[] = [
  { path: '/', redirect: '/perfil' },
  { path: '/login',           name: 'login',           component: Login,             meta: { requiresGuest: true } },
  { path: '/perfil',          name: 'perfil',          component: AtualizarPerfil,   meta: { requiresAuth: true } },
  { path: '/seguranca',       name: 'seguranca',       component: SecurityDashboard, meta: { requiresAuth: true, requiresAdmin: true } },
  { path: '/reset-password',  name: 'reset-password',  component: ResetPassword },
  { path: '/2fa-recovery',    name: '2fa-recovery',    component: TwoFactorRecovery },
  { path: '/verify-email',    name: 'verify-email',    component: VerifyEmail },
  { path: '/termos',          name: 'termos',          component: TermosEPolitica, meta: { requiresAuth: true } },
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
  if (to.meta.requiresGuest && authStore.isAuthenticated) {
    return { name: 'perfil' }
  }
})
