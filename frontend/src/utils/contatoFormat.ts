/**
 * Presentation helpers for contact surfaces (WhatsApp numbers, social handles).
 *
 * Shared by the editable identity header (PerfilHeader) and the read-only
 * public profiles that render the same contacts, so a number is laid out
 * identically wherever it appears and the masking rules live in one place.
 *
 * All of this is presentation only — the API stores numbers as bare digits.
 */

/**
 * Progressive '(DD) NNNNN-NNNN' mask: DDD in parentheses, hyphen 4 digits from
 * the end, and a '+CC ' prefix once the entry passes 11 digits — the only way
 * to read a 12-13 digit number. Formats PARTIAL input too, so it can drive a
 * field as the user types.
 */
export function mascaraTelefone(entrada: string): string {
    const d = (entrada ?? '').replace(/\D/g, '').slice(0, 13)
    // Past 11 digits the leading pair can only be a country code.
    if (d.length > 11) {
        const resto = d.slice(4)
        const corte = resto.length > 8 ? 5 : 4
        return `+${d.slice(0, 2)} (${d.slice(2, 4)}) ${resto.slice(0, corte)}-${resto.slice(corte)}`
    }
    if (d.length === 0) return ''
    if (d.length <= 2) return `(${d}`
    if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`
    // The 11th digit moves the hyphen: mobiles split 5+4, landlines 4+4.
    const corte = d.length > 10 ? 7 : 6
    return `(${d.slice(0, 2)}) ${d.slice(2, corte)}-${d.slice(corte)}`
}

/** Display form for a stored number; anything outside 10-13 digits is shown as-is. */
export function formatarTelefone(digits: string): string {
    const d = (digits ?? '').replace(/\D/g, '')
    if (d.length < 10 || d.length > 13) return digits
    return mascaraTelefone(d)
}

/** wa.me needs the country code — local BR numbers (10-11 digits) get 55. */
export function linkWhatsapp(numero: string): string {
    const d = (numero ?? '').replace(/\D/g, '')
    return `https://wa.me/${d.length <= 11 ? '55' + d : d}`
}

/** Social entries that look like URLs become links; handles stay plain text. */
export function linkSocial(perfil: string): string | null {
    const t = (perfil ?? '').trim()
    if (/^https?:\/\//i.test(t)) return t
    if (/^[\w.-]+\.[a-z]{2,}([/?#].*)?$/i.test(t)) return `https://${t}`
    return null
}

/** 'NNNNN-NNN' mask for a CEP field; 8 digits max, hyphen from the 6th. */
export function mascaraCep(entrada: string): string {
    const d = (entrada ?? '').replace(/\D/g, '').slice(0, 8)
    return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d
}
