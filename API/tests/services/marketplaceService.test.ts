import { describe, it, expect, beforeAll, beforeEach, afterAll, jest } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword, comFoto } from '../helpers/testHelpers';
import { ligarMelhorEnvioDeTeste, desligarMelhorEnvioDeTeste, conectarMelhorEnvioDeTeste, desconectarMelhorEnvioDeTeste, cotacaoFixaDoMelhorEnvio } from '../helpers/melhorEnvioDeTeste';
import { TestSetup } from '../setup';
import { ProdutoVendaService } from '../../src/services/marketplace/produtoVendaService';
import { AtividadeService } from '../../src/services/atividade/atividadeService';
import { GrupoService } from '../../src/services/grupo/grupoService';
import { CompraService } from '../../src/services/marketplace/compraService';
import { MelhorEnvioService } from '../../src/services/marketplace/melhorEnvioService';

import { CarrinhoService } from '../../src/services/marketplace/carrinhoService';
import { AvaliacaoService } from '../../src/services/marketplace/avaliacaoService';
import { AvaliacaoVendedorService } from '../../src/services/marketplace/avaliacaoVendedorService';
import { NotificacaoService } from '../../src/services/marketplace/notificacaoService';
import { RealtimeBus } from '../../src/services/marketplace/realtimeBus';
import request from 'supertest';
import { app } from '../test-app';

// ── About this suite ─────────────────────────────────────────────────────────
// Runs against the real test database. The Pix provider is mocked (no credentials/network)
// so order creation and webhook confirmation can be exercised end-to-end. Test
// users use @example.com so TestSetup cleanup never touches real data.

let vendedor: any;
let comprador: any;
// Endereço padrão do comprador, recriado a cada teste (cleanMarketplace apaga
// os endereços). O checkout exige um: mesmo a retirada no local é regional —
// só vale onde o vendedor faz entrega local — e conferir isso precisa de um
// destino. Fica no MESMO município da origem do vendedor, então a retirada
// (método default, sem escolha explícita de frete) resolve.
let enderecoComprador: any;

/** Município usado pelos dois lados nos testes de checkout. */
const MUNICIPIO_PADRAO = { localidade: 'São Paulo', uf: 'SP', ibge_code: '3550308' };

/** Cria um endereço no município padrão e o vincula ao usuário. */
async function enderecoNoMunicipioPadrao(userId: string, cep = '01310-100') {
    const e = await prisma.endereco.create({
        data: { cep, logradouro: 'Av Paulista', ...MUNICIPIO_PADRAO, created_by: userId },
    });
    await prisma.usuarioEndereco.create({
        data: { usuario_id: userId, endereco_id: e.id, modified_by: userId, modification_type: 'CREATE' },
    });
    return e;
}

async function cleanMarketplace(ids: string[]): Promise<void> {
    if (!ids.length) return;
    // compra cascades to compra_produto + pagamento_pix; produto_venda cascades to
    // its title/desc/price/imagem/avaliacao history.
    await prisma.compra.deleteMany({
        where: { OR: [{ usuario_comprador_id: { in: ids } }, { usuario_vendedor_id: { in: ids } }] },
    });
    // carrinho_item — usuario_id has no FK, only produto_id cascades, so we
    // need to explicitly delete by buyer id before tests reuse the user id.
    await prisma.carrinhoItem.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.produtoVenda.deleteMany({ where: { usuario_vendedor_id: { in: ids } } });
    // produto_unidade vocabulary rows are created_by the seller with a RESTRICT
    // FK — without this delete, usuario.deleteMany throws and the leaked users
    // cascade seed collisions into every suite that runs after this one.
    await prisma.produtoUnidade.deleteMany({ where: { created_by: { in: ids } } });
    await prisma.avaliacaoVendedor.deleteMany({
        where: { OR: [{ usuario_vendedor_id: { in: ids } }, { comprador_id: { in: ids } }] },
    });
    // produto_venda delete cascades produto_imagem, so these are now unreferenced.
    await prisma.imagem.deleteMany({ where: { uploaded_by: { in: ids } } });
    await prisma.usuarioEndereco.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.endereco.deleteMany({ where: { created_by: { in: ids } } });
    await prisma.notificacao.deleteMany({ where: { usuario_id: { in: ids } } });
}

// Grant a seller standing authorization to list sementes crioulas. Crioula is
// an opt-in compliance flag: only listings with semente_crioula=true are gated
// on an approved usuario_sementes_autorizacao row. We insert an already-
// `aprovada` row directly (skipping the doc-upload + moderation queue).
// onDelete:Cascade on the usuario relation means deleting the user cleans these
// up, so no explicit teardown is needed.
async function autorizarSementes(userId: string): Promise<void> {
    await prisma.usuarioSementesAutorizacao.create({
        data: { usuario_id: userId, categoria: 'assentado', status: 'aprovada', reviewed_at: new Date() },
    });
}

// Helper for the new variant-based shape. The shim exposes default_tipo_id +
// the default-variant's preco/unidade/disponivel at the top level so existing
// tests keep their old assertion idioms — only the truly variant-specific
// tests touch the .variantes[] array directly.
/** Pedido do comprador JÁ PAGO (Pix confirmado pelo webhook) — é o que dá direito a avaliar. */
async function compraPaga(p: { default_tipo_id: string }, quantidade = 1) {
    const compra = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade, endereco_id: enderecoComprador.id });
    await pagarPix(compra.pix!.txid!);
    return compra;
}

async function novoProduto(extra: Record<string, unknown> = {}) {
    const overrideVariants = (extra as any).unidades_tipo;
    // Legacy override shortcuts — when a test passes preco/unidade/quantidade_disponivel
    // we treat them as overrides on the default single variant rather than as
    // top-level fields (which no longer exist on the input shape).
    const legacyPreco = (extra as any).preco;
    const legacyUnidade = (extra as any).unidade;
    const legacyQuantidade = (extra as any).quantidade_disponivel;
    delete (extra as any).unidades_tipo;
    delete (extra as any).preco;
    delete (extra as any).unidade;
    delete (extra as any).quantidade_disponivel;
    const created = await ProdutoVendaService.create(vendedor.id, {
        titulo: 'Tomate Orgânico',
        descricao: 'Colhido hoje',
        unidades_tipo: overrideVariants ?? [{
            unidade: legacyUnidade ?? 'kg',
            quantidade_por_unidade: 1,
            preco: legacyPreco ?? 10.5,
            quantidade_inicial: legacyQuantidade ?? 5,
        }],
        // Default to a crioula listing (the more constrained path — vendedor is
        // authorized in beforeAll); tests override semente_crioula to exercise
        // the ordinary-listing path.
        semente_crioula: true,
        compliance_attested: true,
        ...extra,
    } as any);
    const variant = (created as any).variantes[0];
    return {
        ...created,
        default_tipo_id: variant.id,
        preco: variant.preco,
        unidade: variant.unidade,
        quantidade_disponivel: variant.disponivel,
    } as any;
}

/** Baixa do Pix como o vendedor daria (mesma transição da confirmação manual). */
async function pagarPix(txid: string | null | undefined, e2e: string = 'E2E-TEST'): Promise<boolean> {
    return (CompraService as any).markPaidByTxid(txid, e2e, {});
}

beforeAll(async () => {
    vendedor = await createUserWithPassword({ email: `vend-${randomUUID()}@example.com`, senha: 'Senha123!' });
    comprador = await createUserWithPassword({ email: `comp-${randomUUID()}@example.com`, senha: 'Senha123!' });
    // Pix manual é o único modo: o BR Code aponta para a chave do vendedor.
    await prisma.usuario.update({ where: { id: vendedor.id }, data: { pix_key: 'vend@pix.test', pix_key_type: 'email' } });
    // The suite's default listing is crioula, so the vendedor needs the
    // authorization grant. cleanMarketplace (beforeEach) doesn't touch
    // authorization rows, so this single grant persists across the whole suite.
    await autorizarSementes(vendedor.id);
});

afterAll(async () => {
    await cleanMarketplace([vendedor.id, comprador.id]);
    await prisma.usuario.deleteMany({ where: { id: { in: [vendedor.id, comprador.id] } } });
});

beforeEach(async () => {
    await cleanMarketplace([vendedor.id, comprador.id]);
    // Origem do vendedor + destino do comprador no mesmo município, e retirada
    // no local ligada: é o cenário mínimo para o checkout aceitar a compra
    // agora que TODA compra passa pelo FreteService (sem método escolhido, o
    // pedido é a retirada combinada — que também exige área atendida).
    await enderecoNoMunicipioPadrao(vendedor.id, '01310-200');
    enderecoComprador = await enderecoNoMunicipioPadrao(comprador.id);
    await prisma.usuario.update({ where: { id: vendedor.id }, data: { retirada_local: true } });
});

describe('ProdutoVendaService', () => {
    it('creates a listing with its title/price and lists it for the seller', async () => {
        const p = await novoProduto();
        expect(p.titulo).toBe('Tomate Orgânico');
        expect(p.preco).toBe(10.5);
        expect(p.unidade).toBe('kg');
        expect(p.quantidade_disponivel).toBe(5);
        expect(p.ativo).toBe(true);
        expect(p.vendedor?.id).toBe(vendedor.id);

        const meus = await ProdutoVendaService.listMine(vendedor.id);
        expect(meus.some((x) => x.id === p.id)).toBe(true);
    });

    it('search returns active listings and honours the text filter', async () => {
        const p = await novoProduto();
        const hit = await ProdutoVendaService.search({ q: 'tomate' });
        expect(hit.items.some((x) => x.id === p.id)).toBe(true);
        const miss = await ProdutoVendaService.search({ q: 'zzz-nao-existe' });
        expect(miss.items.some((x) => x.id === p.id)).toBe(false);
    });

    // ── Crioula as opt-in compliance flag ────────────────────────────────────
    // The crioula-only MVP gate was reversed: any listing is allowed, and
    // semente_crioula is the seller's explicit choice. Only crioula listings go
    // through the sementes authorization + Lei 10.711/2003 attestation gates.
    it('respects the client choice of semente_crioula (no forcing either way)', async () => {
        const comum = await novoProduto({ semente_crioula: false } as any);
        expect((comum as any).semente_crioula).toBe(false);
        const crioula = await novoProduto({ titulo: 'Milho Crioulo' } as any); // default true in the helper
        expect((crioula as any).semente_crioula).toBe(true);
    });

    it('rejects a CRIOULA listing from a seller without sementes authorization; allows a common one', async () => {
        const semAuth = await createUserWithPassword({ email: `noauth-${randomUUID()}@example.com`, senha: 'Senha123!' });
        // Anunciar exige endereço (define a região atendida) — este teste é
        // sobre a autorização de sementes, então o endereço sai da frente.
        await enderecoNoMunicipioPadrao(semAuth.id, '01310-500');
        try {
            await expect(ProdutoVendaService.create(semAuth.id, {
                titulo: 'Milho Crioulo',
                semente_crioula: true,
                compliance_attested: true,
                unidades_tipo: [{ unidade: 'kg', quantidade_por_unidade: 1, preco: 8, quantidade_inicial: 3 }],
            } as any)).rejects.toThrow(/autorização/);
            // The same unauthorized seller CAN list an ordinary (non-crioula) product.
            const comum = await ProdutoVendaService.create(semAuth.id, {
                titulo: 'Alface Comum',
                unidades_tipo: [{ unidade: 'un', quantidade_por_unidade: 1, preco: 3, quantidade_inicial: 10 }],
            } as any);
            expect((comum as any).semente_crioula).toBe(false);
        } finally {
            await cleanMarketplace([semAuth.id]);
            await prisma.usuario.deleteMany({ where: { id: semAuth.id } });
        }
    });

    it('rejects a CRIOULA listing without the compliance attestation; common needs none', async () => {
        await expect(ProdutoVendaService.create(vendedor.id, {
            titulo: 'Feijão Crioulo',
            semente_crioula: true,
            // compliance_attested omitted — required for crioula listings
            unidades_tipo: [{ unidade: 'kg', quantidade_por_unidade: 1, preco: 8, quantidade_inicial: 3 }],
        } as any)).rejects.toThrow(/Lei 10\.711/);
        const comum = await ProdutoVendaService.create(vendedor.id, {
            titulo: 'Cenoura Comum',
            unidades_tipo: [{ unidade: 'kg', quantidade_por_unidade: 1, preco: 6, quantidade_inicial: 4 }],
        } as any);
        expect((comum as any).semente_crioula).toBe(false);
    });

    it('search shows crioula and non-crioula listings alike', async () => {
        const p = await novoProduto();
        await prisma.produtoVenda.update({ where: { id: p.id }, data: { semente_crioula: false } });
        const res = await ProdutoVendaService.search({ q: 'tomate' });
        expect(res.items.some((x) => x.id === p.id)).toBe(true);
    });

    it('public search omits the per-viewer rating; authed search attaches it', async () => {
        const p = await novoProduto();
        // The buyer needs a (non-cancelled) compra on the produto to be allowed
        // to rate it, so the "minha_nota" path has something to surface.
        const compra = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: enderecoComprador.id });
        await pagarPix(compra.pix!.txid!);
        await AvaliacaoService.rate(comprador.id, { produto_id: p.id, nota: 5 });

        // Public storefront path: no viewer → no personal rating leaked.
        const publico = (await ProdutoVendaService.search({})).items.find((x) => x.id === p.id) as any;
        expect(publico).toBeTruthy();
        expect(publico.minha_nota ?? null).toBeNull();

        // Authed path: the viewer's own rating is surfaced for the card.
        const autenticado = (await ProdutoVendaService.search({ forUserId: comprador.id })).items.find((x) => x.id === p.id) as any;
        expect(autenticado.minha_nota).toBe(5);
    });

    // Pré-venda pelo WhatsApp: o card recebe o número PÚBLICO de quem vende, e
    // só com o perfil público ligado (mesma porta da vitrine /u). Sem número,
    // o card não mostra o botão de falar.
    it('search traz contato_whatsapp só com número público E perfil público', async () => {
        const p = await novoProduto();
        const antes = await prisma.usuario.findUnique({ where: { id: vendedor.id }, select: { perfil_publico: true } });
        const w = await prisma.usuarioWhatsapp.create({ data: { usuario_id: vendedor.id, whatsapp_number: '(43) 99999-0000', publico: true, added_by: vendedor.id } });
        try {
            await prisma.usuario.update({ where: { id: vendedor.id }, data: { perfil_publico: true } });
            const com = (await ProdutoVendaService.search({})).items.find((x) => x.id === p.id) as any;
            expect(com.contato_whatsapp).toBe('(43) 99999-0000');
            expect((await ProdutoVendaService.getById(p.id) as any).contato_whatsapp).toBe('(43) 99999-0000');

            // Perfil privado recolhe o número, mesmo marcado como público.
            await prisma.usuario.update({ where: { id: vendedor.id }, data: { perfil_publico: false } });
            const privado = (await ProdutoVendaService.search({})).items.find((x) => x.id === p.id) as any;
            expect(privado.contato_whatsapp).toBeNull();

            // Número não público não sai, mesmo com perfil público.
            await prisma.usuario.update({ where: { id: vendedor.id }, data: { perfil_publico: true } });
            await prisma.usuarioWhatsapp.update({ where: { id: w.id }, data: { publico: false } });
            const semNumero = (await ProdutoVendaService.search({})).items.find((x) => x.id === p.id) as any;
            expect(semNumero.contato_whatsapp).toBeNull();
        } finally {
            await prisma.usuarioWhatsapp.delete({ where: { id: w.id } });
            await prisma.usuario.update({ where: { id: vendedor.id }, data: { perfil_publico: antes?.perfil_publico ?? false } });
        }
    });

    // Anunciar exige endereço: sem município de origem o vendedor não tem área
    // atendida, e o anúncio nasceria invisível para todo comprador localizado.
    describe('endereço obrigatório para anunciar', () => {
        it('recusa vendedor sem endereço e aceita depois de cadastrar', async () => {
            const semEndereco = await createUserWithPassword({
                email: `semend-${randomUUID()}@example.com`, senha: 'Senha123!',
            });
            try {
                const anunciar = () => ProdutoVendaService.create(semEndereco.id, {
                    titulo: 'Couve sem endereço',
                    unidades_tipo: [{ unidade: 'kg', quantidade_por_unidade: 1, preco: 4, quantidade_inicial: 2 }],
                } as any);
                await expect(anunciar()).rejects.toThrow(/Cadastre seu endereço/i);

                await enderecoNoMunicipioPadrao(semEndereco.id, '01310-700');
                expect((await anunciar() as any).id).toBeTruthy();
            } finally {
                await cleanMarketplace([semEndereco.id]);
                await prisma.usuario.deleteMany({ where: { id: semEndereco.id } });
            }
        });

        it('endereço sem cidade/UF não conta — não dá para situar a região', async () => {
            const semCidade = await createUserWithPassword({
                email: `semcid-${randomUUID()}@example.com`, senha: 'Senha123!',
            });
            try {
                const e = await prisma.endereco.create({
                    data: { cep: '01310-800', logradouro: 'Rua Sem Cidade', created_by: semCidade.id },
                });
                await prisma.usuarioEndereco.create({
                    data: { usuario_id: semCidade.id, endereco_id: e.id, modified_by: semCidade.id, modification_type: 'CREATE' },
                });
                await expect(ProdutoVendaService.create(semCidade.id, {
                    titulo: 'Rúcula sem cidade',
                    unidades_tipo: [{ unidade: 'kg', quantidade_por_unidade: 1, preco: 4, quantidade_inicial: 2 }],
                } as any)).rejects.toThrow(/Cadastre seu endereço/i);
            } finally {
                await cleanMarketplace([semCidade.id]);
                await prisma.usuario.deleteMany({ where: { id: semCidade.id } });
            }
        });
    });

    // Vitrine × área atendida: entrega local e retirada valem só nas cidades
    // que o vendedor atende, e um anúncio perecível não tem Correios para
    // compensar. Com o pin do comprador em outra cidade ele some da vitrine —
    // mostrá-lo só levaria a um carrinho que o checkout recusa.
    describe('filtro por área atendida', () => {
        it('esconde do comprador de outra cidade e conta os ocultos', async () => {
            const p = await novoProduto(); // perecível (enviavel_correios = false)

            const outraCidade = await ProdutoVendaService.search({
                comprador: { localidade: 'Belo Horizonte', uf: 'MG', ibge_code: '3106200' },
            });
            expect(outraCidade.items.some((x) => x.id === p.id)).toBe(false);
            expect(outraCidade.ocultos_fora_da_area).toBeGreaterThanOrEqual(1);
        });

        it('mostra no município atendido, com os selos presenciais confirmados', async () => {
            const p = await novoProduto();

            const mesmaCidade = await ProdutoVendaService.search({ comprador: MUNICIPIO_PADRAO });
            const achado = mesmaCidade.items.find((x) => x.id === p.id) as any;
            expect(achado).toBeTruthy();
            expect(achado.entrega_retirada_disponivel).toBe(true);
            expect(achado.entrega_local_confirmada).toBe(true);
            expect(mesmaCidade.ocultos_fora_da_area).toBe(0);
        });

        it('sem pin não esconde nada — a cobertura fica "a confirmar"', async () => {
            const p = await novoProduto();

            const semPin = await ProdutoVendaService.search({});
            const achado = semPin.items.find((x) => x.id === p.id) as any;
            expect(achado).toBeTruthy();
            expect(achado.entrega_local_confirmada).toBe(false);
            expect(semPin.ocultos_fora_da_area).toBe(0);
        });

        // D117 (2026-12-05): despacho só com a conta do Melhor Envio conectada.
        it('despacho mantém o anúncio visível fora da área — com a conta do Melhor Envio conectada', async () => {
            ligarMelhorEnvioDeTeste();
            await desconectarMelhorEnvioDeTeste({ usuarioId: vendedor.id });
            // Peso obrigatório em anúncio enviável — o frete é cotado por ele.
            const p = await novoProduto({ enviavel_correios: true, peso_gramas: 350 });
            await prisma.usuario.update({ where: { id: vendedor.id }, data: { envio_correios: true } });
            // Chave ligada mas sem conta: não há despacho, o anúncio some fora da área.
            const semConta = await ProdutoVendaService.search({ comprador: { localidade: 'Belo Horizonte', uf: 'MG', ibge_code: '3106200' } });
            expect(semConta.items.find((x) => x.id === p.id)).toBeUndefined();
            await conectarMelhorEnvioDeTeste({ usuarioId: vendedor.id }, vendedor.id);
            await prisma.usuario.update({ where: { id: vendedor.id }, data: { envio_correios: true } });

            const outraCidade = await ProdutoVendaService.search({
                comprador: { localidade: 'Belo Horizonte', uf: 'MG', ibge_code: '3106200' },
            });
            const achado = outraCidade.items.find((x) => x.id === p.id) as any;
            expect(achado).toBeTruthy();
            expect(achado.entrega_correios_disponivel).toBe(true);
            expect(achado.entrega_retirada_disponivel).toBe(false);
            await desconectarMelhorEnvioDeTeste({ usuarioId: vendedor.id });
            desligarMelhorEnvioDeTeste();
        });

        // 2026-10-23: um produto que vai pelos Correios aparece para o Brasil
        // inteiro — marcar o anúncio como enviável liga o Correios do dono
        // sozinho, sem depender da "Forma de entrega" estar ligada antes.
        it('anúncio enviável liga o despacho do vendedor (com a conta do Melhor Envio) e aparece em outra cidade sem mexer na Forma de entrega', async () => {
            ligarMelhorEnvioDeTeste();
            await conectarMelhorEnvioDeTeste({ usuarioId: vendedor.id }, vendedor.id);
            await prisma.usuario.update({ where: { id: vendedor.id }, data: { envio_correios: false } });
            const p = await novoProduto({ enviavel_correios: true, peso_gramas: 350 });
            expect((await prisma.usuario.findUnique({ where: { id: vendedor.id }, select: { envio_correios: true } }))?.envio_correios).toBe(true);

            const outraCidade = await ProdutoVendaService.search({
                comprador: { localidade: 'Belo Horizonte', uf: 'MG', ibge_code: '3106200' },
            });
            const achado = outraCidade.items.find((x) => x.id === p.id) as any;
            expect(achado).toBeTruthy();
            expect(achado.entrega_correios_disponivel).toBe(true);
            // Editar um anúncio não enviável para enviável também liga.
            await prisma.usuario.update({ where: { id: vendedor.id }, data: { envio_correios: false } });
            const q = await novoProduto();
            await ProdutoVendaService.update(q.id, vendedor.id, { enviavel_correios: true, peso_gramas: 200 } as any);
            expect((await prisma.usuario.findUnique({ where: { id: vendedor.id }, select: { envio_correios: true } }))?.envio_correios).toBe(true);
            await desconectarMelhorEnvioDeTeste({ usuarioId: vendedor.id });
            desligarMelhorEnvioDeTeste();
        });

        it('cidade declarada na entrega local também libera a retirada', async () => {
            const p = await novoProduto();
            await prisma.entregaLocalCidade.create({
                data: { usuario_id: vendedor.id, cidade: 'Belo Horizonte', uf: 'MG', ibge_code: '3106200' },
            });
            try {
                const bh = await ProdutoVendaService.search({
                    comprador: { localidade: 'Belo Horizonte', uf: 'MG', ibge_code: '3106200' },
                });
                const achado = bh.items.find((x) => x.id === p.id) as any;
                expect(achado).toBeTruthy();
                expect(achado.entrega_retirada_disponivel).toBe(true);
            } finally {
                await prisma.entregaLocalCidade.deleteMany({ where: { usuario_id: vendedor.id } });
            }
        });
    });

    it('GET /produtos is public (no auth); GET /auth/produtos still requires a session', async () => {
        const p = await novoProduto();

        const publico = await request(app).get('/produtos');
        expect(publico.status).toBe(200);
        const items = publico.body.items ?? publico.body;
        expect(Array.isArray(items)).toBe(true);
        expect(items.some((x: any) => x.id === p.id)).toBe(true);

        // The authed mirror is not public.
        const authed = await request(app).get('/auth/produtos');
        expect(authed.status).toBe(401);
    });

    it('update appends a new price (history) and the latest becomes current', async () => {
        const p = await novoProduto();
        await ProdutoVendaService.update(p.id, vendedor.id, {
            unidades_tipo_patch: [{ id: p.default_tipo_id, preco: 12.25 }],
        });
        const after: any = await ProdutoVendaService.getById(p.id);
        expect(after.preco_min).toBe(12.25);
    });

    it('only the seller may update a listing', async () => {
        const p = await novoProduto();
        await expect(ProdutoVendaService.update(p.id, comprador.id, {
            unidades_tipo_patch: [{ id: p.default_tipo_id, preco: 1 }],
        })).rejects.toThrow();
    });

    it('estoque esgotado sai de Meus anúncios e aparece em "excluídos" como esgotado; repor o estoque traz de volta (2026-10-20)', async () => {
        const p = await novoProduto({ quantidade_disponivel: 0 });
        expect((await ProdutoVendaService.listMine(vendedor.id)).some((x: any) => x.id === p.id)).toBe(false);
        const na = (await ProdutoVendaService.listExcluidos(vendedor.id)).find((x: any) => x.id === p.id);
        expect(na).toBeTruthy();
        expect(na!.motivo_lixeira).toBe('esgotado');
        expect(na!.excluido_em).toBeNull();
        // Esgotado não se "recupera": é editar e repor.
        await expect(ProdutoVendaService.restaurar(p.id, vendedor.id)).rejects.toThrow(/reponha o estoque/);
        await ProdutoVendaService.update(p.id, vendedor.id, { unidades_tipo_patch: [{ id: p.default_tipo_id, quantidade_disponivel: 4 }] });
        expect((await ProdutoVendaService.listMine(vendedor.id)).some((x: any) => x.id === p.id)).toBe(true);
        expect((await ProdutoVendaService.listExcluidos(vendedor.id)).some((x: any) => x.id === p.id)).toBe(false);
    });

    it('remove sets the listing inactive', async () => {
        const p = await novoProduto();
        await ProdutoVendaService.remove(p.id, vendedor.id);
        expect((await ProdutoVendaService.getById(p.id)).ativo).toBe(false);
    });

    it('excluir tira de Meus anúncios, aparece em "excluídos" e recuperar traz de volta PAUSADO', async () => {
        const p = await novoProduto();
        await ProdutoVendaService.remove(p.id, vendedor.id);
        // Sumiu da prateleira, está na lixeira com quem/quando/por quê.
        expect((await ProdutoVendaService.listMine(vendedor.id)).some((x: any) => x.id === p.id)).toBe(false);
        const lixeira = await ProdutoVendaService.listExcluidos(vendedor.id);
        const na = lixeira.find((x: any) => x.id === p.id);
        expect(na).toBeTruthy();
        expect(na!.excluido_motivo).toBe('removido');
        expect(na!.excluido_por?.id).toBe(vendedor.id);
        expect(na!.excluido_em).toBeTruthy();
        // Excluir de novo é erro; só quem gerencia recupera.
        await expect(ProdutoVendaService.remove(p.id, vendedor.id)).rejects.toThrow(/já está excluído/);
        await expect(ProdutoVendaService.restaurar(p.id, comprador.id)).rejects.toThrow();
        // Recuperar: volta para a lista, pausado, e some da lixeira.
        const volta = await ProdutoVendaService.restaurar(p.id, vendedor.id);
        expect(volta.ativo).toBe(false);
        expect((await ProdutoVendaService.listMine(vendedor.id)).some((x: any) => x.id === p.id)).toBe(true);
        expect((await ProdutoVendaService.listExcluidos(vendedor.id)).some((x: any) => x.id === p.id)).toBe(false);
        await expect(ProdutoVendaService.restaurar(p.id, vendedor.id)).rejects.toThrow(/não está excluído/);
        expect(na!.motivo_lixeira).toBe('excluido');
        // Histórico do anúncio registra os dois passos.
        const hist = await ProdutoVendaService.historico(vendedor.id, p.id, null);
        const tipos = hist.map((e: any) => e.tipo);
        expect(tipos).toContain('excluido');
        expect(tipos).toContain('restaurado');
    });
});

describe('Provenance link (atividade)', () => {
    it('links a plantio on create and promotes it to public', async () => {
        const plantio: any = await AtividadeService.create(vendedor.id, {
            tipo: 'producao', data: '2026-01-10',
        });
        await comFoto(plantio, vendedor.id);
        const p = await novoProduto({ atividade_ids: [plantio.id] } as any);
        expect((p as any).atividade_ids).toEqual([plantio.id]);
        expect((p as any).atividades?.[0]?.id).toBe(plantio.id);
        expect((p as any).atividades?.[0]?.tipo).toBe('producao');
        // Linking must make the record viewable to buyers (non-owners).
        const after = await prisma.atividade.findUnique({ where: { id: plantio.id }, select: { visibility: true } });
        expect(after?.visibility).toBe('public');
    });

    it('anúncio pessoal não vincula produção de um grupo — mesmo que a pessoa gerencie o grupo (2026-10-26)', async () => {
        const grupo = await GrupoService.create(vendedor.id, { nome: `Grupo Prov ${randomUUID().slice(0, 6)}` });
        try {
            const doGrupo: any = await AtividadeService.create(vendedor.id, { tipo: 'producao', data: '2026-01-12' }, grupo.id);
            await expect(novoProduto({ atividade_ids: [doGrupo.id] } as any)).rejects.toThrow(/fora de grupo/);
            // A pessoal continua passando.
            const pessoal: any = await comFoto(await AtividadeService.create(vendedor.id, { tipo: 'producao', data: '2026-01-13' }), vendedor.id);
            const p = await novoProduto({ atividade_ids: [pessoal.id] } as any);
            expect((p as any).atividade_ids).toEqual([pessoal.id]);
        } finally {
            await prisma.grupo.deleteMany({ where: { id: grupo.id } });
        }
    });

    it('rejects linking an atividade the seller does not manage', async () => {
        const outro = await createUserWithPassword({ email: `outro-${randomUUID()}@example.com`, senha: 'Senha123!' });
        try {
            const alheio: any = await AtividadeService.create(outro.id, { tipo: 'producao' });
            await expect(novoProduto({ atividade_ids: [alheio.id] } as any)).rejects.toThrow();
        } finally {
            await prisma.usuario.deleteMany({ where: { id: outro.id } });
        }
    });

    it('update links and then unlinks a colheita (legacy single `atividade_id` still accepted)', async () => {
        const colheita: any = await comFoto(await AtividadeService.create(vendedor.id, { tipo: 'producao' }), vendedor.id);
        const p = await novoProduto();
        await ProdutoVendaService.update(p.id, vendedor.id, { atividade_id: colheita.id } as any);
        let r: any = await ProdutoVendaService.getById(p.id);
        expect(r.atividade_ids).toEqual([colheita.id]);
        expect(r.atividades?.[0]?.rotulo).toBe('Produção');
        await ProdutoVendaService.update(p.id, vendedor.id, { atividade_id: null } as any);
        r = await ProdutoVendaService.getById(p.id);
        expect(r.atividade_ids).toEqual([]);
        expect(r.atividades).toEqual([]);
    });

    it('links more than one atividade (plantio + colheita + fabricação), diffs on update and logs each change', async () => {
        const plantio: any = await comFoto(await AtividadeService.create(vendedor.id, { tipo: 'producao', data: '2026-02-01' }), vendedor.id);
        const colheita: any = await comFoto(await AtividadeService.create(vendedor.id, { tipo: 'producao' }), vendedor.id);
        const fab: any = await comFoto(await AtividadeService.create(vendedor.id, { tipo: 'producao', subtipo: 'farinha' }), vendedor.id);
        const p: any = await novoProduto({ atividade_ids: [plantio.id, colheita.id] } as any);
        expect(p.atividade_ids).toEqual([plantio.id, colheita.id]);
        expect(p.atividades.map((a: any) => a.tipo)).toEqual(['producao', 'producao']);
        // Both promoted to public.
        const vis = await prisma.atividade.findMany({ where: { id: { in: [plantio.id, colheita.id] } }, select: { visibility: true } });
        expect(vis.every((v) => v.visibility === 'public')).toBe(true);
        // Rows carry who linked.
        const rows = await prisma.produtoVendaAtividade.findMany({ where: { produto_id: p.id } });
        expect(rows).toHaveLength(2);
        expect(rows.every((r) => r.vinculado_por === vendedor.id)).toBe(true);

        // Replace the set: drop plantio, keep colheita, add fabricação.
        await ProdutoVendaService.update(p.id, vendedor.id, { atividade_ids: [colheita.id, fab.id] } as any);
        const r: any = await ProdutoVendaService.getById(p.id);
        expect(new Set(r.atividade_ids)).toEqual(new Set([colheita.id, fab.id]));
        expect((await prisma.atividade.findUnique({ where: { id: fab.id }, select: { visibility: true } }))?.visibility).toBe('public');
        // Same set again → nothing happens.
        await ProdutoVendaService.update(p.id, vendedor.id, { atividade_ids: [fab.id, colheita.id] } as any);
        expect(await prisma.produtoVendaAtividade.count({ where: { produto_id: p.id } })).toBe(2);
        // Duplicates in the body collapse.
        await ProdutoVendaService.update(p.id, vendedor.id, { atividade_ids: [fab.id, fab.id, colheita.id] } as any);
        expect(await prisma.produtoVendaAtividade.count({ where: { produto_id: p.id } })).toBe(2);

        const hist = await ProdutoVendaService.historico(vendedor.id, p.id, null);
        const vinc = hist.filter((e) => e.tipo === 'producao_vinculada').map((e) => e.detalhe).sort();
        const desv = hist.filter((e) => e.tipo === 'producao_desvinculada').map((e) => e.detalhe);
        // 2 from creation (row stamps) + 1 from the update (fabricação).
        expect(vinc).toEqual(['producao', 'producao', 'producao']);
        expect(desv).toEqual(['producao']);
    });

    it('links a fabricação and exposes lote/taxa', async () => {
        const proc: any = await AtividadeService.create(vendedor.id, {
            tipo: 'producao', subtipo: 'fermentacao', taxa_germinacao: 95, lote: 'L1',
        });
        await comFoto(proc, vendedor.id);
        const p: any = await novoProduto({ atividade_ids: [proc.id] } as any);
        expect(p.atividades?.[0]?.rotulo).toBe('Produção (fermentacao)');
        expect(Number(p.atividades?.[0]?.taxa_germinacao)).toBe(95);
        expect(p.atividades?.[0]?.lote).toBe('L1');
        const after = await prisma.atividade.findUnique({ where: { id: proc.id }, select: { visibility: true } });
        expect(after?.visibility).toBe('public');
    });
});

describe('AtividadeService (fabricação)', () => {
    it('creates a fabricação with subtipo, lote and taxa', async () => {
        const colheita: any = await AtividadeService.create(vendedor.id, { tipo: 'producao' });
        const proc: any = await AtividadeService.create(vendedor.id, {
            tipo: 'producao', subtipo: 'secagem', taxa_germinacao: 88, lote: 'Z-1',
        });
        expect(Number(proc.taxa_germinacao)).toBe(88);
        expect(proc.visibility).toBe('private');
        expect(proc.rotulo).toBe('Produção (secagem)');
    });

    it('rejects an out-of-range germination rate and an unknown tipo', async () => {
        await expect(AtividadeService.create(vendedor.id, {
            tipo: 'producao', taxa_germinacao: 150,
        })).rejects.toThrow();
        await expect(AtividadeService.create(vendedor.id, { tipo: 'outro' as any })).rejects.toThrow();
    });

    it('soft-deletes a fabricação (drops it from listMine) and patches fields', async () => {
        const proc: any = await AtividadeService.create(vendedor.id, { tipo: 'producao', subtipo: 'tratamento' });
        const patched: any = await AtividadeService.update(proc.id, vendedor.id, { lote: 'B2', quantidade: '3.5' });
        expect(patched.lote).toBe('B2');
        expect(Number(patched.quantidade)).toBe(3.5);
        await AtividadeService.remove(proc.id, vendedor.id);
        const list = await AtividadeService.listMine(vendedor.id, null);
        expect(list.some((x: any) => x.id === proc.id)).toBe(false);
        await AtividadeService.restore(proc.id, vendedor.id);
        expect((await AtividadeService.listMine(vendedor.id, null)).some((x: any) => x.id === proc.id)).toBe(true);
    });
});

describe('CompraService + PIX', () => {
    it('creates an order with a PIX charge and shows it to buyer and seller', async () => {
        const p = await novoProduto();
        const compra = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 2, endereco_id: enderecoComprador.id });

        expect(compra.total).toBe(21);
        expect(compra.status).toBe('pending');
        // BR Code estático (padrão Bacen) apontando para a chave do vendedor.
        expect(compra.pix?.copia_cola).toContain('br.gov.bcb.pix');
        expect(compra.pix?.copia_cola).toContain('vend@pix.test');
        expect(compra.pix?.qr_code_base64).toMatch(/^data:image\/png;base64,/);

        expect((await CompraService.listMine(comprador.id)).some((c) => c.id === compra.id)).toBe(true);
        // 2026-10-26: sem comprovante o pedido ainda é carrinho do comprador —
        // não aparece em Vendas feitas; o vendedor ainda o lê pelo id (deep link).
        expect((await CompraService.listSales(vendedor.id)).some((c) => c.id === compra.id)).toBe(false);
        expect((await CompraService.getById(compra.id, vendedor.id)).id).toBe(compra.id);
    });

    it('forbids buying your own product', async () => {
        const p = await novoProduto();
        await expect(CompraService.create(vendedor.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: enderecoComprador.id })).rejects.toThrow();
    });

    it('a baixa do Pix marca o pedido pago e baixa o estoque (idempotente)', async () => {
        const p = await novoProduto();
        const compra = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 2, endereco_id: enderecoComprador.id });
        const txid = compra.pix!.txid!;

        expect(await pagarPix(txid)).toBe(true);

        const paid = await CompraService.getById(compra.id, comprador.id);
        expect(paid.status).toBe('pago');
        expect(paid.pix?.status).toBe('paid');
        expect((await ProdutoVendaService.getById(p.id)).quantidade_disponivel_total).toBe(3);

        // Segunda baixa é no-op.
        expect(await pagarPix(txid)).toBe(false);
    });

    it('runs the seller workflow and allows cancelling an unpaid order', async () => {
        const p = await novoProduto();
        const compra = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: enderecoComprador.id });

        // As etapas da vendedora só começam depois do pagamento (ALT-4).
        await expect(CompraService.marcarSeparado(compra.id, vendedor.id)).rejects.toThrow(/não se aplica/i);
        await expect(CompraService.marcarEntregue(compra.id, vendedor.id)).rejects.toThrow(/não se aplica/i);
        await pagarPix(compra.pix!.txid!);

        expect((await CompraService.marcarSeparado(compra.id, vendedor.id)).status).toBe('separado');
        expect((await CompraService.marcarConferido(compra.id, vendedor.id)).status).toBe('conferido');
        expect((await CompraService.marcarEntregue(compra.id, vendedor.id)).status).toBe('entregue');

        const outra = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: enderecoComprador.id });
        expect((await CompraService.cancelar(outra.id, comprador.id)).status).toBe('cancelado');
    });

    it('records a status event for every transition and supports undo (reverter)', async () => {
        const p = await novoProduto();
        const compra = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: enderecoComprador.id });
        await pagarPix(compra.pix!.txid!);
        await CompraService.marcarSeparado(compra.id, vendedor.id);
        expect((await CompraService.marcarConferido(compra.id, vendedor.id)).status).toBe('conferido');

        // Undo the last step → back to separado, recorded rather than erased.
        expect((await CompraService.reverterStatus(compra.id, vendedor.id)).status).toBe('separado');
        await CompraService.marcarConferido(compra.id, vendedor.id);
        expect((await CompraService.marcarEntregue(compra.id, vendedor.id)).status).toBe('entregue');
        // 'entregue' starts the payout clock — it is never undone.
        await expect(CompraService.reverterStatus(compra.id, vendedor.id)).rejects.toThrow(/entrega não pode ser desfeita/i);

        const eventos = await prisma.compraStatusEvento.findMany({
            where: { compra_id: compra.id },
            orderBy: { criado_em: 'asc' },
            select: { acao: true, de_status: true, para_status: true, ator_id: true },
        });
        expect(eventos.map((e) => e.acao)).toEqual(['criar', 'pagar', 'separar', 'conferir', 'reverter', 'conferir', 'entregar']);
        expect(eventos[4]).toMatchObject({
            acao: 'reverter', de_status: 'conferido', para_status: 'separado', ator_id: vendedor.id,
        });
        // Baixa sem ator (sistema) — o evento de pagamento fica sem ator.
        expect(eventos.find((e) => e.acao === 'pagar')?.ator_id).toBeNull();

        // getById exposes the same ordered timeline to buyer/seller clients.
        const payload: any = await CompraService.getById(compra.id, vendedor.id);
        expect(payload.eventos.map((e: any) => e.acao)).toEqual(['criar', 'pagar', 'separar', 'conferir', 'reverter', 'conferir', 'entregar']);
    });

    // ── SKIP LOCKED concurrency ─────────────────────────────────────────────
    // Two buyers race for the LAST available pack of the same variant. With
    // SELECT…FOR UPDATE SKIP LOCKED inside the claim, exactly one wins; the
    // other gets ConflictError. Without SKIP LOCKED (the old read+check+
    // decrement pattern), both used to succeed and stock went negative.
    it('SKIP LOCKED: concurrent buyers racing for the last pack — exactly one wins', async () => {
        const comprador2 = await createUserWithPassword({
            email: `cmp2-${randomUUID()}@example.com`, senha: 'Senha123!',
        });
        // Cada comprador com o SEU endereço: o checkout recusa endereço alheio
        // antes mesmo de disputar o estoque, e a corrida nunca aconteceria.
        const endereco2 = await enderecoNoMunicipioPadrao(comprador2.id);
        try {
            // Single available pack.
            const p = await novoProduto({ quantidade_disponivel: 1 });
            const settled = await Promise.allSettled([
                CompraService.create(comprador.id,  { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: enderecoComprador.id }),
                CompraService.create(comprador2.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: endereco2.id }),
            ]);
            const ok = settled.filter((s) => s.status === 'fulfilled');
            const fail = settled.filter((s) => s.status === 'rejected');
            expect(ok.length).toBe(1);
            expect(fail.length).toBe(1);
            expect(String((fail[0] as PromiseRejectedResult).reason))
                .toMatch(/indisponível/i);

            // Listing-level disponivel must be exactly 0 — never -1.
            const refresh: any = await ProdutoVendaService.getById(p.id);
            expect(refresh.quantidade_disponivel_total).toBe(0);
        } finally {
            await prisma.compra.deleteMany({ where: { OR: [{ usuario_comprador_id: comprador2.id }, { usuario_vendedor_id: comprador2.id }] } });
            await prisma.usuario.deleteMany({ where: { id: comprador2.id } });
        }
    });

    // expirarPedidosNaoPagos cancels the unpaid ORDER (not just its units) once
    // the charge is past its expiry + tolerance; the stock comes back through
    // the cancellation. We move the clock instead of waiting.
    it('expirarPedidosNaoPagos cancels an unpaid order past the deadline and frees its stock', async () => {
        const p = await novoProduto({ quantidade_disponivel: 1 });
        // First buyer reserves but never pays; stock is 0 immediately after.
        const compra: any = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: enderecoComprador.id });
        const beforeRefresh: any = await ProdutoVendaService.getById(p.id);
        expect(beforeRefresh.quantidade_disponivel_total).toBe(0);

        // Still inside the deadline: nothing happens.
        const cedo = await CompraService.expirarPedidosNaoPagos();
        expect(cedo.expirados).toBe(0);

        // D157: 24 h para pagar + 1 h de folga. Com 24 h e meia ainda não cai;
        // com 25 h e meia, cai.
        expect((await CompraService.expirarPedidosNaoPagos(new Date(Date.now() + 24.5 * 60 * 60 * 1000))).expirados).toBe(0);
        const muitoDepois = new Date(Date.now() + 25.5 * 60 * 60 * 1000);
        const { expirados } = await CompraService.expirarPedidosNaoPagos(muitoDepois);
        expect(expirados).toBeGreaterThanOrEqual(1);

        const row = await prisma.compra.findUnique({ where: { id: compra.id }, select: { status: true } });
        expect(row?.status).toBe('cancelado');
        const afterRefresh: any = await ProdutoVendaService.getById(p.id);
        expect(afterRefresh.quantidade_disponivel_total).toBe(1);
    });

    // MED-6: pedir não custa nada e reserva estoque na hora — sem teto, uma
    // conta só segurava a banca inteira sem pagar.
    it('caps the unpaid orders one account can hold; paying or cancelling frees a slot', async () => {
        const p = await novoProduto({ quantidade_disponivel: 10 });
        const pedir = () => CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: enderecoComprador.id });
        const antes = process.env.MARKETPLACE_MAX_PEDIDOS_PENDENTES;
        process.env.MARKETPLACE_MAX_PEDIDOS_PENDENTES = '2';
        try {
            const a = await pedir();
            const b = await pedir();
            await expect(pedir()).rejects.toThrow(/aguardando pagamento/i);
            // The refused order reserved nothing.
            expect((await ProdutoVendaService.getById(p.id)).quantidade_disponivel_total).toBe(8);
            // Same limit on the cart checkout (outro anúncio: as mesmas linhas
            // de uma reserva aberta seriam reaproveitadas, D55, não recusadas).
            const p2 = await novoProduto({ quantidade_disponivel: 3 });
            await expect(
                CompraService.createFromCart(comprador.id, [{ produto_unidade_tipo_id: p2.default_tipo_id, quantidade: 1 }], enderecoComprador.id),
            ).rejects.toThrow(/aguardando pagamento/i);

            // Paying one frees a slot…
            await pagarPix(a.pix!.txid!);
            const c = await pedir();
            await expect(pedir()).rejects.toThrow(/aguardando pagamento/i);
            // …and so does cancelling.
            await CompraService.cancelar(b.id, comprador.id);
            expect((await pedir()).status).toBe('pending');
            expect(c.status).toBe('pending');

            // ≤ 0 turns the limit off.
            process.env.MARKETPLACE_MAX_PEDIDOS_PENDENTES = '0';
            expect((await pedir()).status).toBe('pending');
        } finally {
            if (antes === undefined) delete process.env.MARKETPLACE_MAX_PEDIDOS_PENDENTES;
            else process.env.MARKETPLACE_MAX_PEDIDOS_PENDENTES = antes;
        }
    });

    it('refuses an absurd quantity on a single line (order and cart)', async () => {
        const p = await novoProduto();
        await expect(
            CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 10000, endereco_id: enderecoComprador.id }),
        ).rejects.toThrow(/quantidade inválida/i);
        // Cart lines for the same variant are summed before the check.
        await expect(
            CompraService.createFromCart(comprador.id, [
                { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 9999 },
                { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1 },
            ], enderecoComprador.id),
        ).rejects.toThrow(/quantidade inválida/i);
        expect((await ProdutoVendaService.getById(p.id)).quantidade_disponivel_total).toBe(5);
    });
});

// ── Duas requisições no mesmo instante ───────────────────────────────────────
// Cada teste dispara as duas chamadas JUNTAS (Promise.allSettled) contra o
// banco de teste de verdade e confere que só uma teve efeito. O que protege é
// a condição dentro do próprio UPDATE (updateMany + contagem de linhas), não a
// leitura feita antes: duas leituras simultâneas veem o mesmo estado.
describe('Concorrência — duas requisições simultâneas no mesmo pedido', () => {
    const eventos = (compraId: string, acao: string) =>
        prisma.compraStatusEvento.count({ where: { compra_id: compraId, acao } });
    const novoPedido = (p: any, quantidade = 1) =>
        CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade, endereco_id: enderecoComprador.id });

    it('quando a baixa do Pix chega duas vezes juntas, então o pedido é pago uma vez só', async () => {
        const p = await novoProduto({ quantidade_disponivel: 3 });
        const compra = await novoPedido(p, 2);
        const r = await Promise.all([pagarPix(compra.pix!.txid), pagarPix(compra.pix!.txid)]);

        expect(r.filter(Boolean).length).toBe(1);
        expect(await eventos(compra.id, 'pagar')).toBe(1);
        const pag = await prisma.pagamentoPix.findUnique({ where: { compra_id: compra.id }, select: { webhook_count: true, pix_status: true } });
        expect(pag?.pix_status).toBe('paid');
        expect(pag?.webhook_count).toBe(1);
    });

    it('quando o comprador cancela no mesmo instante em que o vendedor confirma o Pix, então pedido, pagamento e estoque terminam de acordo', async () => {
        // Repetido algumas vezes: quem vence a corrida varia, e as duas ordens
        // precisam terminar coerentes.
        for (let i = 0; i < 6; i++) {
            const p = await novoProduto({ quantidade_disponivel: 2 });
            const compra = await novoPedido(p, 2);
            await Promise.allSettled([
                CompraService.cancelar(compra.id, comprador.id),
                CompraService.confirmarPagamento(compra.id, vendedor.id),
            ]);
            const c = await prisma.compra.findUnique({ where: { id: compra.id }, select: { status: true, pagamento: { select: { pix_status: true } } } });
            const unidades = await prisma.produtoUnidade.groupBy({ by: ['status'], where: { produto_unidade_tipo_id: p.default_tipo_id }, _count: true });
            const qtd = (st: string) => unidades.find((u) => u.status === st)?._count ?? 0;

            expect(['pago', 'cancelado']).toContain(c?.status);
            if (c?.status === 'pago') {
                // Pago: Pix confirmado e as duas unidades vendidas (nenhuma voltou à prateleira).
                expect(c.pagamento?.pix_status).toBe('paid');
                expect(qtd('vendido')).toBe(2);
                expect(qtd('disponivel')).toBe(0);
                expect(await eventos(compra.id, 'cancelar')).toBe(0);
            } else {
                // Cancelado: Pix NÃO confirmado e as duas unidades de volta.
                expect(c?.pagamento?.pix_status).not.toBe('paid');
                expect(qtd('disponivel')).toBe(2);
                expect(qtd('vendido')).toBe(0);
                expect(await eventos(compra.id, 'pagar')).toBe(0);
            }
        }
    });

    it('quando "marcar entregue" é tocado duas vezes juntas, então a entrega é registrada uma vez só e a liberação do repasse fica gravada', async () => {
        const p = await novoProduto();
        const compra = await compraPaga(p);
        const r = await Promise.allSettled([
            CompraService.marcarEntregue(compra.id, vendedor.id),
            CompraService.marcarEntregue(compra.id, vendedor.id),
        ]);

        expect(r.filter((x) => x.status === 'fulfilled').length).toBe(1);
        expect(await eventos(compra.id, 'entregar')).toBe(1);
        const c = await prisma.compra.findUnique({ where: { id: compra.id }, select: { status: true, liberacao_prevista: true } });
        expect(c?.status).toBe('entregue');
        expect(c?.liberacao_prevista).not.toBeNull();
    });

    it('quando o pedido é cancelado duas vezes juntas, então há um só cancelamento e o estoque volta uma vez', async () => {
        const p = await novoProduto({ quantidade_disponivel: 1 });
        const compra = await novoPedido(p);
        const r = await Promise.allSettled([
            CompraService.cancelar(compra.id, comprador.id),
            CompraService.cancelar(compra.id, vendedor.id),
        ]);

        expect(r.filter((x) => x.status === 'fulfilled').length).toBe(1);
        expect(await eventos(compra.id, 'cancelar')).toBe(1);
        expect((await ProdutoVendaService.getById(p.id) as any).quantidade_disponivel_total).toBe(1);
    });

    it('quando o vendedor salva o mesmo estoque duas vezes juntas, então o estoque não dobra', async () => {
        const p = await novoProduto({ quantidade_disponivel: 2 });
        const salvar = () => ProdutoVendaService.update(p.id, vendedor.id, { unidades_tipo_patch: [{ id: p.default_tipo_id, quantidade_disponivel: 6 }] } as any);
        await Promise.all([salvar(), salvar()]);

        expect(await prisma.produtoUnidade.count({ where: { produto_unidade_tipo_id: p.default_tipo_id, status: 'disponivel' } })).toBe(6);
    });

    it('quando "Finalizar com Pix" é tocado duas vezes juntas, então nasce um pedido só, com um Pix só', async () => {
        const p = await novoProduto({ quantidade_disponivel: 5 });
        const finalizar = () => CompraService.createFromCart(comprador.id, [{ produto_unidade_tipo_id: p.default_tipo_id, quantidade: 2 }], enderecoComprador.id);
        const [a, b] = await Promise.all([finalizar(), finalizar()]);

        // As duas respostas trazem o MESMO pedido (o segundo reaproveita a reserva do primeiro).
        expect(a.map((c) => c.id)).toEqual(b.map((c) => c.id));
        expect(await prisma.compra.count({ where: { usuario_comprador_id: comprador.id, status: 'pending' } })).toBe(1);
        // Só as 2 unidades do pedido ficaram reservadas, não 4.
        expect(await prisma.produtoUnidade.count({ where: { produto_unidade_tipo_id: p.default_tipo_id, status: 'reservado' } })).toBe(2);
    });

    it('quando vários checkouts da mesma pessoa chegam juntos, então o teto de pedidos pendentes não é ultrapassado', async () => {
        const antes = process.env.MARKETPLACE_MAX_PEDIDOS_PENDENTES;
        process.env.MARKETPLACE_MAX_PEDIDOS_PENDENTES = '2';
        try {
            const produtos = await Promise.all([1, 2, 3, 4].map(() => novoProduto({ quantidade_disponivel: 1 })));
            await Promise.allSettled(produtos.map((p) => novoPedido(p)));
            expect(await prisma.compra.count({ where: { usuario_comprador_id: comprador.id, status: 'pending' } })).toBeLessThanOrEqual(2);
        } finally {
            if (antes === undefined) delete process.env.MARKETPLACE_MAX_PEDIDOS_PENDENTES; else process.env.MARKETPLACE_MAX_PEDIDOS_PENDENTES = antes;
        }
    });

    it('quando o vendedor zera o estoque no instante em que alguém compra, então a unidade do pedido não é apagada', async () => {
        for (let i = 0; i < 6; i++) {
            const p = await novoProduto({ quantidade_disponivel: 1 });
            const r = await Promise.allSettled([
                novoPedido(p),
                ProdutoVendaService.update(p.id, vendedor.id, { unidades_tipo_patch: [{ id: p.default_tipo_id, quantidade_disponivel: 0 }] } as any),
            ]);
            if (r[0].status === 'fulfilled') {
                // O pedido existe: a unidade dele continua existindo, reservada.
                const item = await prisma.compraProduto.findFirst({ where: { compra_id: r[0].value.id }, select: { id: true } });
                expect(await prisma.produtoUnidade.count({ where: { compra_produto_id: item!.id, status: 'reservado' } })).toBe(1);
            }
            // Em qualquer ordem, não sobra unidade à venda.
            expect(await prisma.produtoUnidade.count({ where: { produto_unidade_tipo_id: p.default_tipo_id, status: 'disponivel' } })).toBe(0);
        }
    });
});

// ── Entrega não realizada ────────────────────────────────────────────────────
// Quem foi entregar não conseguiu: fica registrado o motivo, o pedido continua
// aguardando entrega e quem comprou é avisado.
describe('Entrega não realizada (tentativa com motivo)', () => {
    const tentativas = (compraId: string) => prisma.compraStatusEvento.findMany({ where: { compra_id: compraId, acao: 'tentativa_entrega' }, orderBy: { criado_em: 'asc' } });

    it('quando quem entrega registra que não conseguiu, então o motivo entra na história, o pedido continua aguardando e quem comprou é avisado', async () => {
        const p = await novoProduto();
        const compra = await compraPaga(p);
        const r = await CompraService.registrarEntregaNaoRealizada(compra.id, vendedor.id, 'ausente', 'Toquei a campainha duas vezes');
        expect(r.registrado).toBe(true);

        const evs = await tentativas(compra.id);
        expect(evs).toHaveLength(1);
        expect(evs[0]!.nota).toBe('Ninguém para receber — Toquei a campainha duas vezes');
        expect(evs[0]!.ator_id).toBe(vendedor.id);
        // O status não muda: continua pago, aguardando entrega.
        expect([evs[0]!.de_status, evs[0]!.para_status]).toEqual(['pago', 'pago']);
        expect((await prisma.compra.findUnique({ where: { id: compra.id }, select: { status: true } }))?.status).toBe('pago');

        // Quem comprou recebe o aviso com o motivo.
        const avisos = await NotificacaoService.list(comprador.id, {});
        const aviso = avisos.find((n: any) => n.tipo === 'pedido_entrega_falhou' && n.ref_id === compra.id) as any;
        expect(aviso).toBeDefined();
        expect(aviso.corpo).toMatch(/ninguém para receber/i);
        expect(aviso.corpo).toContain('Toquei a campainha duas vezes');

        // A fila de entregas mostra a tentativa; a história do pedido também.
        const fila = await CompraService.listEntregas(vendedor.id);
        const naFila = fila.find((e) => e.id === compra.id)!;
        expect(naFila.tentativas).toHaveLength(1);
        expect(naFila.tentativas[0]!.motivo).toContain('Ninguém para receber');
        const pedido: any = await CompraService.getById(compra.id, comprador.id);
        expect(pedido.eventos.some((e: any) => e.acao === 'tentativa_entrega')).toBe(true);
        // A anotação não rouba a data nem o autor da etapa "pago".
        const pagoEm = (await prisma.compraStatusEvento.findFirst({ where: { compra_id: compra.id, acao: 'pagar' } }))!.criado_em;
        expect(new Date(pedido.workflow.pago.at).getTime()).toBe(pagoEm.getTime());

        // Depois da tentativa, a entrega de verdade continua possível.
        expect((await CompraService.marcarEntregue(compra.id, vendedor.id)).status).toBe('entregue');
    });

    it('quando há várias tentativas, então cada uma fica na história, a mais recente primeiro na fila', async () => {
        const p = await novoProduto();
        const compra = await compraPaga(p);
        await CompraService.registrarEntregaNaoRealizada(compra.id, vendedor.id, 'ausente');
        await CompraService.registrarEntregaNaoRealizada(compra.id, vendedor.id, 'remarcar', 'Pediu sábado de manhã');
        expect(await tentativas(compra.id)).toHaveLength(2);
        const naFila = (await CompraService.listEntregas(vendedor.id)).find((e) => e.id === compra.id)!;
        expect(naFila.tentativas[0]!.motivo).toBe('Quem comprou pediu para remarcar — Pediu sábado de manhã');
    });

    it('quando o mesmo registro é tocado duas vezes juntas, então grava uma tentativa só e avisa uma vez', async () => {
        const p = await novoProduto();
        const compra = await compraPaga(p);
        await Promise.all([
            CompraService.registrarEntregaNaoRealizada(compra.id, vendedor.id, 'endereco_nao_encontrado'),
            CompraService.registrarEntregaNaoRealizada(compra.id, vendedor.id, 'endereco_nao_encontrado'),
        ]);
        expect(await tentativas(compra.id)).toHaveLength(1);
        const avisos = (await NotificacaoService.list(comprador.id, {})).filter((n: any) => n.tipo === 'pedido_entrega_falhou' && n.ref_id === compra.id);
        expect(avisos).toHaveLength(1);
    });

    // 2026-11-19: com um motivo só (Correios) e sem detalhe, a segunda tentativa
    // tem o mesmo texto da primeira; a janela de 1 minuto a engolia.
    it('quando a mesma pessoa tenta de novo com o mesmo motivo, então cada tentativa é registrada', async () => {
        const p = await novoProduto();
        const compra = await compraPaga(p);
        for (let i = 0; i < 3; i++) {
            const r = await CompraService.registrarEntregaNaoRealizada(compra.id, vendedor.id, 'nao_postado');
            expect(r.registrado).toBe(true);
            // Passa o tempo do "mesmo toque": empurra as tentativas para trás.
            await prisma.compraStatusEvento.updateMany({
                where: { compra_id: compra.id, acao: 'tentativa_entrega' },
                data: { criado_em: new Date(Date.now() - (3 - i) * 10_000) },
            });
        }
        expect(await tentativas(compra.id)).toHaveLength(3);
        const naFila = (await CompraService.listEntregas(vendedor.id)).find((e) => e.id === compra.id)!;
        expect(naFila.tentativas).toHaveLength(3);
    });

    it('recusas: "outro" sem explicação, motivo desconhecido, quem comprou, e pedido que não aguarda entrega', async () => {
        const p = await novoProduto();
        const compra = await compraPaga(p);
        await expect(CompraService.registrarEntregaNaoRealizada(compra.id, vendedor.id, 'outro')).rejects.toThrow(/Conte o que aconteceu/);
        await expect(CompraService.registrarEntregaNaoRealizada(compra.id, vendedor.id, 'qualquer' as any)).rejects.toThrow(/Motivo inválido/);
        // Quem comprou não registra tentativa de entrega.
        await expect(CompraService.registrarEntregaNaoRealizada(compra.id, comprador.id, 'ausente')).rejects.toThrow();
        // Pedido ainda não pago: não há entrega a tentar.
        const naoPago = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: enderecoComprador.id });
        await expect(CompraService.registrarEntregaNaoRealizada(naoPago.id, vendedor.id, 'ausente')).rejects.toThrow(/não está aguardando entrega/);
        // Pedido já entregue: também não.
        await CompraService.marcarEntregue(compra.id, vendedor.id);
        await expect(CompraService.registrarEntregaNaoRealizada(compra.id, vendedor.id, 'ausente')).rejects.toThrow(/não está aguardando entrega/);
        expect(await tentativas(compra.id)).toHaveLength(0);
    });

    it('rota: POST /entrega-nao-realizada valida o motivo e registra', async () => {
        const p = await novoProduto();
        const compra = await compraPaga(p);
        const token = await TestSetup.createTestSession(vendedor.id);
        const device = JSON.stringify({ user_agent: 'Test Agent', device_type: 'test', screen_resolution: '1920x1080', screen_color_depth: 24, pixel_ratio: 1 });
        const post = (body: object) => request(app).post(`/auth/compras/${compra.id}/entrega-nao-realizada`)
            .set('Authorization', `Bearer ${token}`).set('x-device-info', device).send(body);
        expect((await post({})).status).toBe(400);
        expect((await post({ motivo: 'inventado' })).status).toBe(400);
        expect((await post({ motivo: 'ausente', nota: 'x'.repeat(501) })).status).toBe(400);
        const ok = await post({ motivo: 'recusou', nota: 'Disse que não pediu' });
        expect(ok.status).toBe(200);
        expect(ok.body.registrado).toBe(true);
        expect((await tentativas(compra.id))[0]!.nota).toBe('A pessoa recusou o pedido — Disse que não pediu');
    });
});

// ── Listas de pedidos por período ────────────────────────────────────────────
// A tela pede só o período escolhido; o que ainda está em andamento vem
// sempre, e o pedido que um aviso mandou abrir também.
describe('Compras feitas e Vendas feitas por período', () => {
    const haDias = (n: number) => new Date(Date.now() - n * 24 * 3600_000);
    const envelhecer = (id: string, dias: number) => prisma.compra.update({ where: { id }, data: { timestamp: haDias(dias) } });

    it('quando a lista é pedida por período, então vêm os pedidos do período, os em andamento de qualquer data e o que foi pedido pelo id', async () => {
        const p = await novoProduto({ quantidade_disponivel: 10 });
        const recente = await compraPaga(p);                       // em andamento, de hoje
        const antigoEmAndamento = await compraPaga(p);             // pago e não entregue, de 40 dias atrás
        const antigoEntregue = await compraPaga(p);                // encerrado, de 40 dias atrás
        const antigoCancelado = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: enderecoComprador.id });
        await CompraService.marcarEntregue(antigoEntregue.id, vendedor.id);
        await CompraService.cancelar(antigoCancelado.id, comprador.id);
        await Promise.all([antigoEmAndamento, antigoEntregue, antigoCancelado].map((c) => envelhecer(c.id, 40)));

        const semana = await CompraService.listMineRecorte(comprador.id, null, haDias(7));
        const ids = semana.itens.map((c) => c.id);
        expect(ids).toContain(recente.id);
        expect(ids).toContain(antigoEmAndamento.id);
        expect(ids).not.toContain(antigoEntregue.id);
        expect(ids).not.toContain(antigoCancelado.id);
        expect(semana.mais_antigos).toBe(2);
        // A nota do produto não depende do período: a compra entregue há 40 dias conta.
        expect(semana.produtos_comprados).toContain(p.id);

        // O pedido que um aviso mandou abrir vem mesmo encerrado e fora do período.
        const comAviso = await CompraService.listMineRecorte(comprador.id, null, haDias(7), antigoEntregue.id);
        expect(comAviso.itens.map((c) => c.id)).toContain(antigoEntregue.id);
        expect(comAviso.mais_antigos).toBe(1);

        // Período largo = a mesma coisa que a lista inteira.
        const tudo = await CompraService.listMine(comprador.id);
        const largo = await CompraService.listMineRecorte(comprador.id, null, haDias(400));
        expect(largo.itens.map((c) => c.id).sort()).toEqual(tudo.map((c) => c.id).sort());
        expect(largo.mais_antigos).toBe(0);

        // Lado de quem vende: mesma regra, e a data da primeira venda de todas.
        const vendasSemana = await CompraService.listSales(vendedor.id, null, { desde: haDias(7) });
        const idsV = vendasSemana.itens.map((c) => c.id);
        expect(idsV).toContain(recente.id);
        expect(idsV).toContain(antigoEmAndamento.id);
        expect(idsV).not.toContain(antigoEntregue.id);
        expect(vendasSemana.mais_antigos).toBeGreaterThanOrEqual(1);
        expect(vendasSemana.primeira_em!.getTime()).toBeLessThan(haDias(39).getTime());
        const todasAsVendas = await CompraService.listSales(vendedor.id);
        const vendasLargo = await CompraService.listSales(vendedor.id, null, { desde: haDias(400) });
        expect(vendasLargo.itens.map((c) => c.id).sort()).toEqual(todasAsVendas.map((c) => c.id).sort());
    });

    it('quando um pedido cancelado é a única compra de um produto, então ele não libera a nota', async () => {
        const p = await novoProduto({ quantidade_disponivel: 2 });
        const c = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: enderecoComprador.id });
        await CompraService.cancelar(c.id, comprador.id);
        const r = await CompraService.listMineRecorte(comprador.id, null, haDias(7));
        expect(r.produtos_comprados).not.toContain(p.id);
    });
});

describe('AvaliacaoService', () => {
    it('records a rating (one per user) and computes the average', async () => {
        const p = await novoProduto();
        // Must buy AND pay before rating — see "Must have bought" gate in service.
        await compraPaga(p);

        const res = await AvaliacaoService.rate(comprador.id, { produto_id: p.id, nota: 5 });
        expect(res.total).toBe(1);
        expect(res.media).toBe(5);

        // Re-rating updates, does not duplicate.
        const res2 = await AvaliacaoService.rate(comprador.id, { produto_id: p.id, nota: 3 });
        expect(res2.total).toBe(1);
        expect(res2.media).toBe(3);
    });

    it('rejects an out-of-range rating', async () => {
        // The nota-range check runs *before* the bought-gate, so this test
        // doesn't need a prior compra — kept that ordering so callers get
        // the most actionable error first.
        const p = await novoProduto();
        await expect(AvaliacaoService.rate(comprador.id, { produto_id: p.id, nota: 9 })).rejects.toThrow();
    });

    it('adds a comment to a review and lists it (Phase 3)', async () => {
        const p = await novoProduto();
        await compraPaga(p);
        const res = await AvaliacaoService.rate(comprador.id, { produto_id: p.id, nota: 5 });
        const avaliacaoId = res.avaliacoes[0].id;

        await AvaliacaoService.comment(vendedor.id, avaliacaoId, 'Obrigado pela compra!');

        const list = await AvaliacaoService.listForProduto(p.id);
        expect(list.avaliacoes[0].comentarios.length).toBe(1);
        expect(list.avaliacoes[0].comentarios[0].comentario).toBe('Obrigado pela compra!');
        expect(list.avaliacoes[0].comentarios[0].autor?.id).toBe(vendedor.id);

        await expect(AvaliacaoService.comment(vendedor.id, avaliacaoId, '   ')).rejects.toThrow();
    });

    it('rejects rating a product the user has never bought ("must have bought" gate)', async () => {
        const p = await novoProduto();
        // No compra — the gate should reject before any avaliacao row is written.
        await expect(
            AvaliacaoService.rate(comprador.id, { produto_id: p.id, nota: 4 }),
        ).rejects.toThrow();
        const after = await AvaliacaoService.listForProduto(p.id);
        expect(after.total).toBe(0);
    });

    it('an order that was placed but never paid does not grant the right to rate', async () => {
        const p = await novoProduto();
        await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: enderecoComprador.id });
        await expect(
            AvaliacaoService.rate(comprador.id, { produto_id: p.id, nota: 4 }),
        ).rejects.toThrow(/comprou/i);
        expect((await AvaliacaoService.listForProduto(p.id)).total).toBe(0);
    });

    it('a cancelled order does not grant the right to rate', async () => {
        const p = await novoProduto();
        const compra = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: enderecoComprador.id });
        await CompraService.cancelar(compra.id, comprador.id);
        await expect(
            AvaliacaoService.rate(comprador.id, { produto_id: p.id, nota: 4 }),
        ).rejects.toThrow();
    });

    it('the seller cannot rate their own product (organic from the bought-gate)', async () => {
        const p = await novoProduto();
        // CompraService refuses self-buys, so the seller can't satisfy the
        // gate even by trying. The error here surfaces as ForbiddenError.
        await expect(
            AvaliacaoService.rate(vendedor.id, { produto_id: p.id, nota: 5 }),
        ).rejects.toThrow();
    });
});

describe('Search filters & pagination (Phase 1)', () => {
    it('filters by price range and sorts by price', async () => {
        const cheap = await novoProduto({ titulo: 'Alface barata', preco: 3 });
        const pricey = await novoProduto({ titulo: 'Mel caro', preco: 50 });

        const faixa = await ProdutoVendaService.search({ precoMin: 1, precoMax: 10 });
        expect(faixa.items.some((x) => x.id === cheap.id)).toBe(true);
        expect(faixa.items.some((x) => x.id === pricey.id)).toBe(false);

        const asc = await ProdutoVendaService.search({ ordenar: 'preco_asc' });
        const iCheap = asc.items.findIndex((x) => x.id === cheap.id);
        const iPricey = asc.items.findIndex((x) => x.id === pricey.id);
        expect(iCheap).toBeGreaterThanOrEqual(0);
        expect(iCheap).toBeLessThan(iPricey);
    });

    it('paginates the results', async () => {
        for (let i = 0; i < 3; i++) await novoProduto({ titulo: `Item ${i}` });
        const page1 = await ProdutoVendaService.search({ page: 1, pageSize: 2 });
        expect(page1.items.length).toBe(2);
        expect(page1.total).toBeGreaterThanOrEqual(3);
        expect(page1.pageSize).toBe(2);
        const page2 = await ProdutoVendaService.search({ page: 2, pageSize: 2 });
        expect(page2.items.length).toBeGreaterThanOrEqual(1);
    });
});

describe('Seller ratings (Phase 2)', () => {
    it('rates a seller (upsert), blocks self-rating, and surfaces on listings', async () => {
        const p = await novoProduto();

        // Só avalia a vendedora quem comprou dela e pagou (MED-15).
        await expect(
            AvaliacaoVendedorService.rate(comprador.id, { vendedorId: vendedor.id, nota: 4 }),
        ).rejects.toThrow(/já comprou/i);
        await compraPaga(p);

        const agg = await AvaliacaoVendedorService.rate(comprador.id, { vendedorId: vendedor.id, nota: 4 });
        expect(agg.total).toBe(1);
        expect(agg.media).toBe(4);

        const agg2 = await AvaliacaoVendedorService.rate(comprador.id, { vendedorId: vendedor.id, nota: 2 });
        expect(agg2.total).toBe(1); // upsert, not a duplicate
        expect(agg2.media).toBe(2);

        await expect(
            AvaliacaoVendedorService.rate(vendedor.id, { vendedorId: vendedor.id, nota: 5 }),
        ).rejects.toThrow();

        const found = (await ProdutoVendaService.search({})).items.find((x) => x.id === p.id);
        expect(found?.vendedor_avaliacao_count).toBe(1);
        expect(found?.vendedor_avaliacao_media).toBe(2);
    });
});

describe('Listing images (Phase 4)', () => {
    async function novaImagem() {
        return prisma.imagem.create({ data: { imagem_url: `http://x/${randomUUID()}.jpg`, uploaded_by: vendedor.id } });
    }

    it('creates with images, links, sets principal, unlinks; non-owner blocked', async () => {
        const img1 = await novaImagem();
        const p = await novoProduto({ imagem_ids: [img1.id] });
        expect(p.imagens.length).toBe(1);
        expect(p.imagens[0].principal).toBe(true);
        expect(p.imagens[0].imagem_url).toContain('http');

        const img2 = await novaImagem();
        const after = await ProdutoVendaService.addImagem(p.id, vendedor.id, img2.id);
        expect(after.imagens.length).toBe(2);

        const segundo = after.imagens.find((i: any) => i.imagem_url === img2.imagem_url)!;
        const afterPrincipal = await ProdutoVendaService.setImagemPrincipal(p.id, vendedor.id, segundo.id);
        expect(afterPrincipal.imagens.find((i: any) => i.id === segundo.id)?.principal).toBe(true);

        const afterRemove = await ProdutoVendaService.removeImagem(p.id, vendedor.id, segundo.id);
        expect(afterRemove.imagens.some((i: any) => i.id === segundo.id)).toBe(false);

        const img3 = await novaImagem();
        await expect(ProdutoVendaService.addImagem(p.id, comprador.id, img3.id)).rejects.toThrow();
    });
});

describe('Multi-item cart (Phase 6)', () => {
    it('groups cart items by seller into one order each', async () => {
        const vendedor2 = await createUserWithPassword({ email: `vend2-${randomUUID()}@example.com`, senha: 'Senha123!' });
        await autorizarSementes(vendedor2.id);
        // Mesmo município do comprador + retirada ligada: sem isso o checkout
        // recusa os itens deste vendedor por falta de método de entrega.
        await enderecoNoMunicipioPadrao(vendedor2.id, '01310-300');
        await prisma.usuario.update({ where: { id: vendedor2.id }, data: { retirada_local: true, pix_key: 'vend2@pix.test', pix_key_type: 'email' } });
        try {
            const pA = await ProdutoVendaService.create(vendedor.id, { titulo: 'Alface', semente_crioula: true, compliance_attested: true, unidades_tipo: [{ unidade: 'kg', quantidade_por_unidade: 1, preco: 10, quantidade_inicial: 5 }] });
            const pB = await ProdutoVendaService.create(vendedor.id, { titulo: 'Beterraba', semente_crioula: true, compliance_attested: true, unidades_tipo: [{ unidade: 'unidade', quantidade_por_unidade: 1, preco: 5, quantidade_inicial: 5 }] });
            const pC = await ProdutoVendaService.create(vendedor2.id, { titulo: 'Cenoura', semente_crioula: true, compliance_attested: true, unidades_tipo: [{ unidade: 'unidade', quantidade_por_unidade: 1, preco: 7, quantidade_inicial: 5 }] });

            const compras = await CompraService.createFromCart(comprador.id, [
                { produto_unidade_tipo_id: pA.variantes[0].id, quantidade: 2 },
                { produto_unidade_tipo_id: pB.variantes[0].id, quantidade: 1 },
                { produto_unidade_tipo_id: pC.variantes[0].id, quantidade: 3 },
            ], enderecoComprador.id);

            expect(compras.length).toBe(2);
            const fromV1 = compras.find((c: any) => c.vendedor?.id === vendedor.id)!;
            const fromV2 = compras.find((c: any) => c.vendedor?.id === vendedor2.id)!;
            expect(fromV1.total).toBe(25); // 10*2 + 5*1
            expect(fromV1.itens.length).toBe(2);
            expect(fromV2.total).toBe(21); // 7*3
            expect(fromV2.itens.length).toBe(1);
            expect(fromV1.pix?.copia_cola).toContain('br.gov.bcb.pix');
        } finally {
            await prisma.compra.deleteMany({ where: { OR: [{ usuario_vendedor_id: vendedor2.id }, { usuario_comprador_id: vendedor2.id }] } });
            await prisma.produtoVenda.deleteMany({ where: { usuario_vendedor_id: vendedor2.id } });
            await prisma.usuario.deleteMany({ where: { id: vendedor2.id } });
        }
    });

    it('merges duplicate lines and rejects buying your own product', async () => {
        const p = await novoProduto({ preco: 10, quantidade_disponivel: 5 });
        const compras = await CompraService.createFromCart(comprador.id, [
            { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1 },
            { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 2 },
        ], enderecoComprador.id);
        expect(compras.length).toBe(1);
        expect(compras[0].itens.length).toBe(1);
        expect(compras[0].itens[0].quantidade).toBe(3);
        expect(compras[0].total).toBe(30);

        const seuEndereco = await enderecoNoMunicipioPadrao(vendedor.id, '01310-400');
        await expect(
            CompraService.createFromCart(
                vendedor.id,
                [{ produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1 }],
                seuEndereco.id,
            ),
        ).rejects.toThrow();
    });

    it('a baixa do Pix tira do carrinho as linhas pagas e deixa o resto', async () => {
        // D55: o pedido ainda é carrinho até o comprovante entrar ou o vendedor
        // dar a baixa — a reserva aberta é reaproveitada, então não há segundo
        // Pix do mesmo pedido. Na baixa, as linhas pagas saem do carrinho.
        const pago = await novoProduto({ preco: 10, quantidade_disponivel: 5 });
        const fica = await novoProduto({ preco: 4, quantidade_disponivel: 5 });
        await CarrinhoService.setItem(comprador.id, pago.default_tipo_id, 2);
        await CarrinhoService.setItem(comprador.id, fica.default_tipo_id, 1);

        const [compra] = await CompraService.createFromCart(comprador.id, [
            { produto_unidade_tipo_id: pago.default_tipo_id, quantidade: 2 },
        ], enderecoComprador.id);
        // Antes da baixa as duas linhas continuam no carrinho.
        expect((await CarrinhoService.get(comprador.id)).map((i) => i.variante.id).sort())
            .toEqual([pago.default_tipo_id, fica.default_tipo_id].sort());

        await pagarPix(compra!.pix!.txid);
        const cart = await CarrinhoService.get(comprador.id);
        expect(cart.map((i) => i.variante.id)).toEqual([fica.default_tipo_id]);
    });

    it('tirar a linha do carrinho antes do comprovante cancela a reserva e devolve o estoque; a venda nunca apareceu para quem vende', async () => {
        const p = await novoProduto({ preco: 10, quantidade_disponivel: 3 });
        await CarrinhoService.setItem(comprador.id, p.default_tipo_id, 2);
        const [compra] = await CompraService.createFromCart(comprador.id, [
            { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 2 },
        ], enderecoComprador.id);
        expect((await CompraService.listSales(vendedor.id)).some((c) => c.id === compra!.id)).toBe(false);
        expect(await prisma.produtoUnidade.count({ where: { produto_unidade_tipo_id: p.default_tipo_id, status: 'reservado' } })).toBe(2);

        await CarrinhoService.removeItem(comprador.id, p.default_tipo_id);
        const c = await prisma.compra.findUniqueOrThrow({ where: { id: compra!.id }, select: { status: true } });
        expect(c.status).toBe('cancelado');
        expect(await prisma.produtoUnidade.count({ where: { produto_unidade_tipo_id: p.default_tipo_id, status: 'reservado' } })).toBe(0);
        expect(await prisma.produtoUnidade.count({ where: { produto_unidade_tipo_id: p.default_tipo_id, status: 'disponivel' } })).toBe(3);
        expect((await CompraService.listMine(comprador.id)).find((x) => x.id === compra!.id)?.status).toBe('cancelado');

        // Com comprovante o pedido vira venda de verdade e tirar do carrinho não mexe nele.
        await CarrinhoService.setItem(comprador.id, p.default_tipo_id, 1);
        const [c2] = await CompraService.createFromCart(comprador.id, [
            { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1 },
        ], enderecoComprador.id);
        await prisma.pagamentoPixComprovante.create({ data: { pagamento_pix_id: (await prisma.pagamentoPix.findUniqueOrThrow({ where: { compra_id: c2!.id } })).id, imagem_id: null, enviado_em: new Date() } as any });
        expect((await CompraService.listSales(vendedor.id)).some((x) => x.id === c2!.id)).toBe(true);
        await CarrinhoService.clear(comprador.id);
        expect((await prisma.compra.findUniqueOrThrow({ where: { id: c2!.id }, select: { status: true } })).status).toBe('pending');
    });
});

describe('CarrinhoService — persistent shopping cart', () => {
    it('setItem upserts a line and get returns hydrated produto info', async () => {
        const p = await novoProduto({ preco: 12, quantidade_disponivel: 10 });
        await CarrinhoService.setItem(comprador.id, p.default_tipo_id, 3);

        const cart = await CarrinhoService.get(comprador.id);
        expect(cart.length).toBe(1);
        expect(cart[0].quantidade).toBe(3);
        expect(cart[0].produto.id).toBe(p.id);
        expect(cart[0].produto.titulo).toBe('Tomate Orgânico');
        expect(cart[0].variante.preco).toBe(12);
        expect(cart[0].produto.vendedor?.id).toBe(vendedor.id);
    });

    it('setItem on an existing line updates the quantity instead of duplicating', async () => {
        const p = await novoProduto({ quantidade_disponivel: 10 });
        await CarrinhoService.setItem(comprador.id, p.default_tipo_id, 2);
        await CarrinhoService.setItem(comprador.id, p.default_tipo_id, 5);

        const cart = await CarrinhoService.get(comprador.id);
        expect(cart.length).toBe(1);
        expect(cart[0].quantidade).toBe(5);
    });

    it('setItem clamps to quantidade_disponivel — you can never put more than stock in the cart', async () => {
        const p = await novoProduto({ quantidade_disponivel: 4 });
        await CarrinhoService.setItem(comprador.id, p.default_tipo_id, 99);

        const cart = await CarrinhoService.get(comprador.id);
        expect(cart[0].quantidade).toBe(4);
    });

    it('setItem with quantidade <= 0 deletes the line (safety net for the DELETE path)', async () => {
        const p = await novoProduto({ quantidade_disponivel: 5 });
        await CarrinhoService.setItem(comprador.id, p.default_tipo_id, 2);
        await CarrinhoService.setItem(comprador.id, p.default_tipo_id, 0);

        expect(await CarrinhoService.get(comprador.id)).toEqual([]);
    });

    it('refuses adding your own produto to the cart (matches CompraService.create)', async () => {
        const p = await novoProduto();
        await expect(CarrinhoService.setItem(vendedor.id, p.default_tipo_id, 1)).rejects.toThrow();
    });

    it('refuses adding a produto that is inactive or out of stock', async () => {
        const sold = await novoProduto({ quantidade_disponivel: 0 });
        await expect(CarrinhoService.setItem(comprador.id, sold.default_tipo_id, 1)).rejects.toThrow();
    });

    it('removeItem drops one line, leaves the rest in place', async () => {
        const pA = await novoProduto({ quantidade_disponivel: 5 });
        const pB = await ProdutoVendaService.create(vendedor.id, { titulo: 'Cenoura', semente_crioula: true, compliance_attested: true, unidades_tipo: [{ unidade: 'unidade', quantidade_por_unidade: 1, preco: 5, quantidade_inicial: 5 }] });
        await CarrinhoService.setItem(comprador.id, pA.variantes[0].id, 1);
        await CarrinhoService.setItem(comprador.id, pB.variantes[0].id, 2);

        await CarrinhoService.removeItem(comprador.id, pA.default_tipo_id);
        const cart = await CarrinhoService.get(comprador.id);
        expect(cart.length).toBe(1);
        expect(cart[0].produto.id).toBe(pB.id);
    });

    it('removeItem is a silent no-op when the produto isn\'t in the cart', async () => {
        await expect(CarrinhoService.removeItem(comprador.id, randomUUID())).resolves.toEqual([]);
    });

    it('clear empties the whole cart for that user only', async () => {
        const otroComprador = await createUserWithPassword({ email: `oc-${randomUUID()}@example.com`, senha: 'Senha123!' });
        try {
            const p = await novoProduto({ quantidade_disponivel: 5 });
            await CarrinhoService.setItem(comprador.id, p.default_tipo_id, 1);
            await CarrinhoService.setItem(otroComprador.id, p.default_tipo_id, 2);

            await CarrinhoService.clear(comprador.id);
            expect(await CarrinhoService.get(comprador.id)).toEqual([]);
            // Other user's cart untouched.
            expect((await CarrinhoService.get(otroComprador.id)).length).toBe(1);
        } finally {
            await prisma.carrinhoItem.deleteMany({ where: { usuario_id: otroComprador.id } });
            await prisma.usuario.deleteMany({ where: { id: otroComprador.id } });
        }
    });

    it('survives the produto being deleted — cascade keeps the cart consistent', async () => {
        const p = await novoProduto({ quantidade_disponivel: 5 });
        await CarrinhoService.setItem(comprador.id, p.default_tipo_id, 2);
        await prisma.produtoVenda.delete({ where: { id: p.id } });
        expect(await CarrinhoService.get(comprador.id)).toEqual([]);
    });
});

describe('Delivery address (Phase 7)', () => {
    // Município preenchido: o checkout confere a área atendida em toda compra,
    // e um endereço sem localidade/UF não casa com origem nenhuma.
    const novoEndereco = (userId: string) => enderecoNoMunicipioPadrao(userId);

    it('attaches the buyer address and rejects an address that is not theirs', async () => {
        const p = await novoProduto();
        const meu = await novoEndereco(comprador.id);
        const compra = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: meu.id });
        expect(compra.endereco?.id).toBe(meu.id);

        const alheio = await novoEndereco(vendedor.id);
        await expect(
            CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: alheio.id }),
        ).rejects.toThrow();
    });
});

describe('Notifications (Phase 11a)', () => {
    it('notifies seller on payment + buyer on delivery; list/count/markRead/markAllRead', async () => {
        const p = await novoProduto();
        const compra = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: enderecoComprador.id });
        await pagarPix(compra.pix!.txid, 'E1');

        const vend = await NotificacaoService.list(vendedor.id, {});
        expect(vend.some((n: any) => n.tipo === 'pagamento_recebido')).toBe(true);
        // Buyer gets their own, differently-worded aviso on the same event.
        const compr = await NotificacaoService.list(comprador.id, {});
        const pago = compr.find((n: any) => n.tipo === 'pedido_pago');
        expect(pago?.corpo).toMatch(/Seu pagamento Pix foi confirmado/);
        expect(await NotificacaoService.unreadCount(vendedor.id)).toBeGreaterThanOrEqual(1);

        await CompraService.marcarSeparado(compra.id, vendedor.id);
        await CompraService.marcarConferido(compra.id, vendedor.id);
        await CompraService.marcarEntregue(compra.id, vendedor.id);
        const comp = await NotificacaoService.list(comprador.id, {});
        expect(comp.some((n: any) => n.tipo === 'pedido_entregue')).toBe(true);

        // mark one read → drops from the unread list
        const first = comp[0];
        await NotificacaoService.markRead(first.id, comprador.id);
        const unread = await NotificacaoService.list(comprador.id, { onlyUnread: true });
        expect(unread.some((n: any) => n.id === first.id)).toBe(false);

        // can't read someone else's notification
        await expect(NotificacaoService.markRead(vend[0].id, comprador.id)).rejects.toThrow();

        await NotificacaoService.markAllRead(comprador.id);
        expect(await NotificacaoService.unreadCount(comprador.id)).toBe(0);
    });

    it('does not notify a user about their own action', async () => {
        const r = await NotificacaoService.create({ usuarioId: vendedor.id, tipo: 'teste', titulo: 't', createdBy: vendedor.id });
        expect(r).toBeNull();
    });
});

describe('Refund (Phase 9)', () => {
    it('refunds a paid order: marks refunded, restocks, seller-only, idempotent', async () => {

        const p = await novoProduto({ quantidade_disponivel: 5 });
        const compra = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 2, endereco_id: enderecoComprador.id });
        await pagarPix(compra.pix!.txid, 'E12345678');
        expect((await ProdutoVendaService.getById(p.id)).quantidade_disponivel_total).toBe(3);

        // Only the seller may refund.
        await expect(CompraService.refund(compra.id, comprador.id)).rejects.toThrow();

        // Sem PSP (Efí não configurada nos testes) o dinheiro volta por fora:
        // sem o comprovante da transferência o pedido NÃO muda de status nem
        // o comprador é avisado — um toque acidental não pode "reembolsar".
        await expect(CompraService.refund(compra.id, vendedor.id)).rejects.toThrow(/comprovante/i);
        expect((await prisma.compra.findUnique({ where: { id: compra.id }, select: { status: true } }))?.status).toBe('pago');
        expect((await NotificacaoService.list(comprador.id, {})).some((n: any) => n.tipo === 'pedido_reembolsado' && n.ref_id === compra.id)).toBe(false);
        // Comprovante de outra pessoa também não serve.
        const alheio = await prisma.imagem.create({ data: { imagem_url: `http://x/${randomUUID()}.jpg`, uploaded_by: comprador.id } });
        await expect(CompraService.refund(compra.id, vendedor.id, alheio.id)).rejects.toThrow(/inválido/i);

        const prova = await prisma.imagem.create({ data: { imagem_url: `http://x/${randomUUID()}.jpg`, uploaded_by: vendedor.id, mime_type: 'image/png' } });
        const refunded = await CompraService.refund(compra.id, vendedor.id, prova.id);
        expect(refunded.status).toBe('reembolsado');
        expect(refunded.pix?.status).toBe('refunded');
        // O comprovante fica preso ao pedido na mesma transação.
        expect(refunded.reembolso?.comprovante?.enviado_em).toBeTruthy();
        expect(refunded.reembolso?.confirmado_em).toBeNull();
        // Phase A semantics: refunded units flip to 'devolvido' (a terminal
        // state), NOT back to 'disponivel'. The seller can call
        // ProdutoVendaService.addUnits if they want to re-list returned
        // stock. So disponivel_total stays at 3 (5 initial − 2 sold), and
        // the 2 devolvido packs are recoverable through the audit table.
        expect((await ProdutoVendaService.getById(p.id)).quantidade_disponivel_total).toBe(3);
        const devolvidos = await prisma.produtoUnidade.count({
            where: { produto_unidade_tipo_id: p.default_tipo_id, status: 'devolvido' },
        });
        expect(devolvidos).toBe(2);

        // Double-refund is rejected.
        await expect(CompraService.refund(compra.id, vendedor.id, prova.id)).rejects.toThrow();
    });

    it('rejects refunding an unpaid order', async () => {
        const p = await novoProduto();
        const compra = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: enderecoComprador.id });
        await expect(CompraService.refund(compra.id, vendedor.id)).rejects.toThrow();
    });
});

describe('Non-delivery dispute (Phase 8)', () => {
    it('lets the buyer flag an item as not delivered after delivery', async () => {
        const p = await novoProduto();
        const compra = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: enderecoComprador.id });
        await pagarPix(compra.pix!.txid);
        await CompraService.marcarSeparado(compra.id, vendedor.id);
        await CompraService.marcarConferido(compra.id, vendedor.id);
        await CompraService.marcarEntregue(compra.id, vendedor.id);

        const full = await CompraService.getById(compra.id, comprador.id);
        const itemId = full.itens[0].id;

        const r = await CompraService.reportarNaoEntregue(compra.id, itemId, comprador.id, 'não chegou');
        expect(r.status).toBe('entregue');
        const item = await prisma.compraProduto.findUnique({ where: { id: itemId }, select: { nao_entregue: true } });
        expect(item?.nao_entregue).toBe(true);

        // Only the buyer may report.
        await expect(CompraService.reportarNaoEntregue(compra.id, itemId, vendedor.id, 'x')).rejects.toThrow();
    });
});

// Recibo da postagem nos Correios: anexado por quem pode dar a baixa (junto
// com o valor pago no balcão ou depois), um por pedido, servido só pelo proxy
// autenticado; o Histórico de entregas devolve valor pago + comprovante.
describe('Recibo da postagem nos Correios (frete_comprovante)', () => {
    async function compraCorreiosPaga() {
        const p = await novoProduto();
        const compra = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: enderecoComprador.id });
        await pagarPix(compra.pix!.txid);
        // Método correios estampado direto: o que está em teste é o anexo, não a cotação.
        await prisma.compra.update({ where: { id: compra.id }, data: { frete_metodo: 'correios', frete_valor: 25 } });
        return compra;
    }
    const DATA_URI = 'data:image/png;base64,iVBORw0KGgo=';
    async function imagemDe(userId: string, url = DATA_URI) {
        return prisma.imagem.create({ data: { imagem_url: url, uploaded_by: userId, mime_type: 'image/png' } });
    }

    /** Etiqueta do Melhor Envio no pedido (2026-12-20: sem ela não há despacho). */
    async function comEtiqueta(compraId: string) {
        await prisma.compra.update({ where: { id: compraId }, data: { frete_me_ordem_id: randomUUID() } });
        return jest.spyOn(MelhorEnvioService, 'rastrear').mockResolvedValue({ status: 'posted', rastreio: 'ME26ABC12DE' });
    }

    it('2026-12-20: a baixa do despacho exige a etiqueta — rastreio, valor e recibo digitados não bastam', async () => {
        const compra = await compraCorreiosPaga();
        await CompraService.marcarSeparado(compra.id, vendedor.id);
        await CompraService.marcarConferido(compra.id, vendedor.id);
        const img = await imagemDe(vendedor.id);
        await CompraService.anexarComprovanteFrete(compra.id, vendedor.id, img.id);
        await expect(CompraService.marcarEntregue(compra.id, vendedor.id)).rejects.toThrow(/Gere a etiqueta pelo Melhor Envio/);
        await expect(CompraService.marcarEntregue(compra.id, vendedor.id, 'AA123456789BR', 18.5)).rejects.toThrow(/Gere a etiqueta pelo Melhor Envio/);
        expect((await prisma.compra.findUnique({ where: { id: compra.id }, select: { status: true, frete_rastreio: true } })))
            .toEqual({ status: 'conferido', frete_rastreio: null });
        // Com a etiqueta, fecha — e o código gravado é o do Melhor Envio, não o digitado.
        const rastrear = await comEtiqueta(compra.id);
        try {
            expect((await CompraService.marcarEntregue(compra.id, vendedor.id, 'AA123456789BR', 18.5)).status).toBe('entregue');
            expect((await prisma.compra.findUnique({ where: { id: compra.id }, select: { frete_rastreio: true } }))?.frete_rastreio).toBe('ME26ABC12DE');
        } finally { rastrear.mockRestore(); }
        // Retirada/local não pedem nada disso.
        const outra = await compraCorreiosPaga();
        await prisma.compra.update({ where: { id: outra.id }, data: { frete_metodo: 'retirada' } });
        expect((await CompraService.marcarEntregue(outra.id, vendedor.id)).status).toBe('entregue');
    });

    it('anexa (antes ou depois da baixa), substitui, e o histórico devolve valor pago + comprovante', async () => {
        const compra = await compraCorreiosPaga();
        const img1 = await imagemDe(vendedor.id);
        const r1 = await CompraService.anexarComprovanteFrete(compra.id, vendedor.id, img1.id);
        expect(r1.imagem_url).toBe(`/auth/compras/${compra.id}/frete-comprovante/arquivo`);
        expect(r1.is_pdf).toBe(false);

        await CompraService.marcarSeparado(compra.id, vendedor.id);
        await CompraService.marcarConferido(compra.id, vendedor.id);
        const rastrear = await comEtiqueta(compra.id);
        // A08-1 (2026-12-21): o valor pago é o que a COMPRA DA ETIQUETA gravou;
        // o que vem digitado na baixa é ignorado.
        await prisma.compra.update({ where: { id: compra.id }, data: { frete_custo_real: 18.5 } });
        try { await CompraService.marcarEntregue(compra.id, vendedor.id, 'AA123456789BR', 99); } finally { rastrear.mockRestore(); }

        // Depois da baixa ainda anexa — e substitui o ponteiro (um por pedido).
        const img2 = await imagemDe(vendedor.id);
        await CompraService.anexarComprovanteFrete(compra.id, vendedor.id, img2.id);
        const row = await prisma.compra.findUnique({ where: { id: compra.id }, select: { frete_comprovante_imagem_id: true, frete_custo_real: true } });
        expect(row?.frete_comprovante_imagem_id).toBe(img2.id);
        expect(Number(row?.frete_custo_real)).toBe(18.5);

        const hist = await CompraService.historicoEntregas(vendedor.id, null, 'correios');
        const e = hist.entregas.find((x) => x.id === compra.id)!;
        expect(e.frete_custo_real).toBe(18.5);
        expect(e.frete_comprovante?.imagem_url).toBe(`/auth/compras/${compra.id}/frete-comprovante/arquivo`);
        expect(e.frete_comprovante?.is_pdf).toBe(false);

        // O arquivo sai pelo proxy: vendedor e comprador leem; um terceiro não.
        const arq = await CompraService.getComprovanteFreteArquivo(compra.id, vendedor.id);
        expect(arq.contentType).toBe('image/png');
        expect(arq.buffer?.length).toBeGreaterThan(0);
        expect((await CompraService.getComprovanteFreteArquivo(compra.id, comprador.id)).contentType).toBe('image/png');
        const terceiro = await createUserWithPassword({ email: `terc-${randomUUID()}@example.com`, senha: 'Senha123!' });
        try {
            await expect(CompraService.getComprovanteFreteArquivo(compra.id, terceiro.id)).rejects.toThrow(/acesso/);
        } finally {
            await prisma.usuario.deleteMany({ where: { id: terceiro.id } });
        }
    });

    it('recusa quem não pode dar baixa, imagem alheia e pedido que não é Correios', async () => {
        const compra = await compraCorreiosPaga();
        const doComprador = await imagemDe(comprador.id);
        const doVendedor = await imagemDe(vendedor.id);
        // Comprador não é seller party.
        await expect(CompraService.anexarComprovanteFrete(compra.id, comprador.id, doComprador.id)).rejects.toThrow(/permissão/);
        // Upload de outra pessoa não vale como comprovante do vendedor.
        await expect(CompraService.anexarComprovanteFrete(compra.id, vendedor.id, doComprador.id)).rejects.toThrow(/inválido/);
        // Método retirada/local: o comprovante da postagem não se aplica.
        await prisma.compra.update({ where: { id: compra.id }, data: { frete_metodo: 'retirada' } });
        await expect(CompraService.anexarComprovanteFrete(compra.id, vendedor.id, doVendedor.id)).rejects.toThrow(/Correios/);
        // Sem anexo, o proxy responde 404 (não 403) para quem pode ver.
        await expect(CompraService.getComprovanteFreteArquivo(compra.id, vendedor.id)).rejects.toThrow(/Comprovante/);
    });
});

describe('RealtimeBus (Phase 11c)', () => {
    it('emits to a registered listener and stops after unsubscribe', () => {
        const got: any[] = [];
        const unsubscribe = RealtimeBus.subscribe('user-1', (p) => got.push(p));

        RealtimeBus.emit('user-1', 'notificacao', { hello: 'world' });
        RealtimeBus.emit('user-2', 'notificacao', { other: 'ignored' });  // wrong user
        expect(got).toEqual([{ event: 'notificacao', data: { hello: 'world' } }]);

        unsubscribe();
        RealtimeBus.emit('user-1', 'notificacao', { not: 'received' });
        expect(got.length).toBe(1);
    });
});

// ────────────────────────────────────────────────────────────────────────────
// COVERAGE GAPS — one block per phase, exercising the paths the original
// suite didn't reach. Reviewed against `docs/MARKETPLACE_FULL_VERSION.md`.
// ────────────────────────────────────────────────────────────────────────────

describe('Search — extra filters (Phase 1)', () => {
    it('filters by unit and is case-insensitive on the text query', async () => {
        const kg = await novoProduto({ titulo: 'Tomate Caqui', preco: 9, unidade: 'kg' });
        const un = await novoProduto({ titulo: 'Tomate Cereja', preco: 18, unidade: 'unidade' });

        const porUnidade = await ProdutoVendaService.search({ unidade: 'kg' });
        expect(porUnidade.items.some((x) => x.id === kg.id)).toBe(true);
        expect(porUnidade.items.some((x) => x.id === un.id)).toBe(false);

        // Search lowercases the query, listing titles are mixed-case.
        const caseHit = await ProdutoVendaService.search({ q: 'TOMATE' });
        expect(caseHit.items.some((x) => x.id === kg.id)).toBe(true);
    });

    it('page past the end returns an empty slice but reports the real total', async () => {
        await novoProduto();
        const out = await ProdutoVendaService.search({ page: 99, pageSize: 5 });
        expect(out.items.length).toBe(0);
        expect(out.total).toBeGreaterThanOrEqual(1);
        expect(out.page).toBe(99);
        expect(out.pageSize).toBe(5);
    });

    // 2026-10-31: o anúncio do grupo guarda como vendedor quem o digitou; sem a
    // autorização da pessoa (perfil_mostra_grupos) ele NÃO entra na prateleira
    // do perfil pessoal dela — o vendedor de direito é o grupo.
    it('vendedorSlug: anúncio feito pelo grupo só entra no perfil pessoal com perfil_mostra_grupos', async () => {
        const slug = `vendg-${randomUUID().slice(0, 8)}`;
        await prisma.usuario.update({ where: { id: vendedor.id }, data: { username_slug: slug, perfil_mostra_grupos: false } });
        const grupo = await GrupoService.create(vendedor.id, { nome: `Grupo Perfil ${randomUUID().slice(0, 6)}` });
        try {
            const pessoal = await novoProduto({ titulo: 'Goiaba pessoal', preco: 4 });
            const doGrupo = await novoProduto({ titulo: 'Goiaba do grupo', preco: 4 });
            // Vira anúncio do grupo, aprovado (só aprovado chega à vitrine).
            await prisma.produtoVenda.update({ where: { id: doGrupo.id }, data: { grupo_vendedor_id: grupo.id, aprovado_em: new Date() } });

            const semAutorizacao = await ProdutoVendaService.search({ vendedorSlug: slug });
            expect(semAutorizacao.items.some((x) => x.id === pessoal.id)).toBe(true);
            expect(semAutorizacao.items.some((x) => x.id === doGrupo.id)).toBe(false);

            await prisma.usuario.update({ where: { id: vendedor.id }, data: { perfil_mostra_grupos: true } });
            const comAutorizacao = await ProdutoVendaService.search({ vendedorSlug: slug });
            expect(comAutorizacao.items.some((x) => x.id === pessoal.id)).toBe(true);
            expect(comAutorizacao.items.some((x) => x.id === doGrupo.id)).toBe(true);

            // A vitrine do grupo não depende da autorização da pessoa.
            const doGrupoNaVitrine = await ProdutoVendaService.search({ grupoId: grupo.id });
            expect(doGrupoNaVitrine.items.some((x) => x.id === doGrupo.id)).toBe(true);
        } finally {
            await prisma.usuario.update({ where: { id: vendedor.id }, data: { perfil_mostra_grupos: false } });
            await prisma.produtoVenda.updateMany({ where: { grupo_vendedor_id: grupo.id }, data: { grupo_vendedor_id: null, aprovado_em: null } });
            await prisma.grupo.deleteMany({ where: { id: grupo.id } });
        }
    });

    it('vendedorSlug filters to a single seller and degrades to empty on unknown slug', async () => {
        // Maria (the global `vendedor`) gets a slug; second seller gets none of
        // her listings.
        const slug = `vend-${randomUUID().slice(0, 8)}`;
        await prisma.usuario.update({ where: { id: vendedor.id }, data: { username_slug: slug } });
        try {
            const mine = await novoProduto({ titulo: 'Pera Williams', preco: 9 });
            const v2 = await createUserWithPassword({ email: `vend2-${randomUUID()}@example.com`, senha: 'Senha123!' });
            await autorizarSementes(v2.id);
            await enderecoNoMunicipioPadrao(v2.id, '01310-600'); // anunciar exige endereço
            try {
                await ProdutoVendaService.create(v2.id, { titulo: 'Pera Packham', semente_crioula: true, compliance_attested: true, unidades_tipo: [{ unidade: 'kg', quantidade_por_unidade: 1, preco: 9, quantidade_inicial: 5 }] });

                const onlyMine = await ProdutoVendaService.search({ vendedorSlug: slug });
                expect(onlyMine.items.some((x) => x.id === mine.id)).toBe(true);
                expect(onlyMine.items.every((x) => x.vendedor?.id === vendedor.id)).toBe(true);

                // Unknown slug → empty page, not a 500 or full listing.
                const noBody = await ProdutoVendaService.search({ vendedorSlug: 'definitely-not-a-seller' });
                expect(noBody.items.length).toBe(0);
                expect(noBody.total).toBe(0);
            } finally {
                await prisma.produtoVenda.deleteMany({ where: { usuario_vendedor_id: v2.id } });
                await prisma.usuario.deleteMany({ where: { id: v2.id } });
            }
        } finally {
            await prisma.usuario.update({ where: { id: vendedor.id }, data: { username_slug: null } });
        }
    });
});

describe('Seller aggregates (Phase 2)', () => {
    it('returns null/0 for a seller with no ratings, and emits nova_avaliacao on rate', async () => {
        const empty = await AvaliacaoVendedorService.getAggregate(vendedor.id);
        expect(empty.media).toBeNull();
        expect(empty.total).toBe(0);

        await compraPaga(await novoProduto());
        await AvaliacaoVendedorService.rate(comprador.id, { vendedorId: vendedor.id, nota: 4 });
        const notifs = await NotificacaoService.list(vendedor.id, {});
        expect(notifs.some((n: any) => n.tipo === 'nova_avaliacao')).toBe(true);
    });

    it('getAggregatesMap mixes rated and unrated sellers (used by listing decoration)', async () => {
        const other = await createUserWithPassword({ email: `other-${randomUUID()}@example.com`, senha: 'Senha123!' });
        try {
            await compraPaga(await novoProduto());
            await AvaliacaoVendedorService.rate(comprador.id, { vendedorId: vendedor.id, nota: 5 });
            const map = await AvaliacaoVendedorService.getAggregatesMap([vendedor.id, other.id, null, undefined]);
            expect(map.get(vendedor.id)).toEqual({ media: 5, total: 1 });
            // Unrated sellers must still be present with a zero stub so the UI can
            // render "0 avaliações" instead of crashing on undefined.
            expect(map.get(other.id)).toEqual({ media: null, total: 0 });
        } finally {
            await prisma.usuario.deleteMany({ where: { id: other.id } });
        }
    });
});

describe('Images — principal swap + access (Phase 4)', () => {
    async function novaImagem() {
        return prisma.imagem.create({ data: { imagem_url: `http://x/${randomUUID()}.jpg`, uploaded_by: vendedor.id } });
    }

    it('promoting one image to principal demotes the previous principal', async () => {
        const a = await novaImagem();
        const b = await novaImagem();
        const p = await novoProduto({ imagem_ids: [a.id, b.id] });

        // The first image attached at create time is the principal.
        const before = p.imagens.find((i: any) => i.principal);
        const other = p.imagens.find((i: any) => !i.principal)!;
        expect(before?.id).not.toBe(other.id);

        const after = await ProdutoVendaService.setImagemPrincipal(p.id, vendedor.id, other.id);
        expect(after.imagens.find((i: any) => i.id === other.id)?.principal).toBe(true);
        expect(after.imagens.filter((i: any) => i.principal).length).toBe(1);
    });

    it('non-owner cannot setImagemPrincipal or removeImagem', async () => {
        const img = await novaImagem();
        const p = await novoProduto({ imagem_ids: [img.id] });
        const linked = p.imagens[0];

        await expect(ProdutoVendaService.setImagemPrincipal(p.id, comprador.id, linked.id)).rejects.toThrow();
        await expect(ProdutoVendaService.removeImagem(p.id, comprador.id, linked.id)).rejects.toThrow();
    });
});

describe('Split — a feirinha não fica com nada (D40/D78)', () => {
    it('venda pessoal: o produtor recebe o total e o split não tem parte da plataforma', async () => {
        const p = await novoProduto({ preco: 50, quantidade_disponivel: 5 });
        const compra = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: enderecoComprador.id });
        const pag = await prisma.pagamentoPix.findUnique({
            where: { compra_id: compra.id },
            select: { pix_amount: true, seller_amount: true, splits: true },
        });
        const splits = pag?.splits as any;
        expect(Number(pag?.seller_amount)).toBe(50);
        expect(Number(pag?.seller_amount)).toBe(Number(pag?.pix_amount));
        expect(splits.produtor.amount).toBe(50);
        expect(splits.platform).toBeUndefined();
        expect(splits.commission_pct).toBeUndefined();
    });
});

describe('Cart — edge cases (Phase 6)', () => {
    it('rejects an empty cart', async () => {
        await expect(CompraService.createFromCart(comprador.id, [])).rejects.toThrow();
    });

    it("rejects a delivery address that belongs to another user", async () => {
        const p = await novoProduto();
        const enderecoAlheio = await prisma.endereco.create({ data: { cep: '11111-111', logradouro: 'Outra rua', created_by: vendedor.id } });
        await prisma.usuarioEndereco.create({
            data: { usuario_id: vendedor.id, endereco_id: enderecoAlheio.id, modified_by: vendedor.id, modification_type: 'CREATE' },
        });
        await expect(
            CompraService.createFromCart(
                comprador.id,
                [{ produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1 }],
                enderecoAlheio.id,
            ),
        ).rejects.toThrow();
    });

    it('two listings from the same seller stay in a single compra', async () => {
        const a = await novoProduto({ titulo: 'Item AA', preco: 10 });
        const b = await novoProduto({ titulo: 'Item BB', preco: 7  });
        const compras = await CompraService.createFromCart(comprador.id, [
            { produto_unidade_tipo_id: a.default_tipo_id, quantidade: 1 },
            { produto_unidade_tipo_id: b.default_tipo_id, quantidade: 2 },
        ], enderecoComprador.id);
        expect(compras.length).toBe(1);
        expect(compras[0].itens.length).toBe(2);
        expect(compras[0].total).toBe(10 + 14);
    });
});

describe('Non-delivery dispute — guards (Phase 8)', () => {
    it('rejects reporting before delivery and rejects unknown item ids', async () => {
        const p = await novoProduto();
        const compra = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: enderecoComprador.id });
        const full = await CompraService.getById(compra.id, comprador.id);
        const itemId = full.itens[0].id;

        // Not yet delivered.
        await expect(CompraService.reportarNaoEntregue(compra.id, itemId, comprador.id, 'cedo demais')).rejects.toThrow();

        // Now deliver, then try with a bogus item id.
        await pagarPix(compra.pix!.txid);
        await CompraService.marcarSeparado(compra.id, vendedor.id);
        await CompraService.marcarConferido(compra.id, vendedor.id);
        await CompraService.marcarEntregue(compra.id, vendedor.id);
        await expect(CompraService.reportarNaoEntregue(compra.id, randomUUID(), comprador.id, 'x')).rejects.toThrow();
    });
});

describe('Reembolso por fora — contestação, E2E e encerramento', () => {
    const E2E_OK = 'E12345678202608211200ABCDEFGHIJK';

    async function pedidoReembolsado(e2e: string | null = null) {
        const p = await novoProduto({ quantidade_disponivel: 3 });
        const compra = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: enderecoComprador.id });
        await pagarPix(compra.pix!.txid, 'E' + randomUUID().replace(/-/g, '').slice(0, 8));
        const prova = await prisma.imagem.create({ data: { imagem_url: `http://x/${randomUUID()}.jpg`, uploaded_by: vendedor.id, mime_type: 'image/png' } });
        return { compra: await CompraService.refund(compra.id, vendedor.id, prova.id, e2e), prova };
    }

    it('E2E: opcional, normalizado, formato validado, reuso rejeitado', async () => {
        const { compra } = await pedidoReembolsado(null);
        expect(compra.reembolso?.e2e_id).toBeNull();

        // Formato errado não passa.
        const p2 = await novoProduto();
        const c2 = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p2.default_tipo_id, quantidade: 1, endereco_id: enderecoComprador.id });
        await pagarPix(c2.pix!.txid, 'E-ORIG-' + randomUUID());
        const prova2 = await prisma.imagem.create({ data: { imagem_url: `http://x/${randomUUID()}.jpg`, uploaded_by: vendedor.id } });
        await expect(CompraService.refund(c2.id, vendedor.id, prova2.id, 'abc123')).rejects.toThrow(/E2E/i);
        // Minúsculas + espaços são normalizados.
        const ok = await CompraService.refund(c2.id, vendedor.id, prova2.id, `  ${E2E_OK.toLowerCase()} `);
        expect(ok.reembolso?.e2e_id).toBe(E2E_OK);

        // O mesmo E2E em outro pedido é rejeitado (comprovante reciclado).
        const p3 = await novoProduto();
        const c3 = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p3.default_tipo_id, quantidade: 1, endereco_id: enderecoComprador.id });
        await pagarPix(c3.pix!.txid, 'E-ORIG-' + randomUUID());
        const prova3 = await prisma.imagem.create({ data: { imagem_url: `http://x/${randomUUID()}.jpg`, uploaded_by: vendedor.id } });
        await expect(CompraService.refund(c3.id, vendedor.id, prova3.id, E2E_OK)).rejects.toThrow(/já foi usado/i);
        // E2E do PAGAMENTO original de qualquer pedido também não serve.
        const pagoCom = (await prisma.pagamentoPix.findFirst({ where: { end_to_end_id: { startsWith: 'E-ORIG-' } }, select: { end_to_end_id: true } }))!.end_to_end_id!;
        await prisma.pagamentoPix.updateMany({ where: { end_to_end_id: pagoCom }, data: { end_to_end_id: 'E99999999202601010000ZZZZZZZZZZZ' } });
        await expect(CompraService.refund(c3.id, vendedor.id, prova3.id, 'E99999999202601010000ZZZZZZZZZZZ')).rejects.toThrow(/já foi usado/i);
        // Reenviar no MESMO pedido com o mesmo E2E é permitido.
        const ree = await CompraService.anexarComprovanteReembolso(c2.id, vendedor.id, (await prisma.imagem.create({ data: { imagem_url: `http://x/${randomUUID()}.jpg`, uploaded_by: vendedor.id } })).id, E2E_OK);
        expect(ree.e2e_id).toBe(E2E_OK);
    });

    it('contestar: só o comprador, só reembolsado com comprovante, uma vez; avisa o vendedor; confirmar encerra', async () => {
        const { compra } = await pedidoReembolsado();
        await expect(CompraService.contestarReembolso(compra.id, vendedor.id, 'x')).rejects.toThrow(/comprador/i);

        const contestada = await CompraService.contestarReembolso(compra.id, comprador.id, '  Olhei o extrato, nada caiu.  ');
        expect(contestada.status).toBe('reembolsado'); // flag, não status novo
        expect(contestada.reembolso?.contestado_em).toBeTruthy();
        expect(contestada.reembolso?.contestado_nota).toBe('Olhei o extrato, nada caiu.');
        expect(contestada.reembolso?.confirmado_em).toBeNull();
        // Evento no histórico + notificação ao vendedor.
        const ev = await prisma.compraStatusEvento.findFirst({ where: { compra_id: compra.id, acao: 'contestar_reembolso' } });
        expect(ev?.ator_id).toBe(comprador.id);
        expect((await NotificacaoService.list(vendedor.id, {})).some((n: any) => n.tipo === 'reembolso_contestado' && n.ref_id === compra.id)).toBe(true);
        // Segunda contestação na mesma rodada não passa.
        await expect(CompraService.contestarReembolso(compra.id, comprador.id)).rejects.toThrow(/já contestado/i);

        // Confirmar depois de contestar é permitido e limpa a contestação.
        const conf = await CompraService.confirmarReembolsoRecebido(compra.id, comprador.id);
        expect(conf.reembolso?.confirmado_em).toBeTruthy();
        expect(conf.reembolso?.contestado_em).toBeNull();
        await expect(CompraService.contestarReembolso(compra.id, comprador.id)).rejects.toThrow(/já confirmado/i);
    });

    it('contestar: pedido sem comprovante ou não reembolsado é rejeitado', async () => {
        const p = await novoProduto();
        const compra = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: enderecoComprador.id });
        await expect(CompraService.contestarReembolso(compra.id, comprador.id)).rejects.toThrow(/não foi reembolsado/i);
        await prisma.compra.update({ where: { id: compra.id }, data: { status: 'reembolsado' } });
        await expect(CompraService.contestarReembolso(compra.id, comprador.id)).rejects.toThrow(/comprovante/i);
    });

    it('reenviar o comprovante abre nova rodada: zera contestação e confirmação', async () => {
        const { compra } = await pedidoReembolsado();
        await CompraService.contestarReembolso(compra.id, comprador.id, 'nada');
        const nova = await prisma.imagem.create({ data: { imagem_url: `http://x/${randomUUID()}.jpg`, uploaded_by: vendedor.id } });
        await CompraService.anexarComprovanteReembolso(compra.id, vendedor.id, nova.id);
        const c = await CompraService.getById(compra.id, comprador.id);
        expect(c.reembolso?.contestado_em).toBeNull();
        expect(c.reembolso?.contestado_nota).toBeNull();
        expect(c.reembolso?.confirmado_em).toBeNull();
        // A contestação antiga continua no histórico.
        expect(await prisma.compraStatusEvento.count({ where: { compra_id: compra.id, acao: 'contestar_reembolso' } })).toBe(1);
        // E dá para contestar de novo nesta rodada.
        await expect(CompraService.contestarReembolso(compra.id, comprador.id)).resolves.toBeTruthy();
    });

    it('encerramento automático: só após o prazo, nunca se contestado ou já confirmado', async () => {
        const prev = process.env.MARKETPLACE_REEMBOLSO_CONFIRMACAO_DIAS;
        process.env.MARKETPLACE_REEMBOLSO_CONFIRMACAO_DIAS = '7';
        try {
            const { compra: recente } = await pedidoReembolsado();
            const { compra: velha } = await pedidoReembolsado();
            const { compra: contestada } = await pedidoReembolsado();
            const antes = new Date(Date.now() - 8 * 24 * 3600 * 1000);
            await prisma.compra.updateMany({ where: { id: { in: [velha.id, contestada.id] } }, data: { reembolso_comprovante_em: antes } });
            await CompraService.contestarReembolso(contestada.id, comprador.id, 'não caiu');

            const r1 = await CompraService.encerrarReembolsosSilenciosos();
            expect(r1.encerrados).toBe(1);

            const v = await CompraService.getById(velha.id, comprador.id);
            expect(v.reembolso?.confirmado_em).toBeTruthy();
            expect(v.reembolso?.encerrado_auto).toBe(true);
            const ev = await prisma.compraStatusEvento.findFirst({ where: { compra_id: velha.id, acao: 'encerrar_reembolso' } });
            expect(ev?.ator_id).toBeNull();
            expect((await NotificacaoService.list(vendedor.id, {})).some((n: any) => n.tipo === 'reembolso_confirmado' && n.ref_id === velha.id)).toBe(true);

            expect((await CompraService.getById(recente.id, comprador.id)).reembolso?.confirmado_em).toBeNull();
            const ct = await CompraService.getById(contestada.id, comprador.id);
            expect(ct.reembolso?.confirmado_em).toBeNull();
            expect(ct.reembolso?.contestado_em).toBeTruthy();

            // Idempotente: segunda rodada não encerra nada.
            expect((await CompraService.encerrarReembolsosSilenciosos()).encerrados).toBe(0);
            // Prazo 0 desliga a varredura.
            process.env.MARKETPLACE_REEMBOLSO_CONFIRMACAO_DIAS = '0';
            await prisma.compra.update({ where: { id: recente.id }, data: { reembolso_comprovante_em: antes } });
            expect((await CompraService.encerrarReembolsosSilenciosos()).encerrados).toBe(0);
        } finally {
            if (prev === undefined) delete process.env.MARKETPLACE_REEMBOLSO_CONFIRMACAO_DIAS; else process.env.MARKETPLACE_REEMBOLSO_CONFIRMACAO_DIAS = prev;
        }
    });

    it('painel de segurança: lista contestações com contagem por lado e estado aberto/encerrado', async () => {
        const { SecurityDashboardService } = await import('../../src/services/security/securityDashboardService');
        const { compra: a } = await pedidoReembolsado('E11111111202608211200AAAAAAAAAAA');
        const { compra: b } = await pedidoReembolsado();
        await CompraService.contestarReembolso(a.id, comprador.id, 'nada no extrato');
        await CompraService.contestarReembolso(b.id, comprador.id);
        // b: vendedor reenvia o comprovante → contestação encerrada (fica só no histórico).
        const nova = await prisma.imagem.create({ data: { imagem_url: `http://x/${randomUUID()}.jpg`, uploaded_by: vendedor.id } });
        await CompraService.anexarComprovanteReembolso(b.id, vendedor.id, nova.id);

        const lista = await SecurityDashboardService.getReembolsosContestados(90);
        const la = lista.find(x => x.compraId === a.id)!;
        const lb = lista.find(x => x.compraId === b.id)!;
        expect(la.aberta).toBe(true);
        expect(la.nota).toBe('nada no extrato');
        expect(la.e2eId).toBe('E11111111202608211200AAAAAAAAAAA');
        expect(la.comprador.email).toBe(comprador.email);
        expect(la.vendedor?.email).toBe(vendedor.email);
        expect(la.contestacoesComprador).toBe(2);
        expect(la.contestacoesVendedor).toBe(2);
        expect(lb.aberta).toBe(false);
        // Fora da janela não aparece.
        expect((await SecurityDashboardService.getReembolsosContestados(1)).length).toBeGreaterThanOrEqual(2);
        await prisma.compraStatusEvento.updateMany({ where: { compra_id: { in: [a.id, b.id] }, acao: 'contestar_reembolso' }, data: { criado_em: new Date(Date.now() - 2 * 24 * 3600 * 1000) } });
        expect((await SecurityDashboardService.getReembolsosContestados(1)).some(x => x.compraId === a.id)).toBe(false);
    });

    it('rota: POST /reembolso-contestar valida nota e responde o pedido', async () => {
        const { compra } = await pedidoReembolsado();
        const token = await TestSetup.createTestSession(comprador.id);
        const device = JSON.stringify({ user_agent: 'Test Agent', device_type: 'test', screen_resolution: '1920x1080', screen_color_depth: 24, pixel_ratio: 1 });
        const post = (body: object) => request(app).post(`/auth/compras/${compra.id}/reembolso-contestar`)
            .set('Authorization', `Bearer ${token}`).set('x-device-info', device).send(body);
        const bad = await post({ nota: 'x'.repeat(501) });
        expect(bad.status).toBe(400);
        const res = await post({ nota: 'não caiu' });
        expect(res.status).toBe(200);
        expect(res.body.reembolso.contestado_nota).toBe('não caiu');
    });
});

describe('Refund — state guards (Phase 9)', () => {
    it('cannot refund an order that has already been cancelled', async () => {
        const p = await novoProduto();
        const compra = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: enderecoComprador.id });
        await CompraService.cancelar(compra.id, comprador.id);
        await expect(CompraService.refund(compra.id, vendedor.id)).rejects.toThrow();
    });

    it('cannot refund an order that was already marked entregue', async () => {
        const p = await novoProduto();
        const compra = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: enderecoComprador.id });
        await pagarPix(compra.pix!.txid, 'E1');
        await CompraService.marcarSeparado(compra.id, vendedor.id);
        await CompraService.marcarConferido(compra.id, vendedor.id);
        await CompraService.marcarEntregue(compra.id, vendedor.id);
        await expect(CompraService.refund(compra.id, vendedor.id)).rejects.toThrow();
    });

});

describe('Notification fan-out — every emission point (Phase 11a)', () => {
    it('walks an order through the workflow and asserts each side gets the right tipo', async () => {
        const p = await novoProduto();
        const compra = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: enderecoComprador.id });
        await pagarPix(compra.pix!.txid, 'E1');

        await CompraService.marcarSeparado(compra.id, vendedor.id);
        await CompraService.marcarConferido(compra.id, vendedor.id);
        await CompraService.marcarEntregue(compra.id, vendedor.id);

        const buyerNotifs = await NotificacaoService.list(comprador.id, {});
        const sellerNotifs = await NotificacaoService.list(vendedor.id, {});
        const tiposBuyer = buyerNotifs.map((n: any) => n.tipo);
        const tiposSeller = sellerNotifs.map((n: any) => n.tipo);

        // Seller-side: pagamento.
        expect(tiposSeller).toEqual(expect.arrayContaining(['pagamento_recebido']));
        // Buyer-side: each workflow step.
        expect(tiposBuyer).toEqual(expect.arrayContaining(['pedido_separado', 'pedido_conferido', 'pedido_entregue']));
    });

    it('cancel by buyer notifies the seller, and cancel by seller notifies the buyer', async () => {
        const p1 = await novoProduto();
        const p2 = await novoProduto();
        const buyerSide = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p1.variantes[0].id, quantidade: 1, endereco_id: enderecoComprador.id });
        const sellerSide = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p2.variantes[0].id, quantidade: 1, endereco_id: enderecoComprador.id });

        await CompraService.cancelar(buyerSide.id, comprador.id);   // buyer cancels → seller notified
        await CompraService.cancelar(sellerSide.id, vendedor.id);   // seller cancels → buyer notified

        const sellerNotifs = await NotificacaoService.list(vendedor.id, {});
        const buyerNotifs = await NotificacaoService.list(comprador.id, {});
        expect(sellerNotifs.some((n: any) => n.tipo === 'pedido_cancelado' && n.ref_id === buyerSide.id)).toBe(true);
        expect(buyerNotifs.some((n: any) => n.tipo === 'pedido_cancelado' && n.ref_id === sellerSide.id)).toBe(true);
    });

    it('refund with the receipt emits reembolso_comprovante to the buyer', async () => {
        const p = await novoProduto();
        const compra = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: enderecoComprador.id });
        await pagarPix(compra.pix!.txid, 'E1');
        const prova = await prisma.imagem.create({ data: { imagem_url: `http://x/${randomUUID()}.jpg`, uploaded_by: vendedor.id } });
        await CompraService.refund(compra.id, vendedor.id, prova.id);

        const buyerNotifs = await NotificacaoService.list(comprador.id, {});
        // O comprovante veio junto: o aviso é o do comprovante (abre o pedido
        // direto), e não chega um segundo aviso de "pedido reembolsado".
        const aviso = buyerNotifs.find((n: any) => n.tipo === 'reembolso_comprovante' && n.ref_id === compra.id);
        expect(aviso).toBeTruthy();
        expect(aviso?.url).toBe(`/mercado?compra=${compra.id}&evento=reembolso_comprovante`);
        expect(buyerNotifs.some((n: any) => n.tipo === 'pedido_reembolsado' && n.ref_id === compra.id)).toBe(false);
        // Com o comprovante junto, o aviso já pede a confirmação do comprador.
        expect(aviso?.corpo).toMatch(/comprovante/i);
    });

    it('reportarNaoEntregue emits pedido_nao_entregue to the seller', async () => {
        const p = await novoProduto();
        const compra = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: enderecoComprador.id });
        await pagarPix(compra.pix!.txid);
        await CompraService.marcarSeparado(compra.id, vendedor.id);
        await CompraService.marcarConferido(compra.id, vendedor.id);
        await CompraService.marcarEntregue(compra.id, vendedor.id);
        const full = await CompraService.getById(compra.id, comprador.id);
        await CompraService.reportarNaoEntregue(compra.id, full.itens[0].id, comprador.id, 'oops');

        const sellerNotifs = await NotificacaoService.list(vendedor.id, {});
        expect(sellerNotifs.some((n: any) => n.tipo === 'pedido_nao_entregue' && n.ref_id === compra.id)).toBe(true);
    });

    it('product review emits nova_avaliacao to the seller', async () => {
        const p = await novoProduto();
        // Bought-gate now applies to product reviews — the buyer must have a
        // paid, non-cancelled compra carrying this produto before rating it.
        await compraPaga(p);
        await AvaliacaoService.rate(comprador.id, { produto_id: p.id, nota: 5 });
        const sellerNotifs = await NotificacaoService.list(vendedor.id, {});
        expect(sellerNotifs.some((n: any) => n.tipo === 'nova_avaliacao')).toBe(true);
    });
});

describe('Notifications — listing & marking semantics (Phase 11a)', () => {
    async function fabricar(count: number): Promise<void> {
        for (let i = 0; i < count; i++) {
            await NotificacaoService.create({
                usuarioId: comprador.id,
                tipo: 'teste',
                titulo: `n${i}`,
                createdBy: vendedor.id,
            });
        }
    }

    it('list honours `limit` and `before` paging', async () => {
        await fabricar(5);
        const first = await NotificacaoService.list(comprador.id, { limit: 2 });
        expect(first.length).toBe(2);

        const pivot = first[1].created_at;
        const next = await NotificacaoService.list(comprador.id, { limit: 10, before: pivot });
        // Everything in the "before" page is strictly older than the pivot.
        for (const n of next) expect(new Date(n.created_at).getTime()).toBeLessThan(new Date(pivot).getTime());
    });

    it('markRead the same notification twice is idempotent; markAllRead reports the count', async () => {
        await fabricar(3);
        const list = await NotificacaoService.list(comprador.id, {});

        await NotificacaoService.markRead(list[0].id, comprador.id);
        // Second pass mustn't blow up or double-count.
        await NotificacaoService.markRead(list[0].id, comprador.id);
        expect(await NotificacaoService.unreadCount(comprador.id)).toBe(2);

        const res = await NotificacaoService.markAllRead(comprador.id);
        expect(res.atualizadas).toBe(2);
        expect(await NotificacaoService.unreadCount(comprador.id)).toBe(0);

        // Re-running markAllRead when nothing is unread reports 0.
        const noop = await NotificacaoService.markAllRead(comprador.id);
        expect(noop.atualizadas).toBe(0);
    });
});

describe('RealtimeBus — fan-in/fan-out (Phase 11c)', () => {
    it('multiple subscribers for the same user all receive the event', async () => {
        const a: any[] = [];
        const b: any[] = [];
        const unsubA = RealtimeBus.subscribe('user-x', (p) => a.push(p));
        const unsubB = RealtimeBus.subscribe('user-x', (p) => b.push(p));

        RealtimeBus.emit('user-x', 'notificacao', { i: 1 });
        expect(a.length).toBe(1);
        expect(b.length).toBe(1);

        unsubA();
        RealtimeBus.emit('user-x', 'notificacao', { i: 2 });
        // Only B still listens; A unsubscribed cleanly.
        expect(a.length).toBe(1);
        expect(b.length).toBe(2);

        unsubB();
        expect(RealtimeBus.listenerCount('user-x')).toBe(0);
    });

    it('emit on a user-id with no subscribers is a silent no-op (never throws)', () => {
        expect(() => RealtimeBus.emit('nobody-home', 'notificacao', { x: 1 })).not.toThrow();
        expect(RealtimeBus.listenerCount('nobody-home')).toBe(0);
    });
});

// Comprar exige CPF (2026-11-22): fica gravado no pedido para a nota e a
// declaração de quem vende, e continua lá depois que a conta é apagada.
describe('Checkout exige CPF do comprador e grava no pedido', () => {
    it('recusa sem CPF; com CPF, o pedido guarda o número, mostra aos dois lados, sai na planilha e no resumo do ano, e sobrevive à exclusão da conta', async () => {
        const { UserService } = await import('../../src/services/user/userService');
        const semCpf = await createUserWithPassword({ email: `sem-cpf-${Date.now()}@example.com`, senha: 'Senha@123', email_validado: true, cpf: false });
        try {
            const endereco = await enderecoNoMunicipioPadrao(semCpf.id);
            const p = await novoProduto();
            const pedido = { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: endereco.id };
            await expect(CompraService.create(semCpf.id, pedido)).rejects.toThrow(/CPF/);
            await expect(CompraService.createFromCart(semCpf.id, [{ produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1 }], endereco.id)).rejects.toThrow(/CPF/);

            await prisma.usuario.update({ where: { id: semCpf.id }, data: { cpf: '52998224725' } });
            const compra: any = await CompraService.create(semCpf.id, pedido);
            expect(compra.comprador_cpf).toBe('529.982.247-25');
            const venda: any = await CompraService.getById(compra.id, vendedor.id);
            expect(venda.comprador_cpf).toBe('529.982.247-25');
            const linha = await prisma.compra.findUnique({ where: { id: compra.id }, select: { comprador_documento: true } });
            expect(linha?.comprador_documento).toBe('52998224725');

            // Pago: entra na planilha (com o CPF) e no resumo do ano.
            await prisma.compra.update({ where: { id: compra.id }, data: { status: 'pago', paid_at: new Date() } });
            const de = new Date(Date.now() - 3600_000); const ate = new Date(Date.now() + 3600_000);
            const csv = (await CompraService.linhasCsvVendas(vendedor.id, null, de, ate)).find((l) => l.pedido_id === compra.id);
            expect(csv?.comprador_documento).toBe('529.982.247-25');
            const ano = new Date(Date.now() - 3 * 3600_000).getUTCFullYear();
            const mes = new Date(Date.now() - 3 * 3600_000).getUTCMonth();
            const antes = await CompraService.resumoFiscalVendas(vendedor.id, null, ano);
            expect(antes.meses).toHaveLength(12);
            expect(antes.meses[mes].vendas).toBeGreaterThanOrEqual(1);
            expect(antes.total.recebido).toBeCloseTo(antes.meses.reduce((s, m) => s + m.recebido, 0), 2);
            expect(antes.total.liquido).toBeCloseTo(antes.total.recebido - antes.total.devolvido, 2);
            // Reembolsado: continua no "recebido", passa a contar em "devolvido".
            await prisma.compra.update({ where: { id: compra.id }, data: { status: 'reembolsado' } });
            const depois = await CompraService.resumoFiscalVendas(vendedor.id, null, ano);
            expect(depois.meses[mes].devolvidas).toBe(antes.meses[mes].devolvidas + 1);
            expect(depois.total.recebido).toBeCloseTo(antes.total.recebido, 2);
            await prisma.compra.update({ where: { id: compra.id }, data: { status: 'pago' } });

            // Conta apagada: a venda continua com quem vendeu, com o CPF do
            // pedido; o nome vira "Conta removida" e o CPF sai do cadastro.
            await UserService.deleteUser(semCpf.id);
            const aposExclusao: any = await CompraService.getById(compra.id, vendedor.id);
            expect(aposExclusao.comprador_cpf).toBe('529.982.247-25');
            expect(aposExclusao.comprador?.nome).toBe('Conta removida');
            expect((await prisma.usuario.findUnique({ where: { id: semCpf.id }, select: { cpf: true } }))?.cpf).toBeNull();
            const csvDepois = (await CompraService.linhasCsvVendas(vendedor.id, null, de, ate)).find((l) => l.pedido_id === compra.id);
            expect(csvDepois?.comprador_documento).toBe('529.982.247-25');
        } finally {
            await cleanMarketplace([semCpf.id]);
            await prisma.usuarioWhatsapp.deleteMany({ where: { usuario_id: semCpf.id } });
            await prisma.usuario.delete({ where: { id: semCpf.id } }).catch(() => {});
        }
    });
});

// Comprar exige nome (2026-11-22): conta criada por e-mail nasce sem nome. A
// garantia é do servidor — o modal do carrinho só pede; quem monta o POST à
// mão também é recusado.
describe('Checkout exige nome do comprador', () => {
    it('recusa a compra de quem não tem nome (ou só espaços) e aceita depois de preencher', async () => {
        const semNome = await createUserWithPassword({ email: `sem-nome-${Date.now()}@example.com`, senha: 'Senha@123', email_validado: true, nome: false });
        try {
            const endereco = await enderecoNoMunicipioPadrao(semNome.id);
            const p = await novoProduto();
            const pedido = { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: endereco.id };
            await expect(CompraService.create(semNome.id, pedido)).rejects.toThrow(/nome/);
            await expect(CompraService.createFromCart(semNome.id, [{ produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1 }], endereco.id)).rejects.toThrow(/nome/);
            await prisma.usuarioNome.create({ data: { usuario_id: semNome.id, nome: '   ' } });
            await expect(CompraService.createFromCart(semNome.id, [{ produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1 }], endereco.id)).rejects.toThrow(/nome/);
            await prisma.usuarioNome.create({ data: { usuario_id: semNome.id, nome: 'Maria da Feira', timestamp: new Date(Date.now() + 1000) } });
            const [compra]: any[] = await CompraService.createFromCart(semNome.id, [{ produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1 }], endereco.id);
            const venda: any = await CompraService.getById(compra.id, vendedor.id);
            expect(venda.comprador?.nome).toBe('Maria da Feira');
        } finally {
            await cleanMarketplace([semNome.id]);
            await prisma.usuarioWhatsapp.deleteMany({ where: { usuario_id: semNome.id } });
            await prisma.usuario.delete({ where: { id: semNome.id } }).catch(() => {});
        }
    });
});

// Comprar exige WhatsApp (2026-10-11): sem chat interno, é por ele que o
// vendedor combina a entrega. O usuário de teste padrão já nasce com um
// (testHelpers); este nasce sem.
describe('Checkout exige WhatsApp do comprador', () => {
    it('recusa a compra de quem não cadastrou WhatsApp e aceita depois de cadastrar', async () => {
        const semZap = await createUserWithPassword({ email: `sem-zap-${Date.now()}@example.com`, senha: 'Senha@123', email_validado: true, whatsapp: false });
        try {
            const endereco = await enderecoNoMunicipioPadrao(semZap.id);
            const p = await novoProduto();
            await expect(CompraService.create(semZap.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: endereco.id }))
                .rejects.toThrow(/WhatsApp/);
            await prisma.usuarioWhatsapp.create({ data: { usuario_id: semZap.id, whatsapp_number: '5543999990001', publico: false, added_by: semZap.id } });
            const compra: any = await CompraService.create(semZap.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: endereco.id });
            // Os dois lados do pedido recebem o WhatsApp um do outro.
            expect(compra.contato_whatsapp_comprador).toBe('5543999990001');
            const venda: any = await CompraService.getById(compra.id, vendedor.id);
            expect(venda.contato_whatsapp_comprador).toBe('5543999990001');
        } finally {
            await cleanMarketplace([semZap.id]);
            await prisma.usuarioWhatsapp.deleteMany({ where: { usuario_id: semZap.id } });
            await prisma.usuario.delete({ where: { id: semZap.id } }).catch(() => {});
        }
    });
});
