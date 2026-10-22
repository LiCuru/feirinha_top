import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { PlantaService } from '../../src/services/planta/plantaService';
import { AtividadeService } from '../../src/services/atividade/atividadeService';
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

    const plantio = await AtividadeService.create(owner.id, { tipo: 'producao', planta_ou_semente_id: plantaId, data: '2026-01-10' });
    plantioId = plantio.id;
    const colheita = await AtividadeService.create(owner.id, { tipo: 'producao', planta_ou_semente_id: plantaId, data: '2026-03-15' });
    colheitaId = colheita.id;
    const processamento = await AtividadeService.create(owner.id, { tipo: 'producao', planta_ou_semente_id: plantaId, subtipo: 'secagem', data: '2026-03-20' });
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
        const g = await GastoService.add(owner.id, 'atividade', plantioId, { nome: 'Sementes', valor: 30 });
        expect(g.id).toBeTruthy();
        expect(g.valor).toBe(30);
        expect(g.nome).toBe('Sementes');
    });

    it('records expenses on a colheita and a processamento', async () => {
        const c = await GastoService.add(owner.id, 'atividade', colheitaId, { nome: 'Diária', valor: 50, descricao: 'mão de obra' });
        const p = await GastoService.add(owner.id, 'atividade', processamentoId, { nome: 'Embalagem', valor: 12.5, data_gasto: '2026-03-21' });
        expect(c.descricao).toBe('mão de obra');
        expect(p.valor).toBe(12.5);
    });

    it('rejects non-positive amounts', async () => {
        await expect(GastoService.add(owner.id, 'atividade', plantioId, { nome: 'X', valor: 0 })).rejects.toThrow();
        await expect(GastoService.add(owner.id, 'atividade', plantioId, { nome: 'X', valor: -5 })).rejects.toThrow();
    });

    it('rejects an empty name', async () => {
        await expect(GastoService.add(owner.id, 'atividade', plantioId, { nome: '   ', valor: 10 })).rejects.toThrow();
    });

    it('forbids a non-owner from adding an expense', async () => {
        await expect(GastoService.add(other.id, 'atividade', plantioId, { nome: 'Hack', valor: 1 })).rejects.toThrow();
    });
});

// Comprovante (2026-10-13): o gasto de produção aceita foto na criação e
// depois; a foto é opcional e o resumo diz quem tem e quem não tem.
describe('GastoService — comprovante do gasto de produção', () => {
    async function imagemDe(userId: string, url: string) {
        return (await prisma.imagem.create({ data: { uploaded_by: userId, imagem_url: url }, select: { id: true } })).id;
    }

    it('links own pre-uploaded photos at creation; another user\'s image is ignored', async () => {
        const minha = await imagemDe(owner.id, 'https://cdn/nota-adubo.jpg');
        const alheia = await imagemDe(other.id, 'https://cdn/nao-e-minha.jpg');
        const g = await GastoService.add(owner.id, 'atividade', plantioId, { nome: 'Adubo', valor: 40, imagem_ids: [minha, alheia] });
        expect(g.imagens.map((i: any) => i.url)).toEqual(['https://cdn/nota-adubo.jpg']);
        const listado = (await GastoService.list(owner.id, 'atividade', plantioId)).find((x: any) => x.id === g.id) as any;
        expect(listado.imagens).toHaveLength(1);
        // Não deixa o gasto nos totais das suítes seguintes.
        await GastoService.remove(owner.id, 'atividade', plantioId, g.id);
    });

    it('attaches and removes a photo later; the resumo item carries imagens (empty = sem comprovante)', async () => {
        const semFoto = await GastoService.add(owner.id, 'atividade', plantioId, { nome: 'Lona', valor: 15 });
        expect(semFoto.imagens).toEqual([]);
        const img = await imagemDe(owner.id, 'https://cdn/recibo-lona.jpg');
        const link = await GastoService.addImagemGasto(owner.id, 'atividade', plantioId, semFoto.id, img);
        expect(link.url).toBe('https://cdn/recibo-lona.jpg');

        const r: any = await GastoService.resumo(owner.id, {});
        const itens = r.por_especie.flatMap((e: any) => e.processos.flatMap((p: any) => p.itens));
        expect(itens.find((i: any) => i.id === semFoto.id).imagens.map((i: any) => i.url)).toEqual(['https://cdn/recibo-lona.jpg']);

        await GastoService.removeImagemGasto(owner.id, 'atividade', plantioId, semFoto.id, link.id);
        const r2: any = await GastoService.resumo(owner.id, {});
        const depois = r2.por_especie.flatMap((e: any) => e.processos.flatMap((p: any) => p.itens)).find((i: any) => i.id === semFoto.id);
        expect(depois.imagens).toEqual([]);
        // Outra pessoa não anexa no gasto alheio.
        await expect(GastoService.addImagemGasto(other.id, 'atividade', plantioId, semFoto.id, img)).rejects.toThrow();
        await GastoService.remove(owner.id, 'atividade', plantioId, semFoto.id);
    });
});

describe('GastoService.list', () => {
    it('lists a plantio expenses for the owner only', async () => {
        const rows = await GastoService.list(owner.id, 'atividade', plantioId);
        expect(rows.length).toBe(1);
        expect(rows[0].nome).toBe('Sementes');
        await expect(GastoService.list(other.id, 'atividade', plantioId)).rejects.toThrow();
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
        // Tipo único (D60): todos 'producao'; cada atividade segue sendo um grupo.
        expect(procs.map((p) => p.atividade_tipo)).toEqual(['producao', 'producao', 'producao']);
        expect(procs.every((p) => p.tipo === 'atividade')).toBe(true);
        const plantioGroup = procs.find((p) => p.alvo_id === plantioId)!;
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
        expect(procs[0].atividade_tipo).toBe('producao');
        expect(procs[0].rotulo).toBe('Produção (secagem)');

        // A window entirely before any expense yields no amounts. D67
        // (2026-10-16): o card padrão é o anúncio; a espécie sem anúncio só
        // tem linha quando algum item dela cai no período — aqui, nenhuma.
        const none = await GastoService.resumo(owner.id, { from: '2020-01-01', to: '2020-12-31' });
        expect(none.total_geral).toBe(0);
        expect(none.por_especie.length).toBe(0);
    });
});

describe('GastoService.remove', () => {
    it('soft-deletes an expense and drops it from the rollup', async () => {
        const g = await GastoService.add(owner.id, 'atividade', plantioId, { nome: 'Engano', valor: 999 });
        await GastoService.remove(owner.id, 'atividade', plantioId, g.id);
        const rows = await GastoService.list(owner.id, 'atividade', plantioId);
        expect(rows.find((r) => r.id === g.id)).toBeUndefined();
        const resumo = await GastoService.resumo(owner.id);
        expect(resumo.total_geral).toBeCloseTo(92.5, 4); // unchanged
    });
});

describe('Horas trabalhadas por atividade', () => {
    it('registra horas na atividade e elas aparecem no resumo com o vínculo', async () => {
        const h = await AtividadeService.addHoras(owner.id, colheitaId, { horas: 2.5, nota: 'catação' });
        expect(h.atividade_id).toBe(colheitaId);
        expect(h.especie_id).toBe(especieId);
        const lista = await AtividadeService.listHoras(owner.id, colheitaId);
        expect(lista.map((r) => r.id)).toContain(h.id);
        const detalhe = await AtividadeService.getById(colheitaId, owner.id);
        expect(detalhe.horas).toBeCloseTo(2.5, 2);
        const resumo = await GastoService.resumo(owner.id);
        const reg = resumo.por_especie[0].registros_horas.find((r) => r.id === h.id)!;
        expect(reg.atividade?.rotulo).toBe('Produção');
        expect(resumo.por_especie[0].horas).toBeCloseTo(2.5, 2);
    });

    it('cria a atividade já com horas e recusa horas de quem não gere', async () => {
        const a = await AtividadeService.create(owner.id, { tipo: 'producao', planta_ou_semente_id: plantaId, horas: 1 });
        expect(a.horas).toBeCloseTo(1, 2);
        await expect(AtividadeService.addHoras(other.id, a.id, { horas: 1 })).rejects.toThrow();
    });
});

// Regression: the "Erro ao carregar plantas" report. PlantaService.listMine must
// load without throwing now that `denounced` is derived and `gasto` exists.
describe('PlantaService.listMine (regression guard)', () => {
    it('loads the owner plants including the nested atividades', async () => {
        const plantas = await PlantaService.listMine(owner.id);
        expect(Array.isArray(plantas)).toBe(true);
        const mine: any = plantas.find((p: any) => p.id === plantaId);
        expect(mine).toBeTruthy();
        expect(mine.denounced).toBe(false);
        expect(Array.isArray(mine.atividades)).toBe(true);
        // A colheita herdou a planta do plantio de origem — todas as três pendem na planta.
        expect(mine.atividades.map((a: any) => a.id)).toEqual(expect.arrayContaining([plantioId, colheitaId, processamentoId]));
    });
});
