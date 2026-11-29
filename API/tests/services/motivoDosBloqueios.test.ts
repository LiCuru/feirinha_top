import { describe, it, expect, afterAll } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { UserService } from '../../src/services/user/userService';
import { AparelhoConhecidoService } from '../../src/services/auth/aparelhoConhecidoService';
import { DeviceSecurityService } from '../../src/services/security/deviceSecurityService';
import { SuspiciousActivityAutoActionService } from '../../src/services/security/suspiciousActivityAutoActionService';
import { motivoParaTela, REGRAS } from '../../src/services/security/motivoBloqueio';

/**
 * Todo bloqueio guarda exatamente por que aconteceu (D110, 2026-11-28):
 * a regra, a frase com os números do momento, quem decidiu e os registros
 * que serviram de base. Vale para conta bloqueada, navegador conhecido
 * travado, aparelho proibido numa conta e aparelho proibido para todos —
 * decidido pelo sistema ou por uma pessoa.
 */
const SENHA = 'Senha123!';
const criados: string[] = [];
const aparelhos: string[] = [];
async function novaConta(tag: string) {
    const u = await createUserWithPassword({ email: `motivo-${tag}-${randomUUID()}@example.com`, senha: SENHA, email_validado: true });
    criados.push(u.id);
    return u;
}
let tela = 7000 + Math.floor(Math.random() * 2000);
const aparelho = (ip: string, aparelhoToken?: string | null) => ({
    userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
    deviceType: 'desktop', screenResolution: `${++tela}x${tela + 300}`, screenColorDepth: 24, ip, aparelhoToken: aparelhoToken ?? null,
}) as any;
async function novoAparelho() {
    const d = await prisma.deviceDetail.create({ data: { fingerprint_hash: `motivo-${randomUUID()}`, user_agent: 'jest-motivo', device_type: 'desktop' } });
    aparelhos.push(d.id);
    return d.id;
}

afterAll(async () => {
    await prisma.autoActionLog.deleteMany({ where: { OR: [{ usuario_id: { in: criados } }, { device_detail_id: { in: aparelhos } }] } });
    await prisma.suspiciousActivityLog.deleteMany({ where: { OR: [{ device_detail_id: { in: aparelhos } }, { login_attempt: { usuario_id: { in: criados } } }] } }).catch(() => undefined);
    await prisma.forbiddenDevice.deleteMany({ where: { device_detail_id: { in: aparelhos } } });
    await prisma.usuarioForbiddenDevice.deleteMany({ where: { usuario_id: { in: criados } } });
    await prisma.userActivityLog.deleteMany({ where: { usuario_id: { in: criados } } });
    await prisma.sessaoDetail.deleteMany({ where: { usuario_id: { in: criados } } });
    await prisma.sessao.deleteMany({ where: { usuario_id: { in: criados } } });
    await prisma.usuarioLockout.deleteMany({ where: { usuario_id: { in: criados } } });
    await prisma.loginAttempt.deleteMany({ where: { usuario_id: { in: criados } } }).catch(() => undefined);
    await prisma.usuarioAparelhoConhecido.deleteMany({ where: { usuario_id: { in: criados } } });
    await prisma.deviceDetail.deleteMany({ where: { id: { in: aparelhos } } }).catch(() => undefined);
});

describe('Conta bloqueada — o porquê fica gravado', () => {
    it('5 senhas erradas: a regra, quantas foram, de quais endereços e quais tentativas', async () => {
        const u = await novaConta('senhas');
        for (const ip of ['198.51.100.7', '198.51.100.7', '203.0.113.9', '203.0.113.9', '203.0.113.9']) {
            await UserService.login(u.email, 'SenhaErrada1!', aparelho(ip)).catch(() => undefined);
        }
        const b = await prisma.usuarioLockout.findFirstOrThrow({ where: { usuario_id: u.id } });
        // O código curto continua o mesmo: é por ele que o resto do sistema reconhece este bloqueio.
        expect(b.reason).toBe('too_many_failed_attempts');
        expect(b.locked_by).toBeNull();
        const d: any = b.detalhes;
        expect(d.regra).toBe(REGRAS.senhas_erradas);
        expect(d.decidido_por).toBe('sistema');
        expect(d.descricao).toMatch(/5 senhas ou códigos errados em 15 minutos/);
        expect(d.descricao).toMatch(/de 2 endereço/);
        expect(d.numeros).toMatchObject({ tentativas: 5, limite: 5, janela_minutos: 15, duracao_minutos: 15, ips_distintos: 2, aparelhos_distintos: 5 });
        expect([...d.numeros.ips].sort()).toEqual(['198.51.100.7', '203.0.113.9']);
        expect(d.numeros.faixas_de_rede.sort()).toEqual(['198.51.100', '203.0.113']);
        expect(d.provas.login_attempt_ids).toHaveLength(5);
        expect(await prisma.loginAttempt.count({ where: { id: { in: d.provas.login_attempt_ids }, usuario_id: u.id, success: false } })).toBe(5);

        // O painel mostra a frase completa e o detalhe.
        const tela1 = motivoParaTela(b);
        expect(tela1.reason).toBe(d.descricao);
        expect(tela1.motivo).toMatchObject({ regra: REGRAS.senhas_erradas, decidido_por: 'sistema' });
    });

    it('navegador conhecido travado: fica dito quando, por que e de qual código', async () => {
        const u = await novaConta('conhecido');
        const codigo = await AparelhoConhecidoService.registrar(u.id, null);
        for (let i = 0; i < 5; i++) await UserService.login(u.email, 'SenhaErrada1!', aparelho('198.51.100.8', codigo)).catch(() => undefined);
        const linha = await prisma.usuarioAparelhoConhecido.findFirstOrThrow({ where: { usuario_id: u.id } });
        expect(linha.bloqueado_ate!.getTime()).toBeGreaterThan(Date.now());
        expect(linha.bloqueado_em).not.toBeNull();
        expect(linha.bloqueado_motivo).toMatch(/navegador conhecido/);
        const d: any = linha.bloqueado_detalhes;
        expect(d.regra).toBe(REGRAS.senhas_erradas_no_aparelho_conhecido);
        expect(d.numeros).toMatchObject({ tentativas: 5, ips_distintos: 1 });
        expect(d.provas.aparelho_conhecido_id).toBe(linha.id);
        expect(d.provas.login_attempt_ids).toHaveLength(5);
        // A conta em si não foi bloqueada.
        expect(await prisma.usuarioLockout.count({ where: { usuario_id: u.id } })).toBe(0);
    });

    it('bloqueio pela detecção de ameaças: a ameaça, o risco e o registro que serviu de base', async () => {
        const u = await novaConta('ameaca');
        const dev = await novoAparelho();
        const suspeita = await prisma.suspiciousActivityLog.create({
            data: { device_detail_id: dev, risk_score: 10, reason: '2fa_backup_code_brute_force', auto_action_taken: 'account_locked' },
        });
        await SuspiciousActivityAutoActionService.executeAutoAction({
            suspiciousActivityId: suspeita.id, deviceDetailId: dev, usuarioId: u.id, ipAddress: '198.51.100.9',
            riskScore: 10, reason: '2fa_backup_code_brute_force', action: 'account_locked',
        });
        const b = await prisma.usuarioLockout.findFirstOrThrow({ where: { usuario_id: u.id } });
        const d: any = b.detalhes;
        expect(d.regra).toBe(REGRAS.deteccao_de_ameaca);
        expect(d.decidido_por).toBe('sistema');
        expect(d.descricao).toMatch(/2fa_backup_code_brute_force \(risco 10 de 10\)/);
        expect(d.numeros).toMatchObject({ ameaca: '2fa_backup_code_brute_force', risco: 10, ip: '198.51.100.9', duracao_horas: 24 });
        expect(d.provas.suspicious_activity_log_id).toBe(suspeita.id);
    });
});

describe('Aparelho proibido — o porquê fica gravado', () => {
    it('proibido para todos pelo sistema: a ameaça e o registro que serviu de base', async () => {
        const dev = await novoAparelho();
        const suspeita = await prisma.suspiciousActivityLog.create({
            data: { device_detail_id: dev, risk_score: 9, reason: 'credential_stuffing', auto_action_taken: 'device_blacklisted' },
        });
        const r = await SuspiciousActivityAutoActionService.executeAutoAction({
            suspiciousActivityId: suspeita.id, deviceDetailId: dev, usuarioId: null, ipAddress: '198.51.100.10',
            riskScore: 9, reason: 'credential_stuffing', action: 'device_blacklisted',
        });
        expect(r.details.deviceBlacklisted).toBe(true);
        const p = await prisma.forbiddenDevice.findFirstOrThrow({ where: { device_detail_id: dev } });
        expect(p.forbidden_by).toBeNull();
        expect(p.reason).toMatch(/credential_stuffing \(risco 9 de 10\)/);
        expect(p.detalhes).toMatchObject({ regra: REGRAS.deteccao_de_ameaca, decidido_por: 'sistema', provas: { suspicious_activity_log_id: suspeita.id } });
    });

    // Pelo painel o motivo é obrigatório (accessGrant.test.ts). Aqui é o serviço,
    // que outros pontos do sistema podem chamar: mesmo sem texto, não fica em branco.
    it('proibido por uma pessoa: o texto dela; sem texto, fica dito que não houve — nunca em branco', async () => {
        const [u, admin] = await Promise.all([novaConta('proibida'), novaConta('admin')]);
        const dev = await novoAparelho();
        const comTexto = await DeviceSecurityService.forbidDevice({ usuarioId: u.id, deviceDetailId: dev, forbiddenBy: admin.id, motivo: 'a dona avisou que perdeu o celular' });
        expect(comTexto.reason).toBe('Aparelho proibido nesta conta: a dona avisou que perdeu o celular');
        expect(comTexto.detalhes).toMatchObject({ regra: REGRAS.decisao_manual, decidido_por: 'pessoa' });

        const semTexto = await DeviceSecurityService.globalForbidDevice({ deviceDetailId: dev, forbiddenBy: admin.id });
        expect(semTexto.reason).toBe('Aparelho proibido para todas as contas, sem motivo escrito');
        expect(semTexto.detalhes).toMatchObject({ regra: REGRAS.decisao_manual, decidido_por: 'pessoa' });

        // Chamado pelo sistema sem dizer por quê: também não fica em branco.
        const peloSistema = await DeviceSecurityService.forbidDevice({ usuarioId: u.id, deviceDetailId: dev });
        expect(peloSistema.reason).toMatch(/pelo sistema/);
        expect((peloSistema.detalhes as any).decidido_por).toBe('sistema');
    });
});

describe('O que o painel mostra de um bloqueio antigo', () => {
    it('sem detalhe gravado: o motivo curto que havia, e nenhum detalhe inventado', () => {
        expect(motivoParaTela({ reason: 'too_many_failed_attempts', detalhes: null })).toEqual({ reason: 'too_many_failed_attempts', motivo: null });
        expect(motivoParaTela({})).toEqual({ reason: null, motivo: null });
    });
});
