"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GastoService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const plantioAuthService_1 = require("../plantio/plantioAuthService");
const colheitaAuthService_1 = require("../colheita/colheitaAuthService");
const processamentoAuthService_1 = require("../processamento/processamentoAuthService");
const plantaAuthService_1 = require("../planta/plantaAuthService");
// Maps a target type to its FK column on `gasto`.
const ALVO_FIELD = {
    plantio: 'plantio_id',
    colheita: 'colheita_id',
    processamento: 'processamento_id',
    planta: 'planta_ou_semente_id',
};
const NOME_MAX = 255;
const DESCRICAO_MAX = 2000;
class GastoService {
    // ── Authorization (owner-only; delegates to each entity's AuthService) ─────
    static async assertCanManage(userId, tipo, alvoId) {
        switch (tipo) {
            case 'plantio': return plantioAuthService_1.PlantioAuthService.assertCanManage(userId, alvoId);
            case 'colheita': return colheitaAuthService_1.ColheitaAuthService.assertCanManage(userId, alvoId);
            case 'processamento': return processamentoAuthService_1.ProcessamentoAuthService.assertCanManage(userId, alvoId);
            case 'planta': return plantaAuthService_1.PlantaAuthService.assertCanManage(userId, alvoId);
        }
    }
    static async canManage(userId, tipo, alvoId) {
        switch (tipo) {
            case 'plantio': return plantioAuthService_1.PlantioAuthService.canManage(userId, alvoId);
            case 'colheita': return colheitaAuthService_1.ColheitaAuthService.canManage(userId, alvoId);
            case 'processamento': return processamentoAuthService_1.ProcessamentoAuthService.canManage(userId, alvoId);
            case 'planta': return plantaAuthService_1.PlantaAuthService.canManage(userId, alvoId);
        }
    }
    static parseDate(d) {
        if (!d)
            return null;
        const trimmed = d.trim();
        if (!trimmed)
            return null;
        const parsed = new Date(trimmed);
        if (Number.isNaN(parsed.getTime()))
            throw new errorHandler_1.ValidationError('data_gasto inválida');
        return parsed;
    }
    static parseValor(v) {
        const n = typeof v === 'number' ? v : Number(v);
        if (!Number.isFinite(n))
            throw new errorHandler_1.ValidationError('Valor inválido');
        if (n <= 0)
            throw new errorHandler_1.ValidationError('Valor deve ser maior que zero');
        // DECIMAL(14,4) — guard against absurd magnitudes before the DB rejects it.
        if (n >= 1e10)
            throw new errorHandler_1.ValidationError('Valor muito alto');
        // Round to 4 decimal places to match the column scale.
        return Math.round(n * 1e4) / 1e4;
    }
    static serialize(g) {
        return { ...g, valor: Number(g.valor) };
    }
    // ── CRUD ───────────────────────────────────────────────────────────────────
    static async add(userId, tipo, alvoId, input) {
        await this.assertCanManage(userId, tipo, alvoId);
        const nome = (input.nome ?? '').trim();
        if (!nome)
            throw new errorHandler_1.ValidationError('Nome do gasto não pode ser vazio');
        if (nome.length > NOME_MAX)
            throw new errorHandler_1.ValidationError(`Nome muito longo (máximo ${NOME_MAX} caracteres)`);
        const descricao = (input.descricao ?? '').trim() || null;
        if (descricao && descricao.length > DESCRICAO_MAX) {
            throw new errorHandler_1.ValidationError(`Descrição muito longa (máximo ${DESCRICAO_MAX} caracteres)`);
        }
        const valor = this.parseValor(input.valor);
        const row = await prismaClient_1.prisma.gasto.create({
            data: {
                [ALVO_FIELD[tipo]]: alvoId,
                nome,
                valor,
                descricao,
                data_gasto: this.parseDate(input.data_gasto),
                created_by: userId,
            },
            select: this.gastoSelect,
        });
        return this.serialize(row);
    }
    static async list(userId, tipo, alvoId) {
        await this.assertCanManage(userId, tipo, alvoId);
        const rows = await prismaClient_1.prisma.gasto.findMany({
            where: { [ALVO_FIELD[tipo]]: alvoId, deleted: false },
            orderBy: [
                { data_gasto: { sort: 'asc', nulls: 'last' } },
                { created_at: 'asc' },
            ],
            select: this.gastoSelect,
        });
        return rows.map((r) => this.serialize(r));
    }
    static async remove(userId, tipo, alvoId, gastoId) {
        const existing = await prismaClient_1.prisma.gasto.findUnique({
            where: { id: gastoId },
            select: { created_by: true, deleted: true, [ALVO_FIELD[tipo]]: true },
        });
        if (!existing || existing.deleted || existing[ALVO_FIELD[tipo]] !== alvoId) {
            throw new errorHandler_1.NotFoundError('Gasto');
        }
        const isAuthor = existing.created_by === userId;
        if (!isAuthor && !(await this.canManage(userId, tipo, alvoId))) {
            await this.assertCanManage(userId, tipo, alvoId); // throws the standard 403
        }
        await prismaClient_1.prisma.gasto.update({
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
    static async resumo(userId, opts = {}) {
        const rows = await prismaClient_1.prisma.gasto.findMany({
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
                plantio: { select: { especie_id: true, data_plantio: true, descricao: true, especie: { select: { nome_cientifico: true, nomes_populares: { orderBy: { created_at: 'asc' }, take: 1, select: { nome_popular: true } } } } } },
                colheita: { select: { especie_id: true, data_colheita: true, descricao: true, especie: { select: { nome_cientifico: true, nomes_populares: { orderBy: { created_at: 'asc' }, take: 1, select: { nome_popular: true } } } } } },
                processamento: { select: { especie_id: true, tipo: true, data_processamento: true, descricao: true, especie: { select: { nome_cientifico: true, nomes_populares: { orderBy: { created_at: 'asc' }, take: 1, select: { nome_popular: true } } } } } },
                planta_ou_semente: {
                    select: {
                        especie_id: true,
                        especie: { select: { nome_cientifico: true, nomes_populares: { orderBy: { created_at: 'asc' }, take: 1, select: { nome_popular: true } } } },
                        planta_nomes: { orderBy: { created_at: 'desc' }, take: 1, select: { nome: true } },
                    },
                },
            },
        });
        // Date-range bounds (inclusive). The effective date of an expense is its
        // data_gasto when set, otherwise the record's created_at — so undated
        // expenses still land in a span via when they were registered.
        const fromTs = opts.from ? Date.parse(opts.from) : NaN;
        const toTs = opts.to ? Date.parse(`${opts.to}T23:59:59.999`) : NaN;
        const inRange = (g) => {
            const eff = (g.data_gasto ?? g.created_at).getTime();
            if (!Number.isNaN(fromTs) && eff < fromTs)
                return false;
            if (!Number.isNaN(toTs) && eff > toTs)
                return false;
            return true;
        };
        const round = (n) => Math.round(n * 1e4) / 1e4;
        const SEM_ESPECIE = '__sem_especie__';
        const porEspecie = new Map();
        const ensureEsp = (key, especieId, nome, popular) => {
            let e = porEspecie.get(key);
            if (!e) {
                e = {
                    especie_id: especieId, especie_nome: nome, especie_nome_popular: popular,
                    total: 0, count: 0, processos: new Map(), earned: 0, vendas: new Map(),
                };
                porEspecie.set(key, e);
            }
            else {
                // Backfill names if an earlier (gastos-only or sales-only) pass left them null.
                if (!e.especie_nome && nome)
                    e.especie_nome = nome;
                if (!e.especie_nome_popular && popular)
                    e.especie_nome_popular = popular;
            }
            return e;
        };
        for (const g of rows) {
            if (!inRange(g))
                continue;
            const valor = Number(g.valor);
            // Resolve which target this gasto points at + its species + a label.
            let tipo;
            let alvoId;
            let especieId = null;
            let especieNome = null;
            let especieNomePopular = null;
            let data = null;
            let rotulo = '';
            if (g.plantio_id && g.plantio) {
                tipo = 'plantio';
                alvoId = g.plantio_id;
                especieId = g.plantio.especie_id;
                especieNome = g.plantio.especie?.nome_cientifico ?? null;
                especieNomePopular = g.plantio.especie?.nomes_populares[0]?.nome_popular ?? null;
                data = g.plantio.data_plantio;
                rotulo = 'Plantio';
            }
            else if (g.colheita_id && g.colheita) {
                tipo = 'colheita';
                alvoId = g.colheita_id;
                especieId = g.colheita.especie_id;
                especieNome = g.colheita.especie?.nome_cientifico ?? null;
                especieNomePopular = g.colheita.especie?.nomes_populares[0]?.nome_popular ?? null;
                data = g.colheita.data_colheita;
                rotulo = 'Colheita';
            }
            else if (g.processamento_id && g.processamento) {
                tipo = 'processamento';
                alvoId = g.processamento_id;
                especieId = g.processamento.especie_id;
                especieNome = g.processamento.especie?.nome_cientifico ?? null;
                especieNomePopular = g.processamento.especie?.nomes_populares[0]?.nome_popular ?? null;
                data = g.processamento.data_processamento;
                rotulo = g.processamento.tipo ? `Processamento (${g.processamento.tipo})` : 'Processamento';
            }
            else if (g.planta_ou_semente_id && g.planta_ou_semente) {
                tipo = 'planta';
                alvoId = g.planta_ou_semente_id;
                especieId = g.planta_ou_semente.especie_id;
                especieNome = g.planta_ou_semente.especie?.nome_cientifico ?? null;
                especieNomePopular = g.planta_ou_semente.especie?.nomes_populares[0]?.nome_popular ?? null;
                rotulo = g.planta_ou_semente.planta_nomes[0]?.nome ?? 'Planta';
            }
            else {
                continue; // orphan (target soft-deleted out of view) — skip
            }
            const ekey = especieId ?? SEM_ESPECIE;
            const eAgg = ensureEsp(ekey, especieId, especieNome, especieNomePopular);
            eAgg.total += valor;
            eAgg.count += 1;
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
        const vendaRows = await prismaClient_1.prisma.compraProduto.findMany({
            where: { compra: { usuario_vendedor_id: userId, status: { in: EARNING_STATUS } } },
            select: {
                post_id: true,
                quantidade: true,
                preco_unitario_snapshot: true,
                titulo_snapshot: true,
                compra: { select: { paid_at: true, timestamp: true } },
            },
        });
        const inRangeSale = (c) => {
            const eff = (c.paid_at ?? c.timestamp).getTime();
            if (!Number.isNaN(fromTs) && eff < fromTs)
                return false;
            if (!Number.isNaN(toTs) && eff > toTs)
                return false;
            return true;
        };
        const salesByProduct = new Map();
        for (const v of vendaRows) {
            if (!inRangeSale(v.compra))
                continue;
            const receita = Number(v.preco_unitario_snapshot) * v.quantidade;
            const agg = salesByProduct.get(v.post_id)
                ?? { produto_id: v.post_id, titulo: v.titulo_snapshot ?? 'Produto', unidades: 0, receita: 0 };
            agg.unidades += v.quantidade;
            agg.receita += receita;
            salesByProduct.set(v.post_id, agg);
        }
        // Resolve each sold product → species via its provenance link.
        const postIds = [...salesByProduct.keys()];
        const prodEspecie = new Map();
        if (postIds.length) {
            const especieSel = {
                select: {
                    especie_id: true,
                    especie: { select: { nome_cientifico: true, nomes_populares: { orderBy: { created_at: 'asc' }, take: 1, select: { nome_popular: true } } } },
                },
            };
            const prods = await prismaClient_1.prisma.produtoVenda.findMany({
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
exports.GastoService = GastoService;
GastoService.gastoSelect = {
    id: true,
    nome: true,
    valor: true,
    descricao: true,
    data_gasto: true,
    created_by: true,
    created_at: true,
};
//# sourceMappingURL=gastoService.js.map