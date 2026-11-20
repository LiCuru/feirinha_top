import { describe, it, expect, beforeAll, beforeEach, afterAll, jest } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { ProdutoVendaService } from '../../src/services/marketplace/produtoVendaService';
import { CompraService } from '../../src/services/marketplace/compraService';
import { DenunciaService } from '../../src/services/social/denunciaService';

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
    await prisma.imagem.deleteMany({ where: { uploaded_by: { in: ids } } });
    await prisma.usuarioEndereco.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.endereco.deleteMany({ where: { created_by: { in: ids } } });
}

/**
 * `naoPerecivel=true` → artesanato/café (tem a janela do art. 49);
 * `false` → alface (perecível, sem janela). A elegibilidade vem de
 * `perecivel`, NÃO do Correios: aqui nenhum produto é enviável — artesanato
 * vendido só localmente continua com o direito.
 */
async function novoProduto(naoPerecivel: boolean, opts: { enviavel?: boolean } = {}) {
    const created = await ProdutoVendaService.create(vendedor.id, {
        titulo: naoPerecivel ? 'Café de Teste' : 'Alface de Teste',
        unidades_tipo: [{ unidade: 'unidade', quantidade_por_unidade: 1, preco: 30, quantidade_inicial: 5 }],
        perecivel: !naoPerecivel,
        enviavel_correios: !!opts.enviavel,
        // Correios exige peso declarado (o frete é cotado por ele).
        ...(opts.enviavel ? { peso_gramas: 500 } : {}),
    } as any);
    return (created as any).variantes[0].id as string;
}

/** Comprovante do reembolso (modo manual exige; imagem do próprio vendedor). */
async function comprovanteDoVendedor(): Promise<string> {
    const img = await prisma.imagem.create({
        data: { imagem_url: 'data:image/png;base64,iVBORw0KGgo=', mime_type: 'image/png', uploaded_by: vendedor.id },
        select: { id: true },
    });
    return img.id;
}

async function pedidoPago(tipoId: string): Promise<string> {
    const compra: any = await CompraService.create(comprador.id, { produto_unidade_tipo_id: tipoId, endereco_id: enderecoComprador });
    await (CompraService as any).markPaidByTxid(compra.pix.txid, 'E2E-TEST', {});
    return compra.id;
}

async function pedidoEntregue(tipoId: string): Promise<string> {
    const id = await pedidoPago(tipoId);
    await CompraService.marcarSeparado(id, vendedor.id);
    await CompraService.marcarConferido(id, vendedor.id);
    await CompraService.marcarEntregue(id, vendedor.id);
    return id;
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
});

describe('elegibilidade', () => {
    it('não perecível entregue: elegivel=true com prazo; perecível: false (motivo perecivel)', async () => {
        const naoPerecivelId = await pedidoEntregue(await novoProduto(true));
        const perecivelId = await pedidoEntregue(await novoProduto(false));
        const c1: any = await CompraService.getById(naoPerecivelId, comprador.id);
        const c2: any = await CompraService.getById(perecivelId, comprador.id);
        expect(c1.devolucao.elegivel).toBe(true);
        expect(c1.devolucao.ate).not.toBeNull();
        expect(c1.arrependimento).toMatchObject({ elegivel: true, motivo_inelegivel: null });
        expect(c1.pode_arrepender).toBe(true);
        expect(c2.devolucao.elegivel).toBe(false);
        expect(c2.arrependimento.motivo_inelegivel).toBe('perecivel');
        expect(c2.pode_arrepender).toBe(false);
    });

    it('perecível enviável pelos Correios NÃO ganha janela (a regra é perecivel, não o canal)', async () => {
        const id = await pedidoEntregue(await novoProduto(false, { enviavel: true }));
        const c: any = await CompraService.getById(id, comprador.id);
        expect(c.arrependimento.motivo_inelegivel).toBe('perecivel');
        const liber = await prisma.compra.findUnique({ where: { id }, select: { liberacao_prevista: true } });
        // Perecível: repasse libera na entrega (sem +7 dias).
        expect(liber!.liberacao_prevista!.getTime()).toBeLessThan(Date.now() + 60_000);
    });

    it('desistir ANTES de receber: item não perecível em pago → devolucao_solicitada e reembolso integral; perecível → 422', async () => {
        const okId = await pedidoPago(await novoProduto(true));
        let c: any = await CompraService.getById(okId, comprador.id);
        expect(c.arrependimento).toMatchObject({ elegivel: true, ate: null, motivo_inelegivel: null });
        c = await CompraService.solicitarDevolucao(okId, comprador.id, 'Desisti');
        expect(c.status).toBe('devolucao_solicitada');
        const ev = await prisma.compraStatusEvento.findFirst({ where: { compra_id: okId, acao: 'solicitar_devolucao' } });
        expect(ev?.de_status).toBe('pago');
        await prisma.pagamentoPix.update({ where: { compra_id: okId }, data: { end_to_end_id: 'E2E-TEST' } });
        const done: any = await CompraService.aceitarDevolucao(okId, vendedor.id, await comprovanteDoVendedor());
        expect(done.status).toBe('reembolsado');
        expect(done.pix.valor).toBe(done.total);

        const perecivelId = await pedidoPago(await novoProduto(false));
        c = await CompraService.getById(perecivelId, comprador.id);
        expect(c.arrependimento.motivo_inelegivel).toBe('perecivel');
        await expect(CompraService.solicitarDevolucao(perecivelId, comprador.id, null)).rejects.toThrow(/perecíveis/i);
    });

    it('compra em nome de grupo → 422 e motivo "empresa"', async () => {
        const id = await pedidoPago(await novoProduto(true));
        const g = await prisma.grupo.create({ data: { created_by: comprador.id, cnpj: '11222333000181', razao_social: 'Assoc', perfil_fiscal: 'obrigado_sempre' }, select: { id: true } });
        try {
            await prisma.compra.update({ where: { id }, data: { grupo_comprador_id: g.id, comprador_documento: '11222333000181', comprador_razao_social: 'Assoc' } });
            const c: any = await CompraService.getById(id, comprador.id);
            expect(c.arrependimento.motivo_inelegivel).toBe('empresa');
            expect(c.pode_arrepender).toBe(false);
            await expect(CompraService.solicitarDevolucao(id, comprador.id, null)).rejects.toThrow(/empresarial|art\. 49/i);
        } finally {
            await prisma.compra.update({ where: { id }, data: { grupo_comprador_id: null } });
            await prisma.grupo.delete({ where: { id: g.id } });
        }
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
        const c: any = await CompraService.getById(compraId, comprador.id);
        expect(c.arrependimento.motivo_inelegivel).toBe('janela_encerrada');
    });
});

describe('fluxo solicitar → aceitar / recusar', () => {
    it('solicitar trava o workflow; aceitar reembolsa integral', async () => {
        const compraId = await pedidoEntregue(await novoProduto(true));
        const c: any = await CompraService.solicitarDevolucao(compraId, comprador.id, 'Mudei de ideia');
        expect(c.status).toBe('devolucao_solicitada');
        expect(c.devolucao.solicitada).toBe(true);

        // Workflow do vendedor travado durante a análise.
        await expect(CompraService.marcarEntregue(compraId, vendedor.id)).rejects.toThrow(/não pode ser alterada/i);
        await prisma.pagamentoPix.update({ where: { compra_id: compraId }, data: { end_to_end_id: 'E2E-TEST' } });
        const done: any = await CompraService.aceitarDevolucao(compraId, vendedor.id, await comprovanteDoVendedor());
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
        const done: any = await CompraService.aceitarDevolucao(compraId, vendedor.id, await comprovanteDoVendedor());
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
            // Um pedido "quebrado" (sem a linha do pagamento) faz o reembolso
            // lançar e ser pulado; o outro segue normalmente — a varredura não
            // para no primeiro erro.
            await prisma.pagamentoPix.delete({ where: { compra_id: quebradoId } });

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

// 2026-11-19: até aqui a plataforma só registrava o dinheiro voltando. Quando
// o grupo (ou a pessoa) busca o produto na casa de quem desistiu, fica na
// história do pedido quem recebeu, quando, em que estado — com foto.
describe('devolução recebida (o produto voltou para quem vendeu)', () => {
    const fotoDe = async (userId: string) => (await prisma.imagem.create({
        data: { imagem_url: 'data:image/png;base64,iVBORw0KGgo=', mime_type: 'image/png', uploaded_by: userId },
        select: { id: true },
    })).id;
    const recebidas = (compraId: string) => prisma.compraStatusEvento.findMany({ where: { compra_id: compraId, acao: 'devolucao_recebida' } });

    it('quando quem vende registra com foto, então vira uma linha na história, o status não muda e quem comprou é avisado', async () => {
        const compraId = await pedidoEntregue(await novoProduto(true));
        await CompraService.solicitarDevolucao(compraId, comprador.id, 'Mudei de ideia');
        const foto = await fotoDe(vendedor.id);
        const c: any = await CompraService.registrarDevolucaoRecebida(compraId, vendedor.id, foto, false, 'Caixa aberta');
        expect(c.status).toBe('devolucao_solicitada');
        const [ev] = await recebidas(compraId);
        expect(ev).toMatchObject({ de_status: 'devolucao_solicitada', para_status: 'devolucao_solicitada', ator_id: vendedor.id, imagem_id: foto });
        expect(ev!.nota).toBe('Produto não volta à venda — Caixa aberta');
        expect(c.eventos.some((e: any) => e.acao === 'devolucao_recebida' && e.imagem_url)).toBe(true);
        const avisos = await prisma.notificacao.findMany({ where: { usuario_id: comprador.id, tipo: 'devolucao_recebida' } });
        expect(avisos).toHaveLength(1);
        // O reembolso segue o próprio caminho, depois do registro.
        const done: any = await CompraService.aceitarDevolucao(compraId, vendedor.id, await comprovanteDoVendedor());
        expect(done.status).toBe('reembolsado');
    });

    it('quando o pedido já foi reembolsado, então ainda dá para registrar; e só uma vez', async () => {
        const compraId = await pedidoEntregue(await novoProduto(true));
        await CompraService.solicitarDevolucao(compraId, comprador.id, null);
        await CompraService.aceitarDevolucao(compraId, vendedor.id, await comprovanteDoVendedor());
        const c: any = await CompraService.registrarDevolucaoRecebida(compraId, vendedor.id, await fotoDe(vendedor.id), true);
        expect(c.status).toBe('reembolsado');
        expect((await recebidas(compraId))[0]!.nota).toBe('Produto em condições de voltar à venda');
        await expect(CompraService.registrarDevolucaoRecebida(compraId, vendedor.id, await fotoDe(vendedor.id), true))
            .rejects.toThrow(/já foi registrado/i);
        expect(await recebidas(compraId)).toHaveLength(1);
        // Estoque não muda sozinho: as unidades seguem devolvidas.
        const unidades = await prisma.produtoUnidade.findMany({ where: { compra_produto: { compra_id: compraId } }, select: { status: true } });
        expect(unidades.every((u) => u.status === 'devolvido')).toBe(true);
    });

    it('recusas: sem foto, foto de outra pessoa, quem comprou, pedido que não foi entregue e pedido sem devolução', async () => {
        const compraId = await pedidoEntregue(await novoProduto(true));
        // Sem devolução solicitada.
        await expect(CompraService.registrarDevolucaoRecebida(compraId, vendedor.id, await fotoDe(vendedor.id), true))
            .rejects.toThrow(/não está em devolução/i);
        await CompraService.solicitarDevolucao(compraId, comprador.id, null);
        await expect(CompraService.registrarDevolucaoRecebida(compraId, vendedor.id, null, true)).rejects.toThrow(/foto/i);
        await expect(CompraService.registrarDevolucaoRecebida(compraId, vendedor.id, await fotoDe(comprador.id), true)).rejects.toThrow(/inválida/i);
        await expect(CompraService.registrarDevolucaoRecebida(compraId, comprador.id, await fotoDe(comprador.id), true)).rejects.toThrow(/quem vende/i);
        // Desistiu antes de receber: não há produto para voltar.
        const naoEntregue = await pedidoPago(await novoProduto(true));
        await CompraService.solicitarDevolucao(naoEntregue, comprador.id, null);
        await expect(CompraService.registrarDevolucaoRecebida(naoEntregue, vendedor.id, await fotoDe(vendedor.id), true))
            .rejects.toThrow(/não chegou a ser entregue/i);
        expect(await recebidas(compraId)).toHaveLength(0);
    });
});
