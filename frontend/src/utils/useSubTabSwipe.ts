import { onMounted, onBeforeUnmount } from 'vue'

/**
 * Swipe-between-sub-tabs gesture for views hosting a teleported sub-tab strip
 * in `#topmenu-actions-slot` (MinhasPlantas, AtualizarPerfil — and Mercado,
 * which has its own inline copy of this pattern because it juggles two sub-
 * view lists per `modo`). Same 50px / horizontal-dominant / blockers contract
 * TopMenu's own route-switch swipe uses.
 *
 * Conflict avoidance: TopMenu also listens at the document level for the
 * top-level route swipe. We register here in the *capture* phase so this
 * handler fires before TopMenu's bubble-phase one. When this composable
 * consumes a swipe (i.e. it actually switches a sub-view) it calls
 * `stopPropagation()` so the same gesture doesn't also flip the top-level
 * route out from under the user. Swipes the composable declines (too short,
 * vertical-dominant, blocked, or at the edge of the sub-view list) are left
 * to propagate so TopMenu's route-swipe can still pick them up — same
 * "do nothing" outcome it'd reach on its own anyway.
 */
export interface UseSubTabSwipeOptions {
    /** Ordered list of sub-view ids (e.g. ['plantas', 'gastos', 'zarc']). */
    subViews: () => readonly string[]
    /** Current sub-view id; read on each gesture so reactivity follows route changes. */
    current: () => string
    /** Called with the next sub-view id when the swipe is consumed. */
    onChange: (next: string) => void
}

export function useSubTabSwipe(opts: UseSubTabSwipeOptions): void {
    let startX = 0
    let startY = 0
    let blocked = false

    function hasHorizontalScroll(el: Element | null): boolean {
        while (el && el !== document.body) {
            const { overflowX } = getComputedStyle(el)
            if ((overflowX === 'auto' || overflowX === 'scroll') && el.scrollWidth > el.clientWidth) return true
            el = el.parentElement
        }
        return false
    }

    // Naive UI's n-carousel handles horizontal swipe via transforms, not scroll —
    // so `hasHorizontalScroll` can't see it. Walk up the ancestor chain looking
    // for an n-carousel and bail there so the user's finger gesture goes to the
    // carousel instead of the sub-tab swap.
    function startedInsideCarousel(el: Element | null): boolean {
        while (el && el !== document.body) {
            if (el.classList && el.classList.contains('n-carousel')) return true
            el = el.parentElement
        }
        return false
    }

    function onStart(e: TouchEvent): void {
        const t = e.touches[0]
        if (!t) return
        startX = t.clientX
        startY = t.clientY
        const target = e.target as Element
        blocked =
            hasHorizontalScroll(target) ||
            startedInsideCarousel(target) ||
            !!document.querySelector('.n-modal-mask')
    }

    function onEnd(e: TouchEvent): void {
        if (blocked) return
        const t = e.changedTouches[0]
        if (!t) return
        const dx = t.clientX - startX
        const dy = t.clientY - startY
        if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy)) return

        const subViews = opts.subViews()
        const idx = subViews.indexOf(opts.current())
        if (idx === -1) return

        let next: string | null = null
        if (dx < 0 && idx < subViews.length - 1) next = subViews[idx + 1] ?? null
        else if (dx > 0 && idx > 0) next = subViews[idx - 1] ?? null
        if (!next) return

        // Consume the gesture — stop it from bubbling up to TopMenu's
        // route-swipe handler, which would otherwise also navigate.
        e.stopPropagation()
        opts.onChange(next)
    }

    onMounted(() => {
        document.addEventListener('touchstart', onStart, { passive: true, capture: true })
        document.addEventListener('touchend', onEnd, { passive: true, capture: true })
    })

    onBeforeUnmount(() => {
        document.removeEventListener('touchstart', onStart, { capture: true })
        document.removeEventListener('touchend', onEnd, { capture: true })
    })
}
