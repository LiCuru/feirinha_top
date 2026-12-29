// tests/services/contaExclusao.test.ts — D57: exclusão de conta com carência
// de 30 dias, retenção fiscal de 6 anos e logs por 2 anos.
import request from 'supertest';
import { app } from '../test-app';
import { TestSetup } from '../setup';
import { prisma } from '../../src/prismaClient';
import { ContaExclusaoService } from '../../src/services/user/contaExclusaoService';
import { SecurityLogCleanupService } from '../../src/services/infra/securityLogCleanupService';
import { ContaAnteriorService } from '../../src/services/user/contaAnteriorService';
import { UserService } from '../../src/services/user/userService';
import { ContaExclusaoHistoricoService } from '../../src/services/user/contaExclusaoHistoricoService';
import { UsuarioSuspensaoService } from '../../src/services/user/usuarioSuspensaoService';
import { SpacesService } from '../../src/services/infra/spacesService';
import { afterEach, beforeEach, describe, it, expect } from '@jest/globals';

const DEVICE_HEADER = JSON.stringify({ user_agent: 'Test Agent', device_type: 'test', screen_resolution: '1920x1080', screen_color_depth: 24, pixel_ratio: 1 });
const DIA = 24 * 60 * 60 * 1000;

function auth(token: string) {
    return { Authorization: `Bearer ${token}`, 'x-device-info': DEVICE_HEADER };
}

describe('Exclusão de conta com carência (D57)', () => {
    let userId: string;
    let token: string;

    beforeEach(async () => {
        await TestSetup.clearDatabase();
        const data = await TestSetup.seedTestData();
        userId = data.users[0].id;
        token = await TestSetup.createTestSession(userId);
    });
    afterEach(async () => { await TestSetup.clearDatabase(); });

    it('DELETE /auth/me registra o pedido, encerra as sessões e devolve a data de execução', async () => {
        const res = await request(app).delete('/auth/me').set(auth(token)).send({ senha: 'TestPass123@' }).expect(200);
        expect(res.body.exclusao).toMatchObject({ dias_restantes: ContaExclusaoService.CARENCIA_DIAS });
        const u = await prisma.usuario.findUniqueOrThrow({ where: { id: userId } });
        expect(u.exclusao_solicitada_em).not.toBeNull();
        expect(u.deleted).toBe(false); // nada apagado ainda
        // sessão antiga morreu
        await request(app).get('/auth/me').set(auth(token)).expect(401);
    });

    it('com pedido pendente, a sessão nova só serve para /auth/me, cancelar e sair', async () => {
        await ContaExclusaoService.solicitar(userId);
        const novo = await TestSetup.createTestSession(userId);

        const me = await request(app).get('/auth/me').set(auth(novo)).expect(200);
        expect(me.body.exclusaoPendente).toMatchObject({ dias_restantes: ContaExclusaoService.CARENCIA_DIAS });

        const bloqueada = await request(app).delete('/imagens/00000000-0000-0000-0000-000000000000').set(auth(novo));
        expect(bloqueada.status).toBe(403);
        expect(bloqueada.body.code).toBe('ACCOUNT_DELETION_PENDING');

        await request(app).post('/auth/me/exclusao/cancelar').set(auth(novo)).expect(200);
        const u = await prisma.usuario.findUniqueOrThrow({ where: { id: userId } });
        expect(u.exclusao_solicitada_em).toBeNull();
        const liberada = await request(app).delete('/imagens/00000000-0000-0000-0000-000000000000').set(auth(novo));
        expect(liberada.body?.code).not.toBe('ACCOUNT_DELETION_PENDING');
    });

    it('pedir de novo não reinicia a contagem', async () => {
        const antes = new Date(Date.now() - 10 * DIA);
        await prisma.usuario.update({ where: { id: userId }, data: { exclusao_solicitada_em: antes } });
        const pedido = await ContaExclusaoService.solicitar(userId);
        expect(pedido.solicitada_em.getTime()).toBe(antes.getTime());
        expect(pedido.dias_restantes).toBe(ContaExclusaoService.CARENCIA_DIAS - 10);
    });

    it('quem pediu exclusão sai da vitrine na hora', async () => {
        expect(await UsuarioSuspensaoService.bannedSellerIds()).not.toContain(userId);
        await ContaExclusaoService.solicitar(userId);
        expect(await UsuarioSuspensaoService.bannedSellerIds()).toContain(userId);
    });

    it('conta suspensa pela moderação não é apagada pela varredura (Política 5.8)', async () => {
        await prisma.usuario.update({ where: { id: userId }, data: { banned: true, exclusao_solicitada_em: new Date(Date.now() - (ContaExclusaoService.CARENCIA_DIAS + 1) * DIA) } });
        expect(await ContaExclusaoService.executarPendentes()).toEqual([]);
        expect((await prisma.usuario.findUniqueOrThrow({ where: { id: userId } })).deleted).toBe(false);
        await prisma.usuario.update({ where: { id: userId }, data: { banned: false, exclusao_solicitada_em: null } });
    });

    it('conta bloqueada para sempre não é apagada; o bloqueio de minutos não segura o apagamento', async () => {
        await prisma.usuario.update({ where: { id: userId }, data: { exclusao_solicitada_em: new Date(Date.now() - (ContaExclusaoService.CARENCIA_DIAS + 1) * DIA) } });
        const ate = new Date(); ate.setFullYear(ate.getFullYear() + 100);
        const b = await prisma.usuarioLockout.create({ data: { usuario_id: userId, locked_until: ate, locked_by: userId } as any });
        expect(await ContaExclusaoService.executarPendentes()).toEqual([]);
        expect((await prisma.usuario.findUniqueOrThrow({ where: { id: userId } })).deleted).toBe(false);
        await prisma.usuarioLockout.delete({ where: { id: b.id } });
        await prisma.usuario.update({ where: { id: userId }, data: { exclusao_solicitada_em: null } });
    });

    it('a varredura só apaga depois da carência, e mantém os dados fiscais', async () => {
        await prisma.usuario.update({ where: { id: userId }, data: { cpf: '123.456.789-09', perfil_fiscal: 'nao_contribuinte', exclusao_solicitada_em: new Date(Date.now() - 5 * DIA) } });
        await prisma.cadastroFiscalHistorico.create({ data: { usuario_id: userId, para_perfil: 'nao_contribuinte', snapshot: { cpf: '123.456.789-09' }, alterado_por: userId } });
        // Convite da fase de teste: guarda o e-mail, tem de sair junto com a conta.
        const emailDaConta = (await prisma.usuario.findUniqueOrThrow({ where: { id: userId } })).email.trim().toLowerCase();
        await prisma.conviteTeste.deleteMany({ where: { email: emailDaConta } });
        await prisma.conviteTeste.create({ data: { tipo: 'pessoa', email: emailDaConta } });

        expect(await ContaExclusaoService.executarPendentes()).toEqual([]);
        expect((await prisma.usuario.findUniqueOrThrow({ where: { id: userId } })).deleted).toBe(false);

        await prisma.usuario.update({ where: { id: userId }, data: { exclusao_solicitada_em: new Date(Date.now() - (ContaExclusaoService.CARENCIA_DIAS + 1) * DIA) } });
        expect(await ContaExclusaoService.executarPendentes()).toEqual([userId]);

        const u = await prisma.usuario.findUniqueOrThrow({ where: { id: userId } });
        expect(u.deleted).toBe(true);
        expect(u.email).toMatch(/@feirinha\.invalido$/);
        // Coluna viva zerada (o CPF é único: a pessoa pode se cadastrar de novo);
        // o retrato final está no histórico, que fica 6 anos.
        expect(u.cpf).toBeNull();
        expect(await prisma.conviteTeste.count({ where: { email: emailDaConta } })).toBe(0);
        const hist = await prisma.cadastroFiscalHistorico.findMany({ where: { usuario_id: userId }, orderBy: { criado_em: 'asc' } });
        expect(hist).toHaveLength(2);
        expect(hist[1].snapshot).toMatchObject({ cpf: '123.456.789-09', motivo: 'exclusao_de_conta' });
        // segunda varredura não repete
        expect(await ContaExclusaoService.executarPendentes()).toEqual([]);
    });

    it('dados fiscais de conta excluída são apagados só depois de 6 anos', async () => {
        const seisAnosMenosUmDia = new Date(); seisAnosMenosUmDia.setFullYear(seisAnosMenosUmDia.getFullYear() - 6); seisAnosMenosUmDia.setDate(seisAnosMenosUmDia.getDate() + 1);
        await prisma.usuario.update({ where: { id: userId }, data: { deleted: true, deleted_at: seisAnosMenosUmDia } });
        await prisma.cadastroFiscalHistorico.create({ data: { usuario_id: userId, para_perfil: 'nao_contribuinte', snapshot: { cpf: '123.456.789-09', motivo: 'exclusao_de_conta' }, alterado_por: userId } });

        expect(await ContaExclusaoService.purgarFiscalExpirado()).toBe(0);
        expect(await prisma.cadastroFiscalHistorico.count({ where: { usuario_id: userId } })).toBe(1);

        const seteAnos = new Date(); seteAnos.setFullYear(seteAnos.getFullYear() - 7);
        await prisma.usuario.update({ where: { id: userId }, data: { deleted_at: seteAnos } });
        expect(await ContaExclusaoService.purgarFiscalExpirado()).toBe(1);
        expect(await prisma.cadastroFiscalHistorico.count({ where: { usuario_id: userId } })).toBe(0);
        expect(await ContaExclusaoService.purgarFiscalExpirado()).toBe(0);
    });

    it('logs de acesso e auditoria ficam 2 anos por padrão', () => {
        const svc = new SecurityLogCleanupService();
        expect(svc.logRetentionDays).toBe(730);
        expect(svc.auditRetentionDays).toBe(730);
        expect(ContaExclusaoService.RETENCAO_FISCAL_ANOS).toBe(6);
    });

    describe('conta nova com o mesmo CPF (recuperação só por documento de identidade)', () => {
        const CPF = '123.456.789-09';
        let antigaId: string;
        let novaId: string;
        let moderadorId: string;

        beforeEach(async () => {
            antigaId = userId;
            await prisma.usuario.update({ where: { id: antigaId }, data: { cpf: CPF, perfil_fiscal: 'nao_contribuinte', perfil_fiscal_em: new Date() } });
            await UserService.deleteUser(antigaId); // retrato fiscal vai para o histórico, coluna viva zerada
            // conta nova da mesma pessoa (ou de quem sabe o CPF dela)
            const nova = await UserService.createUser({ email: `nova-${Date.now()}@example.com`, senha: 'TestPass123@' });
            novaId = nova.id;
            moderadorId = (await TestSetup.seedTestData()).users[1].id;
        });

        it('o CPF fica livre: a conta nova cadastra o mesmo CPF sem ser ligada à antiga', async () => {
            await prisma.usuario.update({ where: { id: novaId }, data: { cpf: CPF } });
            const u = await prisma.usuario.findUniqueOrThrow({ where: { id: novaId } });
            expect(u.conta_anterior_id).toBeNull();
            expect(await ContaAnteriorService.dadosRecuperados(novaId)).toBeNull();
            // mas a moderação enxerga a candidata
            const cand = await ContaAnteriorService.candidata(novaId);
            expect(cand).toMatchObject({ usuario_id: antigaId, documento: 'cpf' });
        });

        it('sem identidade aprovada, vincular é recusado', async () => {
            await prisma.usuario.update({ where: { id: novaId }, data: { cpf: CPF } });
            await expect(ContaAnteriorService.vincular(novaId, moderadorId)).rejects.toThrow(/documento de identidade/);
            const img = await prisma.imagem.create({ data: { imagem_url: `doc-${novaId}`, uploaded_by: novaId }, select: { id: true } });
            await prisma.usuarioIdentidade.create({ data: { usuario_id: novaId, imagem_id: img.id, status: 'pendente' } });
            await expect(ContaAnteriorService.vincular(novaId, moderadorId)).rejects.toThrow(/documento de identidade/);
        });

        it('com identidade aprovada, a moderação vincula e a conta nova recupera o histórico', async () => {
            await prisma.usuario.update({ where: { id: novaId }, data: { cpf: CPF } });
            const img = await prisma.imagem.create({ data: { imagem_url: `doc-${novaId}`, uploaded_by: novaId }, select: { id: true } });
            await prisma.usuarioIdentidade.create({ data: { usuario_id: novaId, imagem_id: img.id, status: 'aprovada' } });

            const r = await ContaAnteriorService.vincular(novaId, moderadorId);
            expect(r).toMatchObject({ ok: true, conta_anterior_id: antigaId });

            const dados = await ContaAnteriorService.dadosRecuperados(novaId);
            expect(dados?.conta_anterior_id).toBe(antigaId);
            expect(dados?.cadastro_fiscal_historico.some((h) => (h.snapshot as any)?.cpf === CPF)).toBe(true);
            expect(await prisma.adminActionLog.count({ where: { action: 'conta_anterior_vinculada', target_id: novaId } })).toBe(1);

            // uma conta apagada só é recuperada uma vez
            const terceira = await UserService.createUser({ email: `terceira-${Date.now()}@example.com`, senha: 'TestPass123@' });
            await prisma.usuario.update({ where: { id: terceira.id }, data: { cpf: null, cnpj: null } });
            expect(await ContaAnteriorService.candidata(terceira.id)).toBeNull();
        });

        it('sem CPF/CNPJ cadastrado não há candidata', async () => {
            expect(await ContaAnteriorService.candidata(novaId)).toBeNull();
        });
    });

    describe('trilha de exclusão/recuperação (conta_exclusao_historico)', () => {
        async function grantModeracao(uid: string) {
            const [func, acesso] = await Promise.all([
                prisma.funcionalidade.findUnique({ where: { funcionalidade: 'moderacao' } }),
                prisma.acesso.findUnique({ where: { acesso: 'gerenciar' } }),
            ]);
            if (!func || !acesso) throw new Error('Seed sem moderacao/gerenciar');
            await prisma.usuarioFuncionalidadeAcesso.create({ data: { usuario_id: uid, funcionalidade_id: func.id, acesso_id: acesso.id, granted_by: uid } });
        }

        it('registra pedido, cancelamento, execução e retenção fiscal, com ator e IP', async () => {
            await request(app).delete('/auth/me').set(auth(token)).send({ senha: 'TestPass123@' }).expect(200);
            const t2 = await TestSetup.createTestSession(userId);
            await request(app).post('/auth/me/exclusao/cancelar').set(auth(t2)).expect(200);
            await prisma.usuario.update({ where: { id: userId }, data: { cpf: '123.456.789-09', perfil_fiscal_em: new Date(), exclusao_solicitada_em: new Date(Date.now() - 40 * DIA) } });
            await ContaExclusaoService.executarPendentes();

            const trilha = await ContaExclusaoHistoricoService.listar(userId);
            expect(trilha.map((e) => e.evento)).toEqual(['exclusao_solicitada', 'exclusao_cancelada', 'fiscal_retido', 'exclusao_executada']);
            expect(trilha[0].ator?.id).toBe(userId);
            expect(trilha[0].ip).toBeTruthy();
            expect(trilha[2].ator).toBeNull();                         // sistema
            expect(trilha[2].metadata).toMatchObject({ cpf: true, cnpj: false }); // nunca o número
            expect(JSON.stringify(trilha)).not.toContain('123.456.789-09');
        });

        // 2026-12-26: o documento mora no bucket privado; a exclusão chamava a
        // função que apaga do bucket público e o arquivo ficava para trás.
        it('a exclusão apaga o documento de identidade do bucket PRIVADO', async () => {
            const chave = `documentos/teste-${userId}.jpg`;
            const img = await prisma.imagem.create({ data: { imagem_url: chave, uploaded_by: userId }, select: { id: true } });
            await prisma.usuarioIdentidade.create({ data: { usuario_id: userId, imagem_id: img.id, status: 'aprovada' } });
            const privado = jest.spyOn(SpacesService, 'deletePrivateFile').mockResolvedValue(undefined);
            const publico = jest.spyOn(SpacesService, 'deleteFile').mockResolvedValue(undefined);
            try {
                await UserService.deleteUser(userId);
                expect(privado).toHaveBeenCalledWith(chave);
                expect(publico).not.toHaveBeenCalled();
                expect(await prisma.usuarioIdentidade.count({ where: { usuario_id: userId } })).toBe(0);
            } finally {
                privado.mockRestore();
                publico.mockRestore();
            }
        });

        it('vínculo gera evento nas duas contas, com o moderador como ator; a moderação lê pela rota', async () => {
            await prisma.usuario.update({ where: { id: userId }, data: { cpf: '123.456.789-09', perfil_fiscal_em: new Date() } });
            await UserService.deleteUser(userId);
            const nova = await UserService.createUser({ email: `nova-${Date.now()}@example.com`, senha: 'TestPass123@' });
            await prisma.usuario.update({ where: { id: nova.id }, data: { cpf: '123.456.789-09' } });
            const img = await prisma.imagem.create({ data: { imagem_url: `doc-${nova.id}`, uploaded_by: nova.id }, select: { id: true } });
            await prisma.usuarioIdentidade.create({ data: { usuario_id: nova.id, imagem_id: img.id, status: 'aprovada' } });
            const moderador = (await TestSetup.seedTestData()).users[1].id;
            await ContaAnteriorService.vincular(nova.id, moderador, '10.0.0.9');

            const daNova = await ContaExclusaoHistoricoService.listar(nova.id);
            expect(daNova.map((e) => e.evento)).toEqual(['conta_anterior_vinculada', 'historico_recuperado_por']);
            expect(daNova.every((e) => e.ator?.id === moderador)).toBe(true);
            expect(daNova[0].conta_relacionada?.id).toBe(userId);
            expect(daNova[0].ip).toBe('10.0.0.9');

            // sem grant: 403; com moderacao/gerenciar: a mesma trilha
            const tokenNova = await TestSetup.createTestSession(nova.id);
            await request(app).get(`/auth/moderacao/usuarios/${nova.id}/historico-exclusao`).set(auth(tokenNova)).expect(403);
            await grantModeracao(moderador);
            const tokenMod = await TestSetup.createTestSession(moderador);
            const res = await request(app).get(`/auth/moderacao/usuarios/${nova.id}/historico-exclusao`).set(auth(tokenMod)).expect(200);
            expect(res.body.map((e: any) => e.evento)).toEqual(['conta_anterior_vinculada', 'historico_recuperado_por']);
            expect(res.body[0].rotulo).toBe('Histórico da conta anterior vinculado');
        });
    });

    describe('conta com a marca antiga de suspensão não entra', () => {
        it('login por senha e pelo provedor são recusados', async () => {
            const moderador = (await TestSetup.seedTestData()).users[1].id;
            await prisma.usuario.update({ where: { id: userId }, data: { banned: true, banned_at: new Date(), banned_by: moderador, banned_motivo: 'teste' } });
            await expect(UserService.login('test@example.com', 'TestPass123@')).rejects.toThrow(/suspensa/);
            await expect(UserService.loginComProvedor(userId)).rejects.toThrow(/suspensa/);
        });
    });
});
