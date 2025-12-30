"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getPostImagens = exports.removePostImagem = exports.addPostImagem = exports.addPostPreco = exports.addPostDescricao = exports.addPostNome = void 0;
const prismaClient_1 = require("../prismaClient");
const errorHandler_1 = require("../utils/errorHandler");
const validation_1 = require("../middleware/validation");
const contentModerationService_1 = require("../services/contentModerationService");
require("../middleware/sessionAuth");
/**
 * Add a new name to a post (temporal)
 * POST /posts/:id/nome
 */
const addPostNome = async (req, res) => {
    try {
        const postId = parseInt(req.params.postId);
        const { nome } = req.body;
        if (!req.user) {
            res.status(401).json({
                error: 'Usuário não autenticado',
                details: ['É necessário estar logado']
            });
            return;
        }
        if (!nome || typeof nome !== 'string' || nome.trim() === '') {
            res.status(400).json({
                error: 'Nome inválido',
                details: ['O nome do post é obrigatório']
            });
            return;
        }
        // Check if post exists
        const post = await prismaClient_1.prisma.post.findUnique({
            where: { id: postId }
        });
        if (!post) {
            res.status(404).json({
                error: 'Post não encontrado',
                details: ['O post especificado não existe']
            });
            return;
        }
        // Check ownership
        if (post.created_by !== req.user.id && post.usuario_id !== req.user.id) {
            res.status(403).json({
                error: 'Sem permissão',
                details: ['Você não tem permissão para modificar este post']
            });
            return;
        }
        // Sanitize and moderate
        const sanitizedNome = (0, validation_1.sanitizeString)(nome);
        const aprovado = (0, contentModerationService_1.moderatePostName)(sanitizedNome);
        // Create new temporal record
        const postNome = await prismaClient_1.prisma.postNome.create({
            data: {
                post_id: postId,
                nome: sanitizedNome,
                modified_by: req.user.id,
                aprovado
            }
        });
        res.status(201).json({
            message: 'Nome do post atualizado com sucesso',
            postNome,
            aprovado
        });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.addPostNome = addPostNome;
/**
 * Add a new description to a post (temporal)
 * POST /posts/:id/descricao
 */
const addPostDescricao = async (req, res) => {
    try {
        const postId = parseInt(req.params.postId);
        const { descricao } = req.body;
        if (!req.user) {
            res.status(401).json({
                error: 'Usuário não autenticado',
                details: ['É necessário estar logado']
            });
            return;
        }
        if (!descricao || typeof descricao !== 'string' || descricao.trim() === '') {
            res.status(400).json({
                error: 'Descrição inválida',
                details: ['A descrição do post é obrigatória']
            });
            return;
        }
        // Check if post exists
        const post = await prismaClient_1.prisma.post.findUnique({
            where: { id: postId }
        });
        if (!post) {
            res.status(404).json({
                error: 'Post não encontrado',
                details: ['O post especificado não existe']
            });
            return;
        }
        // Check ownership
        if (post.created_by !== req.user.id && post.usuario_id !== req.user.id) {
            res.status(403).json({
                error: 'Sem permissão',
                details: ['Você não tem permissão para modificar este post']
            });
            return;
        }
        // Sanitize and moderate
        const sanitizedDescricao = (0, validation_1.sanitizeString)(descricao);
        const aprovado = (0, contentModerationService_1.moderatePostDescription)(sanitizedDescricao);
        // Create new temporal record
        const postDescricao = await prismaClient_1.prisma.postDescricao.create({
            data: {
                post_id: postId,
                descricao: sanitizedDescricao,
                modified_by: req.user.id,
                aprovado
            }
        });
        res.status(201).json({
            message: 'Descrição do post atualizada com sucesso',
            postDescricao,
            aprovado
        });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.addPostDescricao = addPostDescricao;
/**
 * Add a new price to a post (temporal)
 * POST /posts/:id/preco
 */
const addPostPreco = async (req, res) => {
    try {
        const postId = parseInt(req.params.postId);
        const { preco } = req.body;
        if (!req.user) {
            res.status(401).json({
                error: 'Usuário não autenticado',
                details: ['É necessário estar logado']
            });
            return;
        }
        if (preco === undefined || preco === null) {
            res.status(400).json({
                error: 'Preço inválido',
                details: ['O preço do post é obrigatório']
            });
            return;
        }
        // Check if post exists
        const post = await prismaClient_1.prisma.post.findUnique({
            where: { id: postId }
        });
        if (!post) {
            res.status(404).json({
                error: 'Post não encontrado',
                details: ['O post especificado não existe']
            });
            return;
        }
        // Check ownership
        if (post.created_by !== req.user.id && post.usuario_id !== req.user.id) {
            res.status(403).json({
                error: 'Sem permissão',
                details: ['Você não tem permissão para modificar este post']
            });
            return;
        }
        // Sanitize price
        const sanitizedPreco = (0, validation_1.sanitizeNumeric)(preco);
        if (sanitizedPreco === null) {
            res.status(400).json({
                error: 'Preço inválido',
                details: ['O preço deve ser um número válido']
            });
            return;
        }
        // Create new temporal record
        const postPreco = await prismaClient_1.prisma.postPreco.create({
            data: {
                post_id: postId,
                preco: sanitizedPreco,
                modified_by: req.user.id
            }
        });
        res.status(201).json({
            message: 'Preço do post atualizado com sucesso',
            postPreco
        });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.addPostPreco = addPostPreco;
/**
 * Link an image to a post (temporal)
 * POST /posts/:id/imagem
 */
const addPostImagem = async (req, res) => {
    try {
        const postId = parseInt(req.params.postId);
        const { imagem_id } = req.body;
        if (!req.user) {
            res.status(401).json({
                error: 'Usuário não autenticado',
                details: ['É necessário estar logado']
            });
            return;
        }
        if (!imagem_id || typeof imagem_id !== 'number') {
            res.status(400).json({
                error: 'ID da imagem inválido',
                details: ['O ID da imagem é obrigatório e deve ser um número']
            });
            return;
        }
        // Check if post exists
        const post = await prismaClient_1.prisma.post.findUnique({
            where: { id: postId }
        });
        if (!post) {
            res.status(404).json({
                error: 'Post não encontrado',
                details: ['O post especificado não existe']
            });
            return;
        }
        // Check ownership
        if (post.created_by !== req.user.id && post.usuario_id !== req.user.id) {
            res.status(403).json({
                error: 'Sem permissão',
                details: ['Você não tem permissão para modificar este post']
            });
            return;
        }
        // Check if image exists
        const imagem = await prismaClient_1.prisma.imagem.findUnique({
            where: { id: imagem_id }
        });
        if (!imagem) {
            res.status(404).json({
                error: 'Imagem não encontrada',
                details: ['A imagem especificada não existe']
            });
            return;
        }
        // Check if image belongs to user
        if (imagem.uploaded_by !== req.user.id) {
            res.status(403).json({
                error: 'Sem permissão',
                details: ['Você só pode vincular imagens que você enviou']
            });
            return;
        }
        // Create new temporal record
        const postImagem = await prismaClient_1.prisma.postImagem.create({
            data: {
                post_id: postId,
                imagem_id: imagem_id,
                modified_by: req.user.id
            },
            include: {
                imagem: {
                    select: {
                        id: true,
                        imagem_url: true,
                        uploaded_at: true,
                        approved: true
                    }
                }
            }
        });
        res.status(201).json({
            message: 'Imagem vinculada ao post com sucesso',
            postImagem
        });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.addPostImagem = addPostImagem;
/**
 * Remove an image from a post (soft deletes the image in the Imagem table)
 * DELETE /posts/:postId/imagem/:imagemId
 */
const removePostImagem = async (req, res) => {
    try {
        const postId = parseInt(req.params.postId);
        const imagemId = parseInt(req.params.imagemId);
        if (!req.user) {
            res.status(401).json({
                error: 'Usuário não autenticado',
                details: ['É necessário estar logado']
            });
            return;
        }
        // Check if post exists
        const post = await prismaClient_1.prisma.post.findUnique({
            where: { id: postId }
        });
        if (!post) {
            res.status(404).json({
                error: 'Post não encontrado',
                details: ['O post especificado não existe']
            });
            return;
        }
        // Check ownership
        if (post.created_by !== req.user.id && post.usuario_id !== req.user.id) {
            res.status(403).json({
                error: 'Sem permissão',
                details: ['Você não tem permissão para modificar este post']
            });
            return;
        }
        // Check if the image is linked to the post
        const existingLink = await prismaClient_1.prisma.postImagem.findFirst({
            where: {
                post_id: postId,
                imagem_id: imagemId
            },
            orderBy: {
                timestamp: 'desc'
            }
        });
        if (!existingLink) {
            res.status(404).json({
                error: 'Vínculo não encontrado',
                details: ['Esta imagem não está vinculada a este post']
            });
            return;
        }
        // Check if the image exists
        const imagem = await prismaClient_1.prisma.imagem.findUnique({
            where: { id: imagemId }
        });
        if (!imagem) {
            res.status(404).json({
                error: 'Imagem não encontrada',
                details: ['A imagem especificada não existe']
            });
            return;
        }
        // Soft delete the image
        const updatedImagem = await prismaClient_1.prisma.imagem.update({
            where: { id: imagemId },
            data: { deleted: true }
        });
        res.status(200).json({
            message: 'Imagem removida com sucesso (soft delete)',
            imagem: {
                id: updatedImagem.id,
                deleted: updatedImagem.deleted
            },
            note: 'O histórico do vínculo e a imagem são mantidos para auditoria'
        });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.removePostImagem = removePostImagem;
/**
 * Get all images for a post (temporal history)
 * GET /posts/:id/imagens
 */
const getPostImagens = async (req, res) => {
    try {
        const postId = parseInt(req.params.postId);
        // Check if post exists
        const post = await prismaClient_1.prisma.post.findUnique({
            where: { id: postId }
        });
        if (!post) {
            res.status(404).json({
                error: 'Post não encontrado',
                details: ['O post especificado não existe']
            });
            return;
        }
        // Get all image associations for this post
        const postImagens = await prismaClient_1.prisma.postImagem.findMany({
            where: {
                post_id: postId
            },
            include: {
                imagem: {
                    select: {
                        id: true,
                        imagem_url: true,
                        uploaded_at: true,
                        approved: true,
                        mime_type: true,
                        file_size: true
                    }
                },
                modified_user: {
                    select: {
                        id: true,
                        email: true,
                        nomes: {
                            orderBy: { timestamp: 'desc' },
                            take: 1,
                            select: { nome: true }
                        }
                    }
                }
            },
            orderBy: {
                timestamp: 'desc'
            }
        });
        res.status(200).json({
            post_id: postId,
            imagens: postImagens.map(pi => ({
                imagem_id: pi.imagem_id,
                imagem_url: pi.imagem.imagem_url,
                approved: pi.imagem.approved,
                mime_type: pi.imagem.mime_type,
                file_size: pi.imagem.file_size?.toString(),
                linked_at: pi.timestamp,
                linked_by: {
                    id: pi.modified_user.id,
                    nome: pi.modified_user.nomes[0]?.nome || 'Usuário',
                    email: pi.modified_user.email
                }
            }))
        });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.getPostImagens = getPostImagens;
//# sourceMappingURL=postTemporal.controllers.js.map