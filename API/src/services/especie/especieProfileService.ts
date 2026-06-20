import { Prisma } from '@prisma/client';
import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError, ConflictError, ForbiddenError } from '../../middleware/errorHandler';
import { userProfileSelect, toUserProfile } from '../user/userProfileSelect';

/**
 * Crowdsourced species/variety profile. Twelve `especie_*` contribution tables
 * let users contribute botanical knowledge about a species — or about a
 * specific variety of it. None are modelled in Prisma, so this service uses
 * parameterised raw SQL — table and column names are hardcoded constants
 * (never user input), exactly like EspecieUnificacaoService.
 *
 * Every contribution is also written to `especie_variedade_activity_log`,
 * keyed by the `dado_botanico` catalog row whose `nome` equals the especie_*
 * table name, and carrying the variedade_id when the entry is variety-scoped.
 */

type Shape = 'ref' | 'texto' | 'mes_evento' | 'dias' | 'dica_cultivo';

// Accept the common YouTube URL forms (watch, youtu.be, embed, shorts) and
// require an 11-char video id. Used to validate the optional video link on a
// "Dicas de cultivo" contribution.
const YOUTUBE_URL_RE = /^(?:https?:\/\/)?(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/|v\/)|youtu\.be\/)([A-Za-z0-9_-]{11})(?:[?&#].*)?$/;

interface Categoria {
    key: string;
    label: string;
    shape: Shape;
    /** especie_* table — also the dado_botanico.nome used for the activity log. */
    table: string;
    /** Prisma delegate property for the especie_* table. */
    model: string;
    /** ref-shape only: the vocabulary table and its columns. */
    refTable?: string;
    refIdCol?: string;
    refLabel?: string;
    refDesc?: string;
    /** ref-shape only: Prisma delegate property for the vocabulary table. */
    refModel?: string;
}

const CATEGORIAS: Categoria[] = [
    { key: 'habitat_natural', label: 'Habitat natural', shape: 'ref', table: 'especie_habitat_natural', model: 'especieHabitatNatural', refTable: 'habitat_natural', refModel: 'habitatNatural', refIdCol: 'habitat_natural_id', refLabel: 'habitat_natural', refDesc: 'descricao_pt' },
    { key: 'luz', label: 'Luz', shape: 'ref', table: 'especie_luz', model: 'especieLuz', refTable: 'luz', refModel: 'luz', refIdCol: 'luz_id', refLabel: 'luz', refDesc: 'descricao_pt' },
    { key: 'necessidade_agua', label: 'Necessidade de água', shape: 'ref', table: 'especie_necessidade_agua', model: 'especieNecessidadeAgua', refTable: 'necessidade_agua', refModel: 'necessidadeAgua', refIdCol: 'necessidade_agua_id', refLabel: 'necessidade_agua', refDesc: 'descricao_pt' },
    { key: 'preferencia_solo', label: 'Preferência de solo', shape: 'texto', table: 'especie_preferencia_solo', model: 'especiePreferenciaSolo' },
    { key: 'propagacao', label: 'Propagação', shape: 'ref', table: 'especie_propagacao', model: 'especiePropagacao', refTable: 'propagacao', refModel: 'propagacao', refIdCol: 'propagacao_id', refLabel: 'propagacao', refDesc: 'descricao_pt' },
    { key: 'polinizacao', label: 'Polinização', shape: 'ref', table: 'especie_polinizacao', model: 'especiePolinizacao', refTable: 'polinizacao', refModel: 'polinizacao', refIdCol: 'polinizacao_id', refLabel: 'polinizacao', refDesc: 'descricao_pt' },
    { key: 'mes_evento', label: 'Floração e frutificação', shape: 'mes_evento', table: 'especie_mes_evento', model: 'especieMesEvento' },
    { key: 'dias_plantio_colheita', label: 'Dias do plantio à colheita', shape: 'dias', table: 'especie_dias_plantio_colheita', model: 'especieDiasPlantioColheita' },
    { key: 'uso_economico', label: 'Uso econômico', shape: 'ref', table: 'especie_uso_economico', model: 'especieUsoEconomico', refTable: 'uso_economico', refModel: 'usoEconomico', refIdCol: 'uso_economico_id', refLabel: 'uso_economico', refDesc: 'descricao_pt' },
    { key: 'propriedade_medicinal', label: 'Propriedade medicinal', shape: 'ref', table: 'especie_propriedade_medicinal', model: 'especiePropriedadeMedicinal', refTable: 'propriedade_medicinal', refModel: 'propriedadeMedicinal', refIdCol: 'propriedade_medicinal_id', refLabel: 'propriedade', refDesc: 'descricao' },
    { key: 'propriedade_agroecologica', label: 'Propriedade agroecológica', shape: 'ref', table: 'especie_propriedade_agroecologica', model: 'especiePropriedadeAgroecologica', refTable: 'propriedade_agroecologica', refModel: 'propriedadeAgroecologica', refIdCol: 'propriedade_agroecologica_id', refLabel: 'nome', refDesc: 'descricao' },
    { key: 'dicas_cultivo', label: 'Dicas de cultivo', shape: 'dica_cultivo', table: 'especie_dicas_cultivo', model: 'especieDicasCultivo' },
];

// Resolve a category's especie_* Prisma delegate (optionally on a tx client).
type AnyClient = typeof prisma | Tx;
function modelDelegate(c: Categoria, client: AnyClient = prisma): any {
    return (client as any)[c.model];
}
function refDelegate(c: Categoria, client: AnyClient = prisma): any {
    return c.refModel ? (client as any)[c.refModel] : null;
}

const BY_KEY: Record<string, Categoria> = Object.fromEntries(CATEGORIAS.map((c) => [c.key, c]));
const TIPOS_EVENTO = ['floracao', 'frutificacao'] as const;

type Tx = Prisma.TransactionClient;

export class EspecieProfileService {
    private static getCategoria(key: string): Categoria {
        const c = BY_KEY[key];
        if (!c) throw new ValidationError('Categoria de dado botânico inválida');
        return c;
    }

    /**
     * Same categoria registry exposed to siblings (e.g. DiscussaoBotanicaService)
     * that key on `dimensao_tipo` matching the categoria keys. Throws if the
     * key isn't registered — saves callers from re-encoding the list.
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
     * Full crowdsourced profile of a species (all 11 categories). With
     * `variedadeIdRaw` it returns the entries for that variety; without it, the
     * species-level entries (variedade_id NULL).
     *
     * `viewerUserId` (optional) drives the Phase 5 viewer-region boost: when
     * the viewer's most recent endereço UF is known, entries from contributors
     * in the same UF rank higher within their reviewer/contributor-count tier.
     * Pass `null` (e.g. for public/unauthenticated reads) to skip that step.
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
                entries: await this.listEntries(c, especieId, variedadeId, viewerUf),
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

    // $2 is the variedade scope (null = species-level). `IS NOT DISTINCT FROM`
    // matches NULL rows when $2 is null and the exact variety otherwise.
    //
    // Marco Legal taxonomy (tipo_conhecimento + fonte_citacao + attestation_at)
    // is returned on every row so the frontend can show the source-type badge.
    // Reviewer fields (revisor_id + revisor_validated_at + revisor_nota) are
    // also projected so confirmed entries can show a credentialed-reviewer
    // badge — see Phase 4 of CROWDSOURCING_BOTANICAL_DATA_STRATEGY.md.
    // Voting-design `expert_data` was dropped in the migration to the new
    // strategy — these SELECTs intentionally do not reference it anymore.
    //
    // Phase 5: rows are grouped server-side into *clusters* (one per natural
    // key — same ref_id, same texto, same (tipo_evento, mes), etc.) and each
    // row carries a `consensus` field summarizing how many distinct
    // contributors land in its cluster + which UFs they're in. The list is
    // sorted so the most credible/relevant entries surface first:
    //   1. cluster has a credentialed reviewer
    //   2. cluster has a contributor in the viewer's UF
    //   3. cluster contributor count
    //   4. row recency
    private static async listEntries(
        c: Categoria, especieId: string, variedadeId: string | null, viewerUf: string | null,
    ): Promise<unknown[]> {
        // variedade_id: null → Prisma "IS NULL" (matches the old IS NOT DISTINCT FROM).
        const baseWhere = { especie_id: especieId, variedade_id: variedadeId };
        // Marco Legal + reviewer columns projected on every shape.
        const common = (r: any) => ({
            id: r.id, created_at: r.created_at, created_by: r.created_by,
            tipo_conhecimento: r.tipo_conhecimento, fonte_citacao: r.fonte_citacao, attestation_at: r.attestation_at,
            revisor_id: r.revisor_id, revisor_validated_at: r.revisor_validated_at, revisor_nota: r.revisor_nota,
        });

        let rows: any[];
        if (c.shape === 'ref') {
            const raw: any[] = await modelDelegate(c).findMany({ where: baseWhere, orderBy: { created_at: 'desc' } });
            const refIds = Array.from(new Set(raw.map((r) => r[c.refIdCol!]).filter(Boolean))) as string[];
            const vocab: any[] = refIds.length
                ? await refDelegate(c).findMany({
                    where: { id: { in: refIds } },
                    select: { id: true, [c.refLabel!]: true, [c.refDesc!]: true },
                })
                : [];
            const vById = new Map<string, any>(vocab.map((v) => [v.id, v]));
            rows = raw.map((r) => {
                const v = vById.get(r[c.refIdCol!]);
                return { ...common(r), ref_id: r[c.refIdCol!], valor: v ? v[c.refLabel!] : null, descricao: v ? v[c.refDesc!] : null };
            });
        } else if (c.shape === 'texto') {
            const raw = await prisma.especiePreferenciaSolo.findMany({ where: baseWhere, orderBy: { created_at: 'desc' } });
            rows = raw.map((r) => ({ ...common(r), valor: r.preferencia_solo }));
        } else if (c.shape === 'dica_cultivo') {
            const raw = await prisma.especieDicasCultivo.findMany({ where: baseWhere, orderBy: { created_at: 'desc' } });
            rows = raw.map((r) => ({ ...common(r), video_url: r.video_url, valor: r.texto }));
        } else if (c.shape === 'mes_evento') {
            const raw = await prisma.especieMesEvento.findMany({
                where:   { ...baseWhere, tipo_evento: { in: ['floracao', 'frutificacao'] } },
                orderBy: [{ tipo_evento: 'asc' }, { mes: 'asc' }, { created_at: 'desc' }],
            });
            rows = raw.map((r) => ({ ...common(r), tipo_evento: r.tipo_evento, mes: r.mes }));
        } else {
            const raw = await prisma.especieDiasPlantioColheita.findMany({ where: baseWhere, orderBy: { created_at: 'desc' } });
            const parteIds = Array.from(new Set(raw.map((r) => r.parte_da_planta_id).filter(Boolean))) as string[];
            const partes = parteIds.length
                ? await prisma.parteDaPlanta.findMany({ where: { id: { in: parteIds } }, select: { id: true, parte_da_planta: true } })
                : [];
            const pById = new Map<string, string>(partes.map((p) => [p.id, p.parte_da_planta]));
            rows = raw.map((r) => ({
                ...common(r),
                dias_min: r.dias_min, dias_max: r.dias_max,
                parte: r.parte_da_planta_id ? (pById.get(r.parte_da_planta_id) ?? null) : null,
            }));
        }

        // Phase 5: cluster + sort. Done before stripping created_by so the UF
        // lookup is keyed off the raw FK.
        await this.attachConsensus(c, rows, viewerUf);
        return this.attachReviewers(await this.attachCreators(rows));
    }

    /**
     * Stable cluster key per entry. Different rows share a cluster when they
     * refer to the same underlying claim: same ref-option, same lowercased
     * texto, same (tipo_evento, mes), same (dias_min, dias_max, parte).
     * Two contributors filling in slightly different day ranges stay in
     * separate clusters — that's an intentional precision choice, not a bug.
     */
    private static clusterKey(c: Categoria, row: any): string {
        if (c.shape === 'ref') return `ref:${row.ref_id ?? ''}`;
        if (c.shape === 'texto') {
            return `texto:${String(row.valor ?? '').toLowerCase().trim()}`;
        }
        if (c.shape === 'mes_evento') return `me:${row.tipo_evento}:${row.mes}`;
        // Cultivation tips are free-form how-to content, not a repeatable claim —
        // each stands alone, so it gets a unique cluster (no consensus rollup).
        if (c.shape === 'dica_cultivo') return `dica:${row.id}`;
        return `dias:${row.dias_min ?? ''}|${row.dias_max ?? ''}|${row.parte ?? ''}`;
    }

    /**
     * Phase 5 consensus + viewer-region ranking. Mutates `rows`: attaches a
     * `consensus` object to each entry (cluster id, contributor count, UFs,
     * has-reviewer-confirmation, viewer-region-match) and re-sorts the array
     * by the consensus tiers. Does NOT collapse rows visually — the frontend
     * still gets every observation, and groups them by `consensus.cluster_id`
     * for the rollup widget.
     *
     * No score number is emitted. Per the strategy doc: putting a number on
     * the screen re-creates the voting problem. Counts are factual ("3
     * contribuintes") and never normalized into a ranking score.
     */
    private static async attachConsensus(
        c: Categoria, rows: any[], viewerUf: string | null,
    ): Promise<void> {
        if (rows.length === 0) return;
        const contributorIds = Array.from(new Set(
            rows.map((r) => r.created_by).filter(Boolean) as string[],
        ));
        const ufByUser = await this.resolveContributorUfs(contributorIds);

        // Build per-cluster aggregates. Each cluster's contributor count is
        // the number of DISTINCT created_by values it contains — same user
        // double-adding is already blocked by the per-user dup check (Phase
        // 5 service-side), but distinct-set is the honest measure.
        const buckets = new Map<string, {
            contributors: Set<string>;
            ufs: Set<string>;
            hasRevisor: boolean;
        }>();
        for (const r of rows) {
            const ck = this.clusterKey(c, r);
            let b = buckets.get(ck);
            if (!b) {
                b = { contributors: new Set(), ufs: new Set(), hasRevisor: false };
                buckets.set(ck, b);
            }
            if (r.created_by) b.contributors.add(r.created_by);
            const uf = r.created_by ? ufByUser.get(r.created_by) ?? null : null;
            if (uf) b.ufs.add(uf);
            if (r.revisor_validated_at != null) b.hasRevisor = true;
        }

        for (const r of rows) {
            const ck = this.clusterKey(c, r);
            const b = buckets.get(ck)!;
            r.consensus = {
                cluster_id: ck,
                cluster_contributor_count: b.contributors.size,
                cluster_regions: Array.from(b.ufs).sort(),
                cluster_has_revisor_confirmation: b.hasRevisor,
                cluster_viewer_region_match: viewerUf ? b.ufs.has(viewerUf) : false,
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
            if (mb.cluster_contributor_count !== ma.cluster_contributor_count) {
                return mb.cluster_contributor_count - ma.cluster_contributor_count;
            }
            return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
        });
    }

    /**
     * Look up each contributor's most recent `usuario_endereco` UF. Used by
     * the Phase 5 consensus rollup to surface "how many distinct UFs say
     * this" and to apply the viewer-region boost. Falls back to NULL for
     * users with no registered address. Pragmatic proxy: the strategy doc
     * calls for mesoregion granularity, but UF is what's directly on the
     * existing `endereco` table — refining to mesoregion is a Phase 5.5
     * improvement, not a Phase 5 blocker.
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

    /** Pickable options for a category's add form (vocabulary rows / plant parts). */
    static async getOpcoes(key: string): Promise<unknown[]> {
        const c = this.getCategoria(key);
        if (c.shape === 'ref') {
            const rows: any[] = await refDelegate(c).findMany({
                where:   { banned: false },
                orderBy: { [c.refLabel!]: 'asc' },
                select:  { id: true, [c.refLabel!]: true, [c.refDesc!]: true },
            });
            return rows.map((r) => ({ id: r.id, nome: r[c.refLabel!], descricao: r[c.refDesc!] }));
        }
        if (c.key === 'dias_plantio_colheita') {
            const rows = await prisma.parteDaPlanta.findMany({
                where:   { banned: false },
                orderBy: { parte_da_planta: 'asc' },
                select:  { id: true, parte_da_planta: true },
            });
            return rows.map((r) => ({ id: r.id, nome: r.parte_da_planta }));
        }
        return [];
    }

    /**
     * Parse and validate the Marco Legal taxonomy block carried on every
     * contribution payload (Phase 3 of the crowdsourcing strategy).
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
     * Add a crowdsourced entry to a category, optionally scoped to a variety
     * (payload.variedade_id). The insert and its especie_variedade_activity_log
     * row are written together in one transaction.
     */
    static async addEntry(key: string, especieId: string, userId: string, payload: any) {
        const c = this.getCategoria(key);
        const especie = await prisma.especie.findUnique({ where: { id: especieId }, select: { id: true } });
        if (!especie) throw new NotFoundError('Espécie');
        const variedadeId = await this.resolveVariedade(especieId, payload?.variedade_id);

        // Marco Legal taxonomy — parsed once, applied to every shape's INSERT
        // below. Throws ValidationError if anything fails; the transaction
        // never opens in that case.
        const tx_meta = this.parseTaxonomy(payload);

        // Marco Legal + ownership columns shared by every shape's INSERT.
        const taxoData = {
            created_by:             userId,
            tipo_conhecimento:      tx_meta.tipo_conhecimento,
            fonte_citacao:          tx_meta.fonte_citacao,
            declaracao_marco_legal: true,
            attestation_at:         tx_meta.attestation_at,
        };

        return prisma.$transaction(async (tx) => {
            let rowId: string;
            let columnData: Record<string, unknown>;

            if (c.shape === 'ref') {
                const refId = await this.resolveRefId(tx, c, payload, userId);
                // Phase 5: per-USER dup check. Different users may add the
                // same option — that's the consensus signal ("N independent
                // contributors said this"). The same user adding twice is
                // still blocked.
                const dup = await modelDelegate(c, tx).findFirst({
                    where: {
                        especie_id: especieId, variedade_id: variedadeId,
                        [c.refIdCol!]: refId, created_by: userId,
                    },
                    select: { id: true },
                });
                if (dup) {
                    throw new ConflictError('Você já adicionou esta opção');
                }
                const created = await modelDelegate(c, tx).create({
                    data: { especie_id: especieId, variedade_id: variedadeId, [c.refIdCol!]: refId, ...taxoData },
                    select: { id: true },
                });
                rowId = created.id;
                columnData = {
                    variedade_id: variedadeId, [c.refIdCol!]: refId,
                    tipo_conhecimento: tx_meta.tipo_conhecimento,
                };
            } else if (c.shape === 'texto') {
                const texto = typeof payload?.texto === 'string' ? payload.texto.trim() : '';
                if (!texto) throw new ValidationError('Informe a preferência de solo');
                // Phase 5: per-USER dup check (case-insensitive). Different
                // users may register the same preferência — consensus signal.
                const dup = await tx.especiePreferenciaSolo.findFirst({
                    where: {
                        especie_id: especieId, variedade_id: variedadeId,
                        preferencia_solo: { equals: texto, mode: 'insensitive' }, created_by: userId,
                    },
                    select: { id: true },
                });
                if (dup) {
                    throw new ConflictError('Você já registrou essa preferência de solo');
                }
                const created = await tx.especiePreferenciaSolo.create({
                    data: { especie_id: especieId, variedade_id: variedadeId, preferencia_solo: texto, ...taxoData },
                    select: { id: true },
                });
                rowId = created.id;
                columnData = {
                    variedade_id: variedadeId, preferencia_solo: texto,
                    tipo_conhecimento: tx_meta.tipo_conhecimento,
                };
            } else if (c.shape === 'mes_evento') {
                const tipo = String(payload?.tipo_evento ?? '');
                const mes = Number(payload?.mes);
                if (!(TIPOS_EVENTO as readonly string[]).includes(tipo)) {
                    throw new ValidationError('tipo_evento deve ser floracao ou frutificacao');
                }
                if (!Number.isInteger(mes) || mes < 1 || mes > 12) {
                    throw new ValidationError('mes deve ser um número de 1 a 12');
                }
                // Phase 5: per-USER dup check, matching the relaxed UNIQUE
                // constraint on especie_mes_evento (now includes created_by).
                const dup = await tx.especieMesEvento.findFirst({
                    where: {
                        especie_id: especieId, variedade_id: variedadeId,
                        tipo_evento: tipo, mes, created_by: userId,
                    },
                    select: { id: true },
                });
                if (dup) throw new ConflictError('Você já registrou esse mês para este evento');
                const created = await tx.especieMesEvento.create({
                    data: { especie_id: especieId, variedade_id: variedadeId, tipo_evento: tipo, mes, ...taxoData },
                    select: { id: true },
                });
                rowId = created.id;
                columnData = {
                    variedade_id: variedadeId, tipo_evento: tipo, mes,
                    tipo_conhecimento: tx_meta.tipo_conhecimento,
                };
            } else if (c.shape === 'dica_cultivo') {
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
                // Phase 5: per-USER dup check — block the same user re-posting an
                // identical tip (same video + same text). Different users adding
                // similar tips is fine; tips don't cluster into consensus.
                const dupDica = await tx.especieDicasCultivo.findFirst({
                    where: {
                        especie_id: especieId, variedade_id: variedadeId,
                        video_url: video,
                        texto: texto === null ? null : { equals: texto, mode: 'insensitive' },
                        created_by: userId,
                    },
                    select: { id: true },
                });
                if (dupDica) throw new ConflictError('Você já adicionou esta dica');
                const created = await tx.especieDicasCultivo.create({
                    data: { especie_id: especieId, variedade_id: variedadeId, video_url: video, texto, ...taxoData },
                    select: { id: true },
                });
                rowId = created.id;
                columnData = {
                    variedade_id: variedadeId, video_url: video, texto,
                    tipo_conhecimento: tx_meta.tipo_conhecimento,
                };
            } else {
                const min = payload?.dias_min == null || payload.dias_min === '' ? null : Number(payload.dias_min);
                const max = payload?.dias_max == null || payload.dias_max === '' ? null : Number(payload.dias_max);
                const parte = typeof payload?.parte_da_planta_id === 'string' && payload.parte_da_planta_id
                    ? payload.parte_da_planta_id : null;
                if (min == null && max == null) throw new ValidationError('Informe os dias mínimo e/ou máximo');
                for (const v of [min, max]) {
                    if (v != null && (!Number.isInteger(v) || v < 0)) {
                        throw new ValidationError('Dias deve ser um número inteiro não-negativo');
                    }
                }
                if (min != null && max != null && min > max) {
                    throw new ValidationError('Dias mínimo não pode ser maior que o máximo');
                }
                // Phase 5: per-USER dup check. Different users may register
                // their own day-range for the same parte da planta. Range
                // values aren't part of the dup key so the same user can't
                // double-register a slightly-different range either — that
                // would be a contradiction with itself; consensus across
                // contributors is the design goal, not self-consensus.
                const dupDias = await tx.especieDiasPlantioColheita.findFirst({
                    where: {
                        especie_id: especieId, variedade_id: variedadeId,
                        parte_da_planta_id: parte, created_by: userId,
                    },
                    select: { id: true },
                });
                if (dupDias) {
                    throw new ConflictError(parte
                        ? 'Você já registrou um intervalo de dias para esta parte da planta'
                        : 'Você já registrou um intervalo de dias');
                }
                const created = await tx.especieDiasPlantioColheita.create({
                    data: {
                        especie_id: especieId, variedade_id: variedadeId,
                        dias_min: min, dias_max: max, parte_da_planta_id: parte, ...taxoData,
                    },
                    select: { id: true },
                });
                rowId = created.id;
                columnData = {
                    variedade_id: variedadeId, dias_min: min, dias_max: max, parte_da_planta_id: parte,
                    tipo_conhecimento: tx_meta.tipo_conhecimento,
                };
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
    static async deleteEntry(key: string, especieId: string, entryId: string, userId: string) {
        const c = this.getCategoria(key);
        return prisma.$transaction(async (tx) => {
            // Fetch the row first so we can verify ownership + scope, then
            // delete it and write the activity log.
            const row = await modelDelegate(c, tx).findUnique({
                where:  { id: entryId },
                select: { id: true, especie_id: true, variedade_id: true, created_by: true },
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
            await modelDelegate(c, tx).delete({ where: { id: entryId } });
            await this.logActivity(
                tx, especieId, row.variedade_id, c.table, entryId, userId, 'delete', {},
            );
            return { id: entryId, categoria: c.key };
        });
    }

    /** Resolve a reference row id — an existing id, or a new name (created on the fly). */
    private static async resolveRefId(tx: Tx, c: Categoria, payload: any, userId: string): Promise<string> {
        const ref = refDelegate(c, tx);
        const refId = typeof payload?.ref_id === 'string' ? payload.ref_id.trim() : '';
        if (refId) {
            const found = await ref.findUnique({ where: { id: refId }, select: { id: true } });
            if (!found) throw new NotFoundError('Opção');
            return found.id;
        }
        const novoNome = typeof payload?.novo_nome === 'string' ? payload.novo_nome.trim() : '';
        if (!novoNome) throw new ValidationError('Selecione uma opção ou informe um novo nome');
        // Reuse a matching vocabulary row when one exists; otherwise create it.
        const existing = await ref.findFirst({
            where:  { [c.refLabel!]: { equals: novoNome, mode: 'insensitive' } },
            select: { id: true },
        });
        if (existing) return existing.id;
        const created = await ref.create({
            data:   { [c.refLabel!]: novoNome, created_by: userId },
            select: { id: true },
        });
        return created.id;
    }

    /**
     * Credentialed-reviewer confirmation of a crowdsourced entry. Stamps
     * `revisor_id` + `revisor_validated_at` (+ optional `revisor_nota`) on the
     * row and writes an activity-log row of type 'revisor_confirm'. Caller
     * must be authorized via the `revisor_botanico / gerenciar` grant — the
     * controller enforces that with `requireGrant`. Re-confirming a row that
     * already has a reviewer overwrites it (the latest reviewer wins), which
     * matches the strategy doc's "review chain" model.
     */
    static async confirmEntry(
        key: string, especieId: string, entryId: string, reviewerId: string, nota: string | null,
    ) {
        const c = this.getCategoria(key);
        return prisma.$transaction(async (tx) => {
            const row = await modelDelegate(c, tx).findUnique({
                where:  { id: entryId },
                select: { id: true, especie_id: true, variedade_id: true },
            });
            if (!row) throw new NotFoundError('Registro');
            if (row.especie_id !== especieId) throw new NotFoundError('Registro');
            const cleanNota = typeof nota === 'string' && nota.trim() ? nota.trim() : null;
            await modelDelegate(c, tx).update({
                where: { id: entryId },
                data:  { revisor_id: reviewerId, revisor_validated_at: new Date(), revisor_nota: cleanNota },
            });
            await this.logActivity(
                tx, especieId, row.variedade_id, c.table, entryId, reviewerId,
                'revisor_confirm', { revisor_nota: cleanNota },
            );
            return { id: entryId, categoria: c.key, confirmed: true };
        });
    }

    /**
     * Withdraw a reviewer confirmation. Clears `revisor_id` +
     * `revisor_validated_at` + `revisor_nota` and writes an activity-log row
     * of type 'revisor_unconfirm' carrying the reason (the reviewer must
     * supply one — the controller validates the body has it). Useful when a
     * confirmation was given in error or new evidence contradicts the entry.
     */
    static async unconfirmEntry(
        key: string, especieId: string, entryId: string, reviewerId: string, reason: string,
    ) {
        const c = this.getCategoria(key);
        const cleanReason = typeof reason === 'string' ? reason.trim() : '';
        if (cleanReason.length < 10) {
            throw new ValidationError('Informe o motivo da remoção da confirmação (mínimo 10 caracteres)');
        }
        return prisma.$transaction(async (tx) => {
            const row = await modelDelegate(c, tx).findUnique({
                where:  { id: entryId },
                select: { id: true, especie_id: true, variedade_id: true, revisor_id: true },
            });
            if (!row) throw new NotFoundError('Registro');
            if (row.especie_id !== especieId) throw new NotFoundError('Registro');
            if (row.revisor_id == null) {
                throw new ConflictError('Este registro não está confirmado por um revisor');
            }
            await modelDelegate(c, tx).update({
                where: { id: entryId },
                data:  { revisor_id: null, revisor_validated_at: null, revisor_nota: null },
            });
            await this.logActivity(
                tx, especieId, row.variedade_id, c.table, entryId, reviewerId,
                'revisor_unconfirm', { motivo: cleanReason },
            );
            return { id: entryId, categoria: c.key, confirmed: false };
        });
    }

    /** Append one row to especie_variedade_activity_log for a contribution. */
    private static async logActivity(
        tx: Tx, especieId: string, variedadeId: string | null, dadoBotanicoNome: string,
        rowId: string, userId: string, activityType: string, columnData: Record<string, unknown>,
    ): Promise<void> {
        const db = await tx.dadoBotanico.findUnique({
            where:  { nome: dadoBotanicoNome },
            select: { id: true },
        });
        // The category should always be in the catalog; skip the log rather than
        // fail the contribution if it somehow is not.
        if (!db) return;
        await tx.especieVariedadeActivityLog.create({
            data: {
                especie_id:          especieId,
                variedade_id:        variedadeId,
                dado_botanico_id:    db.id,
                id_no_dado_botanico: rowId,
                activity_type:       activityType,
                activity_by:         userId,
                column_data:         columnData as Prisma.InputJsonValue,
            },
        });
    }
}
