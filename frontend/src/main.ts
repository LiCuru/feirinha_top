import { createApp } from "vue";
import "./style.css";
import App from "./App.vue";
import naive from 'naive-ui'
import { createPinia } from 'pinia'
import { router } from './router'
const pinia = createPinia()
const app = createApp(App);

app.use(naive)
app.use(pinia)
app.use(router)

// Global redirect to the consent gate whenever any API call reports that
// the user must accept the latest Termos / Política.
window.addEventListener('app:consent-required', () => {
  if (router.currentRoute.value.name !== 'termos') {
    router.push({ name: 'termos' });
  }
});

app.mount("#app");
