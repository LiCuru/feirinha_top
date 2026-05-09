import { prisma } from '../../prismaClient';
import { ForbiddenError, NotFoundError } from '../../middleware/errorHandler';
import { AccessGrantService } from '../security/accessGrantService';

/**
 * Authorization helper for grupo operations.
 *
 * A user "can manage" a grupo when one of these is true:
 *  - they are the creator (grupo.created_by === userId)
 *  - they hold an active grupo-level grant of `grupos / manage` for this grupo
 *  - they hold a system-level `admin / manage` grant (root admin)
 *
 * "Can view" is broader: any non-deleted active grupo-level grant on the grupo
 * is enough, in addition to the manage cases above.
 */
export class GrupoAuthService {
    private static async getRootIds(): Promise<{ admin: string; manage: string } | null> {
        const [f, a] = await Promise.all([
            prisma.funcionalidade.findFirst({ where: { funcionalidade: 'admin' }, select: { id: true } }),
            prisma.acesso.findFirst({ where: { acesso: 'manage' }, select: { id: true } }),
        ]);
        if (!f || !a) return null;
        return { admin: f.id, manage: a.id };
    }

    private static async getGruposManageIds(): Promise<{ funcionalidadeId: string; acessoId: string } | null> {
        const [f, a] = await Promise.all([
            prisma.funcionalidade.findFirst({ where: { funcionalidade: 'grupos' }, select: { id: true } }),
            prisma.acesso.findFirst({ where: { acesso: 'manage' }, select: { id: true } }),
        ]);
        if (!f || !a) return null;
        return { funcionalidadeId: f.id, acessoId: a.id };
    }

    static async isRootAdmin(usuarioId: string): Promise<boolean> {
        const ids = await this.getRootIds();
        if (!ids) return false;
        const grant = await prisma.usuarioFuncionalidadeAcesso.findFirst({
            where: { usuario_id: usuarioId, funcionalidade_id: ids.admin, acesso_id: ids.manage, deleted_at: null },
            select: { id: true },
        });
        return grant !== null;
    }

    static async canManage(usuarioId: string, grupoId: string): Promise<boolean> {
        const grupo = await prisma.grupo.findUnique({
            where: { id: grupoId },
            select: { created_by: true },
        });
        if (!grupo) return false;
        if (grupo.created_by === usuarioId) return true;

        if (await this.isRootAdmin(usuarioId)) return true;

        const ids = await this.getGruposManageIds();
        if (!ids) return false;
        return AccessGrantService.userHasGrupoAccess(grupoId, usuarioId, ids.funcionalidadeId, ids.acessoId);
    }

    static async canView(usuarioId: string, grupoId: string): Promise<boolean> {
        if (await this.canManage(usuarioId, grupoId)) return true;
        const anyGrant = await prisma.grupoUsuarioFuncionalidadeAcesso.findFirst({
            where: { grupo_id: grupoId, usuario_id: usuarioId, deleted_at: null },
            select: { id: true },
        });
        return anyGrant !== null;
    }

    static async assertCanManage(usuarioId: string, grupoId: string): Promise<void> {
        const grupo = await prisma.grupo.findUnique({ where: { id: grupoId }, select: { id: true } });
        if (!grupo) throw new NotFoundError('Grupo');
        if (!(await this.canManage(usuarioId, grupoId))) {
            throw new ForbiddenError('Você não tem permissão para gerenciar este grupo');
        }
    }

    static async assertCanView(usuarioId: string, grupoId: string): Promise<void> {
        const grupo = await prisma.grupo.findUnique({ where: { id: grupoId }, select: { id: true } });
        if (!grupo) throw new NotFoundError('Grupo');
        if (!(await this.canView(usuarioId, grupoId))) {
            throw new ForbiddenError('Você não tem acesso a este grupo');
        }
    }
}
