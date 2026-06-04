import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError } from '../../middleware/errorHandler';
import { Prisma } from '@prisma/client';
import { fetchUserProfiles } from './marketplaceUtils';

/**
 * User reports against `produto_venda` listings. Mercado.vue's denúncia modal
 * posts here. Motives align with Brazilian moderation grounds:
 *   - 'ofensivo'         → offensive content
 *   - 'sementes_ilegais' → illegal seed sales (Lei 10.711/2003)
 *   - 'outro'            → catch-all + free-text detalhe
 *
 * The `produto_venda.denunciado` boolean is a *rollup* — flipped to true the
 * first time any denúncia is filed against a produto so the moderator UI can
 * surface "this listing has open reports" without joining. The truthful queue
 * lives here.
 *
 * UNIQUE(produto_id, denunciante_id) prevents a single user spam-flagging the
 * same listing — the second attempt raises a Prisma P2002 and we surface it
 * as a friendly 409.
 */

const MOTIVOS = ['ofensivo', 'sementes_ilegais', 'outro'] as const;
const STATUS = ['pendente', 'procedente', 'improcedente'] as const;
const ACTIONS = ['remover_produto', 'banir_usuario', 'avisar_vendedor', 'nenhuma'] as const;
type Motivo = (typeof MOTIVOS)[number];
type Status = (typeof STATUS)[number];
type Action = (typeof ACTIONS)[number];

function isMotivo(s: string): s is Motivo {
    return (MOTIVOS as readonly string[]).includes(s);
}
function isStatus(s: string): s is Status {
    return (STATUS as readonly string[]).includes(s);
}
function isAction(s: string): s is Action {
    return (ACTIONS as readonly string[]).includes(s);
}

const select = {
    id: true,
    produto_id: true,
    denunciante_id: true,
    motivo: true,
    detalhe: true,
    created_at: true,
    status: true,
    reviewed_by: true,
    reviewed_at: true,
    action_taken: true,
} as const;

async function hydrate(rows: any[]) {
    const userIds = new Set<string>();
    for (const r of rows) {
        userIds.add(r.denunciante_id);
        if (r.reviewed_by) userIds.add(r.reviewed_by);
    }
    const profiles = await fetchUserProfiles([...userIds]);
    return rows.map((r) => ({
        id: r.id,
        produto_id: r.produto_id,
        denunciante: profiles.get(r.denunciante_id) ?? null,
        motivo: r.motivo,
        detalhe: r.detalhe,
        created_at: r.created_at,
        status: r.status,
        reviewer: r.reviewed_by ? profiles.get(r.reviewed_by) ?? null : null,
        reviewed_at: r.reviewed_at,
        action_taken: r.action_taken,
    }));
}

export class DenunciaProdutoService {
    /**
     * File a new denúncia. Same user reporting the same produto a second time
     * returns 409 (the UNIQUE blocks duplicate inserts). Also flips the
     * `produto_venda.denunciado` boolean as the rollup signal.
     */
    static async file(input: {
        produtoId: string;
        denuncianteId: string;
        motivo: string;
        detalhe?: string | null;
    }) {
        if (!input.produtoId || !input.denuncianteId) {
            throw new ValidationError('produto_id e denunciante são obrigatórios');
        }
        if (!isMotivo(input.motivo)) {
            throw new ValidationError(`Motivo inválido (use: ${MOTIVOS.join(', ')})`);
        }
        const detalhe = (input.detalhe ?? '').trim() || null;
        if (detalhe && detalhe.length > 2000) {
            throw new ValidationError('Detalhamento muito longo (máximo 2000 caracteres)');
        }

        const produto = await prisma.produtoVenda.findUnique({
            where: { id: input.produtoId },
            select: { id: true, usuario_vendedor_id: true },
        });
        if (!produto) throw new NotFoundError('Produto');
        // No self-denúncia gate — any authenticated user may file a report,
        // including the seller themselves (e.g. flagging their own listing
        // after an off-platform buyer complaint). The UNIQUE(produto_id,
        // denunciante_id) on `denuncia_produto` still prevents the same
        // user spamming multiple reports on the same listing.

        try {
            const row = await prisma.$transaction(async (tx) => {
                const created = await tx.denunciaProduto.create({
                    data: {
                        produto_id: input.produtoId,
                        denunciante_id: input.denuncianteId,
                        motivo: input.motivo,
                        detalhe,
                    },
                    select,
                });
                // Rollup flag on produto_venda so the moderator list UI can show
                // "has open reports" at a glance. We don't unset it when the
                // denúncia is decided — the value `true` only means "at least
                // one denúncia was ever filed", not "currently active".
                await tx.produtoVenda.update({
                    where: { id: input.produtoId },
                    data: {
                        denunciado: true,
                        denunciado_by: input.denuncianteId,
                        denunciado_at: new Date(),
                    },
                });
                return created;
            });
            const [hydrated] = await hydrate([row]);
            return hydrated;
        } catch (e: any) {
            if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
                throw new ValidationError('Você já denunciou este produto');
            }
            throw e;
        }
    }

    /**
     * Moderator queue. `status='pendente'` for the open list; no filter for
     * the full history. `produtoId` narrows to one listing's reports.
     */
    static async list(opts: { status?: string | null; produtoId?: string | null; limit?: number }) {
        const limit = Math.min(Math.max(opts.limit ?? 50, 1), 200);
        const where: any = {};
        if (opts.status && isStatus(opts.status)) where.status = opts.status;
        if (opts.produtoId) where.produto_id = opts.produtoId;
        const rows = await prisma.denunciaProduto.findMany({
            where,
            orderBy: { created_at: 'desc' },
            take: limit,
            select,
        });
        return hydrate(rows);
    }

    /** Moderator decides on a denúncia and (optionally) records the action taken. */
    static async review(id: string, moderatorId: string, decision: { status: string; action_taken?: string | null }) {
        if (!isStatus(decision.status) || decision.status === 'pendente') {
            throw new ValidationError(`Status inválido (use: procedente, improcedente)`);
        }
        if (decision.action_taken && !isAction(decision.action_taken)) {
            throw new ValidationError(`Ação inválida (use: ${ACTIONS.join(', ')})`);
        }
        const existing = await prisma.denunciaProduto.findUnique({
            where: { id },
            select: { id: true, status: true },
        });
        if (!existing) throw new NotFoundError('Denúncia');
        if (existing.status !== 'pendente') {
            throw new ValidationError(`Denúncia já está ${existing.status}`);
        }
        await prisma.denunciaProduto.update({
            where: { id },
            data: {
                status: decision.status,
                action_taken: decision.action_taken ?? null,
                reviewed_by: moderatorId,
                reviewed_at: new Date(),
            },
        });
        const row = await prisma.denunciaProduto.findUnique({ where: { id }, select });
        const [hydrated] = await hydrate([row]);
        return hydrated;
    }
}
