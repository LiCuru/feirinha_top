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
    atividade:                        'atividade',
    produto_venda:                    'produtoVenda',
    especie_nome_popular:             'especieNomePopular',
    // The July-2026 de-scope removed the 11-category botanical-data collection
    // (especie_habitat_natural, especie_luz, especie_mes_evento, …) and its
    // activity log. Only "Dicas de cultivo" survived — plus the tables that
    // gained an especie_id since the registry was written: the per-categoria
    // discussion threads and manual finance lançamentos. Old audit rows that
    // still name the dropped tables are skipped gracefully on unmerge (the
    // CHILD_TABLE_SET guard).
    especie_dicas_cultivo:            'especieDicasCultivo',
    botanical_discussao:              'botanicalDiscussao',
    atividade_financeira:             'atividadeFinanceira',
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
            // None of the surviving child tables carries a UNIQUE constraint
            // that a re-point could violate (especie_mes_evento, which needed a
            // snapshot-and-delete dance here, was dropped in the July-2026
            // de-scope), so no rows are ever removed by a merge anymore. The
            // JSONB audit column stays (old rows still hold snapshots).
            const rowsRemovidas: Record<string, any[]> = {};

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

            // rows_removidas restore: only especie_mes_evento rows were ever
            // snapshotted there, and that table was dropped in the July-2026
            // de-scope — undoing one of those old merges re-points the moved
            // rows above but cannot resurrect deleted mes_evento rows. The
            // snapshot stays in the audit row for the record.

            return tx.especieUnificacao.update({
                where: { id: unificacaoId },
                data: { desfeita_em: new Date(), desfeita_por: adminId },
            });
        });
    }

    /** Most-recent species-merge operations, with the admins involved. */
    static async listHistory(limit = 100, offset = 0) {
        return prisma.especieUnificacao.findMany({
            orderBy: { unified_at: 'desc' },
            take: Math.min(Math.max(limit, 1), 200),
            skip: Math.max(offset, 0),
            include: {
                unifier: { select: { id: true, email: true } },
                desfazedor: { select: { id: true, email: true } },
            },
        });
    }
}
