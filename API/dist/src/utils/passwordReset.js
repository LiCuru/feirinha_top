"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createPasswordResetToken = createPasswordResetToken;
exports.verifyPasswordResetToken = verifyPasswordResetToken;
exports.markTokenAsUsed = markTokenAsUsed;
const crypto_1 = __importDefault(require("crypto"));
const prismaClient_1 = require("../prismaClient");
// Token format: base64url(userId).base64url(expiryEpoch).base64url(HMAC(userId.expiry))
// The actual token is sent to user; we store SHA-256 hash in database
const b64url = (buf) => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
const fromB64url = (str) => Buffer.from(str.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString();
function getSecret() {
    const secret = process.env.PASSWORD_RESET_SECRET || process.env.EMAIL_VERIFY_SECRET; // fallback if not set
    if (!secret) {
        throw new Error('PASSWORD_RESET_SECRET/EMAIL_VERIFY_SECRET não está configurado');
    }
    return secret;
}
function hashToken(token) {
    return crypto_1.default.createHash('sha256').update(token).digest('hex');
}
async function createPasswordResetToken(userId, ttlSeconds = 60 * 60) {
    const exp = Math.floor(Date.now() / 1000) + ttlSeconds; // default 1 hour
    // Add random nonce to make token unique even for same user/time
    const nonce = crypto_1.default.randomBytes(8).toString('hex');
    const header = `${userId}.${exp}.${nonce}`;
    const sig = crypto_1.default.createHmac('sha256', getSecret()).update(header).digest();
    const token = `${b64url(Buffer.from(String(userId)))}.${b64url(Buffer.from(String(exp)))}.${b64url(Buffer.from(nonce))}.${b64url(sig)}`;
    // Store hash in database
    const tokenHash = hashToken(token);
    const expiresAt = new Date(exp * 1000);
    await prismaClient_1.prisma.passwordResetToken.create({
        data: {
            usuario_id: userId,
            token_hash: tokenHash,
            expires_at: expiresAt,
        }
    });
    return token;
}
async function verifyPasswordResetToken(token) {
    try {
        const parts = token.split('.');
        if (parts.length !== 4)
            return { valid: false, reason: 'Formato de token inválido' };
        // Hash the token to look it up in database
        const tokenHash = hashToken(token);
        // Check database for token
        const dbToken = await prismaClient_1.prisma.passwordResetToken.findUnique({
            where: { token_hash: tokenHash }
        });
        if (!dbToken) {
            return { valid: false, reason: 'Token não encontrado ou inválido' };
        }
        // Check if token was already used
        if (dbToken.used_at) {
            return { valid: false, reason: 'Token já foi utilizado' };
        }
        // Check if token is expired
        if (new Date() > dbToken.expires_at) {
            return { valid: false, reason: 'Token expirado' };
        }
        // Verify HMAC signature
        const userIdStr = fromB64url(parts[0]);
        const expStr = fromB64url(parts[1]);
        const nonceStr = fromB64url(parts[2]);
        const sigB64 = parts[3];
        const header = `${userIdStr}.${expStr}.${nonceStr}`;
        const expectedSig = b64url(crypto_1.default.createHmac('sha256', getSecret()).update(header).digest());
        if (expectedSig !== sigB64)
            return { valid: false, reason: 'Assinatura inválida' };
        const userId = parseInt(userIdStr, 10); // Parse as number
        if (!userId || isNaN(userId))
            return { valid: false, reason: 'ID inválido' };
        // Verify userId matches database record
        if (userId !== dbToken.usuario_id) {
            return { valid: false, reason: 'Token não corresponde ao usuário' };
        }
        return { valid: true, userId };
    }
    catch (e) {
        return { valid: false, reason: e.message };
    }
}
// Mark a token as used to prevent reuse
async function markTokenAsUsed(token) {
    const tokenHash = hashToken(token);
    await prismaClient_1.prisma.passwordResetToken.updateMany({
        where: {
            token_hash: tokenHash,
            used_at: null // Only update if not already used
        },
        data: {
            used_at: new Date()
        }
    });
}
//# sourceMappingURL=passwordReset.js.map