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
    static async resumo(userId) {
        const especieSel = { select: { especie_id: true, especie: { select: { nome_cientifico: true } } } };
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
                plantio: { select: { especie_id: true, data_plantio: true, descricao: true, especie: { select: { nome_cientifico: true } } } },
                colheita: { select: { especie_id: true, data_colheita: true, descricao: true, especie: { select: { nome_cientifico: true } } } },
                processamento: { select: { especie_id: true, tipo: true, data_processamento: true, descricao: true, especie: { select: { nome_cientifico: true } } } },
                planta_ou_semente: {
                    select: {
                        especie_id: true,
                        especie: { select: { nome_cientifico: true } },
                        planta_nomes: { orderBy: { created_at: 'desc' }, take: 1, select: { nome: true } },
                    },
                },
            },
        });
        const SEM_ESPECIE = '__sem_especie__';
        const porEspecie = new Map();
        const porProcesso = new Map();
        for (const g of rows) {
            const valor = Number(g.valor);
            // Resolve which target this gasto points at + its species + a label.
            let tipo;
            let alvoId;
            let especieId = null;
            let especieNome = null;
            let data = null;
            let rotulo = '';
            if (g.plantio_id && g.plantio) {
                tipo = 'plantio';
                alvoId = g.plantio_id;
                especieId = g.plantio.especie_id;
                especieNome = g.plantio.especie?.nome_cientifico ?? null;
                data = g.plantio.data_plantio;
                rotulo = 'Plantio';
            }
            else if (g.colheita_id && g.colheita) {
                tipo = 'colheita';
                alvoId = g.colheita_id;
                especieId = g.colheita.especie_id;
                especieNome = g.colheita.especie?.nome_cientifico ?? null;
                data = g.colheita.data_colheita;
                rotulo = 'Colheita';
            }
            else if (g.processamento_id && g.processamento) {
                tipo = 'processamento';
                alvoId = g.processamento_id;
                especieId = g.processamento.especie_id;
                especieNome = g.processamento.especie?.nome_cientifico ?? null;
                data = g.processamento.data_processamento;
                rotulo = g.processamento.tipo ? `Processamento (${g.processamento.tipo})` : 'Processamento';
            }
            else if (g.planta_ou_semente_id && g.planta_ou_semente) {
                tipo = 'planta';
                alvoId = g.planta_ou_semente_id;
                especieId = g.planta_ou_semente.especie_id;
                especieNome = g.planta_ou_semente.especie?.nome_cientifico ?? null;
                rotulo = g.planta_ou_semente.planta_nomes[0]?.nome ?? 'Planta';
            }
            else {
                continue; // orphan (target soft-deleted out of view) — skip
            }
            // por_especie
            const ekey = especieId ?? SEM_ESPECIE;
            const eAgg = porEspecie.get(ekey) ?? { especie_id: especieId, especie_nome: especieNome, total: 0, count: 0 };
            eAgg.total += valor;
            eAgg.count += 1;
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