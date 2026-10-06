"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.createPasswordResetToken = createPasswordResetToken;
exports.verifyPasswordResetToken = verifyPasswordResetToken;
exports.markTokenAsUsed = markTokenAsUsed;
exports.consumeToken = consumeToken;
exports.verifyAndConsumeToken = verifyAndConsumeToken;
exports.revokePasswordResetToken = revokePasswordResetToken;
exports.revokeAllUserPasswordResetTokens = revokeAllUserPasswordResetTokens;
exports.getPasswordResetTokenStatus = getPasswordResetTokenStatus;
const crypto = __importStar(require("crypto"));
const prismaClient_1 = require("../../prismaClient");
// Password Reset Token Security:
// - O token entregue por e-mail é `<id da linha>.<segredo>`: o id localiza UMA
//   linha, o segredo (32 bytes aleatórios) é o que se confere.
// - No banco fica só `s256:` + HMAC-SHA256(pepper, segredo) — nunca o segredo.
// - Uso único (consumo atômico) e validade de 1 hora.
//
// Por que não Argon2 aqui: Argon2 existe para segredos FRACOS (senhas), onde
// encarecer cada tentativa é a defesa. Um segredo de 256 bits aleatórios não é
// adivinhável nem com hash rápido. O desenho anterior rodava Argon2id de 64 MB
// contra TODOS os tokens válidos do sistema a cada tentativa — um pedido com
// token qualquer custava dezenas de megabytes por token pendente, sem login.
const PREFIXO = 's256:';
/**
 * Pepper opcional (ARGON2_PEPPER, nome herdado): segredo da aplicação que entra
 * no hash, para um dump do banco sozinho não permitir nem conferir um token.
 */
function getPepper() {
    return process.env.ARGON2_PEPPER || '';
}
function hashSegredo(segredo) {
    return PREFIXO + crypto.createHmac('sha256', getPepper()).update(segredo).digest('hex');
}
function iguais(a, b) {
    const x = Buffer.from(a);
    const y = Buffer.from(b);
    return x.length === y.length && crypto.timingSafeEqual(x, y);
}
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/**
 * Create a password reset token
 * @param userId - User ID for whom to create the token
 * @param ttlSeconds - Time to live in seconds (default: 1 hour)
 * @returns The token string to send to user via email
 */
async function createPasswordResetToken(userId, ttlSeconds = 60 * 60) {
    const id = crypto.randomUUID();
    const segredo = crypto.randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000);
    // Store only the hash in database (never store the actual token)
    await prismaClient_1.prisma.passwordResetToken.create({
        data: {
            id,
            usuario_id: userId,
            token: hashSegredo(segredo),
            expires_at: expiresAt,
        }
    });
    return `${id}.${segredo}`;
}
/**
 * Verify a password reset token (does NOT consume it — see consumeToken).
 * @param token - The token string from the user
 * @returns Object with validity status, userId, and tokenId
 */
async function verifyPasswordResetToken(token) {
    try {
        const ponto = typeof token === 'string' ? token.indexOf('.') : -1;
        if (ponto < 0 || token.length > 128) {
            return { valid: false, reason: 'Formato de token inválido' };
        }
        const id = token.slice(0, ponto);
        const segredo = token.slice(ponto + 1);
        if (!UUID_RE.test(id) || segredo.length < 40 || segredo.length > 50) {
            return { valid: false, reason: 'Formato de token inválido' };
        }
        // Uma linha, pela chave primária — nada de varrer os tokens do sistema.
        const linha = await prismaClient_1.prisma.passwordResetToken.findUnique({
            where: { id },
            select: { id: true, usuario_id: true, token: true, expires_at: true, used_at: true, revoked: true }
        });
        if (!linha || linha.used_at || linha.revoked || linha.expires_at <= new Date()) {
            return { valid: false, reason: 'Token não encontrado, já utilizado ou expirado' };
        }
        if (!iguais(linha.token, hashSegredo(segredo))) {
            return { valid: false, reason: 'Token inválido ou já utilizado' };
        }
        return { valid: true, userId: linha.usuario_id, tokenId: linha.id };
    }
    catch (error) {
        console.error('[PasswordReset] Verification error:', error?.message ?? error);
        return { valid: false, reason: 'Erro ao verificar token' };
    }
}
/**
 * Mark a token as used to prevent reuse
 * @param tokenId - The database ID of the token to mark as used
 */
async function markTokenAsUsed(tokenId) {
    await prismaClient_1.prisma.passwordResetToken.update({
        where: { id: tokenId },
        data: { used_at: new Date() }
    });
}
/**
 * Consumo ATÔMICO: só uma chamada concorrente consegue marcar a linha (o
 * `used_at: null` no where é a trava). Devolve false se outra já consumiu.
 */
async function consumeToken(tokenId) {
    const { count } = await prismaClient_1.prisma.passwordResetToken.updateMany({
        where: { id: tokenId, used_at: null, revoked: false, expires_at: { gt: new Date() } },
        data: { used_at: new Date() }
    });
    return count === 1;
}
/**
 * Convenience function: Verify and mark token as used in one operation
 * Use this in password reset flow to prevent race conditions
 */
async function verifyAndConsumeToken(token) {
    const result = await verifyPasswordResetToken(token);
    if (result.valid && result.tokenId) {
        if (!(await consumeToken(result.tokenId))) {
            return { valid: false, reason: 'Token inválido ou já utilizado' };
        }
        return { valid: true, userId: result.userId };
    }
    return { valid: false, reason: result.reason };
}
/**
 * Revoke a specific password reset token
 * @param tokenId - The database ID of the token to revoke
 * @param revokerUserId - The user performing the revocation (admin or user)
 */
async function revokePasswordResetToken(tokenId, revokerUserId) {
    try {
        const token = await prismaClient_1.prisma.passwordResetToken.findFirst({
            where: {
                id: tokenId,
                revoked: false,
                used_at: null
            }
        });
        if (!token) {
            return false;
        }
        await prismaClient_1.prisma.passwordResetToken.update({
            where: { id: tokenId },
            data: {
                revoked: true,
                revoked_by: revokerUserId,
                revoked_at: new Date()
            }
        });
        console.log(`[PasswordReset] Token ${tokenId} revoked by user ${revokerUserId}`);
        return true;
    }
    catch (error) {
        console.error('[PasswordReset] Error revoking token:', error);
        return false;
    }
}
/**
 * Revoke all pending password reset tokens for a user
 * Useful when user successfully resets password or for security concerns
 * @param userId - The user whose tokens to revoke
 * @param revokerUserId - The user performing the revocation
 */
async function revokeAllUserPasswordResetTokens(userId, revokerUserId) {
    try {
        const now = new Date();
        const result = await prismaClient_1.prisma.passwordResetToken.updateMany({
            where: {
                usuario_id: userId,
                revoked: false,
                used_at: null,
                expires_at: { gt: now }
            },
            data: {
                revoked: true,
                revoked_by: revokerUserId,
                revoked_at: now
            }
        });
        if (result.count > 0) {
            console.log(`[PasswordReset] Revoked ${result.count} tokens for user ${userId} by ${revokerUserId}`);
        }
        return result.count;
    }
    catch (error) {
        console.error('[PasswordReset] Error revoking user tokens:', error);
        return 0;
    }
}
/**
 * Get token status for audit purposes
 * @param tokenId - The database ID of the token
 */
async function getPasswordResetTokenStatus(tokenId) {
    const token = await prismaClient_1.prisma.passwordResetToken.findUnique({
        where: { id: tokenId },
        select: {
            id: true,
            usuario_id: true,
            expires_at: true,
            used_at: true,
            revoked: true,
            revoked_by: true,
            revoked_at: true,
            created_at: true
        }
    });
    if (!token) {
        return { exists: false };
    }
    let status;
    if (token.used_at) {
        status = 'used';
    }
    else if (token.revoked) {
        status = 'revoked';
    }
    else if (token.expires_at < new Date()) {
        status = 'expired';
    }
    else {
        status = 'valid';
    }
    return {
        exists: true,
        status,
        userId: token.usuario_id,
        createdAt: token.created_at,
        expiresAt: token.expires_at,
        usedAt: token.used_at || undefined,
        revokedAt: token.revoked_at || undefined,
        revokedBy: token.revoked_by || undefined
    };
}
//# sourceMappingURL=passwordResetService.js.map