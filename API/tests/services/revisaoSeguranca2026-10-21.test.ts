// tests/services/revisaoSeguranca2026-10-21.test.ts — regressões da revisão de
// segurança de 2026-10-21 (docs/REVISAO_SEGURANCA_2026-10-21.md). Cada bloco
// leva o identificador do achado e testa o ABUSO: passa quando ele deixa de
// funcionar.
import request from 'supertest';
import bcrypt from 'bcrypt';
import speakeasy from 'speakeasy';
import { randomUUID } from 'crypto';
import { describe, it, expect, afterAll, jest } from '@jest/globals';
import { app } from '../test-app';
import { TestSetup } from '../setup';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { setTwoFactorEnabled, getMobileEnabled, setEmailTwoFactorEnabled, setMobileRequired, getMobileRequired } from '../../src/services/auth/twoFactorHistoryService';
import { TwoFactorService } from '../../src/services/auth/twoFactorService';
import { problemasDeConfiguracao, segredoWebhookOpenFinanceServe } from '../../src/utils/configGuard';
import { OpenFinanceService } from '../../src/services/marketplace/openFinanceService';

// Resend de mentira: captura o HTML que seria enviado (classe, para funcionar com `new`).
jest.mock('resend', () => {
    const send = jest.fn(async () => ({ data: { id: 'x' }, error: null }));
    return { __send: send, Resend: class { emails = { send }; } };
});
// eslint-disable-next-line @typescript-eslint/no-require-imports
const sendMock = (require('resend') as { __send: jest.Mock }).__send;
import { sendLoginAlertEmail, sendPasswordChangedEmail } from '../../src/services/infra/emailService';

const SENHA = 'Senha123!';
const DEVICE_HEADER = JSON.stringify({ user_agent: 'Test Agent', device_type: 'test', screen_resolution: '1920x1080', screen_color_depth: 24, pixel_ratio: 1 });
const auth = (token: string) => ({ Authorization: `Bearer ${token}`, 'x-device-info': DEVICE_HEADER });
const TOTP_SECRET = 'JBSWY3DPEHPK3PXP';
const codigoDoApp = () => speakeasy.totp({ secret: TOTP_SECRET, encoding: 'base32' });

const criados: string[] = [];
async function novaConta(tag: string) {
    const u = await createUserWithPassword({ email: `revseg21-${tag}-${randomUUID()}@example.com`, senha: SENHA, email_validado: true });
    criados.push(u.id);
    return u;
}
async function ativarTotp(userId: string) {
    await setTwoFactorEnabled(userId, true, userId);
    await prisma.usuario.update({ where: { id: userId }, data: { two_factor_secret: TOTP_SECRET, two_factor_backup_codes: '[]' } });
}
const comEnv = async (vars: Record<string, string | undefined>, fn: () => unknown | Promise<unknown>) => {
    const antes: Record<string, string | undefined> = {};
    for (const k of Object.keys(vars)) { antes[k] = process.env[k]; if (vars[k] === undefined) delete process.env[k]; else process.env[k] = vars[k]; }
    try { return await fn(); } finally {
        for (const k of Object.keys(antes)) { if (antes[k] === undefined) delete process.env[k]; else process.env[k] = antes[k]; }
    }
};

afterAll(async () => { await TestSetup.clearDatabase(); });

describe('A1 — reconfigurar o 2FA e trocar os códigos de backup exigem o código do aparelho', () => {
    it('POST /auth/2fa/setup com TOTP ativo: só senha → 400; código errado → 401; código certo → 200 e o segredo muda', async () => {
        const u = await novaConta('setup');
        await ativarTotp(u.id);
        const token = await TestSetup.createTestSession(u.id);

        await request(app).post('/auth/2fa/setup').set(auth(token)).send({ senha: SENHA }).expect(400);
        // Nada mudou: segredo igual, 2FA segue ligado.
        const antes = await prisma.usuario.findUniqueOrThrow({ where: { id: u.id }, select: { two_factor_secret: true } });
        expect(antes.two_factor_secret).toBe(TOTP_SECRET);
        expect(await getMobileEnabled(u.id)).toBe(true);

        await request(app).post('/auth/2fa/setup').set(auth(token)).send({ senha: SENHA, codigo: '000000' }).expect(401);
        expect(await getMobileEnabled(u.id)).toBe(true);

        const ok = await request(app).post('/auth/2fa/setup').set(auth(token)).send({ senha: SENHA, codigo: codigoDoApp() }).expect(200);
        expect(ok.body.secret).toBeTruthy();
        expect(ok.body.secret).not.toBe(TOTP_SECRET);
    });

    it('POST /auth/2fa/setup sem TOTP ativo continua só com a senha (primeira configuração)', async () => {
        const u = await novaConta('setup-novo');
        const token = await TestSetup.createTestSession(u.id);
        const r = await request(app).post('/auth/2fa/setup').set(auth(token)).send({ senha: SENHA }).expect(200);
        expect(r.body.backupCodes).toHaveLength(10);
    });

    it('POST /auth/2fa/regenerate-backup-codes: sem código → 400; errado → 401; certo → 10 códigos novos', async () => {
        const u = await novaConta('regen');
        await ativarTotp(u.id);
        const token = await TestSetup.createTestSession(u.id);
        await request(app).post('/auth/2fa/regenerate-backup-codes').set(auth(token)).send({ senha: SENHA }).expect(400);
        await request(app).post('/auth/2fa/regenerate-backup-codes').set(auth(token)).send({ senha: SENHA, codigo: '000000' }).expect(401);
        const r = await request(app).post('/auth/2fa/regenerate-backup-codes').set(auth(token)).send({ senha: SENHA, codigo: codigoDoApp() }).expect(200);
        expect(r.body.backupCodes).toHaveLength(10);
    });
});

describe('B2 — apagar a conta e confiar no aparelho não valem só com a sessão', () => {
    it('DELETE /auth/me: sem senha → 400; senha errada → 401; certa → 200', async () => {
        const u = await novaConta('apagar');
        const token = await TestSetup.createTestSession(u.id);
        await request(app).delete('/auth/me').set(auth(token)).send({}).expect(400);
        await request(app).delete('/auth/me').set(auth(token)).send({ senha: 'Errada123!' }).expect(401);
        const antes = await prisma.usuario.findUniqueOrThrow({ where: { id: u.id }, select: { exclusao_solicitada_em: true } });
        expect(antes.exclusao_solicitada_em).toBeNull();
        await request(app).delete('/auth/me').set(auth(token)).send({ senha: SENHA }).expect(200);
    });

    it('POST /auth/trust-device: sessão recém-criada → 200; sessão antiga → 403', async () => {
        const u = await novaConta('trust');
        const token = await TestSetup.createTestSession(u.id);
        await request(app).post('/auth/trust-device').set(auth(token)).expect(200);

        const u2 = await novaConta('trust-velho');
        const token2 = await TestSetup.createTestSession(u2.id);
        await prisma.sessao.updateMany({ where: { usuario_id: u2.id }, data: { created_at: new Date(Date.now() - 20 * 60_000) } });
        await request(app).post('/auth/trust-device').set(auth(token2)).expect(403);
        expect(await prisma.usuarioTrustedDevice.count({ where: { usuario_id: u2.id } })).toBe(0);
    });
});

describe('M1 — e-mails de alerta escapam o que vem do cliente', () => {
    it('user-agent com HTML chega escapado nos dois avisos', async () => {
        await comEnv({ RESEND_API_KEY: 'teste', SMTP_HOST: undefined }, async () => {
            // resetMocks do jest.config zera a implementação antes de cada teste.
            sendMock.mockReset();
            sendMock.mockImplementation(async () => ({ data: { id: 'x' }, error: null }));
            const ua = '<a href="https://evil.example">clique</a>';
            await sendLoginAlertEmail('x@example.com', { ip: '1.2.3.4<b>', userAgent: ua, timestamp: new Date() });
            await sendPasswordChangedEmail('x@example.com', { ip: null, userAgent: ua, timestamp: new Date(), origem: 'perfil', recuperarUrl: 'https://app.example/?forgot=1' });
            expect(sendMock).toHaveBeenCalledTimes(2);
            for (const chamada of sendMock.mock.calls as any[]) {
                const html = String(chamada[0].html);
                expect(html).not.toContain('<a href="https://evil.example">');
                expect(html).toContain('&lt;a href=&quot;https://evil.example&quot;&gt;');
            }
            expect(String((sendMock.mock.calls as any[])[0][0].html)).toContain('1.2.3.4&lt;b&gt;');
        });
    });
});

describe('M2 — teto por conta no código 2FA por e-mail', () => {
    it('segundo pedido em menos de um minuto → 429 (com os limitadores ligados)', async () => {
        const u = await novaConta('otp');
        await setEmailTwoFactorEnabled(u.id, true, u.id);
        const token = await TestSetup.createTestSession(u.id);
        await comEnv({ ENABLE_RATE_LIMIT: 'true' }, async () => {
            await request(app).post('/auth/2fa/email/request-otp').set(auth(token)).send({}).expect(200);
            await request(app).post('/auth/2fa/email/request-otp').set(auth(token)).send({}).expect(429);
        });
    });
});

describe('B1 — recuperação de 2FA não apaga a exigência de 2FA da conta', () => {
    it('depois de verifyTwoFactorRecovery, mobile_required continua true', async () => {
        const u = await novaConta('recovery');
        await ativarTotp(u.id);
        await setMobileRequired(u.id, true, u.id);
        const plain = 'TOKEN-DE-TESTE-' + randomUUID();
        await prisma.twoFactorRecovery.create({ data: { usuario_id: u.id, token_hash: await bcrypt.hash(plain, 10), status: 'pending', expires_at: new Date(Date.now() + 3600_000) } });
        const r = await TwoFactorService.verifyTwoFactorRecovery(plain, SENHA);
        expect(r.success).toBe(true);
        expect(await getMobileEnabled(u.id)).toBe(false);
        expect(await getMobileRequired(u.id)).toBe(true);
    });
});

describe('Webhook Open Finance — segredo de exemplo não vale', () => {
    it('placeholder ou curto é "não configurado"; em produção derruba o boot', async () => {
        expect(segredoWebhookOpenFinanceServe('troque-este-segredo-por-um-valor-aleatorio-longo')).toBe(false);
        expect(segredoWebhookOpenFinanceServe('curto')).toBe(false);
        expect(segredoWebhookOpenFinanceServe('a'.repeat(32))).toBe(true);
        await comEnv({ OPEN_FINANCE_WEBHOOK_SEGREDO: 'troque-este-segredo-por-um-valor-aleatorio-longo' }, async () => {
            await expect(OpenFinanceService.receberWebhook('deadbeef', '{}', {})).rejects.toMatchObject({ message: 'Webhook não configurado' });
        });
        const problemas = problemasDeConfiguracao({
            NODE_ENV: 'production', TURNSTILE_SECRET_KEY: 'x', FRONTEND_BASE_URL: 'x', EMAIL_VERIFY_SECRET: 'x',
            PAGAMENTO_OPEN_FINANCE_ATIVO: 'true', OPEN_FINANCE_WEBHOOK_SEGREDO: 'troque-este-segredo',
        } as NodeJS.ProcessEnv);
        expect(problemas.some((p) => p.includes('OPEN_FINANCE_WEBHOOK_SEGREDO'))).toBe(true);
    });
});

describe('Corpo com Content-Type inesperado não vira 500', () => {
    it('POST /register text/plain → 400', async () => {
        const r = await request(app).post('/register').set('Content-Type', 'text/plain').send('x');
        expect(r.status).toBe(400);
    });
});
