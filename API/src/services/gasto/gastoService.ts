import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError } from '../../middleware/errorHandler';
import { PlantioAuthService } from '../plantio/plantioAuthService';
import { ColheitaAuthService } from '../colheita/colheitaAuthService';
import { ProcessamentoAuthService } from '../processamento/processamentoAuthService';
import { PlantaAuthService } from '../planta/plantaAuthService';

/**
 * Expense records (gastos). A single `gasto` table attributes each expense to
 * exactly one of: a plantio, a colheita, a processamento or a planta_ou_semente
 * (at least one is required — enforced by chk_gasto_alvo in SQL). This service
 * mirrors the per-entity comentário pattern but is generic over the target type.
 *
 * Gastos are *private financial data*: only the owner of the target (the one who
 * can manage it) may add, list or remove them. There is no public listing — the
 * visibility flags on the target are irrelevant here.
 */

export type GastoAlvoTipo = 'plantio' | 'colheita' | 'processamento' | 'planta';

// Maps a target type to its FK column on `gasto`.
const ALVO_FIELD: Record<GastoAlvoTipo, 'plantio_id' | 'colheita_id' | 'processamento_id' | 'planta_ou_semente_id'> = {
    plantio: 'plantio_id',
    colheita: 'colheita_id',
    processamento: 'processamento_id',
    planta: 'planta_ou_semente_id',
};

const NOME_MAX = 255;
const DESCRICAO_MAX = 2000;

export class GastoService {
    // ── Authorization (owner-only; delegates to each entity's AuthService) ─────
    private static async assertCanManage(userId: string, tipo: GastoAlvoTipo, alvoId: string): Promise<void> {
        switch (tipo) {
            case 'plantio':       return PlantioAuthService.assertCanManage(userId, alvoId);
            case 'colheita':      return ColheitaAuthService.assertCanManage(userId, alvoId);
            case 'processamento': return ProcessamentoAuthService.assertCanManage(userId, alvoId);
            case 'planta':        return PlantaAuthService.assertCanManage(userId, alvoId);
        }
    }

    private static async canManage(userId: string, tipo: GastoAlvoTipo, alvoId: string): Promise<boolean> {
        switch (tipo) {
            case 'plantio':       return PlantioAuthService.canManage(userId, alvoId);
            case 'colheita':      return ColheitaAuthService.canManage(userId, alvoId);
            case 'processamento': return ProcessamentoAuthService.canManage(userId, alvoId);
            case 'planta':        return PlantaAuthService.canManage(userId, alvoId);
        }
    }

    private static parseDate(d: string | null | undefined): Date | null {
        if (!d) return null;
        const trimmed = d.trim();
        if (!trimmed) return null;
        const parsed = new Date(trimmed);
        if (Number.isNaN(parsed.getTime())) throw new ValidationError('data_gasto inválida');
        return parsed;
    }

    private static parseValor(v: unknown): number {
        const n = typeof v === 'number' ? v : Number(v);
        if (!Number.isFinite(n)) throw new ValidationError('Valor inválido');
        if (n <= 0) throw new ValidationError('Valor deve ser maior que zero');
        // DECIMAL(14,4) — guard against absurd magnitudes before the DB rejects it.
        if (n >= 1e10) throw new ValidationError('Valor muito alto');
        // Round to 4 decimal places to match the column scale.
        return Math.round(n * 1e4) / 1e4;
    }

    private static gastoSelect = {
        id: true,
        nome: true,
        valor: true,
        descricao: true,
        data_gasto: true,
        created_by: true,
        created_at: true,
    } as const;

    private static serialize<T extends { valor: any }>(g: T): Omit<T, 'valor'> & { valor: number } {
        return { ...g, valor: Number(g.valor) };
    }

    // ── CRUD ───────────────────────────────────────────────────────────────────
    static async add(
        userId: string,
        tipo: GastoAlvoTipo,
        alvoId: string,
        input: { nome: string; valor: unknown; descricao?: string | null; data_gasto?: string | null },
    ) {
        await this.assertCanManage(userId, tipo, alvoId);

        const nome = (input.nome ?? '').trim();
        if (!nome) throw new ValidationError('Nome do gasto não pode ser vazio');
        if (nome.length > NOME_MAX) throw new ValidationError(`Nome muito longo (máximo ${NOME_MAX} caracteres)`);
        const descricao = (input.descricao ?? '').trim() || null;
        if (descricao && descricao.length > DESCRICAO_MAX) {
            throw new ValidationError(`Descrição muito longa (máximo ${DESCRICAO_MAX} caracteres)`);
        }
        const valor = this.parseValor(input.valor);

        const row = await prisma.gasto.create({
            data: {
                [ALVO_FIELD[tipo]]: alvoId,
                nome,
                valor,
                descricao,
                data_gasto: this.parseDate(input.data_gasto),
                created_by: userId,
            } as any,
            select: this.gastoSelect,
        });
        return this.serialize(row);
    }

    static async list(userId: string, tipo: GastoAlvoTipo, alvoId: string) {
        await this.assertCanManage(userId, tipo, alvoId);
        const rows = await prisma.gasto.findMany({
            where: { [ALVO_FIELD[tipo]]: alvoId, deleted: false },
            orderBy: [
                { data_gasto: { sort: 'asc', nulls: 'last' } },
                { created_at: 'asc' },
            ],
            select: this.gastoSelect,
        });
        return rows.map((r) => this.serialize(r));
    }

    static async remove(userId: string, tipo: GastoAlvoTipo, alvoId: string, gastoId: string) {
        const existing = await prisma.gasto.findUnique({
            where: { id: gastoId },
            select: { created_by: true, deleted: true, [ALVO_FIELD[tipo]]: true } as any,
        });
        if (!existing || existing.deleted || (existing as any)[ALVO_FIELD[tipo]] !== alvoId) {
            throw new NotFoundError('Gasto');
        }
        const isAuthor = existing.created_by === userId;
        if (!isAuthor && !(await this.canManage(userId, tipo, alvoId))) {
            await this.assertCanManage(userId, tipo, alvoId); // throws the standard 403
        }
        await prisma.gasto.update({
            where: { id: gastoId },
            data: { deleted: true, deleted_by: userId, deleted_at: new Date() },
        });
    }

    // ── Report — totals per species and per process ─────────────────────────────
    /**
     * All of the user's own expenses, rolled up two ways:
     *   - por_especie: total + count grouped by species
     *   - por_processo: each plantio/colheita/processamento/planta the user spent
     *     on, with its line items (what the money went on)
     */
    static async resumo(userId: string) {
        const especieSel = { select: { especie_id: true, especie: { select: { nome_cientifico: true } } } };
        const rows = await prisma.gasto.findMany({
            where: { created_by: userId, deleted: false },
            orderBy: [{ data_gasto: { sort: 'asc', nulls: 'last' } }, { created_at: 'asc' }],
            select: {
                id: true,
                nome: true,
                valor: true,
                descricao: true,
                data_gasto: true,
                created_at: true,
                plantio_id: true,
                colheita_id: true,
                processamento_id: true,
                planta_ou_semente_id: true,
                plantio: { select: { especie_id: true, data_plantio: true, descricao: true, especie: { select: { nome_cientifico: true } } } },
                colheita: { select: { especie_id: true, data_colheita: true, descricao: true, especie: { select: { nome_cientifico: true } } } },
                processamento: { select: { especie_id: true, tipo: true, data_processamento: true, descricao: true, especie: { select: { nome_cientifico: true } } } },
                planta_ou_semente: {
                    select: {
                        especie_id: true,
                        especie: { select: { nome_cientifico: true } },
                        planta_nomes: { orderBy: { created_at: 'desc' as const }, take: 1, select: { nome: true } },
                    },
                },
            },
        });

        const SEM_ESPECIE = '__sem_especie__';
        type ProcGroup = {
            tipo: GastoAlvoTipo; alvo_id: string;
            especie_id: string | null; especie_nome: string | null;
            data: Date | null; rotulo: string;
            total: number;
            itens: { id: string; nome: string; valor: number; descricao: string | null; data_gasto: Date | null }[];
        };
        const porEspecie = new Map<string, { especie_id: string | null; especie_nome: string | null; total: number; count: number }>();
        const porProcesso = new Map<string, ProcGroup>();

        for (const g of rows) {
            const valor = Number(g.valor);

            // Resolve which target this gasto points at + its species + a label.
            let tipo: GastoAlvoTipo;
            let alvoId: string;
            let especieId: string | null = null;
            let especieNome: string | null = null;
            let data: Date | null = null;
            let rotulo = '';
            if (g.plantio_id && g.plantio) {
                tipo = 'plantio'; alvoId = g.plantio_id;
                especieId = g.plantio.especie_id; especieNome = g.plantio.especie?.nome_cientifico ?? null;
                data = g.plantio.data_plantio; rotulo = 'Plantio';
            } else if (g.colheita_id && g.colheita) {
                tipo = 'colheita'; alvoId = g.colheita_id;
                especieId = g.colheita.especie_id; especieNome = g.colheita.especie?.nome_cientifico ?? null;
                data = g.colheita.data_colheita; rotulo = 'Colheita';
            } else if (g.processamento_id && g.processamento) {
                tipo = 'processamento'; alvoId = g.processamento_id;
                especieId = g.processamento.especie_id; especieNome = g.processamento.especie?.nome_cientifico ?? null;
                data = g.processamento.data_processamento;
                rotulo = g.processamento.tipo ? `Processamento (${g.processamento.tipo})` : 'Processamento';
            } else if (g.planta_ou_semente_id && g.planta_ou_semente) {
                tipo = 'planta'; alvoId = g.planta_ou_semente_id;
                especieId = g.planta_ou_semente.especie_id; especieNome = g.planta_ou_semente.especie?.nome_cientifico ?? null;
                rotulo = g.planta_ou_semente.planta_nomes[0]?.nome ?? 'Planta';
            } else {
                continue; // orphan (target soft-deleted out of view) — skip
            }

            // por_especie
            const ekey = especieId ?? SEM_ESPECIE;
            const eAgg = porEspecie.get(ekey) ?? { especie_id: especieId, especie_nome: especieNome, total: 0, count: 0 };
            eAgg.total += valor; eAgg.count += 1;
            porEspecie.set(ekey, eAgg);

            // por_processo
            const pkey = `${tipo}:${alvoId}`;
            const pAgg = porProcesso.get(pkey) ?? {
                tipo, alvo_id: alvoId, especie_id: especieId, especie_nome: especieNome,
                data, rotulo, total: 0, itens: [],
            };
            pAgg.total += valor;
            pAgg.itens.push({ id: g.id, nome: g.nome, valor, descricao: g.descricao, data_gasto: g.data_gasto });
            porProcesso.set(pkey, pAgg);
        }

        const por_especie = [...porEspecie.values()]
            .map((e) => ({ ...e, total: Math.round(e.total * 1e4) / 1e4 }))
            .sort((a, b) => b.total - a.total);
        const por_processo = [...porProcesso.values()]
            .map((p) => ({ ...p, total: Math.round(p.total * 1e4) / 1e4 }))
            .sort((a, b) => b.total - a.total);
        const total_geral = Math.round(por_especie.reduce((s, e) => s + e.total, 0) * 1e4) / 1e4;

        return { total_geral, por_especie, por_processo };
    }
}
