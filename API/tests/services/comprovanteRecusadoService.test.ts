import { describe, it, expect, beforeAll, beforeEach, afterEach, afterAll, jest } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { ComprovanteRecusadoService } from '../../src/services/marketplace/comprovanteRecusadoService';
import { CompraService } from '../../src/services/marketplace/compraService';
import { ProdutoVendaService } from '../../src/services/marketplace/produtoVendaService';
import { EfiPixService } from '../../src/services/marketplace/efiPixService';

// ── About this suite ─────────────────────────────────────────────────────────
// Varredura do estoque refém (D37). O service é o RELÓGIO em volta de
// CompraService.encerrarPedidosComComprovanteRecusado (regra + env, com suíte
// própria em pagamentoManual.test.ts). Aqui:
//   • relógio: start roda na hora e repete no intervalo; stop encerra; erro
//     é engolido e logado (relógio falso, delegado mockado);
//   • ponta a ponta: um pedido manual (Pix do vendedor, sem Efí) com
//     comprovante recusado há mais tempo que o prazo é cancelado por run();
//     recusa recente e prazo desligado (0) não cancelam.

const MUNICIPIO = { localidade: 'São Paulo', uf: 'SP', ibge_code: '3550308' };
let vendedor: any; let comprador: any; let endereco: any;

async function enderecoEm(userId: string, cep: string) {
    const e = await prisma.endereco.create({ data: { cep, logradouro: 'Av Paulista', ...MUNICIPIO, created_by: userId } });
    await prisma.usuarioEndereco.create({ data: { usuario_id: userId, endereco_id: e.id, modified_by: userId, modification_type: 'CREATE' } });
    return e;
}

async function limpar(ids: string[]) {
    await prisma.compra.deleteMany({ where: { OR: [{ usuario_comprador_id: { in: ids } }, { usuario_vendedor_id: { in: ids } }] } });
    await prisma.produtoVenda.deleteMany({ where: { usuario_vendedor_id: { in: ids } } });
    await prisma.produtoUnidade.deleteMany({ where: { created_by: { in: ids } } });
    await prisma.imagem.deleteMany({ where: { uploaded_by: { in: ids } } });
    await prisma.usuarioEndereco.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.endereco.deleteMany({ where: { created_by: { in: ids } } });
    await prisma.notificacao.deleteMany({ where: { usuario_id: { in: ids } } });
}

async function pedidoComComprovanteRecusado(rejeitadoEm: Date) {
    const p: any = await ProdutoVendaService.create(vendedor.id, {
        titulo: 'Alface Crespa', descricao: 'Colhida hoje',
        unidades_tipo: [{ unidade: 'un', quantidade_por_unidade: 1, preco: 8, quantidade_inicial: 3 }],
        semente_crioula: false,
    } as any);
    const c: any = await CompraService.create(comprador.id, {
        produto_unidade_tipo_id: p.variantes[0].id, quantidade: 1, endereco_id: endereco.id,
    });
    const img = await prisma.imagem.create({
        data: { imagem_url: `/uploads/imagens/comprovante-${randomUUID()}.jpg`, uploaded_by: comprador.id }, select: { id: true },
    });
    const r: any = await CompraService.anexarComprovante(c.id, comprador.id, img.id);
    await CompraService.recusarComprovantePix(c.id, r.pix.comprovante.id, vendedor.id, 'ilegivel');
    await prisma.pagamentoPixComprovante.update({ where: { id: r.pix.comprovante.id }, data: { rejeitado_em: rejeitadoEm } });
    return c.id as string;
}

const statusDe = async (id: string) => (await prisma.compra.findUnique({ where: { id }, select: { status: true } }))?.status;

beforeAll(async () => {
    vendedor = await createUserWithPassword({ email: `cr-vend-${randomUUID()}@example.com`, senha: 'Senha123!' });
    comprador = await createUserWithPassword({ email: `cr-comp-${randomUUID()}@example.com`, senha: 'Senha123!' });
    await enderecoEm(vendedor.id, '01310-200');
    endereco = await enderecoEm(comprador.id, '01310-100');
    await prisma.usuario.update({
        where: { id: vendedor.id },
        data: { pix_key: 'maria@example.com', pix_key_type: 'email', retirada_local: true },
    });
});

afterAll(async () => {
    delete process.env.PAGAMENTO_MANUAL;
    delete process.env.MARKETPLACE_COMPROVANTE_RECUSADO_HORAS;
    await limpar([vendedor.id, comprador.id]);
    await prisma.usuario.deleteMany({ where: { id: { in: [vendedor.id, comprador.id] } } });
});

beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
});

describe('ComprovanteRecusadoService — relógio', () => {
    let service: ComprovanteRecusadoService;
    let encerrar: any;

    beforeEach(() => {
        jest.useFakeTimers();
        encerrar = jest.spyOn(CompraService, 'encerrarPedidosComComprovanteRecusado').mockResolvedValue({ encerrados: 1 });
        service = new ComprovanteRecusadoService();
    });
    afterEach(() => {
        service.stop();
        jest.useRealTimers();
    });

    it('start varre na hora e repete a cada intervalo; stop encerra', async () => {
        service.start(1000);
        await jest.advanceTimersByTimeAsync(0);
        expect(encerrar).toHaveBeenCalledTimes(1);
        expect(console.log).toHaveBeenCalledWith(expect.stringMatching(/1 pedido\(s\) cancelado\(s\) automaticamente/));
        await jest.advanceTimersByTimeAsync(2500);
        expect(encerrar).toHaveBeenCalledTimes(3);
        service.stop();
        expect(jest.getTimerCount()).toBe(0);
        await jest.advanceTimersByTimeAsync(5000);
        expect(encerrar).toHaveBeenCalledTimes(3);
    });

    it('falha na varredura é engolida e logada; a próxima rodada acontece', async () => {
        encerrar.mockRejectedValueOnce(new Error('banco fora'));
        service.start(1000);
        await jest.advanceTimersByTimeAsync(0);
        expect(console.error).toHaveBeenCalledWith('🧾 Comprovante recusado sweep failed:', 'banco fora');
        await jest.advanceTimersByTimeAsync(1000);
        expect(encerrar).toHaveBeenCalledTimes(2);
    });
});

describe('ComprovanteRecusadoService.run — ponta a ponta no banco (Pix manual)', () => {
    beforeEach(async () => {
        process.env.PAGAMENTO_MANUAL = 'true';
        process.env.MARKETPLACE_COMPROVANTE_RECUSADO_HORAS = '48';
        jest.spyOn(EfiPixService, 'createCharge').mockImplementation(() => { throw new Error('modo manual não chama a Efí'); });
        await prisma.compra.deleteMany({ where: { usuario_vendedor_id: vendedor.id } });
    });
    afterEach(() => {
        delete process.env.PAGAMENTO_MANUAL;
        delete process.env.MARKETPLACE_COMPROVANTE_RECUSADO_HORAS;
    });

    it('recusa antiga sem reenvio → cancelado pelo sistema; recusa recente fica pending; rodar de novo não repete', async () => {
        const velho = await pedidoComComprovanteRecusado(new Date(Date.now() - 49 * 3600_000));
        const recente = await pedidoComComprovanteRecusado(new Date());
        const service = new ComprovanteRecusadoService();

        await service.run();
        expect(await statusDe(velho)).toBe('cancelado');
        expect(await statusDe(recente)).toBe('pending');
        const ev = await prisma.compraStatusEvento.findFirst({ where: { compra_id: velho, acao: 'cancelar' } });
        expect(ev?.ator_id).toBeNull();
        expect(await prisma.notificacao.count({ where: { usuario_id: comprador.id, tipo: 'pedido_cancelado', ref_id: velho } })).toBe(1);

        // Idempotente: segunda varredura não cancela mais nada nem duplica aviso.
        await service.run();
        expect(await prisma.notificacao.count({ where: { usuario_id: comprador.id, tipo: 'pedido_cancelado', ref_id: velho } })).toBe(1);
        expect(await statusDe(recente)).toBe('pending');
    });

    it('prazo desligado (0): nem a recusa antiga é cancelada', async () => {
        process.env.MARKETPLACE_COMPROVANTE_RECUSADO_HORAS = '0';
        const velho = await pedidoComComprovanteRecusado(new Date(Date.now() - 49 * 3600_000));
        await new ComprovanteRecusadoService().run();
        expect(await statusDe(velho)).toBe('pending');
    });
});
