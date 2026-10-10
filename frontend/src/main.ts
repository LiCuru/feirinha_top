import { createApp } from "vue";
import "./style.css";
import App from "./App.vue";
import naive from 'naive-ui'
import { createPinia } from 'pinia'
import { router } from './router'
import { initPostHog, capturePageview } from './posthog'
import { setupDevConsole } from './utils/devConsole'
const pinia = createPinia()
const app = createApp(App);

app.use(naive)
app.use(pinia)
app.use(router)

initPostHog()
router.afterEach((to) => {
  capturePageview(to.fullPath)
})

// Global redirect to the consent gate whenever any API call reports that
// the user must accept the latest Termos / Política.
window.addEventListener('app:consent-required', () => {
  if (router.currentRoute.value.name !== 'termos') {
    router.push({ name: 'termos' });
  }
});
// Conta com pedido de exclusão pendente (D57): a API recusa tudo fora da
// lista de conta; o app leva à tela que mostra a data e permite cancelar.
window.addEventListener('app:exclusao-pendente', () => {
  if (router.currentRoute.value.name !== 'conta-em-exclusao') {
    router.push({ name: 'conta-em-exclusao' });
  }
});

app.mount("#app");

// PWA: register the (pass-through) service worker on https origins only —
// the tunnel and production. On plain-http dev (localhost / LAN IP) a SW would
// sit between the browser and Vite for zero benefit, and a stale one is a
// classic source of "why is my change not showing" — so dev stays SW-free.
if ('serviceWorker' in navigator && window.location.protocol === 'https:') {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js')
  })
}

// Dev-only on-screen console (Eruda) for debugging on a phone — opt in via ?debug
void setupDevConsole();
