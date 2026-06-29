import { watch, type Ref } from 'vue'

/**
 * Persist a ref to sessionStorage so it survives a page reload (per browser tab;
 * cleared automatically when the tab closes). Used to keep open modals — and the
 * data the user already typed into them — after F5 / pull-to-refresh.
 *
 * - On call (during component setup) it restores the stored value into the ref.
 * - It then writes the ref back to storage on every change (deep), so the latest
 *   typed state is always saved.
 *
 * Keys should be namespaced by the caller (e.g. 'mercado:novoModal') to avoid
 * collisions across views.
 */
export function persistRef<T>(key: string, r: Ref<T>): void {
    try {
        const raw = sessionStorage.getItem(key)
        if (raw !== null) r.value = JSON.parse(raw) as T
    } catch {
        // Corrupt/unavailable storage — start from the ref's default.
    }
    watch(r, (val) => {
        try {
            sessionStorage.setItem(key, JSON.stringify(val))
        } catch {
            // Quota or serialisation error — non-fatal, just skip persisting.
        }
    }, { deep: true })
}

/** Remove a persisted key (e.g. after a successful submit clears a form). */
export function clearPersisted(key: string): void {
    try { sessionStorage.removeItem(key) } catch { /* ignore */ }
}
