"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ResourceAuthService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const denunciaService_1 = require("../social/denunciaService");
const socialGraphService_1 = require("../social/socialGraphService");
// Same select for every resource — they all carry these columns.
const AUTH_SELECT = {
    created_by: true,
    visibility: true,
    denuncias: { where: denunciaService_1.DENUNCIA_ATIVA, select: { id: true }, take: 1 },
};
const toAuthRow = (r) => r ? { created_by: r.created_by, visibility: r.visibility, denouncedCount: r.denuncias.length } : null;
const RESOURCES = {
    plantio: {
        label: 'Plantio',
        manageError: 'Você não tem permissão para gerenciar este plantio',
        viewError: 'Você não tem acesso a este plantio',
        fetch: (id) => prismaClient_1.prisma.plantio.findUnique({ where: { id }, select: AUTH_SELECT }).then(toAuthRow),
    },
    colheita: {
        label: 'Colheita',
        manageError: 'Você não tem permissão para gerenciar esta colheita',
        viewError: 'Você não tem acesso a esta colheita',
        fetch: (id) => prismaClient_1.prisma.colheita.findUnique({ where: { id }, select: AUTH_SELECT }).then(toAuthRow),
    },
    processamento: {
        label: 'Processamento',
        manageError: 'Você não tem permissão para gerenciar este processamento',
        viewError: 'Você não tem acesso a este processamento',
        fetch: (id) => prismaClient_1.prisma.processamento.findUnique({ where: { id }, select: AUTH_SELECT }).then(toAuthRow),
    },
    planta: {
        label: 'Planta',
        manageError: 'Você não tem permissão para gerenciar esta planta',
        viewError: 'Você não tem acesso a esta planta',
        fetch: (id) => prismaClient_1.prisma.plantaOuSemente.findUnique({ where: { id }, select: AUTH_SELECT }).then(toAuthRow),
    },
    // Produtos artesanais have no denúncia relation, so we synthesise an AuthRow
    // with denouncedCount 0 (they are never denounce-able for now).
    produto_artesanal: {
        label: 'Produto artesanal',
        manageError: 'Você não tem permissão para gerenciar este produto artesanal',
        viewError: 'Você não tem acesso a este produto artesanal',
        fetch: (id) => prismaClient_1.prisma.produtoArtesanal
            .findUnique({ where: { id }, select: { created_by: true, visibility: true } })
            .then((r) => r ? { created_by: r.created_by, visibility: r.visibility, denouncedCount: 0 } : null),
    },
};
class ResourceAuthService {
    /** Root admins (the `seguranca / gerenciar` grant) can manage/view anything. */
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
    static async canManageRow(userId, row) {
        if (row.created_by === userId)
            return true;
        return this.isRootAdmin(userId);
    }
    static async canViewRow(userId, row) {
        if (row.created_by === userId)
            return true;
        if (await this.isRootAdmin(userId))
            return true;
        if (row.denouncedCount > 0)
            return false; // denounced — hidden from non-owners
        if (await socialGraphService_1.SocialGraphService.isBlocked(userId, row.created_by))
            return false;
        if (row.visibility === 'super_public')
            return true;
        if (row.visibility === 'public')
            return socialGraphService_1.SocialGraphService.isFriend(userId, row.created_by);
        return false; // private
    }
    static async canManage(userId, tipo, id) {
        const row = await RESOURCES[tipo].fetch(id);
        if (!row)
            return false;
        return this.canManageRow(userId, row);
    }
    static async canView(userId, tipo, id) {
        const row = await RESOURCES[tipo].fetch(id);
        if (!row)
            return false;
        return this.canViewRow(userId, row);
    }
    static async assertCanManage(userId, tipo, id) {
        const res = RESOURCES[tipo];
        const row = await res.fetch(id);
        if (!row)
            throw new errorHandler_1.NotFoundError(res.label);
        if (!(await this.canManageRow(userId, row)))
            throw new errorHandler_1.ForbiddenError(res.manageError);
    }
    static async assertCanView(userId, tipo, id) {
        const res = RESOURCES[tipo];
        const row = await res.fetch(id);
        if (!row)
            throw new errorHandler_1.NotFoundError(res.label);
        if (!(await this.canViewRow(userId, row)))
            throw new errorHandler_1.ForbiddenError(res.viewError);
    }
}
exports.ResourceAuthService = ResourceAuthService;
//# sourceMappingURL=resourceAuthService.js.map