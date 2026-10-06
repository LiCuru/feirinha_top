"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createEmailVerifyToken = createEmailVerifyToken;
exports.verifyEmailVerifyToken = verifyEmailVerifyToken;
exports.marcaDoCadastro = marcaDoCadastro;
exports.marcaDoCadastroConfere = marcaDoCadastroConfere;
const crypto_1 = __importDefault(require("crypto"));
// Token format: base64url(userId).base64url(expiryEpoch)[.base64url(senhaId)].base64url(HMAC)
// No DB storage required; verification checks signature and expiry.
//
// `senhaId` (opcional) amarra o link à linha de `usuario_password` que foi
// gravada NAQUELE cadastro. Ao confirmar, é essa a senha que fica — as outras
// da conta ainda não verificada são descartadas (ver UserService.confirmarEmail).
// Sem a amarra, quem recadastrasse o e-mail de outra pessoa com a própria senha
// herdava a conta quando a dona clicasse no link.
const b64url = (buf) => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
const fromB64url = (str) => Buffer.from(str.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString();
function getSecret() {
    const secret = process.env.EMAIL_VERIFY_SECRET;
    if (!secret) {
        throw new Error('EMAIL_VERIFY_SECRET não está configurado');
    }
    return secret;
}
function assinaturasIguais(a, b) {
    const x = Buffer.from(a);
    const y = Buffer.from(b);
    return x.length === y.length && crypto_1.default.timingSafeEqual(x, y);
}
function createEmailVerifyToken(userId, ttlSeconds = 60 * 60 * 24, senhaId) {
    const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
    const header = senhaId ? `${userId}.${exp}.${senhaId}` : `${userId}.${exp}`;
    const sig = crypto_1.default.createHmac('sha256', getSecret()).update(header).digest();
    const partes = [b64url(Buffer.from(String(userId))), b64url(Buffer.from(String(exp)))];
    if (senhaId)
        partes.push(b64url(Buffer.from(senhaId)));
    partes.push(b64url(sig));
    return partes.join('.');
}
function verifyEmailVerifyToken(token) {
    try {
        const parts = token.split('.');
        if (parts.length !== 3 && parts.length !== 4)
            return { valid: false, reason: 'Formato de token inválido' };
        const userIdStr = fromB64url(parts[0]);
        const expStr = fromB64url(parts[1]);
        const senhaId = parts.length === 4 ? fromB64url(parts[2]) : null;
        const sigB64 = parts[parts.length - 1];
        const header = senhaId ? `${userIdStr}.${expStr}.${senhaId}` : `${userIdStr}.${expStr}`;
        const expectedSig = b64url(crypto_1.default.createHmac('sha256', getSecret()).update(header).digest());
        if (!assinaturasIguais(expectedSig, sigB64))
            return { valid: false, reason: 'Assinatura inválida' };
        const exp = parseInt(expStr, 10);
        if (!Number.isFinite(exp) || Math.floor(Date.now() / 1000) > exp) {
            return { valid: false, reason: 'Token expirado' };
        }
        // userIdStr is a UUID string
        if (!userIdStr || userIdStr.length !== 36)
            return { valid: false, reason: 'ID inválido' };
        if (senhaId !== null && senhaId.length !== 36)
            return { valid: false, reason: 'ID inválido' };
        return { valid: true, userId: userIdStr, senhaId };
    }
    catch (e) {
        return { valid: false, reason: e.message };
    }
}
/**
 * Marca do navegador que fez o cadastro (cookie httpOnly `cadastro`): quem
 * abre o link de verificação NO MESMO navegador onde digitou a senha não
 * precisa digitá-la de novo. Em outro navegador a confirmação pede a senha —
 * é o que impede a dona do e-mail de validar, sem saber, um cadastro feito por
 * outra pessoa com outra senha.
 */
function marcaDoCadastro(senhaId) {
    return b64url(crypto_1.default.createHmac('sha256', getSecret()).update(`cadastro:${senhaId}`).digest());
}
function marcaDoCadastroConfere(cookie, senhaId) {
    return typeof cookie === 'string' && cookie.length < 128 && assinaturasIguais(cookie, marcaDoCadastro(senhaId));
}
//# sourceMappingURL=emailVerificationService.js.map