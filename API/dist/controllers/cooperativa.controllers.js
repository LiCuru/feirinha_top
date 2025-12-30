"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateCooperativa = exports.getCooperativaById = exports.createCooperativa = void 0;
const cooperativaService_1 = require("../services/cooperativaService");
const errorHandler_1 = require("../utils/errorHandler");
const jsonSerializer_1 = require("../utils/jsonSerializer");
/**
 * Create a new cooperativa
 * POST /cooperativas
 * Admin only
 */
const createCooperativa = async (req, res) => {
    try {
        const { cooperativa_nome, cooperativa_descricao } = req.body;
        const cooperativa_imagem = req.file; // From multer upload
        // Validate authentication
        if (!req.user) {
            res.status(401).json({
                error: 'Não autenticado',
                details: ['É necessário estar logado para criar uma cooperativa']
            });
            return;
        }
        // Validate required fields
        if (!cooperativa_nome || cooperativa_nome.trim().length === 0) {
            res.status(400).json({
                error: 'Nome da cooperativa é obrigatório',
                details: ['O campo cooperativa_nome é obrigatório']
            });
            return;
        }
        // Create cooperativa
        const cooperativa = await cooperativaService_1.CooperativaService.createCooperativa({
            nome: cooperativa_nome,
            descricao: cooperativa_descricao,
            imagem: cooperativa_imagem,
            userId: req.user.id,
            baseUrl: process.env.ENDERECO_DE_REDE_DA_API
        });
        res.status(201).json({
            message: 'Cooperativa criada com sucesso',
            cooperativa: (0, jsonSerializer_1.serializeForJson)(cooperativa)
        });
    }
    catch (error) {
        console.error('❌ Error creating cooperativa:', error);
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.createCooperativa = createCooperativa;
/**
 * Get cooperativa by ID
 * GET /cooperativas/:id
 */
const getCooperativaById = async (req, res) => {
    try {
        const id = parseInt(req.params.id, 10);
        if (isNaN(id) || id <= 0) {
            res.status(400).json({
                error: 'ID da cooperativa inválido',
                details: ['O ID deve ser um número positivo']
            });
            return;
        }
        const cooperativa = await cooperativaService_1.CooperativaService.getCooperativaById(id);
        res.status(200).json({
            cooperativa: (0, jsonSerializer_1.serializeForJson)(cooperativa)
        });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.getCooperativaById = getCooperativaById;
/**
 * Update cooperativa
 * PUT /cooperativas/:id
 * Admin or cooperativa admin only
 */
const updateCooperativa = async (req, res) => {
    try {
        const cooperativaId = parseInt(req.params.id, 10);
        const { cooperativa_nome, cooperativa_descricao } = req.body;
        const cooperativa_imagem = req.file;
        // Validate authentication
        if (!req.user) {
            res.status(401).json({
                error: 'Não autenticado',
                details: ['É necessário estar logado para atualizar uma cooperativa']
            });
            return;
        }
        // Validate cooperativa ID
        if (isNaN(cooperativaId) || cooperativaId <= 0) {
            res.status(400).json({
                error: 'ID da cooperativa inválido',
                details: ['O ID deve ser um número positivo']
            });
            return;
        }
        // Check authorization (admin or cooperativa admin)
        const hasPermission = await cooperativaService_1.CooperativaService.canManageCooperativa(req.user.id, cooperativaId, req.user.role);
        if (!hasPermission) {
            res.status(403).json({
                error: 'Acesso negado',
                details: ['Apenas administradores globais ou administradores da cooperativa podem editá-la']
            });
            return;
        }
        // Validate that at least one field is being updated
        if (!cooperativa_nome && !cooperativa_descricao && !cooperativa_imagem) {
            res.status(400).json({
                error: 'Nenhum campo para atualizar',
                details: ['Forneça pelo menos um campo para atualizar (nome, descrição ou imagem)']
            });
            return;
        }
        // Update cooperativa
        const cooperativa = await cooperativaService_1.CooperativaService.updateCooperativa({
            cooperativaId,
            nome: cooperativa_nome,
            descricao: cooperativa_descricao,
            imagem: cooperativa_imagem,
            userId: req.user.id,
            baseUrl: process.env.ENDERECO_DE_REDE_DA_API
        });
        res.status(200).json({
            message: 'Cooperativa atualizada com sucesso',
            cooperativa: (0, jsonSerializer_1.serializeForJson)(cooperativa)
        });
    }
    catch (error) {
        console.error('❌ Error updating cooperativa:', error);
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.updateCooperativa = updateCooperativa;
//# sourceMappingURL=cooperativa.controllers.js.map