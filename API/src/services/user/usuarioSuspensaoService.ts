import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError } from '../../middleware/errorHandler';
import { AdminActionLogService } from '../security/adminActionLogService';
import { NotificacaoService } from '../marketplace/notificacaoService';
import { fetchUserProfiles } from '../marketplace/marketplaceUtils';
import { SecureSessionService } from '../auth/sessionServiceSecure';

/**
 * Suspensão de usuário pela moderação (denúncia procedente, golpe, abuso).
 *
 * Reaproveita `usuario.banned` — que `sessionServiceSecure` já consulta:
 * banned=TRUE invalida toda sessão e bloqueia login. O que faltava era o
 * caminho de moderação (quem, quando, por quê) e a volta. Cada ida e volta
 * fica em `admin_action_log` com o motivo; os anúncios do suspenso somem da
 * vitrine (`bannedSellerIds` → filtro em ProdutoVendaService.search).
 */
const MOTIVO_MAX = 2000;

export class UsuarioSuspensaoService {
    static async suspender(alvoId: string, moderadorId: string, motivo: string, ip?: string | null) {
        const trimmed = (motivo ?? '').trim();
        if (!trimmed) throw new ValidationError('Motivo da suspensão é obrigatório');
        if (trimmed.length > MOTIVO_MAX) throw new ValidationError(`Motivo muito longo (máximo ${MOTIVO_MAX} caracteres)`);
        if (alvoId === moderadorId) throw new ValidationError('Você não pode suspender a si mesmo');
        const alvo = await prisma.usuario.findUnique({ where: { id: alvoId }, select: { id: true, banned: true, deleted: true } });
        if (!alvo || alvo.deleted) throw new NotFoundError('Usuário');
        if (alvo.banned) throw new ValidationError('Usuário já está suspenso');
        await prisma.usuario.update({
            where: { id: alvoId },
            data: { banned: true, banned_by: moderadorId, banned_at: new Date(), banned_motivo: trimmed },
        });
        await AdminActionLogService.record({
            adminId: moderadorId, action: 'suspender_usuario', targetType: 'usuario', targetId: alvoId,
            reason: trimmed, ipAddress: ip ?? null,
        });
        // Quem está dentro sai agora (o validateSession já recusaria a próxima
        // chamada; isto fecha a janela e invalida uma conta invadida de vez).
        await SecureSessionService.deleteAllUserSessions(alvoId);
        // D56: suspender também solta o estoque — os pedidos `pending` da conta
        // são cancelados (unidades voltam). Antes a suspensão bloqueava o login
        // e deixava as reservas de pé, então o dano continuava depois do
        // banimento. Require tardio: compraService importa denuncia → aqui.
        try {
            const { CompraService } = require('../marketplace/compraService') as typeof import('../marketplace/compraService');
            await CompraService.cancelarPendentesDoComprador(alvoId, 'Conta suspensa pela moderação.', 'sistema', { atorId: moderadorId });
        } catch (e) {
            console.error(`[UsuarioSuspensaoService] falha ao cancelar pedidos pendentes de ${alvoId}`, e);
        }
        // A pessoa não consegue mais entrar; a notificação fica guardada para
        // quando (se) for reativada, e o e-mail — se houver — segue por fora.
        await NotificacaoService.emit({
            usuarioId: alvoId, tipo: 'conta_suspensa', titulo: 'Sua conta foi suspensa pela moderação',
            corpo: trimmed, refTipo: 'usuario', refId: alvoId, createdBy: moderadorId,
        });
        return this.status(alvoId);
    }

    static async reativar(alvoId: string, moderadorId: string, motivo: string, ip?: string | null) {
        const trimmed = (motivo ?? '').trim();
        if (!trimmed) throw new ValidationError('Motivo da reativação é obrigatório');
        if (trimmed.length > MOTIVO_MAX) throw new ValidationError(`Motivo muito longo (máximo ${MOTIVO_MAX} caracteres)`);
        const alvo = await prisma.usuario.findUnique({ where: { id: alvoId }, select: { id: true, banned: true } });
        if (!alvo) throw new NotFoundError('Usuário');
        if (!alvo.banned) throw new ValidationError('Usuário não está suspenso');
        await prisma.usuario.update({
            where: { id: alvoId },
            data: { banned: false, banned_by: null, banned_at: null, banned_motivo: null },
        });
        await AdminActionLogService.record({
            adminId: moderadorId, action: 'reativar_usuario', targetType: 'usuario', targetId: alvoId,
            reason: trimmed, ipAddress: ip ?? null,
        });
        await NotificacaoService.emit({
            usuarioId: alvoId, tipo: 'conta_reativada', titulo: 'Sua conta foi reativada',
            corpo: `A suspensão foi revertida pela moderação: ${trimmed}`, refTipo: 'usuario', refId: alvoId, createdBy: moderadorId,
        });
        return this.status(alvoId);
    }

    /** Estado atual + trilha (admin_action_log) — o card da moderação mostra. */
    static async status(alvoId: string) {
        const u = await prisma.usuario.findUnique({
            where: { id: alvoId },
            select: { id: true, banned: true, banned_by: true, banned_at: true, banned_motivo: true },
        });
        if (!u) throw new NotFoundError('Usuário');
        const eventos = await prisma.adminActionLog.findMany({
            where: { target_type: 'usuario', target_id: alvoId, action: { in: ['suspender_usuario', 'reativar_usuario'] } },
            orderBy: { created_at: 'asc' },
            select: { id: true, action: true, reason: true, admin_id: true, created_at: true },
        });
        const profiles = await fetchUserProfiles([...new Set([...(u.banned_by ? [u.banned_by] : []), ...eventos.map((e) => e.admin_id)])]);
        return {
            usuario_id: u.id,
            suspenso: u.banned,
            suspenso_em: u.banned_at,
            suspenso_motivo: u.banned_motivo,
            suspenso_por: u.banned_by ? profiles.get(u.banned_by) ?? null : null,
            historico: eventos.map((e) => ({
                id: e.id,
                acao: e.action === 'suspender_usuario' ? 'suspensa' : 'reativada',
                motivo: e.reason,
                por: profiles.get(e.admin_id) ?? null,
                em: e.created_at,
            })),
        };
    }

    /**
     * Ids de vendedores fora da vitrine: suspensos e quem pediu a exclusão da
     * conta (carência de 30 dias, D57 — os anúncios somem na hora do pedido).
     */
    static async bannedSellerIds(): Promise<string[]> {
        const rows = await prisma.usuario.findMany({
            where: { OR: [{ banned: true }, { exclusao_solicitada_em: { not: null } }] },
            select: { id: true },
        });
        return rows.map((r) => r.id);
    }

    /** Lista de suspensos (aba Usuários da moderação, modo histórico). */
    static async listSuspensos() {
        const rows = await prisma.usuario.findMany({
            where: { banned: true },
            orderBy: { banned_at: 'desc' },
            select: { id: true, banned_by: true, banned_at: true, banned_motivo: true },
        });
        const profiles = await fetchUserProfiles([...new Set(rows.flatMap((r) => [r.id, ...(r.banned_by ? [r.banned_by] : [])]))]);
        return rows.map((r) => ({
            usuario: profiles.get(r.id) ?? { id: r.id },
            suspenso_em: r.banned_at,
            suspenso_motivo: r.banned_motivo,
            suspenso_por: r.banned_by ? profiles.get(r.banned_by) ?? null : null,
        }));
    }
}
