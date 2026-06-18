import { prisma } from '../../prismaClient';
import { ForbiddenError, NotFoundError } from '../../middleware/errorHandler';
import { DENUNCIA_ATIVA } from '../social/denunciaService';
import { SocialGraphService } from '../social/socialGraphService';

/**
 * Authorization helper for colheita (harvest record). Mirrors PlantioAuthService.
 */
export class ColheitaAuthService {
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

    static async canManage(usuarioId: string, colheitaId: string): Promise<boolean> {
        const colheita = await prisma.colheita.findUnique({
            where: { id: colheitaId },
            select: { created_by: true },
        });
        if (!colheita) return false;
        if (colheita.created_by === usuarioId) return true;
        return this.isRootAdmin(usuarioId);
    }

    static async canView(usuarioId: string, colheitaId: string): Promise<boolean> {
        const colheita = await prisma.colheita.findUnique({
            where: { id: colheitaId },
            select: { created_by: true, visibility: true, denuncias: { where: DENUNCIA_ATIVA, select: { id: true }, take: 1 } },
        });
        if (!colheita) return false;
        if (colheita.created_by === usuarioId) return true;
        if (await this.isRootAdmin(usuarioId)) return true;
        if (colheita.denuncias.length > 0) return false; // denounced (derived)

        if (await SocialGraphService.isBlocked(usuarioId, colheita.created_by)) return false;

        if (colheita.visibility === 'super_public') return true;
        if (colheita.visibility === 'public')        return SocialGraphService.isFriend(usuarioId, colheita.created_by);
        return false; // private
    }

    static async assertCanManage(usuarioId: string, colheitaId: string): Promise<void> {
        const exists = await prisma.colheita.findUnique({ where: { id: colheitaId }, select: { id: true } });
        if (!exists) throw new NotFoundError('Colheita');
        if (!(await this.canManage(usuarioId, colheitaId))) {
            throw new ForbiddenError('Você não tem permissão para gerenciar esta colheita');
        }
    }

    static async assertCanView(usuarioId: string, colheitaId: string): Promise<void> {
        const exists = await prisma.colheita.findUnique({ where: { id: colheitaId }, select: { id: true } });
        if (!exists) throw new NotFoundError('Colheita');
        if (!(await this.canView(usuarioId, colheitaId))) {
            throw new ForbiddenError('Você não tem acesso a esta colheita');
        }
    }
}
