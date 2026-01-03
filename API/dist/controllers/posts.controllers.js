"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getPostApprovalStatus = exports.deletePost = exports.updatePost = exports.getPostById = exports.getMyPosts = exports.getPosts = exports.createPost = void 0;
const postService_1 = require("../services/postService");
const errorHandler_1 = require("../utils/errorHandler");
// Import to ensure type declarations are loaded
require("../middleware/sessionAuth");
/**
 * Create a new post
 * POST /posts
 */
const createPost = async (req, res) => {
    try {
        const { nome, preco_final, preco_produtor, descricao, produto_id, unidade_id, grupo_vendedor_id, quantidade } = req.body;
        // Get user ID from authenticated session
        if (!req.user) {
            res.status(401).json({
                error: 'Usuário não autenticado',
                details: ['É necessário estar logado para criar um post']
            });
            return;
        }
        const post = await postService_1.PostService.createPost({
            nome,
            preco_final,
            preco_produtor,
            descricao,
            produto_id,
            unidade_id,
            userId: req.user.id,
            grupo_vendedor_id,
            quantidade
        });
        res.status(201).json({
            message: 'Post criado com sucesso',
            post
        });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.createPost = createPost;
/**
 * Get all posts with their latest values (public marketplace)
 * GET /posts
 */
const getPosts = async (req, res) => {
    try {
        const posts = await postService_1.PostService.getPosts();
        res.json(posts);
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.getPosts = getPosts;
/**
 * Get authenticated user's posts only
 * GET /posts/my
 */
const getMyPosts = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Usuário não autenticado.' });
            return;
        }
        const posts = await postService_1.PostService.getMyPosts(req.user.id);
        res.json(posts);
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.getMyPosts = getMyPosts;
/**
 * Get a specific post by ID
 * GET /posts/:postId
 */
const getPostById = async (req, res) => {
    try {
        const { postId } = req.params;
        const id = parseInt(postId, 10);
        if (isNaN(id) || id <= 0) {
            res.status(400).json({ error: 'ID do post inválido' });
            return;
        }
        const post = await postService_1.PostService.getPostById(id);
        res.json(post);
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.getPostById = getPostById;
/**
 * Update a post
 * PUT /posts/:postId
 */
const updatePost = async (req, res) => {
    try {
        const { postId } = req.params;
        const { nome, preco_final, preco_produtor, descricao, quantidade, a_venda } = req.body;
        const id = parseInt(postId, 10);
        if (isNaN(id) || id <= 0) {
            res.status(400).json({ error: 'ID do post inválido' });
            return;
        }
        if (!req.user) {
            res.status(401).json({ error: 'Usuário não autenticado.' });
            return;
        }
        const post = await postService_1.PostService.updatePost(id, req.user.id, {
            nome,
            preco_final,
            preco_produtor,
            descricao,
            quantidade,
            a_venda
        });
        res.json({
            message: 'Post atualizado com sucesso',
            post
        });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.updatePost = updatePost;
/**
 * Delete a post
 * DELETE /posts/:postId
 */
const deletePost = async (req, res) => {
    try {
        const { postId } = req.params;
        const id = parseInt(postId, 10);
        if (isNaN(id) || id <= 0) {
            res.status(400).json({ error: 'ID do post inválido' });
            return;
        }
        if (!req.user) {
            res.status(401).json({ error: 'Usuário não autenticado.' });
            return;
        }
        await postService_1.PostService.deletePost(id, req.user.id);
        res.json({ message: 'Post deletado com sucesso' });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.deletePost = deletePost;
/**
 * Check post approval status
 * GET /posts/:postId/approval-status
 * Requires authentication and ownership verification
 */
const getPostApprovalStatus = async (req, res) => {
    try {
        const { postId } = req.params;
        const id = parseInt(postId, 10);
        if (isNaN(id) || id <= 0) {
            res.status(400).json({ error: 'ID do post inválido' });
            return;
        }
        if (!req.user) {
            res.status(401).json({ error: 'Usuário não autenticado.' });
            return;
        }
        const status = await postService_1.PostService.checkPostApprovalStatus(id, req.user.id);
        res.json({
            post_id: id,
            ...status
        });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.getPostApprovalStatus = getPostApprovalStatus;
//# sourceMappingURL=posts.controllers.js.map