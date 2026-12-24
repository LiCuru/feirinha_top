import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError } from '../../middleware/errorHandler';
import { AdminActionLogService } from '../security/adminActionLogService';
import { NotificacaoService } from './notificacaoService';
import { fetchUserProfiles } from './marketplaceUtils';
import { recusarSeAlvoForOperador } from '../security/protecaoDeOperador';

/**
 * D56 — quarentena de COMPRA: a conta continua entrando e vendendo, mas não
 * fecha pedido novo. É o freio reversível que pode ser automático (dois ou
 * mais vendedores distintos recusaram comprovantes da pessoa em 30 dias —
 * o padrão do comprovante reciclado/falso) ou manual pela moderação. O
 * banimento, que é global e pesado, continua passando por gente.
 *
 * Só a FLAG mora aqui. Cancelar os pedidos presos e disparar a quarentena
 * automática é do CompraService (que já tem o cancelamento e o estoque).
 */
export class CompraQuarentenaService {
    static async estaEmQuarentena(userId: string): Promise<boolean> {
        const u = await prisma.usuario.findUnique({ where: { id: userId }, select: { compra_bloqueada_em: true } });
        return !!u?.compra_bloqueada_em;
    }

    /** Marca a quarentena. `por` NULL = sistema. Idempotente. */
    static async colocar(userId: string, motivo: string, por: string | null, ip?: string | null): Promise<boolean> {
        const m = (motivo ?? '').trim();
        if (!m) throw new ValidationError('Motivo da quarentena é obrigatório');
        // Só a quarentena MANUAL tem autor; a automática (por = null) vale para qualquer conta.
        if (por) await recusarSeAlvoForOperador(userId, por, 'pôr em quarentena');
        const u = await prisma.usuario.findUnique({ where: { id: userId }, select: { id: true, compra_bloqueada_em: true, deleted: true } });
        if (!u || u.deleted) throw new NotFoundError('Usuário');
        if (u.compra_bloqueada_em) return false;
        await prisma.usuario.update({
            where: { id: userId },
            data: { compra_bloqueada_em: new Date(), compra_bloqueada_por: por, compra_bloqueada_motivo: m },
        });
        if (por) {
            await AdminActionLogService.record({ adminId: por, action: 'quarentena_compra', targetType: 'usuario', targetId: userId, reason: m, ipAddress: ip ?? null });
        }
        // Tom: o que aconteceu e o que fazer — com direito a resposta. Nunca "golpe".
        await NotificacaoService.emit({
            usuarioId: userId, tipo: 'compra_quarentena', titulo: 'Suas compras foram suspensas temporariamente',
            corpo: `${m} Enquanto a moderação analisa, você não consegue fechar pedidos novos. Se achar que houve engano, responda pelo canal de atendimento.`,
            refTipo: 'usuario', refId: userId, createdBy: por,
        });
        return true;
    }

    /** Libera a quarentena (moderação). */
    static async liberar(userId: string, moderadorId: string, motivo: string, ip?: string | null) {
        const m = (motivo ?? '').trim();
        if (!m) throw new ValidationError('Motivo da liberação é obrigatório');
        const u = await prisma.usuario.findUnique({ where: { id: userId }, select: { id: true, compra_bloqueada_em: true } });
        if (!u) throw new NotFoundError('Usuário');
        if (!u.compra_bloqueada_em) throw new ValidationError('Esta conta não está em quarentena de compra');
        await prisma.usuario.update({
            where: { id: userId },
            data: { compra_bloqueada_em: null, compra_bloqueada_por: null, compra_bloqueada_motivo: null },
        });
        await AdminActionLogService.record({ adminId: moderadorId, action: 'liberar_quarentena_compra', targetType: 'usuario', targetId: userId, reason: m, ipAddress: ip ?? null });
        await NotificacaoService.emit({
            usuarioId: userId, tipo: 'compra_quarentena_liberada', titulo: 'Suas compras foram liberadas',
            corpo: m, refTipo: 'usuario', refId: userId, createdBy: moderadorId,
        });
        return { ok: true };
    }

    /** Contas em quarentena (aba Usuários da moderação). */
    static async listar() {
        const rows = await prisma.usuario.findMany({
            where: { compra_bloqueada_em: { not: null } },
            orderBy: { compra_bloqueada_em: 'desc' },
            select: { id: true, compra_bloqueada_em: true, compra_bloqueada_por: true, compra_bloqueada_motivo: true },
        });
        const perfis = await fetchUserProfiles([...new Set(rows.flatMap((r) => [r.id, ...(r.compra_bloqueada_por ? [r.compra_bloqueada_por] : [])]))]);
        return rows.map((r) => ({
            usuario: perfis.get(r.id) ?? { id: r.id },
            em: r.compra_bloqueada_em,
            motivo: r.compra_bloqueada_motivo,
            por: r.compra_bloqueada_por ? perfis.get(r.compra_bloqueada_por) ?? null : null,
        }));
    }

    /** Ids em quarentena — para flags em listas (painel de segurança, fila da moderação). */
    static async idsEmQuarentena(ids: string[]): Promise<Set<string>> {
        if (!ids.length) return new Set();
        const rows = await prisma.usuario.findMany({ where: { id: { in: ids }, compra_bloqueada_em: { not: null } }, select: { id: true } });
        return new Set(rows.map((r) => r.id));
    }
}
