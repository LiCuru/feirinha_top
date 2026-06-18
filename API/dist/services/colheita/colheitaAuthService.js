"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ColheitaAuthService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const denunciaService_1 = require("../social/denunciaService");
const socialGraphService_1 = require("../social/socialGraphService");
/**
 * Authorization helper for colheita (harvest record). Mirrors PlantioAuthService.
 */
class ColheitaAuthService {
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
    static async canManage(usuarioId, colheitaId) {
        const colheita = await prismaClient_1.prisma.colheita.findUnique({
            where: { id: colheitaId },
            select: { created_by: true },
        });
        if (!colheita)
            return false;
        if (colheita.created_by === usuarioId)
            return true;
        return this.isRootAdmin(usuarioId);
    }
    static async canView(usuarioId, colheitaId) {
        const colheita = await prismaClient_1.prisma.colheita.findUnique({
            where: { id: colheitaId },
            select: { created_by: true, visibility: true, denuncias: { where: denunciaService_1.DENUNCIA_ATIVA, select: { id: true }, take: 1 } },
        });
        if (!colheita)
            return false;
        if (colheita.created_by === usuarioId)
            return true;
        if (await this.isRootAdmin(usuarioId))
            return true;
        if (colheita.denuncias.length > 0)
            return false; // denounced (derived)
        if (await socialGraphService_1.SocialGraphService.isBlocked(usuarioId, colheita.created_by))
            return false;
        if (colheita.visibility === 'super_public')
            return true;
        if (colheita.visibility === 'public')
            return socialGraphService_1.SocialGraphService.isFriend(usuarioId, colheita.created_by);
        return false; // private
    }
    static async assertCanManage(usuarioId, colheitaId) {
        const exists = await prismaClient_1.prisma.colheita.findUnique({ where: { id: colheitaId }, select: { id: true } });
        if (!exists)
            throw new errorHandler_1.NotFoundError('Colheita');
        if (!(await this.canManage(usuarioId, colheitaId))) {
            throw new errorHandler_1.ForbiddenError('Você não tem permissão para gerenciar esta colheita');
        }
    }
    static async assertCanView(usuarioId, colheitaId) {
        const exists = await prismaClient_1.prisma.colheita.findUnique({ where: { id: colheitaId }, select: { id: true } });
        if (!exists)
            throw new errorHandler_1.NotFoundError('Colheita');
        if (!(await this.canView(usuarioId, colheitaId))) {
            throw new errorHandler_1.ForbiddenError('Você não tem acesso a esta colheita');
        }
    }
}
exports.ColheitaAuthService = ColheitaAuthService;
//# sourceMappingURL=colheitaAuthService.js.map