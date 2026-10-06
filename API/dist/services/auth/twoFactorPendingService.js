"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.TwoFactorPendingService = void 0;
const crypto_1 = __importDefault(require("crypto"));
/**
 * Token da ETAPA PENDENTE do login com 2FA.
 *
 * O login tem duas etapas: (1) senha (ou Google) e (2) código do 2FA. Antes
 * deste token, a etapa 2 recebia só `{ email, código }` — nada provava que a
 * etapa 1 tinha acontecido, então a senha era dispensável para qualquer conta
 * com 2FA ligado: bastava o código.
 *
 * Agora a etapa 1, quando confere, emite este token, e a etapa 2 (e o pedido
 * do código por e-mail) só aceitam quem o apresenta. É a prova de "a senha
 * desta conta foi conferida há pouco".
 *
 * Formato: v1.<userId b64url>.<exp>.<nonce b64url>.<HMAC-SHA256 b64url>
 *  - assinado com chave derivada (rótulo próprio) de TWO_FACTOR_PENDING_SECRET
 *    ou, na falta, EMAIL_VERIFY_SECRET — um token de verificação de e-mail
 *    nunca vale como token de etapa pendente, e vice-versa;
 *  - validade curta (10 min);
 *  - uso único depois de um 2FA concluído: o nonce consumido fica guardado em
 *    memória até expirar (processo único; num reinício o pior caso é o token
 *    valer de novo pelos minutos que restam — e ainda exigir um código válido).
 */
const TTL_SEGUNDOS = 10 * 60;
const ROTULO = '2fa-pending-v1';
const b64url = (buf) => Buffer.from(buf).toString('base64url');
function chave() {
    const segredo = (process.env.TWO_FACTOR_PENDING_SECRET || process.env.EMAIL_VERIFY_SECRET || '').trim();
    if (!segredo)
        throw new Error('TWO_FACTOR_PENDING_SECRET/EMAIL_VERIFY_SECRET não está configurado');
    return crypto_1.default.createHmac('sha256', segredo).update(ROTULO).digest();
}
function assinar(corpo) {
    return b64url(crypto_1.default.createHmac('sha256', chave()).update(corpo).digest());
}
// nonce → expiração (epoch s). Limpo a cada emissão/consumo.
const consumidos = new Map();
function limparConsumidos(agora) {
    for (const [nonce, exp] of consumidos)
        if (exp < agora)
            consumidos.delete(nonce);
}
class TwoFactorPendingService {
    /** Emitido quando a senha (ou o provedor externo) confere e a conta tem 2FA. */
    static emitir(userId, ttlSegundos = TTL_SEGUNDOS) {
        const exp = Math.floor(Date.now() / 1000) + ttlSegundos;
        const nonce = b64url(crypto_1.default.randomBytes(16));
        const corpo = `v1.${b64url(userId)}.${exp}.${nonce}`;
        return `${corpo}.${assinar(corpo)}`;
    }
    /** Confere assinatura, validade e uso único. Nunca lança. */
    static verificar(token) {
        try {
            if (typeof token !== 'string' || token.length > 512)
                return { valid: false };
            const partes = token.split('.');
            if (partes.length !== 5 || partes[0] !== 'v1')
                return { valid: false };
            const corpo = partes.slice(0, 4).join('.');
            const esperado = Buffer.from(assinar(corpo));
            const recebido = Buffer.from(partes[4]);
            if (esperado.length !== recebido.length || !crypto_1.default.timingSafeEqual(esperado, recebido))
                return { valid: false };
            const exp = Number(partes[2]);
            const agora = Math.floor(Date.now() / 1000);
            if (!Number.isInteger(exp) || agora > exp)
                return { valid: false };
            const nonce = partes[3];
            if (consumidos.has(nonce))
                return { valid: false };
            const userId = Buffer.from(partes[1], 'base64url').toString();
            if (userId.length !== 36)
                return { valid: false };
            return { valid: true, userId, nonce, exp };
        }
        catch {
            return { valid: false };
        }
    }
    /** Chamado quando o 2FA conclui: o mesmo token não abre uma segunda sessão. */
    static consumir(nonce, exp) {
        const agora = Math.floor(Date.now() / 1000);
        limparConsumidos(agora);
        consumidos.set(nonce, exp);
    }
}
exports.TwoFactorPendingService = TwoFactorPendingService;
TwoFactorPendingService.TTL_SEGUNDOS = TTL_SEGUNDOS;
//# sourceMappingURL=twoFactorPendingService.js.map