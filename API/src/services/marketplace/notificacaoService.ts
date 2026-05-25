import { prisma } from '../../prismaClient';
import { NotFoundError, ForbiddenError } from '../../middleware/errorHandler';
import { fetchUserProfiles } from './marketplaceUtils';

export interface CreateNotificacaoInput {
    usuarioId: string;
    tipo: string;
    titulo: string;
    corpo?: string | null;
    refTipo?: string | null;
    refId?: string | null;
    dados?: Record<string, unknown> | null;
    createdBy?: string | null;
}

const select = {
    id: true,
    tipo: true,
    titulo: true,
    corpo: true,
    ref_tipo: true,
    ref_id: true,
    dados: true,
    lida: true,
    lida_at: true,
    created_at: true,
    created_by: true,
};

async function toView(rows: any[]) {
    const map = await fetchUserProfiles(rows.map((r) => r.created_by));
    return rows.map((r) => ({
        id: r.id,
        tipo: r.tipo,
        titulo: r.titulo,
        corpo: r.corpo,
        ref_tipo: r.ref_tipo,
        ref_id: r.ref_id,
        dados: r.dados ?? null,
        lida: r.lida,
        lida_at: r.lida_at,
        created_at: r.created_at,
        autor: r.created_by ? map.get(r.created_by) ?? null : null,
    }));
}

export class NotificacaoService {
    /**
     * Create a notification for `usuarioId`. Best-effort: callers wrap this so a
     * notification failure never breaks the main flow. A user is never notified
     * about their own action (createdBy === usuarioId → skipped).
     */
    static async create(input: CreateNotificacaoInput) {
        if (!input.usuarioId) return null;
        if (input.createdBy && input.createdBy === input.usuarioId) return null;
        return prisma.notificacao.create({
            data: {
                usuario_id: input.usuarioId,
                tipo: input.tipo,
                titulo: input.titulo,
                corpo: input.corpo ?? null,
                ref_tipo: input.refTipo ?? null,
                ref_id: input.refId ?? null,
                dados: (input.dados ?? undefined) as any,
                created_by: input.createdBy ?? null,
            },
            select: { id: true },
        });
        // 11c: RealtimeBus.emit(usuarioId, 'notificacao', …) goes here.
    }

    /** Best-effort wrapper — logs and swallows errors so emission never throws into a flow. */
    static async emit(input: CreateNotificacaoInput): Promise<void> {
        try {
            await this.create(input);
        } catch (e) {
            console.error('NotificacaoService.emit falhou:', e);
        }
    }

    static async list(usuarioId: string, args: { onlyUnread?: boolean; limit?: number; before?: Date | null }) {
        const rows = await prisma.notificacao.findMany({
            where: {
                usuario_id: usuarioId,
                ...(args.onlyUnread ? { lida: false } : {}),
                ...(args.before ? { created_at: { lt: args.before } } : {}),
            },
            orderBy: { created_at: 'desc' },
            take: Math.min(Math.max(args.limit ?? 30, 1), 100),
            select,
        });
        return toView(rows);
    }

    static async unreadCount(usuarioId: string): Promise<number> {
        return prisma.notificacao.count({ where: { usuario_id: usuarioId, lida: false } });
    }

    static async markRead(id: string, usuarioId: string) {
        const n = await prisma.notificacao.findUnique({ where: { id }, select: { usuario_id: true } });
        if (!n) throw new NotFoundError('Notificação');
        if (n.usuario_id !== usuarioId) throw new ForbiddenError('Notificação de outro usuário');
        await prisma.notificacao.update({ where: { id }, data: { lida: true, lida_at: new Date() } });
        return { ok: true };
    }

    static async markAllRead(usuarioId: string) {
        const r = await prisma.notificacao.updateMany({
            where: { usuario_id: usuarioId, lida: false },
            data: { lida: true, lida_at: new Date() },
        });
        return { ok: true, atualizadas: r.count };
    }
}
