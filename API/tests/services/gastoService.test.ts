import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { PlantaService } from '../../src/services/planta/plantaService';
import { AtividadeService } from '../../src/services/atividade/atividadeService';
import { GastoService } from '../../src/services/gasto/gastoService';

// D75 (2026-10-31): o gasto NÃO pendura mais em produção. Ele é lançamento do
// card (espécie, produto, anúncio) ou de uma categoria — e é isso que esta
// suíte cobre. As rotas /atividades|plantas/:id/gastos e o CRUD de "gasto de
// produção" saíram; a tentativa de ligar um gasto a uma atividade é recusada.

let owner: any;
let other: any;
const NOME_CIENTIFICO = `Testus expensus ${randomUUID().slice(0, 8)}`;
let especieId: string;
let plantaId: string;
let plantioId: string;
let colheitaId: string;
let processamentoId: string;

beforeAll(async () => {
    owner = await createUserWithPassword({ email: `gasto.owner.${randomUUID().slice(0, 8)}@example.com`, senha: 'Senha123!' });
    other = await createUserWithPassword({ email: `gasto.other.${randomUUID().slice(0, 8)}@example.com`, senha: 'Senha123!' });

    const planta = await PlantaService.create(owner.id, { nome: 'Pé de teste', especie_nome_cientifico: NOME_CIENTIFICO });
    plantaId = planta.id;
    especieId = (planta as any).especie_id ?? (planta as any).especie?.id;

    const plantio = await AtividadeService.create(owner.id, { tipo: 'producao', planta_ou_semente_id: plantaId, data: '2026-01-10' });
    plantioId = plantio.id;
    const colheita = await AtividadeService.create(owner.id, { tipo: 'producao', planta_ou_semente_id: plantaId, data: '2026-03-15' });
    colheitaId = colheita.id;
    const processamento = await AtividadeService.create(owner.id, { tipo: 'producao', planta_ou_semente_id: plantaId, subtipo: 'secagem', data: '2026-03-20' });
    processamentoId = processamento.id;
});

afterAll(async () => {
    await prisma.usuario.deleteMany({ where: { id: { in: [owner?.id, other?.id].filter(Boolean) } } });
    if (especieId) await prisma.especie.deleteMany({ where: { id: especieId } });
});

describe('gasto do card (lançamento na espécie)', () => {
    it('registra gastos na espécie, com e sem data', async () => {
        const g = await GastoService.addAtividade(owner.id, { tipo: 'gasto', nome: 'Sementes', valor: 30, especie_id: especieId }) as any;
        expect(g.id).toBeTruthy();
        expect(g.valor).toBe(30);
        expect(g.nome).toBe('Sementes');
        const c = await GastoService.addAtividade(owner.id, { tipo: 'gasto', nome: 'Diária', valor: 50, especie_id: especieId }) as any;
        const p = await GastoService.addAtividade(owner.id, { tipo: 'gasto', nome: 'Embalagem', valor: 12.5, data_atividade: '2026-03-21', especie_id: especieId }) as any;
        expect(c.valor).toBe(50);
        expect(p.valor).toBe(12.5);
    });

    it('rejects non-positive amounts and an empty name', async () => {
        await expect(GastoService.addAtividade(owner.id, { tipo: 'gasto', nome: 'X', valor: 0, especie_id: especieId })).rejects.toThrow();
        await expect(GastoService.addAtividade(owner.id, { tipo: 'gasto', nome: 'X', valor: -5, especie_id: especieId })).rejects.toThrow();
        await expect(GastoService.addAtividade(owner.id, { tipo: 'gasto', nome: '   ', valor: 10, especie_id: especieId })).rejects.toThrow();
    });

    // D75: a porta do vínculo gasto↔produção está fechada na API, não só na tela.
    it('gasto com atividade_id é recusado; ganho com atividade_id continua (venda de um lote)', async () => {
        await expect(GastoService.addAtividade(owner.id, { tipo: 'gasto', nome: 'adubo', valor: 9, especie_id: especieId, atividade_id: plantioId }))
            .rejects.toThrow(/não se liga a uma produção/);
        const ganho = await GastoService.addAtividade(owner.id, { tipo: 'ganho', nome: 'venda do lote', valor: 80, especie_id: especieId, atividade_id: colheitaId }) as any;
        expect(ganho.id).toBeTruthy();
        const row = await prisma.atividadeFinanceira.findUniqueOrThrow({ where: { id: ganho.id }, select: { atividade_id: true, tipo: true } });
        expect(row.atividade_id).toBe(colheitaId);
        // Quem não gere a produção não liga ganho a ela.
        await expect(GastoService.addAtividade(other.id, { tipo: 'ganho', nome: 'x', valor: 1, especie_id: especieId, atividade_id: colheitaId })).rejects.toThrow();
        await GastoService.removeAtividade(owner.id, ganho.id);
    });
});

describe('GastoService.resumo', () => {
    it('rolls up totals per species from the card lançamentos', async () => {
        const resumo = await GastoService.resumo(owner.id) as any;
        expect(resumo.total_geral).toBeCloseTo(92.5, 4);

        expect(resumo.por_especie.length).toBe(1);
        expect(resumo.por_especie[0].especie_nome).toBe(NOME_CIENTIFICO);
        expect(resumo.por_especie[0].total).toBeCloseTo(92.5, 4);
        // D75: sem "processos" (gastos por produção) no payload.
        expect(resumo.por_especie[0]).not.toHaveProperty('processos');
        expect(resumo.por_especie[0].atividades.map((a: any) => a.nome).sort()).toEqual(['Diária', 'Embalagem', 'Sementes']);
    });

    it('filters by date range (effective date = data_atividade ?? created_at)', async () => {
        const only = await GastoService.resumo(owner.id, { from: '2026-03-21', to: '2026-03-21' }) as any;
        expect(only.total_geral).toBeCloseTo(12.5, 4);
        expect(only.por_especie[0]?.atividades.map((a: any) => a.nome)).toEqual(['Embalagem']);

        const none = await GastoService.resumo(owner.id, { from: '2020-01-01', to: '2020-12-31' }) as any;
        expect(none.total_geral).toBe(0);
        expect(none.por_especie.length).toBe(0);
    });
});

describe('GastoService.removeAtividade', () => {
    it('soft-deletes a gasto, drops it from the rollup and lists it in excluídos', async () => {
        const g = await GastoService.addAtividade(owner.id, { tipo: 'gasto', nome: 'Engano', valor: 999, especie_id: especieId }) as any;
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
    it('as horas do card entram no resumo sem produção; o detalhe da produção não traz horas', async () => {
        const h = await GastoService.addHoras(owner.id, { horas: 2.5, nota: 'catação', especie_id: especieId }) as any;
        expect(h.especie_id).toBe(especieId);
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
        await AtividadeService.create(owner.id, { tipo: 'producao', planta_ou_semente_id: plantaId, horas: 1 } as any);
        expect(await prisma.trabalhoRegistro.count({ where: { created_by: owner.id } })).toBe(antes);
        const h = await GastoService.addHoras(owner.id, { horas: 1, especie_id: especieId, atividade_id: colheitaId } as any);
        const row = await prisma.trabalhoRegistro.findUnique({ where: { id: h.id }, select: { atividade_id: true } });
        expect(row?.atividade_id).toBeNull();
    });
});

describe('PlantaService.listMine (regression guard)', () => {
    it('loads the owner plants including the nested atividades', async () => {
        const plantas = await PlantaService.listMine(owner.id);
        expect(Array.isArray(plantas)).toBe(true);
        const mine: any = plantas.find((p: any) => p.id === plantaId);
        expect(mine).toBeTruthy();
        expect(mine.denounced).toBe(false);
        expect(Array.isArray(mine.atividades)).toBe(true);
        expect(mine.atividades.map((a: any) => a.id)).toEqual(expect.arrayContaining([plantioId, colheitaId, processamentoId]));
    });
});
