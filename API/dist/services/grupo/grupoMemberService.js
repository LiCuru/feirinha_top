"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GrupoMemberService = exports.GROUP_FUNCIONALIDADES = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const grupoAuthService_1 = require("./grupoAuthService");
/**
 * Funcionalidades that may be granted at the grupo level. `seguranca` and
 * `compliance` are platform-scoped and never group-grantable.
 */
exports.GROUP_FUNCIONALIDADES = [
    'plantas', 'pessoas', 'produtos', 'financeiro', 'perfil',
    // Delivery hand-off surfaces — paired with the `entregar` acesso they let
    // a member check out the grupo's orders of one frete_metodo; `gerenciar`
    // additionally unlocks the delivery history + payout totals.
    'entrega_local', 'entrega_correios', 'entrega_retirada',
];
/**
 * Member access management for a single grupo.
 *
 * Authorization:
 *  - Read endpoints (listMembers, listGrants, searchUsers) require canView.
 *  - Write endpoints (grant, revoke) require canManage.
 *
 * Only the funcionalidades in GROUP_FUNCIONALIDADES can be granted at the grupo
 * level — platform-scoped permissions (`seguranca`, `compliance`) are reserved
 * and assignable only through the seed/admin-creation tooling.
 */
class GrupoMemberService {
    static assertGroupGrantable(funcionalidadeName) {
        if (!exports.GROUP_FUNCIONALIDADES.includes(funcionalidadeName)) {
            throw new errorHandler_1.ForbiddenError(`A funcionalidade "${funcionalidadeName}" não pode ser concedida em um grupo. `
                + `Permitidas: ${exports.GROUP_FUNCIONALIDADES.join(', ')}.`);
        }
    }
    /**
     * List the grupo's members (creator + any user with at least one active
     * grupo-level grant), each with the array of their active grants.
     */
    static async listMembers(viewerId, grupoId) {
        await grupoAuthService_1.GrupoAuthService.assertCanView(viewerId, grupoId);
        const grupo = await prismaClient_1.prisma.grupo.findUnique({
            where: { id: grupoId },
            select: {
                created_by: true,
                criador: {
                    select: {
                        id: true,
                        email: true,
                        username_slug: true,
                        usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } },
                        // Current avatar + bio — the "Nosso perfil" member cards
                        // render these like the public user directory does.
                        usuario_imagens: {
                            where: { on_display: true, imagem: { deleted: false } },
                            orderBy: { timestamp: 'desc' },
                            take: 1,
                            select: { imagem: { select: { imagem_url: true } } },
                        },
                        usuario_bios: { orderBy: { created_at: 'desc' }, take: 1, select: { bio: true } },
                    },
                },
                grupo_funcionalidades: {
                    // Only accepted grants — pending invitations aren't members yet.
                    where: { deleted_at: null, accepted_at: { not: null } },
                    orderBy: { granted_at: 'desc' },
                    select: {
                        id: true,
                        granted_at: true,
                        granted_by: true,
                        funcionalidade: { select: { id: true, funcionalidade: true } },
                        acesso: { select: { id: true, acesso: true } },
                        usuario: {
                            select: {
                                id: true,
                                email: true,
                                username_slug: true,
                                usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } },
                                usuario_imagens: {
                                    where: { on_display: true, imagem: { deleted: false } },
                                    orderBy: { timestamp: 'desc' },
                                    take: 1,
                                    select: { imagem: { select: { imagem_url: true } } },
                                },
                                usuario_bios: { orderBy: { created_at: 'desc' }, take: 1, select: { bio: true } },
                            },
                        },
                    },
                },
            },
        });
        if (!grupo)
            throw new errorHandler_1.NotFoundError('Grupo');
        // Group grants by user
        const byUserId = new Map();
        if (grupo.criador) {
            byUserId.set(grupo.criador.id, {
                id: grupo.criador.id,
                email: grupo.criador.email,
                nome: grupo.criador.usuario_nomes[0]?.nome ?? null,
                username_slug: grupo.criador.username_slug,
                avatar_url: grupo.criador.usuario_imagens[0]?.imagem?.imagem_url ?? null,
                bio: grupo.criador.usuario_bios[0]?.bio ?? null,
                is_creator: true,
                grants: [],
            });
        }
        for (const g of grupo.grupo_funcionalidades) {
            const u = g.usuario;
            const entry = byUserId.get(u.id) ?? {
                id: u.id,
                email: u.email,
                nome: u.usuario_nomes[0]?.nome ?? null,
                username_slug: u.username_slug,
                avatar_url: u.usuario_imagens[0]?.imagem?.imagem_url ?? null,
                bio: u.usuario_bios[0]?.bio ?? null,
                is_creator: u.id === grupo.created_by,
                grants: [],
            };
            entry.grants.push({
                id: g.id,
                funcionalidade: g.funcionalidade,
                acesso: g.acesso,
                granted_at: g.granted_at,
                granted_by: g.granted_by,
            });
            byUserId.set(u.id, entry);
        }
        return Array.from(byUserId.values());
    }
    /**
     * Search users for the "add member" picker. Requires a non-empty query
     * (positive lookup, not a directory dump). Excludes the grupo's creator
     * and users who already have active grants on this grupo.
     */
    static async searchUsers(viewerId, grupoId, query) {
        await grupoAuthService_1.GrupoAuthService.assertCanManage(viewerId, grupoId);
        const trimmed = (query ?? '').trim();
        if (trimmed.length < 2)
            return [];
        const grupo = await prismaClient_1.prisma.grupo.findUnique({
            where: { id: grupoId },
            select: {
                created_by: true,
                grupo_funcionalidades: {
                    where: { deleted_at: null },
                    select: { usuario_id: true },
                },
            },
        });
        if (!grupo)
            throw new errorHandler_1.NotFoundError('Grupo');
        const excluded = new Set(grupo.grupo_funcionalidades.map((g) => g.usuario_id));
        if (grupo.created_by)
            excluded.add(grupo.created_by);
        const users = await prismaClient_1.prisma.usuario.findMany({
            where: {
                banned: false,
                deleted_at: null,
                id: excluded.size ? { notIn: Array.from(excluded) } : undefined,
                OR: [
                    { email: { contains: trimmed, mode: 'insensitive' } },
                    { usuario_nomes: { some: { nome: { contains: trimmed, mode: 'insensitive' } } } },
                ],
            },
            select: {
                id: true,
                email: true,
                usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } },
            },
            take: 20,
            orderBy: { email: 'asc' },
        });
        return users.map((u) => ({
            id: u.id,
            email: u.email,
            nome: u.usuario_nomes[0]?.nome ?? null,
        }));
    }
    static async grantAccess(input) {
        const { granterId, grupoId, targetUserId, funcionalidadeId, acessoId } = input;
        await grupoAuthService_1.GrupoAuthService.assertCanManage(granterId, grupoId);
        const [funcionalidade, acesso, target] = await Promise.all([
            prismaClient_1.prisma.funcionalidade.findUnique({ where: { id: funcionalidadeId }, select: { id: true, funcionalidade: true } }),
            prismaClient_1.prisma.acesso.findUnique({ where: { id: acessoId }, select: { id: true, acesso: true } }),
            prismaClient_1.prisma.usuario.findUnique({ where: { id: targetUserId }, select: { id: true, email: true, banned: true, deleted_at: true } }),
        ]);
        if (!funcionalidade)
            throw new errorHandler_1.NotFoundError('Funcionalidade');
        if (!acesso)
            throw new errorHandler_1.NotFoundError('Acesso');
        this.assertGroupGrantable(funcionalidade.funcionalidade);
        if (!target || target.banned || target.deleted_at)
            throw new errorHandler_1.NotFoundError('Usuário');
        const existing = await prismaClient_1.prisma.grupoUsuarioFuncionalidadeAcesso.findFirst({
            where: {
                grupo_id: grupoId,
                usuario_id: targetUserId,
                funcionalidade_id: funcionalidadeId,
                acesso_id: acessoId,
                deleted_at: null,
            },
            select: { id: true },
        });
        if (existing) {
            throw new errorHandler_1.ConflictError(`Este usuário já possui a permissão "${funcionalidade.funcionalidade} / ${acesso.acesso}" neste grupo.`);
        }
        // First grant for a non-member becomes a *pending invitation*
        // (accepted_at NULL): the invitee sees it in /grupos and only joins —
        // and appears as a member — after accepting (LGPD-friendly consent
        // step). Grants to someone who is already a member apply immediately.
        const grupoRow = await prismaClient_1.prisma.grupo.findUnique({ where: { id: grupoId }, select: { created_by: true } });
        const acceptedGrant = await prismaClient_1.prisma.grupoUsuarioFuncionalidadeAcesso.findFirst({
            where: { grupo_id: grupoId, usuario_id: targetUserId, deleted_at: null, accepted_at: { not: null } },
            select: { id: true },
        });
        const isMember = grupoRow?.created_by === targetUserId || acceptedGrant !== null;
        const created = await prismaClient_1.prisma.grupoUsuarioFuncionalidadeAcesso.create({
            data: {
                grupo_id: grupoId,
                usuario_id: targetUserId,
                funcionalidade_id: funcionalidadeId,
                acesso_id: acessoId,
                granted_by: granterId,
                accepted_at: isMember ? new Date() : null,
            },
            select: {
                id: true,
                granted_at: true,
                accepted_at: true,
                funcionalidade: { select: { id: true, funcionalidade: true } },
                acesso: { select: { id: true, acesso: true } },
                usuario: { select: { id: true, email: true } },
            },
        });
        return { ...created, pending: created.accepted_at === null };
    }
    // ── Invitations (pending first-time grants) ─────────────────────────────
    /**
     * Pending invitations for the user, grouped by grupo — each carries the
     * grupo's name, who invited, and the offered permissions.
     */
    static async listMyInvites(userId) {
        const rows = await prismaClient_1.prisma.grupoUsuarioFuncionalidadeAcesso.findMany({
            where: { usuario_id: userId, deleted_at: null, accepted_at: null },
            orderBy: { granted_at: 'asc' },
            select: {
                id: true,
                granted_at: true,
                grupo: {
                    select: {
                        id: true,
                        username_slug: true,
                        grupo_nomes: { orderBy: { created_at: 'desc' }, take: 1, select: { nome: true } },
                    },
                },
                granter: {
                    select: {
                        email: true,
                        usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } },
                    },
                },
                funcionalidade: { select: { funcionalidade: true } },
                acesso: { select: { acesso: true } },
            },
        });
        const byGrupo = new Map();
        for (const r of rows) {
            let inv = byGrupo.get(r.grupo.id);
            if (!inv) {
                inv = {
                    grupo_id: r.grupo.id,
                    grupo_nome: r.grupo.grupo_nomes[0]?.nome ?? null,
                    grupo_slug: r.grupo.username_slug,
                    convidado_por: r.granter.usuario_nomes[0]?.nome ?? r.granter.email,
                    granted_at: r.granted_at,
                    permissoes: [],
                };
                byGrupo.set(r.grupo.id, inv);
            }
            inv.permissoes.push({
                funcionalidade: r.funcionalidade.funcionalidade,
                acesso: r.acesso.acesso,
            });
        }
        return [...byGrupo.values()];
    }
    /** Accept every pending grant this user has on the grupo. */
    static async acceptInvite(userId, grupoId) {
        const result = await prismaClient_1.prisma.grupoUsuarioFuncionalidadeAcesso.updateMany({
            where: { grupo_id: grupoId, usuario_id: userId, deleted_at: null, accepted_at: null },
            data: { accepted_at: new Date() },
        });
        if (result.count === 0)
            throw new errorHandler_1.NotFoundError('Convite');
        return { accepted: result.count };
    }
    /** Decline: soft-delete every pending grant this user has on the grupo. */
    static async declineInvite(userId, grupoId) {
        const result = await prismaClient_1.prisma.grupoUsuarioFuncionalidadeAcesso.updateMany({
            where: { grupo_id: grupoId, usuario_id: userId, deleted_at: null, accepted_at: null },
            data: { deleted_at: new Date(), deleted_by: userId },
        });
        if (result.count === 0)
            throw new errorHandler_1.NotFoundError('Convite');
        return { declined: result.count };
    }
    /**
     * Soft-revoke a single grant by id. The grant must belong to the grupo.
     */
    static async revokeAccess(revokerId, grupoId, grantId) {
        await grupoAuthService_1.GrupoAuthService.assertCanManage(revokerId, grupoId);
        if (!grantId)
            throw new errorHandler_1.ValidationError('grantId é obrigatório');
        const result = await prismaClient_1.prisma.grupoUsuarioFuncionalidadeAcesso.updateMany({
            where: { id: grantId, grupo_id: grupoId, deleted_at: null },
            data: { deleted_at: new Date(), deleted_by: revokerId },
        });
        if (result.count === 0)
            throw new errorHandler_1.NotFoundError('Permissão');
    }
}
exports.GrupoMemberService = GrupoMemberService;
//# sourceMappingURL=grupoMemberService.js.map