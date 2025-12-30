// src/controllers/cooperativa.controllers.ts
import { Request, Response } from 'express';
import { CooperativaService } from '../services/cooperativaService';
import { handleServiceError } from '../utils/errorHandler';
import { serializeForJson } from '../utils/jsonSerializer';

/**
 * Create a new cooperativa
 * POST /cooperativas
 * Admin only
 */
export const createCooperativa = async (req: Request, res: Response): Promise<void> => {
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
        const cooperativa = await CooperativaService.createCooperativa({
            nome: cooperativa_nome,
            descricao: cooperativa_descricao,
            imagem: cooperativa_imagem,
            userId: req.user.id,
            baseUrl: process.env.ENDERECO_DE_REDE_DA_API
        });

        res.status(201).json({
            message: 'Cooperativa criada com sucesso',
            cooperativa: serializeForJson(cooperativa)
        });
    } catch (error: any) {
        console.error('❌ Error creating cooperativa:', error);
        handleServiceError(error, res);
    }
};

/**
 * Get cooperativa by ID
 * GET /cooperativas/:id
 */
export const getCooperativaById = async (req: Request, res: Response): Promise<void> => {
    try {
        const id = parseInt(req.params.id, 10);

        if (isNaN(id) || id <= 0) {
            res.status(400).json({ 
                error: 'ID da cooperativa inválido',
                details: ['O ID deve ser um número positivo']
            });
            return;
        }

        const cooperativa = await CooperativaService.getCooperativaById(id);

        res.status(200).json({
            cooperativa: serializeForJson(cooperativa)
        });
    } catch (error: any) {
        handleServiceError(error, res);
    }
};

/**
 * Update cooperativa
 * PUT /cooperativas/:id
 * Admin or cooperativa admin only
 */
export const updateCooperativa = async (req: Request, res: Response): Promise<void> => {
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
        const hasPermission = await CooperativaService.canManageCooperativa(
            req.user.id,
            cooperativaId,
            req.user.role
        );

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
        const cooperativa = await CooperativaService.updateCooperativa({
            cooperativaId,
            nome: cooperativa_nome,
            descricao: cooperativa_descricao,
            imagem: cooperativa_imagem,
            userId: req.user.id,
            baseUrl: process.env.ENDERECO_DE_REDE_DA_API
        });

        res.status(200).json({
            message: 'Cooperativa atualizada com sucesso',
            cooperativa: serializeForJson(cooperativa)
        });
    } catch (error: any) {
        console.error('❌ Error updating cooperativa:', error);
        handleServiceError(error, res);
    }
};
