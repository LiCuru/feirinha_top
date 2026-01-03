// src/controllers/posts.controllers.ts
import { Request, Response } from 'express';
import { PostService } from '../services/postService';
import { handleServiceError } from '../utils/errorHandler';
// Import to ensure type declarations are loaded
import '../middleware/sessionAuth';

/**
 * Create a new post
 * POST /posts
 */
export const createPost = async (req: Request, res: Response): Promise<void> => {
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

    const post = await PostService.createPost({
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
  } catch (error) {
    handleServiceError(error, res);
  }
};

/**
 * Get all posts with their latest values (public marketplace)
 * GET /posts
 */
export const getPosts = async (req: Request, res: Response): Promise<void> => {
  try {
    const posts = await PostService.getPosts();
    res.json(posts);
  } catch (error) {
    handleServiceError(error, res);
  }
};

/**
 * Get authenticated user's posts only
 * GET /posts/my
 */
export const getMyPosts = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ error: 'Usuário não autenticado.' });
      return;
    }

    const posts = await PostService.getMyPosts(req.user.id);
    res.json(posts);
  } catch (error) {
    handleServiceError(error, res);
  }
};

/**
 * Get a specific post by ID
 * GET /posts/:postId
 */
export const getPostById = async (req: Request, res: Response): Promise<void> => {
  try {
    const { postId } = req.params;
    const id = parseInt(postId, 10);

    if (isNaN(id) || id <= 0) {
      res.status(400).json({ error: 'ID do post inválido' });
      return;
    }

    const post = await PostService.getPostById(id);
    res.json(post);
  } catch (error) {
    handleServiceError(error, res);
  }
};

/**
 * Update a post
 * PUT /posts/:postId
 */
export const updatePost = async (req: Request, res: Response): Promise<void> => {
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

    const post = await PostService.updatePost(id, req.user.id, {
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
  } catch (error) {
    handleServiceError(error, res);
  }
};

/**
 * Delete a post
 * DELETE /posts/:postId
 */
export const deletePost = async (req: Request, res: Response): Promise<void> => {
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

    await PostService.deletePost(id, req.user.id);

    res.json({ message: 'Post deletado com sucesso' });
  } catch (error) {
    handleServiceError(error, res);
  }
};

/**
 * Check post approval status
 * GET /posts/:postId/approval-status
 * Requires authentication and ownership verification
 */
export const getPostApprovalStatus = async (req: Request, res: Response): Promise<void> => {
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

    const status = await PostService.checkPostApprovalStatus(id, req.user.id);

    res.json({
      post_id: id,
      ...status
    });
  } catch (error) {
    handleServiceError(error, res);
  }
};
