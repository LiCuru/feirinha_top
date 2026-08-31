import { prisma } from '../../prismaClient';
import { NotFoundError, ForbiddenError } from '../../middleware/errorHandler';
import { fetchUserProfiles } from './marketplaceUtils';
import { RealtimeBus } from './realtimeBus';
import { PushService } from '../infra/pushService';

/**
 * Tipos que além do sino ganham WEB PUSH, e a rota que o toque abre.
 * O critério: notificação que pede AÇÃO com o app fechado.
 *  - comprovante_recebido → o vendedor confere o extrato e dá a baixa
 *    (deep-link direto no pedido em Vendas feitas);
 *  - pedido_pago → o comprador sai da ansiedade do "meu dinheiro sumiu?"
 *    (deep-link no pedido em Compras feitas);
 *  - baixa_lembrete → resumo matinal do que segue aguardando confirmação.
 */
// Mudanças de status do pedido (lado do comprador): toda etapa vira push e
// abre Compras feitas com o pedido expandido + um modal explicando o que
// aconteceu (`&evento=<tipo>` é lido pelo deep-link do Mercado).
const compraEvento = (tipo: string) => (id: string | null) =>
    (id ? `/mercado?compra=${id}&evento=${tipo}` : '/mercado?aba=compras');
const PUSH_URLS: Record<string, (refId: string | null) => string> = {
    comprovante_recebido: (id) => (id ? `/mercado?venda=${id}` : '/mercado?aba=vendas'),
    comprovante_recusado: (id) => (id ? `/mercado?compra=${id}` : '/mercado?aba=compras'),
    // Vendedor: o Pix caiu (webhook ou baixa manual) — abre a venda.
    pagamento_recebido: (id) => (id ? `/mercado?venda=${id}` : '/mercado?aba=vendas'),
    pedido_pago: compraEvento('pedido_pago'),
    pedido_separado: compraEvento('pedido_separado'),
    pedido_conferido: compraEvento('pedido_conferido'),
    pedido_entregue: compraEvento('pedido_entregue'),
    pedido_revertido: compraEvento('pedido_revertido'),
    pedido_cancelado: compraEvento('pedido_cancelado'),
    pedido_reembolsado: compraEvento('pedido_reembolsado'),
    reembolso_comprovante: compraEvento('reembolso_comprovante'),
    // Vendedor: o comprador confirmou o reembolso — fecha o ciclo em Vendas.
    reembolso_confirmado: (id) => (id ? `/mercado?venda=${id}` : '/mercado?aba=vendas'),
    // Vendedor: o comprador contestou ("não recebi") — abre a venda.
    reembolso_contestado: (id) => (id ? `/mercado?venda=${id}` : '/mercado?aba=vendas'),
    baixa_lembrete: () => '/mercado?aba=vendas',
    // Rateio grupo→produtor: repasses agora têm aba própria (/repasses). O
    // produtor confirma/recusa em "Meus repasses"; o admin gerencia em
    // "Repasses do grupo" e é avisado da confirmação ou da recusa.
    repasse_pago: () => '/repasses',
    // Comprovante do repasse anexado depois do pagamento (ou reenviado após
    // recusa) — o produtor confere e confirma em Meus repasses.
    repasse_comprovante: () => '/repasses',
    repasse_confirmado: () => '/repasses',
    repasse_comprovante_rejeitado: () => '/repasses',
    // Chat: toda mensagem recebida vira push (quem vende não fica com o site
    // aberto). O link abre a conversa direto — `conversaId` cobre chats de
    // pedido e diretos.
    nova_mensagem: (id) => (id ? `/mercado?conversaId=${id}` : '/mercado'),
};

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
        const row = await prisma.notificacao.create({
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
            select,
        });
        // 11c: push to whichever SSE streams of this user happen to be connected
        // to this Node instance. Best-effort — bus errors must not break the flow.
        try {
            RealtimeBus.emit(input.usuarioId, 'notificacao', {
                id: row.id,
                tipo: row.tipo,
                titulo: row.titulo,
                corpo: row.corpo,
                ref_tipo: row.ref_tipo,
                ref_id: row.ref_id,
                dados: row.dados ?? null,
                lida: row.lida,
                created_at: row.created_at,
            });
        } catch (e) {
            console.error('RealtimeBus emit (notificacao) falhou:', e);
        }
        // Web push nos tipos que pedem ação fora do app (o vendedor está na
        // roça, não com o site aberto). Whitelist de propósito: o sino recebe
        // tudo, o bolso só o que muda o dia. Best-effort, como o bus acima.
        const pushUrl = PUSH_URLS[input.tipo]?.(input.refId ?? null);
        if (pushUrl !== undefined) {
            PushService.sendToUser(input.usuarioId, {
                titulo: input.titulo,
                corpo: input.corpo ?? null,
                url: pushUrl,
                tipo: input.tipo,
            }).catch((e) => console.error('PushService (notificacao) falhou:', e));
        }
        return { id: row.id };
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
