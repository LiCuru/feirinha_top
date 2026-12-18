import { createRouter, createWebHistory, type RouteLocationRaw, type RouteRecordRaw } from 'vue-router'
import { useAuthStore } from './stores/AuthStore'
import { api } from './utils/api'
import { anteciparLeituras, LEITURAS_DE_ABERTURA } from './utils/leituraGuardada'
import { grupoContexto, setGrupoContexto } from './stores/GrupoContexto'
import { aplicarLente, destinoNaConsulta } from './utils/lente'
import { preCarregarAbas, carregadoresDeAdministracao } from './utils/preCarregarAbas'
import { instalarVigiaDeVersao } from './utils/paginaVelha'
import { carregarRecursos, destinoComRecursoDesligado, rotaDependeDeRecurso } from './utils/recursos'

// All route components are lazy-loaded: each `() => import('./views/X.vue')`
// becomes its own chunk that Vite fetches only when the route is first visited,
// keeping the initial bundle small. Components shared by multiple routes (e.g.
// AtualizarPerfil for /perfil + /grupos, MinhasPlantas for /plantas +
// /zarc) reuse the same dynamic import, so Vite emits one shared
// chunk for them rather than duplicating.

declare module 'vue-router' {
  interface RouteMeta {
    requiresAuth?: boolean
    requiresAdmin?: boolean
    requiresLegal?: boolean
    requiresModeration?: boolean
    requiresMensalidades?: boolean
    requiresGuest?: boolean
    /** Página de um grupo específico (/grupos/:grupoId…): quem não participa
     *  de NENHUM grupo é redirecionado ao espaço pessoal (perfil). */
    grupoScoped?: boolean
  }
}

// A vitrine (Mercado, "comprar → produtos") é `{ name: 'mercado', query: {
// aba: 'produtos' } }`: `aba=produtos` também passa por cima da aba que o
// Mercado lembra da última visita. É o destino dos toques que pedem a vitrine
// de propósito (a aba Feirinha, a troca de lente, em TopMenu.vue).

// Onde o APLICATIVO abre (toque no ícone, endereço raiz, depois do login) —
// 2026-12-07. `aba=inicio` deixa o Mercado decidir: quem tem anúncio na
// prateleira ou venda esperando ação abre em Minhas/Nossas vendas; os demais,
// na vitrine. Os toques que pedem a vitrine de propósito (a aba
// Feirinha, a troca de lente) continuam usando `aba=produtos`.
export const INICIO: RouteLocationRaw = { name: 'mercado', query: { aba: 'inicio' } }

/**
 * Destino pós-login seguro: só caminho interno absoluto. Um `?redirect=`
 * forjado não pode mandar a pessoa para fora do app. Login.vue, a guarda de
 * /login e a tela de Termos usam a mesma regra, então o destino sobrevive aos
 * três caminhos que antes o descartavam.
 */
export function redirectSeguro(v: unknown): string | null {
  return typeof v === 'string' && v.startsWith('/') && !v.startsWith('//') ? v : null
}

const routes: RouteRecordRaw[] = [
  { path: '/', redirect: INICIO },
  { path: '/login',           name: 'login',           component: () => import('./views/Login.vue'),            meta: { requiresGuest: true } },
  // Públicas (sem login): política e termos — LGPD + tela de consentimento do Google.
  { path: '/privacidade',     name: 'privacidade',     component: () => import('./views/Privacidade.vue') },
  { path: '/termos-de-uso',   name: 'termos-de-uso',   component: () => import('./views/Privacidade.vue') },
  // Volta do OAuth do Melhor Envio (2026-11-29): entrega code+state ao servidor.
  { path: '/melhor-envio/retorno', name: 'melhor-envio-retorno', component: () => import('./views/MelhorEnvioRetorno.vue'), meta: { requiresAuth: true } },
  // Pública (2026-11-30): o link da corrida enviado ao grupo de motoboys.
  // Abrir é livre; pedir a corrida exige conta com identidade aprovada (D125).
  { path: '/corrida/:ref', name: 'corrida', component: () => import('./views/Corrida.vue') },
  // Pública (2026-12-11, D125): cadastro de entregador. Quem vende envia o link aos motoboys dela.
  { path: '/entregador', name: 'entregador', component: () => import('./views/Entregador.vue') },
  { path: '/perfil',          name: 'perfil',          component: () => import('./views/AtualizarPerfil.vue'),   meta: { requiresAuth: true } },
  // "Meu perfil" (2026-10-22): a vitrine da própria pessoa como o comprador a
  // vê, sub-aba da aba Perfil (hospedada por AtualizarPerfil, que embute
  // UserProfile). /perfil continua sendo Configurações (editar).
  { path: '/meu-perfil',      name: 'meu-perfil',      component: () => import('./views/AtualizarPerfil.vue'),   meta: { requiresAuth: true } },
  // `grupos` is now a sub-tab inside AtualizarPerfil. Same host component
  // serves both routes; AtualizarPerfil inspects `route.name` to pick the
  // sub-view. Preserving the URL (`/grupos`) keeps any external links and
  // the swipe-between-tabs behavior intact.
  { path: '/grupos',          name: 'grupos',          component: () => import('./views/AtualizarPerfil.vue'),   meta: { requiresAuth: true } },
  { path: '/grupos/:grupoId', name: 'atualizar-grupo', component: () => import('./views/AtualizarGrupo.vue'),    meta: { requiresAuth: true, grupoScoped: true } },
  // The grupo's profile ("Nosso perfil") — same host component as the settings
  // view; AtualizarGrupo switches on `route.name` (mirrors how MinhasPlantas
  // hosts gastos/zarc).
  { path: '/grupos/:grupoId/perfil', name: 'grupo-perfil', component: () => import('./views/AtualizarGrupo.vue'), meta: { requiresAuth: true, grupoScoped: true } },
  { path: '/plantas',           name: 'plantas',           component: () => import('./views/MinhasPlantas.vue'),    meta: { requiresAuth: true } },
  // Finanças (gastos/ganhos report) — sub-tab hosted inside MinhasPlantas,
  // second in its strip, immediately right of Minhas plantas itself.
  { path: '/gastos',            name: 'gastos',            component: () => import('./views/MinhasPlantas.vue'),    meta: { requiresAuth: true } },
  // Minhas finanças SOB A LENTE DE GRUPO — a parte do membro (quinhão e
  // entregas) como sub-aba própria, à direita de Finanças do grupo (até
  // 2026-10-13 era uma alternância no menu inferior). Fora da lente,
  // MinhasPlantas devolve para /gastos, que já é "Minhas finanças".
  { path: '/minhas-financas',   name: 'minhas-financas',   component: () => import('./views/MinhasPlantas.vue'),    meta: { requiresAuth: true } },
  // Repasses do grupo — its own sub-tab hosted inside MinhasPlantas, immediately
  // right of Finanças (was rendered inside the Finanças tab until 2026-08-10).
  { path: '/repasses',          name: 'repasses',          component: () => import('./views/MinhasPlantas.vue'),    meta: { requiresAuth: true } },
  // ZARC hub — planning sub-tab hosted inside MinhasPlantas; links out to the
  // two ZARC tools (o-que-plantar / risco-zarc-especie) below.
  { path: '/zarc',              name: 'zarc',              component: () => import('./views/MinhasPlantas.vue'),    meta: { requiresAuth: true } },
  { path: '/mercado',           name: 'mercado',           component: () => import('./views/Mercado.vue'),          meta: { requiresAuth: true } },
  // Share target (PWA): o app do banco compartilha o comprovante para cá —
  // ver public/manifest.webmanifest (share_target) e public/sw.js.
  { path: '/comprovante-compartilhado', name: 'comprovante-compartilhado', component: () => import('./views/ComprovanteCompartilhado.vue'), meta: { requiresAuth: true } },
  // Pública: deslogado, mostra o card com "Entrar para comprar" (o link
  // compartilhado de um anúncio cai aqui); logado, o card completo.
  { path: '/produto/:id',       name: 'produto',           component: () => import('./views/ProdutoDetalhe.vue') },
  { path: '/o-que-plantar',     name: 'o-que-plantar',     component: () => import('./views/OQuePlantar.vue'),      meta: { requiresAuth: true } },
  { path: '/risco-zarc-especie', name: 'risco-zarc-especie', component: () => import('./views/RiscoZarcEspecie.vue'), meta: { requiresAuth: true } },
  // Públicas: proveniência linkada em anúncios (visibility public). Deslogado,
  // as views buscam os endpoints públicos e o backend só abre o degrau
  // public — privado segue exigindo login.
  { path: '/atividades/:atividadeId', name: 'atividade-detail', component: () => import('./views/AtividadeDetail.vue') },
  // Links antigos (plantio / colheita / processamento viraram `atividade`; os
  // IDs foram preservados na migração) — redirecionam para a rota nova.
  { path: '/plantios/:id',       redirect: (to) => ({ name: 'atividade-detail', params: { atividadeId: to.params.id } }) },
  { path: '/colheitas/:id',      redirect: (to) => ({ name: 'atividade-detail', params: { atividadeId: to.params.id } }) },
  { path: '/processamentos/:id', redirect: (to) => ({ name: 'atividade-detail', params: { atividadeId: to.params.id } }) },
  // Public: a seller storefront is viewable logged-out when its owner set it
  // public (the page itself enforces the private/public gate). Logged-in users
  // see the full experience.
  { path: '/u/:slug',                name: 'user-profile',    component: () => import('./views/UserProfile.vue') },
  // Public: a grupo's storefront, the counterpart of /u/:slug. No auth guard —
  // product cards credit the grupo that listed them, and those cards are
  // visible logged-out on a seller's storefront, so the link has to resolve for
  // everyone. Serves only the public subset (GrupoService.getPublicBySlug).
  { path: '/g/:slug',                name: 'grupo-publico',   component: () => import('./views/GrupoPublico.vue') },
  { path: '/seguranca',       name: 'seguranca',       component: () => import('./views/SecurityDashboard.vue'), meta: { requiresAuth: true, requiresAdmin: true } },
  { path: '/moderacao',       name: 'moderacao',       component: () => import('./views/Moderacao.vue'),        meta: { requiresAuth: true, requiresModeration: true } },
  // Operadora das mensalidades (2026-11-23): aba de administração própria, fora das Finanças do grupo da plataforma.
  { path: '/mensalidades',    name: 'mensalidades',    component: () => import('./views/Mensalidades.vue'),     meta: { requiresAuth: true, requiresMensalidades: true } },
  { path: '/reset-password',  name: 'reset-password',  component: () => import('./views/ResetPassword.vue') },
  { path: '/2fa-recovery',    name: '2fa-recovery',    component: () => import('./views/TwoFactorRecovery.vue') },
  { path: '/verify-email',    name: 'verify-email',    component: () => import('./views/VerifyEmail.vue') },
  // D53: "parar de receber" do rodapé dos e-mails de aviso (token assinado; sem login).
  { path: '/avisos/descadastrar', name: 'avisos-descadastrar', component: () => import('./views/DescadastrarAvisos.vue') },
  // Ajuda estática: nota fiscal (link "o que é isso?" do cadastro fiscal).
  { path: '/ajuda/nota-fiscal', name: 'ajuda-nota-fiscal', component: () => import('./views/AjudaNotaFiscal.vue'), meta: { requiresAuth: true } },
  { path: '/termos',          name: 'termos',          component: () => import('./views/TermosEPolitica.vue'), meta: { requiresAuth: true } },
  // Conta com exclusão pedida: tela única (cancelar ou sair) — D57.
  { path: '/conta-em-exclusao', name: 'conta-em-exclusao', component: () => import('./views/ContaEmExclusao.vue'), meta: { requiresAuth: true } },
  { path: '/admin/termos',    name: 'admin-termos',    component: () => import('./views/AdminTermos.vue'),     meta: { requiresAuth: true, requiresLegal: true } },
  // Qualquer caminho desconhecido: página "não encontrada" em vez de tela vazia.
  { path: '/:pathMatch(.*)*', name: 'nao-encontrado', component: () => import('./views/NaoEncontrado.vue') },
]

export const router = createRouter({
  history: createWebHistory(),
  routes,
})

// Página velha (2026-11-28): aba que abria vazia porque o pedaço dela era de
// outra versão do código. Registrado ANTES do guarda de sessão, para a recarga
// não esperar chamada de API nenhuma. Ver utils/paginaVelha.ts.
instalarVigiaDeVersao(router)

let authInitialized = false

router.beforeEach(async (to) => {
  const authStore = useAuthStore()

  if (!authInitialized) {
    // Só marca como resolvido quando o servidor respondeu; falha de rede
    // (API reiniciando, sinal fraco) deixa a próxima navegação tentar de novo
    // em vez de cravar "deslogado".
    authInitialized = await authStore.checkAuth()
  }

  // Motoboy e risco ZARC podem estar desligados neste servidor (2026-12-12,
  // utils/recursos.ts): as rotas nem existem lá, então a página não abre aqui.
  // Só pergunta ao servidor quando o destino é uma dessas páginas.
  if (rotaDependeDeRecurso(to.name)) {
    await carregarRecursos()
    const desvio = destinoComRecursoDesligado(to.name)
    if (desvio === 'inicio') return INICIO
    if (desvio === 'plantas') return { name: 'plantas' }
  }

  if (to.meta.requiresAuth && !authStore.isAuthenticated) {
    // Chegou pela raiz (`/` → INICIO): não há destino "específico" a
    // preservar, e um ?redirect= faria o login abrir na aba Entrar. Sem ele, a
    // tela de entrada abre na aba Feirinha Top (seu padrão) e goAfterLogin já
    // manda para a vitrine de qualquer jeito.
    const ehHome = to.name === 'mercado' && (to.query.aba === 'produtos' || to.query.aba === 'inicio') && Object.keys(to.query).length === 1
    if (ehHome) return { name: 'login' }
    // Preserve where they were headed so the login flow can return them there
    // (e.g. a /produto/:id link opened while logged out).
    return { name: 'login', query: { redirect: to.fullPath } }
  }
  // `?lente=eu|<grupoId>` vem do push e do sino: troca o contexto ANTES de a
  // tela montar (cada view busca pela lente no onMounted) e some da URL, para
  // um F5 ou um link copiado não ficarem forçando a lente para sempre.
  if (typeof to.query.lente === 'string' && authStore.isAuthenticated) {
    await aplicarLente(to.query.lente)
    const { lente: _lente, ...query } = to.query
    return { path: to.path, query, hash: to.hash, replace: true }
  }
  // Administração é pessoal (2026-10-25): sob a lente de um grupo nenhuma
  // tela de administração abre, mesmo com o grant — o servidor recusa as
  // chamadas na mesma condição (middleware/adminAuth.ts).
  const sobLente = !!grupoContexto.value
  if (to.meta.requiresAdmin && (sobLente || !authStore.isAdmin)) {
    return { name: 'perfil' }
  }
  if (to.meta.requiresLegal && (sobLente || !authStore.hasLegalAccess)) {
    return { name: 'perfil' }
  }
  if (to.meta.requiresModeration && (sobLente || !authStore.hasModerationAccess)) {
    return { name: 'perfil' }
  }
  if (to.meta.requiresMensalidades && (sobLente || !authStore.hasMensalidadesAccess)) {
    return { name: 'perfil' }
  }
  // D79: lente de consulta — só Finanças, nem por link (utils/lente.ts).
  const naConsulta = destinoNaConsulta(grupoContexto.value, to)
  if (naConsulta && authStore.isAuthenticated) return naConsulta
  // Link de grupo aberto por quem não participa de NENHUM grupo (ex.: link
  // colado no WhatsApp): em vez de uma tela de grupo vazia/quebrada, cai no
  // espaço pessoal equivalente. Também limpa um contexto de grupo órfão que
  // tenha ficado no localStorage (ex.: saiu do grupo por outro aparelho).
  // Lente já neste grupo: o TopMenu validou o contexto ao montar (self-heal),
  // não precisa consultar a API a cada troca de sub-aba (2026-10-31: no
  // celular essa espera deixava a tela anterior à mostra por segundos).
  if (to.meta.grupoScoped && authStore.isAuthenticated && grupoContexto.value?.id !== String(to.params.grupoId ?? '')) {
    try {
      const r = await api.get('/auth/grupos')
      const grupos = r.ok ? await r.json() : null
      if (Array.isArray(grupos) && grupos.length === 0) {
        setGrupoContexto(null)
        return { name: 'perfil' }
      }
    } catch { /* rede indisponível — deixa a view lidar com o erro da API */ }
  }
  if (to.meta.requiresGuest && authStore.isAuthenticated) {
    // Já logada e pedindo /login. Se veio com destino ("Entrar para comprar"
    // numa vitrine quando a sessão já existia neste navegador — caso comum no
    // navegador do Instagram, que guarda o cookie entre aberturas — ou quando
    // a primeira checagem de sessão falhou por rede e a segunda passou), vai
    // ao destino; senão, a mesma home de um login novo.
    return redirectSeguro(to.query.redirect) ?? INICIO
  }

  // Conta com pedido de exclusão pendente: só a tela de cancelar/sair.
  if (to.meta.requiresAuth && authStore.isAuthenticated && authStore.exclusaoPendente && to.name !== 'conta-em-exclusao') {
    return { name: 'conta-em-exclusao' }
  }

  // Force the consent gate when authenticated user owes a sign-off.
  if (
    to.meta.requiresAuth &&
    authStore.isAuthenticated &&
    authStore.consentStatus?.consentRequired &&
    to.name !== 'termos'
  ) {
    // Leva o destino junto: depois de aceitar, a tela de Termos volta a ele.
    return { name: 'termos', query: { redirect: to.fullPath } }
  }
})

// Pré-carga das abas do menu (2026-11-27): com a pessoa logada e a primeira
// tela aberta, baixa em segundo plano o código das outras abas, para a
// primeira troca de aba não esperar o download. Os import() são os mesmos das
// rotas acima, então reaproveitam o mesmo pedaço (nada é baixado duas vezes).
// 2026-12-13: as abas de administração entram na fila, depois das principais,
// só para a conta que as tem no menu. Antes ficavam de fora e abriam devagar.
/**
 * Dados de abertura de uma aba de administração, em segundo plano. Só com a
 * conta logada e fora da lente de grupo (sob a lente essas abas nem abrem).
 * Falha é ignorada: a aba busca normalmente quando for aberta.
 */
async function preCarregarDados(buscar: () => Promise<unknown>): Promise<void> {
  if (!useAuthStore().isAuthenticated || grupoContexto.value) return
  try { await buscar() } catch { /* a aba carrega quando for aberta */ }
}

router.afterEach((to) => {
  const authStore = useAuthStore()
  if (!to.meta.requiresAuth || !authStore.isAuthenticated) return
  preCarregarAbas([
    () => import('./views/Mercado.vue'),
    () => import('./views/AtualizarPerfil.vue'),
    () => import('./views/MinhasPlantas.vue'),
    () => import('./views/AtualizarGrupo.vue'),
    ...carregadoresDeAdministracao(
      { termos: authStore.hasLegalAccess, seguranca: authStore.isAdmin, moderacao: authStore.hasModerationAccess, mensalidades: authStore.hasMensalidadesAccess },
      {
        // 2026-12-18: além do código, cada aba de administração já busca os
        // dados de abertura (utils/leituraGuardada.ts), para abrir preenchida.
        termos: () => import('./views/AdminTermos.vue').then(() => preCarregarDados(() => anteciparLeituras([...LEITURAS_DE_ABERTURA.termos]))),
        seguranca: () => import('./views/SecurityDashboard.vue').then(() => preCarregarDados(async () => {
          const { useSecurityDashboardStore } = await import('./stores/SecurityDashboardStore')
          await useSecurityDashboardStore().preCarregar()
        })),
        moderacao: () => import('./views/Moderacao.vue').then(() => preCarregarDados(() => anteciparLeituras(Object.values(LEITURAS_DE_ABERTURA.moderacao).flat()))),
        mensalidades: () => import('./views/Mensalidades.vue').then(() => preCarregarDados(() => anteciparLeituras([...LEITURAS_DE_ABERTURA.mensalidades]))),
      },
    ),
  ])
})
