import { onMounted, onBeforeUnmount } from 'vue'
import { useRouter, type RouteLocationRaw } from 'vue-router'
import { topoPilhaBackClose } from './backButtonClose'

/**
 * Faz o Back do celular (e o "← Voltar") de uma tela levar SEMPRE a um
 * destino fixo — ex.: as ferramentas do ZARC voltam ao hub /zarc, que é a tela
 * que escolhe entre "Risco ZARC X tempo" e "Risco ZARC das espécies".
 *
 * Como: ao montar, empurra uma entrada de histórico sem URL (marcador). O
 * primeiro Back consome o marcador e dispara popstate; se nenhum overlay da
 * pilha do useBackButtonClose estava aberto (dropdown, modal — esses fecham
 * primeiro, um por Back), a tela é SUBSTITUÍDA pelo destino (`replace`, para
 * não deixar a tela entre o destino e o que veio antes dela).
 *
 * Custo conhecido, o mesmo do useBackButtonClose: sair da tela por outro
 * caminho (aba do menu) deixa o marcador parado no histórico — um Back a mais
 * depois, invisível porque a URL não muda.
 */
export function useVoltarPara(destino: RouteLocationRaw): void {
    const router = useRouter()

    function onPopState(e: PopStateEvent): void {
        const ev = e as PopStateEvent & { __backCloseHandled?: boolean }
        // Um overlay (dropdown/modal) consumiu este Back — a tela fica.
        if (ev.__backCloseHandled || topoPilhaBackClose()) return
        // Só reage ao Back que consome o NOSSO marcador: o estado que ficou
        // (o da entrada da própria tela) não tem mais `voltarPara`.
        if (history.state?.voltarPara) return
        void router.replace(destino)
    }

    onMounted(() => {
        history.pushState({ ...history.state, voltarPara: true }, '')
        window.addEventListener('popstate', onPopState)
    })
    onBeforeUnmount(() => {
        window.removeEventListener('popstate', onPopState)
    })
}
