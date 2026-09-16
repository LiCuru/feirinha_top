"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PreviaImagemService = void 0;
const sharp_1 = __importDefault(require("sharp"));
const promises_1 = require("fs/promises");
const path_1 = __importDefault(require("path"));
const previaLogo_1 = require("./previaLogo");
/**
 * Imagem da prévia de link com a logo da Feirinha Top carimbada no canto
 * inferior direito. É o que o WhatsApp mostra no card quando alguém
 * compartilha um anúncio ou uma vitrine.
 *
 * Fluxo: o HTML da prévia (previaLink.controllers.ts) aponta og:image para
 * /previa/imagem/<tipo>/<chave>.jpg no domínio do APP; o proxy (Vite na dev,
 * Caddy no VPS) manda esse caminho para a API; aqui a entidade é resolvida
 * de novo (mesmo portão público), a foto é buscada, reduzida a no máximo
 * 1200 px, recebe a logo e sai como JPEG. Cache em memória de 10 min.
 *
 * Segurança: a foto só é buscada se vier do NOSSO bucket público
 * (SPACES_CDN_URL) ou de /uploads/ local — nunca de URL arbitrária, para
 * a rota não virar proxy de qualquer endereço (SSRF).
 */
const TAMANHO_MAX = 1200;
const BYTES_MAX_ORIGEM = 8 * 1024 * 1024;
const TEMPO_BUSCA_MS = 6000;
const CACHE_TTL_MS = 10 * 60 * 1000;
const CACHE_MAX = 100;
let logoBuffer = null;
function logo() {
    if (!logoBuffer)
        logoBuffer = Buffer.from(previaLogo_1.LOGO_FEIRINHA_PNG_BASE64, 'base64');
    return logoBuffer;
}
const cache = new Map();
class PreviaImagemService {
    /** Host do bucket público (sem barra), ou null quando não configurado. */
    static hostPermitido() {
        const raw = (process.env.SPACES_CDN_URL || '').trim().replace(/\/+$/, '');
        try {
            return raw ? new URL(raw).host : null;
        }
        catch {
            return null;
        }
    }
    /**
     * A foto pode ser carimbada? Só se estiver no nosso bucket público ou em
     * /uploads/ local. Data-URIs (placeholders do seed) e hosts estranhos não.
     */
    static carimbavel(url) {
        if (!url)
            return false;
        if (url.startsWith('/uploads/'))
            return true;
        try {
            const u = new URL(url);
            const host = this.hostPermitido();
            return (u.protocol === 'https:' || u.protocol === 'http:') && !!host && u.host === host;
        }
        catch {
            return false;
        }
    }
    /** Busca os bytes da foto de origem (bucket ou disco), ou null se não der. */
    static async buscarOrigem(url) {
        if (!this.carimbavel(url))
            return null;
        if (url.startsWith('/uploads/')) {
            // Mesma pasta que express.static('public') serve; sem subir de nível.
            const raiz = path_1.default.resolve(process.cwd(), 'public');
            const alvo = path_1.default.resolve(raiz, '.' + url);
            if (!alvo.startsWith(raiz + path_1.default.sep))
                return null;
            try {
                return await (0, promises_1.readFile)(alvo);
            }
            catch {
                return null;
            }
        }
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), TEMPO_BUSCA_MS);
        try {
            const r = await fetch(url, { signal: ctrl.signal, redirect: 'error' });
            if (!r.ok)
                return null;
            const tipo = r.headers.get('content-type') || '';
            if (!tipo.startsWith('image/'))
                return null;
            const tamanho = Number(r.headers.get('content-length') || 0);
            if (tamanho > BYTES_MAX_ORIGEM)
                return null;
            const buf = Buffer.from(await r.arrayBuffer());
            return buf.length > BYTES_MAX_ORIGEM ? null : buf;
        }
        catch {
            return null;
        }
        finally {
            clearTimeout(timer);
        }
    }
    /**
     * Reduz a foto a no máximo 1200 px (sem ampliar) e carimba a logo no
     * canto inferior direito: um disco branco translúcido por baixo, para a
     * logo ler bem em foto escura ou clara, e a logo por cima. Tamanho da
     * logo = 18 % do lado menor (mínimo 56 px), margem = 3,5 %.
     */
    static async compor(origem) {
        const base = (0, sharp_1.default)(origem, { failOn: 'none', animated: false })
            .rotate() // respeita a orientação EXIF antes de carimbar
            .resize({ width: TAMANHO_MAX, height: TAMANHO_MAX, fit: 'inside', withoutEnlargement: true })
            .flatten({ background: '#ffffff' }); // PNG com transparência vira JPEG com fundo branco
        const { data, info } = await base.toBuffer({ resolveWithObject: true });
        const lado = Math.min(info.width, info.height);
        const tamLogo = Math.max(56, Math.round(lado * 0.18));
        const margem = Math.round(lado * 0.035);
        const aro = Math.max(3, Math.round(tamLogo * 0.06));
        const disco = tamLogo + aro * 2;
        const left = Math.max(0, info.width - margem - disco);
        const top = Math.max(0, info.height - margem - disco);
        const discoSvg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${disco}" height="${disco}">` +
            `<circle cx="${disco / 2}" cy="${disco / 2}" r="${disco / 2}" fill="#ffffff" fill-opacity="0.92"/></svg>`);
        const logoRedonda = await (0, sharp_1.default)(logo()).resize(tamLogo, tamLogo).png().toBuffer();
        return (0, sharp_1.default)(data)
            .composite([
            { input: discoSvg, left, top },
            { input: logoRedonda, left: left + aro, top: top + aro },
        ])
            .jpeg({ quality: 82, mozjpeg: true })
            .toBuffer();
    }
    /** Busca + compõe, com cache em memória por chave (entidade). */
    static async imagemCarimbada(chave, urlOrigem) {
        const agora = Date.now();
        const hit = cache.get(chave);
        if (hit && hit.exp > agora)
            return hit.buf;
        const origem = await this.buscarOrigem(urlOrigem);
        if (!origem)
            return null;
        let saida;
        try {
            saida = await this.compor(origem);
        }
        catch {
            return null;
        }
        if (cache.size >= CACHE_MAX) {
            const maisVelha = cache.keys().next().value;
            if (maisVelha !== undefined)
                cache.delete(maisVelha);
        }
        cache.set(chave, { buf: saida, exp: agora + CACHE_TTL_MS });
        return saida;
    }
    /** Só para testes. */
    static limparCache() {
        cache.clear();
    }
}
exports.PreviaImagemService = PreviaImagemService;
//# sourceMappingURL=previaImagemService.js.map