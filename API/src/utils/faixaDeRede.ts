/**
 * Faixa de rede de um IP — funções puras, sem banco, para poderem ser usadas
 * por qualquer serviço sem arrastar os detectores de ameaça junto (2026-11-28:
 * saíram de ipLocalidadeService / SessionThreatDetector, que continuam
 * reexportando os dois nomes).
 */

/** Rótulo de um IP de rede privada, loopback ou link-local; `null` para IP público. */
export function ehPrivado(ip: string): string | null {
    const v = ip.trim();
    if (v === '127.0.0.1' || v === '::1' || v.startsWith('127.')) return 'localhost';
    if (v.startsWith('::ffff:')) return ehPrivado(v.slice(7));
    if (v.startsWith('10.') || v.startsWith('192.168.') || v.startsWith('169.254.')) return 'rede privada (LAN/Docker)';
    const m = /^172\.(\d{1,3})\./.exec(v);
    if (m && Number(m[1]) >= 16 && Number(m[1]) <= 31) return 'rede privada (LAN/Docker)';
    if (/^f[cd][0-9a-f]{2}:/i.test(v)) return 'rede privada (IPv6 local)';
    if (/^fe80:/i.test(v)) return 'rede privada (IPv6 link-local)';
    return null;
}

/**
 * "Faixa de rede" de um IP, para julgar se dois acessos vêm da mesma rede:
 * - privado/loopback/Docker → 'local' (todos os aparelhos da casa/LAN contam como UMA rede);
 * - IPv4 (inclusive ::ffff:a.b.c.d) → /16 (a.b);
 * - IPv6 → /32 (dois primeiros grupos), o bloco típico de uma operadora.
 */
export function faixaDeRede(ip: string): string {
    const v = ip.trim().toLowerCase();
    if (ehPrivado(v)) return 'local';
    const v4 = v.startsWith('::ffff:') ? v.slice(7) : v;
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(v4)) return v4.split('.').slice(0, 2).join('.');
    if (v4.includes(':')) {
        const grupos = v4.split(':').filter(Boolean);
        return grupos.slice(0, 2).join(':') || v4;
    }
    return v4;
}

/**
 * Faixa ESTREITA de um IP: perto de "a mesma conexão", não "a mesma
 * operadora" (2026-11-28). É a usada para contar tentativas de login por
 * aparelho + rede quando o identificador do aparelho é de várias contas —
 * com a faixa larga (faixaDeRede), uma pessoa seguraria todo mundo da
 * operadora que tem o mesmo celular.
 * - privado/loopback/Docker → 'local';
 * - IPv4 (inclusive ::ffff:a.b.c.d) → /24 (a.b.c);
 * - IPv6 → /48 (três primeiros grupos, com os zeros de "::" no lugar).
 * O endereço de casa ou do celular muda de um dia para o outro, mas fica
 * parado durante um uso contínuo, e as janelas de contagem são de 30 a 60
 * minutos. Quem troca de conexão no meio do ataque escapa desta contagem;
 * contra isso ficam o bloqueio da conta e os limites por IP.
 */
export function faixaEstreita(ip: string): string {
    const v = ip.trim().toLowerCase();
    if (ehPrivado(v)) return 'local';
    const v4 = v.startsWith('::ffff:') ? v.slice(7) : v;
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(v4)) return v4.split('.').slice(0, 3).join('.');
    if (v4.includes(':')) {
        const [antes] = v4.split('::');
        const grupos = antes.split(':').filter(Boolean).map((g) => g.replace(/^0+(?=.)/, ''));
        while (grupos.length < 3) grupos.push('0');
        return grupos.slice(0, 3).join(':');
    }
    return v4;
}
