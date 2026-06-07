"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ComunidadeTradicionalService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const userProfileSelect_1 = require("../user/userProfileSelect");
/**
 * Phase 7 — registered traditional community (CTA pipeline). Community
 * registrations land as `status='pendente'`; a `moderacao / gerenciar`
 * grant-holder flips status to `verificada` / `rejeitada`. Only verificada
 * communities show up in the contribution typeahead — the read methods
 * enforce that filter.
 *
 * The community's `representante` is the usuario who acts on its behalf
 * (attaches PIC documents, auto-escalates takedown requests). Always the
 * registering user at create time; future revisions could allow representante
 * changes via a moderation flow.
 */
const VALID_TIPOS = new Set([
    'indigena', 'quilombola', 'ribeirinha', 'agricultor_tradicional', 'outro',
]);
class ComunidadeTradicionalService {
    /**
     * Register a new community. Always lands as `pendente`; the registering
     * user becomes the representante. Same name + tipo by the same
     * representante is rejected to prevent accidental duplicates.
     */
    static async register(userId, input) {
        const nome = typeof input.nome === 'string' ? input.nome.trim() : '';
        if (nome.length < 3) {
            throw new errorHandler_1.ValidationError('Nome da comunidade deve ter pelo menos 3 caracteres');
        }
        if (nome.length > 255) {
            throw new errorHandler_1.ValidationError('Nome muito longo (máximo 255 caracteres)');
        }
        const tipoRaw = typeof input.tipo === 'string' ? input.tipo : '';
        if (!VALID_TIPOS.has(tipoRaw)) {
            throw new errorHandler_1.ValidationError('tipo inválido (use: indigena, quilombola, ribeirinha, agricultor_tradicional, outro)');
        }
        const uf = typeof input.uf === 'string' && input.uf.trim()
            ? input.uf.trim().toUpperCase() : null;
        if (uf && uf.length !== 2) {
            throw new errorHandler_1.ValidationError('UF deve ter 2 letras');
        }
        const muniRaw = typeof input.municipio_ibge === 'string' && input.municipio_ibge.trim()
            ? input.municipio_ibge.trim() : null;
        if (muniRaw && !/^[0-9]{7}$/.test(muniRaw)) {
            throw new errorHandler_1.ValidationError('Código IBGE de município deve ter 7 dígitos');
        }
        const dup = await prismaClient_1.prisma.$queryRawUnsafe(`SELECT id FROM comunidade_tradicional
             WHERE representante = $1::uuid
               AND lower(nome) = lower($2)
               AND tipo = $3
               AND status <> 'rejeitada'
             LIMIT 1`, userId, nome, tipoRaw);
        if (dup.length > 0) {
            throw new errorHandler_1.ConflictError('Você já registrou uma comunidade com esse nome e tipo');
        }
        const created = await prismaClient_1.prisma.$queryRawUnsafe(`INSERT INTO comunidade_tradicional (nome, tipo, uf, municipio_ibge, representante)
             VALUES ($1, $2, $3, $4, $5::uuid)
             RETURNING id`, nome, tipoRaw, uf, muniRaw, userId);
        return { id: created[0].id, status: 'pendente' };
    }
    /**
     * Typeahead-friendly list of verified communities. `q` is an
     * accent-insensitive substring match on nome. Empty `q` returns the
     * first N alphabetically.
     */
    static async listVerified(q, limit = 20) {
        const term = typeof q === 'string' ? q.trim() : '';
        const rows = term
            ? await prismaClient_1.prisma.$queryRawUnsafe(`SELECT id, nome, tipo, uf, municipio_ibge, representante, registrado_em, status,
                        reviewed_by, reviewed_at, rejection_reason
                 FROM comunidade_tradicional
                 WHERE status = 'verificada'
                   AND unaccent(lower(nome)) ILIKE unaccent(lower($1))
                 ORDER BY nome ASC
                 LIMIT $2::int`, `%${term}%`, limit).catch(async () => {
                // unaccent extension may not be installed — fall back to a
                // plain case-insensitive match so the typeahead still works.
                return prismaClient_1.prisma.$queryRawUnsafe(`SELECT id, nome, tipo, uf, municipio_ibge, representante, registrado_em, status,
                            reviewed_by, reviewed_at, rejection_reason
                     FROM comunidade_tradicional
                     WHERE status = 'verificada'
                       AND lower(nome) ILIKE lower($1)
                     ORDER BY nome ASC
                     LIMIT $2::int`, `%${term}%`, limit);
            })
            : await prismaClient_1.prisma.$queryRawUnsafe(`SELECT id, nome, tipo, uf, municipio_ibge, representante, registrado_em, status,
                        reviewed_by, reviewed_at, rejection_reason
                 FROM comunidade_tradicional
                 WHERE status = 'verificada'
                 ORDER BY nome ASC
                 LIMIT $1::int`, limit);
        return this.hydrate(rows);
    }
    /** Single community by id (any status). Useful for badge attribution. */
    static async getById(id) {
        const rows = await prismaClient_1.prisma.$queryRawUnsafe(`SELECT id, nome, tipo, uf, municipio_ibge, representante, registrado_em, status,
                    reviewed_by, reviewed_at, rejection_reason
             FROM comunidade_tradicional WHERE id = $1::uuid LIMIT 1`, id);
        if (rows.length === 0)
            throw new errorHandler_1.NotFoundError('Comunidade');
        const [hydrated] = await this.hydrate(rows);
        return hydrated;
    }
    /** Verifies the community lookup constraints for the contribution flow. */
    static async assertVerified(id) {
        const rows = await prismaClient_1.prisma.$queryRawUnsafe(`SELECT id, nome, tipo, uf, municipio_ibge, representante, registrado_em, status,
                    reviewed_by, reviewed_at, rejection_reason
             FROM comunidade_tradicional WHERE id = $1::uuid LIMIT 1`, id);
        if (rows.length === 0)
            throw new errorHandler_1.NotFoundError('Comunidade');
        if (rows[0].status !== 'verificada') {
            throw new errorHandler_1.ValidationError('A comunidade indicada não está verificada');
        }
        return rows[0];
    }
    /** Moderation queue: pending communities, oldest first. */
    static async listPending() {
        const rows = await prismaClient_1.prisma.$queryRawUnsafe(`SELECT id, nome, tipo, uf, municipio_ibge, representante, registrado_em, status,
                    reviewed_by, reviewed_at, rejection_reason
             FROM comunidade_tradicional
             WHERE status = 'pendente'
             ORDER BY registrado_em ASC`);
        return this.hydrate(rows);
    }
    static async approve(id, moderatorId) {
        await this.flipStatus(id, 'verificada', moderatorId, null);
        return { id, status: 'verificada' };
    }
    static async reject(id, moderatorId, reason) {
        const cleanReason = typeof reason === 'string' ? reason.trim() : '';
        if (cleanReason.length < 10) {
            throw new errorHandler_1.ValidationError('Informe um motivo de rejeição com pelo menos 10 caracteres');
        }
        await this.flipStatus(id, 'rejeitada', moderatorId, cleanReason);
        return { id, status: 'rejeitada' };
    }
    static async flipStatus(id, newStatus, moderatorId, reason) {
        const rows = await prismaClient_1.prisma.$queryRawUnsafe(`SELECT status FROM comunidade_tradicional WHERE id = $1::uuid LIMIT 1`, id);
        if (rows.length === 0)
            throw new errorHandler_1.NotFoundError('Comunidade');
        if (rows[0].status !== 'pendente') {
            throw new errorHandler_1.ConflictError(`Comunidade já está ${rows[0].status}`);
        }
        await prismaClient_1.prisma.$executeRawUnsafe(`UPDATE comunidade_tradicional
             SET status = $2, reviewed_by = $3::uuid, reviewed_at = NOW(),
                 rejection_reason = $4
             WHERE id = $1::uuid`, id, newStatus, moderatorId, reason);
    }
    /**
     * Check whether the given user is the verified representante of the
     * given community. Used by consentimento + takedown flows.
     */
    static async assertIsRepresentante(comunidadeId, userId) {
        const rows = await prismaClient_1.prisma.$queryRawUnsafe(`SELECT representante, status FROM comunidade_tradicional
             WHERE id = $1::uuid LIMIT 1`, comunidadeId);
        if (rows.length === 0)
            throw new errorHandler_1.NotFoundError('Comunidade');
        if (rows[0].representante !== userId) {
            throw new errorHandler_1.ForbiddenError('Apenas o representante da comunidade pode realizar esta ação');
        }
    }
    static async hydrate(rows) {
        if (rows.length === 0)
            return [];
        const ids = Array.from(new Set(rows.map((r) => r.representante)));
        const users = await prismaClient_1.prisma.usuario.findMany({
            where: { id: { in: ids } }, select: userProfileSelect_1.userProfileSelect,
        });
        const byId = new Map(users.map((u) => [u.id, (0, userProfileSelect_1.toUserProfile)(u)]));
        return rows.map((r) => ({
            id: r.id,
            nome: r.nome,
            tipo: r.tipo,
            uf: r.uf,
            municipio_ibge: r.municipio_ibge,
            registrado_em: r.registrado_em,
            status: r.status,
            reviewed_at: r.reviewed_at,
            rejection_reason: r.rejection_reason,
            representante: byId.get(r.representante) ?? null,
        }));
    }
}
exports.ComunidadeTradicionalService = ComunidadeTradicionalService;
//# sourceMappingURL=comunidadeTradicionalService.js.map