// Rede social de perfil/grupo: só endereço (URL) é aceito.
//
// O campo vira um link clicável no perfil público, então o que entra aqui é
// conferido no servidor (a tela também confere, mas a tela não é barreira):
//   - só http/https — "javascript:" e "data:" nunca viram link;
//   - sem usuário/senha embutidos ("https://banco.com@golpe.com" engana o olho);
//   - o host precisa ter cara de domínio (um ponto, sem espaços).
// Quem digita sem "https://" ("instagram.com/maria") recebe o prefixo.
//
// Espelhado em frontend/src/utils/redeSocial.ts — mude os dois juntos.

/** URL normalizada (sempre https?://…), ou null quando a entrada não é um endereço. */
export function normalizarUrlSocial(entrada: string | null | undefined): string | null {
    const t = (entrada ?? '').trim();
    if (!t || /\s/.test(t)) return null;
    const comEsquema = /^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`;
    let url: URL;
    try {
        url = new URL(comEsquema);
    } catch {
        return null;
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    if (url.username || url.password) return null;
    if (!/^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(url.hostname)) return null;
    return url.toString();
}
