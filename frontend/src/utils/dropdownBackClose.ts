/**
 * Botão Voltar do celular fecha o dropdown aberto (2026-10-20).
 *
 * Os modais já fazem isso um a um pelo `useBackButtonClose` (cada modal tem
 * um ref `show`). Os dropdowns do Naive UI — `n-select`, `n-auto-complete`,
 * `n-dropdown`, `n-date-picker`, `n-time-picker` — não têm um ref nosso para
 * observar: o menu nasce teleportado no `<body>` quando abre e some quando
 * fecha. Então o app observa o `<body>` (MutationObserver): quando um menu
 * desses aparece, empurra uma entrada de histórico sem URL (marcador); o Back
 * seguinte consome o marcador e, em vez de sair da tela ou fechar o modal de
 * baixo, fecha o menu.
 *
 * Como fecha: despacha um `keydown` Escape no próprio menu. O Naive UI trata
 * Escape no select, no date/time picker (fechando o menu e marcando o evento
 * como "consumido" — `markEventEffectPerformed`) e no dropdown (atalho global);
 * o `n-modal` ignora um Escape já consumido, então o modal de baixo fica.
 * Se o menu ainda estiver na tela depois disso (ex.: auto-complete, que só
 * fecha no blur), tira o foco do campo e simula um clique fora.
 *
 * Coordenação com os outros tratadores de popstate (useBackButtonClose,
 * useVoltarPara, abas do Mercado, cadeia de modais de MinhasPlantas): este
 * registra primeiro (main.ts, antes do mount) e marca o evento com
 * `__backCloseHandled`, que todos respeitam — um Back, uma camada.
 *
 * Custo conhecido, o mesmo dos modais: fechar o menu escolhendo uma opção
 * deixa o marcador parado no histórico; um Back a mais depois, invisível
 * porque a URL não muda. Fechar o menu com o Back consome o marcador direito.
 */

// Caminho interno do Naive UI (não exportado no índice): o mesmo marcador que
// o select usa para o modal não fechar junto no Escape.
import { markEventEffectPerformed } from 'naive-ui/es/_utils/event/index.mjs'

/** Raízes dos menus teleportados do Naive UI que o Back deve fechar. */
export const SELETOR_DROPDOWNS = '.n-base-select-menu, .n-dropdown-menu, .n-date-panel, .n-time-picker-panel'

const abertos = new Set<Element>()
let instalado = false
let observer: MutationObserver | null = null

/**
 * O menu fechado NÃO sai do DOM: o Naive UI o esconde com `display: none`
 * (v-show) e reaproveita na próxima abertura. "Aberto", portanto, é estar no
 * documento e sem `display: none` em si ou num ancestral.
 */
function visivel(el: Element): boolean {
    if (!el.isConnected) return false
    for (let n: Element | null = el; n && n !== document.body; n = n.parentElement) {
        if ((n as HTMLElement).style?.display === 'none') return false
    }
    return getComputedStyle(el).display !== 'none'
}

/** Relê o documento: menus que apareceram ganham marcador; os que sumiram saem da lista. */
function sincronizar(): void {
    const agora = new Set<Element>()
    for (const el of Array.from(document.querySelectorAll(SELETOR_DROPDOWNS))) if (visivel(el)) agora.add(el)
    for (const el of abertos) if (!agora.has(el)) abertos.delete(el)
    for (const el of agora) {
        if (abertos.has(el)) continue
        abertos.add(el)
        // Marcador sem URL (o vue-router não vê). Espalha o estado atual para
        // não apagar chaves dos outros tratadores (popoverOpen, mercadoTab…).
        // Se o topo já é um marcador de dropdown (parado de um menu fechado
        // por escolha), ele serve — o Back vai consumi-lo do mesmo jeito.
        if (!history.state?.dropdownOpen) history.pushState({ ...history.state, dropdownOpen: true }, '')
    }
}

/**
 * Escape já "consumido" na origem: o `n-modal`/`n-drawer` ignoram um Esc que
 * outro componente marcou (`eventEffectNotPerformed`). Select, date e time
 * picker marcam sozinhos; o `n-dropdown` não — e o Escape dele precisa subir
 * até o documento, onde ele ouve o teclado, passando pelo modal de baixo.
 */
const escape = (bubbles: boolean) => {
    const e = new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles, cancelable: true })
    markEventEffectPerformed(e)
    return e
}

/**
 * Fecha um menu. Select e time picker tratam Escape na raiz do próprio menu;
 * o date picker só no gatilho (`.n-date-picker`), então o Escape vai a todos os
 * gatilhos — os fechados ignoram. Sem `bubbles`, para o Escape não subir até
 * o `n-modal` (que fecharia no Esc). O `n-dropdown` é a exceção: ouve o
 * teclado no documento, então ali o Escape precisa subir. Se o menu
 * sobreviver, blur + clique fora.
 */
export function fecharDropdown(el: Element): void {
    if (el.matches('.n-dropdown-menu')) el.dispatchEvent(escape(true))
    else el.dispatchEvent(escape(false))
    if (el.matches('.n-date-panel')) for (const t of Array.from(document.querySelectorAll('.n-date-picker'))) t.dispatchEvent(escape(false))
    if (el.matches('.n-time-picker-panel')) for (const t of Array.from(document.querySelectorAll('.n-time-picker'))) t.dispatchEvent(escape(false))
    setTimeout(() => {
        if (!visivel(el)) return
        const ativo = document.activeElement
        if (ativo instanceof HTMLElement) ativo.blur()
        document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }))
        document.body.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
    }, 0)
}

function onPopState(e: PopStateEvent): void {
    sincronizar()
    if (!abertos.size) return
    const ev = e as PopStateEvent & { __backCloseHandled?: boolean }
    if (ev.__backCloseHandled) return
    ev.__backCloseHandled = true
    // O último que abriu é o de cima (um date-picker pode ter um select dentro).
    const el = Array.from(abertos).pop()!
    abertos.delete(el)
    fecharDropdown(el)
}

/** Há algum dropdown aberto sendo observado? (para quem quiser ceder o Back) */
export function dropdownAberto(): boolean {
    sincronizar()
    return abertos.size > 0
}

/** Instala uma vez, antes do mount do app. Idempotente. */
export function installDropdownBackClose(root: HTMLElement = document.body): void {
    if (instalado) return
    instalado = true
    // childList: o menu nasce teleportado no body; attributes/style: depois
    // disso ele só alterna display none/'' ao fechar e reabrir.
    observer = new MutationObserver(() => sincronizar())
    observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['style'] })
    window.addEventListener('popstate', onPopState)
}

/** Só para testes: desfaz a instalação e esquece os menus. */
export function __resetDropdownBackClose(): void {
    observer?.disconnect()
    observer = null
    window.removeEventListener('popstate', onPopState)
    abertos.clear()
    instalado = false
}
