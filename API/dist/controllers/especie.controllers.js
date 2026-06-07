"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.removeBotanicalDiscussao = exports.postBotanicalDiscussao = exports.listBotanicalDiscussao = exports.unconfirmEspecieProfileEntry = exports.confirmEspecieProfileEntry = exports.deleteEspecieProfileEntry = exports.addEspecieProfileEntry = exports.getEspecieProfileFotos = exports.listEspecieProfileOpcoes = exports.getEspecieProfile = exports.desfazerUnificacao = exports.listEspecieUnificacoes = exports.mergeEspecies = exports.createVariedade = exports.listVariedadesForEspecie = exports.createEspecie = exports.searchEspecies = void 0;
const especieService_1 = require("../services/especie/especieService");
const variedadeService_1 = require("../services/especie/variedadeService");
const especieUnificacaoService_1 = require("../services/especie/especieUnificacaoService");
const especieProfileService_1 = require("../services/especie/especieProfileService");
const discussaoBotanicaService_1 = require("../services/especie/discussaoBotanicaService");
const errorHandler_1 = require("../middleware/errorHandler");
const prismaClient_1 = require("../prismaClient");
require("../middleware/sessionAuth");
const requireAuth = (req, res) => {
    if (!req.user) {
        res.status(401).json({ error: 'Usuário não autenticado' });
        return null;
    }
    return String(req.user.id);
};
// ── Espécie ─────────────────────────────────────────────────────────────────
const searchEspecies = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const q = typeof req.query.q === 'string' ? req.query.q : '';
        res.json(await especieService_1.EspecieService.search(q));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.searchEspecies = searchEspecies;
const createEspecie = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const { nome_cientifico, nome_popular, familia, genero } = req.body ?? {};
        const created = await especieService_1.EspecieService.create(userId, {
            nome_cientifico,
            nome_popular,
            familia: typeof familia === 'string' ? familia : null,
            genero: typeof genero === 'string' ? genero : null,
        });
        res.status(201).json(created);
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.createEspecie = createEspecie;
// ── Variedade ───────────────────────────────────────────────────────────────
const listVariedadesForEspecie = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const q = typeof req.query.q === 'string' ? req.query.q : undefined;
        res.json(await variedadeService_1.VariedadeService.listForEspecie(req.params.especieId, q));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listVariedadesForEspecie = listVariedadesForEspecie;
const createVariedade = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const { nome, is_crioula } = req.body ?? {};
        const created = await variedadeService_1.VariedadeService.create(userId, {
            especie_id: req.params.especieId,
            nome,
            is_crioula: !!is_crioula,
        });
        res.status(201).json(created);
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.createVariedade = createVariedade;
// ── Planta admin: species deduplication ─────────────────────────────────────
const mergeEspecies = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const { especie_duplicada_id, especie_canonica_id, motivo } = req.body ?? {};
        const result = await especieUnificacaoService_1.EspecieUnificacaoService.merge(userId, typeof especie_duplicada_id === 'string' ? especie_duplicada_id : '', typeof especie_canonica_id === 'string' ? especie_canonica_id : '', typeof motivo === 'string' ? motivo : null);
        res.status(201).json({ message: 'Espécies unificadas com sucesso', unificacao: result });
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.mergeEspecies = mergeEspecies;
const listEspecieUnificacoes = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await especieUnificacaoService_1.EspecieUnificacaoService.listHistory());
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listEspecieUnificacoes = listEspecieUnificacoes;
const desfazerUnificacao = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const result = await especieUnificacaoService_1.EspecieUnificacaoService.unmerge(userId, req.params.unificacaoId);
        res.json({ message: 'Unificação desfeita com sucesso', unificacao: result });
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.desfazerUnificacao = desfazerUnificacao;
// ── Espécie profile: crowdsourced botanical data ────────────────────────────
const getEspecieProfile = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await especieProfileService_1.EspecieProfileService.getProfile(req.params.especieId, typeof req.query.variedade_id === 'string' ? req.query.variedade_id : undefined, 
        // Phase 5 viewer-region boost. The route is `auth`-gated so userId is
        // always defined here; passing it lets the service look up the
        // viewer's UF and rank entries from the same UF higher.
        userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getEspecieProfile = getEspecieProfile;
const listEspecieProfileOpcoes = async (req, res) => {
    try {
        if (!requireAuth(req, res))
            return;
        res.json(await especieProfileService_1.EspecieProfileService.getOpcoes(req.params.categoria));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listEspecieProfileOpcoes = listEspecieProfileOpcoes;
const getEspecieProfileFotos = async (req, res) => {
    try {
        if (!requireAuth(req, res))
            return;
        res.json(await especieProfileService_1.EspecieProfileService.getFotos(req.params.especieId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getEspecieProfileFotos = getEspecieProfileFotos;
const addEspecieProfileEntry = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const created = await especieProfileService_1.EspecieProfileService.addEntry(req.params.categoria, req.params.especieId, userId, req.body ?? {});
        res.status(201).json(created);
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.addEspecieProfileEntry = addEspecieProfileEntry;
const deleteEspecieProfileEntry = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const result = await especieProfileService_1.EspecieProfileService.deleteEntry(req.params.categoria, req.params.especieId, req.params.entryId, userId);
        res.json(result);
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.deleteEspecieProfileEntry = deleteEspecieProfileEntry;
// Credentialed-reviewer endpoints (Phase 4). The route layer gates these with
// `requireGrant('revisor_botanico', 'gerenciar')`, so by the time we land here
// the caller is known to hold the grant.
const confirmEspecieProfileEntry = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const nota = typeof req.body?.nota === 'string' ? req.body.nota : null;
        const result = await especieProfileService_1.EspecieProfileService.confirmEntry(req.params.categoria, req.params.especieId, req.params.entryId, userId, nota);
        res.json(result);
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.confirmEspecieProfileEntry = confirmEspecieProfileEntry;
const unconfirmEspecieProfileEntry = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const reason = typeof req.body?.motivo === 'string' ? req.body.motivo : '';
        const result = await especieProfileService_1.EspecieProfileService.unconfirmEntry(req.params.categoria, req.params.especieId, req.params.entryId, userId, reason);
        res.json(result);
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.unconfirmEspecieProfileEntry = unconfirmEspecieProfileEntry;
// Phase 6 — botanical discussion. Reads are open to any authenticated user;
// posts require auth; removals require the message author OR moderacao grant.
const listBotanicalDiscussao = async (req, res) => {
    try {
        if (!requireAuth(req, res))
            return;
        res.json(await discussaoBotanicaService_1.DiscussaoBotanicaService.list(req.params.especieId, req.params.dimensao, typeof req.query.regiao === 'string' ? req.query.regiao : null));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listBotanicalDiscussao = listBotanicalDiscussao;
const postBotanicalDiscussao = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const result = await discussaoBotanicaService_1.DiscussaoBotanicaService.post(userId, req.params.especieId, req.params.dimensao, req.body?.regiao ?? null, req.body?.corpo, req.body?.em_resposta_a ?? null);
        res.status(201).json(result);
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.postBotanicalDiscussao = postBotanicalDiscussao;
/**
 * Soft-delete a discussion message. Allowed for:
 *   - the message's own author (retract their own post)
 *   - any user holding the `moderacao / gerenciar` grant (moderation queue)
 *
 * The author check happens here rather than as middleware because the
 * grant check is async and the author identity comes from the DB row.
 */
const removeBotanicalDiscussao = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const status = await discussaoBotanicaService_1.DiscussaoBotanicaService.getAuthorAndStatus(req.params.messageId);
        if (!status) {
            res.status(404).json({ error: 'Mensagem não encontrada' });
            return;
        }
        const isAuthor = status.criado_por === userId;
        let isModerator = false;
        if (!isAuthor) {
            // Mirror the requireGrant pattern from adminAuth.ts — we re-check here
            // so an author can remove their own post even without the grant.
            const grant = await prismaClient_1.prisma.usuarioFuncionalidadeAcesso.findFirst({
                where: {
                    usuario_id: userId,
                    funcionalidade: { funcionalidade: 'moderacao' },
                    acesso: { acesso: 'gerenciar' },
                    deleted_at: null,
                },
                select: { id: true },
            });
            isModerator = grant !== null;
        }
        if (!isAuthor && !isModerator) {
            throw new errorHandler_1.ForbiddenError('Sem permissão para remover esta mensagem');
        }
        res.json(await discussaoBotanicaService_1.DiscussaoBotanicaService.remove(req.params.messageId, userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.removeBotanicalDiscussao = removeBotanicalDiscussao;
//# sourceMappingURL=especie.controllers.js.map