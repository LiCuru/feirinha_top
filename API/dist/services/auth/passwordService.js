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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PasswordService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const bcrypt = __importStar(require("bcrypt"));
const argon2_1 = __importDefault(require("argon2"));
const passwordResetService_1 = require("./passwordResetService");
const deviceDetailService_1 = require("../security/deviceDetailService");
const activityLogService_1 = require("../security/activityLogService");
const crypto_1 = __importDefault(require("crypto"));
/**
 * Formatos de `usuario_password.senha_hash` (2026-09-10):
 *   `a2p$<argon2id>` — Argon2id sobre HMAC-SHA256(PASSWORD_PEPPER, senha). O
 *                      pepper mora só no ambiente: um dump do banco sem ele
 *                      não permite nem tentar quebrar as senhas. O HMAC em hex
 *                      (64 chars) também elimina o limite de 72 bytes do bcrypt.
 *   `a2$<argon2id>`  — Argon2id sem pepper (ambiente sem PASSWORD_PEPPER).
 *   `$2a$/$2b$...`   — bcrypt legado (custo 10, sem pepper). Continua sendo
 *                      verificado; no primeiro login válido a linha é
 *                      re-hasheada no formato novo, sem mexer no histórico.
 * O prefixo diz como verificar; sem ele não haveria como saber se um hash
 * Argon2 foi feito com ou sem pepper.
 */
const PREFIXO_ARGON_PEPPER = 'a2p$';
const PREFIXO_ARGON = 'a2$';
// Parâmetros OWASP-compatíveis (64 MiB, 3 iterações) — os mesmos dos tokens de
// sessão, para o custo de um login ser previsível na máquina do piloto.
const ARGON2_OPCOES = { type: argon2_1.default.argon2id, memoryCost: 65536, timeCost: 3, parallelism: 4 };
function pepperDeSenha() {
    return (process.env.PASSWORD_PEPPER ?? '').trim();
}
function aplicarPepper(senha, pepper) {
    return crypto_1.default.createHmac('sha256', pepper).update(senha, 'utf8').digest('hex');
}
class PasswordService {
    static senhaTemporariaExpirada(linha) {
        return linha.is_one_time && Date.now() - linha.created_at.getTime() > this.ONE_TIME_TTL_HORAS * 60 * 60 * 1000;
    }
    /**
     * A senha atual da conta é temporária? Enquanto for, a sessão só serve
     * para trocá-la (trava em authenticateSession) — antes isso era só um
     * aviso na resposta do login, que um cliente podia ignorar.
     */
    static async exigeTrocaDeSenha(userId) {
        const atual = await prismaClient_1.prisma.usuarioPassword.findFirst({
            where: { usuario_id: userId },
            orderBy: { created_at: 'desc' },
            select: { is_one_time: true },
        });
        return atual?.is_one_time === true;
    }
    /** Hash no formato atual: Argon2id, com pepper quando o ambiente tem um. */
    static async hashPassword(password) {
        const pepper = pepperDeSenha();
        if (pepper)
            return PREFIXO_ARGON_PEPPER + await argon2_1.default.hash(aplicarPepper(password, pepper), ARGON2_OPCOES);
        return PREFIXO_ARGON + await argon2_1.default.hash(password, ARGON2_OPCOES);
    }
    /** Verifica em qualquer formato gravado (ver tabela acima). Nunca lança. */
    static async verifyPassword(password, hash) {
        try {
            if (hash.startsWith(PREFIXO_ARGON_PEPPER)) {
                const pepper = pepperDeSenha();
                if (!pepper) {
                    console.error('[PasswordService] hash com pepper mas PASSWORD_PEPPER não está no ambiente — login impossível até restaurar o segredo');
                    return false;
                }
                return await argon2_1.default.verify(hash.slice(PREFIXO_ARGON_PEPPER.length), aplicarPepper(password, pepper));
            }
            if (hash.startsWith(PREFIXO_ARGON)) {
                return await argon2_1.default.verify(hash.slice(PREFIXO_ARGON.length), password);
            }
            // Legado bcrypt.
            return await bcrypt.compare(password, hash);
        }
        catch {
            return false;
        }
    }
    /** O hash já está no formato atual (Argon2id + pepper, quando há pepper)? */
    static hashAtualizado(hash) {
        return pepperDeSenha() ? hash.startsWith(PREFIXO_ARGON_PEPPER) : hash.startsWith(PREFIXO_ARGON);
    }
    /**
     * Re-hash transparente: a senha acabou de ser confirmada, então dá para
     * regravar a MESMA linha no formato atual (bcrypt → Argon2id, ou Argon2id
     * sem pepper → com pepper). Em lugar, sem linha nova: o histórico de
     * "últimas 5" não é consumido por uma troca de formato. Best-effort.
     */
    static async atualizarFormatoSeNecessario(passwordRowId, password, hashAtual) {
        if (this.hashAtualizado(hashAtual))
            return;
        try {
            const novo = await this.hashPassword(password);
            await prismaClient_1.prisma.usuarioPassword.update({ where: { id: passwordRowId }, data: { senha_hash: novo } });
        }
        catch (e) {
            console.error(`[PasswordService] re-hash falhou (linha ${passwordRowId}): ${e?.message}`);
        }
    }
    /**
     * Create a new password record for a user
     * @param userId - The user ID
     * @param password - The plain text password to hash
     * @param deviceDetailId - Optional: existing device_detail ID to link
     * @param deviceFingerprintHash - Optional: fingerprint hash to find existing device
     */
    static async createPassword(userId, password, deviceDetailId, deviceFingerprintHash, 
    /** Who is setting the password. Defaults to the user themselves. */
    createdBy) {
        const hashedPassword = await this.hashPassword(password);
        const data = {
            usuario_id: userId,
            senha_hash: hashedPassword,
            created_by: createdBy ?? userId,
        };
        if (deviceDetailId) {
            data.device_detail_id = deviceDetailId;
        }
        else if (deviceFingerprintHash) {
            const device = await deviceDetailService_1.DeviceDetailService.findByHash(deviceFingerprintHash);
            if (device) {
                data.device_detail_id = device.id;
            }
        }
        return prismaClient_1.prisma.usuarioPassword.create({ data });
    }
    /**
     * Get the latest password for a user.
     */
    static async getLatestPassword(userId) {
        return prismaClient_1.prisma.usuarioPassword.findFirst({
            where: { usuario_id: userId },
            orderBy: { created_at: 'desc' },
            select: {
                id: true,
                usuario_id: true,
                senha_hash: true,
                device_detail_id: true,
                created_by: true,
                is_one_time: true,
                created_at: true,
            },
        });
    }
    /**
     * Get password history for a user
     */
    static async getPasswordHistory(userId, count = this.PASSWORD_HISTORY_COUNT) {
        return prismaClient_1.prisma.usuarioPassword.findMany({
            where: { usuario_id: userId },
            orderBy: { created_at: 'desc' },
            take: count
        });
    }
    /**
     * Check if a password has been used recently
     */
    static async isPasswordReused(userId, newPassword) {
        const history = await this.getPasswordHistory(userId);
        for (const oldPassword of history) {
            if (await this.verifyPassword(newPassword, oldPassword.senha_hash)) {
                return true;
            }
        }
        return false;
    }
    /**
     * Verify user credentials (email + password)
     */
    static async verifyCredentials(email, senha) {
        const user = await prismaClient_1.prisma.usuario.findUnique({
            where: { email },
            select: {
                id: true,
                email: true,
                username_slug: true,
                email_validado: true
            }
        });
        if (!user) {
            return null;
        }
        const password = await this.getLatestPassword(user.id);
        if (!password) {
            return null;
        }
        const valid = await this.verifyPassword(senha, password.senha_hash);
        if (!valid) {
            return null;
        }
        // Login válido é o único momento em que a senha em claro está à mão:
        // migra o hash legado para o formato atual sem pedir nada à pessoa.
        await this.atualizarFormatoSeNecessario(password.id, senha, password.senha_hash);
        return {
            id: user.id,
            email: user.email,
            username_slug: user.username_slug,
            email_validado: user.email_validado,
            requiresPasswordChange: password.is_one_time,
        };
    }
    /**
     * Update user password (requires current password)
     */
    static async updatePassword(userId, passwordData) {
        const user = await prismaClient_1.prisma.usuario.findUnique({
            where: { id: userId }
        });
        if (!user) {
            throw new errorHandler_1.NotFoundError('Usuário não encontrado');
        }
        const latestPassword = await this.getLatestPassword(userId);
        if (!latestPassword) {
            throw new errorHandler_1.NotFoundError('Usuário não encontrado');
        }
        // Verify current password
        const valid = await this.verifyPassword(passwordData.senhaAtual, latestPassword.senha_hash);
        if (!valid) {
            throw new errorHandler_1.ValidationError('Senha atual incorreta');
        }
        // Check if new password matches any recent passwords
        if (await this.isPasswordReused(userId, passwordData.novaSenha)) {
            throw new errorHandler_1.ValidationError('Esta senha já foi utilizada recentemente. Por favor, escolha uma senha diferente.');
        }
        // Create new password record
        await this.createPassword(userId, passwordData.novaSenha);
        return {
            message: 'Senha alterada com sucesso'
        };
    }
    /**
     * Change password (alias for updatePassword)
     */
    static async changePassword(userId, passwordData) {
        return this.updatePassword(userId, passwordData);
    }
    /**
     * Resolve or create a device_detail record from a DeviceInfo object.
     * Returns the device_detail id, or null if device info is absent.
     */
    static async resolveDeviceDetailId(deviceInfo) {
        if (!deviceInfo?.userAgent)
            return null;
        try {
            const fingerprintHash = crypto_1.default
                .createHash('sha256')
                .update([
                deviceInfo.userAgent,
                deviceInfo.deviceType ?? '',
                deviceInfo.screenResolution ?? '',
                deviceInfo.screenColorDepth != null ? String(deviceInfo.screenColorDepth) : '',
                deviceInfo.pixelRatio != null ? String(deviceInfo.pixelRatio) : '',
            ].join('|'))
                .digest('hex');
            const device = await deviceDetailService_1.DeviceDetailService.findOrCreate(fingerprintHash, deviceInfo);
            return device.id;
        }
        catch {
            return null;
        }
    }
    /**
     * Request password reset (sends email with reset link).
     * Records a password_reset_attempt row with device_detail_asking_id.
     */
    static async requestPasswordReset(email, deviceInfo) {
        const user = await prismaClient_1.prisma.usuario.findUnique({ where: { email } });
        const askingDeviceId = await this.resolveDeviceDetailId(deviceInfo);
        if (!user) {
            // Record the failed attempt (user not found) — still return success to caller
            // so we don't leak whether the email exists.
            const failedAttempt = await prismaClient_1.prisma.passwordResetAttempt.create({
                data: {
                    email,
                    success: false,
                    ip_address: deviceInfo?.ip ?? null,
                    failure_reason: 'user_not_found',
                    device_detail_asking_id: askingDeviceId,
                }
            });
            // Still log even without a user id — omit usuarioId so the call is skipped.
            // (ActivityLogService requires usuarioId; unknown-email attempts are covered by login_attempt instead.)
            void failedAttempt;
            return { message: 'Se o email existir, um link de recuperação será enviado' };
        }
        const token = await (0, passwordResetService_1.createPasswordResetToken)(user.id);
        const resetAttempt = await prismaClient_1.prisma.passwordResetAttempt.create({
            data: {
                usuario_id: user.id,
                email,
                success: true,
                ip_address: deviceInfo?.ip ?? null,
                device_detail_asking_id: askingDeviceId,
            }
        });
        activityLogService_1.ActivityLogService.logActivity({
            usuarioId: user.id,
            ipAddress: deviceInfo?.ip ?? null,
            httpMethod: 'POST',
            endpoint: '/auth/reset-password-request',
            statusCode: 200,
            touchedTables: [{ tableName: 'password_reset_attempt', rowId: resetAttempt.id, operation: 'create' }],
        }).catch(() => { });
        const exposto = process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging';
        const frontendBaseUrl = (process.env.FRONTEND_BASE_URL || (exposto ? '' : 'http://localhost:5173')).trim().replace(/\/$/, '');
        if (!frontendBaseUrl)
            throw new Error('FRONTEND_BASE_URL não está configurado');
        const resetUrl = `${frontendBaseUrl}/reset-password?token=${encodeURIComponent(token)}`;
        try {
            const { sendPasswordResetEmail } = await Promise.resolve().then(() => __importStar(require('../infra/emailService')));
            await sendPasswordResetEmail(email, resetUrl);
            console.log(`✅ Password reset email sent to ${email}`);
        }
        catch (error) {
            console.error(`❌ Failed to send password reset email to ${email}:`, error?.message ?? error);
        }
        // O token só existe no e-mail. Ele nunca volta na resposta nem vai
        // para o log, em ambiente nenhum: a instância de desenvolvimento já
        // esteve exposta por túnel, e devolver o token aqui era "trocar a
        // senha de qualquer conta sabendo só o e-mail".
        return {
            message: 'Se o email existir, um link de recuperação será enviado',
        };
    }
    /**
     * Set a one-time (temporary) password for a user, assigned by an admin.
     * The user will be forced to change it on next login.
     */
    static async setOneTimePassword(targetUserId, adminId) {
        const user = await prismaClient_1.prisma.usuario.findUnique({ where: { id: targetUserId } });
        if (!user)
            throw new errorHandler_1.NotFoundError('Usuário não encontrado');
        // Generate a secure random temporary password: 12 chars, alphanumeric + specials
        const chars = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789@$!%*?&';
        let temporaryPassword = '';
        const buf = crypto_1.default.randomBytes(12);
        for (let i = 0; i < 12; i++) {
            temporaryPassword += chars[buf[i] % chars.length];
        }
        // Guarantee at least one uppercase, one lowercase, one digit, one special
        const upper = 'ABCDEFGHJKMNPQRSTUVWXYZ';
        const lower = 'abcdefghjkmnpqrstuvwxyz';
        const digit = '23456789';
        const special = '@$!%*?&';
        const pick = (s) => s[crypto_1.default.randomInt(s.length)];
        const arr = temporaryPassword.split('');
        arr[0] = pick(upper);
        arr[1] = pick(lower);
        arr[2] = pick(digit);
        arr[3] = pick(special);
        // Shuffle
        for (let i = arr.length - 1; i > 0; i--) {
            const j = crypto_1.default.randomInt(i + 1);
            [arr[i], arr[j]] = [arr[j], arr[i]];
        }
        temporaryPassword = arr.join('');
        const hashedPassword = await this.hashPassword(temporaryPassword);
        await prismaClient_1.prisma.$transaction(async (tx) => {
            // Insert the one-time password record.
            await tx.usuarioPassword.create({
                data: {
                    usuario_id: targetUserId,
                    senha_hash: hashedPassword,
                    created_by: adminId,
                    is_one_time: true,
                },
            });
            // Clear 2FA so the user can log in with only the OTP.
            // They will need to re-enable 2FA themselves after changing their password.
            await tx.usuario.update({
                where: { id: targetUserId },
                data: {
                    two_factor_secret: null,
                    two_factor_backup_codes: null,
                },
            });
            const nowPwd = new Date();
            await tx.usuarioTwoFactorMobileEnabled.create({
                data: { usuario_id: targetUserId, enabled: false, cancelled_by: adminId, cancelled_at: nowPwd },
            });
            await tx.usuarioTwoFactorEmailEnabled.create({
                data: { usuario_id: targetUserId, enabled: false, cancelled_by: adminId, cancelled_at: nowPwd },
            });
        });
        return { temporaryPassword };
    }
    /**
     * Generate password reset token (alias for requestPasswordReset)
     */
    static async generatePasswordResetToken(email, deviceInfo) {
        return this.requestPasswordReset(email, deviceInfo);
    }
    /**
     * Reset password with token (no current password required).
     * Records a password_reset_attempt row with device_detail_confirmation_id.
     * @param userId       - Resolved from the validated token
     * @param newPassword  - The new plain-text password
     * @param email        - Email of the user (for the attempt record)
     * @param deviceInfo   - Device that submitted the token
     */
    static async resetPassword(userId, newPassword, email, deviceInfo, 
    /**
     * Roda DEPOIS das validações (senha repetida) e ANTES de gravar: é onde
     * o controller consome o token de reset. Assim uma senha recusada não
     * queima o link, e um link já consumido não grava senha.
     */
    antesDeGravar) {
        const user = await prismaClient_1.prisma.usuario.findUnique({ where: { id: userId } });
        if (!user) {
            throw new errorHandler_1.NotFoundError('Usuário não encontrado');
        }
        const confirmationDeviceId = await this.resolveDeviceDetailId(deviceInfo);
        const attemptEmail = email ?? user.email;
        if (await this.isPasswordReused(userId, newPassword)) {
            const failedReset = await prismaClient_1.prisma.passwordResetAttempt.create({
                data: {
                    usuario_id: userId,
                    email: attemptEmail,
                    success: false,
                    ip_address: deviceInfo?.ip ?? null,
                    failure_reason: 'password_reused',
                    device_detail_confirmation_id: confirmationDeviceId,
                }
            });
            activityLogService_1.ActivityLogService.logActivity({
                usuarioId: userId,
                ipAddress: deviceInfo?.ip ?? null,
                httpMethod: 'POST',
                endpoint: '/auth/reset-password',
                statusCode: 400,
                touchedTables: [{ tableName: 'password_reset_attempt', rowId: failedReset.id, operation: 'create' }],
            }).catch(() => { });
            throw new errorHandler_1.ValidationError('Esta senha já foi utilizada recentemente. Por favor, escolha uma senha diferente.');
        }
        if (antesDeGravar)
            await antesDeGravar();
        await this.createPassword(userId, newPassword);
        const successReset = await prismaClient_1.prisma.passwordResetAttempt.create({
            data: {
                usuario_id: userId,
                email: attemptEmail,
                success: true,
                ip_address: deviceInfo?.ip ?? null,
                device_detail_confirmation_id: confirmationDeviceId,
            }
        });
        activityLogService_1.ActivityLogService.logActivity({
            usuarioId: userId,
            ipAddress: deviceInfo?.ip ?? null,
            httpMethod: 'POST',
            endpoint: '/auth/reset-password',
            statusCode: 200,
            touchedTables: [{ tableName: 'password_reset_attempt', rowId: successReset.id, operation: 'create' }],
        }).catch(() => { });
        return { message: 'Senha redefinida com sucesso' };
    }
}
exports.PasswordService = PasswordService;
PasswordService.PASSWORD_HISTORY_COUNT = 5;
/**
 * Validade da senha temporária entregue por uma administradora. Depois
 * disso ela não abre mais login: uma senha "de uso único" que valia para
 * sempre era uma segunda senha permanente parada num chat ou num papel.
 */
PasswordService.ONE_TIME_TTL_HORAS = 24;
//# sourceMappingURL=passwordService.js.map