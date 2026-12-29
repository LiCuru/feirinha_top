import { describe, it, expect, beforeAll, beforeEach, afterAll } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { DenunciaService } from '../../src/services/social/denunciaService';
import { GrupoService } from '../../src/services/grupo/grupoService';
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

describe('D180 — denúncia contra grupo', () => {
    it('quem comprou do grupo denuncia o grupo; avisar chega às gestoras e revogar tira a venda', async () => {
        const g: any = await GrupoService.create(alvo.id, { nome: 'Grupo Denunciado', slug: `den-g-${randomUUID().slice(0, 8)}` } as any);
        const outro: any = await GrupoService.create(alvo.id, { nome: 'Outro Grupo', slug: `den-o-${randomUUID().slice(0, 8)}` } as any);
        const compra = await prisma.compra.create({ data: { usuario_comprador_id: denunciante.id, grupo_vendedor_id: g.id, status: 'entregue' } as any, select: { id: true } });
        try {
            const com = { motivo: 'golpe', detalhe: 'não chegou', compraId: compra.id };
            await expect(DenunciaService.file(denunciante.id, 'grupo', outro.id, com)).rejects.toThrow(/não é o grupo/i);
            await expect(DenunciaService.file(denunciante.id, 'usuario', alvo.id, com)).rejects.toThrow(/não é o vendedor/i);
            await expect(DenunciaService.file(moderador.id, 'grupo', g.id, com)).rejects.toThrow(/não faz parte/i);
            const d = await DenunciaService.file(denunciante.id, 'grupo', g.id, com);
            await expect(DenunciaService.file(denunciante.id, 'grupo', g.id, com)).rejects.toThrow(/ainda está analisando/i);

            const naFila: any = (await DenunciaService.list({ tipo: ['usuario', 'grupo'] })).find((x: any) => x.id === d.id);
            expect(naFila).toMatchObject({ grupo: { id: g.id, nome: 'Grupo Denunciado' }, grupo_vende: false, compra: { id: compra.id } });
            expect((await DenunciaService.list({ tipo: 'produto' })).some((x: any) => x.id === d.id)).toBe(false);

            await expect(DenunciaService.review(d.id, moderador.id, 'procedente', 'revogar_venda', 'x')).rejects.toThrow(/não tem autorização/i);
            await expect(DenunciaService.review(d.id, moderador.id, 'procedente', 'conta_bloqueada', 'x')).rejects.toThrow(/denúncia de usuário/i);
            await DenunciaService.review(d.id, moderador.id, 'procedente', 'avisar_usuario', 'Entreguem o pedido');
            expect((await prisma.notificacao.findFirst({ where: { usuario_id: alvo.id, tipo: 'aviso_moderacao' } }))?.corpo).toBe('Entreguem o pedido');

            // Julgada a primeira, um problema novo pode ser denunciado.
            const a = await prisma.grupoVendedorAutorizacao.create({ data: { grupo_id: g.id, requested_by: alvo.id, status: 'aprovada', reviewed_by: moderador.id, reviewed_at: new Date() } as any });
            const d2 = await DenunciaService.file(denunciante.id, 'grupo', g.id, com);
            await DenunciaService.review(d2.id, moderador.id, 'procedente', 'revogar_venda', 'De novo');
            expect((await prisma.grupoVendedorAutorizacao.findUnique({ where: { id: a.id } }))?.status).toBe('revogada');
        } finally {
            await prisma.denuncia.deleteMany({ where: { grupo_id: g.id } });
            await prisma.compra.deleteMany({ where: { id: compra.id } });
            await prisma.grupo.deleteMany({ where: { id: { in: [g.id, outro.id] } } });
        }
    });
});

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
        await expect(DenunciaService.review(dp.id, moderador.id, 'procedente', 'revogar_venda', 'x')).rejects.toThrow(/denúncia de usuário/i);
    });
});
