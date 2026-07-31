"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PlataformaComissaoService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const marketplaceUtils_1 = require("./marketplaceUtils");
/**
 * Comissão da PLATAFORMA — o % que a feirinha retém de cada venda, definido
 * pelo admin financeiro (rotas gated por requireGrant('financeiro',
 * 'gerenciar')) numa tela própria em vez de env var.
 *
 * Append-only como grupo_commission: a última linha vale. A env
 * MARKETPLACE_COMMISSION_PCT continua como fallback enquanto a tabela está
 * vazia (dev/testes sobem sem seed). A divisão de cada pagamento é congelada
 * em pagamento_pix.splits na compra — mudar o % nunca reescreve vendas.
 */
class PlataformaComissaoService {
    /** % vigente: última linha da tabela, ou a env como fallback. */
    static async currentPercent() {
        const row = await prismaClient_1.prisma.plataformaComissao.findFirst({
            orderBy: { created_at: 'desc' },
            select: { commission_percent: true },
        });
        if (row)
            return Math.min(Math.max(Number(row.commission_percent), 0), 100);
        const env = Number(process.env.MARKETPLACE_COMMISSION_PCT ?? 0) || 0;
        return Math.min(Math.max(env, 0), 100);
    }
    static async get() {
        const rows = await prismaClient_1.prisma.plataformaComissao.findMany({
            orderBy: { created_at: 'desc' },
            take: 20,
            select: { commission_percent: true, created_at: true, created_by: true },
        });
        const perfis = await (0, marketplaceUtils_1.fetchUserProfiles)(rows.map((r) => r.created_by));
        return {
            percentual_plataforma: await this.currentPercent(),
            fonte: rows.length > 0 ? 'tabela' : 'env',
            historico: rows.map((r) => ({
                percentual_plataforma: Number(r.commission_percent),
                alterado_em: r.created_at,
                alterado_por: perfis.get(r.created_by) ?? null,
            })),
        };
    }
    /** Grava um novo % (grant financeiro/gerenciar já validado na rota). */
    static async set(adminId, percentual) {
        const pct = Number(percentual);
        if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
            throw new errorHandler_1.ValidationError('Percentual da plataforma deve estar entre 0 e 100');
        }
        const rounded = Math.round(pct * 100) / 100;
        await prismaClient_1.prisma.plataformaComissao.create({
            data: { commission_percent: rounded, created_by: adminId },
        });
        return this.get();
    }
}
exports.PlataformaComissaoService = PlataformaComissaoService;
//# sourceMappingURL=plataformaComissaoService.js.map