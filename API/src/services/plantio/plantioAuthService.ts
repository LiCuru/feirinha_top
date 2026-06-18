import { prisma } from '../../prismaClient';
import { ForbiddenError, NotFoundError } from '../../middleware/errorHandler';
import { DENUNCIA_ATIVA } from '../social/denunciaService';
import { SocialGraphService } from '../social/socialGraphService';

/**
 * Authorization helper for plantio (planting record). Same visibility-aware
 * logic as PlantaAuthService — see there for the visibility-tier semantics.
 */
export class PlantioAuthService {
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
            select: { created_by: true, visibility: true, denuncias: { where: DENUNCIA_ATIVA, select: { id: true }, take: 1 } },
        });
        if (!plantio) return false;
        if (plantio.created_by === usuarioId) return true;
        if (await this.isRootAdmin(usuarioId)) return true;
        if (plantio.denuncias.length > 0) return false; // denounced (derived)

        if (await SocialGraphService.isBlocked(usuarioId, plantio.created_by)) return false;

        if (plantio.visibility === 'super_public') return true;
        if (plantio.visibility === 'public')        return SocialGraphService.isFriend(usuarioId, plantio.created_by);
        return false; // private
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
