import { Request, Response, NextFunction } from 'express';
import { prisma } from '../prismaClient';

/**
 * Middleware to check if authenticated user has admin role
 */
export const requireAdmin = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        if (!req.user) {
            res.status(401).json({ 
                error: 'Usuário não autenticado',
                details: ['É necessário estar logado']
            });
            return;
        }

        // Get user's role from database
        const user = await prisma.usuario.findUnique({
            where: { id: req.user.id },
            select: { role: true, banned: true, deleted_at: true }
        });

        if (!user) {
            res.status(401).json({ 
                error: 'Usuário não encontrado'
            });
            return;
        }

        if (user.banned || user.deleted_at) {
            res.status(403).json({ 
                error: 'Acesso negado',
                details: ['Usuário banido ou deletado']
            });
            return;
        }

        if (user.role !== 'admin') {
            res.status(403).json({ 
                error: 'Acesso negado',
                details: ['Apenas administradores podem acessar este recurso']
            });
            return;
        }

        next();
    } catch (error) {
        console.error('Erro na verificação de admin:', error);
        res.status(500).json({ 
            error: 'Erro interno do servidor' 
        });
        return;
    }
};
