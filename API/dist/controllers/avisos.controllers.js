"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.setEmailAviso = exports.getEmailAvisos = exports.descadastrarEmailAviso = void 0;
const errorHandler_1 = require("../middleware/errorHandler");
const emailAvisoService_1 = require("../services/infra/emailAvisoService");
require("../middleware/sessionAuth");
/** Público: o link "parar de receber" do rodapé do e-mail (token assinado). */
const descadastrarEmailAviso = async (req, res) => {
    try {
        const token = typeof req.body?.token === 'string' ? req.body.token : (typeof req.query.token === 'string' ? req.query.token : '');
        const r = await emailAvisoService_1.EmailAvisoService.descadastrarPorToken(token);
        res.json({ message: 'Pronto — você não receberá mais e-mails desta categoria. Os avisos continuam no sino do aplicativo.', ...r });
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.descadastrarEmailAviso = descadastrarEmailAviso;
/** Conta: estado dos e-mails por categoria. */
const getEmailAvisos = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Usuário não autenticado' });
            return;
        }
        res.json(await emailAvisoService_1.EmailAvisoService.estado(String(req.user.id)));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getEmailAvisos = getEmailAvisos;
/** Conta: liga/desliga o e-mail de uma categoria. */
const setEmailAviso = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Usuário não autenticado' });
            return;
        }
        const ativo = req.body?.ativo;
        if (typeof ativo !== 'boolean') {
            res.status(400).json({ error: 'Informe ativo: true|false' });
            return;
        }
        await emailAvisoService_1.EmailAvisoService.definir(String(req.user.id), String(req.params.categoria), ativo);
        res.json(await emailAvisoService_1.EmailAvisoService.estado(String(req.user.id)));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.setEmailAviso = setEmailAviso;
//# sourceMappingURL=avisos.controllers.js.map