import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError, ConflictError, ForbiddenError } from '../../middleware/errorHandler';
import { userProfileSelect, toUserProfile } from '../user/userProfileSelect';

/**
 * Crowdsourced species/variety profile — "Dicas de cultivo" only.
 *
 * This service once managed 11 botanical-data categories (habitat, luz,
 * polinização, …) with vocabulary tables, consensus clustering and a
 * dado_botanico activity log. That collection was de-scoped in July 2026 as
 * overengineering; only the cultivation-tips category survived (it is
 * self-contained: especie_dicas_cultivo → especie/variedade/usuario). The
 * category registry + URL shapes were kept so the frontend and the
 * per-categoria discussion threads (DiscussaoBotanicaService) needed no
 * changes — `dicas_cultivo` is simply the only key left.
 */

// Accept the common YouTube URL forms (watch, youtu.be, embed, shorts) and
// require an 11-char video id. Used to validate the optional video link on a
// "Dicas de cultivo" contribution.
const YOUTUBE_URL_RE = /^(?:https?:\/\/)?(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/|v\/)|youtu\.be\/)([A-Za-z0-9_-]{11})(?:[?&#].*)?$/;

interface Categoria {
    key: string;
    label: string;
    shape: 'dica_cultivo';
}

const CATEGORIAS: Categoria[] = [
    { key: 'dicas_cultivo', label: 'Dicas de cultivo', shape: 'dica_cultivo' },
];

const BY_KEY: Record<string, Categoria> = Object.fromEntries(CATEGORIAS.map((c) => [c.key, c]));

export class EspecieProfileService {
    private static getCategoria(key: string): Categoria {
        const c = BY_KEY[key];
        if (!c) throw new ValidationError('Categoria de dado botânico inválida');
        return c;
    }

    /**
     * Same categoria registry exposed to siblings (e.g. DiscussaoBotanicaService)
     * that key on `dimensao_tipo` matching the categoria keys. Throws if the
     * key isn't registered — with the 2026 de-scope, `dicas_cultivo` is the
     * only key that passes, which is what scopes discussion threads to dicas.
     */
    static assertCategoria(key: string): void {
        if (!BY_KEY[key]) throw new ValidationError('Categoria de dado botânico inválida');
    }

    /** Confirm a variedade exists and belongs to the species; null = species scope. */
    private static async resolveVariedade(especieId: string, raw: unknown): Promise<string | null> {
        const vid = typeof raw === 'string' && raw.trim() ? raw.trim() : null;
        if (!vid) return null;
        const v = await prisma.variedade.findUnique({
            where: { id: vid }, select: { especie_id: true },
        });
        if (!v) throw new NotFoundError('Variedade');
        if (v.especie_id !== especieId) throw new ValidationError('A variedade não pertence a esta espécie');
        return vid;
    }

    /**
     * Crowdsourced profile of a species (dicas de cultivo). With
     * `variedadeIdRaw` it returns the entries for that variety; without it, the
     * species-level entries (variedade_id NULL).
     *
     * `viewerUserId` (optional) drives the viewer-region boost: when the
     * viewer's most recent endereço UF is known, entries from contributors in
     * the same UF rank higher within their reviewer tier. Pass `null` (e.g.
     * for public/unauthenticated reads) to skip that step.
     */
    static async getProfile(
        especieId: string, variedadeIdRaw?: unknown, viewerUserId?: string | null,
    ) {
        const especie = await prisma.especie.findUnique({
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
        if (!especie) throw new NotFoundError('Espécie');
        const variedadeId = await this.resolveVariedade(especieId, variedadeIdRaw);
        const viewerUf = viewerUserId ? await this.resolveContributorUf(viewerUserId) : null;

        const categorias = await Promise.all(
            CATEGORIAS.map(async (c) => ({
                key: c.key,
                label: c.label,
                shape: c.shape,
                entries: await this.listEntries(especieId, variedadeId, viewerUf),
            })),
        );
        return {
            especie: {
                id: especie.id,
                nome_cientifico: especie.nome_cientifico,
                genero: especie.genero,
                familia: especie.familia,
                nome_popular: especie.nomes_populares[0]?.nome_popular ?? null,
            },
            variedade_id: variedadeId,
            viewer_uf: viewerUf,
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
    static async getFotos(especieId: string): Promise<string[]> {
        // Kept as raw SQL: `ORDER BY random() LIMIT 7` (DB-side random sampling)
        // has no Prisma query-builder equivalent, and doing it in JS would mean
        // fetching every matching image just to drop all but 7.
        const rows = await prisma.$queryRawUnsafe<{ imagem_url: string }[]>(
            `SELECT i.imagem_url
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
             LIMIT 7`,
            especieId,
        );
        return rows.map((r) => r.imagem_url);
    }

    // Marco Legal taxonomy (tipo_conhecimento + fonte_citacao + attestation_at)
    // is returned on every row so the frontend can show the source-type badge.
    // Reviewer fields (revisor_id + revisor_validated_at + revisor_nota) are
    // also projected so confirmed entries can show a credentialed-reviewer
    // badge. Rows carry a `consensus` block for the frontend's rollup widget;
    // tips are free-form how-to content (each is its own cluster), so the
    // block mainly surfaces the reviewer badge + viewer-region match, and the
    // list sorts reviewer-confirmed → viewer's UF → recency.
    private static async listEntries(
        especieId: string, variedadeId: string | null, viewerUf: string | null,
    ): Promise<unknown[]> {
        // variedade_id: null → Prisma "IS NULL" (species-level scope).
        const raw = await prisma.especieDicasCultivo.findMany({
            where: { especie_id: especieId, variedade_id: variedadeId },
            orderBy: { created_at: 'desc' },
        });
        const rows: any[] = raw.map((r) => ({
            id: r.id, created_at: r.created_at, created_by: r.created_by,
            tipo_conhecimento: r.tipo_conhecimento, fonte_citacao: r.fonte_citacao, attestation_at: r.attestation_at,
            revisor_id: r.revisor_id, revisor_validated_at: r.revisor_validated_at, revisor_nota: r.revisor_nota,
            video_url: r.video_url, valor: r.texto,
        }));

        await this.attachConsensus(rows, viewerUf);
        return this.attachReviewers(await this.attachCreators(rows));
    }

    /**
     * Attach a `consensus` object to each entry and re-sort the array. Each
     * dica is its own cluster (free-form content doesn't aggregate into a
     * repeatable claim), so contributor count is always 1 — the block exists
     * for the reviewer-confirmation badge, the contributor's UF and the
     * viewer-region match, and to keep the response shape the frontend's
     * rollup widget already understands.
     *
     * No score number is emitted. Per the (retired) strategy doc: putting a
     * number on the screen re-creates the voting problem.
     */
    private static async attachConsensus(rows: any[], viewerUf: string | null): Promise<void> {
        if (rows.length === 0) return;
        const contributorIds = Array.from(new Set(
            rows.map((r) => r.created_by).filter(Boolean) as string[],
        ));
        const ufByUser = await this.resolveContributorUfs(contributorIds);

        for (const r of rows) {
            const uf = r.created_by ? ufByUser.get(r.created_by) ?? null : null;
            r.consensus = {
                cluster_id: `dica:${r.id}`,
                cluster_contributor_count: 1,
                cluster_regions: uf ? [uf] : [],
                cluster_has_revisor_confirmation: r.revisor_validated_at != null,
                cluster_viewer_region_match: viewerUf != null && uf === viewerUf,
            };
        }

        rows.sort((a, b) => {
            const ma = a.consensus, mb = b.consensus;
            if (mb.cluster_has_revisor_confirmation !== ma.cluster_has_revisor_confirmation) {
                return Number(mb.cluster_has_revisor_confirmation) - Number(ma.cluster_has_revisor_confirmation);
            }
            if (mb.cluster_viewer_region_match !== ma.cluster_viewer_region_match) {
                return Number(mb.cluster_viewer_region_match) - Number(ma.cluster_viewer_region_match);
            }
            return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
        });
    }

    /**
     * Look up each contributor's most recent `usuario_endereco` UF — powers
     * the per-dica region tag and the viewer-region boost. Falls back to NULL
     * for users with no registered address.
     */
    private static async resolveContributorUfs(userIds: string[]): Promise<Map<string, string | null>> {
        if (userIds.length === 0) return new Map();
        // Latest endereço per user: read newest-first, then keep the first row
        // seen for each usuario_id (mirrors SQL's DISTINCT ON + ORDER BY desc).
        const rows = await prisma.usuarioEndereco.findMany({
            where:   { usuario_id: { in: userIds } },
            orderBy: { timestamp: 'desc' },
            select:  { usuario_id: true, endereco: { select: { uf: true } } },
        });
        const map = new Map<string, string | null>();
        for (const r of rows) {
            if (!map.has(r.usuario_id)) map.set(r.usuario_id, r.endereco?.uf ?? null);
        }
        return map;
    }

    /** Single-user convenience for the viewer's own UF (used by getProfile). */
    private static async resolveContributorUf(userId: string): Promise<string | null> {
        const m = await this.resolveContributorUfs([userId]);
        return m.get(userId) ?? null;
    }

    /**
     * Hydrate each entry with a `revisor` field (same shape as `creator`) when
     * `revisor_id` is set. Lets the frontend show a credentialed-reviewer badge
     * without a follow-up lookup. Rows without a reviewer get `revisor: null`.
     */
    private static async attachReviewers(rows: any[]): Promise<any[]> {
        if (rows.length === 0) return rows;
        const ids = Array.from(new Set(
            rows.map((r) => r.revisor_id).filter(Boolean) as string[],
        ));
        if (ids.length === 0) {
            return rows.map((r) => {
                const { revisor_id: _omit, ...rest } = r;
                return { ...rest, revisor: null };
            });
        }
        const users = await prisma.usuario.findMany({
            where: { id: { in: ids } }, select: userProfileSelect,
        });
        const byId = new Map(users.map((u) => [u.id, toUserProfile(u)]));
        return rows.map((r) => {
            const revisor = r.revisor_id ? byId.get(r.revisor_id) ?? null : null;
            const { revisor_id: _omit, ...rest } = r;
            return { ...rest, revisor };
        });
    }

    /** Hydrate each entry with a {id, username_slug, nome} `creator` field. */
    private static async attachCreators(rows: any[]): Promise<any[]> {
        if (rows.length === 0) return rows;
        const ids = Array.from(new Set(rows.map((r) => r.created_by).filter(Boolean) as string[]));
        const users = await prisma.usuario.findMany({
            where: { id: { in: ids } },
            select: userProfileSelect,
        });
        const byId = new Map(users.map((u) => [u.id, toUserProfile(u)]));
        return rows.map((r) => {
            const creator = r.created_by ? byId.get(r.created_by) ?? null : null;
            // Strip the raw FK from the response — the embedded `creator` is the
            // public-facing shape.
            const { created_by: _omit, ...rest } = r;
            return { ...rest, creator };
        });
    }

    /**
     * Parse and validate the Marco Legal taxonomy block carried on every
     * contribution payload.
     *
     *   tipo_conhecimento ∈ { experiencia_pessoal, fonte_publicada } only.
     *   The `conhecimento_tradicional` category (CTA — Lei 13.123/2015) was
     *   deliberately removed from the platform — see
     *   API/docs/politica_conhecimento_tradicional.md § 1.3. Any client that
     *   still ships that tipo is rejected here.
     *
     *   fonte_citacao: required ≥ 10 chars when tipo = 'fonte_publicada';
     *   ignored otherwise (the DB column stays NULL).
     *
     *   declaracao_marco_legal: must be exactly `true`. The attestation
     *   timestamp is stamped server-side; the client cannot supply it.
     *   Rejecting un-attested contributions is the second-layer defense
     *   (the frontend modal also blocks them — this catch closes the
     *   raw-API bypass).
     */
    private static parseTaxonomy(payload: any): {
        tipo_conhecimento: 'experiencia_pessoal' | 'fonte_publicada';
        fonte_citacao: string | null;
        attestation_at: Date;
    } {
        // Default to experiencia_pessoal when the field is omitted OR blank.
        // `??` alone only catches null/undefined — an empty string (e.g. an
        // unset radio) would otherwise fall through to the "inválido" reject
        // below, which is the documented intent for "unspecified".
        const tipoRaw = String(payload?.tipo_conhecimento ?? 'experiencia_pessoal').trim() || 'experiencia_pessoal';
        if (tipoRaw === 'conhecimento_tradicional') {
            throw new ValidationError(
                'A categoria "conhecimento tradicional" não é suportada nesta plataforma. '
                + 'Consulte API/docs/politica_conhecimento_tradicional.md.',
            );
        }
        if (tipoRaw !== 'experiencia_pessoal' && tipoRaw !== 'fonte_publicada') {
            throw new ValidationError('tipo_conhecimento inválido');
        }
        if (payload?.declaracao_marco_legal !== true) {
            throw new ValidationError(
                'É necessário declarar conformidade com a Lei nº 13.123/2015 para registrar a contribuição.',
            );
        }
        let fonte: string | null = null;
        if (tipoRaw === 'fonte_publicada') {
            const raw = typeof payload?.fonte_citacao === 'string' ? payload.fonte_citacao.trim() : '';
            if (raw.length < 10) {
                throw new ValidationError('Para citar uma fonte publicada, descreva a referência com pelo menos 10 caracteres.');
            }
            fonte = raw;
        }
        return {
            tipo_conhecimento: tipoRaw,
            fonte_citacao: fonte,
            attestation_at: new Date(),
        };
    }

    /**
     * Add a dica de cultivo, optionally scoped to a variety
     * (payload.variedade_id). Requires a YouTube video and/or a text tip.
     */
    static async addEntry(key: string, especieId: string, userId: string, payload: any) {
        const c = this.getCategoria(key);
        const especie = await prisma.especie.findUnique({ where: { id: especieId }, select: { id: true } });
        if (!especie) throw new NotFoundError('Espécie');
        const variedadeId = await this.resolveVariedade(especieId, payload?.variedade_id);

        // Marco Legal taxonomy — throws ValidationError before any write.
        const tx_meta = this.parseTaxonomy(payload);

        const video = typeof payload?.video_url === 'string' && payload.video_url.trim()
            ? payload.video_url.trim() : null;
        const texto = typeof payload?.texto === 'string' && payload.texto.trim()
            ? payload.texto.trim() : null;
        if (!video && !texto) {
            throw new ValidationError('Informe um vídeo do YouTube e/ou um texto com a dica');
        }
        if (video && !YOUTUBE_URL_RE.test(video)) {
            throw new ValidationError('O vídeo deve ser um link válido do YouTube');
        }
        // Per-USER dup check — block the same user re-posting an identical tip
        // (same video + same text). Different users adding similar tips is fine.
        const dupDica = await prisma.especieDicasCultivo.findFirst({
            where: {
                especie_id: especieId, variedade_id: variedadeId,
                video_url: video,
                texto: texto === null ? null : { equals: texto, mode: 'insensitive' },
                created_by: userId,
            },
            select: { id: true },
        });
        if (dupDica) throw new ConflictError('Você já adicionou esta dica');

        const created = await prisma.especieDicasCultivo.create({
            data: {
                especie_id: especieId, variedade_id: variedadeId, video_url: video, texto,
                created_by:             userId,
                tipo_conhecimento:      tx_meta.tipo_conhecimento,
                fonte_citacao:          tx_meta.fonte_citacao,
                declaracao_marco_legal: true,
                attestation_at:         tx_meta.attestation_at,
            },
            select: { id: true },
        });
        return { id: created.id, categoria: c.key, variedade_id: variedadeId };
    }

    /**
     * Remove one dica. Only the row's creator may delete it (admin/moderation
     * pathways live elsewhere).
     */
    static async deleteEntry(key: string, especieId: string, entryId: string, userId: string) {
        const c = this.getCategoria(key);
        const row = await prisma.especieDicasCultivo.findUnique({
            where:  { id: entryId },
            select: { id: true, especie_id: true, created_by: true },
        });
        if (!row) throw new NotFoundError('Registro');
        if (row.especie_id !== especieId) {
            // Mismatched parent — pretend it doesn't exist, don't leak
            // information about rows belonging to other species.
            throw new NotFoundError('Registro');
        }
        if (row.created_by !== userId) {
            throw new ForbiddenError('Apenas quem adicionou pode remover este registro');
        }
        await prisma.especieDicasCultivo.delete({ where: { id: entryId } });
        return { id: entryId, categoria: c.key };
    }

    /**
     * Credentialed-reviewer confirmation of a dica. Stamps `revisor_id` +
     * `revisor_validated_at` (+ optional `revisor_nota`) on the row. Caller
     * must be authorized via the `revisor_botanico / gerenciar` grant — the
     * controller enforces that with `requireGrant`. Re-confirming a row that
     * already has a reviewer overwrites it (the latest reviewer wins).
     */
    static async confirmEntry(
        key: string, especieId: string, entryId: string, reviewerId: string, nota: string | null,
    ) {
        const c = this.getCategoria(key);
        const row = await prisma.especieDicasCultivo.findUnique({
            where:  { id: entryId },
            select: { id: true, especie_id: true },
        });
        if (!row) throw new NotFoundError('Registro');
        if (row.especie_id !== especieId) throw new NotFoundError('Registro');
        const cleanNota = typeof nota === 'string' && nota.trim() ? nota.trim() : null;
        await prisma.especieDicasCultivo.update({
            where: { id: entryId },
            data:  { revisor_id: reviewerId, revisor_validated_at: new Date(), revisor_nota: cleanNota },
        });
        return { id: entryId, categoria: c.key, confirmed: true };
    }

    /**
     * Withdraw a reviewer confirmation. Clears `revisor_id` +
     * `revisor_validated_at` + `revisor_nota`; the reviewer must supply a
     * reason (≥ 10 chars). Useful when a confirmation was given in error or
     * new evidence contradicts the entry.
     */
    static async unconfirmEntry(
        key: string, especieId: string, entryId: string, reviewerId: string, reason: string,
    ) {
        const c = this.getCategoria(key);
        const cleanReason = typeof reason === 'string' ? reason.trim() : '';
        if (cleanReason.length < 10) {
            throw new ValidationError('Informe o motivo da remoção da confirmação (mínimo 10 caracteres)');
        }
        const row = await prisma.especieDicasCultivo.findUnique({
            where:  { id: entryId },
            select: { id: true, especie_id: true, revisor_id: true },
        });
        if (!row) throw new NotFoundError('Registro');
        if (row.especie_id !== especieId) throw new NotFoundError('Registro');
        if (row.revisor_id == null) {
            throw new ConflictError('Este registro não está confirmado por um revisor');
        }
        await prisma.especieDicasCultivo.update({
            where: { id: entryId },
            data:  { revisor_id: null, revisor_validated_at: null, revisor_nota: null },
        });
        return { id: entryId, categoria: c.key, confirmed: false };
    }
}
