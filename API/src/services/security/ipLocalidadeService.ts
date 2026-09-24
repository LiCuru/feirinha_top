import { GeographicThreatDetector } from './threatDetection/detectors/GeographicThreatDetector';

/**
 * Localidade aproximada de um IP, para o operador julgar um alerta
 * ("sessões simultâneas de Londrina e de Moscou" diz mais que dois números).
 *
 * Três degraus, do mais barato ao mais caro:
 *  1. IP privado/loopback (LAN, Docker, tunnel local) — resolvido aqui, sem
 *     rede; é o caso de metade das sessões na dev.
 *  2. Consulta externa, LIGADA POR ENV (`IP_GEO_LOOKUP=ip-api`): ip-api.com,
 *     sem chave, uso não comercial, ~45 req/min. Cache em memória (24h) e
 *     timeout curto — nunca segura a detecção nem a listagem de alertas.
 *  3. Prefixo aproximado do detector geográfico (tabela pequena) — o que
 *     existia antes; costuma devolver nada.
 *
 * Mesma costura das outras fontes externas do projeto: desligada por padrão,
 * um env liga, e a ausência dela degrada para "—", não para erro.
 */
const CACHE_TTL_MS = 24 * 3600_000;
const TIMEOUT_MS = 2500;
const cache = new Map<string, { rotulo: string | null; ate: number }>();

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

function porPrefixo(ip: string): string | null {
    const loc = GeographicThreatDetector.localidadeDoIP(ip);
    return loc ? [loc.city, loc.country].filter(Boolean).join(', ') : null;
}

export class IpLocalidadeService {
    static lookupLigado(): boolean {
        return (process.env.IP_GEO_LOOKUP ?? '').trim().toLowerCase() === 'ip-api';
    }

    /** Sem rede: privado → rótulo; público → prefixo aproximado ou null. */
    static localidadeSincrona(ip: string | null | undefined): string | null {
        if (!ip) return null;
        return ehPrivado(ip) ?? cache.get(ip)?.rotulo ?? porPrefixo(ip);
    }

    /** Com a consulta externa (se ligada), cacheada; nunca lança. */
    static async localidadeDoIP(ip: string | null | undefined): Promise<string | null> {
        if (!ip) return null;
        const privado = ehPrivado(ip);
        if (privado) return privado;
        const hit = cache.get(ip);
        if (hit && hit.ate > Date.now()) return hit.rotulo ?? porPrefixo(ip);
        if (!this.lookupLigado()) return porPrefixo(ip);
        const rotulo = await this.consultarIpApi(ip);
        cache.set(ip, { rotulo, ate: Date.now() + CACHE_TTL_MS });
        return rotulo ?? porPrefixo(ip);
    }

    private static async consultarIpApi(ip: string): Promise<string | null> {
        const ctl = new AbortController();
        const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
        try {
            const url = `http://ip-api.com/json/${encodeURIComponent(ip)}?fields=status,country,countryCode,regionName,region,city&lang=pt-BR`;
            const res = await fetch(url, { signal: ctl.signal });
            if (!res.ok) return null;
            const j: any = await res.json();
            if (j?.status !== 'success') return null;
            const cidade = typeof j.city === 'string' ? j.city.trim() : '';
            const uf = typeof j.region === 'string' && j.countryCode === 'BR' ? j.region.trim() : (typeof j.regionName === 'string' ? j.regionName.trim() : '');
            const pais = typeof j.countryCode === 'string' ? j.countryCode.trim() : (j.country ?? '');
            const partes = [cidade, uf].filter(Boolean);
            const base = partes.join(uf && uf.length <= 3 ? '/' : ', ');
            return base ? `${base} (${pais})` : (pais || null);
        } catch {
            return null;
        } finally {
            clearTimeout(timer);
        }
    }

    /** Só para testes. */
    static _limparCache(): void { cache.clear(); }
}
