import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { randomUUID } from 'crypto';
import { Request } from 'express';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { TestSetup } from '../setup';
import { TwoFactorPendingService } from '../../src/services/auth/twoFactorPendingService';
import { metodosDeSegundoFator } from '../../src/services/auth/twoFactorHistoryService';
import { GoogleAuthService } from '../../src/services/auth/googleAuthService';
import { UserService } from '../../src/services/user/userService';
import { PasswordService } from '../../src/services/auth/passwordService';
import { marcaDoCadastro, marcaDoCadastroConfere, createEmailVerifyToken, verifyEmailVerifyToken } from '../../src/services/auth/emailVerificationService';
import { problemasDeConfiguracao } from '../../src/utils/configGuard';
import { verifyCaptcha } from '../../src/services/infra/captchaService';
import { PushService } from '../../src/services/infra/pushService';
import { ImageService } from '../../src/services/content/imageService';
import { getClientIP } from '../../src/utils/getClientIP';
import { isConsentExempt } from '../../src/middleware/sessionAuth';
import { GrupoService } from '../../src/services/grupo/grupoService';
import { GrupoMemberService } from '../../src/services/grupo/grupoMemberService';
import { GrupoRepasseService } from '../../src/services/marketplace/grupoRepasseService';

// ── About this suite ─────────────────────────────────────────────────────────
// Regressões da revisão de segurança de 2026-10-06
// (docs/REVISAO_SEGURANCA_2026-10-06.md → docs/CORRECOES_SEGURANCA_2026-10-06.md).
// Cada bloco leva o identificador do achado e testa o ABUSO descrito nele: o
// teste passa quando o abuso deixa de funcionar. As regras de pedido/pagamento
// (ALT-4, ALT-5, MED-16) estão em pagamentoManual.test.ts, junto das fixtures
// de venda; o token de redefinição (MED-14) em passwordReset.test.ts.

const SENHA = 'Senha123!';
const criados: string[] = [];
async function novaConta(tag: string, opts: { email_validado?: boolean } = {}) {
    const u = await createUserWithPassword({ email: `revseg-${tag}-${randomUUID()}@example.com`, senha: SENHA, email_validado: opts.email_validado ?? true });
    criados.push(u.id);
    return u;
}
const comEnv = async (vars: Record<string, string | undefined>, fn: () => unknown | Promise<unknown>) => {
    const antes: Record<string, string | undefined> = {};
    for (const k of Object.keys(vars)) { antes[k] = process.env[k]; if (vars[k] === undefined) delete process.env[k]; else process.env[k] = vars[k]; }
    try { return await fn(); } finally {
        for (const k of Object.keys(antes)) { if (antes[k] === undefined) delete process.env[k]; else process.env[k] = antes[k]; }
    }
};

afterAll(async () => {
    await prisma.grupo.deleteMany({ where: { created_by: { in: criados } } });
    // Logins de teste deixam login_attempt (FK restrita): a limpeza padrão das
    // contas @example.com cuida da ordem.
    await TestSetup.clearDatabase();
});

describe('ALT-1 — a 2ª etapa do login exige a prova da 1ª', () => {
    const uid = randomUUID();

    it('token emitido confere; adulterado, de outra conta ou vencido não', () => {
        const t = TwoFactorPendingService.emitir(uid);
        expect(TwoFactorPendingService.verificar(t)).toMatchObject({ valid: true, userId: uid });

        const partes = t.split('.');
        const outroUid = Buffer.from(randomUUID()).toString('base64url');
        expect(TwoFactorPendingService.verificar([partes[0], outroUid, ...partes.slice(2)].join('.')).valid).toBe(false);
        expect(TwoFactorPendingService.verificar(t.slice(0, -2) + 'xx').valid).toBe(false);
        expect(TwoFactorPendingService.verificar(TwoFactorPendingService.emitir(uid, -1)).valid).toBe(false);
        for (const lixo of [undefined, null, '', 'a.b.c', 42, 'x'.repeat(600)]) {
            expect(TwoFactorPendingService.verificar(lixo).valid).toBe(false);
        }
    });

    it('depois de consumido, o mesmo token não vale de novo', () => {
        const t = TwoFactorPendingService.emitir(uid);
        const v = TwoFactorPendingService.verificar(t);
        TwoFactorPendingService.consumir(v.nonce!, v.exp!);
        expect(TwoFactorPendingService.verificar(t).valid).toBe(false);
        // Outro token da mesma conta continua valendo.
        expect(TwoFactorPendingService.verificar(TwoFactorPendingService.emitir(uid)).valid).toBe(true);
    });

    it('um token de verificação de e-mail não serve de token de etapa pendente', () => {
        expect(TwoFactorPendingService.verificar(createEmailVerifyToken(uid, 600)).valid).toBe(false);
    });

    it('código por e-mail só para quem o ativou e não está sob a exigência do aplicativo', () => {
        expect(metodosDeSegundoFator({ mobileEnabled: true, mobileRequired: false, emailEnabled: false })).toEqual(['mobile']);
        expect(metodosDeSegundoFator({ mobileEnabled: true, mobileRequired: false, emailEnabled: true })).toEqual(['mobile', 'email']);
        expect(metodosDeSegundoFator({ mobileEnabled: false, mobileRequired: false, emailEnabled: true })).toEqual(['email']);
        // Conta administrativa (app obrigatório): o e-mail não rebaixa o 2FA.
        expect(metodosDeSegundoFator({ mobileEnabled: true, mobileRequired: true, emailEnabled: true })).toEqual(['mobile']);
    });

    it('login com senha certa numa conta com 2FA devolve o token, não a sessão', async () => {
        const u = await novaConta('2fa');
        await prisma.usuario.update({ where: { id: u.id }, data: { two_factor_secret: 'JBSWY3DPEHPK3PXP' } });
        const { setMobileEnabled } = await import('../../src/services/auth/twoFactorHistoryService');
        await setMobileEnabled(u.id, true, u.id);
        const r: any = await UserService.login(u.email, SENHA, { userAgent: 'jest', ip: '203.0.113.9' } as any);
        expect(r.requiresTwoFactor).toBe(true);
        expect(r.sessionToken).toBeUndefined();
        expect(TwoFactorPendingService.verificar(r.twoFactorToken)).toMatchObject({ valid: true, userId: u.id });
    });
});

describe('ALT-2 — cadastro alheio não vira conta de quem cadastrou', () => {
    it('Google valida a conta não verificada E descarta a senha que estava nela', async () => {
        const vitima = await novaConta('google', { email_validado: false }); // "atacante" cadastrou com SENHA
        const antes = await prisma.usuarioPassword.count({ where: { usuario_id: vitima.id } });
        expect(antes).toBe(1);

        const r = await GoogleAuthService.encontrarOuCriarUsuario({ sub: 'g-1', email: vitima.email, email_verified: true, nome: null });
        expect(r).toEqual({ usuarioId: vitima.id, criado: false });

        const depois = await prisma.usuario.findUnique({ where: { id: vitima.id }, select: { email_validado: true } });
        expect(depois?.email_validado).toBe(true);
        // A senha do "atacante" não existe mais: login por senha é impossível.
        expect(await prisma.usuarioPassword.count({ where: { usuario_id: vitima.id } })).toBe(0);
        await expect(UserService.login(vitima.email, SENHA, { userAgent: 'jest' } as any)).rejects.toThrow();
    });

    it('conta já verificada: o Google NÃO mexe na senha da dona', async () => {
        const dona = await novaConta('google-ok', { email_validado: true });
        await GoogleAuthService.encontrarOuCriarUsuario({ sub: 'g-2', email: dona.email, email_verified: true, nome: null });
        expect(await prisma.usuarioPassword.count({ where: { usuario_id: dona.id } })).toBe(1);
    });

    it('link de verificação sem prova da senha não confirma (401 SENHA_NECESSARIA)', async () => {
        const u = await novaConta('verif', { email_validado: false });
        const senhaId = (await UserService.senhaAtualId(u.id))!;
        await expect(UserService.confirmarEmail(u.id, senhaId, { senha: null, mesmoNavegador: () => false }))
            .rejects.toMatchObject({ statusCode: 401, code: 'SENHA_NECESSARIA' });
        await expect(UserService.confirmarEmail(u.id, senhaId, { senha: 'Errada123!', mesmoNavegador: () => false }))
            .rejects.toMatchObject({ statusCode: 401, code: 'SENHA_INCORRETA' });
        const row = await prisma.usuario.findUnique({ where: { id: u.id }, select: { email_validado: true } });
        expect(row?.email_validado).toBe(false);
    });

    it('recadastro por outra pessoa: a dona confirma com a senha DELA e a outra senha some', async () => {
        const email = `revseg-recad-${randomUUID()}@example.com`;
        const dona: any = await UserService.createUser({ email, senha: 'SenhaDaDona1!' });
        criados.push(dona.id);
        const atacante: any = await UserService.createUser({ email, senha: 'SenhaDoAtacante1!' });
        expect(atacante.recadastro).toBe(true);
        expect(atacante.id).toBe(dona.id);
        expect(await prisma.usuarioPassword.count({ where: { usuario_id: dona.id } })).toBe(2);

        // O link do recadastro (amarrado à senha do atacante) não abre com a senha da dona.
        await expect(UserService.confirmarEmail(dona.id, atacante.senha_id, { senha: 'SenhaDaDona1!', mesmoNavegador: () => false }))
            .rejects.toMatchObject({ code: 'SENHA_INCORRETA' });

        // O link dela, com a senha dela, confirma — e só a senha dela fica.
        await UserService.confirmarEmail(dona.id, dona.senha_id, { senha: 'SenhaDaDona1!', mesmoNavegador: () => false });
        const linhas = await prisma.usuarioPassword.findMany({ where: { usuario_id: dona.id }, select: { id: true } });
        expect(linhas.map((l) => l.id)).toEqual([dona.senha_id]);
        await expect(UserService.login(email, 'SenhaDoAtacante1!', { userAgent: 'jest' } as any)).rejects.toThrow();

        // Depois de confirmada, o link do atacante é inerte (idempotente, não troca senha).
        await UserService.confirmarEmail(dona.id, atacante.senha_id, { senha: 'SenhaDoAtacante1!', mesmoNavegador: () => false });
        expect(await prisma.usuarioPassword.count({ where: { usuario_id: dona.id } })).toBe(1);
    });

    it('o navegador que cadastrou confirma sem digitar a senha; a marca de outro cadastro não serve', async () => {
        const u = await novaConta('cookie', { email_validado: false });
        const senhaId = (await UserService.senhaAtualId(u.id))!;
        const cookie = marcaDoCadastro(senhaId);
        expect(marcaDoCadastroConfere(cookie, senhaId)).toBe(true);
        expect(marcaDoCadastroConfere(marcaDoCadastro(randomUUID()), senhaId)).toBe(false);
        expect(marcaDoCadastroConfere(undefined, senhaId)).toBe(false);

        await UserService.confirmarEmail(u.id, senhaId, { senha: null, mesmoNavegador: (id) => marcaDoCadastroConfere(cookie, id) });
        const row = await prisma.usuario.findUnique({ where: { id: u.id }, select: { email_validado: true } });
        expect(row?.email_validado).toBe(true);
    });

    it('o token de verificação carrega a senha do cadastro e não aceita troca', () => {
        const uid = randomUUID(); const sid = randomUUID();
        const t = createEmailVerifyToken(uid, 600, sid);
        expect(verifyEmailVerifyToken(t)).toMatchObject({ valid: true, userId: uid, senhaId: sid });
        const p = t.split('.');
        const outro = Buffer.from(randomUUID()).toString('base64url');
        expect(verifyEmailVerifyToken([p[0], p[1], outro, p[3]].join('.')).valid).toBe(false);
    });
});

describe('ALT-3 — a busca de pessoas não é um extrator de e-mails', () => {
    let dona: any; let privada: any; let publica: any; let grupoId: string;
    beforeAll(async () => {
        [dona, privada, publica] = await Promise.all([novaConta('busca-dona'), novaConta('busca-priv'), novaConta('busca-pub')]);
        await prisma.usuarioNome.createMany({ data: [
            { usuario_id: privada.id, nome: 'Zuleika Reservada' },
            { usuario_id: publica.id, nome: 'Zuleika Aberta' },
        ] });
        await prisma.usuario.update({ where: { id: publica.id }, data: { perfil_publico: true, username_slug: `zuleika-${randomUUID().slice(0, 8)}` } });
        grupoId = (await GrupoService.create(dona.id, { nome: 'Grupo Busca' })).id;
    });

    it('pedaço de e-mail não encontra ninguém', async () => {
        for (const q of ['@example', 'revseg-', '.com', 'example.com']) {
            expect(await GrupoMemberService.searchUsers(dona.id, grupoId, q)).toEqual([]);
        }
    });

    it('e-mail completo encontra exatamente aquela conta, mesmo privada', async () => {
        const r = await GrupoMemberService.searchUsers(dona.id, grupoId, privada.email.toUpperCase());
        // `membro` (2026-10-22): só marca quem já está no grupo; não expõe nada além.
        expect(r).toEqual([{ id: privada.id, email: privada.email, nome: 'Zuleika Reservada', membro: false }]);
    });

    it('nome só encontra perfil público, e o e-mail volta mascarado', async () => {
        const r = await GrupoMemberService.searchUsers(dona.id, grupoId, 'Zuleika');
        expect(r.map((u) => u.id)).toEqual([publica.id]);
        expect(r[0].email).not.toBe(publica.email);
        expect(r[0].email).toMatch(/^.•••@example\.com$/);
    });

    it('@usuario encontra pelo @ exato', async () => {
        const slug = (await prisma.usuario.findUnique({ where: { id: publica.id }, select: { username_slug: true } }))!.username_slug!;
        expect((await GrupoMemberService.searchUsers(dona.id, grupoId, `@${slug}`)).map((u) => u.id)).toEqual([publica.id]);
        expect(await GrupoMemberService.searchUsers(dona.id, grupoId, `@${slug.slice(0, 4)}`)).toEqual([]);
    });
});

describe('ALT-6 — o IP do cliente não vem de cabeçalho', () => {
    it('CF-Connecting-IP / X-Forwarded-For / X-Real-IP forjados são ignorados', () => {
        const req = {
            ip: '198.51.100.7',
            socket: { remoteAddress: '198.51.100.7' },
            headers: { 'cf-ray': 'forjado', 'cf-connecting-ip': '1.2.3.4', 'x-forwarded-for': '5.6.7.8', 'x-real-ip': '9.9.9.9' },
        } as unknown as Request;
        expect(getClientIP(req)).toBe('198.51.100.7');
    });
});

describe('ALT-7 / MED-4 / BAI-6 — configuração insegura não passa em silêncio', () => {
    // Segredos de verdade (≥ 32 caracteres) e os peppers: desde 2026-12-21 a
    // trava também os exige (A05-2).
    const SEG = (c: string) => c.repeat(40);
    const base = { NODE_ENV: 'production', TURNSTILE_SECRET_KEY: 'k', FRONTEND_BASE_URL: 'https://x.example', EMAIL_VERIFY_SECRET: SEG('s'), PASSWORD_PEPPER: SEG('p'), SESSION_TOKEN_PEPPER: SEG('t'), TWO_FACTOR_SECRET_KEY: 'ab'.repeat(32) } as NodeJS.ProcessEnv;

    it('A05-1: NODE_ENV vazio ou desconhecido não sobe; chave de desenvolvimento ligada em produção não sobe', () => {
        expect(problemasDeConfiguracao({} as NodeJS.ProcessEnv).join()).toMatch(/NODE_ENV/);
        expect(problemasDeConfiguracao({ ...base, NODE_ENV: 'prod' }).join()).toMatch(/NODE_ENV/);
        expect(problemasDeConfiguracao({ ...base, NODE_ENV: 'Production' }).join()).toMatch(/NODE_ENV/);
        expect(problemasDeConfiguracao({ NODE_ENV: 'test' } as NodeJS.ProcessEnv)).toEqual([]);
        for (const chave of ['PERMISSIVE_DEV_CORS', 'DEBUG_FORCE_PERMISSIVE', 'DEV_DISABLE_RATE_LIMIT', 'FEDERACAO_DEV_INSEGURO', 'PIX_BANCO_SIMULADOR', 'PIX_BANCO_2_SIMULADOR', 'CORS_DEBUG', 'ENABLE_DEBUG_ROUTES', 'DEBUG_HTTP']) {
            expect(problemasDeConfiguracao({ ...base, [chave]: 'true' }).join()).toContain(chave);
        }
        expect(problemasDeConfiguracao({ ...base, DEV_CORS_ALLOW_ORIGINS: 'https://x.trycloudflare.com' }).join()).toMatch(/DEV_CORS_ALLOW_ORIGINS/);
        expect(problemasDeConfiguracao({ ...base, IDENTIDADE_EXIGIR: 'false' }).join()).toMatch(/IDENTIDADE_EXIGIR/);
        expect(problemasDeConfiguracao({ ...base, PERMISSIVE_DEV_CORS: 'false' })).toEqual([]);
    });

    it('A05-2: segredo de exemplo, segredo curto e pepper ausente não sobem', () => {
        expect(problemasDeConfiguracao({ ...base, EMAIL_VERIFY_SECRET: 'crie_uma_secret_extensa_e_aleatoria' }).join()).toMatch(/EMAIL_VERIFY_SECRET.*exemplo/);
        expect(problemasDeConfiguracao({ ...base, EMAIL_VERIFY_SECRET: 'curto' }).join()).toMatch(/EMAIL_VERIFY_SECRET.*32/);
        expect(problemasDeConfiguracao({ ...base, PASSWORD_PEPPER: '' }).join()).toMatch(/PASSWORD_PEPPER ausente/);
        expect(problemasDeConfiguracao({ ...base, SESSION_TOKEN_PEPPER: '' }).join()).toMatch(/SESSION_TOKEN_PEPPER/);
        expect(problemasDeConfiguracao({ ...base, SESSION_TOKEN_PEPPER: '', ARGON2_PEPPER: SEG('a') })).toEqual([]);
    });

    it('em development nada é exigido; em production/staging cada falta é apontada', () => {
        expect(problemasDeConfiguracao({ NODE_ENV: 'development' } as NodeJS.ProcessEnv)).toEqual([]);
        expect(problemasDeConfiguracao(base)).toEqual([]);
        expect(problemasDeConfiguracao({ ...base, NODE_ENV: 'staging', TURNSTILE_SECRET_KEY: '  ' }).join()).toMatch(/TURNSTILE_SECRET_KEY/);
        expect(problemasDeConfiguracao({ ...base, FRONTEND_BASE_URL: undefined }).join()).toMatch(/FRONTEND_BASE_URL/);
        const r2 = { ...base, SPACES_ENDPOINT: 'abc.r2.cloudflarestorage.com' };
        expect(problemasDeConfiguracao(r2).join()).toMatch(/SPACES_PRIVATE_BUCKET/);
        expect(problemasDeConfiguracao({ ...r2, SPACES_PRIVATE_BUCKET: 'privado' })).toEqual([]);
    });

    it('captcha sem chave reprova fora de teste/desenvolvimento', async () => {
        await comEnv({ NODE_ENV: 'production', TURNSTILE_SECRET_KEY: undefined }, async () => {
            expect(await verifyCaptcha('qualquer-token')).toBe(false);
        });
        await comEnv({ NODE_ENV: 'development', TURNSTILE_SECRET_KEY: undefined }, async () => {
            expect(await verifyCaptcha('qualquer-token')).toBe(true);
        });
    });

});

describe('MED-3 — o aceite dos termos volta a valer para compra e venda', () => {
    it('só rotas de conta são isentas', () => {
        for (const p of ['/auth/logout', '/auth/me', '/auth/me/dados', '/auth/2fa/status', '/auth/change-password', '/terms/sign', '/admin/terms/termos']) {
            expect(isConsentExempt(p)).toBe(true);
        }
        for (const p of ['/auth/compras', '/auth/compras/carrinho', '/auth/produtos', '/auth/grupos', '/auth/plantas', '/imagens', '/auth/mexer']) {
            expect(isConsentExempt(p)).toBe(false);
        }
    });
});

describe('MED-12 — push só para serviços de push', () => {
    it('aceita os serviços dos navegadores; recusa todo o resto', () => {
        for (const ok of [
            'https://fcm.googleapis.com/fcm/send/abc',
            'https://updates.push.services.mozilla.com/wpush/v2/abc',
            'https://web.push.apple.com/abc',
            'https://db5p.notify.windows.com/w/?token=abc',
        ]) expect(PushService.endpointValido(ok)).toBe(true);
        for (const ruim of [
            'https://atacante.example/x',
            'http://fcm.googleapis.com/fcm/send/abc',
            'https://fcm.googleapis.com:8443/fcm/send/abc',
            'https://fcm.googleapis.com.atacante.example/x',
            'https://evilfcm.googleapis.com.br/x',
            'https://user:pass@fcm.googleapis.com/x',
            'https://127.0.0.1/x', 'https://10.0.0.5:5432/', 'file:///etc/passwd', '', null, 42,
        ]) expect(PushService.endpointValido(ruim)).toBe(false);
    });

    it('assinatura com endpoint de fora é recusada e não grava nada', async () => {
        const u = await novaConta('push');
        await expect(PushService.subscribe(u.id, { endpoint: 'https://atacante.example/x', keys: { p256dh: 'abc', auth: 'def' } }))
            .rejects.toThrow(/inválida/);
        expect(await prisma.pushSubscription.count({ where: { usuario_id: u.id } })).toBe(0);
    });
});

describe('MED-5 / MED-16 — imagem privada e prova', () => {
    it('distingue key do bucket privado de URL pública', () => {
        expect(ImageService.isPrivada('comprovantes/img_1.jpg')).toBe(true);
        expect(ImageService.isPrivada('documentos/img_1.pdf')).toBe(true);
        for (const pub of ['https://cdn.example/imagens/a.jpg', 'http://x/a.jpg', '/uploads/imagens/a.jpg', 'data:image/png;base64,AAAA', '', null]) {
            expect(ImageService.isPrivada(pub)).toBe(false);
        }
    });

    it('só publica em anúncio a imagem que é sua e não é arquivo privado', async () => {
        const [eu, outra] = await Promise.all([novaConta('img-eu'), novaConta('img-outra')]);
        const mk = (uid: string, url: string) => prisma.imagem.create({ data: { imagem_url: url, uploaded_by: uid }, select: { id: true } });
        const minha = await mk(eu.id, `https://cdn.example/imagens/${randomUUID()}.jpg`);
        const alheia = await mk(outra.id, `https://cdn.example/imagens/${randomUUID()}.jpg`);
        const meuComprovante = await mk(eu.id, `comprovantes/${randomUUID()}.jpg`);

        await expect(ImageService.assertPublicaveisPor([minha.id], eu.id)).resolves.toBeUndefined();
        await expect(ImageService.assertPublicaveisPor([alheia.id], eu.id)).rejects.toThrow(/você mesmo enviou/);
        await expect(ImageService.assertPublicaveisPor([meuComprovante.id], eu.id)).rejects.toThrow(/privado/);
        await expect(ImageService.assertPublicaveisPor([randomUUID()], eu.id)).rejects.toThrow();
    });
});

describe('BAI-4 — senha temporária tem prazo', () => {
    it('vence em 24 h; senha comum não vence', () => {
        const ha = (h: number) => new Date(Date.now() - h * 60 * 60 * 1000);
        expect(PasswordService.senhaTemporariaExpirada({ is_one_time: true, created_at: ha(1) })).toBe(false);
        expect(PasswordService.senhaTemporariaExpirada({ is_one_time: true, created_at: ha(25) })).toBe(true);
        expect(PasswordService.senhaTemporariaExpirada({ is_one_time: false, created_at: ha(9999) })).toBe(false);
    });

    it('conta com senha temporária é sinalizada para a trava da sessão', async () => {
        const u = await novaConta('otp');
        expect(await PasswordService.exigeTrocaDeSenha(u.id)).toBe(false);
        await PasswordService.setOneTimePassword(u.id, u.id);
        expect(await PasswordService.exigeTrocaDeSenha(u.id)).toBe(true);
        await PasswordService.createPassword(u.id, 'NovaSenha123!');
        expect(await PasswordService.exigeTrocaDeSenha(u.id)).toBe(false);
    });
});

describe('BAI-16 — repasse de grupo exige identidade aprovada', () => {
    it('quem criou o grupo, sem documento aprovado, não abre as finanças; com o kill-switch de teste, abre', async () => {
        const dona = await novaConta('repasse-ident');
        const grupoId = (await GrupoService.create(dona.id, { nome: 'Grupo Repasse Identidade' })).id;
        // D137: só grupo que VENDE pede a identidade.
        await expect(GrupoRepasseService.listar(grupoId, dona.id)).resolves.toBeDefined();
        await prisma.grupoVendedorAutorizacao.create({ data: { grupo_id: grupoId, requested_by: dona.id, status: 'aprovada' } });
        await expect(GrupoRepasseService.listar(grupoId, dona.id)).rejects.toThrow(/identidade/i);
        await comEnv({ IDENTIDADE_EXIGIR: 'false' }, async () => {
            await expect(GrupoRepasseService.listar(grupoId, dona.id)).resolves.toBeDefined();
        });
        // id torto não chega ao banco como erro 500
        await expect(GrupoRepasseService.listar('nao-e-uuid', dona.id)).rejects.toMatchObject({ statusCode: 404 });
    });
});
