import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { ProdutoArtesanalService } from '../../src/services/produtoArtesanal/produtoArtesanalService';
import { AtividadeService } from '../../src/services/atividade/atividadeService';
import { GastoService } from '../../src/services/gasto/gastoService';

// D75 (2026-10-31): o gasto NÃO pendura mais em produção. Ele é lançamento do
// card (espécie, produto, anúncio) ou de uma categoria — e é isso que esta
// suíte cobre. As rotas /atividades/:id/gastos e o CRUD de "gasto de
// produção" saíram; a tentativa de ligar um gasto a uma atividade é recusada.

let owner: any;
let other: any;
const NOME_PRODUTO = `Pé de teste ${randomUUID().slice(0, 8)}`;
let plantaId: string;
let plantioId: string;
let colheitaId: string;
let processamentoId: string;

beforeAll(async () => {
    owner = await createUserWithPassword({ email: `gasto.owner.${randomUUID().slice(0, 8)}@example.com`, senha: 'Senha123!' });
    other = await createUserWithPassword({ email: `gasto.other.${randomUUID().slice(0, 8)}@example.com`, senha: 'Senha123!' });

    // 2026-11-05: a planta e a espécie saíram — a produção pendura num produto.
    const produto = await ProdutoArtesanalService.create(owner.id, { nome: NOME_PRODUTO });
    plantaId = produto.id;

    const plantio = await AtividadeService.create(owner.id, { tipo: 'producao', produto_artesanal_id: plantaId, data: '2026-01-10' });
    plantioId = plantio.id;
    const colheita = await AtividadeService.create(owner.id, { tipo: 'producao', produto_artesanal_id: plantaId, data: '2026-03-15' });
    colheitaId = colheita.id;
    const processamento = await AtividadeService.create(owner.id, { tipo: 'producao', produto_artesanal_id: plantaId, subtipo: 'secagem', data: '2026-03-20' });
    processamentoId = processamento.id;
});

afterAll(async () => {
    await prisma.usuario.deleteMany({ where: { id: { in: [owner?.id, other?.id].filter(Boolean) } } });
});

describe('gasto do card (lançamento na espécie)', () => {
    it('registra gastos na espécie, com e sem data', async () => {
        const g = await GastoService.addAtividade(owner.id, { tipo: 'gasto', nome: 'Sementes', valor: 30, produto_artesanal_id: plantaId }) as any;
        expect(g.id).toBeTruthy();
        expect(g.valor).toBe(30);
        expect(g.nome).toBe('Sementes');
        const c = await GastoService.addAtividade(owner.id, { tipo: 'gasto', nome: 'Diária', valor: 50, produto_artesanal_id: plantaId }) as any;
        const p = await GastoService.addAtividade(owner.id, { tipo: 'gasto', nome: 'Embalagem', valor: 12.5, data_atividade: '2026-03-21', produto_artesanal_id: plantaId }) as any;
        expect(c.valor).toBe(50);
        expect(p.valor).toBe(12.5);
    });

    it('rejects non-positive amounts and an empty name', async () => {
        await expect(GastoService.addAtividade(owner.id, { tipo: 'gasto', nome: 'X', valor: 0, produto_artesanal_id: plantaId })).rejects.toThrow();
        await expect(GastoService.addAtividade(owner.id, { tipo: 'gasto', nome: 'X', valor: -5, produto_artesanal_id: plantaId })).rejects.toThrow();
        await expect(GastoService.addAtividade(owner.id, { tipo: 'gasto', nome: '   ', valor: 10, produto_artesanal_id: plantaId })).rejects.toThrow();
    });

    // D75: a porta do vínculo gasto↔produção está fechada na API, não só na tela.
    it('gasto com atividade_id é recusado; ganho com atividade_id continua (venda de um lote)', async () => {
        await expect(GastoService.addAtividade(owner.id, { tipo: 'gasto', nome: 'adubo', valor: 9, produto_artesanal_id: plantaId, atividade_id: plantioId }))
            .rejects.toThrow(/não se liga a uma produção/);
        const ganho = await GastoService.addAtividade(owner.id, { tipo: 'ganho', nome: 'venda do lote', valor: 80, produto_artesanal_id: plantaId, atividade_id: colheitaId }) as any;
        expect(ganho.id).toBeTruthy();
        const row = await prisma.atividadeFinanceira.findUniqueOrThrow({ where: { id: ganho.id }, select: { atividade_id: true, tipo: true } });
        expect(row.atividade_id).toBe(colheitaId);
        // Quem não gere a produção não liga ganho a ela.
        await expect(GastoService.addAtividade(other.id, { tipo: 'ganho', nome: 'x', valor: 1, produto_artesanal_id: plantaId, atividade_id: colheitaId })).rejects.toThrow();
        await GastoService.removeAtividade(owner.id, ganho.id);
    });
});

describe('GastoService.resumo', () => {
    it('rolls up totals per species from the card lançamentos', async () => {
        const resumo = await GastoService.resumo(owner.id) as any;
        expect(resumo.total_geral).toBeCloseTo(92.5, 4);

        const linhasEsp = resumo.por_especie.filter((e: any) => e.produto_artesanal_id === plantaId);
        expect(linhasEsp.length).toBe(1);
        expect(linhasEsp[0].especie_nome_popular).toBe(NOME_PRODUTO);
        expect(linhasEsp[0].total).toBeCloseTo(92.5, 4);
        // D75: sem "processos" (gastos por produção) no payload.
        expect(linhasEsp[0]).not.toHaveProperty('processos');
        expect(linhasEsp[0].atividades.map((a: any) => a.nome).sort()).toEqual(['Diária', 'Embalagem', 'Sementes']);
    });

    it('filters by date range (effective date = data_atividade ?? created_at)', async () => {
        const only = await GastoService.resumo(owner.id, { from: '2026-03-21', to: '2026-03-21' }) as any;
        expect(only.total_geral).toBeCloseTo(12.5, 4);
        expect(only.por_especie[0]?.atividades.map((a: any) => a.nome)).toEqual(['Embalagem']);

        const none = await GastoService.resumo(owner.id, { from: '2020-01-01', to: '2020-12-31' }) as any;
        expect(none.total_geral).toBe(0);
        expect(none.por_especie.filter((e: any) => e.produto_artesanal_id === plantaId && (e.total || e.earned)).length).toBe(0);
    });
});

describe('GastoService.removeAtividade', () => {
    it('soft-deletes a gasto, drops it from the rollup and lists it in excluídos', async () => {
        const g = await GastoService.addAtividade(owner.id, { tipo: 'gasto', nome: 'Engano', valor: 999, produto_artesanal_id: plantaId }) as any;
        await GastoService.removeAtividade(owner.id, g.id);
        const resumo = await GastoService.resumo(owner.id) as any;
        expect(resumo.total_geral).toBeCloseTo(92.5, 4); // unchanged
        const ex = await GastoService.listExcluidos(owner.id) as any;
        expect(ex.atividades.map((a: any) => a.id)).toContain(g.id);
        expect(ex).not.toHaveProperty('gastos');
        // Só a autora.
        await expect(GastoService.removeAtividade(other.id, g.id)).rejects.toThrow();
    });
});

// 2026-10-31 (D77): hora não se liga a produção — como o gasto (D75). O
// registro fica no card de Finanças (espécie / produto / anúncio) e o card
// de produção não lista, não soma nem registra horas.
describe('Horas trabalhadas sem vínculo com a produção (D77)', () => {
    // Envio repetido (toque duplo, conexão que caiu): a tela manda o mesmo
    // código do formulário e o banco recusa o segundo.
    it('quando o mesmo formulário de gasto é enviado duas vezes juntas, então grava um lançamento só', async () => {
        const chave = randomUUID();
        const enviar = () => GastoService.addAtividade(owner.id, { chave_envio: chave, tipo: 'gasto', nome: 'Adubo em dobro', valor: 40, produto_artesanal_id: plantaId }) as Promise<any>;
        const [a, b] = await Promise.all([enviar(), enviar()]);
        expect(a.id).toBe(b.id);
        expect(await prisma.atividadeFinanceira.count({ where: { created_by: owner.id, chave_envio: chave } })).toBe(1);
        // Formulário aberto de novo = código novo = lançamento novo, mesmo com os mesmos dados.
        const outro = await GastoService.addAtividade(owner.id, { chave_envio: randomUUID(), tipo: 'gasto', nome: 'Adubo em dobro', valor: 40, produto_artesanal_id: plantaId }) as any;
        expect(outro.id).not.toBe(a.id);
        await prisma.atividadeFinanceira.deleteMany({ where: { id: { in: [a.id, outro.id] } } });
    });

    it('quando o mesmo formulário de horas é enviado duas vezes juntas, então grava um registro só', async () => {
        const chave = randomUUID();
        const enviar = () => GastoService.addHoras(owner.id, { chave_envio: chave, horas: 1.5, produto_artesanal_id: plantaId }) as Promise<any>;
        const [a, b] = await Promise.all([enviar(), enviar()]);
        expect(a.id).toBe(b.id);
        expect(await prisma.trabalhoRegistro.count({ where: { created_by: owner.id, chave_envio: chave } })).toBe(1);
        // Não deixa horas para os testes de soma que vêm depois.
        await prisma.trabalhoRegistro.deleteMany({ where: { created_by: owner.id, chave_envio: chave } });
    });

    it('as horas do card entram no resumo sem produção; o detalhe da produção não traz horas', async () => {
        const h = await GastoService.addHoras(owner.id, { horas: 2.5, nota: 'catação', produto_artesanal_id: plantaId }) as any;
        expect(h.produto_artesanal_id).toBe(plantaId);
        expect(h).not.toHaveProperty('atividade');
        expect(h).not.toHaveProperty('atividade_id');
        const resumo = await GastoService.resumo(owner.id) as any;
        const reg = resumo.por_especie[0].registros_horas.find((r: any) => r.id === h.id)!;
        expect(reg).toBeDefined();
        expect(reg).not.toHaveProperty('atividade');
        expect(resumo.por_especie[0].horas).toBeCloseTo(2.5, 2);
        const detalhe = await AtividadeService.getById(colheitaId, owner.id) as any;
        expect(detalhe).not.toHaveProperty('registros_horas');
        expect(detalhe).not.toHaveProperty('horas');
        expect((AtividadeService as any).addHoras).toBeUndefined();
        expect((AtividadeService as any).listHoras).toBeUndefined();
    });

    it('criar a produção com `horas` não grava registro nenhum; atividade_id na entrada de horas é ignorado', async () => {
        const antes = await prisma.trabalhoRegistro.count({ where: { created_by: owner.id } });
        await AtividadeService.create(owner.id, { tipo: 'producao', produto_artesanal_id: plantaId, horas: 1 } as any);
        expect(await prisma.trabalhoRegistro.count({ where: { created_by: owner.id } })).toBe(antes);
        const h = await GastoService.addHoras(owner.id, { horas: 1, produto_artesanal_id: plantaId, atividade_id: colheitaId } as any);
        const row = await prisma.trabalhoRegistro.findUnique({ where: { id: h.id }, select: { atividade_id: true } });
        expect(row?.atividade_id).toBeNull();
    });
});

describe('ProdutoArtesanalService.listMine (regression guard)', () => {
    it('loads the owner produtos; as produções penduradas vêm por listByProdutoArtesanal', async () => {
        const produtos = await ProdutoArtesanalService.listMine(owner.id);
        expect(Array.isArray(produtos)).toBe(true);
        const mine: any = produtos.find((p: any) => p.id === plantaId);
        expect(mine).toBeTruthy();
        expect(mine.denounced).toBe(false);
        const ativs = await AtividadeService.listByProdutoArtesanal(owner.id, plantaId);
        expect(ativs.map((a: any) => a.id)).toEqual(expect.arrayContaining([plantioId, colheitaId, processamentoId]));
    });
});
