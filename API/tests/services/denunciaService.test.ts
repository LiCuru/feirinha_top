import { describe, it, expect, beforeAll, beforeEach, afterAll } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { DenunciaService } from '../../src/services/social/denunciaService';
import { UsuarioSuspensaoService } from '../../src/services/user/usuarioSuspensaoService';

// Denúncias (produto / usuário) + o que a moderação faz ao decidir: a ação
// é EXECUTADA pelo service (remover anúncio, suspender), com nota obrigatória.

let denunciante: any;
let alvo: any;
let moderador: any;
let produtoId: string;

async function limpar() {
    await prisma.denuncia.deleteMany({ where: { denunciante_id: { in: [denunciante.id, alvo.id, moderador.id] } } });
    await prisma.notificacao.deleteMany({ where: { usuario_id: { in: [denunciante.id, alvo.id, moderador.id] } } });
    await prisma.adminActionLog.deleteMany({ where: { admin_id: moderador.id } });
    await prisma.usuario.update({ where: { id: alvo.id }, data: { banned: false, banned_by: null, banned_at: null, banned_motivo: null } });
    await prisma.produtoVenda.updateMany({ where: { id: produtoId }, data: { ativo: true } });
}

beforeAll(async () => {
    denunciante = await createUserWithPassword({ email: `den-a-${randomUUID()}@example.com`, senha: 'Senha123!' });
    alvo = await createUserWithPassword({ email: `den-b-${randomUUID()}@example.com`, senha: 'Senha123!' });
    moderador = await createUserWithPassword({ email: `den-m-${randomUUID()}@example.com`, senha: 'Senha123!' });
    // Anúncio mínimo do alvo (só o que a denúncia precisa: existir e ter vendedor).
    const p = await prisma.produtoVenda.create({
        data: { usuario_vendedor_id: alvo.id, ativo: true },
        select: { id: true },
    });
    produtoId = p.id;
});

afterAll(async () => {
    await limpar();
    await prisma.produtoVenda.deleteMany({ where: { id: produtoId } });
    await prisma.usuario.deleteMany({ where: { id: { in: [denunciante.id, alvo.id, moderador.id] } } });
});

beforeEach(limpar);

describe('DenunciaService — fila e decisão com ação', () => {
    it('review exige nota; improcedente não executa ação', async () => {
        const d = await DenunciaService.file(denunciante.id, 'produto', produtoId, { motivo: 'ofensivo', detalhe: 'x' });
        await expect(DenunciaService.review(d.id, moderador.id, 'procedente', 'remover_produto', '')).rejects.toThrow(/obrigatório/i);
        await expect(DenunciaService.review(d.id, moderador.id, 'improcedente', 'remover_produto', 'nada a ver')).rejects.toThrow(/improcedente/i);
        await expect(DenunciaService.review(d.id, moderador.id, 'procedente', 'inventada', 'x')).rejects.toThrow(/Ação inválida/i);
        const r = await DenunciaService.review(d.id, moderador.id, 'improcedente', 'nenhuma', 'Sem fundamento');
        expect(r.action_taken).toBe('nenhuma');
        const row = await prisma.denuncia.findUnique({ where: { id: d.id } });
        expect(row?.status).toBe('improcedente');
        expect(row?.review_nota).toBe('Sem fundamento');
        expect(await DenunciaService.isDenounced('produto', produtoId)).toBe(false);
        await expect(DenunciaService.review(d.id, moderador.id, 'procedente', 'nenhuma', 'de novo')).rejects.toThrow(/já está/i);
    });

    it('remover_produto desativa o anúncio e avisa o vendedor com a nota', async () => {
        const d = await DenunciaService.file(denunciante.id, 'produto', produtoId, { motivo: 'sementes_ilegais', detalhe: null });
        await DenunciaService.review(d.id, moderador.id, 'procedente', 'remover_produto', 'Venda de semente sem autorização');
        const p = await prisma.produtoVenda.findUnique({ where: { id: produtoId }, select: { ativo: true } });
        expect(p?.ativo).toBe(false);
        const n = await prisma.notificacao.findFirst({ where: { usuario_id: alvo.id, tipo: 'produto_removido_moderacao' } });
        expect(n?.corpo).toBe('Venda de semente sem autorização');
        // Procedente = alvo continua "denunciado" (filtro DENUNCIA_ATIVA).
        expect(await DenunciaService.isDenounced('produto', produtoId)).toBe(true);
        const lista = await DenunciaService.list({ tipo: 'produto' });
        const item: any = lista.find((x: any) => x.id === d.id);
        expect(item.produto?.ativo).toBe(false);
        expect(item.review_nota).toBe('Venda de semente sem autorização');
    });

    it('ação de produto numa denúncia de usuário (e vice-versa) é recusada', async () => {
        const du = await DenunciaService.file(denunciante.id, 'usuario', alvo.id, { motivo: 'golpe', detalhe: 'pediu pix fora' });
        await expect(DenunciaService.review(du.id, moderador.id, 'procedente', 'remover_produto', 'x')).rejects.toThrow(/denúncia de produto/i);
        const dp = await DenunciaService.file(denunciante.id, 'produto', produtoId, { motivo: 'outro', detalhe: null });
        await expect(DenunciaService.review(dp.id, moderador.id, 'procedente', 'suspender_usuario', 'x')).rejects.toThrow(/denúncia de usuário/i);
    });

    it('suspender_usuario bane a conta, registra admin_action_log e a lista marca usuario_suspenso', async () => {
        const d = await DenunciaService.file(denunciante.id, 'usuario', alvo.id, { motivo: 'golpe', detalhe: 'comprovante falso' });
        await DenunciaService.review(d.id, moderador.id, 'procedente', 'suspender_usuario', 'Comprovante reciclado em 3 vendas');
        const u = await prisma.usuario.findUnique({ where: { id: alvo.id }, select: { banned: true, banned_by: true, banned_motivo: true, banned_at: true } });
        expect(u?.banned).toBe(true);
        expect(u?.banned_by).toBe(moderador.id);
        expect(u?.banned_motivo).toBe('Comprovante reciclado em 3 vendas');
        expect(u?.banned_at).not.toBeNull();
        const log = await prisma.adminActionLog.findFirst({ where: { admin_id: moderador.id, action: 'suspender_usuario', target_id: alvo.id } });
        expect(log?.reason).toBe('Comprovante reciclado em 3 vendas');
        const lista = await DenunciaService.list({ tipo: 'usuario' });
        expect((lista.find((x: any) => x.id === d.id) as any).usuario_suspenso).toBe(true);
        expect(await UsuarioSuspensaoService.bannedSellerIds()).toContain(alvo.id);
        // Suspender de novo: erro claro; a denúncia seguinte fica pendente.
        const d2 = await DenunciaService.file(moderador.id, 'usuario', alvo.id, { motivo: 'spam', detalhe: null });
        await expect(DenunciaService.review(d2.id, moderador.id, 'procedente', 'suspender_usuario', 'x')).rejects.toThrow(/já está suspenso/i);
        expect((await prisma.denuncia.findUnique({ where: { id: d2.id } }))?.status).toBe('pendente');
    });

    it('reativar reverte a suspensão com motivo e o histórico guarda ida e volta', async () => {
        await UsuarioSuspensaoService.suspender(alvo.id, moderador.id, 'Teste');
        await expect(UsuarioSuspensaoService.reativar(alvo.id, moderador.id, '')).rejects.toThrow(/obrigatório/i);
        const st = await UsuarioSuspensaoService.reativar(alvo.id, moderador.id, 'Engano da moderação');
        expect(st.suspenso).toBe(false);
        expect(st.historico.map((h) => h.acao)).toEqual(['suspensa', 'reativada']);
        expect(st.historico[1].motivo).toBe('Engano da moderação');
        expect(st.historico[1].por?.id).toBe(moderador.id);
        await expect(UsuarioSuspensaoService.reativar(alvo.id, moderador.id, 'x')).rejects.toThrow(/não está suspenso/i);
        await expect(UsuarioSuspensaoService.suspender(moderador.id, moderador.id, 'x')).rejects.toThrow(/si mesmo/i);
        expect((await UsuarioSuspensaoService.listSuspensos()).some((s) => s.usuario.id === alvo.id)).toBe(false);
    });
});
