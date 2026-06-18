"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PlantaAuthService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const socialGraphService_1 = require("../social/socialGraphService");
const denunciaService_1 = require("../social/denunciaService");
/**
 * Authorization helper for planta_ou_semente.
 *
 * canManage: only the creator (and root admin) can edit/delete/toggle visibility.
 * canView:   visibility-aware (LGPD-aligned: privacy by default).
 *   - private      → only the creator
 *   - public       → creator + friends (mutual followers); blocked users excluded
 *   - super_public → anyone except blocked users
 *   Denounced content is hidden from non-owners regardless of visibility.
 */
class PlantaAuthService {
    static async isRootAdmin(usuarioId) {
        const [f, a] = await Promise.all([
            prismaClient_1.prisma.funcionalidade.findFirst({ where: { funcionalidade: 'seguranca' }, select: { id: true } }),
            prismaClient_1.prisma.acesso.findFirst({ where: { acesso: 'gerenciar' }, select: { id: true } }),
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
            select: { created_by: true, visibility: true, denuncias: { where: denunciaService_1.DENUNCIA_ATIVA, select: { id: true }, take: 1 } },
        });
        if (!planta)
            return false;
        if (planta.created_by === usuarioId)
            return true;
        if (await this.isRootAdmin(usuarioId))
            return true;
        if (planta.denuncias.length > 0)
            return false; // denounced (derived)
        // Either side blocking the other hides content from the viewer.
        if (await socialGraphService_1.SocialGraphService.isBlocked(usuarioId, planta.created_by))
            return false;
        if (planta.visibility === 'super_public')
            return true;
        if (planta.visibility === 'public')
            return socialGraphService_1.SocialGraphService.isFriend(usuarioId, planta.created_by);
        return false; // private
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