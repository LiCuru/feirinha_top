/**
 * Copy text to the clipboard, working in BOTH secure (https/localhost) and
 * insecure (plain http on a LAN IP) contexts.
 *
 * `navigator.clipboard` and `navigator.share` only exist in a secure context,
 * so over http://192.168.x.x they're undefined and the modern path throws.
 * We fall back to the legacy `document.execCommand('copy')`, which still works
 * on http. Returns whether the copy succeeded so callers can show feedback.
 */
export async function copyText(text: string): Promise<boolean> {
    // Modern API — only in a secure context.
    if (typeof navigator !== 'undefined' && navigator.clipboard && window.isSecureContext) {
        try {
            await navigator.clipboard.writeText(text)
            return true
        } catch {
            // fall through to the legacy path
        }
    }
    // Legacy fallback — a hidden textarea + execCommand('copy'). Works on http.
    try {
        const ta = document.createElement('textarea')
        ta.value = text
        ta.setAttribute('readonly', '')
        ta.style.position = 'fixed'
        ta.style.top = '0'
        ta.style.left = '0'
        ta.style.opacity = '0'
        document.body.appendChild(ta)
        ta.focus()
        ta.select()
        ta.setSelectionRange(0, text.length) // iOS needs an explicit range
        const ok = document.execCommand('copy')
        document.body.removeChild(ta)
        return ok
    } catch {
        return false
    }
}

/** True only when the Web Share sheet is actually usable (secure context). */
export function canWebShare(): boolean {
    return typeof navigator !== 'undefined'
        && typeof navigator.share === 'function'
        && window.isSecureContext
}
