"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PlantaAuthService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
/**
 * Authorization helper for planta_ou_semente.
 *
 * canManage: only the creator (and root admin) can edit/delete/toggle visibility.
 * canView:   creator always; everyone else only when public AND not denounced.
 *            (LGPD-aligned: privacy by default; explicit opt-in to share.)
 */
class PlantaAuthService {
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
    static async canManage(usuarioId, plantaId) {
        const planta = await prismaClient_1.prisma.plantaOuSemente.findUnique({
            where: { id: plantaId },
            select: { created_by: true },
        });
        if (!planta)
            return false;
        if (planta.created_by === usuarioId)
            return true;
        return this.isRootAdmin(usuarioId);
    }
    static async canView(usuarioId, plantaId) {
        const planta = await prismaClient_1.prisma.plantaOuSemente.findUnique({
            where: { id: plantaId },
            select: { created_by: true, public: true, denounced: true },
        });
        if (!planta)
            return false;
        if (planta.created_by === usuarioId)
            return true;
        if (await this.isRootAdmin(usuarioId))
            return true;
        return planta.public && !planta.denounced;
    }
    static async assertCanManage(usuarioId, plantaId) {
        const exists = await prismaClient_1.prisma.plantaOuSemente.findUnique({ where: { id: plantaId }, select: { id: true } });
        if (!exists)
            throw new errorHandler_1.NotFoundError('Planta');
        if (!(await this.canManage(usuarioId, plantaId))) {
            throw new errorHandler_1.ForbiddenError('Você não tem permissão para gerenciar esta planta');
        }
    }
    static async assertCanView(usuarioId, plantaId) {
        const exists = await prismaClient_1.prisma.plantaOuSemente.findUnique({ where: { id: plantaId }, select: { id: true } });
        if (!exists)
            throw new errorHandler_1.NotFoundError('Planta');
        if (!(await this.canView(usuarioId, plantaId))) {
            throw new errorHandler_1.ForbiddenError('Você não tem acesso a esta planta');
        }
    }
}
exports.PlantaAuthService = PlantaAuthService;
//# sourceMappingURL=plantaAuthService.js.map