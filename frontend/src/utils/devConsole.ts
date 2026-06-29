/**
 * Dev-only on-screen console (Eruda) for debugging on a phone without USB/ADB.
 *
 * Loaded from a CDN at runtime so it adds no build dependency and never ships in
 * a production build (the whole thing is gated on `import.meta.env.DEV`, which is
 * only true under the Vite dev server). Opt in by adding `?debug` to the URL on
 * the device — e.g. http://192.168.2.25:5173/?debug — which also persists the
 * choice (localStorage) so it survives navigation. Disable with `?debug=0`.
 */
export async function setupDevConsole(): Promise<void> {
    if (!import.meta.env.DEV) return

    const params = new URLSearchParams(window.location.search)
    if (params.get('debug') === '0') {
        localStorage.removeItem('eruda')
        return
    }
    const enabled = params.has('debug') || localStorage.getItem('eruda') === '1'
    if (!enabled) return
    localStorage.setItem('eruda', '1')

    // Already loaded (e.g. HMR re-run).
    if ((window as unknown as { eruda?: { init: () => void } }).eruda) return

    try {
        await new Promise<void>((resolve, reject) => {
            const s = document.createElement('script')
            s.src = 'https://cdn.jsdelivr.net/npm/eruda'
            s.onload = () => resolve()
            s.onerror = () => reject(new Error('Failed to load eruda'))
            document.head.appendChild(s)
        })
        ;(window as unknown as { eruda?: { init: () => void } }).eruda?.init()
    } catch {
        // Offline or CDN blocked — non-fatal; the app just runs without the panel.
    }
}
