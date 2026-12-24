import { nomeDaFeirinha } from '../../utils/nomeDaFeirinha';
import speakeasy from 'speakeasy';
import { cifrarSemente, conferirTotp } from '../../utils/semente2fa';
import QRCode from 'qrcode';
import bcrypt from 'bcrypt';
import { randomInt } from 'crypto';
import { prisma } from '../../prismaClient';
import { ValidationError, UnauthorizedError, NotFoundError } from '../../middleware/errorHandler';
import {
    getTwoFactorEnabled,
    getTwoFactorStatus,
    setMobileEnabled,
    setMobileRequired,
} from './twoFactorHistoryService';

interface SetupTwoFactorResult {
    secret: string;
    qrCodeUrl: string;
    backupCodes: string[];
}

interface VerifyTwoFactorOptions {
    usuarioId: string;
    token: string;
    deviceDetailId?: string;
    ipCountry?: string;
    ipRegion?: string;
    ipCity?: string;
    userAgent?: string;
}

export interface TwoFactorAttemptResult {
    id: string;
    usuario_id: string;
    device_detail_id: string | null;
    attempt_type: string;
    success: boolean;
    created_at: Date;
    failure_reason: string | null;
}

export class TwoFactorService {
    
    /**
     * Generate a new TOTP secret and QR code for 2FA setup
     */
    static async setupTwoFactor(
        usuarioId: string, 
        email: string,
        deviceDetailId?: string
    ): Promise<SetupTwoFactorResult & { attemptId: string }> {
        // Check if user exists
        const user = await prisma.usuario.findUnique({
            where: { id: usuarioId }
        });

        if (!user) {
            throw new NotFoundError('Usuário não encontrado');
        }

        // Generate secret
        const secret = speakeasy.generateSecret({
            name: `${nomeDaFeirinha()} (${email})`,
            issuer: nomeDaFeirinha(),
            length: 32
        });

        if (!secret.base32) {
            throw new Error('Failed to generate 2FA secret');
        }

        // Generate QR code
        const qrCodeUrl = await QRCode.toDataURL(secret.otpauth_url || '');

        // Generate 10 backup codes
        const backupCodes: string[] = [];
        const hashedBackupCodes: string[] = [];
        
        for (let i = 0; i < 10; i++) {
            const code = this.generateBackupCode();
            backupCodes.push(code);
            const hashedCode = await bcrypt.hash(code, 10);
            hashedBackupCodes.push(hashedCode);
        }

        // Store secret and backup codes (not yet enabled)
        await prisma.usuario.update({
            where: { id: usuarioId },
            data: {
                two_factor_secret: cifrarSemente(secret.base32),
                two_factor_backup_codes: JSON.stringify(hashedBackupCodes),
            }
        });

        // Log setup attempt with device detail
        const attempt = await prisma.twoFactorAttempt.create({
            data: {
                usuario_id: usuarioId,
                device_detail_id: deviceDetailId || null,
                attempt_type: 'setup',
                success: true
            }
        });

        return {
            secret: secret.base32,
            qrCodeUrl,
            backupCodes,
            attemptId: attempt.id
        };
    }

    /**
     * Verify TOTP token and enable 2FA
     * Returns the attempt ID for linking to sessao_detail
     */
    static async verifyAndEnableTwoFactor(options: VerifyTwoFactorOptions): Promise<{ attemptId: string }> {
        const { usuarioId, token, deviceDetailId } = options;

        const user = await prisma.usuario.findUnique({
            where: { id: usuarioId },
            select: {
                id: true,
                two_factor_secret: true,
            }
        });

        if (!user) {
            throw new NotFoundError('Usuário não encontrado');
        }

        if (!user.two_factor_secret) {
            throw new ValidationError('2FA não foi configurado. Execute o setup primeiro.');
        }

        // Verify TOTP token
        // ±30 s de folga de relógio; o código aceito não vale de novo (A07-9).
        const verified = await conferirTotp(usuarioId, user.two_factor_secret, token);

        // Log verification attempt with device detail
        const attempt = await prisma.twoFactorAttempt.create({
            data: {
                usuario_id: usuarioId,
                device_detail_id: deviceDetailId || null,
                attempt_type: 'verify',
                success: verified,
                failure_reason: verified ? null : 'Invalid TOTP token'
            }
        });

        if (!verified) {
            throw new UnauthorizedError('Código 2FA inválido');
        }

        // Enable mobile 2FA (write history row)
        await setMobileEnabled(usuarioId, true, usuarioId);

        return { attemptId: attempt.id };
    }

    /**
     * Verify TOTP token during login
     * Returns the attempt ID for linking to sessao_detail
     */
    static async verifyTwoFactorLogin(options: VerifyTwoFactorOptions): Promise<{ 
        success: boolean; 
        attemptId: string;
        method: 'totp' | 'backup_code';
    }> {
        const { usuarioId, token, deviceDetailId } = options;

        const user = await prisma.usuario.findUnique({
            where: { id: usuarioId },
            select: {
                id: true,
                two_factor_secret: true,
                two_factor_backup_codes: true
            }
        });

        if (!user) {
            throw new NotFoundError('Usuário não encontrado');
        }

        const twoFactorEnabled = await getTwoFactorEnabled(usuarioId);
        if (!twoFactorEnabled || !user.two_factor_secret) {
            throw new ValidationError('2FA não está habilitado');
        }

        // Try TOTP verification first
        const verified = await conferirTotp(usuarioId, user.two_factor_secret, token);

        let method: 'totp' | 'backup_code' = 'totp';
        let successful = verified;

        // If TOTP fails, try backup codes
        if (!verified) {
            const backupCodeVerified = await this.verifyBackupCode(usuarioId, token, deviceDetailId);
            successful = backupCodeVerified;
            if (backupCodeVerified) {
                method = 'backup_code';
            }
        }

        // Log login verification attempt with device detail
        const attempt = await prisma.twoFactorAttempt.create({
            data: {
                usuario_id: usuarioId,
                device_detail_id: deviceDetailId || null,
                attempt_type: method === 'backup_code' ? 'backup_code_login' : 'login',
                success: successful,
                failure_reason: successful ? null : 'Invalid 2FA token'
            }
        });

        if (!successful) {
            throw new UnauthorizedError('Código 2FA inválido');
        }

        return { 
            success: successful, 
            attemptId: attempt.id,
            method 
        };
    }

    /**
     * Emite um código de uso único por e-mail (6 dígitos, 10 minutos) e
     * invalida os anteriores ainda não usados. Serve ao login com 2FA por
     * e-mail, à redefinição de senha e à desativação do 2FA por e-mail — o
     * mesmo código, conferido por `conferirCodigo('email')`.
     */
    static async emitirOtpPorEmail(user: { id: string; email: string }): Promise<void> {
        await prisma.twoFactorEmailOtp.updateMany({
            where: { usuario_id: user.id, used_at: null },
            data:  { used_at: new Date() },
        });

        // CSPRNG — nunca Math.random para um segredo.
        const code = String(randomInt(100000, 1000000));
        const codeHash = await bcrypt.hash(code, 10);
        const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

        await prisma.twoFactorEmailOtp.create({
            data: { usuario_id: user.id, code_hash: codeHash, expires_at: expiresAt },
        });

        const { sendTwoFactorOtpEmail } = await import('../infra/emailService');
        await sendTwoFactorOtpEmail(user.email, code);
    }

    /**
     * Confere um código do 2º fator FORA do login — redefinição de senha e
     * desativação do 2FA (2026-10-13). `mobile` aceita o código do
     * aplicativo (TOTP) ou um código de backup, que é consumido; `email`
     * aceita o último OTP enviado e ainda válido, que é marcado como usado.
     * Não registra tentativa nem bloqueia: isso é de quem chama.
     */
    static async conferirCodigo(
        usuarioId: string,
        metodo: 'mobile' | 'email',
        codigo: string,
    ): Promise<{ ok: boolean; metodoUsado?: 'totp' | 'backup_code' | 'email_otp' }> {
        const token = String(codigo ?? '').trim();
        if (!token || token.length > 64) return { ok: false };

        if (metodo === 'email') {
            const otp = await prisma.twoFactorEmailOtp.findFirst({
                where:   { usuario_id: usuarioId, used_at: null, expires_at: { gt: new Date() } },
                orderBy: { created_at: 'desc' },
            });
            if (!otp || !(await bcrypt.compare(token, otp.code_hash))) return { ok: false };
            await prisma.twoFactorEmailOtp.update({ where: { id: otp.id }, data: { used_at: new Date() } });
            return { ok: true, metodoUsado: 'email_otp' };
        }

        const user = await prisma.usuario.findUnique({
            where:  { id: usuarioId },
            select: { two_factor_secret: true },
        });
        if (!user?.two_factor_secret) return { ok: false };

        const totpOk = await conferirTotp(usuarioId, user.two_factor_secret, token);
        if (totpOk) return { ok: true, metodoUsado: 'totp' };

        if (await this.verifyBackupCode(usuarioId, token)) return { ok: true, metodoUsado: 'backup_code' };
        return { ok: false };
    }

    /**
     * Verify a backup code and remove it after use
     */
    static async verifyBackupCode(
        usuarioId: string, 
        code: string,
        deviceDetailId?: string
    ): Promise<boolean> {
        const user = await prisma.usuario.findUnique({
            where: { id: usuarioId },
            select: {
                two_factor_backup_codes: true
            }
        });

        if (!user || !user.two_factor_backup_codes) {
            return false;
        }

        try {
            const backupCodes = JSON.parse(user.two_factor_backup_codes) as string[];
            
            // Check each backup code
            for (let i = 0; i < backupCodes.length; i++) {
                const isMatch = await bcrypt.compare(code, backupCodes[i]);
                
                if (isMatch) {
                    // Remove used backup code
                    backupCodes.splice(i, 1);
                    
                    await prisma.usuario.update({
                        where: { id: usuarioId },
                        data: {
                            two_factor_backup_codes: JSON.stringify(backupCodes)
                        }
                    });
                    
                    // Log backup code usage with device detail
                    await prisma.twoFactorAttempt.create({
                        data: {
                            usuario_id: usuarioId,
                            device_detail_id: deviceDetailId || null,
                            attempt_type: 'backup_code_used',
                            success: true
                        }
                    });
                    
                    return true;
                }
            }
            
            return false;
        } catch (error) {
            console.error('Error verifying backup code:', error);
            return false;
        }
    }

    /**
     * Disable 2FA for a user.
     * Returns the attempt ID for linking to sessao_detail.
     */
    static async disableTwoFactor(
        usuarioId: string,
        deviceDetailId?: string
    ): Promise<{ attemptId: string }> {
        const user = await prisma.usuario.findUnique({
            where: { id: usuarioId },
            select: { id: true }
        });

        if (!user) {
            throw new NotFoundError('Usuário não encontrado');
        }

        const twoFactorEnabled = await getTwoFactorEnabled(usuarioId);
        if (!twoFactorEnabled) {
            throw new ValidationError('2FA não está habilitado');
        }

        await setMobileEnabled(usuarioId, false, usuarioId);
        await prisma.usuario.update({
            where: { id: usuarioId },
            data: {
                two_factor_secret: null,
                two_factor_backup_codes: null
            }
        });

        const attempt = await prisma.twoFactorAttempt.create({
            data: {
                usuario_id: usuarioId,
                device_detail_id: deviceDetailId || null,
                attempt_type: 'disable',
                success: true
            }
        });

        return { attemptId: attempt.id };
    }

    /**
     * Regenerate backup codes
     */
    static async regenerateBackupCodes(usuarioId: string): Promise<string[]> {
        const userExists = await prisma.usuario.findUnique({
            where: { id: usuarioId },
            select: { id: true }
        });

        if (!userExists) {
            throw new NotFoundError('Usuário não encontrado');
        }

        const twoFactorEnabled = await getTwoFactorEnabled(usuarioId);
        if (!twoFactorEnabled) {
            throw new ValidationError('2FA não está habilitado');
        }

        // Generate new backup codes
        const backupCodes: string[] = [];
        const hashedBackupCodes: string[] = [];
        
        for (let i = 0; i < 10; i++) {
            const code = this.generateBackupCode();
            backupCodes.push(code);
            const hashedCode = await bcrypt.hash(code, 10);
            hashedBackupCodes.push(hashedCode);
        }

        // Update backup codes
        await prisma.usuario.update({
            where: { id: usuarioId },
            data: {
                two_factor_backup_codes: JSON.stringify(hashedBackupCodes)
            }
        });

        return backupCodes;
    }

    /**
     * Check if user has 2FA enabled
     */
    static async isTwoFactorEnabled(usuarioId: string): Promise<boolean> {
        return getTwoFactorEnabled(usuarioId);
    }

    /**
     * Get 2FA status for user
     */
    static async getTwoFactorStatus(usuarioId: string): Promise<{
        enabled: boolean;
        required: boolean;
        backupCodesRemaining: number;
    }> {
        const user = await prisma.usuario.findUnique({
            where: { id: usuarioId },
            select: { two_factor_backup_codes: true }
        });

        if (!user) {
            throw new NotFoundError('Usuário não encontrado');
        }

        const { enabled, required } = await getTwoFactorStatus(usuarioId);

        let backupCodesRemaining = 0;
        if (user.two_factor_backup_codes) {
            try {
                const codes = JSON.parse(user.two_factor_backup_codes) as string[];
                backupCodesRemaining = codes.length;
            } catch (error) {
                console.error('Error parsing backup codes:', error);
            }
        }

        return { enabled, required, backupCodesRemaining };
    }

    /**
     * Generate a random backup code (8 characters, alphanumeric)
     */
    private static generateBackupCode(): string {
        const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
        let code = '';
        // CSPRNG: código de backup é segredo de login — Math.random é previsível.
        for (let i = 0; i < 8; i++) {
            code += chars.charAt(randomInt(chars.length));
        }
        return code;
    }

    /**
     * Request 2FA account recovery.
     * Sends a signed recovery link to the user's email.
     * Silent fail when the email is not found or 2FA is not enabled (prevents enumeration).
     */
    static async requestTwoFactorRecovery(email: string): Promise<void> {
        const user = await prisma.usuario.findUnique({
            where: { email },
            select: { id: true, email: true }
        });

        if (!user) return;
        const twoFactorEnabled = await getTwoFactorEnabled(user.id);
        if (!twoFactorEnabled) {
            return;
        }

        // Teto por CONTA (A07-3, 2026-12-21): cada pedido novo cancela o link
        // anterior, e o limite era só por IP — quem soubesse o e-mail ficava
        // cancelando o link da dona. No máximo 3 pedidos a cada 24 h; acima
        // disso nada acontece (e o link que já foi enviado continua valendo).
        const pedidosRecentes = await prisma.twoFactorAttempt.count({
            where: { usuario_id: user.id, attempt_type: 'recovery_request', created_at: { gt: new Date(Date.now() - 24 * 60 * 60 * 1000) } },
        });
        if (pedidosRecentes >= 3) return;

        // Expire any existing pending recovery records for this user
        await prisma.twoFactorRecovery.updateMany({
            where: { usuario_id: user.id, status: 'pending' },
            data:  { status: 'expired' }
        });

        // Generate a cryptographically secure random token (32 bytes → URL-safe base64)
        const crypto = await import('crypto');
        const rawToken = crypto.randomBytes(32).toString('base64url');

        // Hash the token with bcrypt before storing (never store the plain token)
        const tokenHash = await bcrypt.hash(rawToken, 12);

        const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

        const registro = await prisma.twoFactorRecovery.create({
            data: {
                usuario_id: user.id,
                token_hash: tokenHash,
                expires_at: expiresAt,
                status: 'pending',
            },
            select: { id: true },
        });

        await prisma.twoFactorAttempt.create({
            data: {
                usuario_id:      user.id,
                device_detail_id: null,
                attempt_type:    'recovery_request',
                success:         true,
            }
        });

        const frontendBaseUrl = (process.env.FRONTEND_BASE_URL || 'http://localhost:5173').replace(/\/$/, '');
        // O link leva o id da linha + o segredo (A07-3): a conferência vai direto
        // à linha certa e faz UMA comparação, em vez de comparar com todas as
        // recuperações pendentes do sistema.
        const recoveryUrl = `${frontendBaseUrl}/2fa-recovery?token=${registro.id}.${rawToken}`;

        try {
            const { sendTwoFactorRecoveryEmail } = await import('../infra/emailService');
            await sendTwoFactorRecoveryEmail(user.email, recoveryUrl);
        } catch (err) {
            console.error('[2FA Recovery] Failed to send recovery email:', err);
        }

        // Sem o link no log (2026-10-21): o token de recuperação vale uma
        // desativação do 2FA; quem lê o log não pode usá-lo.
        console.log(`[2FA Recovery] requested for ${email}`);
    }

    /**
     * Verify a 2FA recovery token and disable 2FA.
     * The token comes from the recovery email link.
     * The user must also supply their account password as an additional security layer.
     */
    static async verifyTwoFactorRecovery(token: string, senha: string): Promise<{
        success: boolean;
        message: string;
    }> {
        // Formato `<id da linha>.<segredo>` (A07-3). Antes: bcrypt contra TODAS
        // as recuperações pendentes do sistema a cada tentativa, sem login.
        const [registroId, segredo] = String(token ?? '').split('.', 2);
        const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
        const candidato = registroId && segredo && UUID.test(registroId) && segredo.length <= 100
            ? await prisma.twoFactorRecovery.findFirst({
                where: { id: registroId, status: 'pending', expires_at: { gt: new Date() } },
                select: { id: true, usuario_id: true, token_hash: true, created_at: true },
            })
            : null;
        const matchedRecord = candidato && (await bcrypt.compare(segredo, candidato.token_hash)) ? candidato : null;

        if (!matchedRecord) {
            throw new UnauthorizedError('Token de recuperação inválido ou expirado');
        }

        const userId = matchedRecord.usuario_id;

        const user = await prisma.usuario.findUnique({
            where: { id: userId },
            select: { id: true, email: true }
        });

        if (!user) throw new ValidationError('2FA não está habilitado para este usuário');
        const twoFactorEnabled = await getTwoFactorEnabled(userId);
        if (!twoFactorEnabled) {
            throw new ValidationError('2FA não está habilitado para este usuário');
        }

        const { PasswordService } = require('./passwordService');
        const latestPassword = await PasswordService.getLatestPassword(userId);

        if (!latestPassword?.senha_hash) {
            throw new ValidationError('Usuário não possui senha configurada');
        }

        const passwordValid = await PasswordService.verifyPassword(senha, latestPassword.senha_hash);
        if (!passwordValid) {
            await prisma.twoFactorAttempt.create({
                data: {
                    usuario_id:       userId,
                    device_detail_id: null,
                    attempt_type:     'recovery_verify',
                    success:          false,
                    failure_reason:   'Invalid password',
                }
            });
            // Senha errada queima o link na terceira vez (A07-3): este era um
            // lugar para adivinhar a senha sem nunca bloquear a conta.
            const erros = await prisma.twoFactorAttempt.count({
                where: { usuario_id: userId, attempt_type: 'recovery_verify', success: false, created_at: { gte: matchedRecord.created_at } },
            });
            if (erros >= 3) {
                await prisma.twoFactorRecovery.updateMany({ where: { id: matchedRecord.id, status: 'pending' }, data: { status: 'expired' } });
                throw new UnauthorizedError('Muitas tentativas com a senha errada. Peça um novo link de recuperação.');
            }
            throw new UnauthorizedError('Senha incorreta');
        }

        const now = new Date();

        await prisma.$transaction(async (tx) => {
            // Disable 2FA and wipe all 2FA data
            await tx.usuario.update({
                where: { id: userId },
                data: {
                    two_factor_secret:            null,
                    two_factor_backup_codes:      null,
                    two_factor_used_backup_codes: null,
                    two_factor_recovery_token:    null,
                    two_factor_recovery_expires:  null,
                }
            });

            // Write history rows — disable both mobile and email 2FA
            const now2 = new Date();
            await tx.usuarioTwoFactorMobileEnabled.create({
                data: { usuario_id: userId, enabled: false, cancelled_by: userId, cancelled_at: now2 },
            });
            // A EXIGÊNCIA (mobile_required) fica como está (2026-10-21): a
            // recuperação desliga o 2FA de hoje, não a política da conta.
            // Com required=true o próximo login cai em requiresTwoFactorSetup
            // e a pessoa reconfigura — antes a exigência sumia em silêncio.
            await tx.usuarioTwoFactorEmailEnabled.create({
                data: { usuario_id: userId, enabled: false, cancelled_by: userId, cancelled_at: now2 },
            });

            // Mark this recovery record as completed
            await tx.twoFactorRecovery.update({
                where: { id: matchedRecord!.id },
                data: { status: 'completed', completed_at: now }
            });

            // Expire any remaining pending recovery records for this user
            await tx.twoFactorRecovery.updateMany({
                where:  { usuario_id: userId, status: 'pending' },
                data:   { status: 'expired' }
            });

            // Revoke all active sessions
            await tx.sessao.updateMany({
                where: { usuario_id: userId, revoked: false },
                data:  { revoked: true, revoked_at: now, revoked_reason: '2fa_recovery' }
            });

            await tx.twoFactorAttempt.create({
                data: {
                    usuario_id:       userId,
                    device_detail_id: null,
                    attempt_type:     'recovery_verify',
                    success:          true,
                }
            });
        });

        return {
            success: true,
            message: '2FA desativado com sucesso. Por segurança, todas as sessões ativas foram encerradas. Faça login novamente.'
        };
    }

    /**
     * Check recovery status for a user
     */
    static async getRecoveryStatus(userId: string): Promise<{
        hasPendingRecovery: boolean;
        pendingRecoveryExpiry?: Date;
    }> {
        const pendingRecovery = await prisma.twoFactorRecovery.findFirst({
            where: {
                usuario_id: userId,
                status: 'pending',
                expires_at: { gt: new Date() }
            },
            select: {
                expires_at: true
            }
        });

        return {
            hasPendingRecovery: !!pendingRecovery,
            pendingRecoveryExpiry: pendingRecovery?.expires_at
        };
    }
}
