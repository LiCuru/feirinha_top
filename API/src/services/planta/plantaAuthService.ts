import { prisma } from '../../prismaClient';
import { ForbiddenError, NotFoundError } from '../../middleware/errorHandler';
import { SocialGraphService } from '../social/socialGraphService';
import { DENUNCIA_ATIVA } from '../social/denunciaService';

/**
 * Authorization helper for planta_ou_semente.
 *
 * canManage: only the creator (and root admin) can edit/delete/toggle visibility.
 * canView:   visibility-aware (LGPD-aligned: privacy by default).
 *   - private      → only the creator
 *   - public       → creator + friends (mutual followers); blocked users excluded
 *   - super_public → anyone except blocked users
 *   Denounced content is hidden from non-owners regardless of visibility.
 */
export class PlantaAuthService {
    private static async isRootAdmin(usuarioId: string): Promise<boolean> {
        const [f, a] = await Promise.all([
            prisma.funcionalidade.findFirst({ where: { funcionalidade: 'seguranca' }, select: { id: true } }),
            prisma.acesso.findFirst({ where: { acesso: 'gerenciar' }, select: { id: true } }),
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
            select: { created_by: true, visibility: true, denuncias: { where: DENUNCIA_ATIVA, select: { id: true }, take: 1 } },
        });
        if (!planta) return false;
        if (planta.created_by === usuarioId) return true;
        if (await this.isRootAdmin(usuarioId)) return true;
        if (planta.denuncias.length > 0) return false; // denounced (derived)

        // Either side blocking the other hides content from the viewer.
        if (await SocialGraphService.isBlocked(usuarioId, planta.created_by)) return false;

        if (planta.visibility === 'super_public') return true;
        if (planta.visibility === 'public')        return SocialGraphService.isFriend(usuarioId, planta.created_by);
        return false; // private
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
