import { onMounted, onBeforeUnmount } from 'vue'
import { topoPilhaBackClose } from './backButtonClose'

/**
 * Feed da Feirinha Top (2026-11-19): com o feed rolado para baixo, o Voltar do
 * celular SOBE ao topo — onde ficam a busca, os filtros e as etiquetas — em
 * vez de sair da tela. Já no topo, o Voltar faz o de sempre.
 *
 * O Voltar chega à página por dois caminhos diferentes, conforme o navegador,
 * e os DOIS ficam ligados ao mesmo tempo (cada um sozinho já falhou em teste):
 *
 * 1. Marcador no histórico (pushState, como os modais em useBackButtonClose):
 *    é por onde passa o Voltar da barra do navegador (Firefox, Opera, Chrome no
 *    computador). Limite conhecido nos navegadores da família do Chrome: o
 *    Voltar PULA entradas criadas sem nenhum toque/clique na página desde a
 *    última navegação (proteção contra sites que prendem a pessoa) — e rolar
 *    não conta como toque. Quem já tocou em qualquer coisa não é afetado.
 *
 * 2. CloseWatcher: no Android, o Chrome entrega o Voltar do aparelho a um
 *    "observador de fechar" ANTES de mexer no histórico, e ele pode ser criado
 *    sem toque — cobre justamente o caso que o marcador perde. Onde existe mas
 *    o Voltar não passa por ele (Firefox e Chrome de computador), fica inerte.
 *
 * Quem sobe (por qualquer caminho, ou com o dedo) desliga o outro: tira o
 * marcador do topo do histórico e destrói o observador.
 *
 * Modal aberto por cima tem a vez: o Voltar fecha o modal, não sobe o feed.
 *
 * `ativo`: o feed é o que está na tela agora (o Mercado tem outras abas no
 * mesmo container de rolagem).
 */
const LIMIAR = 250
const TOPO = 40

interface Observador { onclose: (() => void) | null; destroy(): void }
type ObservadorCtor = new () => Observador

function scrollEl(): HTMLElement | null {
    return document.getElementById('app-scroll')
}

export function useVoltarAoTopoDoFeed(ativo: () => boolean): void {
    const Ctor = (window as unknown as { CloseWatcher?: ObservadorCtor }).CloseWatcher
    let rolado = false
    let el: HTMLElement | null = null
    let observador: Observador | null = null

    function subir(): void {
        rolado = false
        // Instantâneo: com `smooth` a subida passaria de novo pelo LIMIAR e
        // rearmaria tudo no meio do caminho.
        el?.scrollTo({ top: 0 })
    }

    // ── CloseWatcher ──────────────────────────────────────────────
    function armarObservador(): void {
        if (!Ctor || observador) return
        try {
            const o = new Ctor()
            o.onclose = () => {
                observador = null
                if (topoPilhaBackClose() || !ativo()) {
                    // O Voltar não era para o feed — há um modal aberto por
                    // cima, ou a pessoa trocou de aba sem rolar. Devolve o
                    // gesto ao histórico (é como os modais fecham e as abas
                    // voltam) e, se o feed segue rolado, continua de guarda.
                    if (!ativo()) rolado = false
                    history.back()
                    if (rolado) armarObservador()
                    return
                }
                if (!rolado) return
                subir()
                // O marcador do outro caminho ficou sem uso: tira do histórico.
                if (marcadorNoTopo()) history.back()
            }
            observador = o
        } catch { observador = null }
    }
    function desarmarObservador(): void {
        const o = observador
        observador = null
        if (o) { o.onclose = null; try { o.destroy() } catch { /* já destruído */ } }
    }

    // ── Marcador no histórico ─────────────────────────────────────
    /** A entrada do topo do histórico é um marcador puro deste recurso. */
    const marcadorNoTopo = () => history.state?.feedRolado === true && !history.state?.popoverOpen

    function onPopState(e: PopStateEvent): void {
        const ev = e as PopStateEvent & { __backCloseHandled?: boolean }
        if (!rolado || !ativo()) return
        // O Voltar era de um modal (já tratado, ou ainda aberto por cima).
        if (ev.__backCloseHandled || topoPilhaBackClose()) return
        // Ainda sobre o marcador (o Voltar consumiu outra entrada invisível).
        if (history.state?.feedRolado === true) return
        subir()
        desarmarObservador()
    }

    function onScroll(): void {
        const y = el?.scrollTop ?? 0
        if (!ativo()) { rolado = false; desarmarObservador(); return }
        if (!rolado && y > LIMIAR) {
            rolado = true
            armarObservador()
            if (history.state?.feedRolado !== true) history.pushState({ ...history.state, feedRolado: true }, '')
        } else if (rolado && y < TOPO) {
            // Subiu com o dedo: o Voltar seguinte volta a ser o de sempre.
            rolado = false
            desarmarObservador()
            if (marcadorNoTopo() && !topoPilhaBackClose()) history.back()
        }
    }

    onMounted(() => {
        el = scrollEl()
        el?.addEventListener('scroll', onScroll, { passive: true })
        window.addEventListener('popstate', onPopState)
    })
    onBeforeUnmount(() => {
        el?.removeEventListener('scroll', onScroll)
        window.removeEventListener('popstate', onPopState)
        desarmarObservador()
    })
}
