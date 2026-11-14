import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { randomUUID } from 'crypto';
import request from 'supertest';
import { app } from '../test-app';
import { prisma } from '../../src/prismaClient';
import { TestSetup } from '../setup';
import { createUserWithPassword } from '../helpers/testHelpers';

/**
 * Teste de fumaça da jornada de compra, do começo ao fim, PELAS ROTAS de
 * verdade (HTTP, sessão, validação, permissões, banco de teste real):
 *
 *   quem vende anuncia → o anúncio aparece na vitrine pública → quem compra
 *   põe no carrinho → finaliza (nasce o pedido com o Pix) → quem vende dá a
 *   baixa → marca entregue → os dois lados veem o pedido entregue.
 *
 * É a jornada que, quebrada, impede a feira de funcionar. Um teste só, para
 * rodar depois de qualquer mudança. O cadastro em si (captcha, e-mail) fica de
 * fora: as duas contas nascem prontas pelo helper.
 */
const DEVICE = JSON.stringify({ user_agent: 'Test Agent', device_type: 'test', screen_resolution: '1920x1080', screen_color_depth: 24, pixel_ratio: 1 });
const MUNICIPIO = { localidade: 'São Paulo', uf: 'SP', ibge_code: '3550308' };

describe('Jornada de compra pelas rotas (fumaça)', () => {
    let vendedor: any; let comprador: any; let estranho: any;
    let tokV = ''; let tokC = ''; let tokE = '';
    let enderecoCompradorId = '';

    const como = (token: string) => ({
        get: (url: string) => request(app).get(url).set('Authorization', `Bearer ${token}`).set('x-device-info', DEVICE),
        post: (url: string, body: object = {}) => request(app).post(url).set('Authorization', `Bearer ${token}`).set('x-device-info', DEVICE).send(body),
        put: (url: string, body: object = {}) => request(app).put(url).set('Authorization', `Bearer ${token}`).set('x-device-info', DEVICE).send(body),
    });

    async function endereco(userId: string, cep: string) {
        const e = await prisma.endereco.create({ data: { cep, logradouro: 'Av Paulista', ...MUNICIPIO, created_by: userId } });
        await prisma.usuarioEndereco.create({ data: { usuario_id: userId, endereco_id: e.id, modified_by: userId, modification_type: 'CREATE' } });
        return e.id;
    }

    beforeAll(async () => {
        const conta = (l: string) => createUserWithPassword({ email: `jornada-${l}-${randomUUID()}@example.com`, senha: 'Senha123!' });
        [vendedor, comprador, estranho] = await Promise.all([conta('vend'), conta('comp'), conta('estr')]);
        await prisma.usuario.update({ where: { id: vendedor.id }, data: { pix_key: 'jornada@pix.test', pix_key_type: 'email', retirada_local: true } });
        await endereco(vendedor.id, '01310-200');
        enderecoCompradorId = await endereco(comprador.id, '01310-100');
        for (const u of [vendedor, comprador]) {
            if (!(await prisma.usuarioWhatsapp.findFirst({ where: { usuario_id: u.id } }))) {
                await prisma.usuarioWhatsapp.create({ data: { usuario_id: u.id, whatsapp_number: '5511999990000', publico: false, added_by: u.id } });
            }
        }
        [tokV, tokC, tokE] = await Promise.all([vendedor, comprador, estranho].map((u) => TestSetup.createTestSession(u.id)));
    });

    afterAll(async () => {
        const ids = [vendedor?.id, comprador?.id, estranho?.id].filter(Boolean);
        await prisma.compra.deleteMany({ where: { OR: [{ usuario_comprador_id: { in: ids } }, { usuario_vendedor_id: { in: ids } }] } });
        await prisma.produtoVenda.deleteMany({ where: { usuario_vendedor_id: { in: ids } } });
        await prisma.usuario.deleteMany({ where: { id: { in: ids } } });
    });

    it('quando alguém anuncia e outra pessoa compra, paga e recebe, então cada passo passa pelas rotas e o pedido termina entregue', async () => {
        // 1. Quem vende anuncia.
        const anuncio = await como(tokV).post('/auth/produtos', {
            titulo: `Geleia da jornada ${randomUUID().slice(0, 8)}`,
            descricao: 'Feita ontem',
            unidades_tipo: [{ unidade: 'un', quantidade_por_unidade: 1, preco: 12.5, quantidade_inicial: 3 }],
            compliance_attested: true,
            perecivel: true,
        });
        if (anuncio.status !== 201) console.error("anúncio recusado:", JSON.stringify(anuncio.body));
        expect(anuncio.status).toBe(201);
        const produtoId: string = anuncio.body.id;
        const tipoId: string = anuncio.body.variantes[0].id;

        // 2. O anúncio aparece na vitrine pública (sem login), buscando pelo nome.
        const vitrine = await request(app).get('/produtos').query({ q: 'Geleia da jornada' });
        expect(vitrine.status).toBe(200);
        expect(vitrine.body.items.some((p: any) => p.id === produtoId)).toBe(true);

        // 3. Quem compra põe 2 no carrinho e finaliza.
        const carrinho = await como(tokC).put(`/auth/carrinho/itens/${tipoId}`, { quantidade: 2 });
        expect(carrinho.status).toBe(200);
        const checkout = await como(tokC).post('/auth/compras/carrinho', {
            itens: [{ produto_unidade_tipo_id: tipoId, quantidade: 2 }],
            endereco_id: enderecoCompradorId,
        });
        expect(checkout.status).toBe(201);
        expect(checkout.body).toHaveLength(1);
        const pedido = checkout.body[0];
        // O total é do servidor: 2 × 12,50, mesmo que o cliente mandasse outro valor.
        expect(pedido.total).toBe(25);
        expect(pedido.status).toBe('pending');
        expect(pedido.pix.copia_cola).toContain('jornada@pix.test');

        // 4. Quem comprou NÃO dá baixa no próprio pagamento; um estranho nem lê o pedido.
        expect((await como(tokC).post(`/auth/compras/${pedido.id}/confirmar-pagamento`)).status).toBe(403);
        expect([403, 404]).toContain((await como(tokE).get(`/auth/compras/${pedido.id}`)).status);

        // 5. Quem vende confere o extrato e dá a baixa; o estoque baixa de 3 para 1.
        const baixa = await como(tokV).post(`/auth/compras/${pedido.id}/confirmar-pagamento`);
        expect(baixa.status).toBe(200);
        expect(baixa.body.status).toBe('pago');
        expect(await prisma.produtoUnidade.count({ where: { produto_unidade_tipo_id: tipoId, status: 'disponivel' } })).toBe(1);
        // Baixa repetida não passa.
        expect((await como(tokV).post(`/auth/compras/${pedido.id}/confirmar-pagamento`)).status).toBe(400);

        // 6. Entrega (retirada combinada): quem comprou não marca; quem vende marca.
        expect((await como(tokC).post(`/auth/compras/${pedido.id}/entregar`)).status).toBe(403);
        const entrega = await como(tokV).post(`/auth/compras/${pedido.id}/entregar`);
        expect(entrega.status).toBe(200);
        expect(entrega.body.status).toBe('entregue');

        // 7. Os dois lados veem o pedido entregue nas suas listas (carga por período).
        const desde = new Date(Date.now() - 24 * 3600_000).toISOString();
        const minhas = await como(tokC).get('/auth/compras/minhas').query({ desde });
        expect(minhas.status).toBe(200);
        expect(minhas.body.itens.find((c: any) => c.id === pedido.id)?.status).toBe('entregue');
        expect(minhas.body.produtos_comprados).toContain(produtoId);
        const vendas = await como(tokV).get('/auth/compras/vendas').query({ desde });
        expect(vendas.body.itens.find((c: any) => c.id === pedido.id)?.status).toBe('entregue');
        // E o carrinho de quem comprou ficou vazio.
        expect((await como(tokC).get('/auth/carrinho')).body).toHaveLength(0);
    });
});
