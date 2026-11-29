/**
 * Redes sociais do perfil/grupo: só endereço (URL) é aceito, e as redes mais
 * usadas são reconhecidas pelo domínio para ganhar a própria logo.
 *
 * `normalizarUrlSocial` espelha API/src/utils/urlSocial.ts — mude os dois
 * juntos. A API é quem decide; aqui é só para avisar antes de enviar.
 */

export type RedeSocial =
    | 'facebook' | 'instagram' | 'youtube' | 'tiktok' | 'x'
    | 'linkedin' | 'pinterest' | 'whatsapp'

/** URL normalizada (sempre https?://…), ou null quando a entrada não é um endereço. */
export function normalizarUrlSocial(entrada: string | null | undefined): string | null {
    const t = (entrada ?? '').trim()
    if (!t || /\s/.test(t)) return null
    const comEsquema = /^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`
    let url: URL
    try { url = new URL(comEsquema) } catch { return null }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
    if (url.username || url.password) return null
    if (!/^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(url.hostname)) return null
    return url.toString()
}

// Domínio (sem "www."/"m.") → rede. Compara o domínio inteiro ou um subdomínio
// dele, nunca "contém": "facebook.com.golpe.net" não é Facebook.
const DOMINIOS: [string, RedeSocial][] = [
    ['facebook.com', 'facebook'], ['fb.com', 'facebook'], ['fb.me', 'facebook'],
    ['instagram.com', 'instagram'], ['instagr.am', 'instagram'],
    ['youtube.com', 'youtube'], ['youtu.be', 'youtube'],
    ['tiktok.com', 'tiktok'],
    ['x.com', 'x'], ['twitter.com', 'x'],
    ['linkedin.com', 'linkedin'],
    ['pinterest.com', 'pinterest'], ['pin.it', 'pinterest'],
    ['wa.me', 'whatsapp'], ['whatsapp.com', 'whatsapp'],
]

/** Qual rede conhecida este endereço aponta, ou null (ícone genérico de link). */
export function redeDaUrl(perfil: string | null | undefined): RedeSocial | null {
    const url = normalizarUrlSocial(perfil)
    if (!url) return null
    const host = new URL(url).hostname.toLowerCase()
    for (const [dominio, rede] of DOMINIOS) {
        if (host === dominio || host.endsWith('.' + dominio)) return rede
    }
    return null
}

/** Texto de exibição: o endereço sem "https://", "www." e a barra final. */
export function rotuloSocial(perfil: string | null | undefined): string {
    const bruto = (perfil ?? '').trim()
    if (!normalizarUrlSocial(bruto)) return bruto
    return bruto.replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/$/, '')
}
