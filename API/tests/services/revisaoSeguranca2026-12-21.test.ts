// tests/services/revisaoSeguranca2026-12-21.test.ts — regressões da revisão de
// segurança de 2026-12-21 (OWASP Top 10). Cada bloco leva o identificador do
// achado e testa o ABUSO: passa quando ele deixa de funcionar.
// (A03-1 está em tests/sanitizeBody.test.ts; A05-1/A05-2 em
// revisaoSeguranca.test.ts; A01-1 em moderacaoLinhaDoTempo.test.ts; A08-1 em
// grupoRepassePostagem.test.ts; A07-3 em twoFactor.test.ts.)
import request from 'supertest';
import { randomUUID } from 'crypto';
import { describe, it, expect, afterAll } from '@jest/globals';
import { app } from '../test-app';
import { TestSetup } from '../setup';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { setMobileRequired } from '../../src/services/auth/twoFactorHistoryService';
import { esquecerExigenciaDe2FA } from '../../src/middleware/sessionAuth';
import { chaveDoIP, varrerContagensVencidas } from '../../src/middleware/validation';
import { entrarNaFila } from '../../src/utils/filaPorChave';
import { UsuarioSuspensaoService } from '../../src/services/user/usuarioSuspensaoService';
import { IdentidadeService } from '../../src/services/user/identidadeService';
import { UsuarioBlockService } from '../../src/services/social/usuarioBlockService';
import { recusarSeAlvoForOperador, recusarDecisaoSobreSiMesma } from '../../src/services/security/protecaoDeOperador';
import { BancoSimulador } from '../../src/services/marketplace/pixBanco/bancoSimulador';

const SENHA = 'Senha123!';
const DEVICE_HEADER = JSON.stringify({ user_agent: 'Test Agent', device_type: 'test', screen_resolution: '1920x1080', screen_color_depth: 24, pixel_ratio: 1 });
const auth = (token: string) => ({ Authorization: `Bearer ${token}`, 'x-device-info': DEVICE_HEADER });

async function novaConta(tag: string) {
    return createUserWithPassword({ email: `revseg1221-${tag}-${randomUUID()}@example.com`, senha: SENHA, email_validado: true });
}
/** Dá a `usuarioId` um acesso de plataforma (ex.: seguranca/gerenciar = raiz). */
async function darAcesso(usuarioId: string, funcionalidade: string, acesso: string) {
    const f = await prisma.funcionalidade.findFirst({ where: { funcionalidade }, select: { id: true } })
        ?? await prisma.funcionalidade.create({ data: { funcionalidade }, select: { id: true } });
    const a = await prisma.acesso.findFirst({ where: { acesso }, select: { id: true } })
        ?? await prisma.acesso.create({ data: { acesso }, select: { id: true } });
    await prisma.usuarioFuncionalidadeAcesso.create({ data: { usuario_id: usuarioId, funcionalidade_id: f.id, acesso_id: a.id, granted_by: usuarioId } });
}

afterAll(async () => { await TestSetup.clearDatabase(); });

describe('A01-2 — a lista de bloqueados não entrega o e-mail de ninguém', () => {
    it('bloquear uma conta e ler a lista devolve @ e nome, nunca o e-mail', async () => {
        const eu = await novaConta('bloq-eu');
        const alvo = await novaConta('bloq-alvo');
        await prisma.usuarioBlock.create({ data: { blocker_id: eu.id, blocked_id: alvo.id } });
        const lista = await UsuarioBlockService.listBlocked(eu.id);
        expect(lista).toHaveLength(1);
        expect(lista[0]!.blocked.id).toBe(alvo.id);
        expect(JSON.stringify(lista)).not.toContain(alvo.email);
        expect(JSON.stringify(lista)).not.toContain('"email"');
    });
});

describe('A01-8 — papel menor não age sobre papel maior', () => {
    it('moderadora não suspende a conta raiz nem outra moderadora; raiz suspende moderadora; raiz não suspende outra raiz', async () => {
        const raiz = await novaConta('raiz');
        const outraRaiz = await novaConta('raiz2');
        const mod = await novaConta('mod');
        const mod2 = await novaConta('mod2');
        const comum = await novaConta('comum');
        await darAcesso(raiz.id, 'seguranca', 'gerenciar');
        await darAcesso(outraRaiz.id, 'seguranca', 'gerenciar');
        await darAcesso(mod.id, 'moderacao', 'gerenciar');
        await darAcesso(mod2.id, 'moderacao', 'gerenciar');

        await expect(UsuarioSuspensaoService.suspender(raiz.id, mod.id, 'abuso')).rejects.toThrow(/Não é permitido suspender/);
        await expect(UsuarioSuspensaoService.suspender(mod2.id, mod.id, 'abuso')).rejects.toThrow(/Não é permitido suspender/);
        await expect(UsuarioSuspensaoService.suspender(outraRaiz.id, raiz.id, 'abuso')).rejects.toThrow(/Não é permitido suspender/);
        expect((await prisma.usuario.findUniqueOrThrow({ where: { id: raiz.id }, select: { banned: true } })).banned).toBe(false);

        // O caminho legítimo continua: conta comum, e raiz sobre moderadora.
        await expect(recusarSeAlvoForOperador(comum.id, mod.id, 'suspender')).resolves.toBeUndefined();
        await expect(recusarSeAlvoForOperador(mod.id, raiz.id, 'suspender')).resolves.toBeUndefined();
    });
});

describe('A01-7 — ninguém decide sobre si mesma', () => {
    it('moderadora não aprova a própria identidade; outra pessoa aprova; a conta raiz é a exceção', async () => {
        const mod = await novaConta('auto-mod');
        const outra = await novaConta('auto-outra');
        await darAcesso(mod.id, 'moderacao', 'gerenciar');
        await darAcesso(outra.id, 'moderacao', 'gerenciar');
        const img = await prisma.imagem.create({ data: { imagem_url: `doc-${randomUUID()}`, uploaded_by: mod.id }, select: { id: true } });
        const ident = await prisma.usuarioIdentidade.create({ data: { usuario_id: mod.id, imagem_id: img.id }, select: { id: true } });

        await expect(IdentidadeService.aprovar(ident.id, mod.id)).rejects.toThrow(/Outra pessoa da moderação/);
        expect((await prisma.usuarioIdentidade.findUniqueOrThrow({ where: { id: ident.id }, select: { status: true } })).status).toBe('pendente');

        await IdentidadeService.aprovar(ident.id, outra.id);
        expect((await prisma.usuarioIdentidade.findUniqueOrThrow({ where: { id: ident.id }, select: { status: true } })).status).toBe('aprovada');

        const raiz = await novaConta('auto-raiz');
        await darAcesso(raiz.id, 'seguranca', 'gerenciar');
        await expect(recusarDecisaoSobreSiMesma(raiz.id, raiz.id, 'aprovar a sua própria identidade')).resolves.toBeUndefined();
    });
});

describe('A07-5 — 2FA de aplicativo obrigatório e não configurado: a sessão só serve para configurar', () => {
    it('rota comum → 403 TWO_FACTOR_SETUP_REQUIRED; rotas de configurar o 2FA e /auth/me passam', async () => {
        const u = await novaConta('2fa-obrig');
        const token = await TestSetup.createTestSession(u.id);
        await request(app).get('/auth/security-info').set(auth(token)).expect(200);

        await setMobileRequired(u.id, true, u.id);
        esquecerExigenciaDe2FA(u.id);
        const r = await request(app).get('/auth/security-info').set(auth(token)).expect(403);
        expect(r.body.code).toBe('TWO_FACTOR_SETUP_REQUIRED');
        await request(app).get('/auth/block').set(auth(token)).expect(403);

        await request(app).get('/auth/2fa/status').set(auth(token)).expect(200);
        await request(app).get('/auth/me').set(auth(token)).expect(200);
    });
});

describe('A07-4 — limite por IP conta o bloco /64 do IPv6 e esquece o que venceu', () => {
    it('endereços do mesmo /64 caem na mesma chave; IPv4 fica como é', () => {
        expect(chaveDoIP('2001:db8:1:2:aaaa:bbbb:cccc:dddd')).toBe(chaveDoIP('2001:db8:1:2::1'));
        expect(chaveDoIP('2001:db8:1:2::1')).not.toBe(chaveDoIP('2001:db8:1:3::1'));
        expect(chaveDoIP('2001:0db8:0001:0002::9')).toBe(chaveDoIP('2001:db8:1:2::1'));
        expect(chaveDoIP('203.0.113.9')).toBe('203.0.113.9');
        expect(chaveDoIP('::ffff:203.0.113.9')).toBe('203.0.113.9');
        expect(chaveDoIP(null)).toBe('unknown');
    });
    it('a varredura roda sem erro e devolve quantas entradas apagou', () => {
        expect(typeof varrerContagensVencidas(Date.now() + 365 * 24 * 3600 * 1000)).toBe('number');
    });
});

describe('A07-6 — tentativas da mesma conta entram em fila', () => {
    it('a segunda só começa depois de a primeira sair; chaves diferentes não esperam', async () => {
        const ordem: string[] = [];
        const sair1 = await entrarNaFila('conta-a');
        const segunda = entrarNaFila('conta-a').then((sair) => { ordem.push('segunda entrou'); sair(); });
        const outra = entrarNaFila('conta-b').then((sair) => { ordem.push('outra conta entrou'); sair(); });
        await outra;
        await new Promise((r) => setTimeout(r, 20));
        expect(ordem).toEqual(['outra conta entrou']);
        ordem.push('primeira saiu');
        sair1();
        await segunda;
        expect(ordem).toEqual(['outra conta entrou', 'primeira saiu', 'segunda entrou']);
    });
});

describe('A05-4 — o banco de mentira do Pix só existe em development e test', () => {
    it('staging, vazio e erro de digitação não ligam o simulador', () => {
        const antes = { env: process.env.NODE_ENV, sim: process.env.PIX_BANCO_SIMULADOR };
        try {
            process.env.PIX_BANCO_SIMULADOR = 'true';
            for (const [ambiente, esperado] of [['test', true], ['development', true], ['staging', false], ['production', false], ['prod', false], ['', false]] as const) {
                (process.env as Record<string, string>).NODE_ENV = ambiente;
                expect(BancoSimulador.disponivel()).toBe(esperado);
            }
        } finally {
            (process.env as Record<string, string | undefined>).NODE_ENV = antes.env;
            if (antes.sim === undefined) delete process.env.PIX_BANCO_SIMULADOR; else process.env.PIX_BANCO_SIMULADOR = antes.sim;
        }
    });
});
