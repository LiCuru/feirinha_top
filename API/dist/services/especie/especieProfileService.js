"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.EspecieProfileService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const userProfileSelect_1 = require("../user/userProfileSelect");
const CATEGORIAS = [
    { key: 'habitat_natural', label: 'Habitat natural', shape: 'ref', table: 'especie_habitat_natural', refTable: 'habitat_natural', refIdCol: 'habitat_natural_id', refLabel: 'habitat_natural', refDesc: 'descricao_pt' },
    { key: 'luz', label: 'Luz', shape: 'ref', table: 'especie_luz', refTable: 'luz', refIdCol: 'luz_id', refLabel: 'luz', refDesc: 'descricao_pt' },
    { key: 'necessidade_agua', label: 'Necessidade de água', shape: 'ref', table: 'especie_necessidade_agua', refTable: 'necessidade_agua', refIdCol: 'necessidade_agua_id', refLabel: 'necessidade_agua', refDesc: 'descricao_pt' },
    { key: 'preferencia_solo', label: 'Preferência de solo', shape: 'texto', table: 'especie_preferencia_solo' },
    { key: 'propagacao', label: 'Propagação', shape: 'ref', table: 'especie_propagacao', refTable: 'propagacao', refIdCol: 'propagacao_id', refLabel: 'propagacao', refDesc: 'descricao_pt' },
    { key: 'polinizacao', label: 'Polinização', shape: 'ref', table: 'especie_polinizacao', refTable: 'polinizacao', refIdCol: 'polinizacao_id', refLabel: 'polinizacao', refDesc: 'descricao_pt' },
    { key: 'mes_evento', label: 'Floração e frutificação', shape: 'mes_evento', table: 'especie_mes_evento' },
    { key: 'dias_plantio_colheita', label: 'Dias do plantio à colheita', shape: 'dias', table: 'especie_dias_plantio_colheita' },
    { key: 'uso_economico', label: 'Uso econômico', shape: 'ref', table: 'especie_uso_economico', refTable: 'uso_economico', refIdCol: 'uso_economico_id', refLabel: 'uso_economico', refDesc: 'descricao_pt' },
    { key: 'propriedade_medicinal', label: 'Propriedade medicinal', shape: 'ref', table: 'especie_propriedade_medicinal', refTable: 'propriedade_medicinal', refIdCol: 'propriedade_medicinal_id', refLabel: 'propriedade', refDesc: 'descricao' },
    { key: 'propriedade_agroecologica', label: 'Propriedade agroecológica', shape: 'ref', table: 'especie_propriedade_agroecologica', refTable: 'propriedade_agroecologica', refIdCol: 'propriedade_agroecologica_id', refLabel: 'nome', refDesc: 'descricao' },
];
const BY_KEY = Object.fromEntries(CATEGORIAS.map((c) => [c.key, c]));
const TIPOS_EVENTO = ['floracao', 'frutificacao'];
class EspecieProfileService {
    static getCategoria(key) {
        const c = BY_KEY[key];
        if (!c)
            throw new errorHandler_1.ValidationError('Categoria de dado botânico inválida');
        return c;
    }
    /** Confirm a variedade exists and belongs to the species; null = species scope. */
    static async resolveVariedade(especieId, raw) {
        const vid = typeof raw === 'string' && raw.trim() ? raw.trim() : null;
        if (!vid)
            return null;
        const v = await prismaClient_1.prisma.variedade.findUnique({
            where: { id: vid }, select: { especie_id: true },
        });
        if (!v)
            throw new errorHandler_1.NotFoundError('Variedade');
        if (v.especie_id !== especieId)
            throw new errorHandler_1.ValidationError('A variedade não pertence a esta espécie');
        return vid;
    }
    /**
     * Full crowdsourced profile of a species (all 11 categories). With
     * `variedadeIdRaw` it returns the entries for that variety; without it, the
     * species-level entries (variedade_id NULL).
     */
    static async getProfile(especieId, variedadeIdRaw) {
        const especie = await prismaClient_1.prisma.especie.findUnique({
            where: { id: especieId },
            select: {
                id: true, nome_cientifico: true, genero: true, familia: true,
                // First-contributed popular name — used as the species' display label.
                nomes_populares: {
                    orderBy: { created_at: 'asc' },
                    take: 1,
                    select: { nome_popular: true },
                },
            },
        });
        if (!especie)
            throw new errorHandler_1.NotFoundError('Espécie');
        const variedadeId = await this.resolveVariedade(especieId, variedadeIdRaw);
        const categorias = await Promise.all(CATEGORIAS.map(async (c) => ({
            key: c.key,
            label: c.label,
            shape: c.shape,
            entries: await this.listEntries(c, especieId, variedadeId),
        })));
        return {
            especie: {
                id: especie.id,
                nome_cientifico: especie.nome_cientifico,
                genero: especie.genero,
                familia: especie.familia,
                nome_popular: especie.nomes_populares[0]?.nome_popular ?? null,
            },
            variedade_id: variedadeId,
            categorias,
        };
    }
    /**
     * Up to 7 random pictures contributed to this species' publicly-visible
     * (`super_public`) plant cards — used as a recognition aid on the profile
     * page. Skips deleted/denounced plants and deleted images. Friends-only
     * (`public`) plants are intentionally excluded — the profile page is
     * reachable by any authenticated user, so showing them would broaden
     * exposure beyond the owner's chosen audience. Private plants (including
     * the requesting user's own) are also excluded by design: only data the
     * owner explicitly made public appears here.
     */
    static async getFotos(especieId) {
        const rows = await prismaClient_1.prisma.$queryRawUnsafe(`SELECT i.imagem_url
             FROM planta_imagem pi
             JOIN planta_ou_semente p ON p.id = pi.planta_ou_semente_id
             JOIN imagem i ON i.id = pi.imagem_id
             WHERE p.especie_id = $1::uuid
               AND p.visibility = 'super_public'
               AND p.deleted_at IS NULL
               AND p.denounced = FALSE
               AND pi.deleted = FALSE
               AND i.deleted = FALSE
             ORDER BY random()
             LIMIT 7`, especieId);
        return rows.map((r) => r.imagem_url);
    }
    // $2 is the variedade scope (null = species-level). `IS NOT DISTINCT FROM`
    // matches NULL rows when $2 is null and the exact variety otherwise.
    static async listEntries(c, especieId, variedadeId) {
        let rows;
        if (c.shape === 'ref') {
            rows = await prismaClient_1.prisma.$queryRawUnsafe(`SELECT e.id, e.created_at, e.expert_data, e.created_by,
                        r.id AS ref_id, r.${c.refLabel} AS valor, r.${c.refDesc} AS descricao
                 FROM ${c.table} e
                 JOIN ${c.refTable} r ON r.id = e.${c.refIdCol}
                 WHERE e.especie_id = $1::uuid AND e.variedade_id IS NOT DISTINCT FROM $2::uuid
                 ORDER BY e.created_at DESC`, especieId, variedadeId);
        }
        else if (c.shape === 'texto') {
            rows = await prismaClient_1.prisma.$queryRawUnsafe(`SELECT id, preferencia_solo AS valor, created_at, expert_data, created_by
                 FROM especie_preferencia_solo
                 WHERE especie_id = $1::uuid AND variedade_id IS NOT DISTINCT FROM $2::uuid
                 ORDER BY created_at DESC`, especieId, variedadeId);
        }
        else if (c.shape === 'mes_evento') {
            rows = await prismaClient_1.prisma.$queryRawUnsafe(`SELECT id, tipo_evento, mes, created_at, expert_data, created_by
                 FROM especie_mes_evento
                 WHERE especie_id = $1::uuid AND variedade_id IS NOT DISTINCT FROM $2::uuid
                   AND tipo_evento IN ('floracao', 'frutificacao')
                 ORDER BY tipo_evento, mes`, especieId, variedadeId);
        }
        else {
            rows = await prismaClient_1.prisma.$queryRawUnsafe(`SELECT d.id, d.dias_min, d.dias_max, d.created_at, d.expert_data, d.created_by,
                        p.parte_da_planta AS parte
                 FROM especie_dias_plantio_colheita d
                 LEFT JOIN parte_da_planta p ON p.id = d.parte_da_planta_id
                 WHERE d.especie_id = $1::uuid AND d.variedade_id IS NOT DISTINCT FROM $2::uuid
                 ORDER BY d.created_at DESC`, especieId, variedadeId);
        }
        return this.attachCreators(rows);
    }
    /** Hydrate each entry with a {id, username_slug, nome} `creator` field. */
    static async attachCreators(rows) {
        if (rows.length === 0)
            return rows;
        const ids = Array.from(new Set(rows.map((r) => r.created_by).filter(Boolean)));
        const users = await prismaClient_1.prisma.usuario.findMany({
            where: { id: { in: ids } },
            select: userProfileSelect_1.userProfileSelect,
        });
        const byId = new Map(users.map((u) => [u.id, (0, userProfileSelect_1.toUserProfile)(u)]));
        return rows.map((r) => {
            const creator = r.created_by ? byId.get(r.created_by) ?? null : null;
            // Strip the raw FK from the response — the embedded `creator` is the
            // public-facing shape.
            const { created_by: _omit, ...rest } = r;
            return { ...rest, creator };
        });
    }
    /** Pickable options for a category's add form (vocabulary rows / plant parts). */
    static getOpcoes(key) {
        const c = this.getCategoria(key);
        if (c.shape === 'ref') {
            return prismaClient_1.prisma.$queryRawUnsafe(`SELECT id, ${c.refLabel} AS nome, ${c.refDesc} AS descricao
                 FROM ${c.refTable} WHERE banned = FALSE ORDER BY ${c.refLabel}`);
        }
        if (c.key === 'dias_plantio_colheita') {
            return prismaClient_1.prisma.$queryRawUnsafe(`SELECT id, parte_da_planta AS nome FROM parte_da_planta
                 WHERE banned = FALSE ORDER BY parte_da_planta`);
        }
        return Promise.resolve([]);
    }
    /**
     * Add a crowdsourced entry to a category, optionally scoped to a variety
     * (payload.variedade_id). The insert and its especie_variedade_activity_log
     * row are written together in one transaction.
     */
    static async addEntry(key, especieId, userId, payload) {
        const c = this.getCategoria(key);
        const especie = await prismaClient_1.prisma.especie.findUnique({ where: { id: especieId }, select: { id: true } });
        if (!especie)
            throw new errorHandler_1.NotFoundError('Espécie');
        const variedadeId = await this.resolveVariedade(especieId, payload?.variedade_id);
        return prismaClient_1.prisma.$transaction(async (tx) => {
            let rowId;
            let columnData;
            if (c.shape === 'ref') {
                const refId = await this.resolveRefId(tx, c, payload, userId);
                // Reject duplicates so each option appears at most once per
                // species/variedade scope (enforced server-side regardless of
                // what the client sends).
                const dup = await tx.$queryRawUnsafe(`SELECT id FROM ${c.table}
                     WHERE especie_id = $1::uuid
                       AND variedade_id IS NOT DISTINCT FROM $2::uuid
                       AND ${c.refIdCol} = $3::uuid
                     LIMIT 1`, especieId, variedadeId, refId);
                if (dup.length > 0) {
                    throw new errorHandler_1.ConflictError('Essa opção já foi adicionada para esta espécie/variedade');
                }
                rowId = await this.insertReturningId(tx, `INSERT INTO ${c.table} (especie_id, variedade_id, ${c.refIdCol}, created_by)
                     VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid) RETURNING id`, [especieId, variedadeId, refId, userId]);
                columnData = { variedade_id: variedadeId, [c.refIdCol]: refId };
            }
            else if (c.shape === 'texto') {
                const texto = typeof payload?.texto === 'string' ? payload.texto.trim() : '';
                if (!texto)
                    throw new errorHandler_1.ValidationError('Informe a preferência de solo');
                // Reject duplicates by case-insensitive text in the same scope.
                const dup = await tx.$queryRawUnsafe(`SELECT id FROM especie_preferencia_solo
                     WHERE especie_id = $1::uuid
                       AND variedade_id IS NOT DISTINCT FROM $2::uuid
                       AND lower(preferencia_solo) = lower($3)
                     LIMIT 1`, especieId, variedadeId, texto);
                if (dup.length > 0) {
                    throw new errorHandler_1.ConflictError('Essa preferência de solo já foi registrada');
                }
                rowId = await this.insertReturningId(tx, `INSERT INTO especie_preferencia_solo (especie_id, variedade_id, preferencia_solo, created_by)
                     VALUES ($1::uuid, $2::uuid, $3, $4::uuid) RETURNING id`, [especieId, variedadeId, texto, userId]);
                columnData = { variedade_id: variedadeId, preferencia_solo: texto };
            }
            else if (c.shape === 'mes_evento') {
                const tipo = String(payload?.tipo_evento ?? '');
                const mes = Number(payload?.mes);
                if (!TIPOS_EVENTO.includes(tipo)) {
                    throw new errorHandler_1.ValidationError('tipo_evento deve ser floracao ou frutificacao');
                }
                if (!Number.isInteger(mes) || mes < 1 || mes > 12) {
                    throw new errorHandler_1.ValidationError('mes deve ser um número de 1 a 12');
                }
                const dup = await tx.$queryRawUnsafe(`SELECT id FROM especie_mes_evento
                     WHERE especie_id = $1::uuid AND variedade_id IS NOT DISTINCT FROM $2::uuid
                       AND tipo_evento = $3 AND mes = $4::int LIMIT 1`, especieId, variedadeId, tipo, mes);
                if (dup.length > 0)
                    throw new errorHandler_1.ConflictError('Esse mês já foi registrado para este evento');
                rowId = await this.insertReturningId(tx, `INSERT INTO especie_mes_evento (especie_id, variedade_id, tipo_evento, mes, created_by)
                     VALUES ($1::uuid, $2::uuid, $3, $4::int, $5::uuid) RETURNING id`, [especieId, variedadeId, tipo, mes, userId]);
                columnData = { variedade_id: variedadeId, tipo_evento: tipo, mes };
            }
            else {
                const min = payload?.dias_min == null || payload.dias_min === '' ? null : Number(payload.dias_min);
                const max = payload?.dias_max == null || payload.dias_max === '' ? null : Number(payload.dias_max);
                const parte = typeof payload?.parte_da_planta_id === 'string' && payload.parte_da_planta_id
                    ? payload.parte_da_planta_id : null;
                if (min == null && max == null)
                    throw new errorHandler_1.ValidationError('Informe os dias mínimo e/ou máximo');
                for (const v of [min, max]) {
                    if (v != null && (!Number.isInteger(v) || v < 0)) {
                        throw new errorHandler_1.ValidationError('Dias deve ser um número inteiro não-negativo');
                    }
                }
                if (min != null && max != null && min > max) {
                    throw new errorHandler_1.ValidationError('Dias mínimo não pode ser maior que o máximo');
                }
                // Reject duplicates per (especie, variedade, parte_da_planta).
                const dupDias = await tx.$queryRawUnsafe(`SELECT id FROM especie_dias_plantio_colheita
                     WHERE especie_id = $1::uuid
                       AND variedade_id IS NOT DISTINCT FROM $2::uuid
                       AND parte_da_planta_id IS NOT DISTINCT FROM $3::uuid
                     LIMIT 1`, especieId, variedadeId, parte);
                if (dupDias.length > 0) {
                    throw new errorHandler_1.ConflictError(parte
                        ? 'Já existe um intervalo de dias para esta parte da planta'
                        : 'Já existe um intervalo de dias registrado');
                }
                rowId = await this.insertReturningId(tx, `INSERT INTO especie_dias_plantio_colheita
                       (especie_id, variedade_id, dias_min, dias_max, parte_da_planta_id, created_by)
                     VALUES ($1::uuid, $2::uuid, $3::int, $4::int, $5::uuid, $6::uuid) RETURNING id`, [especieId, variedadeId, min, max, parte, userId]);
                columnData = { variedade_id: variedadeId, dias_min: min, dias_max: max, parte_da_planta_id: parte };
            }
            await this.logActivity(tx, especieId, variedadeId, c.table, rowId, userId, 'create', columnData);
            return { id: rowId, categoria: c.key, variedade_id: variedadeId };
        });
    }
    /**
     * Remove one crowdsourced entry. Only the row's creator may delete it
     * (admin/moderation pathways live elsewhere). The deletion + the activity
     * log row are committed in one transaction so the audit trail stays
     * consistent with the data.
     */
    static async deleteEntry(key, especieId, entryId, userId) {
        const c = this.getCategoria(key);
        return prismaClient_1.prisma.$transaction(async (tx) => {
            // Fetch the row first so we can verify ownership + scope, then
            // delete it and write the activity log. Table/column names are
            // hardcoded constants — never user input — so $queryRawUnsafe is
            // safe here, matching the rest of this service.
            const rows = await tx.$queryRawUnsafe(`SELECT id, especie_id, variedade_id, created_by
                 FROM ${c.table} WHERE id = $1::uuid LIMIT 1`, entryId);
            if (rows.length === 0)
                throw new errorHandler_1.NotFoundError('Registro');
            const row = rows[0];
            if (row.especie_id !== especieId) {
                // Mismatched parent — pretend it doesn't exist, don't leak
                // information about rows belonging to other species.
                throw new errorHandler_1.NotFoundError('Registro');
            }
            if (row.created_by !== userId) {
                throw new errorHandler_1.ForbiddenError('Apenas quem adicionou pode remover este registro');
            }
            await tx.$executeRawUnsafe(`DELETE FROM ${c.table} WHERE id = $1::uuid`, entryId);
            await this.logActivity(tx, especieId, row.variedade_id, c.table, entryId, userId, 'delete', {});
            return { id: entryId, categoria: c.key };
        });
    }
    static async insertReturningId(tx, sql, params) {
        const rows = await tx.$queryRawUnsafe(sql, ...params);
        return rows[0].id;
    }
    /** Resolve a reference row id — an existing id, or a new name (created on the fly). */
    static async resolveRefId(tx, c, payload, userId) {
        const refId = typeof payload?.ref_id === 'string' ? payload.ref_id.trim() : '';
        if (refId) {
            const found = await tx.$queryRawUnsafe(`SELECT id FROM ${c.refTable} WHERE id = $1::uuid`, refId);
            if (found.length === 0)
                throw new errorHandler_1.NotFoundError('Opção');
            return found[0].id;
        }
        const novoNome = typeof payload?.novo_nome === 'string' ? payload.novo_nome.trim() : '';
        if (!novoNome)
            throw new errorHandler_1.ValidationError('Selecione uma opção ou informe um novo nome');
        // Reuse a matching vocabulary row when one exists; otherwise create it.
        const existing = await tx.$queryRawUnsafe(`SELECT id FROM ${c.refTable} WHERE lower(${c.refLabel}) = lower($1) LIMIT 1`, novoNome);
        if (existing.length > 0)
            return existing[0].id;
        const created = await tx.$queryRawUnsafe(`INSERT INTO ${c.refTable} (${c.refLabel}, created_by) VALUES ($1, $2::uuid) RETURNING id`, novoNome, userId);
        return created[0].id;
    }
    /** Append one row to especie_variedade_activity_log for a contribution. */
    static async logActivity(tx, especieId, variedadeId, dadoBotanicoNome, rowId, userId, activityType, columnData) {
        const db = await tx.$queryRawUnsafe(`SELECT id FROM dado_botanico WHERE nome = $1`, dadoBotanicoNome);
        // The category should always be in the catalog; skip the log rather than
        // fail the contribution if it somehow is not.
        if (db.length === 0)
            return;
        await tx.$executeRawUnsafe(`INSERT INTO especie_variedade_activity_log
               (especie_id, variedade_id, dado_botanico_id, id_no_dado_botanico,
                activity_type, activity_by, column_data)
             VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5, $6::uuid, $7::jsonb)`, especieId, variedadeId, db[0].id, rowId, activityType, userId, JSON.stringify(columnData));
    }
}
exports.EspecieProfileService = EspecieProfileService;
//# sourceMappingURL=especieProfileService.js.map