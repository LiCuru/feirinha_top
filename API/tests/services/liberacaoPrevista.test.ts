import { describe, it, expect, beforeAll, beforeEach, afterAll, jest } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { ProdutoVendaService } from '../../src/services/marketplace/produtoVendaService';
import { CompraService } from '../../src/services/marketplace/compraService';

// ── About this suite ─────────────────────────────────────────────────────────
// Liberação (CDC art. 49) estampada na entrega — o relógio que o repasse do
// grupo e o arrependimento do comprador usam:
//   • entrega de pedido SÓ perecível → liberacao_prevista imediata;
//   • pedido com item não perecível → entrega + 7 dias;
//   • a entrega não se desfaz; conferido ainda reverte.
// (A fila de repasses da PLATAFORMA saiu em 2026-10-12: o dinheiro da venda
// vai direto ao vendedor/grupo, não há o que a plataforma repassar.)

let vendedor: any;
let comprador: any;
// Toda compra passa pelo FreteService: sem método escolhido o pedido é a
// retirada combinada, que só vale na área atendida. Os dois lados no mesmo
// município, e o vendedor com retirada ligada.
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
    await prisma.imagem.deleteMany({ where: { uploaded_by: { in: ids } } });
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
        titulo: enviavel ? 'Mel de Teste' : 'Queijo de Teste',
        unidades_tipo: [{ unidade: 'unidade', quantidade_por_unidade: 1, preco: 40, quantidade_inicial: 5 }],
        enviavel_correios: enviavel,
        // Perecível é pergunta própria (CDC art. 49); aqui segue o Correios
        // como antes: mel (enviável) não perecível, queijo perecível.
        perecivel: !enviavel,
        // Correios exige peso declarado (o frete é cotado por ele).
        ...(enviavel ? { peso_gramas: 500 } : {}),
    } as any);
    return (created as any).variantes[0].id as string;
}

/** compra → paga (baixa) → separada → conferida → entregue. */
async function pedidoEntregue(tipoId: string): Promise<string> {
    const compra: any = await CompraService.create(comprador.id, { produto_unidade_tipo_id: tipoId, endereco_id: enderecoComprador });
    await (CompraService as any).markPaidByTxid(compra.pix.txid, 'E2E-TEST', {});
    await CompraService.marcarSeparado(compra.id, vendedor.id);
    await CompraService.marcarConferido(compra.id, vendedor.id);
    await CompraService.marcarEntregue(compra.id, vendedor.id);
    return compra.id;
}

beforeAll(async () => {
    vendedor = await createUserWithPassword({ email: `rep-vend-${randomUUID()}@example.com`, senha: 'Senha123!' });
    comprador = await createUserWithPassword({ email: `rep-comp-${randomUUID()}@example.com`, senha: 'Senha123!' });
    await prisma.usuario.update({ where: { id: vendedor.id }, data: { pix_key: 'vend@pix.test', pix_key_type: 'email', retirada_local: true } });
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

describe('liberacao_prevista (CDC art. 49)', () => {
    it('pedido só perecível libera imediatamente na entrega', async () => {
        const tipoId = await novoProduto(false);
        const compraId = await pedidoEntregue(tipoId);
        const c = await prisma.compra.findUnique({ where: { id: compraId }, select: { liberacao_prevista: true } });
        expect(c!.liberacao_prevista).not.toBeNull();
        // Imediato = estampa ≤ agora (com folga de 5s de execução).
        expect(c!.liberacao_prevista!.getTime()).toBeLessThanOrEqual(Date.now() + 5000);
    });

    it('pedido com item não perecível libera 7 dias após a entrega', async () => {
        const tipoId = await novoProduto(true);
        const compraId = await pedidoEntregue(tipoId);
        const c = await prisma.compra.findUnique({ where: { id: compraId }, select: { liberacao_prevista: true } });
        const diffDias = (c!.liberacao_prevista!.getTime() - Date.now()) / 86_400_000;
        expect(diffDias).toBeGreaterThan(6.9);
        expect(diffDias).toBeLessThanOrEqual(7.0);
    });

    // 2026-12-26: a entrega marcada por engano se desfaz, só por 30 minutos e com travas.
    const envelhecerEntrega = (compraId: string, minutos: number) => prisma.compraStatusEvento.updateMany({
        where: { compra_id: compraId, acao: 'entregar' }, data: { criado_em: new Date(Date.now() - minutos * 60_000) },
    });

    it('passados 30 minutos a entrega NÃO se desfaz (relógio do repasse e do arrependimento já correm)', async () => {
        const tipoId = await novoProduto(false);
        const compraId = await pedidoEntregue(tipoId);
        await envelhecerEntrega(compraId, 31);
        await expect(CompraService.reverterStatus(compraId, vendedor.id)).rejects.toThrow(/não pode mais ser desfeita: já passaram 30 minutos/i);
        const c = await prisma.compra.findUnique({ where: { id: compraId }, select: { liberacao_prevista: true, status: true } });
        expect(c!.status).toBe('entregue');
        expect(c!.liberacao_prevista).not.toBeNull();
    });

    it('dentro dos 30 minutos o engano se desfaz: o pedido volta à etapa anterior, a liberação é apagada e a nova entrega regrava', async () => {
        const tipoId = await novoProduto(false);
        const compraId = await pedidoEntregue(tipoId);
        const antes = await prisma.compraStatusEvento.findFirst({ where: { compra_id: compraId, acao: 'entregar' }, select: { de_status: true } });
        await envelhecerEntrega(compraId, 29);
        expect((await CompraService.reverterStatus(compraId, vendedor.id)).status).toBe(antes!.de_status);
        let c = await prisma.compra.findUnique({ where: { id: compraId }, select: { liberacao_prevista: true, status: true } });
        expect(c!.status).toBe(antes!.de_status);
        expect(c!.liberacao_prevista).toBeNull();
        const ultimo = await prisma.compraStatusEvento.findFirst({ where: { compra_id: compraId }, orderBy: { criado_em: 'desc' }, select: { acao: true, de_status: true, para_status: true, ator_id: true, nota: true } });
        expect(ultimo).toMatchObject({ acao: 'reverter', de_status: 'entregue', para_status: antes!.de_status, ator_id: vendedor.id, nota: 'entrega marcada por engano' });
        // quem comprou é avisado de que foi engano
        expect(await prisma.notificacao.count({ where: { ref_id: compraId, tipo: 'pedido_revertido', titulo: 'A entrega foi marcada por engano' } })).toBe(1);
        // marcar de novo regrava a liberação, contando da entrega de verdade
        await CompraService.marcarEntregue(compraId, vendedor.id);
        c = await prisma.compra.findUnique({ where: { id: compraId }, select: { liberacao_prevista: true, status: true } });
        expect(c!.status).toBe('entregue');
        expect(c!.liberacao_prevista).not.toBeNull();
    });

    it('não desfaz se quem comprou já disse "não recebi", se há repasse pago, ou se quem pede não pode entregar', async () => {
        const tipoId = await novoProduto(false);
        const a = await pedidoEntregue(tipoId);
        await prisma.compraProduto.updateMany({ where: { compra_id: a }, data: { nao_entregue: true } });
        await expect(CompraService.reverterStatus(a, vendedor.id)).rejects.toThrow(/já abriu uma devolução ou informou que não recebeu/i);

        const b = await pedidoEntregue(tipoId);
        await prisma.repasse.create({ data: { compra_id: b, usuario_id: vendedor.id, valor: 1, metodo: 'pix_manual', pago_por: vendedor.id } });
        await expect(CompraService.reverterStatus(b, vendedor.id)).rejects.toThrow(/repasse deste pedido já foi pago/i);

        const c = await pedidoEntregue(tipoId);
        const comprador = await prisma.compra.findUnique({ where: { id: c }, select: { usuario_comprador_id: true } });
        await expect(CompraService.reverterStatus(c, comprador!.usuario_comprador_id)).rejects.toThrow(/permissão/i);
        for (const id of [a, b, c]) expect((await prisma.compra.findUnique({ where: { id }, select: { status: true } }))!.status).toBe('entregue');
    });
});
