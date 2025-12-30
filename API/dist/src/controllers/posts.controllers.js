"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.deletePost = exports.updatePost = exports.getPostById = exports.getMyPosts = exports.getPosts = exports.createPost = void 0;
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
        const { nome, preco, descricao, tipo } = req.body;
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
            preco,
            descricao,
            tipo,
            userId: req.user.id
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
        const parseBoolean = (value) => {
            if (Array.isArray(value)) {
                if (value.length === 0)
                    return undefined;
                return parseBoolean(value[0]);
            }
            if (typeof value !== 'string')
                return undefined;
            const normalized = value.trim().toLowerCase();
            if (['true', '1', 'yes', 'y'].includes(normalized))
                return true;
            if (['false', '0', 'no', 'n'].includes(normalized))
                return false;
            return undefined;
        };
        const excludeDireitaParam = parseBoolean((req.query.excludeDireita ?? req.query.exclude_direita ?? req.query.semDireita ?? req.query.sem_direita));
        const posts = await postService_1.PostService.getPosts({
            excludeRightWing: excludeDireitaParam === true
        });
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
 * GET /posts/:id
 */
const getPostById = async (req, res) => {
    try {
        const { id } = req.params;
        const postId = parseInt(id, 10);
        const post = await postService_1.PostService.getPostById(postId);
        res.json(post);
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.getPostById = getPostById;
/**
 * Update a post
 * PUT /posts/:id
 */
const updatePost = async (req, res) => {
    try {
        const { id } = req.params;
        const { nome, preco, descricao } = req.body;
        const postId = parseInt(id, 10);
        if (!req.user) {
            res.status(401).json({ error: 'Usuário não autenticado.' });
            return;
        }
        const post = await postService_1.PostService.updatePost(postId, req.user.id, {
            nome,
            preco,
            descricao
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
 * DELETE /posts/:id
 */
const deletePost = async (req, res) => {
    try {
        const { id } = req.params;
        const postId = parseInt(id, 10);
        if (!req.user) {
            res.status(401).json({ error: 'Usuário não autenticado.' });
            return;
        }
        await postService_1.PostService.deletePost(postId, req.user.id);
        res.json({ message: 'Post deletado com sucesso' });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.deletePost = deletePost;
//# sourceMappingURL=posts.controllers.js.map