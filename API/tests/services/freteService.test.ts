import { describe, it, expect, beforeAll, beforeEach, afterAll, jest } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { CorreiosFreteService } from '../../src/services/marketplace/correiosFreteService';
import { FreteService } from '../../src/services/marketplace/freteService';
import { ProdutoVendaService } from '../../src/services/marketplace/produtoVendaService';
import { PlataformaComissaoService } from '../../src/services/marketplace/plataformaComissaoService';
import { CompraService } from '../../src/services/marketplace/compraService';
import { GrupoService } from '../../src/services/grupo/grupoService';

// ── About this suite ─────────────────────────────────────────────────────────
// Frete + comissão da plataforma:
//   - CorreiosFreteService.estimar (fallback sem contrato): faixas de CEP × peso;
//   - FreteService.avaliar: local (mesmo município) × correios (enviável +
//     opt-in) × itens sem entrega (perecível fora do município);
//   - checkout com frete: total = subtotal + frete, frete 100% do produtor
//     (fora da base de comissão), colunas frete_* na compra;
//   - PlataformaComissaoService: 0% salvo env de dev/teste (D40; D78: sem mensalidade).
// Tier gates globais estão OFF (tests/test-environment.ts).

let vendedor: any;
let comprador: any;

const CEP_BH = '30110001';      // Belo Horizonte (prefixo-5 30110)
const CEP_BH2 = '30190000';     // BH, outro bairro — 2 primeiros dígitos iguais → ainda local
const CEP_UDI = '38400000';     // Uberlândia — mesmo estado (MG) → faixa estadual
const CEP_SP = '01001000';      // São Paulo — estado vizinho de MG → faixa regional
const CEP_REC = '50010000';     // Recife — PE não faz fronteira com MG → faixa nacional

async function criarEndereco(userId: string, cep: string, localidade: string, uf: string, ibge: string | null) {
    const e = await prisma.endereco.create({
        data: { cep, localidade, uf, ibge_code: ibge, created_by: userId },
        select: { id: true },
    });
    await prisma.usuarioEndereco.create({
        data: { usuario_id: userId, endereco_id: e.id, modified_by: userId, modification_type: 'CREATE' },
    });
    return e.id;
}

async function limpar(ids: string[]) {
    if (!ids.length) return;
    await prisma.compra.deleteMany({
        where: { OR: [{ usuario_comprador_id: { in: ids } }, { usuario_vendedor_id: { in: ids } }] },
    });
    await prisma.produtoVenda.deleteMany({ where: { usuario_vendedor_id: { in: ids } } });
    await prisma.produtoUnidade.deleteMany({ where: { created_by: { in: ids } } });
    await prisma.usuarioEndereco.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.endereco.deleteMany({ where: { created_by: { in: ids } } });
    // Área declarada (sem relação Prisma → não cai por cascade do usuário).
    await prisma.entregaLocalCidade.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.notificacao.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.plataformaComissao.deleteMany({ where: { created_by: { in: ids } } });
    await prisma.grupo.deleteMany({ where: { created_by: { in: ids } } });
}

async function novoProduto(extra: Record<string, unknown> = {}) {
    const created = await ProdutoVendaService.create(vendedor.id, {
        titulo: 'Queijo da Serra',
        unidades_tipo: [{ unidade: 'unidade', quantidade_por_unidade: 1, preco: 50, quantidade_inicial: 5 }],
        ...extra,
    } as any);
    return { produtoId: (created as any).id, tipoId: (created as any).variantes[0].id };
}

beforeAll(async () => {
    vendedor = await createUserWithPassword({ email: `frete-vend-${randomUUID()}@example.com`, senha: 'Senha123!' });
    comprador = await createUserWithPassword({ email: `frete-comp-${randomUUID()}@example.com`, senha: 'Senha123!' });
    // Pix manual: o BR Code aponta para a chave de quem vende.
    await prisma.usuario.update({ where: { id: vendedor.id }, data: { pix_key: 'frete@pix.test', pix_key_type: 'email' } });
});

afterAll(async () => {
    await limpar([vendedor.id, comprador.id]);
    await prisma.usuario.deleteMany({ where: { id: { in: [vendedor.id, comprador.id] } } });
});

beforeEach(async () => {
    await limpar([vendedor.id, comprador.id]);
    // Config default do vendedor: entrega local grátis, sem Correios, sem
    // retirada (cada teste liga o que precisa — sem o reset, o opt-in de um
    // teste vazaria para o seguinte).
    await prisma.usuario.update({
        where: { id: vendedor.id },
        data: { entrega_local_valor: 0, envio_correios: false, retirada_local: false },
    });
});

describe('CorreiosFreteService.estimar (fallback sem contrato)', () => {
    it('escala por distância (cidade < estado < estado vizinho < resto) e marca estimado', () => {
        const base = { pesoGramas: 500, alturaCm: 2, larguraCm: 11, comprimentoCm: 16 };
        const local = CorreiosFreteService.estimar({ ...base, cepOrigem: CEP_BH, cepDestino: CEP_BH });
        const mesmaCidade = CorreiosFreteService.estimar({ ...base, cepOrigem: CEP_BH, cepDestino: CEP_BH2 });
        const estadual = CorreiosFreteService.estimar({ ...base, cepOrigem: CEP_BH, cepDestino: CEP_UDI });
        const regional = CorreiosFreteService.estimar({ ...base, cepOrigem: CEP_BH, cepDestino: CEP_SP });
        const nacional = CorreiosFreteService.estimar({ ...base, cepOrigem: CEP_BH, cepDestino: CEP_REC });
        expect(local.estimado).toBe(true);
        expect(local.servico).toBe('estimado');
        expect(mesmaCidade.valor).toBe(local.valor);
        expect(local.valor).toBeLessThan(estadual.valor);
        expect(estadual.valor).toBeLessThan(regional.valor);
        expect(regional.valor).toBeLessThan(nacional.valor);
        expect(nacional.prazo_dias).toBeGreaterThan(local.prazo_dias!);
        // 2026-10-26: um brinco de 500 g Guarujá → Londrina custava R$ 43 ("nacional"
        // porque o 1º dígito do CEP difere); SP e PR são vizinhos → regional.
        expect(CorreiosFreteService.faixaDistancia('11432-080', '86058-470')).toBe('regional');
        expect(CorreiosFreteService.faixaDistancia('11432-080', '11421-030')).toBe('local');
        expect(CorreiosFreteService.faixaDistancia('01001-000', '13010-000')).toBe('estadual'); // SP capital → Campinas
        expect(CorreiosFreteService.estimar({ ...base, cepOrigem: '11432080', cepDestino: '86058470' }).valor).toBeLessThanOrEqual(25);
    });

    it('cobra adicional por kg acima de 1 kg', () => {
        const leve = CorreiosFreteService.estimar({ cepOrigem: CEP_BH, cepDestino: CEP_SP, pesoGramas: 800, alturaCm: 2, larguraCm: 11, comprimentoCm: 16 });
        const pesado = CorreiosFreteService.estimar({ cepOrigem: CEP_BH, cepDestino: CEP_SP, pesoGramas: 5000, alturaCm: 2, larguraCm: 11, comprimentoCm: 16 });
        expect(pesado.valor).toBeGreaterThan(leve.valor);
    });
});

describe('FreteService.avaliar', () => {
    it('mesmo município → opção local com a taxa do vendedor', async () => {
        await prisma.usuario.update({ where: { id: vendedor.id }, data: { entrega_local_valor: 7.5 } });
        await criarEndereco(vendedor.id, CEP_BH, 'Belo Horizonte', 'MG', '3106200');
        const destinoId = await criarEndereco(comprador.id, CEP_BH2, 'Belo Horizonte', 'MG', '3106200');
        const { tipoId } = await novoProduto();

        const { grupos } = await FreteService.avaliar(comprador.id, [{ produto_unidade_tipo_id: tipoId, quantidade: 1 }], destinoId);
        expect(grupos).toHaveLength(1);
        expect(grupos[0].opcoes).toEqual([{ metodo: 'local', valor: 7.5 }]);
        expect(grupos[0].itens_sem_entrega).toHaveLength(0);
    });

    it('outro município + perecível → item sem entrega (modal no front)', async () => {
        await criarEndereco(vendedor.id, CEP_BH, 'Belo Horizonte', 'MG', '3106200');
        const destinoId = await criarEndereco(comprador.id, CEP_SP, 'São Paulo', 'SP', '3550308');
        const { tipoId } = await novoProduto(); // enviavel_correios default FALSE

        const { grupos } = await FreteService.avaliar(comprador.id, [{ produto_unidade_tipo_id: tipoId, quantidade: 1 }], destinoId);
        expect(grupos[0].opcoes).toHaveLength(0);
        expect(grupos[0].itens_sem_entrega).toHaveLength(1);
        expect(grupos[0].itens_sem_entrega[0].motivo).toMatch(/perecível/i);
    });

    it('outro município + enviável + opt-in Correios → cotação correios; perecível do mesmo grupo fica órfão', async () => {
        await prisma.usuario.update({ where: { id: vendedor.id }, data: { envio_correios: true } });
        await criarEndereco(vendedor.id, CEP_BH, 'Belo Horizonte', 'MG', '3106200');
        const destinoId = await criarEndereco(comprador.id, CEP_SP, 'São Paulo', 'SP', '3550308');
        const enviavel = await novoProduto({ titulo: 'Doce de Leite', enviavel_correios: true, peso_gramas: 800 });
        const perecivel = await novoProduto({ titulo: 'Queijo Fresco' });

        const { grupos } = await FreteService.avaliar(comprador.id, [
            { produto_unidade_tipo_id: enviavel.tipoId, quantidade: 2 },
            { produto_unidade_tipo_id: perecivel.tipoId, quantidade: 1 },
        ], destinoId);
        expect(grupos).toHaveLength(1);
        const correios = grupos[0].opcoes.find((o) => o.metodo === 'correios') as any;
        expect(correios).toBeTruthy();
        expect(correios.estimado).toBe(true);
        expect(correios.valor).toBeGreaterThan(0);
        expect(grupos[0].itens_sem_entrega.map((i) => i.titulo)).toEqual(['Queijo Fresco']);
        expect(grupos[0].itens_so_correios).toContain(enviavel.tipoId);
    });

    it('vendedor sem entrega local (valor null) não oferece local nem no mesmo município', async () => {
        await prisma.usuario.update({ where: { id: vendedor.id }, data: { entrega_local_valor: null } });
        await criarEndereco(vendedor.id, CEP_BH, 'Belo Horizonte', 'MG', '3106200');
        const destinoId = await criarEndereco(comprador.id, CEP_BH, 'Belo Horizonte', 'MG', '3106200');
        const { tipoId } = await novoProduto();
        const { grupos } = await FreteService.avaliar(comprador.id, [{ produto_unidade_tipo_id: tipoId, quantidade: 1 }], destinoId);
        expect(grupos[0].opcoes).toHaveLength(0);
        expect(grupos[0].itens_sem_entrega).toHaveLength(1);
    });
});

describe('Checkout com frete', () => {
    it('soma o frete ao total, credita 100% ao produtor e grava frete_* na compra', async () => {
        await prisma.usuario.update({ where: { id: vendedor.id }, data: { entrega_local_valor: 10 } });
        await criarEndereco(vendedor.id, CEP_BH, 'Belo Horizonte', 'MG', '3106200');
        const destinoId = await criarEndereco(comprador.id, CEP_BH, 'Belo Horizonte', 'MG', '3106200');
        const { tipoId } = await novoProduto(); // R$50

        // Env de dev/teste (10%) só para provar que o frete fica fora da base —
        // em produção a plataforma é 0 (D40).
        const prevPct = process.env.MARKETPLACE_COMMISSION_PCT;
        process.env.MARKETPLACE_COMMISSION_PCT = '10';
        try {

        const compra = await CompraService.create(comprador.id, {
            produto_unidade_tipo_id: tipoId,
            endereco_id: destinoId,
            frete_metodo: 'local',
        });
        expect((compra as any).total).toBeCloseTo(60, 2);       // 50 + 10 frete
        expect((compra as any).frete).toEqual({ metodo: 'local', valor: 10, servico: 'local', prazo_dias: null, rastreio: null, custo_real: null, comprovante_postagem: false, custo_pago_por: null, comprovante: null });

        const pag = await prisma.pagamentoPix.findFirst({
            where: { compra: { usuario_comprador_id: comprador.id } },
            orderBy: { created_at: 'desc' },
        });
        const splits = pag!.splits as any;
        expect(Number(pag!.pix_amount)).toBeCloseTo(60, 2);
        // Plataforma: 10% de 50 = 5 (não 10% de 60).
        expect(Number(pag!.platform_amount)).toBeCloseTo(5, 2);
        // Produtor: 45 + 10 de frete.
        expect(splits.produtor.amount).toBeCloseTo(55, 2);
        expect(splits.frete).toEqual({ valor: 10, para: 'produtor' });
        } finally {
            process.env.MARKETPLACE_COMMISSION_PCT = prevPct;
        }
    });

    it('venda de GRUPO: frete vai para o grupo e a divisão sai na compra', async () => {
        // Grupo com comissão de 20%, entrega local de R$8 e endereço em BH.
        const g = await GrupoService.create(vendedor.id, { nome: `Grupo Frete ${randomUUID().slice(0, 8)}`, repasse_ciclo: 'semanal', repasse_dia: 5 });
        await GrupoService.setComissao(g.id, vendedor.id, 20);
        await prisma.grupo.update({ where: { id: g.id }, data: { entrega_local_valor: 8, pix_key: 'grupo-frete@pix.test', pix_key_type: 'email' } });
        const e = await prisma.endereco.create({
            data: { cep: CEP_BH, localidade: 'Belo Horizonte', uf: 'MG', ibge_code: '3106200', created_by: vendedor.id },
            select: { id: true },
        });
        await prisma.grupoEndereco.create({
            data: { grupo_id: g.id, endereco_id: e.id, principal: true, created_by: vendedor.id },
        });
        const destinoId = await criarEndereco(comprador.id, CEP_BH, 'Belo Horizonte', 'MG', '3106200');

        const created = await ProdutoVendaService.create(vendedor.id, {
            titulo: 'Cesta do Grupo',
            unidades_tipo: [{ unidade: 'unidade', quantidade_por_unidade: 1, preco: 100, quantidade_inicial: 3 }],
        } as any, g.id);
        const tipoId = (created as any).variantes[0].id;
        // Anúncio de grupo só fica à venda com o endosso do grupo (aprovado_em).
        await prisma.produtoVenda.updateMany({
            where: { grupo_vendedor_id: g.id, aprovado_em: null },
            data: { aprovado_em: new Date(), aprovado_por: vendedor.id },
        });

        const compra = await CompraService.create(comprador.id, {
            produto_unidade_tipo_id: tipoId,
            endereco_id: destinoId,
            frete_metodo: 'local',
        });
        // R$100 produtos + R$8 frete = 108. Grupo: 20 (comissão) + 8 (frete) = 28.
        expect((compra as any).total).toBeCloseTo(108, 2);
        const divisao = (compra as any).divisao;
        expect(divisao).toBeTruthy();
        expect(divisao.frete).toMatchObject({ valor: 8, para: 'grupo', metodo: 'local' });
        expect(divisao.grupo.valor).toBeCloseTo(28, 2);
        expect(divisao.produtor.valor).toBeCloseTo(80, 2);
        expect(divisao.impostos).toMatchObject({ retido: false });

        const pag = await prisma.pagamentoPix.findFirst({
            where: { compra: { usuario_comprador_id: comprador.id } },
            orderBy: { created_at: 'desc' },
        });
        const splits = pag!.splits as any;
        expect(splits.frete.para).toBe('grupo');
        expect(splits.grupo.amount).toBeCloseTo(28, 2);
        expect(splits.produtor.amount).toBeCloseTo(80, 2);
    });

    it('rejeita checkout com frete quando há item sem opção de entrega', async () => {
        await criarEndereco(vendedor.id, CEP_BH, 'Belo Horizonte', 'MG', '3106200');
        const destinoId = await criarEndereco(comprador.id, CEP_SP, 'São Paulo', 'SP', '3550308');
        const { tipoId } = await novoProduto(); // perecível, outro município
        await expect(CompraService.create(comprador.id, {
            produto_unidade_tipo_id: tipoId,
            endereco_id: destinoId,
            frete_metodo: 'local',
        })).rejects.toThrow(/sem opção de entrega/i);
    });

    // Sem frete_metodo o pedido é a RETIRADA combinada com o vendedor — e
    // retirada vale só na área da entrega local. Antes essa rota pulava a
    // checagem inteira e deixava comprador de outra cidade fechar pedido.
    it('sem frete_metodo vira retirada: exige endereço', async () => {
        await criarEndereco(vendedor.id, CEP_BH, 'Belo Horizonte', 'MG', '3106200');
        const { tipoId } = await novoProduto();
        await expect(
            CompraService.create(comprador.id, { produto_unidade_tipo_id: tipoId }),
        ).rejects.toThrow(/endereço/i);
    });

    it('sem frete_metodo vira retirada: aceita no município atendido, sem frete', async () => {
        await prisma.usuario.update({ where: { id: vendedor.id }, data: { retirada_local: true } });
        await criarEndereco(vendedor.id, CEP_BH, 'Belo Horizonte', 'MG', '3106200');
        const destinoId = await criarEndereco(comprador.id, CEP_BH2, 'Belo Horizonte', 'MG', '3106200');
        const { tipoId } = await novoProduto();

        const compra = await CompraService.create(comprador.id, {
            produto_unidade_tipo_id: tipoId,
            endereco_id: destinoId,
        });
        expect((compra as any).total).toBeCloseTo(50, 2);
        expect((compra as any).frete).toMatchObject({ metodo: 'retirada', valor: 0 });
    });

    it('sem frete_metodo vira retirada: recusa comprador de outra cidade', async () => {
        await prisma.usuario.update({ where: { id: vendedor.id }, data: { retirada_local: true } });
        await criarEndereco(vendedor.id, CEP_BH, 'Belo Horizonte', 'MG', '3106200');
        const destinoId = await criarEndereco(comprador.id, CEP_SP, 'São Paulo', 'SP', '3550308');
        const { tipoId } = await novoProduto(); // perecível, fora da área atendida

        await expect(
            CompraService.create(comprador.id, { produto_unidade_tipo_id: tipoId, endereco_id: destinoId }),
        ).rejects.toThrow(/sem opção de entrega/i);
    });

    // Retirada é regional mesmo com o opt-in ligado: a cidade declarada para
    // a entrega local é que define onde ela vale.
    it('retirada só existe na área atendida — cidade declarada libera', async () => {
        await prisma.usuario.update({
            where: { id: vendedor.id },
            data: { retirada_local: true, entrega_local_valor: null },
        });
        await criarEndereco(vendedor.id, CEP_BH, 'Belo Horizonte', 'MG', '3106200');
        const destinoId = await criarEndereco(comprador.id, CEP_SP, 'São Paulo', 'SP', '3550308');
        const { tipoId } = await novoProduto();

        // Fora da área: nem retirada.
        const antes = await FreteService.avaliar(comprador.id, [{ produto_unidade_tipo_id: tipoId, quantidade: 1 }], destinoId);
        expect(antes.grupos[0].opcoes).toHaveLength(0);

        // Declarando São Paulo como cidade atendida, a retirada passa a valer lá.
        await prisma.entregaLocalCidade.create({
            data: { usuario_id: vendedor.id, cidade: 'São Paulo', uf: 'SP', ibge_code: '3550308' },
        });
        const depois = await FreteService.avaliar(comprador.id, [{ produto_unidade_tipo_id: tipoId, quantidade: 1 }], destinoId);
        expect(depois.grupos[0].opcoes).toEqual([
            { metodo: 'retirada', valor: 0, endereco: expect.anything() },
        ]);
    });
});

describe('PlataformaComissaoService', () => {
    it('é 0 por padrão (D40: sem comissão; D78: sem mensalidade) e só lê a env de dev/teste', async () => {
        const prev = process.env.MARKETPLACE_COMMISSION_PCT;
        delete process.env.MARKETPLACE_COMMISSION_PCT;
        try {
            expect(await PlataformaComissaoService.currentPercent()).toBe(0);
            process.env.MARKETPLACE_COMMISSION_PCT = '7';
            expect(await PlataformaComissaoService.currentPercent()).toBe(7);
            process.env.MARKETPLACE_COMMISSION_PCT = '250';
            expect(await PlataformaComissaoService.currentPercent()).toBe(100);
        } finally {
            if (prev === undefined) delete process.env.MARKETPLACE_COMMISSION_PCT;
            else process.env.MARKETPLACE_COMMISSION_PCT = prev;
        }
    });
});
