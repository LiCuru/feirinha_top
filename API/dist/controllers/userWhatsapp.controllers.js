"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.removeWhatsapp = exports.addWhatsapp = exports.listWhatsapp = void 0;
const userWhatsappService_1 = require("../services/user/userWhatsappService");
const errorHandler_1 = require("../middleware/errorHandler");
require("../middleware/sessionAuth");
const listWhatsapp = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Usuário não autenticado' });
            return;
        }
        const data = await userWhatsappService_1.UserWhatsappService.list(String(req.user.id));
        res.status(200).json(data);
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.listWhatsapp = listWhatsapp;
const addWhatsapp = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Usuário não autenticado' });
            return;
        }
        const { whatsapp_number } = req.body;
        if (typeof whatsapp_number !== 'string') {
            res.status(400).json({ error: 'whatsapp_number é obrigatório' });
            return;
        }
        const result = await userWhatsappService_1.UserWhatsappService.add(String(req.user.id), whatsapp_number, req.body?.publico === true);
        res.status(201).json({ message: 'WhatsApp adicionado', whatsapp: result });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.addWhatsapp = addWhatsapp;
const removeWhatsapp = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Usuário não autenticado' });
            return;
        }
        const { whatsappId } = req.params;
        await userWhatsappService_1.UserWhatsappService.remove(String(req.user.id), whatsappId);
        res.status(200).json({ message: 'WhatsApp removido' });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.removeWhatsapp = removeWhatsapp;
//# sourceMappingURL=userWhatsapp.controllers.js.map