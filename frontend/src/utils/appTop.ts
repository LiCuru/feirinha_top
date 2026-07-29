/**
 * The app's top block (`.app-top` in App.vue) is the TopMenu plus, in grupo
 * context, the "Atuando como <grupo>" lens banner beneath it.
 *
 * Anything that pins itself to the bottom edge of that block has to measure it
 * — `.containerDoContainer` alone is the menu only, and using it parked
 * TituloSticky's opaque strip right on top of the banner.
 */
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
