"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.recusarComprovanteAssinatura = exports.confirmarComprovanteAssinatura = exports.listComprovantesAssinatura = exports.baixarComprovanteAssinaturaFinanceiro = exports.baixarComprovanteAssinatura = exports.listMeusComprovantesAssinatura = exports.enviarComprovanteAssinatura = exports.cancelarCobrancaAssinatura = exports.situacaoCobrancaAssinatura = exports.listCobrancasAssinatura = exports.criarCobrancaAssinatura = exports.registrarAssinatura = exports.getAssinaturaHistorico = exports.listAssinaturas = exports.getMinhaAssinatura = void 0;
const assinaturaService_1 = require("../services/marketplace/assinaturaService");
const assinaturaCobrancaService_1 = require("../services/marketplace/assinaturaCobrancaService");
const imageService_1 = require("../services/content/imageService");
const grupoService_1 = require("../services/grupo/grupoService");
const adminActionLogService_1 = require("../services/security/adminActionLogService");
const errorHandler_1 = require("../middleware/errorHandler");
const getClientIP_1 = require("../utils/getClientIP");
function requireAuth(req, res) {
    const id = req.user?.id;
    if (!id) {
        res.status(401).json({ error: 'Não autenticado' });
        return null;
    }
    return id;
}
/** GET /auth/assinatura/minha — a pessoa + os grupos que ela gerencia. */
const getMinhaAssinatura = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const pessoa = await assinaturaService_1.AssinaturaService.resumoPessoa(userId);
        const grupos = (await grupoService_1.GrupoService.listMine(userId)).filter((g) => g.perfil_gerenciar);
        res.json({ pessoa, grupos: grupos.map((g) => ({ id: g.id, nome: g.nome, username_slug: g.username_slug, assinatura: g.assinatura })) });
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getMinhaAssinatura = getMinhaAssinatura;
/** GET /auth/financeiro/assinaturas?situacao= — lista do operador. */
const listAssinaturas = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const s = typeof req.query.situacao === 'string' ? req.query.situacao : null;
        res.json(await assinaturaService_1.AssinaturaService.listar({ situacao: s }));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listAssinaturas = listAssinaturas;
/** GET /auth/financeiro/assinaturas/historico?usuario_id=|grupo_id= */
const getAssinaturaHistorico = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const usuarioId = typeof req.query.usuario_id === 'string' ? req.query.usuario_id : null;
        const grupoId = typeof req.query.grupo_id === 'string' ? req.query.grupo_id : null;
        res.json(await assinaturaService_1.AssinaturaService.historico({ usuarioId, grupoId }));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getAssinaturaHistorico = getAssinaturaHistorico;
/** POST /auth/financeiro/assinaturas — registra pagamento ou cortesia. */
const registrarAssinatura = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const b = req.body ?? {};
        const row = await assinaturaService_1.AssinaturaService.registrar({
            alvo: { usuarioId: b.usuario_id ?? null, grupoId: b.grupo_id ?? null },
            plano: b.plano, tipo: b.tipo, meses: Number(b.meses),
            valorCentavos: b.valor_centavos ?? null, pixE2e: b.pix_e2e ?? null, motivo: b.motivo ?? null, atorId: userId,
        });
        await adminActionLogService_1.AdminActionLogService.record({
            adminId: userId, action: 'assinatura_registrar', targetType: b.grupo_id ? 'grupo' : 'usuario', targetId: b.grupo_id ?? b.usuario_id,
            reason: b.motivo ?? null, metadata: { plano: b.plano, tipo: b.tipo, meses: b.meses, valor_centavos: row.valor_centavos, valido_ate: row.valido_ate }, ipAddress: (0, getClientIP_1.getClientIP)(req) ?? null,
        });
        res.status(201).json(row);
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.registrarAssinatura = registrarAssinatura;
// ── Cobrança Pix da mensalidade (2026-10-22) ─────────────────────────────────
// O mesmo caminho do pagamento de um pedido, com a plataforma como favorecida:
// a cob nasce no banco da plataforma, o banco confirma, a assinatura nasce.
function alvoDe(req, userId, origem) {
    const fonte = origem === 'body' ? (req.body ?? {}) : req.query;
    const grupoId = typeof fonte.grupo_id === 'string' && fonte.grupo_id.trim() ? fonte.grupo_id.trim() : null;
    return grupoId ? { grupoId } : { usuarioId: userId };
}
/** POST /auth/assinatura/cobranca { grupo_id?, meses, plano? } — pede o QR dinâmico. */
const criarCobrancaAssinatura = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const b = req.body ?? {};
        const row = await assinaturaCobrancaService_1.AssinaturaCobrancaService.criar({
            alvo: alvoDe(req, userId, 'body'), atorId: userId, meses: Number(b.meses ?? 1),
            plano: typeof b.plano === 'string' && b.plano ? b.plano : null,
        });
        res.status(201).json(row);
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.criarCobrancaAssinatura = criarCobrancaAssinatura;
/** GET /auth/assinatura/cobrancas?grupo_id= — a aberta e o histórico (quem paga vê as suas). */
const listCobrancasAssinatura = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await assinaturaCobrancaService_1.AssinaturaCobrancaService.listar(alvoDe(req, userId, 'query'), userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listCobrancasAssinatura = listCobrancasAssinatura;
/** GET /auth/assinatura/cobrancas/:id/situacao — "já caiu?" (confere no banco sob demanda). */
const situacaoCobrancaAssinatura = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await assinaturaCobrancaService_1.AssinaturaCobrancaService.situacao(req.params.id, userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.situacaoCobrancaAssinatura = situacaoCobrancaAssinatura;
/** POST /auth/assinatura/cobrancas/:id/cancelar — desistiu; a cob é removida no banco. */
const cancelarCobrancaAssinatura = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await assinaturaCobrancaService_1.AssinaturaCobrancaService.cancelar(req.params.id, userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.cancelarCobrancaAssinatura = cancelarCobrancaAssinatura;
// ── Comprovantes da mensalidade (modelo ANTIGO, 2026-08-25 → 2026-10-22) ────
// A caixa da assinatura não oferece mais o anexo; as rotas ficam para o
// operador conferir o que já foi enviado e para quem ainda tiver um pendente.
/** POST /auth/assinatura/comprovante/arquivo (multipart: file + grupo_id?, meses, plano?, pix_e2e?, observacao?) */
const enviarComprovanteAssinatura = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        if (!req.file) {
            res.status(400).json({ error: 'Nenhum arquivo foi enviado' });
            return;
        }
        const b = req.body ?? {};
        const grupoId = typeof b.grupo_id === 'string' && b.grupo_id.trim() ? b.grupo_id.trim() : null;
        const imagem = await imageService_1.ImageService.createComprovante({ file: req.file, userId });
        const row = await imageService_1.ImageService.descartarSeFalhar(imagem.id, () => assinaturaService_1.AssinaturaService.enviarComprovante({
            alvo: grupoId ? { grupoId } : { usuarioId: userId }, atorId: userId, imagemId: imagem.id,
            meses: Number(b.meses ?? 1), plano: typeof b.plano === 'string' && b.plano ? b.plano : null,
            pixE2e: typeof b.pix_e2e === 'string' ? b.pix_e2e : null, observacao: typeof b.observacao === 'string' ? b.observacao : null,
        }));
        res.status(201).json(row);
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.enviarComprovanteAssinatura = enviarComprovanteAssinatura;
/** GET /auth/assinatura/comprovantes?grupo_id= — os meus (ou do grupo que gerencio). */
const listMeusComprovantesAssinatura = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const grupoId = typeof req.query.grupo_id === 'string' && req.query.grupo_id ? req.query.grupo_id : null;
        res.json(await assinaturaService_1.AssinaturaService.meusComprovantes(grupoId ? { grupoId } : { usuarioId: userId }, userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listMeusComprovantesAssinatura = listMeusComprovantesAssinatura;
function servirArquivo(res, arquivo, nome) {
    res.setHeader('Content-Type', arquivo.contentType);
    if (arquivo.contentLength)
        res.setHeader('Content-Length', String(arquivo.contentLength));
    res.setHeader('Content-Disposition', `${arquivo.isPdf ? 'attachment' : 'inline'}; filename="${nome}${arquivo.isPdf ? '.pdf' : ''}"`);
    res.setHeader('Cache-Control', 'private, max-age=300');
    if (arquivo.buffer) {
        res.end(arquivo.buffer);
        return;
    }
    arquivo.body.on('error', (err) => {
        console.error('[comprovanteAssinatura] stream error:', err.message);
        if (!res.headersSent)
            res.status(502).json({ error: 'Falha ao ler o comprovante do armazenamento' });
        else
            res.destroy(err);
    });
    arquivo.body.pipe(res);
}
/** GET /auth/assinatura/comprovantes/:id/arquivo — dono / gestor do grupo. */
const baixarComprovanteAssinatura = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        servirArquivo(res, await assinaturaService_1.AssinaturaService.getComprovanteArquivo(req.params.id, userId, false), 'comprovante-mensalidade');
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.baixarComprovanteAssinatura = baixarComprovanteAssinatura;
/** GET /auth/financeiro/assinaturas/comprovantes/:id/arquivo — operador (grant na rota). */
const baixarComprovanteAssinaturaFinanceiro = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        servirArquivo(res, await assinaturaService_1.AssinaturaService.getComprovanteArquivo(req.params.id, userId, true), 'comprovante-mensalidade');
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.baixarComprovanteAssinaturaFinanceiro = baixarComprovanteAssinaturaFinanceiro;
/** GET /auth/financeiro/assinaturas/comprovantes?status= */
const listComprovantesAssinatura = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const s = typeof req.query.status === 'string' && req.query.status ? req.query.status : null;
        res.json(await assinaturaService_1.AssinaturaService.listarComprovantes({ status: s }));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listComprovantesAssinatura = listComprovantesAssinatura;
/** POST /auth/financeiro/assinaturas/comprovantes/:id/confirmar */
const confirmarComprovanteAssinatura = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const b = req.body ?? {};
        const out = await assinaturaService_1.AssinaturaService.confirmarComprovante(req.params.id, userId, {
            plano: b.plano ?? null, meses: b.meses != null ? Number(b.meses) : null,
            valorCentavos: b.valor_centavos ?? null, pixE2e: b.pix_e2e ?? null, motivo: b.motivo ?? null,
        });
        await adminActionLogService_1.AdminActionLogService.record({
            adminId: userId, action: 'assinatura_comprovante_confirmar', targetType: out.comprovante.alvo_tipo, targetId: out.comprovante.alvo_id,
            reason: b.motivo ?? null, metadata: { comprovante_id: req.params.id, assinatura_id: out.assinatura.id, valor_centavos: out.assinatura.valor_centavos, valido_ate: out.assinatura.valido_ate }, ipAddress: (0, getClientIP_1.getClientIP)(req) ?? null,
        });
        res.json(out);
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.confirmarComprovanteAssinatura = confirmarComprovanteAssinatura;
/** POST /auth/financeiro/assinaturas/comprovantes/:id/recusar */
const recusarComprovanteAssinatura = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const motivo = String(req.body?.motivo ?? '');
        const out = await assinaturaService_1.AssinaturaService.recusarComprovante(req.params.id, userId, motivo);
        await adminActionLogService_1.AdminActionLogService.record({
            adminId: userId, action: 'assinatura_comprovante_recusar', targetType: out.alvo_tipo, targetId: out.alvo_id,
            reason: motivo, metadata: { comprovante_id: req.params.id }, ipAddress: (0, getClientIP_1.getClientIP)(req) ?? null,
        });
        res.json(out);
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.recusarComprovanteAssinatura = recusarComprovanteAssinatura;
//# sourceMappingURL=assinatura.controllers.js.map