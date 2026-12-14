import { watch, onMounted, onBeforeUnmount, nextTick, type Ref } from 'vue'

/**
 * Make an open/close ref respond to the browser/system back button.
 *
 * When `open` flips to `true`, we push a no-URL history entry so the back
 * gesture has something to consume. The next `popstate` (mobile back button,
 * Android system back, browser back) closes the popover instead of
 * navigating the user off the page. On component unmount with the popover
 * still open we pop our own entry so we don't leak it into the user's
 * history.
 *
 * **Stacking:** modals/popovers can be open on top of each other (e.g. the
 * Vincular modal with a produção-preview modal opened over it). Every instance
 * listens to the same `popstate`, so without coordination a single Back would
 * close *all* of them at once. We keep a module-level stack of currently-open
 * refs (in open order) and only the topmost one reacts to a given Back press —
 * so Back closes the preview and returns you to the modal underneath, one level
 * at a time.
 *
 * Why we don't `history.back()` ourselves on every close: closing by clicking
 * outside or by clicking a deep-link inside the popover may happen *after*
 * vue-router has already pushed a new route on top of our entry. Calling
 * `history.back()` then would unwind the user's navigation. The cost of not
 * cleaning up on every close is one stale history entry per
 * open-then-close-without-back; pressing back consumes it invisibly because
 * the URL didn't change.
 */

// Refs for the currently-open popovers/modals, in the order they opened. The
// last entry is the topmost — the only one that should react to a Back press.
const openStack: Ref<boolean>[] = []

/**
 * Topmost OPEN popover on the shared stack, or null. Lets a view with its own
 * popstate handling (MinhasPlantas' detail-modal chain) yield the Back press
 * when a stack-tracked overlay (anotação modal, gasto modal, photo lightbox,
 * an inline form bridged via a writable computed) is above its modals —
 * otherwise both handlers fire on the same popstate and one press closes two
 * layers at once.
 */
export function topoPilhaBackClose(): Ref<boolean> | null {
    for (let i = openStack.length - 1; i >= 0; i--) {
        const r = openStack[i]
        if (r && r.value) return r
    }
    return null
}

export function useBackButtonClose(open: Ref<boolean>): void {
    let pushed = false

    function onPopState(e: PopStateEvent): void {
        // Whatever was on top has been consumed. Only the topmost open popover
        // reacts, so stacked modals close one level per Back; everything else
        // leaves its state untouched (the Back was for the one above it, or a
        // normal navigation where `open` was already false).
        //
        // Every instance listens to the SAME popstate event, and the matching
        // handler mutates `openStack` (pop) — so a sibling listener firing later
        // on the *same* event could otherwise see itself as the new top and
        // close too (two levels closed on one Back, dependent on which instance
        // registered its listener first). Tag the shared event so only the first
        // matching handler acts per Back press.
        const ev = e as PopStateEvent & { __backCloseHandled?: boolean }
        if (ev.__backCloseHandled) return
        if (open.value && openStack[openStack.length - 1] === open) {
            ev.__backCloseHandled = true
            pushed = false
            openStack.pop()
            // Defer one tick so n-popover's click-outside directive can finish
            // its current lifecycle before we set its bound value to false.
            // Mutating synchronously inside the popstate handler races the
            // directive's `updated` hook against Teleport's unmount and
            // surfaces as `TypeError: can't access property "enabled",
            // el[ctx] is undefined` in Naive UI's runtime.
            nextTick(() => { open.value = false })
        }
    }

    // `immediate` so that a popover already open at mount time — e.g. the cart,
    // which CartIcon sets open *before* navigating to Mercado, so the value is
    // already true by the time this component mounts — still registers its
    // back-button entry. Without it the initial `true` was missed (the watch
    // only fired on later changes).
    watch(open, (isOpen) => {
        if (isOpen) {
            // `pushed` sozinho mente depois de um ciclo abrir → fechar no X →
            // Back em outra tela: o Back consumiu o marker invisível (open já
            // era false, o guard não zerou `pushed`) e a REABERTURA pulava o
            // pushState — o próximo Back navegava para fora com o modal
            // aberto. O estado do histórico é a verdade: sem `popoverOpen` no
            // topo, empurra um marker novo.
            if (!pushed || !history.state?.popoverOpen) {
                // Marker entry, no URL change so vue-router stays quiet. Spread the
                // existing state so we don't clobber keys other popstate listeners
                // rely on (e.g. Mercado's `mercadoTab` tab snapshot) — otherwise
                // backing out of a modal opened over a tab would reset that tab.
                history.pushState({ ...history.state, popoverOpen: true }, '')
                pushed = true
            }
            // Track as the new topmost open popover.
            if (!openStack.includes(open)) openStack.push(open)
        } else {
            // Closed by any means (Back, click-outside, programmatic) — drop it
            // from the stack so it's no longer considered "on top".
            const i = openStack.indexOf(open)
            if (i >= 0) openStack.splice(i, 1)
        }
    }, { immediate: true })

    onMounted(() => {
        window.addEventListener('popstate', onPopState)
    })

    onBeforeUnmount(() => {
        window.removeEventListener('popstate', onPopState)
        const i = openStack.indexOf(open)
        if (i >= 0) openStack.splice(i, 1)
        // Clean up our entry if the component is torn down while the popover is
        // STILL OPEN (e.g. logout → TopMenu unmount with bell still showing).
        //
        // `open.value` matters as much as `pushed`: after a programmatic close
        // the watcher above deliberately leaves `pushed` true (see the note on
        // not calling history.back() on every close), so testing `pushed` alone
        // also fired here for popovers that had already been closed by code —
        // and by then that code may have navigated. That is exactly what broke
        // logout: performLogout closed the confirm modal, pushed the login
        // route, and then this cleanup ran on TopMenu's unmount and backed the
        // user straight off the login page again. When the popover is already
        // closed the stale entry is harmless (the documented trade-off) and
        // pressing Back consumes it invisibly, since the URL never changed.
        //
        // E só quando a NOSSA entrada ainda é o topo do histórico (2026-12-13).
        // Se a tela está sendo desmontada porque a pessoa tocou num link de
        // dentro da gaveta aberta (o título do item, no card de entregas
        // pendentes), o vue-router já empilhou a rota nova por cima: voltar
        // aqui desfazia a navegação e a pessoa caía de volta no Mercado. O
        // topo do histórico diz quem chegou por último: sem `popoverOpen`
        // nele, a entrada de cima não é a nossa e não mexemos.
        if (pushed && open.value) {
            pushed = false
            if (history.state?.popoverOpen) history.back()
        }
    })
}
