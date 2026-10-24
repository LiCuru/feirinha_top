import { createApp } from "vue";
import "./style.css";
import App from "./App.vue";
import naive from 'naive-ui'
import { createPinia } from 'pinia'
import { router } from './router'
import { initPostHog, capturePageview } from './posthog'
import { setupDevConsole } from './utils/devConsole'
import { installDropdownBackClose } from './utils/dropdownBackClose'
import { guardarIndicacaoDaUrl } from './utils/indicacao'
// Afiliação (2026-10-23): o link de quem vende a Feirinha é `/?v=@slug`. Lê
// ANTES do router, porque o redirect de `/` troca a query e perderia o `v`.
guardarIndicacaoDaUrl(window.location.search)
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
// Nas páginas públicas dos documentos (e no próprio portão) não redireciona:
// quem está logado com aceite pendente precisa poder LER /privacidade e
// /termos-de-uso — e qualquer chamada de fundo (sino, lente) devolve
// CONSENT_REQUIRED enquanto o aceite não acontece.
// Quem publica em /admin/termos vai ao portão logo depois de publicar (o
// DocSection cuida disso), então a página não precisa de isenção aqui.
const ROTAS_SEM_REDIRECIONAMENTO = new Set(['termos', 'privacidade', 'termos-de-uso', 'login', 'conta-em-exclusao']);
window.addEventListener('app:consent-required', () => {
  if (!ROTAS_SEM_REDIRECIONAMENTO.has(String(router.currentRoute.value.name))) {
    router.push({ name: 'termos' });
  }
});
// Conta com pedido de exclusão pendente (D57): a API recusa tudo fora da
// lista de conta; o app leva à tela que mostra a data e permite cancelar.
window.addEventListener('app:exclusao-pendente', () => {
  if (!ROTAS_SEM_REDIRECIONAMENTO.has(String(router.currentRoute.value.name))) {
    router.push({ name: 'conta-em-exclusao' });
  }
});

// Botão Voltar do celular fecha o dropdown aberto (select, date picker,
// menu) em vez de sair da tela ou fechar o modal de baixo. Antes do mount,
// para que este tratador de popstate rode antes dos dos modais.
installDropdownBackClose()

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
