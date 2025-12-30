"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireAdmin = void 0;
const prismaClient_1 = require("../prismaClient");
/**
 * Middleware to check if authenticated user has admin role
 */
const requireAdmin = async (req, res, next) => {
    try {
        if (!req.user) {
            res.status(401).json({
                error: 'Usuário não autenticado',
                details: ['É necessário estar logado']
            });
            return;
        }
        // Get user's role from database
        const user = await prismaClient_1.prisma.usuario.findUnique({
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
    }
    catch (error) {
        console.error('Erro na verificação de admin:', error);
        res.status(500).json({
            error: 'Erro interno do servidor'
        });
        return;
    }
};
exports.requireAdmin = requireAdmin;
//# sourceMappingURL=adminAuth.js.map