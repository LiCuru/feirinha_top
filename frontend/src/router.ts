import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import ResetPassword from './views/ResetPassword.vue'

const routes: RouteRecordRaw[] = [
  { path: '/reset-password', name: 'reset-password', component: ResetPassword }
]

export const router = createRouter({
  history: createWebHistory(),
  routes
})
