"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GrupoAuthService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const accessGrantService_1 = require("../security/accessGrantService");
/**
 * Authorization helper for grupo operations.
 *
 * A user "can manage" a grupo when one of these is true:
 *  - they are the creator (grupo.created_by === userId)
 *  - they hold an active grupo-level grant of `grupos / manage` for this grupo
 *  - they hold a system-level `admin / manage` grant (root admin)
 *
 * "Can view" is broader: any non-deleted active grupo-level grant on the grupo
 * is enough, in addition to the manage cases above.
 */
class GrupoAuthService {
    static async getRootIds() {
        const [f, a] = await Promise.all([
            prismaClient_1.prisma.funcionalidade.findFirst({ where: { funcionalidade: 'admin' }, select: { id: true } }),
            prismaClient_1.prisma.acesso.findFirst({ where: { acesso: 'manage' }, select: { id: true } }),
        ]);
        if (!f || !a)
            return null;
        return { admin: f.id, manage: a.id };
    }
    static async getGruposManageIds() {
        const [f, a] = await Promise.all([
            prismaClient_1.prisma.funcionalidade.findFirst({ where: { funcionalidade: 'grupos' }, select: { id: true } }),
            prismaClient_1.prisma.acesso.findFirst({ where: { acesso: 'manage' }, select: { id: true } }),
        ]);
        if (!f || !a)
            return null;
        return { funcionalidadeId: f.id, acessoId: a.id };
    }
    static async isRootAdmin(usuarioId) {
        const ids = await this.getRootIds();
        if (!ids)
            return false;
        const grant = await prismaClient_1.prisma.usuarioFuncionalidadeAcesso.findFirst({
            where: { usuario_id: usuarioId, funcionalidade_id: ids.admin, acesso_id: ids.manage, deleted_at: null },
            select: { id: true },
        });
        return grant !== null;
    }
    static async canManage(usuarioId, grupoId) {
        const grupo = await prismaClient_1.prisma.grupo.findUnique({
            where: { id: grupoId },
            select: { created_by: true },
        });
        if (!grupo)
            return false;
        if (grupo.created_by === usuarioId)
            return true;
        if (await this.isRootAdmin(usuarioId))
            return true;
        const ids = await this.getGruposManageIds();
        if (!ids)
            return false;
        return accessGrantService_1.AccessGrantService.userHasGrupoAccess(grupoId, usuarioId, ids.funcionalidadeId, ids.acessoId);
    }
    static async canView(usuarioId, grupoId) {
        if (await this.canManage(usuarioId, grupoId))
            return true;
        const anyGrant = await prismaClient_1.prisma.grupoUsuarioFuncionalidadeAcesso.findFirst({
            where: { grupo_id: grupoId, usuario_id: usuarioId, deleted_at: null },
            select: { id: true },
        });
        return anyGrant !== null;
    }
    static async assertCanManage(usuarioId, grupoId) {
        const grupo = await prismaClient_1.prisma.grupo.findUnique({ where: { id: grupoId }, select: { id: true } });
        if (!grupo)
            throw new errorHandler_1.NotFoundError('Grupo');
        if (!(await this.canManage(usuarioId, grupoId))) {
            throw new errorHandler_1.ForbiddenError('Você não tem permissão para gerenciar este grupo');
        }
    }
    static async assertCanView(usuarioId, grupoId) {
        const grupo = await prismaClient_1.prisma.grupo.findUnique({ where: { id: grupoId }, select: { id: true } });
        if (!grupo)
            throw new errorHandler_1.NotFoundError('Grupo');
        if (!(await this.canView(usuarioId, grupoId))) {
            throw new errorHandler_1.ForbiddenError('Você não tem acesso a este grupo');
        }
    }
}
exports.GrupoAuthService = GrupoAuthService;
//# sourceMappingURL=grupoAuthService.js.map