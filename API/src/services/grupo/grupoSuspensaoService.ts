import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError } from '../../middleware/errorHandler';
import { AdminActionLogService } from '../security/adminActionLogService';
import { NotificacaoService } from '../marketplace/notificacaoService';
import { fetchUserProfiles } from '../marketplace/marketplaceUtils';

/**
 * Suspensão de GRUPO pela moderação (D103, 2026-11-26).
 *
 * Revogar a autorização de venda só impede anúncio novo: os anúncios antigos
 * continuam na vitrine e os pedidos continuam entrando. Suspender tira o
 * grupo do ar, como a suspensão de pessoa (UsuarioSuspensaoService):
 *   - a página pública e os anúncios do grupo somem (vitrine, link direto,
 *     prévia de link);
 *   - ninguém faz pedido novo nem publica anúncio pelo grupo;
 *   - as vendas em aberto do grupo são canceladas (sem pagamento confirmado)
 *     ou avisadas (pagamento confirmado).
 *
 * O que NÃO muda: as contas das integrantes (cada uma continua entrando,
 * comprando e vendendo em nome próprio) e o acesso delas ao caixa e à
 * prestação de contas do grupo — quem foi lesada dentro do grupo precisa
 * desses registros.
 *
 * Cada ida e volta fica em `admin_action_log`, com o motivo.
 */
const MOTIVO_MAX = 2000;

export class GrupoSuspensaoService {
    static async suspender(grupoId: string, moderadorId: string, motivo: string, ip?: string | null) {
        const trimmed = (motivo ?? '').trim();
        if (!trimmed) throw new ValidationError('Motivo da suspensão é obrigatório');
        if (trimmed.length > MOTIVO_MAX) throw new ValidationError(`Motivo muito longo (máximo ${MOTIVO_MAX} caracteres)`);
        const g = await prisma.grupo.findUnique({ where: { id: grupoId }, select: { id: true, suspenso_em: true, created_by: true } });
        if (!g) throw new NotFoundError('Grupo');
        if (g.suspenso_em) throw new ValidationError('Grupo já está suspenso');
        await prisma.grupo.update({
            where: { id: grupoId },
            data: { suspenso_em: new Date(), suspenso_por: moderadorId, suspenso_motivo: trimmed },
        });
        await AdminActionLogService.record({
            adminId: moderadorId, action: 'suspender_grupo', targetType: 'grupo', targetId: grupoId,
            reason: trimmed, ipAddress: ip ?? null,
        });
        // Vendas em aberto do grupo: mesma regra da suspensão de pessoa.
        // Require tardio: compraService importa este serviço.
        let vendas = { cancelados: 0, avisados: 0 };
        try {
            const { CompraService } = require('../marketplace/compraService') as typeof import('../marketplace/compraService');
            vendas = await CompraService.encerrarVendasDoGrupoSuspenso(grupoId, moderadorId);
        } catch (e) {
            console.error(`[GrupoSuspensaoService] falha ao encerrar as vendas do grupo ${grupoId}`, e);
        }
        for (const usuarioId of await this.responsaveis(grupoId, g.created_by)) {
            await NotificacaoService.emit({
                usuarioId, tipo: 'grupo_suspenso', titulo: 'O grupo foi suspenso pela moderação',
                corpo: trimmed, refTipo: 'grupo', refId: grupoId, grupoId, createdBy: moderadorId,
            });
        }
        return { ...(await this.status(grupoId)), pedidos_cancelados: vendas.cancelados, pedidos_avisados: vendas.avisados };
    }

    /** Volta o grupo ao ar. Não desfaz os cancelamentos feitos na suspensão. */
    static async reativar(grupoId: string, moderadorId: string, motivo: string, ip?: string | null) {
        const trimmed = (motivo ?? '').trim();
        if (!trimmed) throw new ValidationError('Motivo da reativação é obrigatório');
        if (trimmed.length > MOTIVO_MAX) throw new ValidationError(`Motivo muito longo (máximo ${MOTIVO_MAX} caracteres)`);
        const g = await prisma.grupo.findUnique({ where: { id: grupoId }, select: { id: true, suspenso_em: true, created_by: true } });
        if (!g) throw new NotFoundError('Grupo');
        if (!g.suspenso_em) throw new ValidationError('Grupo não está suspenso');
        await prisma.grupo.update({
            where: { id: grupoId },
            data: { suspenso_em: null, suspenso_por: null, suspenso_motivo: null },
        });
        await AdminActionLogService.record({
            adminId: moderadorId, action: 'reativar_grupo', targetType: 'grupo', targetId: grupoId,
            reason: trimmed, ipAddress: ip ?? null,
        });
        for (const usuarioId of await this.responsaveis(grupoId, g.created_by)) {
            await NotificacaoService.emit({
                usuarioId, tipo: 'grupo_reativado', titulo: 'O grupo voltou ao ar',
                corpo: `A suspensão foi revertida pela moderação: ${trimmed}`, refTipo: 'grupo', refId: grupoId, grupoId, createdBy: moderadorId,
            });
        }
        return this.status(grupoId);
    }

    /**
     * Quem recebe o aviso: quem criou o grupo e quem pediu a autorização de
     * venda (as pessoas que respondem por ele perante a moderação).
     */
    private static async responsaveis(grupoId: string, criador: string | null): Promise<string[]> {
        const aut = await prisma.grupoVendedorAutorizacao.findFirst({
            where: { grupo_id: grupoId },
            orderBy: { submitted_at: 'desc' },
            select: { requested_by: true },
        });
        return [...new Set([criador, aut?.requested_by ?? null].filter((x): x is string => !!x))];
    }

    static async estaSuspenso(grupoId: string | null | undefined): Promise<boolean> {
        if (!grupoId) return false;
        const g = await prisma.grupo.findUnique({ where: { id: grupoId }, select: { suspenso_em: true } });
        return g?.suspenso_em != null;
    }

    /** Ids dos grupos fora do ar (filtro da vitrine). */
    static async idsSuspensos(): Promise<string[]> {
        const rows = await prisma.grupo.findMany({ where: { suspenso_em: { not: null } }, select: { id: true } });
        return rows.map((r) => r.id);
    }

    /** Estado atual + trilha — o card da moderação mostra. */
    static async status(grupoId: string) {
        return (await this.statusDeVarios([grupoId])).get(grupoId) ?? (() => { throw new NotFoundError('Grupo'); })();
    }

    static async statusDeVarios(grupoIds: string[]) {
        const ids = [...new Set(grupoIds.filter(Boolean))];
        const out = new Map<string, {
            grupo_id: string; suspenso: boolean; suspenso_em: Date | null; suspenso_motivo: string | null;
            suspenso_por: unknown; anuncios_ativos: number; vendas_em_aberto: number;
            historico: { id: string; acao: 'suspenso' | 'reativado'; motivo: string | null; por: unknown; em: Date }[];
        }>();
        if (!ids.length) return out;
        const [grupos, eventos, anuncios, vendas] = await Promise.all([
            prisma.grupo.findMany({ where: { id: { in: ids } }, select: { id: true, suspenso_em: true, suspenso_por: true, suspenso_motivo: true } }),
            prisma.adminActionLog.findMany({
                where: { target_type: 'grupo', target_id: { in: ids }, action: { in: ['suspender_grupo', 'reativar_grupo'] } },
                orderBy: { created_at: 'asc' },
                select: { id: true, action: true, reason: true, admin_id: true, target_id: true, created_at: true },
            }),
            prisma.produtoVenda.groupBy({ by: ['grupo_vendedor_id'], where: { grupo_vendedor_id: { in: ids }, ativo: true, excluido_em: null }, _count: { _all: true } }),
            prisma.compra.groupBy({ by: ['grupo_vendedor_id'], where: { grupo_vendedor_id: { in: ids }, status: { notIn: ['entregue', 'cancelado', 'reembolsado'] } }, _count: { _all: true } }),
        ]);
        const profiles = await fetchUserProfiles([...new Set([...grupos.map((g) => g.suspenso_por), ...eventos.map((e) => e.admin_id)].filter((x): x is string => !!x))]);
        for (const g of grupos) {
            out.set(g.id, {
                grupo_id: g.id,
                suspenso: g.suspenso_em != null,
                suspenso_em: g.suspenso_em,
                suspenso_motivo: g.suspenso_motivo,
                suspenso_por: g.suspenso_por ? profiles.get(g.suspenso_por) ?? null : null,
                anuncios_ativos: anuncios.find((a) => a.grupo_vendedor_id === g.id)?._count._all ?? 0,
                vendas_em_aberto: vendas.find((v) => v.grupo_vendedor_id === g.id)?._count._all ?? 0,
                historico: eventos.filter((e) => e.target_id === g.id).map((e) => ({
                    id: e.id,
                    acao: e.action === 'suspender_grupo' ? 'suspenso' as const : 'reativado' as const,
                    motivo: e.reason,
                    por: profiles.get(e.admin_id) ?? null,
                    em: e.created_at,
                })),
            });
        }
        return out;
    }

    /** Anexa `suspensao` a cada linha da fila de grupos da moderação. */
    static async anexarAFila<T>(itens: T[], idDe: (item: T) => string | null | undefined): Promise<(T & { suspensao: unknown })[]> {
        const st = await this.statusDeVarios(itens.map((i) => idDe(i)).filter((x): x is string => !!x));
        return itens.map((i) => ({ ...i, suspensao: st.get(idDe(i) ?? '') ?? null }));
    }
}
