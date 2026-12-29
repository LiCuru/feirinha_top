import { createApp, h } from "vue";
import { createDiscreteApi, darkTheme } from 'naive-ui'
import { KeyOutline, ShieldCheckmarkOutline } from '@vicons/ionicons5'
import AvisoSemSenha from './components/AvisoSemSenha.vue'
import AvisoDoisFatoresLigado from './components/AvisoDoisFatoresLigado.vue'
import { setGrupoContexto } from './stores/GrupoContexto'
import "./style.css";
import App from "./App.vue";
import naive from 'naive-ui'
import { createPinia } from 'pinia'
import { router } from './router'
import { initPostHog, capturePageview } from './posthog'
import { setupDevConsole } from './utils/devConsole'
import { installDropdownBackClose } from './utils/dropdownBackClose'
import { instalarEnterDaEtiqueta } from './utils/etiquetaEnter'
import { NOME_DA_FEIRINHA } from './utils/nomeDaFeirinha'
import { irParaSecaoAoChegar } from './utils/secoesPerfil'
import { abrirAvisoDoisFatores } from './utils/avisoDoisFatoresLigado'

document.title = NOME_DA_FEIRINHA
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

// D165: o servidor recusou uma alteração porque a conta não tem a verificação
// em duas etapas. Uma janela só explica o que fazer, venha o pedido de onde
// vier (perfil ou grupo); enquanto ela está aberta, outra não empilha.
let avisoDoisFatoresAberto = false;
window.addEventListener('app:dois-fatores-exigido', (e) => {
  if (avisoDoisFatoresAberto) return;
  avisoDoisFatoresAberto = true;
  const texto = typeof (e as CustomEvent).detail === 'string' && (e as CustomEvent).detail
    ? (e as CustomEvent).detail as string
    : 'Para alterar uma informação já preenchida, ative antes a verificação em duas etapas (2FA) na sua conta.';
  const { dialog } = createDiscreteApi(['dialog']);
  dialog.warning({
    title: 'Ative a verificação em duas etapas',
    content: texto,
    positiveText: 'Entendi',
    onAfterLeave: () => { avisoDoisFatoresAberto = false; },
  });
});

// D166: a ação exige senha e a conta entrou pelo Google sem cadastrar uma.
// A janela explica e leva a Configurações do perfil → Senha (fora da lente do
// grupo, que não tem essa tela).
let avisoSemSenhaAberto = false;
window.addEventListener('app:senha-nao-cadastrada', (e) => {
  if (avisoSemSenhaAberto) return;
  avisoSemSenhaAberto = true;
  const texto = (e as CustomEvent).detail;
  const { dialog } = createDiscreteApi(['dialog'], { configProviderProps: { theme: darkTheme } });
  dialog.warning({
    title: 'Crie sua senha',
    icon: () => h(KeyOutline, { 'aria-hidden': 'true' }),
    content: () => h(AvisoSemSenha, { mensagem: typeof texto === 'string' ? texto : '' }),
    positiveText: 'Cadastrar senha',
    negativeText: 'Agora não',
    negativeButtonProps: { ghost: false, secondary: true },
    onPositiveClick: () => {
      setGrupoContexto(null);
      // Rola também quando a pessoa já estava em #senha (aí a rota não muda).
      void router.push({ name: 'perfil', hash: '#senha' }).then(() => irParaSecaoAoChegar('senha'));
    },
    onAfterLeave: () => { avisoSemSenhaAberto = false; },
  });
});

// D166: o pedido para vender (ou a criação do grupo) ligou a verificação em
// duas etapas da conta. A pessoa fica sabendo na hora, e por quê.
window.addEventListener('app:dois-fatores-ligado', (e) => {
  const grupo = (e as CustomEvent).detail === 'grupo';
  const fechou = abrirAvisoDoisFatores();
  const { dialog } = createDiscreteApi(['dialog'], { configProviderProps: { theme: darkTheme } });
  dialog.success({
    title: 'Sua conta está mais segura',
    titleStyle: { textWrap: 'balance' },
    icon: () => h(ShieldCheckmarkOutline, { 'aria-hidden': 'true' }),
    content: () => h(AvisoDoisFatoresLigado, { grupo }),
    positiveText: 'Entendi',
    // Só some com um toque em "Entendi" ou no X: um toque fora não a fecha.
    maskClosable: false,
    onAfterLeave: fechou,
  });
});

// Botão Voltar do celular fecha o dropdown aberto (select, date picker,
// menu) em vez de sair da tela ou fechar o modal de baixo. Antes do mount,
// para que este tratador de popstate rode antes dos dos modais.
installDropdownBackClose()

instalarEnterDaEtiqueta()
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
