import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError, ConflictError, ForbiddenError } from '../../middleware/errorHandler';
import { GrupoAuthService } from './grupoAuthService';

interface GrantInput {
    granterId: string;
    grupoId: string;
    targetUserId: string;
    funcionalidadeId: string;
    acessoId: string;
}

/**
 * Member access management for a single grupo.
 *
 * Authorization:
 *  - Read endpoints (listMembers, listGrants, searchUsers) require canView.
 *  - Write endpoints (grant, revoke) require canManage.
 *
 * The system-root permission (`admin / manage`) is reserved and cannot be
 * issued or revoked at the grupo level — it's a global root permission only
 * assignable through the seed/admin-creation tooling.
 */
export class GrupoMemberService {
    private static async getRootPair(): Promise<{ funcionalidadeId: string; acessoId: string } | null> {
        const [f, a] = await Promise.all([
            prisma.funcionalidade.findFirst({ where: { funcionalidade: 'admin' }, select: { id: true } }),
            prisma.acesso.findFirst({ where: { acesso: 'manage' }, select: { id: true } }),
        ]);
        if (!f || !a) return null;
        return { funcionalidadeId: f.id, acessoId: a.id };
    }

    private static async assertNotRootPair(funcionalidadeId: string, acessoId: string) {
        const root = await this.getRootPair();
        if (root && root.funcionalidadeId === funcionalidadeId && root.acessoId === acessoId) {
            throw new ForbiddenError('A permissão "admin / manage" é reservada e não pode ser concedida a um grupo.');
        }
    }

    /**
     * List the grupo's members (creator + any user with at least one active
     * grupo-level grant), each with the array of their active grants.
     */
    static async listMembers(viewerId: string, grupoId: string) {
        await GrupoAuthService.assertCanView(viewerId, grupoId);

        const grupo = await prisma.grupo.findUnique({
            where: { id: grupoId },
            select: {
                created_by: true,
                criador: {
                    select: {
                        id: true,
                        email: true,
                        usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } },
                    },
                },
                grupo_funcionalidades: {
                    where: { deleted_at: null },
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
                                usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } },
                            },
                        },
                    },
                },
            },
        });
        if (!grupo) throw new NotFoundError('Grupo');

        // Group grants by user
        const byUserId = new Map<string, {
            id: string;
            email: string;
            nome: string | null;
            is_creator: boolean;
            grants: Array<{
                id: string;
                funcionalidade: { id: string; funcionalidade: string };
                acesso: { id: string; acesso: string };
                granted_at: Date;
                granted_by: string;
            }>;
        }>();

        if (grupo.criador) {
            byUserId.set(grupo.criador.id, {
                id: grupo.criador.id,
                email: grupo.criador.email,
                nome: grupo.criador.usuario_nomes[0]?.nome ?? null,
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
    static async searchUsers(viewerId: string, grupoId: string, query: string) {
        await GrupoAuthService.assertCanManage(viewerId, grupoId);

        const trimmed = (query ?? '').trim();
        if (trimmed.length < 2) return [];

        const grupo = await prisma.grupo.findUnique({
            where: { id: grupoId },
            select: {
                created_by: true,
                grupo_funcionalidades: {
                    where: { deleted_at: null },
                    select: { usuario_id: true },
                },
            },
        });
        if (!grupo) throw new NotFoundError('Grupo');

        const excluded = new Set<string>(grupo.grupo_funcionalidades.map((g) => g.usuario_id));
        if (grupo.created_by) excluded.add(grupo.created_by);

        const users = await prisma.usuario.findMany({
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

    static async grantAccess(input: GrantInput) {
        const { granterId, grupoId, targetUserId, funcionalidadeId, acessoId } = input;
        await GrupoAuthService.assertCanManage(granterId, grupoId);
        await this.assertNotRootPair(funcionalidadeId, acessoId);

        const [funcionalidade, acesso, target] = await Promise.all([
            prisma.funcionalidade.findUnique({ where: { id: funcionalidadeId }, select: { id: true, funcionalidade: true } }),
            prisma.acesso.findUnique({ where: { id: acessoId }, select: { id: true, acesso: true } }),
            prisma.usuario.findUnique({ where: { id: targetUserId }, select: { id: true, email: true, banned: true, deleted_at: true } }),
        ]);
        if (!funcionalidade) throw new NotFoundError('Funcionalidade');
        if (!acesso) throw new NotFoundError('Acesso');
        if (!target || target.banned || target.deleted_at) throw new NotFoundError('Usuário');

        const existing = await prisma.grupoUsuarioFuncionalidadeAcesso.findFirst({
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
            throw new ConflictError(
                `Este usuário já possui a permissão "${funcionalidade.funcionalidade} / ${acesso.acesso}" neste grupo.`,
            );
        }

        return prisma.grupoUsuarioFuncionalidadeAcesso.create({
            data: {
                grupo_id: grupoId,
                usuario_id: targetUserId,
                funcionalidade_id: funcionalidadeId,
                acesso_id: acessoId,
                granted_by: granterId,
            },
            select: {
                id: true,
                granted_at: true,
                funcionalidade: { select: { id: true, funcionalidade: true } },
                acesso: { select: { id: true, acesso: true } },
                usuario: { select: { id: true, email: true } },
            },
        });
    }

    /**
     * Soft-revoke a single grant by id. The grant must belong to the grupo.
     */
    static async revokeAccess(revokerId: string, grupoId: string, grantId: string) {
        await GrupoAuthService.assertCanManage(revokerId, grupoId);

        if (!grantId) throw new ValidationError('grantId é obrigatório');

        const result = await prisma.grupoUsuarioFuncionalidadeAcesso.updateMany({
            where: { id: grantId, grupo_id: grupoId, deleted_at: null },
            data: { deleted_at: new Date(), deleted_by: revokerId },
        });
        if (result.count === 0) throw new NotFoundError('Permissão');
    }
}
