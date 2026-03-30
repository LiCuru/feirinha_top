import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import ResetPassword from './views/ResetPassword.vue'
import TwoFactorRecovery from './views/TwoFactorRecovery.vue'

const routes: RouteRecordRaw[] = [
  { path: '/reset-password', name: 'reset-password', component: ResetPassword },
  { path: '/2fa-recovery', name: '2fa-recovery', component: TwoFactorRecovery },
]

export const router = createRouter({
  history: createWebHistory(),
  routes
})
