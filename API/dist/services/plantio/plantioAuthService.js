"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PlantioAuthService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
/**
 * Authorization helper for plantio (planting record).
 *
 * canManage: only the creator (and root admin) can edit/delete/toggle visibility.
 * canView:   creator always; everyone else only when public AND not denounced.
 *            (LGPD-aligned: privacy by default; explicit opt-in to share.)
 */
class PlantioAuthService {
    static async isRootAdmin(usuarioId) {
        const [f, a] = await Promise.all([
            prismaClient_1.prisma.funcionalidade.findFirst({ where: { funcionalidade: 'admin' }, select: { id: true } }),
            prismaClient_1.prisma.acesso.findFirst({ where: { acesso: 'manage' }, select: { id: true } }),
        ]);
        if (!f || !a)
            return false;
        const grant = await prismaClient_1.prisma.usuarioFuncionalidadeAcesso.findFirst({
            where: { usuario_id: usuarioId, funcionalidade_id: f.id, acesso_id: a.id, deleted_at: null },
            select: { id: true },
        });
        return grant !== null;
    }
    static async canManage(usuarioId, plantioId) {
        const plantio = await prismaClient_1.prisma.plantio.findUnique({
            where: { id: plantioId },
            select: { created_by: true },
        });
        if (!plantio)
            return false;
        if (plantio.created_by === usuarioId)
            return true;
        return this.isRootAdmin(usuarioId);
    }
    static async canView(usuarioId, plantioId) {
        const plantio = await prismaClient_1.prisma.plantio.findUnique({
            where: { id: plantioId },
            select: { created_by: true, public: true, denounced: true },
        });
        if (!plantio)
            return false;
        if (plantio.created_by === usuarioId)
            return true;
        if (await this.isRootAdmin(usuarioId))
            return true;
        return plantio.public && !plantio.denounced;
    }
    static async assertCanManage(usuarioId, plantioId) {
        const exists = await prismaClient_1.prisma.plantio.findUnique({ where: { id: plantioId }, select: { id: true } });
        if (!exists)
            throw new errorHandler_1.NotFoundError('Plantio');
        if (!(await this.canManage(usuarioId, plantioId))) {
            throw new errorHandler_1.ForbiddenError('Você não tem permissão para gerenciar este plantio');
        }
    }
    static async assertCanView(usuarioId, plantioId) {
        const exists = await prismaClient_1.prisma.plantio.findUnique({ where: { id: plantioId }, select: { id: true } });
        if (!exists)
            throw new errorHandler_1.NotFoundError('Plantio');
        if (!(await this.canView(usuarioId, plantioId))) {
            throw new errorHandler_1.ForbiddenError('Você não tem acesso a este plantio');
        }
    }
}
exports.PlantioAuthService = PlantioAuthService;
//# sourceMappingURL=plantioAuthService.js.map