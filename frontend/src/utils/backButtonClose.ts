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
 * Why we don't `history.back()` ourselves on every close: closing by clicking
 * outside or by clicking a deep-link inside the popover may happen *after*
 * vue-router has already pushed a new route on top of our entry. Calling
 * `history.back()` then would unwind the user's navigation. The cost of not
 * cleaning up on every close is one stale history entry per
 * open-then-close-without-back; pressing back consumes it invisibly because
 * the URL didn't change.
 */
export function useBackButtonClose(open: Ref<boolean>): void {
    let pushed = false

    function onPopState(): void {
        // Whatever was on top has been consumed. If our popover was the reason
        // the user pressed back, close it; otherwise it's a normal navigation
        // and `open` was already false.
        pushed = false
        if (open.value) {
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
        if (isOpen && !pushed) {
            // Push a marker entry with no URL change so vue-router stays quiet.
            history.pushState({ popoverOpen: true }, '')
            pushed = true
        }
    }, { immediate: true })

    onMounted(() => {
        window.addEventListener('popstate', onPopState)
    })

    onBeforeUnmount(() => {
        window.removeEventListener('popstate', onPopState)
        // Clean up our entry if the component is torn down while the popover
        // is open (e.g. logout → TopMenu unmount with bell still showing).
        if (pushed) {
            pushed = false
            history.back()
        }
    })
}
