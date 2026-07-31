"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.setAvatar = exports.updateRecebimento = exports.updateEntrega = exports.updateHorarios = exports.updateSlug = exports.updateBio = exports.updateNome = exports.getFullProfile = void 0;
const userProfileService_1 = require("../services/user/userProfileService");
const errorHandler_1 = require("../middleware/errorHandler");
require("../middleware/sessionAuth");
const getFullProfile = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Usuário não autenticado' });
            return;
        }
        const data = await userProfileService_1.UserProfileService.getFullProfile(String(req.user.id));
        res.status(200).json(data);
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.getFullProfile = getFullProfile;
const updateNome = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Usuário não autenticado' });
            return;
        }
        const { nome } = req.body;
        if (typeof nome !== 'string') {
            res.status(400).json({ error: 'Nome é obrigatório' });
            return;
        }
        const result = await userProfileService_1.UserProfileService.updateNome(String(req.user.id), nome);
        res.status(200).json({ message: 'Nome atualizado com sucesso', ...result });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.updateNome = updateNome;
const updateBio = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Usuário não autenticado' });
            return;
        }
        const { bio } = req.body;
        if (typeof bio !== 'string') {
            res.status(400).json({ error: 'Bio é obrigatória' });
            return;
        }
        const result = await userProfileService_1.UserProfileService.updateBio(String(req.user.id), bio);
        res.status(200).json({ message: 'Bio atualizada com sucesso', ...result });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.updateBio = updateBio;
const updateSlug = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Usuário não autenticado' });
            return;
        }
        const { slug } = req.body;
        if (typeof slug !== 'string') {
            res.status(400).json({ error: 'Slug é obrigatório' });
            return;
        }
        const result = await userProfileService_1.UserProfileService.updateSlug(String(req.user.id), slug);
        res.status(200).json({ message: 'Slug atualizado com sucesso', ...result });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.updateSlug = updateSlug;
const updateHorarios = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Usuário não autenticado' });
            return;
        }
        const result = await userProfileService_1.UserProfileService.updateHorarios(String(req.user.id), req.body ?? {});
        res.status(200).json({ message: 'Horários atualizados com sucesso', ...result });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.updateHorarios = updateHorarios;
/** Configuração de entrega do vendedor: taxa local fixa + opt-in Correios. */
const updateEntrega = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Usuário não autenticado' });
            return;
        }
        const result = await userProfileService_1.UserProfileService.updateEntrega(String(req.user.id), req.body ?? {});
        res.status(200).json({ message: 'Configuração de entrega atualizada', ...result });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.updateEntrega = updateEntrega;
/** Dados de recebimento do vendedor: CPF + chave Pix + conta Efí (split nativo). */
const updateRecebimento = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Usuário não autenticado' });
            return;
        }
        const result = await userProfileService_1.UserProfileService.updateRecebimento(String(req.user.id), req.body ?? {});
        res.status(200).json({ message: 'Dados de recebimento atualizados', ...result });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.updateRecebimento = updateRecebimento;
const setAvatar = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Usuário não autenticado' });
            return;
        }
        const { imagem_id } = req.body;
        if (typeof imagem_id !== 'string') {
            res.status(400).json({ error: 'imagem_id é obrigatório' });
            return;
        }
        const result = await userProfileService_1.UserProfileService.setAvatar(String(req.user.id), imagem_id);
        res.status(200).json({ message: 'Foto de perfil atualizada', ...result });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.setAvatar = setAvatar;
//# sourceMappingURL=userProfile.controllers.js.map