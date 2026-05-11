"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireGrant = exports.requireAdmin = void 0;
const prismaClient_1 = require("../prismaClient");
/**
 * Require the authenticated user to hold an active grant for
 * funcionalidade='seguranca' / acesso='gerenciar'.
 *
 * Resolution is done by name lookup at runtime so it stays correct even if
 * the UUIDs change across environments (test DB vs production DB).
 */
const requireAdmin = async (req, res, next) => {
    try {
        if (!req.user) {
            res.status(401).json({
                error: 'Usuário não autenticado',
                details: ['É necessário estar logado'],
            });
            return;
        }
        const user = await prismaClient_1.prisma.usuario.findUnique({
            where: { id: req.user.id },
            select: { id: true, banned: true, deleted_at: true },
        });
        if (!user) {
            res.status(401).json({ error: 'Usuário não encontrado' });
            return;
        }
        if (user.banned || user.deleted_at) {
            res.status(403).json({
                error: 'Acesso negado',
                details: ['Usuário banido ou deletado'],
            });
            return;
        }
        // Resolve the IDs for 'seguranca' + 'gerenciar' by name so the check is
        // environment-agnostic (UUIDs differ between test and production DBs).
        const [funcRow, acessoRow] = await Promise.all([
            prismaClient_1.prisma.funcionalidade.findUnique({ where: { funcionalidade: 'seguranca' } }),
            prismaClient_1.prisma.acesso.findUnique({ where: { acesso: 'gerenciar' } }),
        ]);
        if (!funcRow || !acessoRow) {
            // The seed has not been applied to this environment yet.
            console.error('[adminAuth] funcionalidade "seguranca" or acesso "gerenciar" not found in DB — ' +
                'run the seed section of criacao_das_tabelas.sql');
            res.status(503).json({
                error: 'Configuração de permissões incompleta',
                details: ['Entre em contato com o administrador do sistema'],
            });
            return;
        }
        const grant = await prismaClient_1.prisma.usuarioFuncionalidadeAcesso.findFirst({
            where: {
                usuario_id: user.id,
                funcionalidade_id: funcRow.id,
                acesso_id: acessoRow.id,
                deleted_at: null,
            },
        });
        if (!grant) {
            res.status(403).json({
                error: 'Acesso negado',
                details: ['Permissão de administrador necessária'],
            });
            return;
        }
        next();
    }
    catch (error) {
        console.error('[adminAuth] Erro na verificação de admin:', error);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.requireAdmin = requireAdmin;
/**
 * Build a middleware that checks for any specific funcionalidade+acesso grant.
 * Use this for fine-grained route protection beyond the admin check.
 *
 * Example:
 *   router.delete('/tags/:id', authenticateSession, requireGrant('tags', 'delete'), handler)
 */
const requireGrant = (funcionalidadeName, acessoName) => async (req, res, next) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Usuário não autenticado' });
            return;
        }
        const [funcRow, acessoRow] = await Promise.all([
            prismaClient_1.prisma.funcionalidade.findUnique({ where: { funcionalidade: funcionalidadeName } }),
            prismaClient_1.prisma.acesso.findUnique({ where: { acesso: acessoName } }),
        ]);
        if (!funcRow || !acessoRow) {
            console.error(`[adminAuth] funcionalidade "${funcionalidadeName}" or acesso "${acessoName}" not found`);
            res.status(503).json({ error: 'Configuração de permissões incompleta' });
            return;
        }
        const grant = await prismaClient_1.prisma.usuarioFuncionalidadeAcesso.findFirst({
            where: {
                usuario_id: req.user.id,
                funcionalidade_id: funcRow.id,
                acesso_id: acessoRow.id,
                deleted_at: null,
            },
        });
        if (!grant) {
            res.status(403).json({
                error: 'Acesso negado',
                details: [`Permissão necessária: ${funcionalidadeName}:${acessoName}`],
            });
            return;
        }
        next();
    }
    catch (error) {
        console.error('[adminAuth] Erro na verificação de permissão:', error);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.requireGrant = requireGrant;
//# sourceMappingURL=adminAuth.js.map