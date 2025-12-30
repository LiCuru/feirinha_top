"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PostService = void 0;
// src/services/postService.ts
const prismaClient_1 = require("../prismaClient");
const validation_1 = require("../middleware/validation");
const errorHandler_1 = require("../utils/errorHandler");
class PostService {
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
        const { nome, preco, descricao, tipo, userId } = data;
        // Validate required fields
        if (!nome || !tipo) {
            throw new errorHandler_1.ValidationError('Nome e tipo são obrigatórios');
        }
        // Sanitize inputs
        const sanitizedNome = (0, validation_1.sanitizeString)(nome);
        const sanitizedDescricao = descricao ? (0, validation_1.sanitizeString)(descricao) : '';
        const sanitizedTipo = (0, validation_1.sanitizeString)(tipo);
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
                    tipo: sanitizedTipo
                }
            });
            // Create temporal records
            await tx.postNome.create({
                data: {
                    post_id: novoPost.id,
                    nome: sanitizedNome,
                    modified_by: userId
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
                        modified_by: userId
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
    static async getPosts(options = {}) {
        const { excludeRightWing = false } = options;
        const where = { banned: false };
        if (excludeRightWing) {
            where.direita = false;
        }
        const posts = await prismaClient_1.prisma.post.findMany({
            where,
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
                usuario_id: post.usuario_id,
                created_by: post.created_by,
                tipo: post.tipo,
                timestamp: post.timestamp,
                direita: post.direita,
                ...latestValues,
                usuario: post.usuario ? {
                    id: post.usuario.id,
                    nome: post.usuario.nomes[0]?.nome || 'Nome não encontrado',
                    email: post.usuario.email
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
                direita: post.direita,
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
            usuario_id: post.usuario_id,
            created_by: post.created_by,
            tipo: post.tipo,
            timestamp: post.timestamp,
            direita: post.direita,
            ...latestValues,
            imagens,
            usuario: post.usuario ? {
                id: post.usuario.id,
                nome: post.usuario.nomes[0]?.nome || 'Usuário sem nome',
                email: post.usuario.email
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
        // Check ownership: only the creator or the post owner can update
        if (existingPost.created_by !== userId && existingPost.usuario_id !== userId) {
            throw new errorHandler_1.ForbiddenError('Você não tem permissão para atualizar este post');
        }
        // Update temporal attributes
        const promises = [];
        if (nome !== undefined) {
            const sanitizedNome = (0, validation_1.sanitizeString)(nome);
            promises.push(prismaClient_1.prisma.postNome.create({
                data: {
                    post_id: postId,
                    nome: sanitizedNome,
                    modified_by: userId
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
            promises.push(prismaClient_1.prisma.postDescricao.create({
                data: {
                    post_id: postId,
                    descricao: sanitizedDescricao,
                    modified_by: userId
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
        // Check ownership: only the creator or the post owner can delete
        if (existingPost.created_by !== userId && existingPost.usuario_id !== userId) {
            throw new errorHandler_1.ForbiddenError('Você não tem permissão para deletar este post');
        }
        // Delete the post (cascade will handle temporal tables)
        await prismaClient_1.prisma.post.delete({
            where: { id: postId }
        });
    }
}
exports.PostService = PostService;
//# sourceMappingURL=postService.js.map