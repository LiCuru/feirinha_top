"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ProcessamentoAuthService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const socialGraphService_1 = require("../social/socialGraphService");
const denunciaService_1 = require("../social/denunciaService");
/**
 * Authorization helper for processamento (seed-processing record). Mirrors
 * ColheitaAuthService — owner or root-admin may manage; viewing follows the same
 * private / public (friends) / super_public tiers.
 */
class ProcessamentoAuthService {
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
    static async canManage(usuarioId, processamentoId) {
        const proc = await prismaClient_1.prisma.processamento.findUnique({
            where: { id: processamentoId },
            select: { created_by: true },
        });
        if (!proc)
            return false;
        if (proc.created_by === usuarioId)
            return true;
        return this.isRootAdmin(usuarioId);
    }
    static async canView(usuarioId, processamentoId) {
        const proc = await prismaClient_1.prisma.processamento.findUnique({
            where: { id: processamentoId },
            select: {
                created_by: true, visibility: true,
                denuncias: { where: denunciaService_1.DENUNCIA_ATIVA, select: { id: true }, take: 1 },
            },
        });
        if (!proc)
            return false;
        if (proc.created_by === usuarioId)
            return true;
        if (await this.isRootAdmin(usuarioId))
            return true;
        if (proc.denuncias.length > 0)
            return false; // denounced (derived)
        if (await socialGraphService_1.SocialGraphService.isBlocked(usuarioId, proc.created_by))
            return false;
        if (proc.visibility === 'super_public')
            return true;
        if (proc.visibility === 'public')
            return socialGraphService_1.SocialGraphService.isFriend(usuarioId, proc.created_by);
        return false; // private
    }
    static async assertCanManage(usuarioId, processamentoId) {
        const exists = await prismaClient_1.prisma.processamento.findUnique({ where: { id: processamentoId }, select: { id: true } });
        if (!exists)
            throw new errorHandler_1.NotFoundError('Processamento');
        if (!(await this.canManage(usuarioId, processamentoId))) {
            throw new errorHandler_1.ForbiddenError('Você não tem permissão para gerenciar este processamento');
        }
    }
    static async assertCanView(usuarioId, processamentoId) {
        const exists = await prismaClient_1.prisma.processamento.findUnique({ where: { id: processamentoId }, select: { id: true } });
        if (!exists)
            throw new errorHandler_1.NotFoundError('Processamento');
        if (!(await this.canView(usuarioId, processamentoId))) {
            throw new errorHandler_1.ForbiddenError('Você não tem acesso a este processamento');
        }
    }
}
exports.ProcessamentoAuthService = ProcessamentoAuthService;
//# sourceMappingURL=processamentoAuthService.js.map