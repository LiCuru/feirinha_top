"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PlantioAuthService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const denunciaService_1 = require("../social/denunciaService");
const socialGraphService_1 = require("../social/socialGraphService");
/**
 * Authorization helper for plantio (planting record). Same visibility-aware
 * logic as PlantaAuthService — see there for the visibility-tier semantics.
 */
class PlantioAuthService {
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
            select: { created_by: true, visibility: true, denuncias: { where: denunciaService_1.DENUNCIA_ATIVA, select: { id: true }, take: 1 } },
        });
        if (!plantio)
            return false;
        if (plantio.created_by === usuarioId)
            return true;
        if (await this.isRootAdmin(usuarioId))
            return true;
        if (plantio.denuncias.length > 0)
            return false; // denounced (derived)
        if (await socialGraphService_1.SocialGraphService.isBlocked(usuarioId, plantio.created_by))
            return false;
        if (plantio.visibility === 'super_public')
            return true;
        if (plantio.visibility === 'public')
            return socialGraphService_1.SocialGraphService.isFriend(usuarioId, plantio.created_by);
        return false; // private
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