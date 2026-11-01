"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ResourceAuthService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const denunciaService_1 = require("../social/denunciaService");
const socialGraphService_1 = require("../social/socialGraphService");
const grupoAuthService_1 = require("../grupo/grupoAuthService");
// Same select for every resource — they all carry these columns.
const AUTH_SELECT = {
    created_by: true,
    visibility: true,
    grupo_id: true,
    deleted_at: true,
    denuncias: { where: denunciaService_1.DENUNCIA_ATIVA, select: { id: true }, take: 1 },
};
const toAuthRow = (r) => r ? { created_by: r.created_by, visibility: r.visibility, grupo_id: r.grupo_id, deleted: r.deleted_at !== null, denouncedCount: r.denuncias.length } : null;
const RESOURCES = {
    atividade: {
        label: 'Atividade',
        manageError: 'Você não tem permissão para gerenciar esta atividade',
        viewError: 'Você não tem acesso a esta atividade',
        fetch: (id) => prismaClient_1.prisma.atividade.findUnique({ where: { id }, select: AUTH_SELECT }).then(toAuthRow),
    },
    planta: {
        label: 'Planta',
        manageError: 'Você não tem permissão para gerenciar esta planta',
        viewError: 'Você não tem acesso a esta planta',
        fetch: (id) => prismaClient_1.prisma.plantaOuSemente.findUnique({ where: { id }, select: AUTH_SELECT }).then(toAuthRow),
    },
    // Produtos artesanais have no denúncia relation, so we synthesise an AuthRow
    // with denouncedCount 0 (they are never denounce-able for now). grupo_id is
    // real since 2026-09-01: produtos do grupo são co-geridos como plantas.
    produto_artesanal: {
        label: 'Produto artesanal',
        manageError: 'Você não tem permissão para gerenciar este produto artesanal',
        viewError: 'Você não tem acesso a este produto artesanal',
        fetch: (id) => prismaClient_1.prisma.produtoArtesanal
            .findUnique({ where: { id }, select: { created_by: true, visibility: true, grupo_id: true, deleted_at: true } })
            .then((r) => r ? { created_by: r.created_by, visibility: r.visibility, grupo_id: r.grupo_id, deleted: r.deleted_at !== null, denouncedCount: 0 } : null),
    },
};
class ResourceAuthService {
    /** Root admins (the `seguranca / gerenciar` grant) can VIEW anything (moderation); managing is not theirs. */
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
        // Lens: records attached to a grupo are managed COLLECTIVELY — any
        // member with the grupo's `producao / gerenciar` grant (or a grupo
        // manager/creator) co-manages them regardless of who created them.
        // `semRaiz`: the platform root admin used to pass here (and via the
        // grupo canManage shortcut); since 2026-10-31 it does not — the
        // "Clique para ver a produção" card of another grupo opened with
        // edit controls for the root account, which is a permission hole.
        if (row.grupo_id)
            return grupoAuthService_1.GrupoAuthService.hasGrupoGrant(userId, row.grupo_id, 'producao', 'gerenciar', { semRaiz: true });
        return false;
    }
    /**
     * `userId: null` = visitante deslogado (vitrine pública). Para ele só o
     * degrau public abre — sem dono, sem admin, sem grupo — e conteúdo
     * denunciado continua escondido. É o que permite os links de proveniência
     * (atividade) dos anúncios, promovidos a public ao vincular, abrirem na
     * área deslogada.
     */
    static async canViewRow(userId, row) {
        // Dona, raiz e membro com `producao / visualizar`: vêem por direito.
        if (await this.isInsiderRow(userId, row))
            return true;
        // Apagado enquanto era público: para quem não é dona/grupo/admin, sumiu.
        // (Sem isto o link público — inclusive deslogado — seguia servindo o
        // registro que a dona excluiu.)
        if (row.deleted)
            return false;
        if (row.denouncedCount > 0)
            return false; // denounced — hidden from non-owners
        if (userId && await socialGraphService_1.SocialGraphService.isBlocked(userId, row.created_by))
            return false;
        return row.visibility === 'public'; // private → só as portas acima
    }
    /**
     * "De dentro de casa" (2026-10-31): dona, raiz da plataforma (moderação)
     * ou membro do grupo dono com `producao / visualizar`. É a porta de quem
     * vê o registro por DIREITO, não por ele ser público. Serve para decidir
     * o que o detalhe mostra de autoria: quem é de dentro vê o `@` de quem
     * postou cada foto e anotação; quem é de fora (visitante, outra conta num
     * registro público) vê o grupo como autor de tudo — o `@` de um membro
     * não vaza pela produção do grupo, mesmo com o perfil dele privado.
     */
    static async isInsiderRow(userId, row) {
        if (!userId)
            return false;
        if (row.created_by === userId)
            return true;
        if (await this.isRootAdmin(userId))
            return true;
        if (row.grupo_id && await grupoAuthService_1.GrupoAuthService.hasGrupoGrant(userId, row.grupo_id, 'producao', 'visualizar'))
            return true;
        return false;
    }
    static async isInsider(userId, tipo, id) {
        const row = await RESOURCES[tipo].fetch(id);
        if (!row)
            return false;
        return this.isInsiderRow(userId, row);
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