"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PostService = void 0;
// src/services/postService.ts
const prismaClient_1 = require("../prismaClient");
const validation_1 = require("../middleware/validation");
const errorHandler_1 = require("../utils/errorHandler");
const contentModerationService_1 = require("./contentModerationService");
class PostService {
    /**
     * Verify if user has permission to modify a post
     * User has permission if:
     * 1. User is the post creator (created_by)
     * 2. User is the post owner (usuario_id)
     * 3. User belongs to the same cooperativa as the post (check latest membership status)
     * 4. User belongs to the same grupo as the post (check latest membership status)
     */
    static async verifyPostOwnership(postId, userId) {
        const post = await prismaClient_1.prisma.post.findUnique({
            where: { id: postId }
        });
        if (!post) {
            return false;
        }
        // Check direct ownership
        if (post.created_by === userId || post.usuario_id === userId) {
            return true;
        }
        // Check cooperativa membership (temporal table - get latest status)
        if (post.cooperativa_id) {
            const latestCoopMembership = await prismaClient_1.prisma.cooperativaUsuario.findFirst({
                where: {
                    cooperativa_id: post.cooperativa_id,
                    usuario_id: userId
                },
                orderBy: { timestamp: 'desc' }
            });
            // Check if user is currently a member (modification_type 'add' or 'join')
            if (latestCoopMembership &&
                (latestCoopMembership.modification_type === 'add' ||
                    latestCoopMembership.modification_type === 'join')) {
                return true;
            }
        }
        // Check grupo membership (temporal table - get latest status)
        if (post.grupo_id) {
            const latestGrupoMembership = await prismaClient_1.prisma.grupoUsuario.findFirst({
                where: {
                    grupo_id: post.grupo_id,
                    usuario_id: userId
                },
                orderBy: { timestamp: 'desc' }
            });
            // Check if user is currently a member (modification_type 'add' or 'join')
            if (latestGrupoMembership &&
                (latestGrupoMembership.modification_type === 'add' ||
                    latestGrupoMembership.modification_type === 'join')) {
                return true;
            }
        }
        return false;
    }
    /**
     * Helper function to get the latest temporal values for a post
     */
    static async getPostWithLatestValues(postId) {
        const [latestNome, latestPreco, latestDescricao] = await Promise.all([
            prismaClient_1.prisma.postNome.findFirst({
                where: { post_id: postId },
                orderBy: { timestamp: 'desc' }
            }),
            prismaClient_1.prisma.postPreco.findFirst({
                where: { post_id: postId },
                orderBy: { timestamp: 'desc' }
            }),
            prismaClient_1.prisma.postDescricao.findFirst({
                where: { post_id: postId },
                orderBy: { timestamp: 'desc' }
            })
        ]);
        return {
            nome: latestNome?.nome || '',
            preco: latestPreco?.preco ? latestPreco.preco.toString() : null,
            descricao: latestDescricao?.descricao || ''
        };
    }
    /**
     * Create a new post with temporal attributes
     */
    static async createPost(data) {
        const { nome, preco, descricao, tipo, userId, cooperativa_id, grupo_id } = data;
        // Validate required fields
        if (!nome || !tipo) {
            throw new errorHandler_1.ValidationError('Nome e tipo são obrigatórios');
        }
        // Sanitize inputs
        const sanitizedNome = (0, validation_1.sanitizeString)(nome);
        const sanitizedDescricao = descricao ? (0, validation_1.sanitizeString)(descricao) : '';
        const sanitizedTipo = (0, validation_1.sanitizeString)(tipo);
        // Moderate content
        const nomeAprovado = (0, contentModerationService_1.moderatePostName)(sanitizedNome);
        const descricaoAprovado = sanitizedDescricao ? (0, contentModerationService_1.moderatePostDescription)(sanitizedDescricao) : true;
        let sanitizedPreco = null;
        if (preco !== undefined && preco !== null) {
            sanitizedPreco = (0, validation_1.sanitizeNumeric)(preco);
        }
        // Create the post and its temporal attributes in a transaction
        const result = await prismaClient_1.prisma.$transaction(async (tx) => {
            // Create the main post record
            const novoPost = await tx.post.create({
                data: {
                    usuario_id: userId,
                    created_by: userId,
                    tipo: sanitizedTipo,
                    cooperativa_id: cooperativa_id || null,
                    grupo_id: grupo_id || null
                }
            });
            // Create temporal records with moderation status
            await tx.postNome.create({
                data: {
                    post_id: novoPost.id,
                    nome: sanitizedNome,
                    modified_by: userId,
                    aprovado: nomeAprovado
                }
            });
            // Create preco if provided
            if (sanitizedPreco !== null) {
                await tx.postPreco.create({
                    data: {
                        post_id: novoPost.id,
                        preco: sanitizedPreco,
                        modified_by: userId
                    }
                });
            }
            // Create descricao if provided
            if (sanitizedDescricao) {
                await tx.postDescricao.create({
                    data: {
                        post_id: novoPost.id,
                        descricao: sanitizedDescricao,
                        modified_by: userId,
                        aprovado: descricaoAprovado
                    }
                });
            }
            return novoPost;
        });
        return {
            id: result.id,
            nome: sanitizedNome,
            preco: sanitizedPreco !== null ? sanitizedPreco.toString() : null,
            descricao: sanitizedDescricao,
            tipo: sanitizedTipo,
            usuario_id: userId,
            created_by: userId
        };
    }
    /**
     * Get all posts with their latest values (public marketplace)
     */
    static async getPosts() {
        const posts = await prismaClient_1.prisma.post.findMany({
            where: { banned: false },
            orderBy: { timestamp: 'desc' },
            include: {
                usuario: {
                    include: {
                        nomes: {
                            orderBy: { timestamp: 'desc' },
                            take: 1
                        }
                    }
                }
            }
        });
        // Get latest values for each post
        const postsWithValues = await Promise.all(posts.map(async (post) => {
            const latestValues = await this.getPostWithLatestValues(post.id);
            return {
                id: post.id,
                tipo: post.tipo,
                timestamp: post.timestamp,
                ...latestValues,
                usuario: post.usuario ? {
                    nome: post.usuario.nomes[0]?.nome || 'Nome não encontrado'
                } : null
            };
        }));
        return postsWithValues;
    }
    /**
     * Get authenticated user's posts only
     */
    static async getMyPosts(userId) {
        const posts = await prismaClient_1.prisma.post.findMany({
            where: {
                banned: false,
                OR: [
                    { usuario_id: userId },
                    { created_by: userId }
                ]
            },
            orderBy: { timestamp: 'desc' }
        });
        // Get latest values for each post
        const postsWithValues = await Promise.all(posts.map(async (post) => {
            const latestValues = await this.getPostWithLatestValues(post.id);
            return {
                id: post.id,
                usuario_id: post.usuario_id,
                created_by: post.created_by,
                tipo: post.tipo,
                timestamp: post.timestamp,
                ...latestValues
            };
        }));
        return postsWithValues;
    }
    /**
     * Get a specific post by ID with all details
     */
    static async getPostById(postId) {
        if (!postId || typeof postId !== 'number' || postId <= 0) {
            throw new errorHandler_1.ValidationError('ID do post inválido');
        }
        const post = await prismaClient_1.prisma.post.findUnique({
            where: { id: postId },
            include: {
                usuario: {
                    include: {
                        nomes: {
                            orderBy: { timestamp: 'desc' },
                            take: 1
                        }
                    }
                }
            }
        });
        if (!post) {
            throw new errorHandler_1.NotFoundError('Post');
        }
        // Get latest values
        const latestValues = await this.getPostWithLatestValues(postId);
        // Get images associated with this post (through user)
        const imagens = await prismaClient_1.prisma.imagem.findMany({
            where: { uploaded_by: post.usuario_id || post.created_by }
        });
        return {
            id: post.id,
            tipo: post.tipo,
            timestamp: post.timestamp,
            ...latestValues,
            imagens,
            usuario: post.usuario ? {
                nome: post.usuario.nomes[0]?.nome || 'Usuário sem nome'
            } : null
        };
    }
    /**
     * Update a post's temporal attributes
     */
    static async updatePost(postId, userId, updates) {
        if (!postId || typeof postId !== 'number' || postId <= 0) {
            throw new errorHandler_1.ValidationError('ID do post inválido');
        }
        const { nome, preco, descricao } = updates;
        // Check if post exists
        const existingPost = await prismaClient_1.prisma.post.findUnique({
            where: { id: postId }
        });
        if (!existingPost) {
            throw new errorHandler_1.NotFoundError('Post');
        }
        // Verify ownership with cooperativa and grupo support
        const hasPermission = await this.verifyPostOwnership(postId, userId);
        if (!hasPermission) {
            throw new errorHandler_1.ForbiddenError('Você não tem permissão para atualizar este post');
        }
        // Update temporal attributes with content moderation
        const promises = [];
        if (nome !== undefined) {
            const sanitizedNome = (0, validation_1.sanitizeString)(nome);
            const nomeAprovado = (0, contentModerationService_1.moderatePostName)(sanitizedNome);
            promises.push(prismaClient_1.prisma.postNome.create({
                data: {
                    post_id: postId,
                    nome: sanitizedNome,
                    modified_by: userId,
                    aprovado: nomeAprovado
                }
            }));
        }
        if (preco !== undefined) {
            const sanitizedPreco = (0, validation_1.sanitizeNumeric)(preco);
            if (sanitizedPreco !== null) {
                promises.push(prismaClient_1.prisma.postPreco.create({
                    data: {
                        post_id: postId,
                        preco: sanitizedPreco,
                        modified_by: userId
                    }
                }));
            }
        }
        if (descricao !== undefined) {
            const sanitizedDescricao = (0, validation_1.sanitizeString)(descricao);
            const descricaoAprovado = (0, contentModerationService_1.moderatePostDescription)(sanitizedDescricao);
            promises.push(prismaClient_1.prisma.postDescricao.create({
                data: {
                    post_id: postId,
                    descricao: sanitizedDescricao,
                    modified_by: userId,
                    aprovado: descricaoAprovado
                }
            }));
        }
        if (promises.length === 0) {
            throw new errorHandler_1.ValidationError('Nenhum campo válido para atualizar');
        }
        await Promise.all(promises);
        // Get updated post with latest values
        const latestValues = await this.getPostWithLatestValues(postId);
        return {
            id: postId,
            ...latestValues
        };
    }
    /**
     * Delete a post (soft delete by setting banned flag or hard delete)
     */
    static async deletePost(postId, userId) {
        if (!postId || typeof postId !== 'number' || postId <= 0) {
            throw new errorHandler_1.ValidationError('ID do post inválido');
        }
        // Check if post exists
        const existingPost = await prismaClient_1.prisma.post.findUnique({
            where: { id: postId }
        });
        if (!existingPost) {
            throw new errorHandler_1.NotFoundError('Post');
        }
        // Verify ownership with cooperativa and grupo support
        const hasPermission = await this.verifyPostOwnership(postId, userId);
        if (!hasPermission) {
            throw new errorHandler_1.ForbiddenError('Você não tem permissão para deletar este post');
        }
        // Delete the post (cascade will handle temporal tables)
        await prismaClient_1.prisma.post.delete({
            where: { id: postId }
        });
    }
    /**
     * Check if a post is ready for approval (has all required attributes and all approved)
     * Required attributes: nome, descricao, imagem (preco is optional)
     * Returns approval status and missing/rejected attributes
     * Requires ownership verification
     */
    static async checkPostApprovalStatus(postId, userId) {
        if (!postId || typeof postId !== 'number' || postId <= 0) {
            throw new errorHandler_1.ValidationError('ID do post inválido');
        }
        // Check if post exists
        const post = await prismaClient_1.prisma.post.findUnique({
            where: { id: postId }
        });
        if (!post) {
            throw new errorHandler_1.NotFoundError('Post');
        }
        // Verify ownership with cooperativa and grupo support
        const hasPermission = await this.verifyPostOwnership(postId, userId);
        if (!hasPermission) {
            throw new errorHandler_1.ForbiddenError('Você não tem permissão para verificar o status de aprovação deste post');
        }
        // Get latest temporal attributes
        const [latestNome, latestDescricao, latestPreco, latestImagem] = await Promise.all([
            prismaClient_1.prisma.postNome.findFirst({
                where: { post_id: postId },
                orderBy: { timestamp: 'desc' }
            }),
            prismaClient_1.prisma.postDescricao.findFirst({
                where: { post_id: postId },
                orderBy: { timestamp: 'desc' }
            }),
            prismaClient_1.prisma.postPreco.findFirst({
                where: { post_id: postId },
                orderBy: { timestamp: 'desc' }
            }),
            prismaClient_1.prisma.postImagem.findFirst({
                where: { post_id: postId },
                orderBy: { timestamp: 'desc' },
                include: {
                    imagem: true
                }
            })
        ]);
        // Check each attribute
        const hasNome = !!latestNome;
        const nomeAprovado = latestNome?.aprovado ?? false;
        const hasDescricao = !!latestDescricao;
        const descricaoAprovado = latestDescricao?.aprovado ?? false;
        const hasPreco = !!latestPreco;
        const hasImagem = !!latestImagem;
        const imagemAprovada = latestImagem?.imagem?.approved ?? false;
        // Determine what's missing (preco is optional, not required for approval)
        const missing = [];
        if (!hasNome)
            missing.push('nome');
        if (!hasDescricao)
            missing.push('descricao');
        if (!hasImagem)
            missing.push('imagem');
        // Determine what's rejected
        const rejected = [];
        if (hasNome && !nomeAprovado)
            rejected.push('nome');
        if (hasDescricao && !descricaoAprovado)
            rejected.push('descricao');
        if (hasImagem && !imagemAprovada)
            rejected.push('imagem');
        // Required attributes: nome, descricao, imagem (preco is optional)
        const hasAllAttributes = hasNome && hasDescricao && hasImagem;
        const allAttributesApproved = nomeAprovado && descricaoAprovado && imagemAprovada;
        const isApproved = hasAllAttributes && allAttributesApproved;
        return {
            isApproved,
            hasAllAttributes,
            allAttributesApproved,
            details: {
                hasNome,
                nomeAprovado,
                hasDescricao,
                descricaoAprovado,
                hasPreco,
                hasImagem,
                imagemAprovada
            },
            missing,
            rejected
        };
    }
}
exports.PostService = PostService;
//# sourceMappingURL=postService.old.js.map