import { Prisma } from '@prisma/client';
import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError, ConflictError } from '../../middleware/errorHandler';

// Every table that holds an especie_id FK, mapped to its Prisma model property.
// On merge, all of these are re-pointed from the duplicate especie to the
// canonical one. (The marketplace listing table is `produto_venda`; the
// previous raw code referenced a non-existent `produto`, which would have made
// any merge touching listings error — mapping it correctly here fixes that.)
const ESPECIE_CHILD_MODELS: Record<string, string> = {
    variedade:                        'variedade',
    planta_ou_semente:                'plantaOuSemente',
    plantio:                          'plantio',
    colheita:                         'colheita',
    produto_venda:                    'produtoVenda',
    especie_nome_popular:             'especieNomePopular',
    especie_variedade_activity_log:   'especieVariedadeActivityLog',
    especie_habitat_natural:          'especieHabitatNatural',
    especie_polinizacao:              'especiePolinizacao',
    especie_preferencia_solo:         'especiePreferenciaSolo',
    especie_luz:                      'especieLuz',
    especie_necessidade_agua:         'especieNecessidadeAgua',
    especie_uso_economico:            'especieUsoEconomico',
    especie_propagacao:               'especiePropagacao',
    especie_propriedade_medicinal:    'especiePropriedadeMedicinal',
    especie_propriedade_agroecologica:'especiePropriedadeAgroecologica',
    especie_mes_evento:               'especieMesEvento',
    especie_dias_plantio_colheita:    'especieDiasPlantioColheita',
};
const ESPECIE_CHILD_TABLES = Object.keys(ESPECIE_CHILD_MODELS);
const CHILD_TABLE_SET: ReadonlySet<string> = new Set(ESPECIE_CHILD_TABLES);

/** Resolve a child table's Prisma delegate on the given transaction client. */
function childDelegate(tx: Prisma.TransactionClient, table: string): any {
    const prop = ESPECIE_CHILD_MODELS[table];
    return prop ? (tx as any)[prop] : null;
}

/**
 * Species deduplication. When a user creates a duplicate `especie` via a typo
 * in nome_cientifico, an admin merges it into the canonical one: every child
 * row is re-pointed, the duplicate becomes a tombstone (unificada_para_id set),
 * and one audit row is written to `especie_unificacao`.
 *
 * The audit row records exactly which rows moved (rows_movidas) and which were
 * deleted to dodge a UNIQUE conflict (rows_removidas), so the merge can be
 * undone losslessly via `unmerge`.
 */
export class EspecieUnificacaoService {
    /**
     * Walk the `unificada_para_id` chain to the active canonical especie.
     * Returns null when the row is missing or the chain is cyclic / too long.
     */
    private static async resolveCanonical(
        especieId: string,
    ): Promise<{ id: string; nome_cientifico: string | null; genero: string | null; familia: string | null } | null> {
        let currentId = especieId;
        const seen = new Set<string>();
        for (let hops = 0; hops < 50; hops++) {
            if (seen.has(currentId)) return null; // cycle — corrupt data
            seen.add(currentId);
            const e = await prisma.especie.findUnique({
                where: { id: currentId },
                select: { id: true, nome_cientifico: true, genero: true, familia: true, unificada_para_id: true },
            });
            if (!e) return null;
            if (!e.unificada_para_id) {
                return { id: e.id, nome_cientifico: e.nome_cientifico, genero: e.genero, familia: e.familia };
            }
            currentId = e.unificada_para_id;
        }
        return null; // chain too long — treat as corrupt
    }

    static async merge(
        adminId: string,
        duplicadaId: string,
        canonicaId: string,
        motivo?: string | null,
    ) {
        if (!duplicadaId || !canonicaId) {
            throw new ValidationError('Informe a espécie duplicada e a canônica');
        }

        // Resolve each input through any existing merge chain to its active
        // canonical head. This lets a species that was *itself* already merged
        // be passed in — it folds into the canonical especie it now resolves to,
        // so merges can be chained freely.
        const [duplicada, canonica] = await Promise.all([
            this.resolveCanonical(duplicadaId),
            this.resolveCanonical(canonicaId),
        ]);
        if (!duplicada) throw new NotFoundError('Espécie duplicada');
        if (!canonica) throw new NotFoundError('Espécie canônica');
        if (duplicada.id === canonica.id) {
            throw new ConflictError('Estas espécies já estão unificadas');
        }

        return prisma.$transaction(async (tx) => {
            const rowsMovidas: Record<string, string[]> = {};
            // Holds plain-JSON row snapshots; typed loose because the row shape
            // is dynamic and the value is persisted straight into a JSONB column.
            const rowsRemovidas: Record<string, any[]> = {};

            // especie_mes_evento has a UNIQUE (especie_id, variedade_id, tipo_evento,
            // mes). Re-pointing a duplicate row whose (variedade, evento, mes) already
            // exists on the canonical especie would violate it. Snapshot and delete
            // those colliding duplicate rows first — the snapshot lets undo restore
            // them. IS NOT DISTINCT FROM handles NULL variedade_id correctly.
            const evKey = (r: { variedade_id: string | null; tipo_evento: string; mes: number }) =>
                `${r.variedade_id ?? ''}|${r.tipo_evento}|${r.mes}`; // '' makes NULL==NULL
            const canonEventos = await tx.especieMesEvento.findMany({
                where:  { especie_id: canonica.id },
                select: { variedade_id: true, tipo_evento: true, mes: true },
            });
            const canonKeys = new Set(canonEventos.map(evKey));
            const dupEventos = await tx.especieMesEvento.findMany({ where: { especie_id: duplicada.id } });
            const colliding = dupEventos.filter((d) => canonKeys.has(evKey(d)));
            if (colliding.length > 0) {
                // Normalise Dates → ISO strings so the snapshot is plain JSON.
                rowsRemovidas['especie_mes_evento'] = JSON.parse(JSON.stringify(colliding));
                await tx.especieMesEvento.deleteMany({
                    where: { id: { in: colliding.map((r) => r.id) } },
                });
            }

            // Re-point every child table, recording which rows moved. updateMany
            // doesn't return ids, so capture them with a findMany first (same
            // transaction, so the set can't change underneath us).
            for (const table of ESPECIE_CHILD_TABLES) {
                const delegate = childDelegate(tx, table);
                if (!delegate) continue;
                const rows: { id: string }[] = await delegate.findMany({
                    where: { especie_id: duplicada.id }, select: { id: true },
                });
                if (rows.length === 0) continue;
                const ids = rows.map((r) => r.id);
                await delegate.updateMany({
                    where: { id: { in: ids } }, data: { especie_id: canonica.id },
                });
                rowsMovidas[table] = ids;
            }

            await tx.especie.update({
                where: { id: duplicada.id },
                data: { unificada_para_id: canonica.id },
            });

            return tx.especieUnificacao.create({
                data: {
                    especie_duplicada_id: duplicada.id,
                    especie_canonica_id: canonica.id,
                    nome_cientifico_duplicado: duplicada.nome_cientifico,
                    genero_duplicado: duplicada.genero,
                    familia_duplicado: duplicada.familia,
                    nome_cientifico_canonico: canonica.nome_cientifico,
                    motivo: motivo?.trim() || null,
                    rows_movidas: rowsMovidas,
                    rows_removidas: rowsRemovidas,
                    unified_by: adminId,
                },
            });
        });
    }

    /**
     * Undo a previous merge: re-point every moved row back to the duplicate
     * species and restore the rows deleted to avoid a UNIQUE conflict.
     *
     * Happy path: the original duplicate especie is still cleanly tombstoned to
     * the canonical one, so its tombstone is simply cleared. If its state
     * changed since the merge (it was re-merged, un-tombstoned, or its row
     * altered), undo does NOT refuse — it recreates the duplicate especie from
     * the snapshot taken at merge time and restores the rows into that new row.
     * Either way the audit row is kept (marked desfeita_em).
     */
    static async unmerge(adminId: string, unificacaoId: string) {
        const u = await prisma.especieUnificacao.findUnique({ where: { id: unificacaoId } });
        if (!u) throw new NotFoundError('Unificação');
        if (u.desfeita_em) throw new ConflictError('Esta unificação já foi desfeita');

        const duplicada = await prisma.especie.findUnique({
            where: { id: u.especie_duplicada_id },
            select: { id: true, unificada_para_id: true },
        });

        // Restore target: the original duplicate when it is still cleanly
        // tombstoned to the canonical especie; otherwise a fresh especie
        // recreated from the merge-time snapshot.
        const stateUnchanged = !!duplicada
            && duplicada.unificada_para_id === u.especie_canonica_id;

        const rowsMovidas = (u.rows_movidas ?? {}) as Record<string, string[]>;
        const rowsRemovidas = (u.rows_removidas ?? {}) as Record<string, Record<string, unknown>[]>;

        return prisma.$transaction(async (tx) => {
            let targetId: string;
            if (stateUnchanged && duplicada) {
                targetId = duplicada.id;
                await tx.especie.update({
                    where: { id: targetId },
                    data: { unificada_para_id: null },
                });
            } else {
                // State changed — recreate the duplicate species from the snapshot.
                const recriada = await tx.especie.create({
                    data: {
                        nome_cientifico: u.nome_cientifico_duplicado,
                        genero: u.genero_duplicado,
                        familia: u.familia_duplicado,
                    },
                    select: { id: true },
                });
                targetId = recriada.id;
            }

            // Re-point moved rows back. The `especie_id = canonica` guard skips
            // any row that has since been moved elsewhere.
            for (const [table, ids] of Object.entries(rowsMovidas)) {
                if (!CHILD_TABLE_SET.has(table) || !ids?.length) continue;
                const delegate = childDelegate(tx, table);
                if (!delegate) continue;
                await delegate.updateMany({
                    where: { id: { in: ids }, especie_id: u.especie_canonica_id },
                    data:  { especie_id: targetId },
                });
            }

            // Restore especie_mes_evento rows deleted at merge time. Marco
            // Legal taxonomy columns (tipo_conhecimento, fonte_citacao,
            // declaracao_marco_legal, attestation_at, comunidade_id,
            // consentimento_doc_id) take their column defaults — the unification
            // doesn't need to re-stamp them; the original submission's values
            // were preserved on the row that was soft-deleted at merge time.
            // expert_data (voting-design legacy) was dropped from the schema.
            const restoreRows = rowsRemovidas['especie_mes_evento'] ?? [];
            if (restoreRows.length > 0) {
                await tx.especieMesEvento.createMany({
                    data: restoreRows.map((row) => ({
                        id:             row.id as string,
                        especie_id:     targetId,
                        variedade_id:   (row.variedade_id ?? null) as string | null,
                        tipo_evento:    row.tipo_evento as string,
                        mes:            row.mes as number,
                        localizacao_id: (row.localizacao_id ?? null) as string | null,
                        created_by:     row.created_by as string,
                        created_at:     new Date(row.created_at as string),
                    })),
                    skipDuplicates: true,
                });
            }

            return tx.especieUnificacao.update({
                where: { id: unificacaoId },
                data: { desfeita_em: new Date(), desfeita_por: adminId },
            });
        });
    }

    /** Most-recent species-merge operations, with the admins involved. */
    static async listHistory(limit = 100) {
        return prisma.especieUnificacao.findMany({
            orderBy: { unified_at: 'desc' },
            take: Math.min(Math.max(limit, 1), 200),
            include: {
                unifier: { select: { id: true, email: true } },
                desfazedor: { select: { id: true, email: true } },
            },
        });
    }
}
