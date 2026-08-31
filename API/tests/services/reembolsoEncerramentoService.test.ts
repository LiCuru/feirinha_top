import { describe, it, expect, beforeAll, beforeEach, afterEach, afterAll, jest } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { ReembolsoEncerramentoService } from '../../src/services/marketplace/reembolsoEncerramentoService';
import { CompraService } from '../../src/services/marketplace/compraService';
import { ProdutoVendaService } from '../../src/services/marketplace/produtoVendaService';
import { EfiPixService } from '../../src/services/marketplace/efiPixService';

// ── About this suite ─────────────────────────────────────────────────────────
// Encerramento por silêncio do comprador. O service é o RELÓGIO em volta de
// CompraService.encerrarReembolsosSilenciosos (regra + env, suíte própria em
// marketplaceService.test.ts). Aqui:
//   • relógio: start roda na hora e repete; stop encerra; erro engolido;
//   • ponta a ponta: pedido manual levado a `reembolsado` com comprovante
//     direto no banco (o refund pela Efí tem suíte própria) — antigo e sem
//     resposta é encerrado por run(); contestado ou recente, não.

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

async function pedidoReembolsado(comprovanteEm: Date, opts: { contestado?: boolean } = {}) {
    const p: any = await ProdutoVendaService.create(vendedor.id, {
        titulo: 'Queijo Colonial', descricao: 'Peça 500g',
        unidades_tipo: [{ unidade: 'un', quantidade_por_unidade: 1, preco: 25, quantidade_inicial: 3 }],
        semente_crioula: false,
    } as any);
    const c: any = await CompraService.create(comprador.id, {
        produto_unidade_tipo_id: p.variantes[0].id, quantidade: 1, endereco_id: endereco.id,
    });
    const prova = await prisma.imagem.create({
        data: { imagem_url: `/uploads/imagens/reembolso-${randomUUID()}.jpg`, uploaded_by: vendedor.id }, select: { id: true },
    });
    await prisma.compra.update({
        where: { id: c.id },
        data: {
            status: 'reembolsado',
            reembolso_comprovante_imagem_id: prova.id,
            reembolso_comprovante_em: comprovanteEm,
            reembolso_contestado_em: opts.contestado ? new Date() : null,
        },
    });
    return c.id as string;
}

const reembolsoDe = (id: string) => prisma.compra.findUnique({
    where: { id }, select: { reembolso_confirmado_em: true, reembolso_encerrado_auto: true, reembolso_contestado_em: true },
});

beforeAll(async () => {
    vendedor = await createUserWithPassword({ email: `re-vend-${randomUUID()}@example.com`, senha: 'Senha123!' });
    comprador = await createUserWithPassword({ email: `re-comp-${randomUUID()}@example.com`, senha: 'Senha123!' });
    await enderecoEm(vendedor.id, '01310-200');
    endereco = await enderecoEm(comprador.id, '01310-100');
    await prisma.usuario.update({
        where: { id: vendedor.id },
        data: { pix_key: 'maria@example.com', pix_key_type: 'email', retirada_local: true },
    });
});

afterAll(async () => {
    delete process.env.PAGAMENTO_MANUAL;
    delete process.env.MARKETPLACE_REEMBOLSO_CONFIRMACAO_DIAS;
    await limpar([vendedor.id, comprador.id]);
    await prisma.usuario.deleteMany({ where: { id: { in: [vendedor.id, comprador.id] } } });
});

beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
});

describe('ReembolsoEncerramentoService — relógio', () => {
    let service: ReembolsoEncerramentoService;
    let encerrar: any;

    beforeEach(() => {
        jest.useFakeTimers();
        encerrar = jest.spyOn(CompraService, 'encerrarReembolsosSilenciosos').mockResolvedValue({ encerrados: 2 });
        service = new ReembolsoEncerramentoService();
    });
    afterEach(() => {
        service.stop();
        jest.useRealTimers();
    });

    it('start varre na hora e repete a cada intervalo; stop encerra', async () => {
        service.start(1000);
        await jest.advanceTimersByTimeAsync(0);
        expect(encerrar).toHaveBeenCalledTimes(1);
        expect(console.log).toHaveBeenCalledWith(expect.stringMatching(/2 reembolso\(s\) encerrado\(s\) automaticamente/));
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
        expect(console.error).toHaveBeenCalledWith('💸 Reembolso encerramento sweep failed:', 'banco fora');
        await jest.advanceTimersByTimeAsync(1000);
        expect(encerrar).toHaveBeenCalledTimes(2);
    });
});

describe('ReembolsoEncerramentoService.run — ponta a ponta no banco', () => {
    beforeEach(async () => {
        process.env.PAGAMENTO_MANUAL = 'true';
        process.env.MARKETPLACE_REEMBOLSO_CONFIRMACAO_DIAS = '7';
        jest.spyOn(EfiPixService, 'createCharge').mockImplementation(() => { throw new Error('modo manual não chama a Efí'); });
        await prisma.compra.deleteMany({ where: { usuario_vendedor_id: vendedor.id } });
    });
    afterEach(() => {
        delete process.env.PAGAMENTO_MANUAL;
        delete process.env.MARKETPLACE_REEMBOLSO_CONFIRMACAO_DIAS;
    });

    it('comprovante antigo sem resposta → confirmado automaticamente; contestado e recente ficam; segunda rodada é inerte', async () => {
        const DIA = 24 * 3600_000;
        const velho = await pedidoReembolsado(new Date(Date.now() - 8 * DIA));
        const contestado = await pedidoReembolsado(new Date(Date.now() - 8 * DIA), { contestado: true });
        const recente = await pedidoReembolsado(new Date(Date.now() - 1 * DIA));
        const service = new ReembolsoEncerramentoService();

        await service.run();
        const v = await reembolsoDe(velho);
        expect(v?.reembolso_confirmado_em).toBeTruthy();
        expect(v?.reembolso_encerrado_auto).toBe(true);
        const ev = await prisma.compraStatusEvento.findFirst({ where: { compra_id: velho, acao: 'encerrar_reembolso' } });
        expect(ev?.ator_id).toBeNull();
        expect(await prisma.notificacao.count({ where: { usuario_id: vendedor.id, tipo: 'reembolso_confirmado', ref_id: velho } })).toBe(1);
        expect((await reembolsoDe(contestado))?.reembolso_confirmado_em).toBeNull();
        expect((await reembolsoDe(recente))?.reembolso_confirmado_em).toBeNull();

        await service.run();
        expect(await prisma.notificacao.count({ where: { usuario_id: vendedor.id, tipo: 'reembolso_confirmado', ref_id: velho } })).toBe(1);
        expect((await reembolsoDe(recente))?.reembolso_confirmado_em).toBeNull();
    });

    it('prazo desligado (0): nada é encerrado', async () => {
        process.env.MARKETPLACE_REEMBOLSO_CONFIRMACAO_DIAS = '0';
        const velho = await pedidoReembolsado(new Date(Date.now() - 30 * 24 * 3600_000));
        await new ReembolsoEncerramentoService().run();
        expect((await reembolsoDe(velho))?.reembolso_confirmado_em).toBeNull();
    });
});
