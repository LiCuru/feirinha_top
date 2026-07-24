"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.clearGrupoLogo = exports.getGrupoLogo = exports.setGrupoLogo = exports.removeGrupoWhatsapp = exports.addGrupoWhatsapp = exports.listGrupoWhatsapps = exports.removeGrupoSocial = exports.addGrupoSocial = exports.listGrupoSocials = exports.removeGrupoEndereco = exports.setGrupoEnderecoPrincipal = exports.addGrupoEndereco = exports.listGrupoEnderecos = exports.previewGrupoCep = exports.updateGrupoNome = void 0;
const errorHandler_1 = require("../middleware/errorHandler");
const grupoNomeService_1 = require("../services/grupo/grupoNomeService");
const grupoEnderecoService_1 = require("../services/grupo/grupoEnderecoService");
const grupoSocialProfileService_1 = require("../services/grupo/grupoSocialProfileService");
const grupoWhatsappService_1 = require("../services/grupo/grupoWhatsappService");
const grupoImagemService_1 = require("../services/grupo/grupoImagemService");
require("../middleware/sessionAuth");
function userId(req) {
    return String(req.user.id);
}
function authed(req, res) {
    if (!req.user) {
        res.status(401).json({ error: 'Usuário não autenticado' });
        return false;
    }
    return true;
}
// ── Nome ──────────────────────────────────────────────────────────────────
const updateGrupoNome = async (req, res) => {
    try {
        if (!authed(req, res))
            return;
        const { nome } = req.body ?? {};
        if (typeof nome !== 'string') {
            res.status(400).json({ error: 'Nome é obrigatório' });
            return;
        }
        const result = await grupoNomeService_1.GrupoNomeService.update(req.params.grupoId, userId(req), nome);
        res.status(200).json({ message: 'Nome atualizado', ...result });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.updateGrupoNome = updateGrupoNome;
// ── Endereços ─────────────────────────────────────────────────────────────
const previewGrupoCep = async (req, res) => {
    try {
        if (!authed(req, res))
            return;
        const { cep } = req.body ?? {};
        if (typeof cep !== 'string') {
            res.status(400).json({ error: 'CEP é obrigatório' });
            return;
        }
        const result = await grupoEnderecoService_1.GrupoEnderecoService.previewCep(userId(req), req.params.grupoId, cep);
        res.status(200).json(result);
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.previewGrupoCep = previewGrupoCep;
const listGrupoEnderecos = async (req, res) => {
    try {
        if (!authed(req, res))
            return;
        const data = await grupoEnderecoService_1.GrupoEnderecoService.list(userId(req), req.params.grupoId);
        res.status(200).json(data);
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.listGrupoEnderecos = listGrupoEnderecos;
const addGrupoEndereco = async (req, res) => {
    try {
        if (!authed(req, res))
            return;
        const { cep, complemento, nome, publico, horario } = req.body ?? {};
        if (typeof cep !== 'string') {
            res.status(400).json({ error: 'CEP é obrigatório' });
            return;
        }
        const endereco = await grupoEnderecoService_1.GrupoEnderecoService.add(userId(req), req.params.grupoId, cep, typeof complemento === 'string' && complemento.trim() ? complemento.trim() : undefined, typeof nome === 'string' && nome.trim() ? nome.trim() : undefined, publico === true, typeof horario === 'string' && horario.trim() ? horario.trim() : undefined);
        res.status(201).json({ message: 'Endereço adicionado', endereco });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.addGrupoEndereco = addGrupoEndereco;
/** Mark ONE address as the identity header's display address. */
const setGrupoEnderecoPrincipal = async (req, res) => {
    try {
        if (!authed(req, res))
            return;
        await grupoEnderecoService_1.GrupoEnderecoService.setPrincipal(userId(req), req.params.grupoId, req.params.enderecoId);
        res.status(200).json({ message: 'Endereço principal atualizado' });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.setGrupoEnderecoPrincipal = setGrupoEnderecoPrincipal;
const removeGrupoEndereco = async (req, res) => {
    try {
        if (!authed(req, res))
            return;
        await grupoEnderecoService_1.GrupoEnderecoService.remove(userId(req), req.params.grupoId, req.params.enderecoId);
        res.status(200).json({ message: 'Endereço removido' });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.removeGrupoEndereco = removeGrupoEndereco;
// ── Redes sociais ─────────────────────────────────────────────────────────
const listGrupoSocials = async (req, res) => {
    try {
        if (!authed(req, res))
            return;
        const data = await grupoSocialProfileService_1.GrupoSocialProfileService.list(userId(req), req.params.grupoId);
        res.status(200).json(data);
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.listGrupoSocials = listGrupoSocials;
const addGrupoSocial = async (req, res) => {
    try {
        if (!authed(req, res))
            return;
        const { social_profile } = req.body ?? {};
        if (typeof social_profile !== 'string') {
            res.status(400).json({ error: 'social_profile é obrigatório' });
            return;
        }
        const result = await grupoSocialProfileService_1.GrupoSocialProfileService.add(userId(req), req.params.grupoId, social_profile, req.body?.publico === true);
        res.status(201).json({ message: 'Rede social adicionada', social_profile: result });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.addGrupoSocial = addGrupoSocial;
const removeGrupoSocial = async (req, res) => {
    try {
        if (!authed(req, res))
            return;
        await grupoSocialProfileService_1.GrupoSocialProfileService.remove(userId(req), req.params.grupoId, req.params.socialProfileId);
        res.status(200).json({ message: 'Rede social removida' });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.removeGrupoSocial = removeGrupoSocial;
// ── WhatsApp ──────────────────────────────────────────────────────────────
const listGrupoWhatsapps = async (req, res) => {
    try {
        if (!authed(req, res))
            return;
        const data = await grupoWhatsappService_1.GrupoWhatsappService.list(userId(req), req.params.grupoId);
        res.status(200).json(data);
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.listGrupoWhatsapps = listGrupoWhatsapps;
const addGrupoWhatsapp = async (req, res) => {
    try {
        if (!authed(req, res))
            return;
        const { whatsapp_number } = req.body ?? {};
        if (typeof whatsapp_number !== 'string') {
            res.status(400).json({ error: 'whatsapp_number é obrigatório' });
            return;
        }
        const result = await grupoWhatsappService_1.GrupoWhatsappService.add(userId(req), req.params.grupoId, whatsapp_number, req.body?.publico === true);
        res.status(201).json({ message: 'WhatsApp adicionado', whatsapp: result });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.addGrupoWhatsapp = addGrupoWhatsapp;
const removeGrupoWhatsapp = async (req, res) => {
    try {
        if (!authed(req, res))
            return;
        await grupoWhatsappService_1.GrupoWhatsappService.remove(userId(req), req.params.grupoId, req.params.whatsappId);
        res.status(200).json({ message: 'WhatsApp removido' });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.removeGrupoWhatsapp = removeGrupoWhatsapp;
// ── Logo (imagem) ─────────────────────────────────────────────────────────
const setGrupoLogo = async (req, res) => {
    try {
        if (!authed(req, res))
            return;
        const { imagem_id } = req.body ?? {};
        if (typeof imagem_id !== 'string') {
            res.status(400).json({ error: 'imagem_id é obrigatório' });
            return;
        }
        const result = await grupoImagemService_1.GrupoImagemService.setLogo(userId(req), req.params.grupoId, imagem_id);
        res.status(200).json({ message: 'Logo atualizado', ...result });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.setGrupoLogo = setGrupoLogo;
const getGrupoLogo = async (req, res) => {
    try {
        if (!authed(req, res))
            return;
        const url = await grupoImagemService_1.GrupoImagemService.getLogoUrl(userId(req), req.params.grupoId);
        res.status(200).json({ logo_url: url });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.getGrupoLogo = getGrupoLogo;
const clearGrupoLogo = async (req, res) => {
    try {
        if (!authed(req, res))
            return;
        await grupoImagemService_1.GrupoImagemService.clearLogo(userId(req), req.params.grupoId);
        res.status(200).json({ message: 'Logo removido' });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.clearGrupoLogo = clearGrupoLogo;
//# sourceMappingURL=grupoSubresources.controllers.js.map