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

    it('a entrega NÃO se desfaz (relógio do repasse e do arrependimento já correm); conferido ainda reverte', async () => {
        const tipoId = await novoProduto(false);
        const compraId = await pedidoEntregue(tipoId);
        await expect(CompraService.reverterStatus(compraId, vendedor.id)).rejects.toThrow(/não pode ser desfeita/i);
        const c = await prisma.compra.findUnique({ where: { id: compraId }, select: { liberacao_prevista: true, status: true } });
        expect(c!.status).toBe('entregue');
        expect(c!.liberacao_prevista).not.toBeNull();
    });
});
