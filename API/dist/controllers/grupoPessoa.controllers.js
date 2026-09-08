"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listGrupoAnunciosExcluidos = exports.listGrupoPessoaPixHistorico = exports.desvincularGrupoPessoa = exports.vincularGrupoPessoa = exports.deleteGrupoPessoa = exports.updateGrupoPessoa = exports.createGrupoPessoa = exports.listGrupoPessoas = void 0;
const errorHandler_1 = require("../middleware/errorHandler");
const grupoPessoaService_1 = require("../services/grupo/grupoPessoaService");
require("../middleware/sessionAuth");
// Pessoas do grupo (D42): quem produz/vende pelo grupo, com ou sem conta.
function authed(req, res) {
    if (!req.user) {
        res.status(401).json({ error: 'Usuário não autenticado' });
        return false;
    }
    return true;
}
const listGrupoPessoas = async (req, res) => {
    try {
        if (!authed(req, res))
            return;
        res.json(await grupoPessoaService_1.GrupoPessoaService.listar(req.params.grupoId, req.user.id));
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.listGrupoPessoas = listGrupoPessoas;
const createGrupoPessoa = async (req, res) => {
    try {
        if (!authed(req, res))
            return;
        const pessoa = await grupoPessoaService_1.GrupoPessoaService.criar(req.params.grupoId, req.user.id, req.body ?? {});
        res.status(201).json({ message: 'Pessoa adicionada ao grupo', pessoa });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.createGrupoPessoa = createGrupoPessoa;
const updateGrupoPessoa = async (req, res) => {
    try {
        if (!authed(req, res))
            return;
        const pessoa = await grupoPessoaService_1.GrupoPessoaService.atualizar(req.params.grupoId, req.user.id, req.params.pessoaId, req.body ?? {});
        res.json({ message: 'Pessoa atualizada', pessoa });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.updateGrupoPessoa = updateGrupoPessoa;
const deleteGrupoPessoa = async (req, res) => {
    try {
        if (!authed(req, res))
            return;
        res.json(await grupoPessoaService_1.GrupoPessoaService.remover(req.params.grupoId, req.user.id, req.params.pessoaId));
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.deleteGrupoPessoa = deleteGrupoPessoa;
const vincularGrupoPessoa = async (req, res) => {
    try {
        if (!authed(req, res))
            return;
        const pessoa = await grupoPessoaService_1.GrupoPessoaService.vincular(req.params.grupoId, req.user.id, req.params.pessoaId, req.body.usuario_id);
        res.json({ message: 'Conta vinculada à pessoa', pessoa });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.vincularGrupoPessoa = vincularGrupoPessoa;
const desvincularGrupoPessoa = async (req, res) => {
    try {
        if (!authed(req, res))
            return;
        const pessoa = await grupoPessoaService_1.GrupoPessoaService.desvincular(req.params.grupoId, req.user.id, req.params.pessoaId);
        res.json({ message: 'Conta desvinculada da pessoa', pessoa });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.desvincularGrupoPessoa = desvincularGrupoPessoa;
/** Histórico da chave Pix da pessoa (auditoria): quem registrou cada chave e quando. */
const listGrupoPessoaPixHistorico = async (req, res) => {
    try {
        if (!authed(req, res))
            return;
        res.json(await grupoPessoaService_1.GrupoPessoaService.pixHistorico(req.params.grupoId, req.user.id, req.params.pessoaId));
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.listGrupoPessoaPixHistorico = listGrupoPessoaPixHistorico;
/** Anúncios excluídos do grupo (auditoria) — ex.: os que caíram com uma pessoa removida. */
const listGrupoAnunciosExcluidos = async (req, res) => {
    try {
        if (!authed(req, res))
            return;
        res.json(await grupoPessoaService_1.GrupoPessoaService.listarAnunciosExcluidos(req.params.grupoId, req.user.id));
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.listGrupoAnunciosExcluidos = listGrupoAnunciosExcluidos;
//# sourceMappingURL=grupoPessoa.controllers.js.map