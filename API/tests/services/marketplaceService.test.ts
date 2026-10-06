import { describe, it, expect, beforeAll, beforeEach, afterAll, jest } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { TestSetup } from '../setup';
import { ProdutoVendaService } from '../../src/services/marketplace/produtoVendaService';
import { AtividadeService } from '../../src/services/atividade/atividadeService';
import { CompraService } from '../../src/services/marketplace/compraService';
import { CarrinhoService } from '../../src/services/marketplace/carrinhoService';
import { AvaliacaoService } from '../../src/services/marketplace/avaliacaoService';
import { AvaliacaoVendedorService } from '../../src/services/marketplace/avaliacaoVendedorService';
import { NotificacaoService } from '../../src/services/marketplace/notificacaoService';
import { ChatService } from '../../src/services/marketplace/chatService';
import { RealtimeBus } from '../../src/services/marketplace/realtimeBus';
import { EfiPixService } from '../../src/services/marketplace/efiPixService';
import request from 'supertest';
import { app } from '../test-app';

// ── About this suite ─────────────────────────────────────────────────────────
// Runs against the real test database. EFI PIX is mocked (no credentials/network)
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
    // conversa cascades mensagem; participants drop when the user does.
    await prisma.conversa.deleteMany({
        where: { OR: [{ usuario_comprador_id: { in: ids } }, { usuario_vendedor_id: { in: ids } }] },
    });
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
    await CompraService.handleWebhook({ pix: [{ txid: compra.pix!.txid! }] });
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

beforeAll(async () => {
    vendedor = await createUserWithPassword({ email: `vend-${randomUUID()}@example.com`, senha: 'Senha123!' });
    comprador = await createUserWithPassword({ email: `comp-${randomUUID()}@example.com`, senha: 'Senha123!' });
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
    // EFI mocked (restoreMocks:true → must re-spy each test).
    jest.spyOn(EfiPixService, 'createCharge').mockImplementation((async (a: any) => ({
        txid: 'tx' + randomUUID().replace(/-/g, ''),
        locId: null,
        pixCopiaCola: '00020126BRPIX' + a.valorCentavos,
        qrcodeImagem: null,
        expiracaoSegundos: 3600,
    })) as any);
    jest.spyOn(EfiPixService, 'isCharguePaid').mockResolvedValue(true as any);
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
        await CompraService.handleWebhook({ pix: [{ txid: compra.pix!.txid! }] });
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
    // o botão do card cai no chat interno.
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

        it('Correios mantém o anúncio visível fora da área', async () => {
            // Peso obrigatório em anúncio enviável — o frete é cotado por ele.
            const p = await novoProduto({ enviavel_correios: true, peso_gramas: 350 });
            await prisma.usuario.update({ where: { id: vendedor.id }, data: { envio_correios: true } });

            const outraCidade = await ProdutoVendaService.search({
                comprador: { localidade: 'Belo Horizonte', uf: 'MG', ibge_code: '3106200' },
            });
            const achado = outraCidade.items.find((x) => x.id === p.id) as any;
            expect(achado).toBeTruthy();
            expect(achado.entrega_correios_disponivel).toBe(true);
            expect(achado.entrega_retirada_disponivel).toBe(false);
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
            tipo: 'plantio', especie_nome_cientifico: 'Zea mays', data: '2026-01-10',
        });
        const p = await novoProduto({ atividade_ids: [plantio.id] } as any);
        expect((p as any).atividade_ids).toEqual([plantio.id]);
        expect((p as any).atividades?.[0]?.id).toBe(plantio.id);
        expect((p as any).atividades?.[0]?.tipo).toBe('plantio');
        // Linking must make the record viewable to buyers (non-owners).
        const after = await prisma.atividade.findUnique({ where: { id: plantio.id }, select: { visibility: true } });
        expect(after?.visibility).toBe('public');
    });

    it('rejects linking an atividade the seller does not manage', async () => {
        const outro = await createUserWithPassword({ email: `outro-${randomUUID()}@example.com`, senha: 'Senha123!' });
        try {
            const alheio: any = await AtividadeService.create(outro.id, { tipo: 'plantio', especie_nome_cientifico: 'Phaseolus vulgaris' });
            await expect(novoProduto({ atividade_ids: [alheio.id] } as any)).rejects.toThrow();
        } finally {
            await prisma.usuario.deleteMany({ where: { id: outro.id } });
        }
    });

    it('update links and then unlinks a colheita (legacy single `atividade_id` still accepted)', async () => {
        const colheita: any = await AtividadeService.create(vendedor.id, { tipo: 'colheita', especie_nome_cientifico: 'Cucurbita moschata' });
        const p = await novoProduto();
        await ProdutoVendaService.update(p.id, vendedor.id, { atividade_id: colheita.id } as any);
        let r: any = await ProdutoVendaService.getById(p.id);
        expect(r.atividade_ids).toEqual([colheita.id]);
        expect(r.atividades?.[0]?.rotulo).toBe('Colheita');
        await ProdutoVendaService.update(p.id, vendedor.id, { atividade_id: null } as any);
        r = await ProdutoVendaService.getById(p.id);
        expect(r.atividade_ids).toEqual([]);
        expect(r.atividades).toEqual([]);
    });

    it('links more than one atividade (plantio + colheita + fabricação), diffs on update and logs each change', async () => {
        const plantio: any = await AtividadeService.create(vendedor.id, { tipo: 'plantio', especie_nome_cientifico: 'Manihot esculenta', data: '2026-02-01' });
        const colheita: any = await AtividadeService.create(vendedor.id, { tipo: 'colheita', origem_id: plantio.id });
        const fab: any = await AtividadeService.create(vendedor.id, { tipo: 'fabricacao', origem_id: colheita.id, subtipo: 'farinha' });
        const p: any = await novoProduto({ atividade_ids: [plantio.id, colheita.id] } as any);
        expect(p.atividade_ids).toEqual([plantio.id, colheita.id]);
        expect(p.atividades.map((a: any) => a.tipo)).toEqual(['plantio', 'colheita']);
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
        expect(vinc).toEqual(['colheita', 'fabricacao', 'plantio']);
        expect(desv).toEqual(['plantio']);
    });

    it('links a fabricação (with its origem chain) and exposes lote/taxa', async () => {
        const colheita: any = await AtividadeService.create(vendedor.id, { tipo: 'colheita', especie_nome_cientifico: 'Solanum lycopersicum' });
        const proc: any = await AtividadeService.create(vendedor.id, {
            tipo: 'fabricacao', origem_id: colheita.id, subtipo: 'fermentacao', taxa_germinacao: 95, lote: 'L1',
        });
        const p: any = await novoProduto({ atividade_ids: [proc.id] } as any);
        expect(p.atividades?.[0]?.rotulo).toBe('Fabricação (fermentacao)');
        expect(Number(p.atividades?.[0]?.taxa_germinacao)).toBe(95);
        expect(p.atividades?.[0]?.lote).toBe('L1');
        const after = await prisma.atividade.findUnique({ where: { id: proc.id }, select: { visibility: true, origem_id: true } });
        expect(after?.visibility).toBe('public');
        expect(after?.origem_id).toBe(colheita.id);
    });
});

describe('AtividadeService (fabricação)', () => {
    it('creates a fabricação under a colheita and inherits its espécie', async () => {
        const colheita: any = await AtividadeService.create(vendedor.id, { tipo: 'colheita', especie_nome_cientifico: 'Zea mays' });
        const proc: any = await AtividadeService.create(vendedor.id, {
            tipo: 'fabricacao', origem_id: colheita.id, subtipo: 'secagem', taxa_germinacao: 88, lote: 'Z-1',
        });
        expect(proc.origem_id).toBe(colheita.id);
        expect(proc.especie_id).toBe(colheita.especie_id);
        expect(Number(proc.taxa_germinacao)).toBe(88);
        expect(proc.visibility).toBe('private');
        expect(proc.rotulo).toBe('Fabricação (secagem)');
    });

    it('lists derivadas of a colheita and rejects an out-of-range germination rate', async () => {
        const colheita: any = await AtividadeService.create(vendedor.id, { tipo: 'colheita', especie_nome_cientifico: 'Phaseolus vulgaris' });
        const proc: any = await AtividadeService.create(vendedor.id, { tipo: 'fabricacao', origem_id: colheita.id, subtipo: 'limpeza' });
        const list = await AtividadeService.listDerivadas(vendedor.id, colheita.id);
        expect(list.some((x: any) => x.id === proc.id)).toBe(true);
        await expect(AtividadeService.create(vendedor.id, {
            tipo: 'fabricacao', origem_id: colheita.id, taxa_germinacao: 150,
        })).rejects.toThrow();
        await expect(AtividadeService.create(vendedor.id, { tipo: 'outro' as any })).rejects.toThrow();
    });

    it('soft-deletes a fabricação (drops it from listDerivadas) and patches fields', async () => {
        const colheita: any = await AtividadeService.create(vendedor.id, { tipo: 'colheita', especie_nome_cientifico: 'Daucus carota' });
        const proc: any = await AtividadeService.create(vendedor.id, { tipo: 'fabricacao', origem_id: colheita.id, subtipo: 'tratamento' });
        const patched: any = await AtividadeService.update(proc.id, vendedor.id, { lote: 'B2', quantidade: '3.5' });
        expect(patched.lote).toBe('B2');
        expect(Number(patched.quantidade)).toBe(3.5);
        await AtividadeService.remove(proc.id, vendedor.id);
        const list = await AtividadeService.listDerivadas(vendedor.id, colheita.id);
        expect(list.some((x: any) => x.id === proc.id)).toBe(false);
        await AtividadeService.restore(proc.id, vendedor.id);
        expect((await AtividadeService.listDerivadas(vendedor.id, colheita.id)).some((x: any) => x.id === proc.id)).toBe(true);
    });
});

describe('CompraService + PIX', () => {
    it('creates an order with a PIX charge and shows it to buyer and seller', async () => {
        const p = await novoProduto();
        const compra = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 2, endereco_id: enderecoComprador.id });

        expect(compra.total).toBe(21);
        expect(compra.status).toBe('pending');
        expect(compra.pix?.copia_cola).toContain('BRPIX');
        expect(compra.pix?.qr_code_base64).toMatch(/^data:image\/png;base64,/);

        expect((await CompraService.listMine(comprador.id)).some((c) => c.id === compra.id)).toBe(true);
        expect((await CompraService.listSales(vendedor.id)).some((c) => c.id === compra.id)).toBe(true);
    });

    it('forbids buying your own product', async () => {
        const p = await novoProduto();
        await expect(CompraService.create(vendedor.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: enderecoComprador.id })).rejects.toThrow();
    });

    it('webhook marks the order paid and decrements stock (idempotent)', async () => {
        const p = await novoProduto();
        const compra = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 2, endereco_id: enderecoComprador.id });
        const txid = compra.pix!.txid!;

        const r1 = await CompraService.handleWebhook({ pix: [{ txid }] });
        expect(r1.confirmados).toBe(1);

        const paid = await CompraService.getById(compra.id, comprador.id);
        expect(paid.status).toBe('pago');
        expect(paid.pix?.status).toBe('paid');
        expect((await ProdutoVendaService.getById(p.id)).quantidade_disponivel_total).toBe(3);

        // Re-delivery is a no-op.
        const r2 = await CompraService.handleWebhook({ pix: [{ txid }] });
        expect(r2.confirmados).toBe(0);
    });

    it('runs the seller workflow and allows cancelling an unpaid order', async () => {
        const p = await novoProduto();
        const compra = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: enderecoComprador.id });

        // As etapas da vendedora só começam depois do pagamento (ALT-4).
        await expect(CompraService.marcarSeparado(compra.id, vendedor.id)).rejects.toThrow(/não se aplica/i);
        await expect(CompraService.marcarEntregue(compra.id, vendedor.id)).rejects.toThrow(/não se aplica/i);
        await CompraService.handleWebhook({ pix: [{ txid: compra.pix!.txid! }] });

        expect((await CompraService.marcarSeparado(compra.id, vendedor.id)).status).toBe('separado');
        expect((await CompraService.marcarConferido(compra.id, vendedor.id)).status).toBe('conferido');
        expect((await CompraService.marcarEntregue(compra.id, vendedor.id)).status).toBe('entregue');

        const outra = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: enderecoComprador.id });
        expect((await CompraService.cancelar(outra.id, comprador.id)).status).toBe('cancelado');
    });

    it('records a status event for every transition and supports undo (reverter)', async () => {
        const p = await novoProduto();
        const compra = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: enderecoComprador.id });
        await CompraService.handleWebhook({ pix: [{ txid: compra.pix!.txid! }] });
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
        // The payment event is system-driven (PIX webhook), so it has no actor.
        expect(eventos.find((e) => e.acao === 'pagar')?.ator_id).toBeNull();

        // getById exposes the same ordered timeline to buyer/seller clients.
        const payload: any = await CompraService.getById(compra.id, vendedor.id);
        expect(payload.eventos.map((e: any) => e.acao)).toEqual(['criar', 'pagar', 'separar', 'conferir', 'reverter', 'conferir', 'entregar']);
    });

    it('refuses to undo a webhook-confirmed pago, and only the seller may undo', async () => {
        const p = await novoProduto();
        const compra = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: enderecoComprador.id });
        await CompraService.handleWebhook({ pix: [{ txid: compra.pix!.txid! }] });

        // pago by webhook belongs to the PSP — only a MANUAL baixa can be undone.
        await expect(CompraService.reverterStatus(compra.id, vendedor.id)).rejects.toThrow(/banco/i);

        // After advancing, a non-seller cannot undo.
        await CompraService.marcarSeparado(compra.id, vendedor.id);
        await expect(CompraService.reverterStatus(compra.id, comprador.id)).rejects.toThrow();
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

        // Antes de cancelar, a cobrança é relida no PSP: aqui ela não foi paga.
        jest.spyOn(EfiPixService, 'isCharguePaid').mockResolvedValue(false as any);
        const muitoDepois = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
        const { expirados } = await CompraService.expirarPedidosNaoPagos(muitoDepois);
        expect(expirados).toBeGreaterThanOrEqual(1);

        const row = await prisma.compra.findUnique({ where: { id: compra.id }, select: { status: true } });
        expect(row?.status).toBe('cancelado');
        const afterRefresh: any = await ProdutoVendaService.getById(p.id);
        expect(afterRefresh.quantidade_disponivel_total).toBe(1);
    });

    // Webhook perdido: a cobrança venceu no nosso relógio mas consta paga no
    // PSP. A varredura confirma o pedido em vez de cancelar o que foi pago.
    it('expirarPedidosNaoPagos confirms (never cancels) an order whose charge reads as paid', async () => {
        const p = await novoProduto({ quantidade_disponivel: 1 });
        const compra: any = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: enderecoComprador.id });

        const muitoDepois = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
        const { expirados } = await CompraService.expirarPedidosNaoPagos(muitoDepois);
        expect(expirados).toBe(0);

        const row = await prisma.compra.findUnique({ where: { id: compra.id }, select: { status: true, paid_at: true } });
        expect(row?.status).toBe('pago');
        expect(row?.paid_at).not.toBeNull();
    });

    // Sem resposta do PSP não se cancela às cegas: fica para a próxima rodada.
    it('expirarPedidosNaoPagos leaves the order alone when the PSP cannot be read', async () => {
        const p = await novoProduto({ quantidade_disponivel: 1 });
        const compra: any = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: enderecoComprador.id });

        jest.spyOn(EfiPixService, 'isCharguePaid').mockRejectedValue(new Error('PSP fora do ar'));
        const muitoDepois = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
        const { expirados } = await CompraService.expirarPedidosNaoPagos(muitoDepois);
        expect(expirados).toBe(0);

        const row = await prisma.compra.findUnique({ where: { id: compra.id }, select: { status: true } });
        expect(row?.status).toBe('pending');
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
            // Same limit on the cart checkout.
            await expect(
                CompraService.createFromCart(comprador.id, [{ produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1 }], enderecoComprador.id),
            ).rejects.toThrow(/aguardando pagamento/i);

            // Paying one frees a slot…
            await CompraService.handleWebhook({ pix: [{ txid: a.pix!.txid! }] });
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

describe('Commission split (Phase 5)', () => {
    it('stores the seller/platform split from MARKETPLACE_COMMISSION_PCT', async () => {
        const p = await novoProduto({ preco: 100, quantidade_disponivel: 5 });
        process.env.MARKETPLACE_COMMISSION_PCT = '10';
        let compra;
        try {
            compra = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: enderecoComprador.id });
        } finally {
            delete process.env.MARKETPLACE_COMMISSION_PCT;
        }
        const pag = await prisma.pagamentoPix.findUnique({
            where: { compra_id: compra.id },
            select: { seller_amount: true, platform_amount: true, splits: true },
        });
        expect(Number(pag?.platform_amount)).toBe(10);
        expect(Number(pag?.seller_amount)).toBe(90);
        expect((pag?.splits as any)?.commission_pct).toBe(10);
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
        await prisma.usuario.update({ where: { id: vendedor2.id }, data: { retirada_local: true } });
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
            expect(fromV1.pix?.copia_cola).toContain('BRPIX');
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

    it('checkout removes the purchased lines from the cart and leaves the rest', async () => {
        // Linha paga que ficava no carrinho era caminho para gerar um segundo
        // Pix do mesmo pedido — agora o servidor a apaga na transação do checkout.
        const pago = await novoProduto({ preco: 10, quantidade_disponivel: 5 });
        const fica = await novoProduto({ preco: 4, quantidade_disponivel: 5 });
        await CarrinhoService.setItem(comprador.id, pago.default_tipo_id, 2);
        await CarrinhoService.setItem(comprador.id, fica.default_tipo_id, 1);

        await CompraService.createFromCart(comprador.id, [
            { produto_unidade_tipo_id: pago.default_tipo_id, quantidade: 2 },
        ], enderecoComprador.id);

        const cart = await CarrinhoService.get(comprador.id);
        expect(cart.map((i) => i.variante.id)).toEqual([fica.default_tipo_id]);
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
        await CompraService.handleWebhook({ pix: [{ txid: compra.pix!.txid, endToEndId: 'E1' }] });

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

describe('EFI webhook authorization (Phase 10)', () => {
    it('accepts any when no secret is configured, enforces match when set', () => {
        delete process.env.EFI_WEBHOOK_SECRET;
        expect(EfiPixService.isWebhookAuthorized(null)).toBe(true);
        expect(EfiPixService.isWebhookAuthorized('anything')).toBe(true);

        process.env.EFI_WEBHOOK_SECRET = 's3cr3t';
        try {
            expect(EfiPixService.isWebhookAuthorized('s3cr3t')).toBe(true);
            expect(EfiPixService.isWebhookAuthorized('wrong')).toBe(false);
            expect(EfiPixService.isWebhookAuthorized(null)).toBe(false);
        } finally {
            delete process.env.EFI_WEBHOOK_SECRET;
        }
    });
});

describe('Refund (Phase 9)', () => {
    it('refunds a paid order: marks refunded, restocks, seller-only, idempotent', async () => {
        jest.spyOn(EfiPixService, 'refund').mockResolvedValue({ id: 'rf' + randomUUID().replace(/-/g, ''), status: 'DEVOLVIDO' } as any);

        const p = await novoProduto({ quantidade_disponivel: 5 });
        const compra = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 2, endereco_id: enderecoComprador.id });
        await CompraService.handleWebhook({ pix: [{ txid: compra.pix!.txid, endToEndId: 'E12345678' }] });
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
        jest.spyOn(EfiPixService, 'refund').mockResolvedValue({ id: 'rf', status: 'DEVOLVIDO' } as any);
        const p = await novoProduto();
        const compra = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: enderecoComprador.id });
        await expect(CompraService.refund(compra.id, vendedor.id)).rejects.toThrow();
    });
});

describe('Non-delivery dispute (Phase 8)', () => {
    it('lets the buyer flag an item as not delivered after delivery', async () => {
        const p = await novoProduto();
        const compra = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: enderecoComprador.id });
        await CompraService.handleWebhook({ pix: [{ txid: compra.pix!.txid }] });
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
        await CompraService.handleWebhook({ pix: [{ txid: compra.pix!.txid }] });
        // Método correios estampado direto: o que está em teste é o anexo, não a cotação.
        await prisma.compra.update({ where: { id: compra.id }, data: { frete_metodo: 'correios', frete_valor: 25 } });
        return compra;
    }
    const DATA_URI = 'data:image/png;base64,iVBORw0KGgo=';
    async function imagemDe(userId: string, url = DATA_URI) {
        return prisma.imagem.create({ data: { imagem_url: url, uploaded_by: userId, mime_type: 'image/png' } });
    }

    it('a baixa Correios exige valor pago E recibo anexado', async () => {
        const compra = await compraCorreiosPaga();
        await CompraService.marcarSeparado(compra.id, vendedor.id);
        await CompraService.marcarConferido(compra.id, vendedor.id);
        // Sem rastreio → recusa; sem valor → recusa; sem recibo → recusa; nada mudou.
        await expect(CompraService.marcarEntregue(compra.id, vendedor.id)).rejects.toThrow(/rastreio/);
        await expect(CompraService.marcarEntregue(compra.id, vendedor.id, 'AA123456789BR')).rejects.toThrow(/pagou nos Correios/);
        await expect(CompraService.marcarEntregue(compra.id, vendedor.id, 'AA123456789BR', 18.5)).rejects.toThrow(/comprovante/i);
        expect((await prisma.compra.findUnique({ where: { id: compra.id }, select: { status: true, frete_rastreio: true } })))
            .toEqual({ status: 'conferido', frete_rastreio: null });
        // Com o recibo no pedido, fecha — e grava rastreio + valor.
        const img = await imagemDe(vendedor.id);
        await CompraService.anexarComprovanteFrete(compra.id, vendedor.id, img.id);
        expect((await CompraService.marcarEntregue(compra.id, vendedor.id, 'AA123456789BR', 18.5)).status).toBe('entregue');
        expect((await prisma.compra.findUnique({ where: { id: compra.id }, select: { frete_rastreio: true } }))?.frete_rastreio).toBe('AA123456789BR');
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
        await CompraService.marcarEntregue(compra.id, vendedor.id, 'AA123456789BR', 18.5);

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

        // O arquivo sai pelo proxy: vendedor lê; comprador não (é conta interna da entrega).
        const arq = await CompraService.getComprovanteFreteArquivo(compra.id, vendedor.id);
        expect(arq.contentType).toBe('image/png');
        expect(arq.buffer?.length).toBeGreaterThan(0);
        await expect(CompraService.getComprovanteFreteArquivo(compra.id, comprador.id)).rejects.toThrow(/acesso/);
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

describe('Chat (Phase 11b)', () => {
    it('getOrCreate is participant-only and idempotent per order', async () => {
        const p = await novoProduto();
        const compra = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: enderecoComprador.id });

        // Buyer creates it; seller's subsequent call returns the same thread.
        const c1 = await ChatService.getOrCreateConversa(compra.id, comprador.id);
        const c2 = await ChatService.getOrCreateConversa(compra.id, vendedor.id);
        expect(c1.id).toBe(c2.id);
        // Each side sees the *other* participant in `outro_participante`.
        expect(c1.outro_participante?.id).toBe(vendedor.id);
        expect(c2.outro_participante?.id).toBe(comprador.id);

        // Non-participant is rejected even with a valid compraId.
        const estranho = await createUserWithPassword({ email: `est-${randomUUID()}@example.com`, senha: 'Senha123!' });
        try {
            await expect(ChatService.getOrCreateConversa(compra.id, estranho.id)).rejects.toThrow();
        } finally {
            await prisma.usuario.deleteMany({ where: { id: estranho.id } });
        }
    });

    it('send + listMensagens marks the counterpart read and emits nova_mensagem', async () => {
        const p = await novoProduto();
        const compra = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: enderecoComprador.id });
        const conv = await ChatService.getOrCreateConversa(compra.id, comprador.id);

        await ChatService.send(conv.id, comprador.id, 'Oi, posso retirar amanhã?');
        await ChatService.send(conv.id, vendedor.id, 'Claro, te aguardo!');

        // From the seller's perspective: the buyer's message is unread until they
        // open the thread; listing it both returns the page and marks it read.
        expect(await ChatService.unreadTotal(vendedor.id)).toBe(1);
        const msgsForSeller = await ChatService.listMensagens(conv.id, vendedor.id, {});
        expect(msgsForSeller.length).toBe(2);
        expect(await ChatService.unreadTotal(vendedor.id)).toBe(0);

        // The buyer still has the seller's reply as unread (until they list it).
        expect(await ChatService.unreadTotal(comprador.id)).toBe(1);
        await ChatService.listMensagens(conv.id, comprador.id, {});
        expect(await ChatService.unreadTotal(comprador.id)).toBe(0);

        // listConversas surfaces the thread + last-message preview + unread count.
        const threadsForSeller = await ChatService.listConversas(vendedor.id);
        const t = threadsForSeller.find((x) => x.id === conv.id);
        expect(t).toBeTruthy();
        expect(t?.ultima_mensagem?.corpo).toBe('Claro, te aguardo!');
        expect(t?.nao_lidas).toBe(0);

        // Each send emits a `nova_mensagem` notification to the recipient.
        const sellerNotifs = await NotificacaoService.list(vendedor.id, {});
        expect(sellerNotifs.some((n: any) => n.tipo === 'nova_mensagem')).toBe(true);
    });

    it('rejects empty and oversized messages, and non-participants on send', async () => {
        const p = await novoProduto();
        const compra = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: enderecoComprador.id });
        const conv = await ChatService.getOrCreateConversa(compra.id, comprador.id);

        await expect(ChatService.send(conv.id, comprador.id, '   ')).rejects.toThrow();
        await expect(ChatService.send(conv.id, comprador.id, 'x'.repeat(4001))).rejects.toThrow();

        const estranho = await createUserWithPassword({ email: `est-${randomUUID()}@example.com`, senha: 'Senha123!' });
        try {
            await expect(ChatService.send(conv.id, estranho.id, 'oi')).rejects.toThrow();
        } finally {
            await prisma.usuario.deleteMany({ where: { id: estranho.id } });
        }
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
        RealtimeBus.emit('user-1', 'mensagem', { not: 'received' });
        expect(got.length).toBe(1);
    });

    it('a real send fans out to both notificacao and mensagem on the bus', async () => {
        const p = await novoProduto();
        const compra = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: enderecoComprador.id });
        const conv = await ChatService.getOrCreateConversa(compra.id, comprador.id);

        const seen: { event: string; data: any }[] = [];
        const unsub = RealtimeBus.subscribe(vendedor.id, (e) => seen.push(e as any));
        try {
            await ChatService.send(conv.id, comprador.id, 'realtime check');
        } finally {
            unsub();
        }
        expect(seen.find((e) => e.event === 'mensagem')).toBeTruthy();
        expect(seen.find((e) => e.event === 'notificacao')).toBeTruthy();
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

describe('Commission split — 0% default (Phase 5)', () => {
    it('with no MARKETPLACE_COMMISSION_PCT, the platform takes nothing', async () => {
        delete process.env.MARKETPLACE_COMMISSION_PCT;
        const p = await novoProduto({ preco: 50, quantidade_disponivel: 5 });
        const compra = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: enderecoComprador.id });
        const pag = await prisma.pagamentoPix.findUnique({
            where: { compra_id: compra.id },
            select: { seller_amount: true, platform_amount: true, splits: true },
        });
        expect(Number(pag?.platform_amount)).toBe(0);
        expect(Number(pag?.seller_amount)).toBe(50);
        expect((pag?.splits as any)?.commission_pct).toBe(0);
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
        await CompraService.handleWebhook({ pix: [{ txid: compra.pix!.txid }] });
        await CompraService.marcarSeparado(compra.id, vendedor.id);
        await CompraService.marcarConferido(compra.id, vendedor.id);
        await CompraService.marcarEntregue(compra.id, vendedor.id);
        await expect(CompraService.reportarNaoEntregue(compra.id, randomUUID(), comprador.id, 'x')).rejects.toThrow();
    });
});

describe('Reembolso por fora — contestação, E2E e encerramento', () => {
    const E2E_OK = 'E12345678202608211200ABCDEFGHIJK';

    async function pedidoReembolsado(e2e: string | null = null) {
        jest.spyOn(EfiPixService, 'refund').mockResolvedValue({ id: 'rf' + randomUUID().replace(/-/g, ''), status: 'DEVOLVIDO' } as any);
        const p = await novoProduto({ quantidade_disponivel: 3 });
        const compra = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: enderecoComprador.id });
        await CompraService.handleWebhook({ pix: [{ txid: compra.pix!.txid, endToEndId: 'E' + randomUUID().replace(/-/g, '').slice(0, 8) }] });
        const prova = await prisma.imagem.create({ data: { imagem_url: `http://x/${randomUUID()}.jpg`, uploaded_by: vendedor.id, mime_type: 'image/png' } });
        return { compra: await CompraService.refund(compra.id, vendedor.id, prova.id, e2e), prova };
    }

    it('E2E: opcional, normalizado, formato validado, reuso rejeitado', async () => {
        const { compra } = await pedidoReembolsado(null);
        expect(compra.reembolso?.e2e_id).toBeNull();

        // Formato errado não passa.
        const p2 = await novoProduto();
        const c2 = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p2.default_tipo_id, quantidade: 1, endereco_id: enderecoComprador.id });
        await CompraService.handleWebhook({ pix: [{ txid: c2.pix!.txid, endToEndId: 'E-ORIG-' + randomUUID() }] });
        const prova2 = await prisma.imagem.create({ data: { imagem_url: `http://x/${randomUUID()}.jpg`, uploaded_by: vendedor.id } });
        await expect(CompraService.refund(c2.id, vendedor.id, prova2.id, 'abc123')).rejects.toThrow(/E2E/i);
        // Minúsculas + espaços são normalizados.
        const ok = await CompraService.refund(c2.id, vendedor.id, prova2.id, `  ${E2E_OK.toLowerCase()} `);
        expect(ok.reembolso?.e2e_id).toBe(E2E_OK);

        // O mesmo E2E em outro pedido é rejeitado (comprovante reciclado).
        const p3 = await novoProduto();
        const c3 = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p3.default_tipo_id, quantidade: 1, endereco_id: enderecoComprador.id });
        await CompraService.handleWebhook({ pix: [{ txid: c3.pix!.txid, endToEndId: 'E-ORIG-' + randomUUID() }] });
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
        jest.spyOn(EfiPixService, 'refund').mockResolvedValue({ id: 'rf', status: 'DEVOLVIDO' } as any);
        const p = await novoProduto();
        const compra = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: enderecoComprador.id });
        await CompraService.cancelar(compra.id, comprador.id);
        await expect(CompraService.refund(compra.id, vendedor.id)).rejects.toThrow();
    });

    it('cannot refund an order that was already marked entregue', async () => {
        jest.spyOn(EfiPixService, 'refund').mockResolvedValue({ id: 'rf', status: 'DEVOLVIDO' } as any);
        const p = await novoProduto();
        const compra = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: enderecoComprador.id });
        await CompraService.handleWebhook({ pix: [{ txid: compra.pix!.txid, endToEndId: 'E1' }] });
        await CompraService.marcarSeparado(compra.id, vendedor.id);
        await CompraService.marcarConferido(compra.id, vendedor.id);
        await CompraService.marcarEntregue(compra.id, vendedor.id);
        await expect(CompraService.refund(compra.id, vendedor.id)).rejects.toThrow();
    });

    it('requires the original endToEndId from the webhook to refund (PSP configurado)', async () => {
        jest.spyOn(EfiPixService, 'refund').mockResolvedValue({ id: 'rf', status: 'DEVOLVIDO' } as any);
        // O guard do endToEndId só vale quando EXISTE PSP para devolver por
        // ele — sem Efí configurada (o default do ambiente de teste) o refund
        // cai no caminho sem-PSP e fecha como 'MANUAL' de propósito.
        jest.spyOn(EfiPixService, 'isConfigured').mockReturnValue(true);
        const p = await novoProduto();
        const compra = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: enderecoComprador.id });
        // Webhook arrives without an e2e id — that field is what /devolucao expects to anchor to.
        await CompraService.handleWebhook({ pix: [{ txid: compra.pix!.txid }] });
        await expect(CompraService.refund(compra.id, vendedor.id)).rejects.toThrow(/endToEndId/i);
    });
});

describe('Notification fan-out — every emission point (Phase 11a)', () => {
    it('walks an order through the workflow and asserts each side gets the right tipo', async () => {
        const p = await novoProduto();
        const compra = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: enderecoComprador.id });
        await CompraService.handleWebhook({ pix: [{ txid: compra.pix!.txid, endToEndId: 'E1' }] });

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

    it('refund emits pedido_reembolsado to the buyer', async () => {
        jest.spyOn(EfiPixService, 'refund').mockResolvedValue({ id: 'rf' + randomUUID().slice(0,8), status: 'DEVOLVIDO' } as any);
        const p = await novoProduto();
        const compra = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: enderecoComprador.id });
        await CompraService.handleWebhook({ pix: [{ txid: compra.pix!.txid, endToEndId: 'E1' }] });
        const prova = await prisma.imagem.create({ data: { imagem_url: `http://x/${randomUUID()}.jpg`, uploaded_by: vendedor.id } });
        await CompraService.refund(compra.id, vendedor.id, prova.id);

        const buyerNotifs = await NotificacaoService.list(comprador.id, {});
        const aviso = buyerNotifs.find((n: any) => n.tipo === 'pedido_reembolsado' && n.ref_id === compra.id);
        expect(aviso).toBeTruthy();
        // Com o comprovante junto, o aviso já pede a confirmação do comprador.
        expect(aviso?.corpo).toMatch(/comprovante/i);
    });

    it('reportarNaoEntregue emits pedido_nao_entregue to the seller', async () => {
        const p = await novoProduto();
        const compra = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: enderecoComprador.id });
        await CompraService.handleWebhook({ pix: [{ txid: compra.pix!.txid }] });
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

describe('Chat — threads listing & mark-read (Phase 11b)', () => {
    it('listConversas surfaces both sides of a thread with previews + per-side unread', async () => {
        const p = await novoProduto();
        const compra = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: enderecoComprador.id });
        const conv = await ChatService.getOrCreateConversa(compra.id, comprador.id);
        await ChatService.send(conv.id, comprador.id, 'oi');
        await ChatService.send(conv.id, vendedor.id, 'oi de volta');

        const buyerThreads = await ChatService.listConversas(comprador.id);
        const sellerThreads = await ChatService.listConversas(vendedor.id);
        const buyerThread  = buyerThreads.find((x) => x.id === conv.id)!;
        const sellerThread = sellerThreads.find((x) => x.id === conv.id)!;

        // Each side sees the *other* party in `outro_participante`.
        expect(buyerThread.outro_participante?.id).toBe(vendedor.id);
        expect(sellerThread.outro_participante?.id).toBe(comprador.id);

        // The last message is the most recent ('oi de volta'); buyer hasn't opened
        // the thread since the seller's reply, so it counts as unread for them.
        expect(buyerThread.ultima_mensagem?.corpo).toBe('oi de volta');
        expect(buyerThread.nao_lidas).toBe(1);
        // Seller already saw the buyer's message before replying? No — they
        // also haven't called listMensagens, so 'oi' is still unread for them too.
        expect(sellerThread.nao_lidas).toBe(1);
    });

    it('markThreadRead flips only the *other* side\'s messages to lida', async () => {
        const p = await novoProduto();
        const compra = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: enderecoComprador.id });
        const conv = await ChatService.getOrCreateConversa(compra.id, comprador.id);
        await ChatService.send(conv.id, comprador.id, 'mine 1');
        await ChatService.send(conv.id, vendedor.id, 'theirs 1');
        await ChatService.send(conv.id, vendedor.id, 'theirs 2');

        const res = await ChatService.markThreadRead(conv.id, comprador.id);
        expect(res.atualizadas).toBe(2);

        const rows = await prisma.mensagem.findMany({ where: { conversa_id: conv.id } });
        for (const r of rows) {
            if (r.remetente_id === comprador.id) expect(r.lida).toBe(false);
            else expect(r.lida).toBe(true);
        }
    });

    it('listMensagens with `before` walks back through history', async () => {
        const p = await novoProduto();
        const compra = await CompraService.create(comprador.id, { produto_unidade_tipo_id: p.default_tipo_id, quantidade: 1, endereco_id: enderecoComprador.id });
        const conv = await ChatService.getOrCreateConversa(compra.id, comprador.id);
        for (let i = 0; i < 4; i++) await ChatService.send(conv.id, comprador.id, `m${i}`);

        const first = await ChatService.listMensagens(conv.id, comprador.id, { limit: 2 });
        const before = first[1].created_at;
        const next = await ChatService.listMensagens(conv.id, comprador.id, { limit: 10, before: new Date(before) });
        for (const m of next) expect(new Date(m.created_at).getTime()).toBeLessThan(new Date(before).getTime());
    });

    it('rejects starting a chat on an order that has no individual vendedor (group seller)', async () => {
        // Synthesize the un-reachable-by-UI case directly: a compra row whose
        // usuario_vendedor_id is null (would correspond to a grupo seller). The
        // ChatService must refuse rather than create a half-shaped thread.
        const orphan = await prisma.compra.create({
            data: {
                usuario_comprador_id: comprador.id,
                usuario_vendedor_id: null,
                status: 'pending',
                payment_method: 'pix',
                total_amount: 1,
            },
            select: { id: true },
        });
        try {
            await expect(ChatService.getOrCreateConversa(orphan.id, comprador.id)).rejects.toThrow();
        } finally {
            await prisma.compra.delete({ where: { id: orphan.id } });
        }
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
        expect(() => RealtimeBus.emit('nobody-home', 'mensagem', { x: 1 })).not.toThrow();
        expect(RealtimeBus.listenerCount('nobody-home')).toBe(0);
    });
});
