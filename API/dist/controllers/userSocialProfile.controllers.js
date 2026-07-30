"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.removeSocialProfile = exports.addSocialProfile = exports.listSocialProfiles = void 0;
const userSocialProfileService_1 = require("../services/user/userSocialProfileService");
const errorHandler_1 = require("../middleware/errorHandler");
require("../middleware/sessionAuth");
const listSocialProfiles = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Usuário não autenticado' });
            return;
        }
        const data = await userSocialProfileService_1.UserSocialProfileService.list(String(req.user.id));
        res.status(200).json(data);
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.listSocialProfiles = listSocialProfiles;
const addSocialProfile = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Usuário não autenticado' });
            return;
        }
        const { social_profile } = req.body;
        if (typeof social_profile !== 'string') {
            res.status(400).json({ error: 'social_profile é obrigatório' });
            return;
        }
        const result = await userSocialProfileService_1.UserSocialProfileService.add(String(req.user.id), social_profile, req.body?.publico === true);
        res.status(201).json({ message: 'Perfil social adicionado', social_profile: result });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.addSocialProfile = addSocialProfile;
const removeSocialProfile = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Usuário não autenticado' });
            return;
        }
        const { socialProfileId } = req.params;
        await userSocialProfileService_1.UserSocialProfileService.remove(String(req.user.id), socialProfileId);
        res.status(200).json({ message: 'Perfil social removido' });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.removeSocialProfile = removeSocialProfile;
//# sourceMappingURL=userSocialProfile.controllers.js.map