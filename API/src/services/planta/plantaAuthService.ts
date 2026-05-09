import { prisma } from '../../prismaClient';
import { ForbiddenError, NotFoundError } from '../../middleware/errorHandler';

/**
 * Authorization helper for planta_ou_semente.
 *
 * canManage: only the creator (and root admin) can edit/delete/toggle visibility.
 * canView:   creator always; everyone else only when public AND not denounced.
 *            (LGPD-aligned: privacy by default; explicit opt-in to share.)
 */
export class PlantaAuthService {
    private static async isRootAdmin(usuarioId: string): Promise<boolean> {
        const [f, a] = await Promise.all([
            prisma.funcionalidade.findFirst({ where: { funcionalidade: 'admin' }, select: { id: true } }),
            prisma.acesso.findFirst({ where: { acesso: 'manage' }, select: { id: true } }),
        ]);
        if (!f || !a) return false;
        const grant = await prisma.usuarioFuncionalidadeAcesso.findFirst({
            where: { usuario_id: usuarioId, funcionalidade_id: f.id, acesso_id: a.id, deleted_at: null },
            select: { id: true },
        });
        return grant !== null;
    }

    static async canManage(usuarioId: string, plantaId: string): Promise<boolean> {
        const planta = await prisma.plantaOuSemente.findUnique({
            where: { id: plantaId },
            select: { created_by: true },
        });
        if (!planta) return false;
        if (planta.created_by === usuarioId) return true;
        return this.isRootAdmin(usuarioId);
    }

    static async canView(usuarioId: string, plantaId: string): Promise<boolean> {
        const planta = await prisma.plantaOuSemente.findUnique({
            where: { id: plantaId },
            select: { created_by: true, public: true, denounced: true },
        });
        if (!planta) return false;
        if (planta.created_by === usuarioId) return true;
        if (await this.isRootAdmin(usuarioId)) return true;
        return planta.public && !planta.denounced;
    }

    static async assertCanManage(usuarioId: string, plantaId: string): Promise<void> {
        const exists = await prisma.plantaOuSemente.findUnique({ where: { id: plantaId }, select: { id: true } });
        if (!exists) throw new NotFoundError('Planta');
        if (!(await this.canManage(usuarioId, plantaId))) {
            throw new ForbiddenError('Você não tem permissão para gerenciar esta planta');
        }
    }

    static async assertCanView(usuarioId: string, plantaId: string): Promise<void> {
        const exists = await prisma.plantaOuSemente.findUnique({ where: { id: plantaId }, select: { id: true } });
        if (!exists) throw new NotFoundError('Planta');
        if (!(await this.canView(usuarioId, plantaId))) {
            throw new ForbiddenError('Você não tem acesso a esta planta');
        }
    }
}
