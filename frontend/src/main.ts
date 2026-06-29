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

app.mount("#app");

// Dev-only on-screen console (Eruda) for debugging on a phone — opt in via ?debug
void setupDevConsole();
