"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getSouVendedora = exports.setCupomAtivo = exports.listCuponsAfiliacao = exports.aplicarCupomAssinatura = exports.getPainelAfiliacao = exports.aceitarAfiliacao = exports.getAfiliacao = void 0;
const errorHandler_1 = require("../middleware/errorHandler");
const afiliacaoService_1 = require("../services/marketplace/afiliacaoService");
const assinaturaService_1 = require("../services/marketplace/assinaturaService");
require("../middleware/sessionAuth");
const requireAuth = (req, res) => {
    if (!req.user) {
        res.status(401).json({ error: 'Usuário não autenticado' });
        return null;
    }
    return String(req.user.id);
};
/** "Vender a Feirinha" (2026-10-23): contrato, aceite e o link de quem vende, no grupo da plataforma. */
const getAfiliacao = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await afiliacaoService_1.AfiliacaoService.status(userId, req.params.grupoId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getAfiliacao = getAfiliacao;
const aceitarAfiliacao = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const ua = req.headers['user-agent'];
        res.json(await afiliacaoService_1.AfiliacaoService.aceitar(userId, req.params.grupoId, { ip: req.ip ?? null, userAgent: typeof ua === 'string' ? ua : null }));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.aceitarAfiliacao = aceitarAfiliacao;
/** GET /auth/afiliacao/painel (D71) — a aba "Indicações": contrato, cupom, preços, clientes e vendas. */
const getPainelAfiliacao = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const painel = await afiliacaoService_1.AfiliacaoService.painel(userId);
        const precos = Object.entries(assinaturaService_1.PLANOS).map(([plano, p]) => ({ plano, rotulo: p.rotulo, tabela_centavos: p.valor_centavos, cupom_centavos: p.valor_cupom_centavos }));
        res.json({ ...painel, precos });
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getPainelAfiliacao = getPainelAfiliacao;
/** POST /auth/assinatura/cupom { codigo, grupo_id? } (D71) — "tenho um cupom". */
const aplicarCupomAssinatura = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const b = req.body ?? {};
        const grupoId = typeof b.grupo_id === 'string' && b.grupo_id.trim() ? b.grupo_id.trim() : null;
        res.json(await afiliacaoService_1.AfiliacaoService.aplicarCupom({ usuarioId: grupoId ? null : userId, grupoId, codigo: b.codigo, atorId: userId }));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.aplicarCupomAssinatura = aplicarCupomAssinatura;
/** GET /auth/afiliacao/cupons (D71) — operação: os cupons das vendedoras. */
const listCuponsAfiliacao = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await afiliacaoService_1.AfiliacaoService.listarCupons(userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listCuponsAfiliacao = listCuponsAfiliacao;
/** PUT /auth/afiliacao/cupons/:cupomId/ativo { ativo } (D71) — liga/desliga; quem já usou mantém o desconto. */
const setCupomAtivo = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await afiliacaoService_1.AfiliacaoService.definirCupomAtivo(userId, req.params.cupomId, req.body?.ativo === true));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.setCupomAtivo = setCupomAtivo;
/** GET /auth/afiliacao/vendedora (D71) — barato: mostra ou não a aba "Indicações". */
const getSouVendedora = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json({ vendedora: await afiliacaoService_1.AfiliacaoService.ehVendedora(userId) });
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getSouVendedora = getSouVendedora;
//# sourceMappingURL=afiliacao.controllers.js.map