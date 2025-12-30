// OWNERSHIP MIDDLEWARE DISABLED - Product functionality moved to posts
// This middleware is disabled because products no longer exist in the schema

/*
import { Request, Response, NextFunction } from 'express';
import { prisma } from '../prismaClient';

// Ensures the requester is authenticated and owns the product specified by :id param
export const requireProductOwnership = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ error: 'Não autenticado' });
      return;
    }
    const productId = parseInt(req.params.id, 10);
    if (isNaN(productId) || productId <= 0) {
      res.status(400).json({ error: 'ID inválido' });
      return;
    }
    const produto = await prisma.produto.findUnique({ where: { id: productId } });
    if (!produto) {
      res.status(404).json({ error: 'Produto não encontrado.' });
      return;
    }
    if (produto.usuario_id !== req.user.id) {
      res.status(403).json({ error: 'Acesso negado' });
      return;
    }
    (req as any).produto = produto;
    next();
  } catch (err) {
    console.error('Ownership check error:', err);
    res.status(500).json({ error: 'Erro interno do servidor.' });
  }
};

// Middleware to ensure the :id user param matches authenticated user (for /produtosPorUsuario/:id if retained)
export const requireSameUserParam = (req: Request, res: Response, next: NextFunction): void => {
  if (!req.user) {
    res.status(401).json({ error: 'Não autenticado' });
    return;
  }
  const userId = parseInt(req.params.id, 10);
  if (isNaN(userId) || userId <= 0) {
    res.status(400).json({ error: 'ID do usuário inválido' });
    return;
  }
  if (userId !== req.user.id) {
    res.status(403).json({ error: 'Acesso negado' });
    return;
  }
  next();
};

// Helper endpoint controller for /me/produtos
export const listMyProdutosHandler = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ error: 'Não autenticado' });
      return;
    }
    const produtos = await prisma.produto.findMany({
      where: { usuario_id: req.user.id },
      orderBy: { id: 'asc' }
    });
    res.json(produtos);
  } catch (err) {
    console.error('Error listing user products:', err);
    res.status(500).json({ error: 'Erro interno do servidor.' });
  }
};

// Ownership check for routes where product id comes in the body (e.g. image uploads)
export const requireProductOwnershipFromBody = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ error: 'Não autenticado' });
      return;
    }
    const rawId = (req.body && (req.body.produto_id || req.body.product_id));
    const productId = parseInt(rawId, 10);
    if (isNaN(productId) || productId <= 0) {
      res.status(400).json({ error: 'ID inválido' });
      return;
    }
    const produto = await prisma.produto.findUnique({ where: { id: productId } });
    if (!produto) {
      res.status(404).json({ error: 'Produto não encontrado.' });
      return;
    }
    if (produto.usuario_id !== req.user.id) {
      res.status(403).json({ error: 'Acesso negado' });
      return;
    }
    (req as any).produto = produto;
    next();
  } catch (err) {
    console.error('Ownership (body) check error:', err);
    res.status(500).json({ error: 'Erro interno do servidor.' });
  }
};
*/

// Re-import types for placeholder functions
import { Request, Response, NextFunction } from 'express';

// Placeholder functions for backward compatibility
export const requireProductOwnership = (req: Request, res: Response, next: NextFunction) => {
  res.status(501).json({ error: 'Product functionality has been moved to posts' });
};

export const listMyProdutosHandler = (req: Request, res: Response) => {
  res.status(501).json({ error: 'Product functionality has been moved to posts' });
};

export const requireProductOwnershipFromBody = (req: Request, res: Response, next: NextFunction) => {
  res.status(501).json({ error: 'Product functionality has been moved to posts' });
};

export const requireSameUserParam = (req: Request, res: Response, next: NextFunction) => {
  // This function is still valid - ensures user can only access their own data
  if (!req.user) {
    res.status(401).json({ error: 'Não autenticado' });
    return;
  }
  
  const paramUserId = req.params.userId || req.params.id;
  if (!paramUserId || parseInt(paramUserId, 10) !== req.user.id) {
    res.status(403).json({ error: 'Acesso negado' });
    return;
  }
  
  next();
};
