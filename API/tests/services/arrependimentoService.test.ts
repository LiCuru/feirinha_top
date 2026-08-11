import { describe, it, expect, beforeAll, beforeEach, afterAll, jest } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { ProdutoVendaService } from '../../src/services/marketplace/produtoVendaService';
import { CompraService } from '../../src/services/marketplace/compraService';
import { RepasseService } from '../../src/services/marketplace/repasseService';
import { DenunciaService } from '../../src/services/social/denunciaService';
import { EfiPixService } from '../../src/services/marketplace/efiPixService';

// ── About this suite ─────────────────────────────────────────────────────────
// Arrependimento do comprador (CDC art. 49):
//   entregue → solicitar (dentro da janela) → devolucao_solicitada
//     → aceitar → reembolsado (integral, unidades devolvidas)
// NÃO existe recusa (direito potestativo) — abuso vira denúncia de usuário.
// Regras de borda: perecível não tem janela; fora do prazo recusa a
// solicitação; só o comprador solicita; workflow do vendedor travado durante
// a análise; a fila de repasses ignora pedidos em disputa.

let vendedor: any;
let comprador: any;
// Toda compra passa pelo FreteService: sem método escolhido o pedido é a
// retirada combinada, que só vale na área atendida pelo vendedor. Por isso os
// dois lados moram no mesmo município e o vendedor tem retirada ligada.
let enderecoComprador: string;

async function criarEndereco(userId: string, cep: string) {
    const e = await prisma.endereco.create({
        data: { cep, localidade: 'Belo Horizonte', uf: 'MG', ibge_code: '3106200', created_by: userId },
        select: { id: true },
    });
    await prisma.usuarioEndereco.create({
        data: { usuario_id: userId, endereco_id: e.id, modified_by: userId, modification_type: 'CREATE' },
    });
    return e.id;
}

async function limpar(ids: string[]) {
    if (!ids.length) return;
    await prisma.compra.deleteMany({
        where: { OR: [{ usuario_comprador_id: { in: ids } }, { usuario_vendedor_id: { in: ids } }] },
    });
    await prisma.produtoVenda.deleteMany({ where: { usuario_vendedor_id: { in: ids } } });
    await prisma.produtoUnidade.deleteMany({ where: { created_by: { in: ids } } });
    await prisma.notificacao.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.usuarioEndereco.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.endereco.deleteMany({ where: { created_by: { in: ids } } });
}

async function novoProduto(enviavel: boolean) {
    const created = await ProdutoVendaService.create(vendedor.id, {
        titulo: enviavel ? 'Café de Teste' : 'Alface de Teste',
        unidades_tipo: [{ unidade: 'unidade', quantidade_por_unidade: 1, preco: 30, quantidade_inicial: 5 }],
        enviavel_correios: enviavel,
        // Correios exige peso declarado (o frete é cotado por ele).
        ...(enviavel ? { peso_gramas: 500 } : {}),
    } as any);
    return (created as any).variantes[0].id as string;
}

async function pedidoEntregue(tipoId: string): Promise<string> {
    const compra: any = await CompraService.create(comprador.id, { produto_unidade_tipo_id: tipoId, endereco_id: enderecoComprador });
    await (CompraService as any).markPaidByTxid(compra.pix.txid, 'E2E-TEST', {});
    await CompraService.marcarSeparado(compra.id, vendedor.id);
    await CompraService.marcarConferido(compra.id, vendedor.id);
    await CompraService.marcarEntregue(compra.id, vendedor.id);
    return compra.id;
}

beforeAll(async () => {
    vendedor = await createUserWithPassword({ email: `arr-vend-${randomUUID()}@example.com`, senha: 'Senha123!' });
    comprador = await createUserWithPassword({ email: `arr-comp-${randomUUID()}@example.com`, senha: 'Senha123!' });
    await prisma.usuario.update({ where: { id: vendedor.id }, data: { pix_key: 'arr@pix.test', pix_key_type: 'email', retirada_local: true } });
});

afterAll(async () => {
    await limpar([vendedor.id, comprador.id]);
    await prisma.usuario.deleteMany({ where: { id: { in: [vendedor.id, comprador.id] } } });
});

beforeEach(async () => {
    await limpar([vendedor.id, comprador.id]);
    await criarEndereco(vendedor.id, '30110-002');
    enderecoComprador = await criarEndereco(comprador.id, '30110-001');
    jest.spyOn(EfiPixService, 'createCharge').mockImplementation((async (a: any) => ({
        txid: 'tx' + randomUUID().replace(/-/g, ''),
        locId: null,
        pixCopiaCola: '00020126BRPIX' + a.valorCentavos,
        qrcodeImagem: null,
        expiracaoSegundos: 3600,
    })) as any);
    jest.spyOn(EfiPixService, 'refund').mockResolvedValue({ id: 'ref', status: 'DEVOLVIDO' } as any);
});

describe('elegibilidade', () => {
    it('não perecível entregue: elegivel=true com prazo; perecível: false', async () => {
        const naoPerecivelId = await pedidoEntregue(await novoProduto(true));
        const perecivelId = await pedidoEntregue(await novoProduto(false));
        const c1: any = await CompraService.getById(naoPerecivelId, comprador.id);
        const c2: any = await CompraService.getById(perecivelId, comprador.id);
        expect(c1.devolucao.elegivel).toBe(true);
        expect(c1.devolucao.ate).not.toBeNull();
        expect(c2.devolucao.elegivel).toBe(false);
    });

    it('recusa solicitação de perecível (sem janela) e de quem não é o comprador', async () => {
        const perecivelId = await pedidoEntregue(await novoProduto(false));
        await expect(CompraService.solicitarDevolucao(perecivelId, comprador.id, null))
            .rejects.toThrow(/encerrada|perecíveis/i);
        const okId = await pedidoEntregue(await novoProduto(true));
        await expect(CompraService.solicitarDevolucao(okId, vendedor.id, null))
            .rejects.toThrow(/apenas o comprador/i);
    });

    it('recusa fora da janela (liberação já vencida)', async () => {
        const compraId = await pedidoEntregue(await novoProduto(true));
        await prisma.compra.update({
            where: { id: compraId },
            data: { liberacao_prevista: new Date(Date.now() - 1000) },
        });
        await expect(CompraService.solicitarDevolucao(compraId, comprador.id, null))
            .rejects.toThrow(/encerrada/i);
    });
});

describe('fluxo solicitar → aceitar / recusar', () => {
    it('solicitar trava o workflow e tira da fila de repasses; aceitar reembolsa integral', async () => {
        const compraId = await pedidoEntregue(await novoProduto(true));
        const c: any = await CompraService.solicitarDevolucao(compraId, comprador.id, 'Mudei de ideia');
        expect(c.status).toBe('devolucao_solicitada');
        expect(c.devolucao.solicitada).toBe(true);

        // Workflow do vendedor travado durante a análise.
        await expect(CompraService.marcarEntregue(compraId, vendedor.id)).rejects.toThrow(/não pode ser alterada/i);
        // Fora da fila de repasses (nem liberados nem aguardando).
        const fila = await RepasseService.fila();
        expect([...fila.liberados, ...fila.aguardando].some((r) => r.compra_id === compraId)).toBe(false);

        await prisma.pagamentoPix.update({ where: { compra_id: compraId }, data: { end_to_end_id: 'E2E-TEST' } });
        const done: any = await CompraService.aceitarDevolucao(compraId, vendedor.id);
        expect(done.status).toBe('reembolsado');
        // Unidades do pedido consumidas como devolvidas.
        const unidades = await prisma.produtoUnidade.findMany({
            where: { compra_produto: { compra_id: compraId } },
            select: { status: true },
        });
        expect(unidades.every((u) => u.status === 'devolvido')).toBe(true);
        // Audit: solicitação + aceite registrados.
        const eventos = await prisma.compraStatusEvento.findMany({
            where: { compra_id: compraId }, select: { acao: true },
        });
        const acoes = eventos.map((e) => e.acao);
        expect(acoes).toContain('solicitar_devolucao');
        expect(acoes).toContain('aceitar_devolucao');
        expect(acoes).toContain('reembolsar');
    });

    it('não existe recusa; abuso vira denúncia do comprador sem bloquear o reembolso', async () => {
        const compraId = await pedidoEntregue(await novoProduto(true));
        await CompraService.solicitarDevolucao(compraId, comprador.id, 'Consumi metade mas quero devolver');
        // O vendedor registra a denúncia do comprador (fila da moderação)…
        const denuncia: any = await DenunciaService.file(vendedor.id, 'usuario', comprador.id, {
            motivo: 'golpe',
            detalhe: `[Devolução do pedido ${compraId.slice(0, 8)}] Produto veio consumido pela metade.`,
        });
        expect(denuncia.status).toBe('pendente');
        // …e mesmo assim o reembolso segue: o direito não pode ser negado.
        await prisma.pagamentoPix.update({ where: { compra_id: compraId }, data: { end_to_end_id: 'E2E-TEST' } });
        const done: any = await CompraService.aceitarDevolucao(compraId, vendedor.id);
        expect(done.status).toBe('reembolsado');
        // Limpeza da denúncia (fora do cascade dos usuários? usuario cascade cobre).
        await prisma.denuncia.deleteMany({ where: { usuario_id: comprador.id } });
    });

    it('aceite automático: silêncio de N dias reembolsa como sistema; recente e desligado ficam intactos', async () => {
        const prev = process.env.MARKETPLACE_DEVOLUCAO_AUTO_ACEITE_DIAS;
        try {
            // Dois pedidos em devolução: um "velho" (solicitado há 4 dias) e um recente.
            const velhoId = await pedidoEntregue(await novoProduto(true));
            const recenteId = await pedidoEntregue(await novoProduto(true));
            await CompraService.solicitarDevolucao(velhoId, comprador.id, null);
            await CompraService.solicitarDevolucao(recenteId, comprador.id, null);
            await prisma.pagamentoPix.updateMany({
                where: { compra_id: { in: [velhoId, recenteId] } }, data: { end_to_end_id: 'E2E-TEST' },
            });
            // Backdate da solicitação do "velho" para -4 dias.
            await prisma.compraStatusEvento.updateMany({
                where: { compra_id: velhoId, acao: 'solicitar_devolucao' },
                data: { criado_em: new Date(Date.now() - 4 * 24 * 60 * 60 * 1000) },
            });

            // Desligado (0) → nada acontece.
            process.env.MARKETPLACE_DEVOLUCAO_AUTO_ACEITE_DIAS = '0';
            expect((await CompraService.autoAceitarDevolucoesSilenciosas()).aceitas).toBe(0);

            // Ligado (3 dias) → só o velho é aceito, como SISTEMA.
            process.env.MARKETPLACE_DEVOLUCAO_AUTO_ACEITE_DIAS = '3';
            const { aceitas } = await CompraService.autoAceitarDevolucoesSilenciosas();
            expect(aceitas).toBe(1);

            const velho = await prisma.compra.findUnique({ where: { id: velhoId }, select: { status: true } });
            const recente = await prisma.compra.findUnique({ where: { id: recenteId }, select: { status: true } });
            expect(velho!.status).toBe('reembolsado');
            expect(recente!.status).toBe('devolucao_solicitada');

            // Audit: aceite com ator NULL (sistema) e nota de automático.
            const aceite = await prisma.compraStatusEvento.findFirst({
                where: { compra_id: velhoId, acao: 'aceitar_devolucao' },
                select: { ator_id: true, nota: true },
            });
            expect(aceite!.ator_id).toBeNull();
            expect(aceite!.nota).toMatch(/autom/i);
            // Vendedor avisado de que o sistema agiu.
            const notif = await prisma.notificacao.findFirst({
                where: { usuario_id: vendedor.id, tipo: 'devolucao_auto_aceita' },
            });
            expect(notif).not.toBeNull();
        } finally {
            process.env.MARKETPLACE_DEVOLUCAO_AUTO_ACEITE_DIAS = prev;
        }
    });

    it('varredura resiliente: falha num pedido não impede os demais', async () => {
        const prev = process.env.MARKETPLACE_DEVOLUCAO_AUTO_ACEITE_DIAS;
        try {
            const quebradoId = await pedidoEntregue(await novoProduto(true));
            const okId = await pedidoEntregue(await novoProduto(true));
            await CompraService.solicitarDevolucao(quebradoId, comprador.id, null);
            await CompraService.solicitarDevolucao(okId, comprador.id, null);
            await prisma.compraStatusEvento.updateMany({
                where: { acao: 'solicitar_devolucao', compra_id: { in: [quebradoId, okId] } },
                data: { criado_em: new Date(Date.now() - 4 * 24 * 60 * 60 * 1000) },
            });
            // Com PSP configurado, um pedido sem endToEndId não tem como ser
            // devolvido pela Efí → executarReembolso lança e é pulado; o outro
            // segue normalmente. (Sem PSP a devolução é manual e nunca falha,
            // então forçamos o caminho Efí para exercitar a resiliência.)
            jest.spyOn(EfiPixService, 'isConfigured').mockReturnValue(true);
            await prisma.pagamentoPix.update({ where: { compra_id: quebradoId }, data: { end_to_end_id: null, split_mode: 'efi' } });
            await prisma.pagamentoPix.update({ where: { compra_id: okId }, data: { end_to_end_id: 'E2E-TEST', split_mode: 'efi' } });

            process.env.MARKETPLACE_DEVOLUCAO_AUTO_ACEITE_DIAS = '3';
            const { aceitas } = await CompraService.autoAceitarDevolucoesSilenciosas();
            expect(aceitas).toBe(1);
            const ok = await prisma.compra.findUnique({ where: { id: okId }, select: { status: true } });
            const quebrado = await prisma.compra.findUnique({ where: { id: quebradoId }, select: { status: true } });
            expect(ok!.status).toBe('reembolsado');
            expect(quebrado!.status).toBe('devolucao_solicitada'); // fica para a próxima rodada
        } finally {
            process.env.MARKETPLACE_DEVOLUCAO_AUTO_ACEITE_DIAS = prev;
        }
    });

    it('aceitar/recusar só pelo vendedor e só com devolução pendente', async () => {
        const compraId = await pedidoEntregue(await novoProduto(true));
        await expect(CompraService.aceitarDevolucao(compraId, vendedor.id))
            .rejects.toThrow(/não há devolução/i);
        await CompraService.solicitarDevolucao(compraId, comprador.id, null);
        await expect(CompraService.aceitarDevolucao(compraId, comprador.id))
            .rejects.toThrow(/apenas o vendedor/i);
    });
});
