"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PlataformaComissaoService = void 0;
/**
 * Comissão da PLATAFORMA — decisão D40 (2026-08-23): a feirinha NÃO retém
 * comissão por venda. Até D78 (2026-11-01) a receita era a mensalidade de
 * quem vende; desde então o serviço é gratuito, custeado por doação. O split de
 * cada compra continua existindo por causa do quinhão do GRUPO
 * (grupo_commission); a parte da plataforma é 0.
 *
 * A env MARKETPLACE_COMMISSION_PCT sobrevive só como botão de dev/teste para
 * exercitar a matemática do split — em produção fica ausente/0. A tabela
 * `plataforma_comissao` ficou como histórico do que já valeu; ninguém mais
 * escreve nela (as rotas GET/PUT /auth/financeiro/comissao foram removidas).
 * Vendas antigas mantêm a divisão congelada em pagamento_pix.splits.
 */
class PlataformaComissaoService {
    /** % vigente da plataforma: 0, salvo a env de dev/teste. */
    static async currentPercent() {
        const env = Number(process.env.MARKETPLACE_COMMISSION_PCT ?? 0) || 0;
        return Math.min(Math.max(env, 0), 100);
    }
}
exports.PlataformaComissaoService = PlataformaComissaoService;
//# sourceMappingURL=plataformaComissaoService.js.map