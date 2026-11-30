import { describe, it, expect, beforeAll, beforeEach, afterAll, jest } from '@jest/globals';
import { randomUUID } from 'crypto';
import axios from 'axios';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { UberDirectService, cifrarUber, decifrarUber, telefoneE164, enderecoUber } from '../../src/services/marketplace/uberDirectService';
import { ProdutoVendaService } from '../../src/services/marketplace/produtoVendaService';
import { CompraService } from '../../src/services/marketplace/compraService';

// ── Sobre esta suíte ─────────────────────────────────────────────────────────
// Integração com o Uber Direct, com a API DELES simulada (axios mockado):
// nada aqui prova que a Uber de verdade aceita estes pedidos — prova que o
// nosso lado faz as chamadas certas e trata as falhas.
//   - credenciais cifradas no banco, conferidas na Uber antes de gravar;
//   - cotação da corrida pelo pedido (sem pedir nada);
//   - pedido do entregador: um por pedido, trava solta na falha, custo no
//     pedido, link de acompanhamento para quem comprou;
//   - status consultado; cancelamento (nosso ou da Uber) solta o pedido.

jest.mock('axios');
const ax = axios as any;

const CUSTOMER = '6a5c1b9e-0f3d-4a7b-9c2e-1d4f5a6b7c8d';
const CEP = '30110001';

let vendedor: any;
let comprador: any;
let destinoId: string;
let chamadas: string[] = [];
let corpoDoPedido: any = null;
let corpoDaCotacao: any = null;
let pedidoFalha = false;
let statusNaUber = 'pickup';
let tokensPedidos = 0;
let tokenRecusado = false;

const falha = (status: number, data: unknown) => Object.assign(new Error('falha'), { response: { status, data } });

async function criarEndereco(userId: string, logradouro: string) {
    const e = await prisma.endereco.create({
        data: { cep: CEP, localidade: 'Belo Horizonte', uf: 'MG', ibge_code: '3106200', logradouro, complemento: 'nº 10, casa 2', bairro: 'Centro', created_by: userId },
        select: { id: true },
    });
    await prisma.usuarioEndereco.create({ data: { usuario_id: userId, endereco_id: e.id, modified_by: userId, modification_type: 'CREATE' } });
    return e.id;
}

async function zap(userId: string, numero: string) {
    await prisma.usuarioWhatsapp.create({ data: { usuario_id: userId, whatsapp_number: numero, added_by: userId } });
}

async function limpar(ids: string[]) {
    await prisma.compra.deleteMany({ where: { OR: [{ usuario_comprador_id: { in: ids } }, { usuario_vendedor_id: { in: ids } }] } });
    await prisma.produtoVenda.deleteMany({ where: { usuario_vendedor_id: { in: ids } } });
    await prisma.produtoUnidade.deleteMany({ where: { created_by: { in: ids } } });
    await prisma.usuarioEndereco.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.endereco.deleteMany({ where: { created_by: { in: ids } } });
    await prisma.usuarioWhatsapp.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.notificacao.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.uberDirectConta.deleteMany({ where: { usuario_id: { in: ids } } });
}

async function conectar(usuarioId: string) {
    await prisma.uberDirectConta.create({
        data: {
            usuario_id: usuarioId,
            credenciais_cifradas: cifrarUber(JSON.stringify({ customer_id: CUSTOMER, client_id: 'cliente-de-teste', client_secret: 'segredo-de-teste' })),
            access_token_cifrado: cifrarUber('token-de-teste'),
            access_expira_em: new Date(Date.now() + 20 * 24 * 3600_000),
            conectado_por: usuarioId,
        },
    });
}

/** Pedido de Entrega na cidade, já pago. */
async function pedidoPago(): Promise<any> {
    const created = await ProdutoVendaService.create(vendedor.id, {
        titulo: 'Cesta de Verduras',
        unidades_tipo: [{ unidade: 'unidade', quantidade_por_unidade: 1, preco: 40, quantidade_inicial: 5 }],
        perecivel: true, peso_gramas: 2000,
    } as any);
    const tipoId = (created as any).variantes[0].id as string;
    const compra: any = await CompraService.create(comprador.id, { produto_unidade_tipo_id: tipoId, endereco_id: destinoId, frete_metodo: 'local' });
    await (CompraService as any).markPaidByTxid(compra.pix.txid, 'E2E-TEST', {});
    return compra;
}

beforeAll(async () => {
    process.env.UBER_DIRECT_TOKEN_KEY = 'cd'.repeat(32);
    vendedor = await createUserWithPassword({ email: `uber-vend-${randomUUID()}@example.com`, senha: 'Senha123!' });
    comprador = await createUserWithPassword({ email: `uber-comp-${randomUUID()}@example.com`, senha: 'Senha123!' });
    await prisma.usuario.update({ where: { id: vendedor.id }, data: { pix_key: 'uber@pix.test', pix_key_type: 'email' } });
});

afterAll(async () => {
    await limpar([vendedor.id, comprador.id]);
    await prisma.usuario.deleteMany({ where: { id: { in: [vendedor.id, comprador.id] } } });
    for (const k of Object.keys(process.env)) if (k.startsWith('UBER_DIRECT_')) delete process.env[k];
});

beforeEach(async () => {
    await limpar([vendedor.id, comprador.id]);
    await prisma.usuario.update({ where: { id: vendedor.id }, data: { entrega_local_valor: 8, envio_correios: false, retirada_local: false } });
    await criarEndereco(vendedor.id, 'Rua da Horta');
    destinoId = await criarEndereco(comprador.id, 'Rua das Flores');
    await zap(vendedor.id, '31988887777');
    await zap(comprador.id, '5531977776666');
    chamadas = [];
    corpoDoPedido = null;
    corpoDaCotacao = null;
    pedidoFalha = false;
    statusNaUber = 'pickup';
    tokensPedidos = 0;
    tokenRecusado = false;
    delete process.env.UBER_DIRECT_ROBO;
    ax.post.mockReset();
    ax.post.mockImplementation(async (url: string, corpo: string, cfg: any): Promise<any> => {
        expect(url).toBe('https://auth.uber.com/oauth/v2/token');
        expect(cfg.headers['Content-Type']).toBe('application/x-www-form-urlencoded');
        const p = new URLSearchParams(corpo);
        expect(p.get('grant_type')).toBe('client_credentials');
        expect(p.get('scope')).toBe('eats.deliveries');
        tokensPedidos += 1;
        if (tokenRecusado) throw falha(401, { error: 'invalid_client' });
        return { data: { access_token: 'token-novo', expires_in: 2592000 } };
    });
    ax.request.mockReset();
    ax.request.mockImplementation(async (cfg: any): Promise<any> => {
        const base = `https://api.uber.com/v1/customers/${CUSTOMER}`;
        expect(String(cfg.url).startsWith(base)).toBe(true);
        const caminho = String(cfg.url).slice(base.length);
        chamadas.push(`${String(cfg.method).toUpperCase()} ${caminho}`);
        expect(cfg.headers.Authorization).toMatch(/^Bearer token-/);
        if (caminho === '/delivery_quotes') { corpoDaCotacao = cfg.data; return { data: { id: 'dqt_abc123', fee: 1250, currency: 'brl', duration: 34, expires: '2026-11-29T12:15:00Z' } }; }
        if (caminho === '/deliveries') {
            if (pedidoFalha) throw falha(400, { code: 'address_undeliverable', message: 'The specified location is not in a deliverable area.' });
            corpoDoPedido = cfg.data;
            return { data: { id: 'del_xyz789', status: 'pending', fee: 1250, tracking_url: 'https://www.ubereats.com/orders/abc' } };
        }
        if (caminho === '/deliveries/del_xyz789' && cfg.method === 'get') {
            return { data: { id: 'del_xyz789', status: statusNaUber, fee: 1250, tracking_url: 'https://www.ubereats.com/orders/abc', courier: { name: 'João' } } };
        }
        if (caminho === '/deliveries/del_xyz789/cancel') return { data: { id: 'del_xyz789', status: 'canceled' } };
        throw falha(404, { message: `rota não simulada: ${caminho}` });
    });
});

describe('Uber Direct — conta', () => {
    it('cifra e decifra; telefone em E.164; endereço estruturado', () => {
        const c = cifrarUber('segredo');
        expect(c).not.toContain('segredo');
        expect(decifrarUber(c)).toBe('segredo');
        expect(telefoneE164('(31) 98888-7777')).toBe('+5531988887777');
        expect(telefoneE164('5531988887777')).toBe('+5531988887777');
        expect(telefoneE164('123')).toBeNull();
        expect(JSON.parse(enderecoUber({ nome: 'A', telefone: '+5531988887777', logradouro: 'Rua A', complemento: 'nº 5', bairro: 'Centro', cidade: 'Belo Horizonte', uf: 'MG', cep: '30110-001' })))
            .toEqual({ street_address: ['Rua A', 'nº 5 - Centro'], city: 'Belo Horizonte', state: 'MG', zip_code: '30110001', country: 'BR' });
    });

    it('cadastrar confere as credenciais na Uber e guarda tudo cifrado', async () => {
        await UberDirectService.conectar({ usuarioId: vendedor.id }, { customer_id: CUSTOMER, client_id: 'cliente-de-teste', client_secret: 'segredo-de-teste' }, vendedor.id);
        expect(tokensPedidos).toBe(1);
        const linha = await prisma.uberDirectConta.findFirstOrThrow({ where: { usuario_id: vendedor.id } });
        expect(linha.credenciais_cifradas).not.toContain('segredo-de-teste');
        expect(JSON.parse(decifrarUber(linha.credenciais_cifradas)).client_secret).toBe('segredo-de-teste');
        expect(decifrarUber(linha.access_token_cifrado as string)).toBe('token-novo');
        expect(await UberDirectService.conectada({ usuarioId: vendedor.id })).not.toBeNull();
    });

    it('credencial recusada pela Uber não é gravada', async () => {
        tokenRecusado = true;
        await expect(UberDirectService.conectar({ usuarioId: vendedor.id }, { customer_id: CUSTOMER, client_id: 'cliente-de-teste', client_secret: 'errado-errado' }, vendedor.id))
            .rejects.toThrow(/não aceitou estas credenciais/);
        expect(await prisma.uberDirectConta.count({ where: { usuario_id: vendedor.id } })).toBe(0);
    });

    it('sem a chave do servidor a integração não existe', async () => {
        await conectar(vendedor.id);
        const chave = process.env.UBER_DIRECT_TOKEN_KEY;
        delete process.env.UBER_DIRECT_TOKEN_KEY;
        try {
            expect(UberDirectService.isConfigured()).toBe(false);
            expect(await UberDirectService.conectada({ usuarioId: vendedor.id })).toBeNull();
        } finally { process.env.UBER_DIRECT_TOKEN_KEY = chave; }
    });
});

describe('Uber Direct — entregador do pedido', () => {
    it('cota a corrida sem pedir nada', async () => {
        await conectar(vendedor.id);
        const compra = await pedidoPago();
        const q = await CompraService.cotarUber(compra.id, vendedor.id);
        expect(q).toMatchObject({ quote_id: 'dqt_abc123', valor: 12.5, minutos: 34 });
        expect(chamadas).toEqual(['POST /delivery_quotes']);
        expect(JSON.parse(corpoDaCotacao.pickup_address).street_address[0]).toBe('Rua da Horta');
        expect(JSON.parse(corpoDaCotacao.dropoff_address).street_address[0]).toBe('Rua das Flores');
        const linha = await prisma.compra.findUniqueOrThrow({ where: { id: compra.id }, select: { frete_uber_entrega_id: true, frete_uber_status: true } });
        expect(linha).toEqual({ frete_uber_entrega_id: null, frete_uber_status: null });
    });

    it('pede o entregador, grava no pedido e não pede duas vezes', async () => {
        await conectar(vendedor.id);
        const compra = await pedidoPago();
        // O comprador pagou a taxa de entrega de quem vende; a Uber não muda isso.
        expect(compra.frete).toMatchObject({ metodo: 'local', valor: 8, uber: null });

        const depois: any = await CompraService.pedirUber(compra.id, vendedor.id, 'dqt_abc123');
        expect(chamadas).toEqual(['POST /deliveries']);
        expect(depois.frete.uber).toEqual({ status: 'pending', rastreio_url: 'https://www.ubereats.com/orders/abc' });
        expect(depois.frete.custo_real).toBe(12.5);
        expect(depois.frete.valor).toBe(8);
        expect(corpoDoPedido).toMatchObject({
            quote_id: 'dqt_abc123',
            pickup_phone_number: '+5531988887777',
            dropoff_phone_number: '+5531977776666',
            external_id: compra.id,
            manifest_total_value: 4000,
            undeliverable_action: 'return',
        });
        expect(corpoDoPedido.manifest_items).toEqual([{ name: 'Cesta de Verduras', quantity: 1, size: 'small', weight: 2000, price: 4000 }]);
        expect(corpoDoPedido.idempotency_key.startsWith(compra.id)).toBe(true);
        expect(corpoDoPedido.test_specifications).toBeUndefined();
        expect(await prisma.compraStatusEvento.findFirst({ where: { compra_id: compra.id, acao: 'pedir_uber' } })).not.toBeNull();

        // Quem comprou vê o link de acompanhamento.
        const doComprador: any = await CompraService.getById(compra.id, comprador.id);
        expect(doComprador.frete.uber.rastreio_url).toBe('https://www.ubereats.com/orders/abc');

        // A fila de entregas mostra o entregador pedido.
        const fila: any[] = (await CompraService.listEntregas(vendedor.id) as any);
        const naFila = fila.find((f) => f.id === compra.id);
        expect(naFila).toMatchObject({ uber_direct: true, uber: { status: 'pending' } });

        chamadas = [];
        await CompraService.pedirUber(compra.id, vendedor.id);
        expect(chamadas).toEqual([]);
    });

    it('UBER_DIRECT_ROBO=true pede o entregador simulado', async () => {
        process.env.UBER_DIRECT_ROBO = 'true';
        await conectar(vendedor.id);
        const compra = await pedidoPago();
        await CompraService.pedirUber(compra.id, vendedor.id);
        expect(corpoDoPedido.test_specifications).toEqual({ robo_courier_specification: { mode: 'auto' } });
        expect(corpoDoPedido.quote_id).toBeUndefined();
    });

    it('só quem pode dar a baixa pede; sem conta cadastrada recusa', async () => {
        const compra = await pedidoPago();
        await expect(CompraService.pedirUber(compra.id, vendedor.id)).rejects.toThrow(/Cadastre a conta do Uber Direct/);
        await conectar(vendedor.id);
        await expect(CompraService.pedirUber(compra.id, comprador.id)).rejects.toThrow();
        expect(chamadas).toEqual([]);
    });

    it('sem WhatsApp de quem comprou não chama a Uber', async () => {
        await conectar(vendedor.id);
        const compra = await pedidoPago();
        await prisma.usuarioWhatsapp.deleteMany({ where: { usuario_id: comprador.id } });
        await expect(CompraService.pedirUber(compra.id, vendedor.id)).rejects.toThrow(/WhatsApp de quem comprou/);
        expect(chamadas).toEqual([]);
    });

    it('Uber recusa: solta a trava e explica', async () => {
        await conectar(vendedor.id);
        const compra = await pedidoPago();
        pedidoFalha = true;
        await expect(CompraService.pedirUber(compra.id, vendedor.id)).rejects.toThrow(/não aceitou o pedido de entrega.*deliverable area/);
        const linha = await prisma.compra.findUniqueOrThrow({ where: { id: compra.id }, select: { frete_uber_status: true, frete_uber_entrega_id: true } });
        expect(linha).toEqual({ frete_uber_status: null, frete_uber_entrega_id: null });
        pedidoFalha = false;
        const depois: any = await CompraService.pedirUber(compra.id, vendedor.id);
        expect(depois.frete.uber.status).toBe('pending');
    });

    it('token vencido: pede outro à Uber e segue', async () => {
        await conectar(vendedor.id);
        await prisma.uberDirectConta.updateMany({ where: { usuario_id: vendedor.id }, data: { access_expira_em: new Date(Date.now() - 1000) } });
        const compra = await pedidoPago();
        await CompraService.cotarUber(compra.id, vendedor.id);
        expect(tokensPedidos).toBe(1);
    });

    it('consultar atualiza o status; a baixa continua manual', async () => {
        await conectar(vendedor.id);
        const compra = await pedidoPago();
        await CompraService.pedirUber(compra.id, vendedor.id);
        statusNaUber = 'delivered';
        const r = await CompraService.statusUber(compra.id, vendedor.id);
        expect(r).toMatchObject({ status: 'delivered', entregador: 'João', ativa: true });
        const linha = await prisma.compra.findUniqueOrThrow({ where: { id: compra.id }, select: { frete_uber_status: true, status: true } });
        expect(linha.frete_uber_status).toBe('delivered');
        expect(linha.status).not.toBe('entregue');
    });

    it('cancelada pela Uber: o pedido fica livre para outro entregador', async () => {
        await conectar(vendedor.id);
        const compra = await pedidoPago();
        await CompraService.pedirUber(compra.id, vendedor.id);
        statusNaUber = 'canceled';
        const r = await CompraService.statusUber(compra.id, vendedor.id);
        expect(r.ativa).toBe(false);
        const linha = await prisma.compra.findUniqueOrThrow({ where: { id: compra.id }, select: { frete_uber_entrega_id: true, frete_custo_real: true } });
        expect(linha).toEqual({ frete_uber_entrega_id: null, frete_custo_real: null });
    });

    it('cancelar devolve o pedido ao estado de antes', async () => {
        await conectar(vendedor.id);
        const compra = await pedidoPago();
        await CompraService.pedirUber(compra.id, vendedor.id);
        chamadas = [];
        const depois: any = await CompraService.cancelarUber(compra.id, vendedor.id);
        expect(chamadas).toEqual(['POST /deliveries/del_xyz789/cancel']);
        expect(depois.frete.uber).toBeNull();
        expect(depois.frete.custo_real).toBeNull();
        expect(await prisma.compraStatusEvento.findFirst({ where: { compra_id: compra.id, acao: 'cancelar_uber' } })).not.toBeNull();
    });

    it('pedido que não é de Entrega na cidade não chama entregador', async () => {
        await conectar(vendedor.id);
        await prisma.usuario.update({ where: { id: vendedor.id }, data: { retirada_local: true } });
        const created = await ProdutoVendaService.create(vendedor.id, {
            titulo: 'Alface', unidades_tipo: [{ unidade: 'unidade', quantidade_por_unidade: 1, preco: 5, quantidade_inicial: 5 }], perecivel: true,
        } as any);
        const compra: any = await CompraService.create(comprador.id, { produto_unidade_tipo_id: (created as any).variantes[0].id, endereco_id: destinoId, frete_metodo: 'retirada' });
        await (CompraService as any).markPaidByTxid(compra.pix.txid, 'E2E-TEST', {});
        await expect(CompraService.pedirUber(compra.id, vendedor.id)).rejects.toThrow(/não é de Delivery/);
    });
});
