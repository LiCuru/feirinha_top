import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { ProdutoVendaService } from '../../src/services/marketplace/produtoVendaService';
import { CompraService } from '../../src/services/marketplace/compraService';
import { GrupoService } from '../../src/services/grupo/grupoService';
import { GrupoSuspensaoService } from '../../src/services/grupo/grupoSuspensaoService';

// D103 (2026-11-26) — GRUPO suspenso pela moderação. Antes só existia
// "revogar a autorização", que impede anúncio novo mas deixa os anúncios
// antigos no ar e os pedidos entrando.
//
// O anúncio e os pedidos nascem pessoais e são passados ao grupo direto no
// banco: o que se testa aqui é a suspensão, não os portões de venda por grupo.

let dona: any;
let comprador: any;
let moderadora: any;
let endereco: any;
let grupoId: string;
let slug: string;
let produto: any;
let pendenteId: string;
let pagoId: string;

const MUNICIPIO = { localidade: 'São Paulo', uf: 'SP', ibge_code: '3550308' };

async function enderecoEm(userId: string, cep: string) {
    const e = await prisma.endereco.create({ data: { cep, logradouro: 'Av Paulista', ...MUNICIPIO, created_by: userId } });
    await prisma.usuarioEndereco.create({ data: { usuario_id: userId, endereco_id: e.id, modified_by: userId, modification_type: 'CREATE' } });
    return e;
}

const statusDe = async (id: string) => (await prisma.compra.findUnique({ where: { id }, select: { status: true } }))?.status;
const naVitrine = async () => (await ProdutoVendaService.search({ q: produto.titulo })).items.some((p: any) => p.id === produto.id);

beforeAll(async () => {
    dona = await createUserWithPassword({ email: `d103-dona-${randomUUID()}@example.com`, senha: 'Senha123!' });
    comprador = await createUserWithPassword({ email: `d103-comp-${randomUUID()}@example.com`, senha: 'Senha123!' });
    moderadora = await createUserWithPassword({ email: `d103-mod-${randomUUID()}@example.com`, senha: 'Senha123!' });
    await prisma.usuario.update({ where: { id: dona.id }, data: { pix_key: 'grupo@example.com', pix_key_type: 'email', retirada_local: true } });
    await enderecoEm(dona.id, '01310-200');
    endereco = await enderecoEm(comprador.id, '01310-100');
    slug = `d103-grupo-${randomUUID().slice(0, 8)}`;
    grupoId = (await GrupoService.create(dona.id, { nome: 'Grupo D103', slug } as any)).id;

    const titulo = `Geleia D103 ${randomUUID().slice(0, 8)}`;
    const p: any = await ProdutoVendaService.create(dona.id, {
        titulo, descricao: 'Pote de 200 g',
        unidades_tipo: [{ unidade: 'un', quantidade_por_unidade: 1, preco: 12, quantidade_inicial: 5 }],
        semente_crioula: false,
    } as any);
    produto = { ...p, titulo, default_tipo_id: p.variantes[0].id };
    const pendente: any = await CompraService.create(comprador.id, { produto_unidade_tipo_id: produto.default_tipo_id, quantidade: 2, endereco_id: endereco.id });
    pendenteId = pendente.id;
    const pago: any = await CompraService.create(comprador.id, { produto_unidade_tipo_id: produto.default_tipo_id, quantidade: 1, endereco_id: endereco.id });
    await CompraService.confirmarPagamento(pago.id, dona.id);
    pagoId = pago.id;
    // Passa o anúncio e os dois pedidos para o grupo.
    await prisma.produtoVenda.update({ where: { id: produto.id }, data: { grupo_vendedor_id: grupoId, aprovado_em: new Date() } });
    await prisma.compra.updateMany({ where: { id: { in: [pendenteId, pagoId] } }, data: { grupo_vendedor_id: grupoId } });
});

afterAll(async () => {
    const ids = [dona.id, comprador.id, moderadora.id];
    await prisma.compra.deleteMany({ where: { OR: [{ usuario_comprador_id: { in: ids } }, { usuario_vendedor_id: { in: ids } }] } });
    await prisma.produtoVenda.deleteMany({ where: { usuario_vendedor_id: { in: ids } } });
    await prisma.produtoUnidade.deleteMany({ where: { created_by: { in: ids } } });
    await prisma.usuarioEndereco.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.endereco.deleteMany({ where: { created_by: { in: ids } } });
    await prisma.notificacao.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.adminActionLog.deleteMany({ where: { admin_id: { in: ids } } });
    await prisma.grupo.deleteMany({ where: { id: grupoId } });
    await prisma.usuario.deleteMany({ where: { id: { in: ids } } });
});

describe('D103 — suspender um grupo', () => {
    it('antes: a página pública, o anúncio e a vitrine respondem; a moderação vê os números', async () => {
        expect((await GrupoService.getPublicBySlug(slug) as any).id).toBe(grupoId);
        expect((await ProdutoVendaService.getParaVisitante(produto.id) as any).id).toBe(produto.id);
        expect(await naVitrine()).toBe(true);
        const st = await GrupoSuspensaoService.status(grupoId);
        expect(st.suspenso).toBe(false);
        expect(st.anuncios_ativos).toBe(1);
        expect(st.vendas_em_aberto).toBe(2);
    });

    it('suspender exige motivo; o pedido sem pagamento confirmado é cancelado, o pago fica e quem comprou é avisado', async () => {
        await expect(GrupoSuspensaoService.suspender(grupoId, moderadora.id, '  ')).rejects.toThrow(/Motivo/);
        const r = await GrupoSuspensaoService.suspender(grupoId, moderadora.id, 'Grupo suspenso para verificação.');
        expect(r.suspenso).toBe(true);
        expect(r.pedidos_cancelados).toBe(1);
        expect(r.pedidos_avisados).toBe(1);
        expect(await statusDe(pendenteId)).toBe('cancelado');
        expect(await statusDe(pagoId)).toBe('pago');

        const avisos = await prisma.notificacao.findMany({ where: { usuario_id: comprador.id }, select: { tipo: true, corpo: true, ref_id: true } });
        const cancelado = avisos.find((a) => a.tipo === 'pedido_cancelado' && a.ref_id === pendenteId);
        expect(cancelado?.corpo).toMatch(/O grupo que vendia foi suspenso/);
        const suspenso = avisos.find((a) => a.tipo === 'vendedor_suspenso' && a.ref_id === pagoId);
        expect(suspenso?.corpo).toMatch(/Guarde o comprovante do Pix/);
        for (const a of [cancelado, suspenso]) expect(a?.corpo).not.toMatch(/golpe|fraude|boletim|devolução|não se responsabiliza/i);
        // Quem responde pelo grupo é avisada, com o motivo.
        const daDona = await prisma.notificacao.findFirst({ where: { usuario_id: dona.id, tipo: 'grupo_suspenso' }, select: { corpo: true } });
        expect(daDona?.corpo).toBe('Grupo suspenso para verificação.');
        await expect(GrupoSuspensaoService.suspender(grupoId, moderadora.id, 'De novo')).rejects.toThrow(/já está suspenso/);
    });

    it('suspenso: página pública, anúncio e vitrine somem; ninguém compra nem publica pelo grupo', async () => {
        await expect(GrupoService.getPublicBySlug(slug)).rejects.toThrow();
        await expect(ProdutoVendaService.getParaVisitante(produto.id)).rejects.toThrow();
        expect(await naVitrine()).toBe(false);
        await expect(CompraService.create(comprador.id, { produto_unidade_tipo_id: produto.default_tipo_id, quantidade: 1, endereco_id: endereco.id }))
            .rejects.toThrow(/não está recebendo pedidos/);
        await expect(CompraService.createFromCart(comprador.id, [{ produto_unidade_tipo_id: produto.default_tipo_id, quantidade: 1 }], endereco.id))
            .rejects.toThrow(/não está recebendo pedidos/);
        await expect(ProdutoVendaService.create(dona.id, { titulo: 'Outro', unidades_tipo: [{ unidade: 'un', quantidade_por_unidade: 1, preco: 5, quantidade_inicial: 1 }] } as any, grupoId))
            .rejects.toThrow(/suspenso pela moderação/);
    });

    it('a conta de quem integra o grupo não é tocada', async () => {
        const u = await prisma.usuario.findUniqueOrThrow({ where: { id: dona.id }, select: { banned: true } });
        expect(u.banned).toBe(false);
    });

    it('reativar: tudo volta ao ar, o cancelamento não é desfeito e a trilha guarda as duas ações', async () => {
        const st = await GrupoSuspensaoService.reativar(grupoId, moderadora.id, 'Conferido.');
        expect(st.suspenso).toBe(false);
        expect(st.historico.map((h) => h.acao)).toEqual(['suspenso', 'reativado']);
        expect((await GrupoService.getPublicBySlug(slug) as any).id).toBe(grupoId);
        expect((await GrupoService.getPublicBySlug(slug) as any)).not.toHaveProperty('suspenso_em');
        expect(await naVitrine()).toBe(true);
        expect(await statusDe(pendenteId)).toBe('cancelado');
        await expect(GrupoSuspensaoService.reativar(grupoId, moderadora.id, 'De novo')).rejects.toThrow(/não está suspenso/);
    });
});
