"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PlantaService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const resourceAuthService_1 = require("../auth/resourceAuthService");
const socialGraphService_1 = require("../social/socialGraphService");
const userProfileSelect_1 = require("../user/userProfileSelect");
const responsavelEmbed_1 = require("../grupo/responsavelEmbed");
const grupoPessoaService_1 = require("../grupo/grupoPessoaService");
const denunciaService_1 = require("../social/denunciaService");
/**
 * Plant CRUD. Privacy-first per LGPD:
 *   - Plants are created with `public = false`. Owner explicitly opts in via
 *     setPublic(true), which records the change in planta_ou_semente_public.
 *   - List operations for non-owners filter by public AND NOT denounced.
 */
class PlantaService {
    static validateNome(nome) {
        const trimmed = (nome ?? '').trim();
        if (trimmed.length < 2)
            throw new errorHandler_1.ValidationError('Nome da planta deve ter ao menos 2 caracteres');
        if (trimmed.length > 255)
            throw new errorHandler_1.ValidationError('Nome muito longo (máximo 255 caracteres)');
        return trimmed;
    }
    static validateDescricao(descricao) {
        if (descricao == null)
            return null;
        const trimmed = descricao.trim();
        if (!trimmed)
            return null;
        if (trimmed.length > 5000)
            throw new errorHandler_1.ValidationError('Descrição muito longa (máximo 5000 caracteres)');
        return trimmed;
    }
    /**
     * Resolves an espécie from input. Three paths:
     *   1. especie_id provided → use it (validate exists)
     *   2. nome_cientifico provided → case-insensitive search-or-create
     *   3. neither → create an anonymous espécie (nome_cientifico = null)
     *
     * Path 3 supports the common case where a user knows only the popular name
     * ("Tomate cereja"). The espécie can be reconciled later by an admin.
     */
    static async resolveEspecieId(creatorId, input) {
        if (input.especie_id) {
            const found = await prismaClient_1.prisma.especie.findUnique({ where: { id: input.especie_id }, select: { id: true } });
            if (!found)
                throw new errorHandler_1.NotFoundError('Espécie');
            return found.id;
        }
        const nome = (input.especie_nome_cientifico ?? '').trim();
        if (!nome) {
            // No scientific name → anonymous espécie.
            const anon = await prismaClient_1.prisma.especie.create({ data: { created_by: creatorId }, select: { id: true } });
            return anon.id;
        }
        if (nome.length > 255)
            throw new errorHandler_1.ValidationError('Nome científico muito longo (máximo 255 caracteres)');
        // Case-insensitive search; create if missing.
        const existing = await prismaClient_1.prisma.especie.findFirst({
            where: { nome_cientifico: { equals: nome, mode: 'insensitive' } },
            select: { id: true },
        });
        if (existing)
            return existing.id;
        const created = await prismaClient_1.prisma.especie.create({
            data: { nome_cientifico: nome, created_by: creatorId },
            select: { id: true },
        });
        return created.id;
    }
    /**
     * Create a planta_ou_semente along with its initial nome (and optional
     * descricao + image). `public` is forced to FALSE — toggle later via
     * setPublic.
     */
    static async create(creatorId, input) {
        const nome = this.validateNome(input.nome);
        const descricao = this.validateDescricao(input.descricao);
        // Normalize the photo input: imagem_ids takes precedence; fall back to
        // imagem_id (single) for back-compat with existing callers.
        const imagemIds = (input.imagem_ids?.length
            ? input.imagem_ids
            : input.imagem_id
                ? [input.imagem_id]
                : []).filter((id) => typeof id === 'string' && id.length > 0);
        // Validate ownership of every imagem BEFORE the transaction so we don't
        // half-commit on a bad id.
        if (imagemIds.length > 0) {
            const imgs = await prismaClient_1.prisma.imagem.findMany({
                where: { id: { in: imagemIds } },
                select: { id: true, uploaded_by: true, deleted: true },
            });
            if (imgs.length !== imagemIds.length)
                throw new errorHandler_1.NotFoundError('Imagem');
            for (const img of imgs) {
                if (img.deleted)
                    throw new errorHandler_1.NotFoundError('Imagem');
                if (img.uploaded_by !== creatorId) {
                    throw new errorHandler_1.ValidationError('Você só pode usar imagens que você mesmo enviou');
                }
            }
        }
        const especieId = await this.resolveEspecieId(creatorId, input);
        // Validate variedade belongs to the resolved especie before inserting.
        let variedadeId = null;
        if (input.variedade_id) {
            const v = await prismaClient_1.prisma.variedade.findUnique({
                where: { id: input.variedade_id },
                select: { id: true, especie_id: true, banned: true },
            });
            if (!v || v.banned)
                throw new errorHandler_1.NotFoundError('Variedade');
            if (v.especie_id !== especieId) {
                throw new errorHandler_1.ValidationError('Variedade não pertence à espécie selecionada');
            }
            variedadeId = v.id;
        }
        const plantaId = await prismaClient_1.prisma.$transaction(async (tx) => {
            const created = await tx.plantaOuSemente.create({
                data: {
                    especie_id: especieId,
                    variedade_id: variedadeId,
                    grupo_id: input.grupo_id ?? null,
                    responsavel_pessoa_id: input.responsavel_pessoa_id ?? null,
                    visibility: 'private',
                    created_by: creatorId,
                },
                select: { id: true },
            });
            await tx.plantaNome.create({
                data: { planta_ou_semente_id: created.id, nome, created_by: creatorId },
            });
            if (descricao) {
                await tx.plantaDescricao.create({
                    data: { planta_ou_semente_id: created.id, descricao, created_by: creatorId },
                });
            }
            for (let i = 0; i < imagemIds.length; i++) {
                await tx.plantaImagem.create({
                    data: {
                        planta_ou_semente_id: created.id,
                        imagem_id: imagemIds[i],
                        principal: i === 0, // first one is principal
                        created_by: creatorId,
                    },
                });
            }
            return created.id;
        });
        return this.getById(plantaId, creatorId);
    }
    /** Plants the user owns. Owner sees all (regardless of public/denounced).
     *  Soft-deleted plants are excluded — they live in {@link listDeleted}. */
    static async listMine(usuarioId) {
        const plantas = await prismaClient_1.prisma.plantaOuSemente.findMany({
            // Lente pessoal: plantas de grupo vivem na lente do grupo
            // (listForGrupo) — mesma partição das finanças.
            where: { created_by: usuarioId, grupo_id: null, deleted_at: null },
            orderBy: { created_at: 'desc' },
            select: this.summarySelect,
        });
        const plantaIds = plantas.map((p) => p.id);
        // Bulk lookup of plants that have ANY contribution from someone other
        // than the owner (the requesting user). Used to lock visibility to
        // `private` for those plants — see hasExternalContributions for why.
        const blockedSet = await this.idsWithExternalContributions(plantaIds, usuarioId);
        return plantas.map((p) => this.toSummary(p, !blockedSet.has(p.id)));
    }
    /**
     * Grupo-context ("lens") listing: every non-deleted planta attached to the
     * grupo, regardless of which member created it. Authorization (an accepted
     * grupo-level `plantas` grant) happens in the controller via
     * resolveGrupoContexto. Visibility editing is locked in this view — the
     * toggle stays a per-owner action taken from the personal context.
     */
    static async listForGrupo(grupoId) {
        const plantas = await prismaClient_1.prisma.plantaOuSemente.findMany({
            where: { grupo_id: grupoId, deleted_at: null },
            orderBy: { created_at: 'desc' },
            select: this.summarySelect,
        });
        return plantas.map((p) => this.toSummary(p, false));
    }
    static async idsWithExternalContributions(plantaIds, ownerId) {
        if (plantaIds.length === 0)
            return new Set();
        const filter = (col) => ({
            ...col,
            planta_ou_semente_id: { in: plantaIds },
            created_by: { not: ownerId },
        });
        const [nomes, descs, imgs] = await Promise.all([
            prismaClient_1.prisma.plantaNome.findMany({
                where: filter({}),
                distinct: ['planta_ou_semente_id'],
                select: { planta_ou_semente_id: true },
            }),
            prismaClient_1.prisma.plantaDescricao.findMany({
                where: filter({}),
                distinct: ['planta_ou_semente_id'],
                select: { planta_ou_semente_id: true },
            }),
            prismaClient_1.prisma.plantaImagem.findMany({
                where: filter({}),
                distinct: ['planta_ou_semente_id'],
                select: { planta_ou_semente_id: true },
            }),
        ]);
        const ids = new Set();
        for (const r of nomes)
            ids.add(r.planta_ou_semente_id);
        for (const r of descs)
            ids.add(r.planta_ou_semente_id);
        for (const r of imgs)
            ids.add(r.planta_ou_semente_id);
        return ids;
    }
    /** Public feed of plants from other users (LGPD: only public AND not denounced). */
    static async listPublic(viewerId, limit = 50) {
        const plantas = await prismaClient_1.prisma.plantaOuSemente.findMany({
            where: {
                visibility: 'public',
                denuncias: { none: denunciaService_1.DENUNCIA_ATIVA },
                created_by: { not: viewerId },
                deleted_at: null,
            },
            orderBy: { created_at: 'desc' },
            take: Math.min(Math.max(limit, 1), 100),
            select: this.summarySelect,
        });
        // Viewer is not the owner — `can_share` is irrelevant from the viewer's
        // perspective (they can't change visibility anyway).
        //
        // As atividades embutidas têm visibilidade PRÓPRIA (privada por
        // padrão): planta pública não torna públicos os plantios/colheitas
        // dela. O select do resumo traz as 10 últimas de qualquer visibilidade
        // (é o que a dona vê na própria lista); no feed público só passam as
        // públicas e sem denúncia ativa.
        return plantas.map((p) => this.toSummary({
            ...p,
            atividades: (p.atividades ?? []).filter((a) => a.visibility === 'public' && (a.denuncias?.length ?? 0) === 0),
        }, false));
    }
    /**
     * D42: troca "de quem é" a planta. Só produção do grupo tem responsável, e
     * só pela lente do grupo dono (producao/gerenciar já checado no controller).
     */
    static async setResponsavel(plantaId, userId, grupoLenteId, pessoaId) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'planta', plantaId);
        const planta = await prismaClient_1.prisma.plantaOuSemente.findUnique({ where: { id: plantaId }, select: { grupo_id: true, deleted_at: true } });
        if (!planta || planta.deleted_at)
            throw new errorHandler_1.NotFoundError('Planta');
        if (!planta.grupo_id)
            throw new errorHandler_1.ValidationError('Só produção do grupo tem responsável');
        if (grupoLenteId !== planta.grupo_id)
            throw new errorHandler_1.ForbiddenError('Troque o responsável pela lente do grupo dono da planta');
        const responsavel = await grupoPessoaService_1.GrupoPessoaService.resolverResponsavel(planta.grupo_id, pessoaId);
        await prismaClient_1.prisma.plantaOuSemente.update({ where: { id: plantaId }, data: { responsavel_pessoa_id: responsavel } });
        return this.getById(plantaId, userId);
    }
    static async getById(plantaId, viewerId) {
        await resourceAuthService_1.ResourceAuthService.assertCanView(viewerId, 'planta', plantaId);
        const planta = await prismaClient_1.prisma.plantaOuSemente.findUnique({
            where: { id: plantaId },
            select: {
                id: true,
                especie_id: true,
                grupo_id: true,
                visibility: true,
                denuncias: { where: denunciaService_1.DENUNCIA_ATIVA, select: { id: true }, take: 1 },
                responsavel_pessoa_id: true,
                responsavel: { select: responsavelEmbed_1.responsavelEmbedSelect },
                created_by: true,
                created_at: true,
                especie: { select: { id: true, nome_cientifico: true, genero: true, familia: true } },
                planta_nomes: { orderBy: { created_at: 'desc' }, take: 1, select: { nome: true } },
                planta_descricoes: { orderBy: { created_at: 'desc' }, take: 1, select: { descricao: true } },
            },
        });
        if (!planta)
            throw new errorHandler_1.NotFoundError('Planta');
        const isOwner = planta.created_by === viewerId;
        const { planta_nomes, planta_descricoes, denuncias, responsavel, ...rest } = planta;
        const canShare = isOwner
            ? !(await this.hasExternalContributions(plantaId, planta.created_by))
            : false;
        return {
            ...rest,
            responsavel: (0, responsavelEmbed_1.toResponsavelEmbed)(responsavel),
            denounced: (denuncias?.length ?? 0) > 0,
            // Back-compat: also expose a boolean `public` derived from visibility,
            // so the existing frontend (which still reads `p.public`) keeps working.
            public: rest.visibility === 'public',
            nome: planta_nomes[0]?.nome ?? null,
            descricao: planta_descricoes[0]?.descricao ?? null,
            is_owner: isOwner,
            can_share: canShare,
        };
    }
    /**
     * Switch the planta's espécie based on the user's input. Three paths:
     *   - empty input → switch to a fresh anonymous espécie (clears the name)
     *   - matches current espécie name (case-insensitive) → no-op
     *   - otherwise → search-or-create the espécie and re-link the planta
     *
     * Editing the espécie ROW directly would mutate a record shared by other
     * plantas/plantios, so we always re-link instead. Old espécies become
     * orphaned but are preserved (other rows may still reference them).
     */
    static async setEspecieByName(plantaId, userId, nomeCientifico) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'planta', plantaId);
        const planta = await prismaClient_1.prisma.plantaOuSemente.findUnique({
            where: { id: plantaId },
            select: { especie: { select: { id: true, nome_cientifico: true } } },
        });
        if (!planta)
            throw new errorHandler_1.NotFoundError('Planta');
        const trimmed = (nomeCientifico ?? '').trim();
        const current = (planta.especie.nome_cientifico ?? '').trim();
        if (trimmed.toLowerCase() === current.toLowerCase()) {
            return { especie_id: planta.especie.id, nome_cientifico: planta.especie.nome_cientifico };
        }
        const newEspecieId = await this.resolveEspecieId(userId, {
            especie_nome_cientifico: trimmed || undefined,
        });
        await prismaClient_1.prisma.plantaOuSemente.update({
            where: { id: plantaId },
            data: { especie_id: newEspecieId },
        });
        const updated = await prismaClient_1.prisma.especie.findUnique({
            where: { id: newEspecieId },
            select: { id: true, nome_cientifico: true },
        });
        return { especie_id: updated.id, nome_cientifico: updated.nome_cientifico };
    }
    /**
     * Set (or clear) the plant's variedade. Validates that the variedade
     * belongs to the plant's species so users can't link to an unrelated
     * variedade row by crafting a request.
     */
    static async setVariedade(plantaId, userId, variedadeId) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'planta', plantaId);
        const planta = await prismaClient_1.prisma.plantaOuSemente.findUnique({
            where: { id: plantaId },
            select: { id: true, especie_id: true },
        });
        if (!planta)
            throw new errorHandler_1.NotFoundError('Planta');
        if (variedadeId !== null) {
            const v = await prismaClient_1.prisma.variedade.findUnique({
                where: { id: variedadeId },
                select: { id: true, especie_id: true, nome: true, is_crioula: true },
            });
            if (!v)
                throw new errorHandler_1.NotFoundError('Variedade');
            if (v.especie_id !== planta.especie_id) {
                throw new errorHandler_1.ValidationError('A variedade não pertence à espécie desta planta');
            }
        }
        const updated = await prismaClient_1.prisma.plantaOuSemente.update({
            where: { id: plantaId },
            data: { variedade_id: variedadeId },
            select: {
                especie_id: true,
                variedade_id: true,
                variedade: { select: { id: true, nome: true, is_crioula: true } },
            },
        });
        return {
            especie_id: updated.especie_id,
            variedade_id: updated.variedade_id,
            variedade: updated.variedade?.nome ?? null,
            is_crioula: updated.variedade?.is_crioula ?? false,
        };
    }
    /**
     * True when *anyone other than the plant's owner* has touched the plant's
     * data (name, description, or photo). When this is the case the plant is
     * locked to `private` visibility — sharing it publicly would expose
     * contributions made by other people without their consent, which conflicts
     * with LGPD (Lei Geral de Proteção de Dados, Lei nº 13.709/2018) and with
     * the Marco Civil da Internet (Lei nº 12.965/2014, Art. 7º on data control).
     *
     * Soft-deleted contributions still count: a deleted photo by user B was at
     * one point exposed and we treat the historical contribution as a privacy
     * concern. Only consider contributions that come from a different user.
     */
    static async hasExternalContributions(plantaId, ownerId) {
        const [nomeCount, descCount, imgCount] = await Promise.all([
            prismaClient_1.prisma.plantaNome.count({
                where: { planta_ou_semente_id: plantaId, created_by: { not: ownerId } },
            }),
            prismaClient_1.prisma.plantaDescricao.count({
                where: { planta_ou_semente_id: plantaId, created_by: { not: ownerId } },
            }),
            prismaClient_1.prisma.plantaImagem.count({
                where: { planta_ou_semente_id: plantaId, created_by: { not: ownerId } },
            }),
        ]);
        return nomeCount > 0 || descCount > 0 || imgCount > 0;
    }
    /** Set visibility level. Records the change in planta_ou_semente_public. */
    static async setVisibility(plantaId, userId, visibilityInput) {
        const visibility = (0, socialGraphService_1.normalizeVisibility)(visibilityInput);
        if (!(0, socialGraphService_1.isValidVisibility)(visibility)) {
            throw new errorHandler_1.ValidationError('Visibilidade inválida (private | public)');
        }
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'planta', plantaId);
        const current = await prismaClient_1.prisma.plantaOuSemente.findUnique({
            where: { id: plantaId },
            select: { visibility: true, created_by: true },
        });
        if (!current)
            throw new errorHandler_1.NotFoundError('Planta');
        if (current.visibility === visibility) {
            return { visibility, public: visibility === 'public' };
        }
        // LGPD/Marco Civil gate: refuse to broaden visibility beyond `private`
        // when other users have contributed to this plant's data.
        if (visibility !== 'private') {
            const hasOthers = await this.hasExternalContributions(plantaId, current.created_by);
            if (hasOthers) {
                throw new errorHandler_1.ValidationError('Esta planta tem contribuições de outros usuários e por isso só pode ser '
                    + 'mantida privada (LGPD / Marco Civil da Internet). Para compartilhar, '
                    + 'remova as contribuições alheias ou crie uma nova planta apenas com seus dados.');
            }
        }
        await prismaClient_1.prisma.$transaction([
            prismaClient_1.prisma.plantaOuSemente.update({ where: { id: plantaId }, data: { visibility } }),
            prismaClient_1.prisma.plantaOuSementePublic.create({
                data: { planta_ou_semente_id: plantaId, visibility, public_by: userId },
            }),
        ]);
        // Back-compat: also expose `public` boolean for existing frontends.
        return { visibility, public: visibility === 'public' };
    }
    /** Legacy boolean toggle. Translates: false→private, true→public. */
    static async setPublic(plantaId, userId, isPublic) {
        return this.setVisibility(plantaId, userId, (0, socialGraphService_1.visibilityFromBoolean)(isPublic));
    }
    /**
     * Soft-delete a plant card: it disappears from the owner's listing but the
     * row and all its sub-resources (nomes/descricoes/imagens/plantios) are kept
     * so it can be restored via {@link restore}.
     */
    static async remove(plantaId, userId) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'planta', plantaId);
        await prismaClient_1.prisma.plantaOuSemente.update({
            where: { id: plantaId },
            data: { deleted_at: new Date(), deleted_by: userId },
        });
    }
    /** Restore a soft-deleted plant card back into the owner's listing. */
    static async restore(plantaId, userId) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'planta', plantaId);
        await prismaClient_1.prisma.plantaOuSemente.update({
            where: { id: plantaId },
            data: { deleted_at: null, deleted_by: null },
        });
    }
    /** Soft-deleted plants — the recovery list, na mesma partição do
     *  listMine/listForGrupo: lente pessoal = as do usuário fora de grupo;
     *  lente de grupo (grant `producao/gerenciar` no controller) = as do
     *  grupo, de qualquer membro. */
    static async listDeleted(usuarioId, grupoId = null) {
        const plantas = await prismaClient_1.prisma.plantaOuSemente.findMany({
            where: grupoId
                ? { grupo_id: grupoId, deleted_at: { not: null } }
                : { created_by: usuarioId, grupo_id: null, deleted_at: { not: null } },
            orderBy: { deleted_at: 'desc' },
            select: this.summarySelect,
        });
        return plantas.map((p) => this.toSummary(p, false));
    }
}
exports.PlantaService = PlantaService;
// ── shared select shape for list views ─────────────────────────────────────
// planta_imagens is filtered to active rows only, ordered so the principal
// photo comes first, then the most recent. Capped at 10 to keep payloads
// bounded. planta_descricoes returns just the latest (current description).
PlantaService.summarySelect = {
    id: true,
    especie_id: true,
    grupo_id: true,
    visibility: true,
    denuncias: { where: denunciaService_1.DENUNCIA_ATIVA, select: { id: true }, take: 1 },
    created_by: true,
    created_at: true,
    deleted_at: true,
    especie: { select: { id: true, nome_cientifico: true, genero: true, familia: true } },
    // The plant's chosen variedade (if any) — flattened into especie.variedade
    // by toSummary so it shows alongside the scientific name on the card.
    variedade: { select: { id: true, nome: true, is_crioula: true } },
    responsavel_pessoa_id: true,
    responsavel: { select: responsavelEmbed_1.responsavelEmbedSelect },
    creator: { select: userProfileSelect_1.userProfileSelect },
    // For the popular name we want the most-recent name's setter as the
    // attribution, so keep the join alongside the value itself.
    planta_nomes: {
        orderBy: { created_at: 'desc' },
        take: 1,
        select: { nome: true, creator: { select: userProfileSelect_1.userProfileSelect } },
    },
    // Whoever last changed the plant's visibility (audit-history latest row).
    public_changes: {
        orderBy: { public_at: 'desc' },
        take: 1,
        select: { public_changer: { select: userProfileSelect_1.userProfileSelect } },
    },
    planta_descricoes: { orderBy: { created_at: 'desc' }, take: 1, select: { descricao: true } },
    planta_imagens: {
        where: { deleted: false },
        orderBy: [{ principal: 'desc' }, { created_at: 'desc' }],
        take: 10,
        // Need the planta_imagem id (not just imagem) so the frontend can
        // call DELETE /auth/plantas/:id/imagens/:plantaImagemId.
        select: {
            id: true,
            principal: true,
            imagem: { select: { imagem_url: true } },
            creator: { select: userProfileSelect_1.userProfileSelect },
        },
    },
    // Inline atividades (plantio/colheita/fabricação) for the list view.
    // Capped at 10 to bound payload size; newest first by data. Soft-deleted
    // ones are hidden — the recovery view uses /auth/plantas/:id/atividades/deleted.
    atividades: {
        where: { deleted: false },
        orderBy: [{ data: { sort: 'desc', nulls: 'last' } }, { created_at: 'desc' }],
        take: 10,
        select: {
            id: true,
            tipo: true,
            subtipo: true,
            data: true,
            descricao: true,
            visibility: true,
            denuncias: { where: denunciaService_1.DENUNCIA_ATIVA, select: { id: true }, take: 1 },
            created_at: true,
            creator: { select: userProfileSelect_1.userProfileSelect },
            imagens: {
                where: { deleted: false },
                orderBy: [{ principal: 'desc' }, { created_at: 'desc' }],
                take: 1,
                select: { imagem: { select: { imagem_url: true } } },
            },
        },
    },
};
PlantaService.toSummary = (p, canShare = true) => ({
    id: p.id,
    especie_id: p.especie_id,
    grupo_id: p.grupo_id,
    visibility: p.visibility,
    // Back-compat boolean for existing frontends still reading p.public.
    public: p.visibility === 'public',
    denounced: (p.denuncias?.length ?? 0) > 0,
    created_by: p.created_by,
    created_at: p.created_at,
    deleted_at: p.deleted_at ?? null,
    // Flatten the joined variedade's name onto especie.variedade — the
    // frontend's PlantaListItem expects a flat string here.
    especie: p.especie ? { ...p.especie, variedade: p.variedade?.nome ?? null } : null,
    variedade_id: p.variedade?.id ?? null,
    responsavel_pessoa_id: p.responsavel_pessoa_id ?? null,
    responsavel: (0, responsavelEmbed_1.toResponsavelEmbed)(p.responsavel),
    creator: (0, userProfileSelect_1.toUserProfile)(p.creator),
    can_share: canShare,
    nome: p.planta_nomes[0]?.nome ?? null,
    // Whoever last set the name (audit-history latest row).
    nome_creator: (0, userProfileSelect_1.toUserProfile)(p.planta_nomes[0]?.creator),
    // Whoever last changed the visibility. Null when nobody has flipped
    // it yet — UI hides the chip in that case (no fake attribution).
    visibility_creator: (0, userProfileSelect_1.toUserProfile)(p.public_changes[0]?.public_changer ?? null),
    descricao: p.planta_descricoes[0]?.descricao ?? null,
    imagem_url: p.planta_imagens[0]?.imagem?.imagem_url ?? null,
    imagem_urls: p.planta_imagens.map((pi) => pi.imagem?.imagem_url).filter(Boolean),
    imagens: p.planta_imagens.map((pi) => ({
        id: pi.id,
        url: pi.imagem?.imagem_url ?? null,
        principal: pi.principal,
        creator: (0, userProfileSelect_1.toUserProfile)(pi.creator),
    })).filter((i) => i.url),
    atividades: (p.atividades ?? []).map((pl) => ({
        id: pl.id,
        tipo: pl.tipo,
        subtipo: pl.subtipo ?? null,
        data: pl.data,
        descricao: pl.descricao,
        visibility: pl.visibility,
        public: pl.visibility === 'public', // back-compat
        denounced: (pl.denuncias?.length ?? 0) > 0,
        created_at: pl.created_at,
        imagem_url: pl.imagens[0]?.imagem?.imagem_url ?? null,
        creator: (0, userProfileSelect_1.toUserProfile)(pl.creator),
    })),
});
//# sourceMappingURL=plantaService.js.map