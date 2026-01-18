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
     * 1. User is the post modifier (modified_by)
     * 2. User is the vendor (usuario_vendedor_id)
     * 3. User belongs to the vendor group (grupo_vendedor_id)
     */
    static async verifyPostOwnership(postId, userId) {
        const post = await prismaClient_1.prisma.post.findUnique({
            where: { id: postId }
        });
        if (!post) {
            return false;
        }
        // Check if user is the vendor
        if (post.usuario_vendedor_id === userId) {
            return true;
        }
        // Check if user is the modifier
        if (post.modified_by === userId) {
            return true;
        }
        // Check grupo vendedor membership (if applicable)
        if (post.grupo_vendedor_id) {
            const latestGrupoMembership = await prismaClient_1.prisma.grupoNome.findFirst({
                where: {
                    grupo_id: post.grupo_vendedor_id
                },
                orderBy: { timestamp: 'desc' }
            });
            // Grupo membership logic to be implemented in future redesign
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
        const { nome, preco, descricao, produto_id, unidade_id, userId, grupo_vendedor_id, quantidade = 0 } = data;
        // Validate required fields
        if (!nome || !produto_id) {
            throw new errorHandler_1.ValidationError('Nome e produto_id são obrigatórios');
        }
        // Sanitize inputs
        const sanitizedNome = (0, validation_1.sanitizeString)(nome);
        const sanitizedDescricao = descricao ? (0, validation_1.sanitizeString)(descricao) : '';
        // Moderate content
        const nomeAprovado = (0, contentModerationService_1.moderatePostName)(sanitizedNome);
        const descricaoAprovado = sanitizedDescricao ? (0, contentModerationService_1.moderatePostDescription)(sanitizedDescricao) : true;
        let sanitizedPreco = null;
        if (preco !== undefined && preco !== null) {
            sanitizedPreco = (0, validation_1.sanitizeNumeric)(preco);
        }
        // Validate produto exists
        const produto = await prismaClient_1.prisma.produto.findUnique({
            where: { id: produto_id }
        });
        if (!produto) {
            throw new errorHandler_1.NotFoundError('Produto');
        }
        // Get or create default unidade if not provided
        let finalUnidadeId = unidade_id;
        if (!finalUnidadeId) {
            // Try to find 'kg' unit or create it
            let unidade = await prismaClient_1.prisma.postUnidade.findFirst({
                where: { unidade: 'kg' }
            });
            if (!unidade) {
                unidade = await prismaClient_1.prisma.postUnidade.create({
                    data: { unidade: 'kg' }
                });
            }
            finalUnidadeId = unidade.id;
        }
        // Create the post and its temporal attributes in a transaction
        const result = await prismaClient_1.prisma.$transaction(async (tx) => {
            // Create the main post record
            const novoPost = await tx.post.create({
                data: {
                    produto_id,
                    unidade_id: finalUnidadeId,
                    usuario_vendedor_id: userId,
                    grupo_vendedor_id: grupo_vendedor_id || null,
                    quantidade,
                    modified_by: userId,
                    modification_type: 'CREATE',
                    a_venda: true,
                    reprovado: false,
                    flagged: false
                }
            });
            // Create temporal records with moderation status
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
            produto_id,
            unidade_id: finalUnidadeId,
            quantidade,
            usuario_vendedor_id: userId,
            modified_by: userId
        };
    }
    /**
     * Get all posts with their latest values (public marketplace)
     */
    static async getPosts() {
        const posts = await prismaClient_1.prisma.post.findMany({
            where: {
                a_venda: true,
                reprovado: false
            },
            orderBy: { modified_at: 'desc' },
            include: {
                usuario_vendedor: {
                    include: {
                        usuario_nomes: {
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
                produto_id: post.produto_id,
                quantidade: post.quantidade,
                a_venda: post.a_venda,
                modified_at: post.modified_at,
                ...latestValues,
                usuario: post.usuario_vendedor ? {
                    nome: post.usuario_vendedor.usuario_nomes[0]?.nome || 'Nome não encontrado'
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
                OR: [
                    { usuario_vendedor_id: userId },
                    { modified_by: userId }
                ]
            },
            orderBy: { modified_at: 'desc' }
        });
        // Get latest values for each post
        const postsWithValues = await Promise.all(posts.map(async (post) => {
            const latestValues = await this.getPostWithLatestValues(post.id);
            return {
                id: post.id,
                produto_id: post.produto_id,
                quantidade: post.quantidade,
                a_venda: post.a_venda,
                modified_at: post.modified_at,
                usuario_vendedor_id: post.usuario_vendedor_id,
                modified_by: post.modified_by,
                ...latestValues
            };
        }));
        return postsWithValues;
    }
    /**
     * Get a specific post by ID with all details
     */
    static async getPostById(postId) {
        if (!postId || typeof postId !== 'string') {
            throw new errorHandler_1.ValidationError('ID do post inválido');
        }
        const post = await prismaClient_1.prisma.post.findUnique({
            where: { id: postId },
            include: {
                usuario_vendedor: {
                    include: {
                        usuario_nomes: {
                            orderBy: { timestamp: 'desc' },
                            take: 1
                        }
                    }
                },
                post_imagens: {
                    include: {
                        imagem: true
                    },
                    orderBy: { timestamp: 'desc' }
                }
            }
        });
        if (!post) {
            throw new errorHandler_1.NotFoundError('Post');
        }
        // Get latest values
        const latestValues = await this.getPostWithLatestValues(postId);
        return {
            id: post.id,
            produto_id: post.produto_id,
            quantidade: post.quantidade,
            a_venda: post.a_venda,
            modified_at: post.modified_at,
            ...latestValues,
            imagens: post.post_imagens.map(pi => pi.imagem),
            usuario: post.usuario_vendedor ? {
                nome: post.usuario_vendedor.usuario_nomes[0]?.nome || 'Usuário sem nome'
            } : null
        };
    }
    /**
     * Update a post's temporal attributes
     */
    static async updatePost(postId, userId, updates) {
        if (!postId || typeof postId !== 'string') {
            throw new errorHandler_1.ValidationError('ID do post inválido');
        }
        const { nome, preco, descricao, quantidade, a_venda } = updates;
        // Check if post exists
        const existingPost = await prismaClient_1.prisma.post.findUnique({
            where: { id: postId }
        });
        if (!existingPost) {
            throw new errorHandler_1.NotFoundError('Post');
        }
        // TODO: Implement new ownership verification design
        // For now, allow updates (will be restricted by authentication)
        // Update temporal attributes with content moderation
        const promises = [];
        if (nome !== undefined) {
            const sanitizedNome = (0, validation_1.sanitizeString)(nome);
            const nomeAprovado = (0, contentModerationService_1.moderatePostName)(sanitizedNome);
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
            const descricaoAprovado = (0, contentModerationService_1.moderatePostDescription)(sanitizedDescricao);
            promises.push(prismaClient_1.prisma.postDescricao.create({
                data: {
                    post_id: postId,
                    descricao: sanitizedDescricao,
                    modified_by: userId
                }
            }));
        }
        // Update main post record if needed
        const postUpdates = {};
        if (quantidade !== undefined)
            postUpdates.quantidade = quantidade;
        if (a_venda !== undefined)
            postUpdates.a_venda = a_venda;
        if (Object.keys(postUpdates).length > 0) {
            postUpdates.modified_by = userId;
            postUpdates.modification_type = 'UPDATE';
            postUpdates.modified_at = new Date();
            promises.push(prismaClient_1.prisma.post.update({
                where: { id: postId },
                data: postUpdates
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
            ...latestValues,
            quantidade: quantidade !== undefined ? quantidade : existingPost.quantidade,
            a_venda: a_venda !== undefined ? a_venda : existingPost.a_venda
        };
    }
    /**
     * Delete a post (hard delete)
     */
    static async deletePost(postId, userId) {
        if (!postId || typeof postId !== 'string') {
            throw new errorHandler_1.ValidationError('ID do post inválido');
        }
        // Check if post exists
        const existingPost = await prismaClient_1.prisma.post.findUnique({
            where: { id: postId }
        });
        if (!existingPost) {
            throw new errorHandler_1.NotFoundError('Post');
        }
        // TODO: Implement new ownership verification design
        // For now, allow deletion (will be restricted by authentication)
        // Delete the post (cascade will handle temporal tables)
        await prismaClient_1.prisma.post.delete({
            where: { id: postId }
        });
    }
    /**
     * Check if a post is ready for approval (has all required attributes)
     * Required attributes: nome, descricao, imagem (precos are optional)
     * Returns approval status and missing attributes
  
     */
    static async checkPostApprovalStatus(postId, userId) {
        if (!postId || typeof postId !== 'string') {
            throw new errorHandler_1.ValidationError('ID do post inválido');
        }
        // Check if post exists
        const post = await prismaClient_1.prisma.post.findUnique({
            where: { id: postId }
        });
        if (!post) {
            throw new errorHandler_1.NotFoundError('Post');
        }
        // TODO: Implement new ownership verification design
        // For now, allow status check (will be restricted by authentication)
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
        const hasDescricao = !!latestDescricao;
        const hasPreco = !!latestPreco;
        const hasImagem = !!latestImagem;
        const imagemAprovada = latestImagem?.imagem?.approved ?? false;
        // Determine what's missing (preco is optional, not required)
        const missing = [];
        if (!hasNome)
            missing.push('nome');
        if (!hasDescricao)
            missing.push('descricao');
        if (!hasImagem)
            missing.push('imagem');
        // Required attributes: nome, descricao, imagem
        const isComplete = hasNome && hasDescricao && hasImagem && imagemAprovada;
        const isForSale = post.a_venda;
        const isRejected = post.reprovado;
        return {
            isComplete,
            isForSale,
            isRejected,
            details: {
                hasNome,
                hasDescricao,
                hasPreco,
                hasImagem,
                imagemAprovada
            },
            missing
        };
    }
}
exports.PostService = PostService;
//# sourceMappingURL=postService.js.map