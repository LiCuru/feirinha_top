import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError, ForbiddenError } from '../../middleware/errorHandler';
import { fetchUserProfiles } from './marketplaceUtils';
import { NotificacaoService } from './notificacaoService';
import { avisarModeracao } from '../security/avisoModeracaoService';

/**
 * Seed-seller authorization queue (Lei nº 10.711/2003, Sementes e Mudas).
 *
 * Flow:
 *   1. A user submits a request (`request`) attaching one or more uploaded
 *      `imagem` rows as documents (CPF, RENASEM, DAP, foto-da-lavoura, etc.).
 *   2. Another user with moderator privileges sees the request in the queue
 *      (`listPending`) and reads its documents.
 *   3. Moderator calls `approve` or `reject`. Approval emits a `notificacao`
 *      of type 'sementes_autorizado' to the requester.
 *   4. "Is this user authorized to list sementes?" = latest row for them with
 *      status='aprovada' (`isAuthorized`). A subsequent `revoke` flips it;
 *      `reactivate` reverts a revocation on the same row.
 *   5. Every decision (approve/reject/revoke/reactivate) is appended to
 *      `usuario_sementes_autorizacao_evento` — the row keeps only the latest
 *      state; the moderation card lists the full trail (`historico`).
 *
 * Authorization is checked at produto-creation time: if `semente_crioula = true`
 * but the seller is not authorized, the create is rejected. That check lives
 * in `produtoVendaService.create`.
 */

const MOTIVO_MAX = 2000;
const REJECTION_MAX = 2000;

const CATEGORIAS = ['assentado', 'indigena', 'quilombola', 'outro'] as const;
type Categoria = (typeof CATEGORIAS)[number];
function isCategoria(s: string): s is Categoria {
    return (CATEGORIAS as readonly string[]).includes(s);
}

interface RequestInput {
    categoria: string;
    documentos: Array<{ imagem_id: string; descricao?: string | null }>;
    observacao?: string | null;
}

const ALL_STATUS = ['pendente', 'aprovada', 'rejeitada', 'revogada'] as const;
type Status = (typeof ALL_STATUS)[number];
/** O que a moderação fez — cada decisão vira uma linha em *_evento. */
type Acao = 'aprovada' | 'rejeitada' | 'revogada' | 'reativada';

function isStatus(s: string): s is Status {
    return (ALL_STATUS as readonly string[]).includes(s);
}

async function hydrate(rows: any[]) {
    const userIds = new Set<string>();
    for (const r of rows) {
        userIds.add(r.usuario_id);
        if (r.reviewed_by) userIds.add(r.reviewed_by);
        for (const e of r.eventos ?? []) if (e.por) userIds.add(e.por);
    }
    const profiles = await fetchUserProfiles([...userIds]);
    return rows.map((r) => ({
        id: r.id,
        usuario: profiles.get(r.usuario_id) ?? null,
        categoria: r.categoria,
        status: r.status,
        observacao: r.observacao,
        submitted_at: r.submitted_at,
        reviewed_at: r.reviewed_at,
        reviewer: r.reviewed_by ? profiles.get(r.reviewed_by) ?? null : null,
        rejection_reason: r.rejection_reason,
        // Trilha completa de decisões (mais antiga primeiro) — o card da
        // moderação lista; a linha só guarda a última.
        historico: (r.eventos ?? []).map((e: any) => ({
            id: e.id,
            acao: e.acao as Acao,
            motivo: e.motivo,
            por: e.por ? profiles.get(e.por) ?? null : null,
            em: e.created_at,
        })),
        documentos: (r.documentos ?? []).map((d: any) => ({
            id: d.id,
            descricao: d.descricao,
            imagem_url: d.imagem?.imagem_url ?? null,
            uploaded_at: d.uploaded_at,
        })),
    }));
}

const fullSelect = {
    id: true,
    usuario_id: true,
    categoria: true,
    status: true,
    observacao: true,
    submitted_at: true,
    reviewed_by: true,
    reviewed_at: true,
    rejection_reason: true,
    documentos: {
        select: {
            id: true,
            descricao: true,
            uploaded_at: true,
            imagem: { select: { imagem_url: true } },
        },
    },
    eventos: {
        orderBy: { created_at: 'asc' },
        select: { id: true, acao: true, motivo: true, por: true, created_at: true },
    },
} as const;

/** Uma linha no histórico da autorização. Append-only: nunca se edita. */
async function registrarEvento(autorizacaoId: string, acao: Acao, por: string, motivo: string | null) {
    await prisma.usuarioSementesAutorizacaoEvento.create({
        data: { autorizacao_id: autorizacaoId, acao, por, motivo },
    });
}

export class SementesAutorizacaoService {
    /**
     * Submit a new authorization request. The caller must own every attached
     * `imagem` row (same gate `usuarioImagemService` and the avatar flow use)
     * so a malicious user can't bind someone else's image as their "doc".
     *
     * If the user already has a pending request, that one stays — the new
     * request appends as another row (the moderator can review them together
     * via the queue, and only the latest decided row matters for `isAuthorized`).
     */
    static async request(userId: string, input: RequestInput) {
        if (!input.categoria || !isCategoria(input.categoria)) {
            throw new ValidationError(
                `Categoria inválida (use: ${CATEGORIAS.join(', ')}) — Lei 11.326/2006`,
            );
        }
        if (!input.documentos || input.documentos.length === 0) {
            throw new ValidationError('Envie ao menos um documento');
        }
        if (input.documentos.length > 10) {
            throw new ValidationError('Máximo de 10 documentos por solicitação');
        }
        if (input.observacao && input.observacao.length > MOTIVO_MAX) {
            throw new ValidationError(`Observação muito longa (máximo ${MOTIVO_MAX} caracteres)`);
        }

        // Verify every imagem_id belongs to this user. Doing it as a single
        // `findMany` is cheaper than N lookups and gives a clear error before
        // any row is created.
        const ids = input.documentos.map((d) => d.imagem_id);
        const imagens = await prisma.imagem.findMany({
            where: { id: { in: ids }, uploaded_by: userId, deleted: false },
            select: { id: true },
        });
        const foundIds = new Set(imagens.map((i) => i.id));
        const missing = ids.filter((id) => !foundIds.has(id));
        if (missing.length > 0) {
            throw new ValidationError('Você só pode anexar imagens que você mesmo enviou');
        }

        const created = await prisma.$transaction(async (tx) => {
            const row = await tx.usuarioSementesAutorizacao.create({
                data: {
                    usuario_id: userId,
                    categoria: input.categoria,
                    observacao: input.observacao ?? null,
                },
                select: { id: true },
            });
            await tx.documentoImagem.createMany({
                data: input.documentos.map((d) => ({
                    autorizacao_id: row.id,
                    imagem_id: d.imagem_id,
                    descricao: d.descricao ?? null,
                })),
            });
            return row.id;
        });

        // D143: a moderação fica sabendo na hora que há um pedido na fila.
        await avisarModeracao({
            tipo: 'moderacao_sementes_pedido',
            titulo: 'Novo pedido para vender sementes',
            corpo: 'Chegou um pedido de autorização para vender sementes. Ele está na fila de Autorizações.',
            refTipo: 'usuario_sementes_autorizacao',
            refId: created,
            createdBy: userId,
        });
        return this.getById(created, userId, { allowOwner: true });
    }

    /**
     * Lookup-by-id. By default only moderators (`canModerate`) can view another
     * user's request; the requester themselves can always view their own
     * (controlled via `allowOwner`).
     */
    static async getById(id: string, viewerId: string, opts: { allowOwner?: boolean } = {}) {
        const row = await prisma.usuarioSementesAutorizacao.findUnique({
            where: { id },
            select: fullSelect,
        });
        if (!row) throw new NotFoundError('Solicitação');
        if (row.usuario_id !== viewerId) {
            if (!opts.allowOwner) throw new ForbiddenError('Sem permissão');
        }
        const [hydrated] = await hydrate([row]);
        return hydrated;
    }

    /**
     * List the queue. Moderators call this with no filter to see everything;
     * pass `status='pendente'` for the "to review" subset. A regular user
     * calling without moderator privileges only sees their own rows — that
     * filter is enforced by the caller (see controller).
     */
    static async list(opts: { status?: string | null; usuarioId?: string | null; limit?: number }) {
        const limit = Math.min(Math.max(opts.limit ?? 50, 1), 200);
        const where: any = {};
        if (opts.status && isStatus(opts.status)) where.status = opts.status;
        if (opts.usuarioId) where.usuario_id = opts.usuarioId;
        const rows = await prisma.usuarioSementesAutorizacao.findMany({
            where,
            orderBy: { submitted_at: 'desc' },
            take: limit,
            select: fullSelect,
        });
        return hydrate(rows);
    }

    /** Moderator approves the request and emits a notificacao to the requester. */
    static async approve(id: string, moderatorId: string) {
        const existing = await prisma.usuarioSementesAutorizacao.findUnique({
            where: { id },
            select: { id: true, usuario_id: true, status: true },
        });
        if (!existing) throw new NotFoundError('Solicitação');
        if (existing.status !== 'pendente') {
            throw new ValidationError(`Solicitação já está ${existing.status}`);
        }
        await prisma.usuarioSementesAutorizacao.update({
            where: { id },
            data: { status: 'aprovada', reviewed_by: moderatorId, reviewed_at: new Date() },
        });
        await registrarEvento(id, 'aprovada', moderatorId, null);
        await NotificacaoService.emit({
            usuarioId: existing.usuario_id,
            tipo: 'sementes_autorizado',
            titulo: 'Autorização para venda de sementes aprovada',
            corpo: 'Você já pode publicar anúncios marcados como sementes.',
            refTipo: 'usuario_sementes_autorizacao',
            refId: id,
            createdBy: moderatorId,
        });
        return this.getById(id, moderatorId, { allowOwner: true });
    }

    static async reject(id: string, moderatorId: string, reason: string) {
        const trimmed = (reason ?? '').trim();
        if (!trimmed) throw new ValidationError('Motivo da rejeição é obrigatório');
        if (trimmed.length > REJECTION_MAX) {
            throw new ValidationError(`Motivo muito longo (máximo ${REJECTION_MAX} caracteres)`);
        }
        const existing = await prisma.usuarioSementesAutorizacao.findUnique({
            where: { id },
            select: { id: true, usuario_id: true, status: true },
        });
        if (!existing) throw new NotFoundError('Solicitação');
        if (existing.status !== 'pendente') {
            throw new ValidationError(`Solicitação já está ${existing.status}`);
        }
        await prisma.usuarioSementesAutorizacao.update({
            where: { id },
            data: {
                status: 'rejeitada',
                reviewed_by: moderatorId,
                reviewed_at: new Date(),
                rejection_reason: trimmed,
            },
        });
        await registrarEvento(id, 'rejeitada', moderatorId, trimmed);
        await NotificacaoService.emit({
            usuarioId: existing.usuario_id,
            tipo: 'sementes_autorizado',
            titulo: 'Sua solicitação de venda de sementes foi rejeitada',
            corpo: trimmed,
            refTipo: 'usuario_sementes_autorizacao',
            refId: id,
            createdBy: moderatorId,
        });
        return this.getById(id, moderatorId, { allowOwner: true });
    }

    /**
     * Revoke a previously-approved authorization. Used when a moderator later
     * finds a violation. Only an `aprovada` row can be `revogada`.
     */
    static async revoke(id: string, moderatorId: string, reason: string) {
        const trimmed = (reason ?? '').trim();
        if (!trimmed) throw new ValidationError('Motivo da revogação é obrigatório');
        if (trimmed.length > REJECTION_MAX) {
            throw new ValidationError(`Motivo muito longo (máximo ${REJECTION_MAX} caracteres)`);
        }
        const existing = await prisma.usuarioSementesAutorizacao.findUnique({
            where: { id },
            select: { id: true, usuario_id: true, status: true },
        });
        if (!existing) throw new NotFoundError('Solicitação');
        if (existing.status !== 'aprovada') {
            throw new ValidationError('Apenas autorizações aprovadas podem ser revogadas');
        }
        await prisma.usuarioSementesAutorizacao.update({
            where: { id },
            data: {
                status: 'revogada',
                reviewed_by: moderatorId,
                reviewed_at: new Date(),
                rejection_reason: trimmed,
            },
        });
        await registrarEvento(id, 'revogada', moderatorId, trimmed);
        await NotificacaoService.emit({
            usuarioId: existing.usuario_id,
            tipo: 'sementes_autorizado',
            titulo: 'Sua autorização para venda de sementes foi revogada',
            corpo: trimmed,
            refTipo: 'usuario_sementes_autorizacao',
            refId: id,
            createdBy: moderatorId,
        });
        return this.getById(id, moderatorId, { allowOwner: true });
    }

    /**
     * Reverte uma revogação: revogada → aprovada de novo, na MESMA linha
     * (a pessoa não precisa reenviar documentos — a moderação mudou de ideia
     * ou a violação foi sanada). O motivo da revogação sai da linha, mas
     * continua no histórico; a reativação entra lá com o motivo dela.
     */
    static async reactivate(id: string, moderatorId: string, reason: string) {
        const trimmed = (reason ?? '').trim();
        if (!trimmed) throw new ValidationError('Motivo da reativação é obrigatório');
        if (trimmed.length > REJECTION_MAX) {
            throw new ValidationError(`Motivo muito longo (máximo ${REJECTION_MAX} caracteres)`);
        }
        const existing = await prisma.usuarioSementesAutorizacao.findUnique({
            where: { id },
            select: { id: true, usuario_id: true, status: true, submitted_at: true },
        });
        if (!existing) throw new NotFoundError('Solicitação');
        if (existing.status !== 'revogada') {
            throw new ValidationError('Só uma autorização revogada pode ser reativada');
        }
        // `isAuthorized` olha a linha MAIS RECENTE da pessoa. Se depois da
        // revogação ela abriu outra solicitação, reativar esta não mudaria
        // nada (a mais nova manda) e só confundiria — o moderador decide lá.
        const maisNova = await prisma.usuarioSementesAutorizacao.findFirst({
            where: { usuario_id: existing.usuario_id, submitted_at: { gt: existing.submitted_at } },
            select: { id: true, status: true },
        });
        if (maisNova) {
            throw new ValidationError(
                maisNova.status === 'aprovada'
                    ? 'Esta pessoa já tem outra autorização aprovada — nada a reverter'
                    : 'Esta pessoa abriu uma solicitação mais recente — decida por ela na fila',
            );
        }
        await prisma.usuarioSementesAutorizacao.update({
            where: { id },
            data: {
                status: 'aprovada',
                reviewed_by: moderatorId,
                reviewed_at: new Date(),
                rejection_reason: null,
            },
        });
        await registrarEvento(id, 'reativada', moderatorId, trimmed);
        await NotificacaoService.emit({
            usuarioId: existing.usuario_id,
            tipo: 'sementes_autorizado',
            titulo: 'Sua autorização para venda de sementes foi restabelecida',
            corpo: `A revogação foi revertida pela moderação: ${trimmed}. Você já pode publicar anúncios de sementes de novo.`,
            refTipo: 'usuario_sementes_autorizacao',
            refId: id,
            createdBy: moderatorId,
        });
        return this.getById(id, moderatorId, { allowOwner: true });
    }

    /**
     * Is `userId` currently authorized to list sementes? "Currently" = the most
     * recent row for them is `aprovada` (a later rejection/revocation flips
     * this back to false). Used by produto-creation to gate `semente_crioula=true`.
     */
    static async isAuthorized(userId: string): Promise<boolean> {
        const row = await prisma.usuarioSementesAutorizacao.findFirst({
            where: { usuario_id: userId },
            orderBy: { submitted_at: 'desc' },
            select: { status: true },
        });
        return row?.status === 'aprovada';
    }
}
