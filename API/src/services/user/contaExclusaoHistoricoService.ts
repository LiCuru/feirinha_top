import { Prisma } from '@prisma/client';
import { prisma } from '../../prismaClient';
import { fetchUserProfiles } from '../marketplace/marketplaceUtils';

/**
 * Trilha append-only do ciclo de exclusão e recuperação de uma conta (D57).
 * Quem pediu o apagamento, quem cancelou, quando a varredura executou, que
 * retrato fiscal ficou retido, quem na moderação vinculou a conta nova ao
 * histórico e quando a retenção fiscal foi purgada. Tabela própria, fora da
 * poda de logs de segurança: acompanha os dados fiscais (6 anos).
 */
export type EventoExclusao =
    | 'exclusao_solicitada' | 'exclusao_cancelada' | 'exclusao_executada'
    | 'fiscal_retido' | 'conta_anterior_vinculada' | 'historico_recuperado_por'
    | 'fiscal_purgado';

export const ROTULO_EVENTO: Record<EventoExclusao, string> = {
    exclusao_solicitada: 'Pedido de apagamento',
    exclusao_cancelada: 'Pedido cancelado (conta mantida)',
    exclusao_executada: 'Conta apagada (fim da carência)',
    fiscal_retido: 'Retrato fiscal retido (6 anos)',
    conta_anterior_vinculada: 'Histórico da conta anterior vinculado',
    historico_recuperado_por: 'Histórico recuperado por uma conta nova',
    fiscal_purgado: 'Retenção fiscal purgada (6 anos completos)',
};

export class ContaExclusaoHistoricoService {
    static async registrar(e: {
        usuarioId: string;
        evento: EventoExclusao;
        atorId?: string | null;
        contaRelacionadaId?: string | null;
        ip?: string | null;
        detalhe?: string | null;
        metadata?: Prisma.InputJsonValue;
    }) {
        try {
            await prisma.contaExclusaoHistorico.create({
                data: {
                    usuario_id: e.usuarioId,
                    evento: e.evento,
                    ator_id: e.atorId ?? null,
                    conta_relacionada_id: e.contaRelacionadaId ?? null,
                    ip: e.ip?.slice(0, 45) ?? null,
                    detalhe: e.detalhe ?? null,
                    metadata: e.metadata ?? undefined,
                },
            });
        } catch (err) {
            // Auditoria não pode derrubar a operação que ela descreve.
            console.error('[ContaExclusaoHistorico] falha ao registrar', e.evento, (err as any)?.message);
        }
    }

    /** Tudo que aconteceu com esta conta, como alvo ou como "outra ponta" de um vínculo. */
    static async listar(usuarioId: string) {
        const rows = await prisma.contaExclusaoHistorico.findMany({
            where: { OR: [{ usuario_id: usuarioId }, { conta_relacionada_id: usuarioId }] },
            orderBy: { criado_em: 'asc' },
        });
        const ids = new Set<string>();
        for (const r of rows) { if (r.ator_id) ids.add(r.ator_id); if (r.conta_relacionada_id) ids.add(r.conta_relacionada_id); ids.add(r.usuario_id); }
        const perfis = await fetchUserProfiles([...ids]);
        return rows.map((r) => ({
            id: r.id,
            evento: r.evento as EventoExclusao,
            rotulo: ROTULO_EVENTO[r.evento as EventoExclusao] ?? r.evento,
            em: r.criado_em,
            usuario: perfis.get(r.usuario_id) ?? { id: r.usuario_id },
            ator: r.ator_id ? (perfis.get(r.ator_id) ?? { id: r.ator_id }) : null,
            conta_relacionada: r.conta_relacionada_id ? (perfis.get(r.conta_relacionada_id) ?? { id: r.conta_relacionada_id }) : null,
            ip: r.ip,
            detalhe: r.detalhe,
            metadata: r.metadata,
        }));
    }
}
