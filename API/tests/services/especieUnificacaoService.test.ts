import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { EspecieUnificacaoService } from '../../src/services/especie/especieUnificacaoService';
import { ValidationError, NotFoundError, ConflictError } from '../../src/middleware/errorHandler';

// ── About this suite ─────────────────────────────────────────────────────────
// Covers EspecieUnificacaoService: merging a duplicate especie into a canonical
// one (re-pointing every child FK, tombstoning the duplicate, writing the
// audit row) and undoing that merge losslessly. The service has no permission
// gate of its own (the route layer handles that), so a plain user id is used
// as the admin. All test users use @example.com so the global clearDatabase
// scope reaps anything missed; especies and their children are cleaned in
// afterAll (child rows cascade on especie delete, except dicas, which has no
// FK relation and is removed explicitly).

const TEST_EMAIL = (label: string) =>
    `test-unif-${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;

let adminId: string;
const userIds: string[] = [];
const especieIds: string[] = [];

async function makeUser(label: string) {
    const u = await prisma.usuario.create({
        data: { email: TEST_EMAIL(label), email_validado: true },
    });
    userIds.push(u.id);
    return u.id;
}

async function makeEspecie(extra: { nome?: string; genero?: string; familia?: string } = {}) {
    const e = await prisma.especie.create({
        data: {
            nome_cientifico: extra.nome ?? `Test Unif ${randomUUID().slice(0, 8)}`,
            genero: extra.genero ?? null,
            familia: extra.familia ?? null,
            created_by: adminId,
        },
    });
    especieIds.push(e.id);
    return e.id;
}

/** Attach one row of each child table exercised here to the given especie. */
async function makeChildren(especieId: string) {
    const variedade = await prisma.variedade.create({
        data: { especie_id: especieId, nome: 'Var teste', created_by: adminId },
    });
    const planta = await prisma.plantaOuSemente.create({
        data: { especie_id: especieId, variedade_id: variedade.id, created_by: adminId },
    });
    const nome = await prisma.especieNomePopular.create({
        data: { especie_id: especieId, nome_popular: 'nome teste', created_by: adminId },
    });
    const dica = await prisma.especieDicasCultivo.create({
        data: {
            especie_id: especieId, texto: 'dica teste', created_by: adminId,
            tipo_conhecimento: 'experiencia_pessoal', declaracao_marco_legal: true,
        },
    });
    return { variedadeId: variedade.id, plantaId: planta.id, nomeId: nome.id, dicaId: dica.id };
}

async function especieIdOf(table: 'variedade' | 'plantaOuSemente' | 'especieNomePopular' | 'especieDicasCultivo', id: string) {
    const row = await (prisma as any)[table].findUnique({ where: { id }, select: { especie_id: true } });
    return row?.especie_id ?? null;
}

describe('EspecieUnificacaoService — merge / unmerge / history', () => {
    beforeAll(async () => {
        adminId = await makeUser('admin');
    });

    afterAll(async () => {
        if (especieIds.length > 0) {
            await prisma.especieUnificacao.deleteMany({
                where: { OR: [
                    { especie_duplicada_id: { in: especieIds } },
                    { especie_canonica_id: { in: especieIds } },
                ] },
            }).catch(() => {});
            await prisma.especieDicasCultivo.deleteMany({ where: { created_by: { in: userIds } } }).catch(() => {});
            // Especies recreated by unmerge (snapshot path) are not in especieIds;
            // reap by creator-less rows referenced via unificacao is not possible
            // after the rows above are gone, so clean the tracked ones plus any
            // tombstone chain members.
            await prisma.especie.deleteMany({ where: { id: { in: especieIds } } }).catch(() => {});
        }
        if (userIds.length > 0) {
            await prisma.usuario.deleteMany({ where: { id: { in: userIds } } }).catch(() => {});
        }
        await prisma.$disconnect();
    });

    // ── (1) merge ────────────────────────────────────────────────────────────
    it('merge re-aponta todas as FKs filhas, tombstona a duplicada e grava a unificação', async () => {
        const canonica = await makeEspecie({ nome: 'Zea mays', genero: 'Zea', familia: 'Poaceae' });
        const duplicada = await makeEspecie({ nome: 'Zea maiz', genero: 'Zea', familia: 'Poaceae' });
        const dup = await makeChildren(duplicada);
        const can = await makeChildren(canonica);

        const u = await EspecieUnificacaoService.merge(adminId, duplicada, canonica, '  typo  ');

        // Audit row
        expect(u.especie_duplicada_id).toBe(duplicada);
        expect(u.especie_canonica_id).toBe(canonica);
        expect(u.nome_cientifico_duplicado).toBe('Zea maiz');
        expect(u.nome_cientifico_canonico).toBe('Zea mays');
        expect(u.genero_duplicado).toBe('Zea');
        expect(u.familia_duplicado).toBe('Poaceae');
        expect(u.motivo).toBe('typo');
        expect(u.unified_by).toBe(adminId);
        expect(u.desfeita_em).toBeNull();
        expect(u.rows_removidas).toEqual({});
        const movidas = u.rows_movidas as Record<string, string[]>;
        expect(movidas.variedade).toEqual([dup.variedadeId]);
        expect(movidas.planta_ou_semente).toEqual([dup.plantaId]);
        expect(movidas.especie_nome_popular).toEqual([dup.nomeId]);
        expect(movidas.especie_dicas_cultivo).toEqual([dup.dicaId]);
        // Tables with no rows are not listed
        expect(movidas.plantio).toBeUndefined();
        expect(movidas.produto_venda).toBeUndefined();

        // Children of the duplicate now point at the canonical
        expect(await especieIdOf('variedade', dup.variedadeId)).toBe(canonica);
        expect(await especieIdOf('plantaOuSemente', dup.plantaId)).toBe(canonica);
        expect(await especieIdOf('especieNomePopular', dup.nomeId)).toBe(canonica);
        expect(await especieIdOf('especieDicasCultivo', dup.dicaId)).toBe(canonica);
        // Canonical's own children untouched
        expect(await especieIdOf('plantaOuSemente', can.plantaId)).toBe(canonica);

        // Duplicate survives as tombstone; canonical untouched
        const dupRow = await prisma.especie.findUnique({ where: { id: duplicada } });
        expect(dupRow).not.toBeNull();
        expect(dupRow!.unificada_para_id).toBe(canonica);
        const canRow = await prisma.especie.findUnique({ where: { id: canonica } });
        expect(canRow!.unificada_para_id).toBeNull();
    });

    it('merge de uma espécie já tombstonada resolve a cadeia até a canônica ativa', async () => {
        const a = await makeEspecie({ nome: 'Chain A' });
        const b = await makeEspecie({ nome: 'Chain B' });
        const c = await makeEspecie({ nome: 'Chain C' });
        await EspecieUnificacaoService.merge(adminId, b, a);
        // Passing b (already merged into a) as canonical folds c into a
        const u = await EspecieUnificacaoService.merge(adminId, c, b);
        expect(u.especie_canonica_id).toBe(a);
        expect(u.especie_duplicada_id).toBe(c);
        const cRow = await prisma.especie.findUnique({ where: { id: c } });
        expect(cRow!.unificada_para_id).toBe(a);
    });

    // ── (2) unmerge ──────────────────────────────────────────────────────────
    it('unmerge devolve as FKs à duplicada, limpa o tombstone e marca desfeita', async () => {
        const canonica = await makeEspecie({ nome: 'Undo can' });
        const duplicada = await makeEspecie({ nome: 'Undo dup' });
        const dup = await makeChildren(duplicada);
        const can = await makeChildren(canonica);
        const u = await EspecieUnificacaoService.merge(adminId, duplicada, canonica);

        const undone = await EspecieUnificacaoService.unmerge(adminId, u.id);
        expect(undone.id).toBe(u.id);
        expect(undone.desfeita_em).not.toBeNull();
        expect(undone.desfeita_por).toBe(adminId);

        expect(await especieIdOf('variedade', dup.variedadeId)).toBe(duplicada);
        expect(await especieIdOf('plantaOuSemente', dup.plantaId)).toBe(duplicada);
        expect(await especieIdOf('especieNomePopular', dup.nomeId)).toBe(duplicada);
        expect(await especieIdOf('especieDicasCultivo', dup.dicaId)).toBe(duplicada);
        // Canonical's own rows stay
        expect(await especieIdOf('plantaOuSemente', can.plantaId)).toBe(canonica);

        const dupRow = await prisma.especie.findUnique({ where: { id: duplicada } });
        expect(dupRow!.unificada_para_id).toBeNull();
    });

    it('unmerge recria a duplicada a partir do snapshot quando o estado mudou', async () => {
        const canonica = await makeEspecie({ nome: 'Snap can' });
        const duplicada = await makeEspecie({ nome: 'Snap dup', genero: 'G', familia: 'F' });
        const dup = await makeChildren(duplicada);
        const u = await EspecieUnificacaoService.merge(adminId, duplicada, canonica);

        // Someone cleared the tombstone by hand after the merge
        await prisma.especie.update({ where: { id: duplicada }, data: { unificada_para_id: null } });

        await EspecieUnificacaoService.unmerge(adminId, u.id);

        const newEspecieId = await especieIdOf('plantaOuSemente', dup.plantaId);
        expect(newEspecieId).not.toBe(duplicada);
        expect(newEspecieId).not.toBe(canonica);
        const recriada = await prisma.especie.findUnique({ where: { id: newEspecieId! } });
        expect(recriada).toMatchObject({ nome_cientifico: 'Snap dup', genero: 'G', familia: 'F', unificada_para_id: null });
        especieIds.push(newEspecieId!);
        expect(await especieIdOf('variedade', dup.variedadeId)).toBe(newEspecieId);
    });

    // ── (3) merge validation ─────────────────────────────────────────────────
    it('merge de uma espécie nela mesma → ConflictError', async () => {
        const e = await makeEspecie();
        await expect(EspecieUnificacaoService.merge(adminId, e, e)).rejects.toBeInstanceOf(ConflictError);
    });

    it('merge de duplicada e canônica que já resolvem à mesma cabeça → ConflictError', async () => {
        const a = await makeEspecie();
        const b = await makeEspecie();
        await EspecieUnificacaoService.merge(adminId, b, a);
        await expect(EspecieUnificacaoService.merge(adminId, b, a)).rejects.toBeInstanceOf(ConflictError);
    });

    it('merge com id inexistente → NotFoundError (duplicada e canônica)', async () => {
        const e = await makeEspecie();
        await expect(EspecieUnificacaoService.merge(adminId, randomUUID(), e)).rejects.toBeInstanceOf(NotFoundError);
        await expect(EspecieUnificacaoService.merge(adminId, e, randomUUID())).rejects.toBeInstanceOf(NotFoundError);
    });

    it('merge sem ids → ValidationError', async () => {
        const e = await makeEspecie();
        await expect(EspecieUnificacaoService.merge(adminId, '', e)).rejects.toBeInstanceOf(ValidationError);
        await expect(EspecieUnificacaoService.merge(adminId, e, '')).rejects.toBeInstanceOf(ValidationError);
    });

    // ── (4) unmerge validation ───────────────────────────────────────────────
    it('unmerge de unificação já desfeita → ConflictError', async () => {
        const canonica = await makeEspecie();
        const duplicada = await makeEspecie();
        const u = await EspecieUnificacaoService.merge(adminId, duplicada, canonica);
        await EspecieUnificacaoService.unmerge(adminId, u.id);
        await expect(EspecieUnificacaoService.unmerge(adminId, u.id)).rejects.toBeInstanceOf(ConflictError);
    });

    it('unmerge de unificação inexistente → NotFoundError', async () => {
        await expect(EspecieUnificacaoService.unmerge(adminId, randomUUID())).rejects.toBeInstanceOf(NotFoundError);
    });

    // ── (5) history ──────────────────────────────────────────────────────────
    it('listHistory devolve a unificação com nomes e admins envolvidos', async () => {
        const canonica = await makeEspecie({ nome: 'Hist can' });
        const duplicada = await makeEspecie({ nome: 'Hist dup' });
        const u = await EspecieUnificacaoService.merge(adminId, duplicada, canonica, 'histórico');
        await EspecieUnificacaoService.unmerge(adminId, u.id);

        const list = await EspecieUnificacaoService.listHistory(200);
        const found = list.find((x) => x.id === u.id);
        expect(found).toBeDefined();
        expect(found!.nome_cientifico_duplicado).toBe('Hist dup');
        expect(found!.nome_cientifico_canonico).toBe('Hist can');
        expect(found!.motivo).toBe('histórico');
        expect(found!.unifier.id).toBe(adminId);
        expect(found!.desfazedor?.id).toBe(adminId);
        // Ordered newest first
        for (let i = 1; i < list.length; i++) {
            expect(list[i - 1].unified_at.getTime()).toBeGreaterThanOrEqual(list[i].unified_at.getTime());
        }
    });
});
