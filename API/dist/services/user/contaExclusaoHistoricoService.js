"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ContaExclusaoHistoricoService = exports.ROTULO_EVENTO = void 0;
const prismaClient_1 = require("../../prismaClient");
const marketplaceUtils_1 = require("../marketplace/marketplaceUtils");
exports.ROTULO_EVENTO = {
    exclusao_solicitada: 'Pedido de apagamento',
    exclusao_cancelada: 'Pedido cancelado (conta mantida)',
    exclusao_executada: 'Conta apagada (fim da carência)',
    fiscal_retido: 'Retrato fiscal retido (6 anos)',
    conta_anterior_vinculada: 'Histórico da conta anterior vinculado',
    historico_recuperado_por: 'Histórico recuperado por uma conta nova',
    fiscal_purgado: 'Retenção fiscal purgada (6 anos completos)',
};
class ContaExclusaoHistoricoService {
    static async registrar(e) {
        try {
            await prismaClient_1.prisma.contaExclusaoHistorico.create({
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
        }
        catch (err) {
            // Auditoria não pode derrubar a operação que ela descreve.
            console.error('[ContaExclusaoHistorico] falha ao registrar', e.evento, err?.message);
        }
    }
    /** Tudo que aconteceu com esta conta, como alvo ou como "outra ponta" de um vínculo. */
    static async listar(usuarioId) {
        const rows = await prismaClient_1.prisma.contaExclusaoHistorico.findMany({
            where: { OR: [{ usuario_id: usuarioId }, { conta_relacionada_id: usuarioId }] },
            orderBy: { criado_em: 'asc' },
        });
        const ids = new Set();
        for (const r of rows) {
            if (r.ator_id)
                ids.add(r.ator_id);
            if (r.conta_relacionada_id)
                ids.add(r.conta_relacionada_id);
            ids.add(r.usuario_id);
        }
        const perfis = await (0, marketplaceUtils_1.fetchUserProfiles)([...ids]);
        return rows.map((r) => ({
            id: r.id,
            evento: r.evento,
            rotulo: exports.ROTULO_EVENTO[r.evento] ?? r.evento,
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
exports.ContaExclusaoHistoricoService = ContaExclusaoHistoricoService;
//# sourceMappingURL=contaExclusaoHistoricoService.js.map