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
    static async resumo(userId: string, opts: { from?: string | null; to?: string | null } = {}) {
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
                plantio: { select: { especie_id: true, data_plantio: true, descricao: true, especie: { select: { nome_cientifico: true, nomes_populares: { orderBy: { created_at: 'asc' as const }, take: 1, select: { nome_popular: true } } } } } },
                colheita: { select: { especie_id: true, data_colheita: true, descricao: true, especie: { select: { nome_cientifico: true, nomes_populares: { orderBy: { created_at: 'asc' as const }, take: 1, select: { nome_popular: true } } } } } },
                processamento: { select: { especie_id: true, tipo: true, data_processamento: true, descricao: true, especie: { select: { nome_cientifico: true, nomes_populares: { orderBy: { created_at: 'asc' as const }, take: 1, select: { nome_popular: true } } } } } },
                planta_ou_semente: {
                    select: {
                        especie_id: true,
                        especie: { select: { nome_cientifico: true, nomes_populares: { orderBy: { created_at: 'asc' as const }, take: 1, select: { nome_popular: true } } } },
                        planta_nomes: { orderBy: { created_at: 'desc' as const }, take: 1, select: { nome: true } },
                    },
                },
            },
        });

        // Date-range bounds (inclusive). The effective date of an expense is its
        // data_gasto when set, otherwise the record's created_at — so undated
        // expenses still land in a span via when they were registered.
        const fromTs = opts.from ? Date.parse(opts.from) : NaN;
        const toTs = opts.to ? Date.parse(`${opts.to}T23:59:59.999`) : NaN;
        const inRange = (g: { data_gasto: Date | null; created_at: Date }): boolean => {
            const eff = (g.data_gasto ?? g.created_at).getTime();
            if (!Number.isNaN(fromTs) && eff < fromTs) return false;
            if (!Number.isNaN(toTs) && eff > toTs) return false;
            return true;
        };
        const round = (n: number) => Math.round(n * 1e4) / 1e4;

        const SEM_ESPECIE = '__sem_especie__';
        type ProcGroup = {
            tipo: GastoAlvoTipo; alvo_id: string;
            especie_id: string | null; especie_nome: string | null;
            data: Date | null; rotulo: string;
            total: number;
            itens: { id: string; nome: string; valor: number; descricao: string | null; data_gasto: Date | null }[];
        };
        type VendaGroup = { produto_id: string; titulo: string; unidades: number; receita: number };
        type EspGroup = {
            especie_id: string | null; especie_nome: string | null; especie_nome_popular: string | null;
            total: number; count: number;
            processos: Map<string, ProcGroup>;
            earned: number;
            vendas: Map<string, VendaGroup>;
        };
        const porEspecie = new Map<string, EspGroup>();
        const ensureEsp = (
            key: string, especieId: string | null, nome: string | null, popular: string | null,
        ): EspGroup => {
            let e = porEspecie.get(key);
            if (!e) {
                e = {
                    especie_id: especieId, especie_nome: nome, especie_nome_popular: popular,
                    total: 0, count: 0, processos: new Map<string, ProcGroup>(), earned: 0, vendas: new Map<string, VendaGroup>(),
                };
                porEspecie.set(key, e);
            } else {
                // Backfill names if an earlier (gastos-only or sales-only) pass left them null.
                if (!e.especie_nome && nome) e.especie_nome = nome;
                if (!e.especie_nome_popular && popular) e.especie_nome_popular = popular;
            }
            return e;
        };

        for (const g of rows) {
            if (!inRange(g)) continue;
            const valor = Number(g.valor);

            // Resolve which target this gasto points at + its species + a label.
            let tipo: GastoAlvoTipo;
            let alvoId: string;
            let especieId: string | null = null;
            let especieNome: string | null = null;
            let especieNomePopular: string | null = null;
            let data: Date | null = null;
            let rotulo = '';
            if (g.plantio_id && g.plantio) {
                tipo = 'plantio'; alvoId = g.plantio_id;
                especieId = g.plantio.especie_id; especieNome = g.plantio.especie?.nome_cientifico ?? null;
                especieNomePopular = g.plantio.especie?.nomes_populares[0]?.nome_popular ?? null;
                data = g.plantio.data_plantio; rotulo = 'Plantio';
            } else if (g.colheita_id && g.colheita) {
                tipo = 'colheita'; alvoId = g.colheita_id;
                especieId = g.colheita.especie_id; especieNome = g.colheita.especie?.nome_cientifico ?? null;
                especieNomePopular = g.colheita.especie?.nomes_populares[0]?.nome_popular ?? null;
                data = g.colheita.data_colheita; rotulo = 'Colheita';
            } else if (g.processamento_id && g.processamento) {
                tipo = 'processamento'; alvoId = g.processamento_id;
                especieId = g.processamento.especie_id; especieNome = g.processamento.especie?.nome_cientifico ?? null;
                especieNomePopular = g.processamento.especie?.nomes_populares[0]?.nome_popular ?? null;
                data = g.processamento.data_processamento;
                rotulo = g.processamento.tipo ? `Processamento (${g.processamento.tipo})` : 'Processamento';
            } else if (g.planta_ou_semente_id && g.planta_ou_semente) {
                tipo = 'planta'; alvoId = g.planta_ou_semente_id;
                especieId = g.planta_ou_semente.especie_id; especieNome = g.planta_ou_semente.especie?.nome_cientifico ?? null;
                especieNomePopular = g.planta_ou_semente.especie?.nomes_populares[0]?.nome_popular ?? null;
                rotulo = g.planta_ou_semente.planta_nomes[0]?.nome ?? 'Planta';
            } else {
                continue; // orphan (target soft-deleted out of view) — skip
            }

            const ekey = especieId ?? SEM_ESPECIE;
            const eAgg = ensureEsp(ekey, especieId, especieNome, especieNomePopular);
            eAgg.total += valor; eAgg.count += 1;

            // Nest the process group inside its species.
            const pkey = `${tipo}:${alvoId}`;
            const pAgg = eAgg.processos.get(pkey) ?? {
                tipo, alvo_id: alvoId, especie_id: especieId, especie_nome: especieNome,
                data, rotulo, total: 0, itens: [],
            };
            pAgg.total += valor;
            pAgg.itens.push({ id: g.id, nome: g.nome, valor, descricao: g.descricao, data_gasto: g.data_gasto });
            eAgg.processos.set(pkey, pAgg);
        }

        // ── Earnings from marketplace sales (seller side) ────────────────────────
        // A sale counts as earned once it's paid and not refunded/cancelled. Each
        // sold product is mapped to a species through its provenance link
        // (processamento → colheita → plantio especie_id, first available).
        const EARNING_STATUS = ['pago', 'separado', 'conferido', 'entregue'];
        const vendaRows = await prisma.compraProduto.findMany({
            where: { compra: { usuario_vendedor_id: userId, status: { in: EARNING_STATUS } } },
            select: {
                post_id: true,
                quantidade: true,
                preco_unitario_snapshot: true,
                titulo_snapshot: true,
                compra: { select: { paid_at: true, timestamp: true } },
            },
        });
        const inRangeSale = (c: { paid_at: Date | null; timestamp: Date }): boolean => {
            const eff = (c.paid_at ?? c.timestamp).getTime();
            if (!Number.isNaN(fromTs) && eff < fromTs) return false;
            if (!Number.isNaN(toTs) && eff > toTs) return false;
            return true;
        };
        const salesByProduct = new Map<string, VendaGroup>();
        for (const v of vendaRows) {
            if (!inRangeSale(v.compra)) continue;
            const receita = Number(v.preco_unitario_snapshot) * v.quantidade;
            const agg = salesByProduct.get(v.post_id)
                ?? { produto_id: v.post_id, titulo: v.titulo_snapshot ?? 'Produto', unidades: 0, receita: 0 };
            agg.unidades += v.quantidade;
            agg.receita += receita;
            salesByProduct.set(v.post_id, agg);
        }

        // Resolve each sold product → species via its provenance link.
        const postIds = [...salesByProduct.keys()];
        const prodEspecie = new Map<string, { especie_id: string | null; nome: string | null; popular: string | null }>();
        if (postIds.length) {
            const especieSel = {
                select: {
                    especie_id: true,
                    especie: { select: { nome_cientifico: true, nomes_populares: { orderBy: { created_at: 'asc' as const }, take: 1, select: { nome_popular: true } } } },
                },
            };
            const prods = await prisma.produtoVenda.findMany({
                where: { id: { in: postIds } },
                select: { id: true, plantio: especieSel, colheita: especieSel, processamento: especieSel },
            });
            for (const p of prods) {
                const src = p.processamento ?? p.colheita ?? p.plantio ?? null;
                prodEspecie.set(p.id, {
                    especie_id: src?.especie_id ?? null,
                    nome: src?.especie?.nome_cientifico ?? null,
                    popular: src?.especie?.nomes_populares[0]?.nome_popular ?? null,
                });
            }
        }

        // Fold per-product sales into their species group.
        for (const sale of salesByProduct.values()) {
            const pe = prodEspecie.get(sale.produto_id) ?? { especie_id: null, nome: null, popular: null };
            const ekey = pe.especie_id ?? SEM_ESPECIE;
            const eAgg = ensureEsp(ekey, pe.especie_id, pe.nome, pe.popular);
            eAgg.earned += sale.receita;
            eAgg.vendas.set(sale.produto_id, { ...sale, receita: round(sale.receita) });
        }

        const por_especie = [...porEspecie.values()]
            .map((e) => ({
                especie_id: e.especie_id,
                especie_nome: e.especie_nome,
                especie_nome_popular: e.especie_nome_popular,
                total: round(e.total),
                count: e.count,
                earned: round(e.earned),
                processos: [...e.processos.values()]
                    .map((p) => ({ ...p, total: round(p.total) }))
                    .sort((a, b) => b.total - a.total),
                vendas: [...e.vendas.values()].sort((a, b) => b.receita - a.receita),
            }))
            // Order by overall financial footprint (gastos + ganhos) per species.
            .sort((a, b) => (b.total + b.earned) - (a.total + a.earned));
        const total_geral = round(por_especie.reduce((s, e) => s + e.total, 0));
        const total_earned = round(por_especie.reduce((s, e) => s + e.earned, 0));

        return { total_geral, total_earned, from: opts.from ?? null, to: opts.to ?? null, por_especie };
    }
}
