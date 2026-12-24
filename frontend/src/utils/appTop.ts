/** O bloco do menu no topo acompanha a animação de recolhimento. */
export const APP_TOP_SELECTOR = '.app-top'

/** Fired when the top block changes height for a reason `resize` won't catch. */
export const APP_TOP_RESIZED = 'app:top-resized'

/** The top block, falling back to the bare menu (logged out: no `.app-top`). */
export function appTopEl(): HTMLElement | null {
    return (document.querySelector(APP_TOP_SELECTOR)
        ?? document.querySelector('.containerDoContainer')) as HTMLElement | null
}

/** Its rendered height, 0 when absent. */
export function appTopHeight(): number {
    return appTopEl()?.getBoundingClientRect().height ?? 0
}
