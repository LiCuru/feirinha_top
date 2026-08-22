import { describe, it, expect, beforeAll, beforeEach, afterAll, jest } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { ProdutoVendaService } from '../../src/services/marketplace/produtoVendaService';
import { CompraService } from '../../src/services/marketplace/compraService';
import { RepasseService } from '../../src/services/marketplace/repasseService';
import { EfiPixService } from '../../src/services/marketplace/efiPixService';

// ── About this suite ─────────────────────────────────────────────────────────
// Liberação de repasse (CDC art. 49) + fila/execução de repasses:
//   • entrega de pedido SÓ perecível → liberacao_prevista imediata;
//   • pedido com item não perecível → entrega + 7 dias;
//   • reverter a entrega zera o relógio;
//   • fila derivada: só compras pagas+entregues+liberadas; reembolso sai;
//   • pagar() manual grava o ledger e é idempotente por favorecido.
// Efí mockada; EFI_FAKE dirige o envio simulado.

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

/** compra → paga (webhook simulado) → separada → conferida → entregue. */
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
    jest.spyOn(EfiPixService, 'createCharge').mockImplementation((async (a: any) => ({
        txid: 'tx' + randomUUID().replace(/-/g, ''),
        locId: null,
        pixCopiaCola: '00020126BRPIX' + a.valorCentavos,
        qrcodeImagem: null,
        expiracaoSegundos: 3600,
    })) as any);
    jest.spyOn(EfiPixService, 'isCharguePaid').mockResolvedValue(true as any);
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

describe('RepasseService — fila e execução', () => {
    it('perecível entregue aparece em liberados; não perecível fica aguardando', async () => {
        const perecivelId = await pedidoEntregue(await novoProduto(false));
        const enviavelId = await pedidoEntregue(await novoProduto(true));
        const fila = await RepasseService.fila();
        expect(fila.liberados.some((r) => r.compra_id === perecivelId && r.favorecido_tipo === 'produtor')).toBe(true);
        expect(fila.aguardando.some((r) => r.compra_id === enviavelId)).toBe(true);
        expect(fila.liberados.some((r) => r.compra_id === enviavelId)).toBe(false);
    });

    it('pagar() manual grava o ledger, tira da fila e recusa duplicata', async () => {
        const compraId = await pedidoEntregue(await novoProduto(false));
        const res = await RepasseService.pagar(vendedor.id, {
            compra_id: compraId, favorecido_tipo: 'produtor', automatico: false,
        });
        expect(res.ok).toBe(true);
        expect(res.metodo).toBe('pix_manual');
        expect(res.valor).toBeCloseTo(40 * (1 - 0.0), 0); // comissão 0 no env de teste

        const fila = await RepasseService.fila();
        expect(fila.liberados.some((r) => r.compra_id === compraId)).toBe(false);
        expect(fila.historico.some((h) => h.compra_id === compraId)).toBe(true);

        await expect(RepasseService.pagar(vendedor.id, {
            compra_id: compraId, favorecido_tipo: 'produtor', automatico: false,
        })).rejects.toThrow(/já registrado/i);
    });

    it('pagar() automatico no modo EFI_FAKE registra metodo simulado com e2e', async () => {
        const prev = process.env.EFI_FAKE;
        process.env.EFI_FAKE = 'true';
        try {
            const compraId = await pedidoEntregue(await novoProduto(false));
            const res = await RepasseService.pagar(vendedor.id, {
                compra_id: compraId, favorecido_tipo: 'produtor', automatico: true,
            });
            expect(res.metodo).toBe('simulado');
            expect(res.e2e_id).toMatch(/^E2E-FAKE-ENVIO-/);
        } finally {
            process.env.EFI_FAKE = prev;
        }
    });

    it('recusa pagar antes da janela vencer e some da fila após reembolso', async () => {
        // Não perecível: janela de 7 dias em curso.
        const compraId = await pedidoEntregue(await novoProduto(true));
        await expect(RepasseService.pagar(vendedor.id, {
            compra_id: compraId, favorecido_tipo: 'produtor', automatico: false,
        })).rejects.toThrow(/não liberado/i);

        // Reembolso dentro da janela: a entrega não se desfaz — o caminho é o
        // arrependimento (CDC art. 49): comprador solicita, vendedor aceita
        // com o comprovante, e a compra sai da fila derivada por status.
        await CompraService.solicitarDevolucao(compraId, comprador.id, null);
        await prisma.pagamentoPix.update({
            where: { compra_id: compraId }, data: { end_to_end_id: 'E2E-TEST' },
        });
        const img = await prisma.imagem.create({
            data: { imagem_url: 'data:image/png;base64,iVBORw0KGgo=', mime_type: 'image/png', uploaded_by: vendedor.id },
            select: { id: true },
        });
        await CompraService.aceitarDevolucao(compraId, vendedor.id, img.id);
        const fila = await RepasseService.fila();
        expect(fila.aguardando.some((r) => r.compra_id === compraId)).toBe(false);
        expect(fila.liberados.some((r) => r.compra_id === compraId)).toBe(false);
    });
});
