"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.removeEndereco = exports.addEndereco = exports.listEnderecos = exports.previewCep = void 0;
const userEnderecoService_1 = require("../services/user/userEnderecoService");
const errorHandler_1 = require("../middleware/errorHandler");
require("../middleware/sessionAuth");
const previewCep = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Usuário não autenticado' });
            return;
        }
        const { cep } = req.body;
        if (typeof cep !== 'string') {
            res.status(400).json({ error: 'CEP é obrigatório' });
            return;
        }
        const result = await userEnderecoService_1.UserEnderecoService.previewCep(cep);
        res.status(200).json(result);
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.previewCep = previewCep;
const listEnderecos = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Usuário não autenticado' });
            return;
        }
        const data = await userEnderecoService_1.UserEnderecoService.listEnderecos(String(req.user.id));
        res.status(200).json(data);
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.listEnderecos = listEnderecos;
const addEndereco = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Usuário não autenticado' });
            return;
        }
        const { cep, complemento, nome } = req.body;
        if (typeof cep !== 'string') {
            res.status(400).json({ error: 'CEP é obrigatório' });
            return;
        }
        const result = await userEnderecoService_1.UserEnderecoService.addEndereco(String(req.user.id), cep, typeof complemento === 'string' && complemento.trim() ? complemento.trim() : undefined, typeof nome === 'string' && nome.trim() ? nome.trim() : undefined, req.body?.publico === true);
        res.status(201).json({ message: 'Endereço adicionado com sucesso', endereco: result });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.addEndereco = addEndereco;
const removeEndereco = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Usuário não autenticado' });
            return;
        }
        const { enderecoId } = req.params;
        await userEnderecoService_1.UserEnderecoService.removeEndereco(String(req.user.id), enderecoId);
        res.status(200).json({ message: 'Endereço removido com sucesso' });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.removeEndereco = removeEndereco;
//# sourceMappingURL=userEndereco.controllers.js.map