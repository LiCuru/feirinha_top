import { describe, it, expect, afterAll } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { UserService } from '../../src/services/user/userService';
import { PasswordService } from '../../src/services/auth/passwordService';
import { LoginAttemptService } from '../../src/services/auth/loginAttemptService';
import { AparelhoConhecidoService, APARELHO_MAX_POR_CONTA } from '../../src/services/auth/aparelhoConhecidoService';
import { AttackPatternDetector } from '../../src/services/security/threatDetection/detectors/AttackPatternDetector';

/**
 * Aparelho conhecido da conta (D109, 2026-11-28).
 *
 * O bloqueio automático por senhas erradas vale só para quem NÃO apresenta um
 * código conhecido da conta:
 *  • quem só sabe o e-mail erra 5 vezes e tranca os desconhecidos; a dona, no
 *    navegador onde já entrou, continua entrando;
 *  • erros vindos de um código contam à parte e travam só aquele código;
 *  • o código de outra conta não serve; bloqueio de administradora vale para
 *    todo mundo; trocar a senha revoga os códigos;
 *  • a dona, navegando, não é punida pelas senhas erradas de quem a ataca.
 */
const SENHA = 'Senha123!';
const ERRADA = 'SenhaErrada123!';
const criados: string[] = [];
async function novaConta(tag: string) {
    const u = await createUserWithPassword({ email: `apconh-${tag}-${randomUUID()}@example.com`, senha: SENHA, email_validado: true });
    criados.push(u.id);
    return u;
}
/** Cada chamada usa uma tela diferente: aparelhos distintos, e nada de espera por aparelho entre os casos. */
let tela = 4000 + Math.floor(Math.random() * 3000);
const aparelho = (aparelhoToken?: string | null) => ({
    userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
    deviceType: 'desktop', screenResolution: `${++tela}x${tela + 400}`, screenColorDepth: 24,
    ip: '203.0.113.60', aparelhoToken: aparelhoToken ?? null,
}) as any;
const entrar = (email: string, senha: string, token?: string | null) => UserService.login(email, senha, aparelho(token));
async function errar(email: string, vezes: number, token?: string | null) {
    for (let i = 0; i < vezes; i++) await entrar(email, ERRADA, token).catch(() => undefined);
}

afterAll(async () => {
    await prisma.suspiciousActivityLog.deleteMany({ where: { login_attempt: { usuario_id: { in: criados } } } }).catch(() => undefined);
    await prisma.userActivityLog.deleteMany({ where: { usuario_id: { in: criados } } });
    await prisma.sessaoDetail.deleteMany({ where: { usuario_id: { in: criados } } });
    await prisma.sessao.deleteMany({ where: { usuario_id: { in: criados } } });
    await prisma.usuarioLockout.deleteMany({ where: { usuario_id: { in: criados } } });
    await prisma.loginAttempt.deleteMany({ where: { usuario_id: { in: criados } } }).catch(() => undefined);
    await prisma.usuarioAparelhoConhecido.deleteMany({ where: { usuario_id: { in: criados } } });
});

describe('Aparelho conhecido — o código e a conta', () => {
    it('só vale o código conhecido DAQUELA conta; o mesmo navegador pode servir a duas contas', async () => {
        const [ana, bea] = await Promise.all([novaConta('ana'), novaConta('bea')]);
        const t = await AparelhoConhecidoService.registrar(ana.id, null);
        expect(AparelhoConhecidoService.formatoValido(t)).toBe(true);
        expect(await AparelhoConhecidoService.validar(ana.id, t)).not.toBeNull();
        expect(await AparelhoConhecidoService.validar(bea.id, t)).toBeNull();
        expect(await AparelhoConhecidoService.validar(ana.id, 'curto')).toBeNull();
        expect(await AparelhoConhecidoService.validar(ana.id, null)).toBeNull();

        // Bea entra certo no mesmo navegador: o código é reaproveitado e passa a valer para as duas.
        expect(await AparelhoConhecidoService.registrar(bea.id, t)).toBe(t);
        expect(await AparelhoConhecidoService.validar(bea.id, t)).not.toBeNull();
        // No banco fica o resumo, nunca o código.
        const linhas = await prisma.usuarioAparelhoConhecido.findMany({ where: { usuario_id: { in: [ana.id, bea.id] } } });
        expect(linhas).toHaveLength(2);
        expect(linhas.every((l) => l.token_hash !== t && l.token_hash.length === 64)).toBe(true);
    });

    it('cada conta guarda no máximo 20 códigos: o mais antigo sai', async () => {
        const u = await novaConta('limite');
        const primeiro = await AparelhoConhecidoService.registrar(u.id, null);
        await prisma.usuarioAparelhoConhecido.updateMany({ where: { usuario_id: u.id }, data: { last_used_at: new Date(Date.now() - 86400_000) } });
        for (let i = 0; i < APARELHO_MAX_POR_CONTA; i++) await AparelhoConhecidoService.registrar(u.id, null);
        expect(await prisma.usuarioAparelhoConhecido.count({ where: { usuario_id: u.id, revoked_at: null } })).toBe(APARELHO_MAX_POR_CONTA);
        expect(await AparelhoConhecidoService.validar(u.id, primeiro)).toBeNull();
    });

    it('trocar a senha revoga os códigos; o navegador que apresenta um revogado recebe outro', async () => {
        const u = await novaConta('senha');
        const t = await AparelhoConhecidoService.registrar(u.id, null);
        await PasswordService.createPassword(u.id, 'OutraSenha456!');
        expect(await AparelhoConhecidoService.validar(u.id, t)).toBeNull();
        const novo = await AparelhoConhecidoService.registrar(u.id, t);
        expect(novo).not.toBe(t);
        expect(await AparelhoConhecidoService.validar(u.id, novo)).not.toBeNull();
    });
});

describe('Aparelho conhecido — o bloqueio por senhas erradas', () => {
    it('quem só sabe o e-mail tranca os desconhecidos; a dona, no navegador conhecido, continua entrando', async () => {
        const dona = await novaConta('dona');
        const conhecido = await AparelhoConhecidoService.registrar(dona.id, null);

        await errar(dona.email, 5);
        // Bloqueada para navegador desconhecido, mesmo com a senha certa.
        await expect(entrar(dona.email, SENHA)).rejects.toThrow(/bloqueada/i);
        // O código de outra conta não abre.
        const alheio = await AparelhoConhecidoService.registrar((await novaConta('alheia')).id, null);
        await expect(entrar(dona.email, SENHA, alheio)).rejects.toThrow(/bloqueada/i);

        // A dona, com o código dela, entra.
        const r: any = await entrar(dona.email, SENHA, conhecido);
        expect(r.sessionToken).toBeTruthy();
        // E o ataque não deixou de estar bloqueado por isso.
        await expect(entrar(dona.email, SENHA)).rejects.toThrow(/bloqueada/i);
    });

    it('erros vindos de um código contam à parte: 5 travam só ele, sem trancar a conta nem os outros códigos', async () => {
        const u = await novaConta('roubado');
        const [roubado, outro] = [await AparelhoConhecidoService.registrar(u.id, null), await AparelhoConhecidoService.registrar(u.id, null)];

        await errar(u.email, 4, roubado);
        // Quatro erros do código não encheram o contador dos desconhecidos...
        expect(await LoginAttemptService.getFailedAttemptCount(u.id)).toBe(0);
        // ...e o quinto trava o código, não a conta.
        await expect(entrar(u.email, ERRADA, roubado)).rejects.toThrow(/bloqueada/i);
        expect(await prisma.usuarioLockout.count({ where: { usuario_id: u.id } })).toBe(0);
        await expect(entrar(u.email, SENHA, roubado)).rejects.toThrow(/bloqueada/i);

        // O outro navegador conhecido e um desconhecido seguem entrando com a senha certa.
        expect(((await entrar(u.email, SENHA, outro)) as any).sessionToken).toBeTruthy();
        expect(((await entrar(u.email, SENHA)) as any).sessionToken).toBeTruthy();

        // Passados os 15 minutos, o código volta a valer.
        await prisma.usuarioAparelhoConhecido.updateMany({ where: { usuario_id: u.id }, data: { bloqueado_ate: new Date(Date.now() - 1000) } });
        await prisma.loginAttempt.updateMany({ where: { usuario_id: u.id }, data: { attempt_time: new Date(Date.now() - 20 * 60_000) } });
        expect(((await entrar(u.email, SENHA, roubado)) as any).sessionToken).toBeTruthy();
    });

    it('bloqueio de administradora ou da detecção de ameaças vale para todo mundo, com código ou sem', async () => {
        const u = await novaConta('admin');
        const conhecido = await AparelhoConhecidoService.registrar(u.id, null);
        await prisma.usuarioLockout.create({ data: { usuario_id: u.id, locked_until: new Date(Date.now() + 10 * 60_000), reason: 'bloqueio manual' } });
        await expect(entrar(u.email, SENHA, conhecido)).rejects.toThrow(/bloqueada/i);
        await expect(entrar(u.email, SENHA)).rejects.toThrow(/bloqueada/i);
        expect((await LoginAttemptService.checkLockoutStatus(u.id, conhecido)).isLocked).toBe(true);
    });
});

describe('A dona não paga pelas senhas erradas de quem a ataca', () => {
    it('senhas erradas só são julgadas no próprio pedido de login; recusas por conta bloqueada não contam', async () => {
        const u = await novaConta('julgar');
        const tentativa = async (motivo: string) => (await prisma.loginAttempt.create({
            data: { usuario_id: u.id, email: u.email, success: false, failure_reason: motivo },
        })).id;
        for (let i = 0; i < 12; i++) await tentativa('Invalid password');

        // Requisição comum da dona (logada), sem tentativa de login: nada a julgar.
        expect((await AttackPatternDetector.detect({ usuarioId: u.id, ipAddress: '203.0.113.61' } as any)).threatDetected).toBe(false);
        // O pedido de login que errou a senha é julgado.
        const noLogin = await AttackPatternDetector.detect({ usuarioId: u.id, ipAddress: '198.51.100.90', loginAttemptId: await tentativa('Invalid password') } as any);
        expect(noLogin).toMatchObject({ threatDetected: true, reason: 'brute_force_attack' });

        // Insistir contra a conta já bloqueada não soma.
        const v = await novaConta('julgar-bloqueada');
        for (let i = 0; i < 4; i++) await prisma.loginAttempt.create({ data: { usuario_id: v.id, email: v.email, success: false, failure_reason: 'Invalid password' } });
        let ultima = '';
        for (let i = 0; i < 30; i++) ultima = (await prisma.loginAttempt.create({ data: { usuario_id: v.id, email: v.email, success: false, failure_reason: 'account_locked' } })).id;
        expect((await AttackPatternDetector.detect({ usuarioId: v.id, ipAddress: '198.51.100.91', loginAttemptId: ultima } as any)).threatDetected).toBe(false);
    });
});
