import { ref, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { topoPilhaBackClose } from './backButtonClose'

/**
 * Chegada vinda de OUTRA feirinha (D116, 2026-12-06).
 *
 * O cartão "De outra feirinha" abre a página do anúncio (ou da produção) da
 * feirinha de origem numa aba nova. Quem chega assim não tem para onde
 * voltar: a aba não tem histórico. Esta página então oferece o caminho para
 * o feed DESTA feirinha, por dois lados:
 *
 *   · um botão "Voltar" no topo esquerdo (VoltarParaOFeed.vue);
 *   · o Voltar do navegador/aparelho, que passa a levar ao feed em vez de
 *     não fazer nada ou fechar a aba.
 *
 * A chegada é reconhecida pela marca `?de=feirinha` no link (quem a põe é o
 * servidor da feirinha que mostrou o cartão: MARCA_DE_CHEGADA). A marca sai
 * do endereço logo na entrada, para não ir junto se a pessoa compartilhar a
 * página, e fica lembrada só nesta aba (sessionStorage), enquanto a pessoa
 * não for ao feed.
 *
 * O Voltar chega por dois caminhos, os mesmos de voltarAoTopoDoFeed.ts:
 * marcador no histórico (navegadores de computador, Firefox) e CloseWatcher
 * (Chrome no Android, que entrega o Voltar do aparelho antes de mexer no
 * histórico). Limite conhecido do Chrome: sem nenhum toque na página, ele
 * pula entradas de histórico criadas pela própria página. O botão não
 * depende disso.
 */
const CHAVE = 'feirinha:chegou-de-outra'
const MARCA = 'feirinha'

interface Observador { onclose: (() => void) | null; destroy(): void }
type ObservadorCtor = new () => Observador

function lembrada(): boolean {
  try { return sessionStorage.getItem(CHAVE) === '1' } catch { return false }
}
function lembrar(sim: boolean): void {
  try { if (sim) sessionStorage.setItem(CHAVE, '1'); else sessionStorage.removeItem(CHAVE) } catch { /* sem storage: vale só nesta página */ }
}

export function useChegadaDeOutraFeirinha() {
  const route = useRoute()
  const router = useRouter()
  const chegou = ref(route.query.de === MARCA || lembrada())
  let observador: Observador | null = null
  let indo = false

  /** O feed desta feirinha: `/` leva ao Mercado (logado) ou à vitrine (deslogado). */
  async function irAoFeed(): Promise<void> {
    if (indo) return
    indo = true
    chegou.value = false
    lembrar(false)
    desarmar()
    await router.replace('/')
  }

  const marcadorNoTopo = () => history.state?.chegadaDeFora === true
  function onPopState(e: PopStateEvent): void {
    const ev = e as PopStateEvent & { __backCloseHandled?: boolean }
    if (!chegou.value || indo) return
    // O Voltar era de um modal aberto por cima.
    if (ev.__backCloseHandled || topoPilhaBackClose()) return
    if (marcadorNoTopo()) return
    void irAoFeed()
  }
  function armarObservador(): void {
    const Ctor = (window as unknown as { CloseWatcher?: ObservadorCtor }).CloseWatcher
    if (!Ctor || observador) return
    try {
      const o = new Ctor()
      o.onclose = () => {
        observador = null
        if (!chegou.value || indo) return
        if (topoPilhaBackClose()) { history.back(); armarObservador(); return }
        void irAoFeed()
      }
      observador = o
    } catch { observador = null }
  }
  function desarmar(): void {
    window.removeEventListener('popstate', onPopState)
    const o = observador
    observador = null
    if (o) { o.onclose = null; try { o.destroy() } catch { /* já destruído */ } }
  }

  onMounted(async () => {
    if (!chegou.value) return
    lembrar(true)
    // Tira a marca do endereço (mantendo o resto), antes de pôr o marcador.
    if (route.query.de === MARCA) {
      const { de: _de, ...resto } = route.query
      await router.replace({ path: route.path, query: resto, hash: route.hash })
    }
    if (!marcadorNoTopo()) history.pushState({ ...history.state, chegadaDeFora: true }, '')
    window.addEventListener('popstate', onPopState)
    armarObservador()
  })
  onBeforeUnmount(desarmar)

  return { chegou, irAoFeed }
}
