/**
 * Relative-time formatter used by the chat thread and notification list.
 * Same shape as Twitter/WhatsApp-style timestamps:
 *
 *   < 1 minute    → "agora"
 *   < 1 hour      → "5m"
 *   < 1 day       → "3h"
 *   anything else → "12/05/2026" (locale dd/mm/yyyy)
 *
 * Returns the empty string for falsy/invalid input so callers can drop it
 * straight into a `{{ }}` without an extra guard.
 */
export function formatRelativeTime(iso: string | Date | null | undefined): string {
    if (!iso) return ''
    const d = iso instanceof Date ? iso : new Date(iso)
    if (Number.isNaN(d.getTime())) return ''

    const diffMin = Math.round((Date.now() - d.getTime()) / 60_000)
    if (diffMin < 1) return 'agora'
    if (diffMin < 60) return `${diffMin}m`
    if (diffMin < 60 * 24) return `${Math.round(diffMin / 60)}h`
    return d.toLocaleDateString('pt-BR')
}
