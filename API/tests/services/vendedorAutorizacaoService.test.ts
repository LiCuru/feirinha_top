import { describe, it, expect, beforeAll, beforeEach, afterAll, jest } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { VendedorAutorizacaoService } from '../../src/services/marketplace/vendedorAutorizacaoService';
import { ProdutoVendaService } from '../../src/services/marketplace/produtoVendaService';
import { CompraService } from '../../src/services/marketplace/compraService';
import { GrupoService } from '../../src/services/grupo/grupoService';
import { EfiPixService } from '../../src/services/marketplace/efiPixService';
import { isValidCpf } from '../../src/services/marketplace/marketplaceUtils';

// ── About this suite ─────────────────────────────────────────────────────────
// Covers the seller-onboarding tiers added for the payments MVP:
//   Tier 0 — manual approval queue (usuario_vendedor_autorizacao) gating
//            listing creation (env MARKETPLACE_EXIGIR_VENDEDOR_APROVADO);
//   Tier 1 — Pix key required at checkout (env MARKETPLACE_EXIGIR_PIX_VENDEDOR);
//   grupo split — GrupoService.setComissao feeding CompraService.computeSplit
//            (platform % + grupo % + produtor residual, frozen in pagamento_pix).
// Runs against the real test database; Efí is mocked. The global test env
// turns both gates OFF (tests/test-environment.ts); the gate tests flip them
// ON locally and restore in finally.

// CPF with valid check digits (well-known test number).
const CPF_VALIDO = '52998224725';

let vendedor: any;
let comprador: any;

async function novaImagem(userId: string): Promise<string> {
    const img = await prisma.imagem.create({
        data: { imagem_url: `https://cdn.example.com/${randomUUID()}.jpg`, uploaded_by: userId },
        select: { id: true },
    });
    return img.id;
}

// Toda compra passa pelo FreteService: sem método escolhido o pedido é a
// retirada combinada, que só vale na área atendida pelo dono da venda (o
// grupo num anúncio grupo-branded, senão o vendedor).
let enderecoComprador: string;
const MUNICIPIO = { localidade: 'Belo Horizonte', uf: 'MG', ibge_code: '3106200' };

async function criarEndereco(userId: string, cep: string) {
    const e = await prisma.endereco.create({
        data: { cep, ...MUNICIPIO, created_by: userId },
        select: { id: true },
    });
    await prisma.usuarioEndereco.create({
        data: { usuario_id: userId, endereco_id: e.id, modified_by: userId, modification_type: 'CREATE' },
    });
    return e.id;
}

/** Grupo com endereço no município do comprador e retirada ligada. */
async function habilitarRetiradaDoGrupo(grupoId: string, userId: string) {
    const e = await prisma.endereco.create({
        data: { cep: '30110-003', ...MUNICIPIO, created_by: userId },
        select: { id: true },
    });
    await prisma.grupoEndereco.create({
        data: { grupo_id: grupoId, endereco_id: e.id, principal: true, created_by: userId },
    });
    await prisma.grupo.update({ where: { id: grupoId }, data: { retirada_local: true } });
}

async function limpar(ids: string[]): Promise<void> {
    if (!ids.length) return;
    await prisma.compra.deleteMany({
        where: { OR: [{ usuario_comprador_id: { in: ids } }, { usuario_vendedor_id: { in: ids } }] },
    });
    await prisma.produtoVenda.deleteMany({ where: { usuario_vendedor_id: { in: ids } } });
    await prisma.produtoUnidade.deleteMany({ where: { created_by: { in: ids } } });
    await prisma.imagem.deleteMany({ where: { uploaded_by: { in: ids } } });
    await prisma.notificacao.deleteMany({ where: { usuario_id: { in: ids } } });
    // usuario_vendedor_autorizacao + vendedor_documento_imagem cascade on user
    // delete, but between tests we clear them explicitly so isApproved resets.
    await prisma.usuarioVendedorAutorizacao.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.usuarioEndereco.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.endereco.deleteMany({ where: { created_by: { in: ids } } });
}

beforeAll(async () => {
    vendedor = await createUserWithPassword({ email: `vaut-vend-${randomUUID()}@example.com`, senha: 'Senha123!' });
    comprador = await createUserWithPassword({ email: `vaut-comp-${randomUUID()}@example.com`, senha: 'Senha123!' });
    await prisma.usuario.update({ where: { id: vendedor.id }, data: { cpf: CPF_VALIDO } });
});

afterAll(async () => {
    await limpar([vendedor.id, comprador.id]);
    await prisma.grupo.deleteMany({ where: { created_by: { in: [vendedor.id, comprador.id] } } });
    await prisma.usuario.deleteMany({ where: { id: { in: [vendedor.id, comprador.id] } } });
});

beforeEach(async () => {
    await limpar([vendedor.id, comprador.id]);
    await criarEndereco(vendedor.id, '30110-002');
    enderecoComprador = await criarEndereco(comprador.id, '30110-001');
    await prisma.usuario.update({ where: { id: vendedor.id }, data: { retirada_local: true } });
    // restoreMocks: true → re-spy every test.
    jest.spyOn(EfiPixService, 'createCharge').mockImplementation((async (a: any) => ({
        txid: 'tx' + randomUUID().replace(/-/g, ''),
        locId: null,
        pixCopiaCola: '00020126BRPIX' + a.valorCentavos,
        qrcodeImagem: null,
        expiracaoSegundos: 3600,
    })) as any);
});

describe('isValidCpf', () => {
    it('accepts a well-formed CPF (punctuated or bare) and rejects bad digits', () => {
        expect(isValidCpf(CPF_VALIDO)).toBe(true);
        expect(isValidCpf('529.982.247-25')).toBe(true);
        expect(isValidCpf('52998224724')).toBe(false); // wrong check digit
        expect(isValidCpf('11111111111')).toBe(false); // repeated digits
        expect(isValidCpf('123')).toBe(false);
        expect(isValidCpf(null)).toBe(false);
    });
});

describe('VendedorAutorizacaoService — fila de aprovação (Tier 0)', () => {
    it('rejects a request from a user without a valid CPF on file', async () => {
        const semCpf = await createUserWithPassword({ email: `nocpf-${randomUUID()}@example.com`, senha: 'Senha123!' });
        try {
            await expect(
                VendedorAutorizacaoService.request(semCpf.id, { documentos: [{ imagem_id: randomUUID() }] }),
            ).rejects.toThrow(/CPF válido/);
        } finally {
            await prisma.usuario.delete({ where: { id: semCpf.id } });
        }
    });

    it('rejects a request without documents', async () => {
        await expect(VendedorAutorizacaoService.request(vendedor.id, { documentos: [] }))
            .rejects.toThrow(/ao menos um documento/i);
    });

    it('rejects attaching an image the requester does not own', async () => {
        const alheia = await novaImagem(comprador.id);
        await expect(
            VendedorAutorizacaoService.request(vendedor.id, { documentos: [{ imagem_id: alheia }] }),
        ).rejects.toThrow(/você mesmo enviou/i);
    });

    it('request → approve flips isApproved; only one pending at a time', async () => {
        const doc = await novaImagem(vendedor.id);
        const req = await VendedorAutorizacaoService.request(vendedor.id, {
            documentos: [{ imagem_id: doc, descricao: 'CPF' }],
            observacao: 'Quero vender tomates',
        });
        expect(req.status).toBe('pendente');
        expect(req.documentos).toHaveLength(1);
        expect(await VendedorAutorizacaoService.isApproved(vendedor.id)).toBe(false);

        // Second pending request is refused.
        await expect(
            VendedorAutorizacaoService.request(vendedor.id, { documentos: [{ imagem_id: doc }] }),
        ).rejects.toThrow(/aguardando revisão/i);

        const aprovada = await VendedorAutorizacaoService.approve(req.id, comprador.id);
        expect(aprovada.status).toBe('aprovada');
        expect(await VendedorAutorizacaoService.isApproved(vendedor.id)).toBe(true);

        // Requester got the notification.
        const notif = await prisma.notificacao.findFirst({
            where: { usuario_id: vendedor.id, tipo: 'vendedor_autorizado' },
        });
        expect(notif).not.toBeNull();
    });

    it('reject requires a reason and keeps isApproved false; revoke flips an approval back off', async () => {
        const doc = await novaImagem(vendedor.id);
        const req = await VendedorAutorizacaoService.request(vendedor.id, { documentos: [{ imagem_id: doc }] });
        await expect(VendedorAutorizacaoService.reject(req.id, comprador.id, '')).rejects.toThrow(/obrigatório/i);
        await VendedorAutorizacaoService.reject(req.id, comprador.id, 'Documento ilegível');
        expect(await VendedorAutorizacaoService.isApproved(vendedor.id)).toBe(false);

        const doc2 = await novaImagem(vendedor.id);
        const req2 = await VendedorAutorizacaoService.request(vendedor.id, { documentos: [{ imagem_id: doc2 }] });
        await VendedorAutorizacaoService.approve(req2.id, comprador.id);
        expect(await VendedorAutorizacaoService.isApproved(vendedor.id)).toBe(true);
        await VendedorAutorizacaoService.revoke(req2.id, comprador.id, 'Violação dos termos');
        expect(await VendedorAutorizacaoService.isApproved(vendedor.id)).toBe(false);
    });

    it('reactivate reverte a revogação e o histórico guarda cada decisão', async () => {
        const doc = await novaImagem(vendedor.id);
        const req = await VendedorAutorizacaoService.request(vendedor.id, { documentos: [{ imagem_id: doc }] });
        // Só revogada pode ser reativada.
        await expect(VendedorAutorizacaoService.reactivate(req.id, comprador.id, 'x')).rejects.toThrow(/revogada/i);
        await VendedorAutorizacaoService.approve(req.id, comprador.id);
        await VendedorAutorizacaoService.revoke(req.id, comprador.id, 'Violação dos termos');
        await expect(VendedorAutorizacaoService.reactivate(req.id, comprador.id, '')).rejects.toThrow(/obrigatório/i);

        const back = await VendedorAutorizacaoService.reactivate(req.id, comprador.id, 'Violação sanada');
        expect(back.status).toBe('aprovada');
        expect(back.rejection_reason).toBeNull();
        expect(await VendedorAutorizacaoService.isApproved(vendedor.id)).toBe(true);
        expect(back.historico.map((h: any) => h.acao)).toEqual(['aprovada', 'revogada', 'reativada']);
        expect(back.historico[1].motivo).toBe('Violação dos termos');
        expect(back.historico[2].motivo).toBe('Violação sanada');
        expect(back.historico[2].por?.id).toBe(comprador.id);
    });

    it('documentos são RETIDOS após a decisão (não há mais purga — registro de quem vende)', async () => {
        const doc = await novaImagem(vendedor.id);
        const req: any = await VendedorAutorizacaoService.request(vendedor.id, { documentos: [{ imagem_id: doc, descricao: 'RG' }] });
        await VendedorAutorizacaoService.approve(req.id, comprador.id);
        // A máquina de purga saiu — reter é a política (registro de quem vende).
        expect((VendedorAutorizacaoService as any).purgeDocumentos).toBeUndefined();
        const docs = await prisma.vendedorDocumentoImagem.findMany({ where: { autorizacao_id: req.id } });
        expect(docs).toHaveLength(1);
        const img = await prisma.imagem.findUnique({ where: { id: docs[0].imagem_id }, select: { deleted: true } });
        expect(img?.deleted).toBe(false);
    });

    it('gates listing creation when MARKETPLACE_EXIGIR_VENDEDOR_APROVADO=true', async () => {
        const prev = process.env.MARKETPLACE_EXIGIR_VENDEDOR_APROVADO;
        process.env.MARKETPLACE_EXIGIR_VENDEDOR_APROVADO = 'true';
        try {
            await expect(ProdutoVendaService.create(vendedor.id, {
                titulo: 'Tomate',
                unidades_tipo: [{ unidade: 'kg', quantidade_por_unidade: 1, preco: 5, quantidade_inicial: 1 }],
            } as any)).rejects.toThrow(/não foi aprovado/i);

            const doc = await novaImagem(vendedor.id);
            const req = await VendedorAutorizacaoService.request(vendedor.id, { documentos: [{ imagem_id: doc }] });
            await VendedorAutorizacaoService.approve(req.id, comprador.id);

            const p = await ProdutoVendaService.create(vendedor.id, {
                titulo: 'Tomate',
                unidades_tipo: [{ unidade: 'kg', quantidade_por_unidade: 1, preco: 5, quantidade_inicial: 1 }],
            } as any);
            expect((p as any).id).toBeTruthy();
        } finally {
            process.env.MARKETPLACE_EXIGIR_VENDEDOR_APROVADO = prev;
        }
    });

    it('tierStatus reports the full checklist', async () => {
        const t = await VendedorAutorizacaoService.tierStatus(vendedor.id);
        expect(t.anunciar.requisitos.cpf_valido).toBe(true);
        expect(t.anunciar.requisitos.aprovado_como_vendedor).toBe(false);
        expect(t.receber.pix_configurado).toBe(false);
        expect(t.categorias.sementes_crioulas).toBe(false);
        // Gate is off in the test env → anunciar liberado even without approval.
        expect(t.anunciar.aprovacao_exigida).toBe(false);
        // O beforeEach dá endereço ao vendedor — o outro requisito do Tier 0.
        expect(t.anunciar.requisitos.endereco_definido).toBe(true);
        expect(t.anunciar.liberado).toBe(true);
    });

    // Endereço trava o Tier 0 junto com a aprovação: é ele que define a região
    // atendida, e sem isso o anúncio não alcança comprador nenhum.
    it('tierStatus trava anunciar enquanto não houver endereço com município', async () => {
        const semEndereco = await createUserWithPassword({
            email: `vaut-semend-${randomUUID()}@example.com`, senha: 'Senha123!',
        });
        try {
            const antes = await VendedorAutorizacaoService.tierStatus(semEndereco.id);
            expect(antes.anunciar.requisitos.endereco_definido).toBe(false);
            expect(antes.anunciar.liberado).toBe(false);

            await criarEndereco(semEndereco.id, '30110-009');
            const depois = await VendedorAutorizacaoService.tierStatus(semEndereco.id);
            expect(depois.anunciar.requisitos.endereco_definido).toBe(true);
            expect(depois.anunciar.liberado).toBe(true);
        } finally {
            await limpar([semEndereco.id]);
            await prisma.usuario.deleteMany({ where: { id: semEndereco.id } });
        }
    });
});

describe('Split de pagamento — grupo × produtor × plataforma', () => {
    async function novoProdutoDoGrupo(grupoId: string | null = null) {
        const created = await ProdutoVendaService.create(vendedor.id, {
            titulo: 'Cesta da Feira',
            unidades_tipo: [{ unidade: 'unidade', quantidade_por_unidade: 1, preco: 100, quantidade_inicial: 5 }],
        } as any, grupoId);
        // Anúncio de grupo só fica à venda com o endosso do grupo (aprovado_em).
        if (grupoId) {
            await prisma.produtoVenda.update({
                where: { id: (created as any).id },
                data: { aprovado_em: new Date(), aprovado_por: vendedor.id },
            });
        }
        return { produtoId: (created as any).id, tipoId: (created as any).variantes[0].id };
    }

    it('freezes the grupo split (set at the grupo profile) into pagamento_pix', async () => {
        const prevPct = process.env.MARKETPLACE_COMMISSION_PCT;
        process.env.MARKETPLACE_COMMISSION_PCT = '10';
        try {
            const g = await GrupoService.create(vendedor.id, { nome: `Grupo Split ${randomUUID().slice(0, 8)}`, repasse_ciclo: 'semanal', repasse_dia: 5 });
            // Managers set the split on the grupo profile: 20% grupo / 80% produtor.
            await habilitarRetiradaDoGrupo(g.id, vendedor.id);
            const comissao = await GrupoService.setComissao(g.id, vendedor.id, 20);
            expect(comissao.percentual_grupo).toBe(20);
            expect(comissao.percentual_produtor).toBe(80);

            const { tipoId } = await novoProdutoDoGrupo(g.id);
            const compra = await CompraService.create(comprador.id, { produto_unidade_tipo_id: tipoId, endereco_id: enderecoComprador });

            const pag = await prisma.pagamentoPix.findFirst({
                where: { compra: { usuario_comprador_id: comprador.id } },
                orderBy: { created_at: 'desc' },
            });
            expect(pag).not.toBeNull();
            const splits = pag!.splits as any;
            // R$100: plataforma 10, grupo 20, produtor 70 (residual).
            expect(Number(pag!.platform_amount)).toBeCloseTo(10, 2);
            expect(splits.grupo_commission_pct).toBe(20);
            expect(splits.grupo.amount).toBeCloseTo(20, 2);
            expect(splits.produtor.amount).toBeCloseTo(70, 2);
            // seller_amount keeps its historical meaning: everything that is
            // not the platform's (produtor + grupo).
            expect(Number(pag!.seller_amount)).toBeCloseTo(90, 2);
            // No Efí contas configured → ledger split.
            expect(pag!.split_mode).toBe('ledger');
            // The compra carries the grupo lens for the sales partition.
            expect((compra as any).id).toBeTruthy();
            const compraRow = await prisma.compra.findUnique({
                where: { id: (compra as any).id }, select: { grupo_vendedor_id: true },
            });
            expect(compraRow?.grupo_vendedor_id).toBe(g.id);
        } finally {
            process.env.MARKETPLACE_COMMISSION_PCT = prevPct;
        }
    });

    it('personal listings split only produtor × plataforma (no grupo cut)', async () => {
        const prevPct = process.env.MARKETPLACE_COMMISSION_PCT;
        process.env.MARKETPLACE_COMMISSION_PCT = '5';
        try {
            const { tipoId } = await novoProdutoDoGrupo(null);
            await CompraService.create(comprador.id, { produto_unidade_tipo_id: tipoId, endereco_id: enderecoComprador });
            const pag = await prisma.pagamentoPix.findFirst({
                where: { compra: { usuario_comprador_id: comprador.id } },
                orderBy: { created_at: 'desc' },
            });
            const splits = pag!.splits as any;
            expect(splits.grupo).toBeNull();
            expect(Number(pag!.platform_amount)).toBeCloseTo(5, 2);
            expect(splits.produtor.amount).toBeCloseTo(95, 2);
        } finally {
            process.env.MARKETPLACE_COMMISSION_PCT = prevPct;
        }
    });

    it('Tier 1: blocks checkout when the seller has no Pix key (env-gated)', async () => {
        const prev = process.env.MARKETPLACE_EXIGIR_PIX_VENDEDOR;
        process.env.MARKETPLACE_EXIGIR_PIX_VENDEDOR = 'true';
        try {
            const { tipoId } = await novoProdutoDoGrupo(null);
            await expect(CompraService.create(comprador.id, { produto_unidade_tipo_id: tipoId, endereco_id: enderecoComprador }))
                .rejects.toThrow(/chave Pix/i);

            await prisma.usuario.update({ where: { id: vendedor.id }, data: { pix_key: CPF_VALIDO, pix_key_type: 'cpf' } });
            const compra = await CompraService.create(comprador.id, { produto_unidade_tipo_id: tipoId, endereco_id: enderecoComprador });
            expect((compra as any).pix).toBeTruthy();
        } finally {
            process.env.MARKETPLACE_EXIGIR_PIX_VENDEDOR = prev;
            await prisma.usuario.update({ where: { id: vendedor.id }, data: { pix_key: null, pix_key_type: null } });
        }
    });
});
