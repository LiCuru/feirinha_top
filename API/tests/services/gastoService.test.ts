import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { PlantaService } from '../../src/services/planta/plantaService';
import { PlantioService } from '../../src/services/plantio/plantioService';
import { ColheitaService } from '../../src/services/colheita/colheitaService';
import { ProcessamentoService } from '../../src/services/processamento/processamentoService';
import { GastoService } from '../../src/services/gasto/gastoService';

// ── About this suite ─────────────────────────────────────────────────────────
// Runs against the real test database. Exercises the gasto (expense) feature
// end-to-end AND guards the "Erro ao carregar plantas" regression: after the
// denúncia + gasto schema changes, PlantaService.listMine must still load.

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

    const plantio = await PlantioService.create(owner.id, { planta_ou_semente_id: plantaId, data_plantio: '2026-01-10' });
    plantioId = plantio.id;
    const colheita = await ColheitaService.create(owner.id, { plantio_id: plantioId, data_colheita: '2026-03-15' });
    colheitaId = colheita.id;
    const processamento = await ProcessamentoService.create(owner.id, { colheita_id: colheitaId, tipo: 'secagem', data_processamento: '2026-03-20' });
    processamentoId = processamento.id;
});

afterAll(async () => {
    // creator FKs are ON DELETE CASCADE, so removing the users drops the planta /
    // plantio / colheita / processamento / gasto rows they created.
    await prisma.usuario.deleteMany({ where: { id: { in: [owner?.id, other?.id].filter(Boolean) } } });
    if (especieId) await prisma.especie.deleteMany({ where: { id: especieId } });
});

describe('GastoService.add', () => {
    it('records an expense on a plantio', async () => {
        const g = await GastoService.add(owner.id, 'plantio', plantioId, { nome: 'Sementes', valor: 30 });
        expect(g.id).toBeTruthy();
        expect(g.valor).toBe(30);
        expect(g.nome).toBe('Sementes');
    });

    it('records expenses on a colheita and a processamento', async () => {
        const c = await GastoService.add(owner.id, 'colheita', colheitaId, { nome: 'Diária', valor: 50, descricao: 'mão de obra' });
        const p = await GastoService.add(owner.id, 'processamento', processamentoId, { nome: 'Embalagem', valor: 12.5, data_gasto: '2026-03-21' });
        expect(c.descricao).toBe('mão de obra');
        expect(p.valor).toBe(12.5);
    });

    it('rejects non-positive amounts', async () => {
        await expect(GastoService.add(owner.id, 'plantio', plantioId, { nome: 'X', valor: 0 })).rejects.toThrow();
        await expect(GastoService.add(owner.id, 'plantio', plantioId, { nome: 'X', valor: -5 })).rejects.toThrow();
    });

    it('rejects an empty name', async () => {
        await expect(GastoService.add(owner.id, 'plantio', plantioId, { nome: '   ', valor: 10 })).rejects.toThrow();
    });

    it('forbids a non-owner from adding an expense', async () => {
        await expect(GastoService.add(other.id, 'plantio', plantioId, { nome: 'Hack', valor: 1 })).rejects.toThrow();
    });
});

describe('GastoService.list', () => {
    it('lists a plantio expenses for the owner only', async () => {
        const rows = await GastoService.list(owner.id, 'plantio', plantioId);
        expect(rows.length).toBe(1);
        expect(rows[0].nome).toBe('Sementes');
        await expect(GastoService.list(other.id, 'plantio', plantioId)).rejects.toThrow();
    });
});

describe('GastoService.resumo', () => {
    it('rolls up totals per species and per process with line items', async () => {
        const resumo = await GastoService.resumo(owner.id);
        // 30 + 50 + 12.5
        expect(resumo.total_geral).toBeCloseTo(92.5, 4);

        // All three processes share the inherited species → one species bucket.
        expect(resumo.por_especie.length).toBe(1);
        expect(resumo.por_especie[0].especie_nome).toBe(NOME_CIENTIFICO);
        expect(resumo.por_especie[0].total).toBeCloseTo(92.5, 4);
        expect(resumo.por_especie[0].count).toBe(3);

        // Processes are nested inside their species now; one group per process.
        const procs = resumo.por_especie[0].processos;
        const tipos = procs.map((p) => p.tipo).sort();
        expect(tipos).toEqual(['colheita', 'plantio', 'processamento']);
        const plantioGroup = procs.find((p) => p.tipo === 'plantio')!;
        expect(plantioGroup.total).toBeCloseTo(30, 4);
        expect(plantioGroup.itens.map((i) => i.nome)).toContain('Sementes');
    });

    it('filters by date range (effective date = data_gasto ?? created_at)', async () => {
        // The processamento expense is the only one with an explicit data_gasto
        // (2026-03-21); a tight window around it should isolate that expense.
        const only = await GastoService.resumo(owner.id, { from: '2026-03-21', to: '2026-03-21' });
        expect(only.total_geral).toBeCloseTo(12.5, 4);
        const procs = only.por_especie[0]?.processos ?? [];
        expect(procs.length).toBe(1);
        expect(procs[0].tipo).toBe('processamento');

        // A window entirely before any expense yields nothing.
        const none = await GastoService.resumo(owner.id, { from: '2020-01-01', to: '2020-12-31' });
        expect(none.total_geral).toBe(0);
        expect(none.por_especie.length).toBe(0);
    });
});

describe('GastoService.remove', () => {
    it('soft-deletes an expense and drops it from the rollup', async () => {
        const g = await GastoService.add(owner.id, 'plantio', plantioId, { nome: 'Engano', valor: 999 });
        await GastoService.remove(owner.id, 'plantio', plantioId, g.id);
        const rows = await GastoService.list(owner.id, 'plantio', plantioId);
        expect(rows.find((r) => r.id === g.id)).toBeUndefined();
        const resumo = await GastoService.resumo(owner.id);
        expect(resumo.total_geral).toBeCloseTo(92.5, 4); // unchanged
    });
});

// Regression: the "Erro ao carregar plantas" report. PlantaService.listMine must
// load without throwing now that `denounced` is derived and `gasto` exists.
describe('PlantaService.listMine (regression guard)', () => {
    it('loads the owner plants including the nested plantios', async () => {
        const plantas = await PlantaService.listMine(owner.id);
        expect(Array.isArray(plantas)).toBe(true);
        const mine: any = plantas.find((p: any) => p.id === plantaId);
        expect(mine).toBeTruthy();
        expect(mine.denounced).toBe(false);
        expect(Array.isArray(mine.plantios)).toBe(true);
        expect(mine.plantios.find((pl: any) => pl.id === plantioId)).toBeTruthy();
    });
});
