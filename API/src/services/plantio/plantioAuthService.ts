import { prisma } from '../../prismaClient';
import { ForbiddenError, NotFoundError } from '../../middleware/errorHandler';

/**
 * Authorization helper for plantio (planting record).
 *
 * canManage: only the creator (and root admin) can edit/delete/toggle visibility.
 * canView:   creator always; everyone else only when public AND not denounced.
 *            (LGPD-aligned: privacy by default; explicit opt-in to share.)
 */
export class PlantioAuthService {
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

    static async canManage(usuarioId: string, plantioId: string): Promise<boolean> {
        const plantio = await prisma.plantio.findUnique({
            where: { id: plantioId },
            select: { created_by: true },
        });
        if (!plantio) return false;
        if (plantio.created_by === usuarioId) return true;
        return this.isRootAdmin(usuarioId);
    }

    static async canView(usuarioId: string, plantioId: string): Promise<boolean> {
        const plantio = await prisma.plantio.findUnique({
            where: { id: plantioId },
            select: { created_by: true, public: true, denounced: true },
        });
        if (!plantio) return false;
        if (plantio.created_by === usuarioId) return true;
        if (await this.isRootAdmin(usuarioId)) return true;
        return plantio.public && !plantio.denounced;
    }

    static async assertCanManage(usuarioId: string, plantioId: string): Promise<void> {
        const exists = await prisma.plantio.findUnique({ where: { id: plantioId }, select: { id: true } });
        if (!exists) throw new NotFoundError('Plantio');
        if (!(await this.canManage(usuarioId, plantioId))) {
            throw new ForbiddenError('Você não tem permissão para gerenciar este plantio');
        }
    }

    static async assertCanView(usuarioId: string, plantioId: string): Promise<void> {
        const exists = await prisma.plantio.findUnique({ where: { id: plantioId }, select: { id: true } });
        if (!exists) throw new NotFoundError('Plantio');
        if (!(await this.canView(usuarioId, plantioId))) {
            throw new ForbiddenError('Você não tem acesso a este plantio');
        }
    }
}
