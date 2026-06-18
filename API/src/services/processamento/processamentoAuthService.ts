import { prisma } from '../../prismaClient';
import { ForbiddenError, NotFoundError } from '../../middleware/errorHandler';
import { SocialGraphService } from '../social/socialGraphService';
import { DENUNCIA_ATIVA } from '../social/denunciaService';

/**
 * Authorization helper for processamento (seed-processing record). Mirrors
 * ColheitaAuthService — owner or root-admin may manage; viewing follows the same
 * private / public (friends) / super_public tiers.
 */
export class ProcessamentoAuthService {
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

    static async canManage(usuarioId: string, processamentoId: string): Promise<boolean> {
        const proc = await prisma.processamento.findUnique({
            where: { id: processamentoId },
            select: { created_by: true },
        });
        if (!proc) return false;
        if (proc.created_by === usuarioId) return true;
        return this.isRootAdmin(usuarioId);
    }

    static async canView(usuarioId: string, processamentoId: string): Promise<boolean> {
        const proc = await prisma.processamento.findUnique({
            where: { id: processamentoId },
            select: {
                created_by: true, visibility: true,
                denuncias: { where: DENUNCIA_ATIVA, select: { id: true }, take: 1 },
            },
        });
        if (!proc) return false;
        if (proc.created_by === usuarioId) return true;
        if (await this.isRootAdmin(usuarioId)) return true;
        if (proc.denuncias.length > 0) return false; // denounced (derived)

        if (await SocialGraphService.isBlocked(usuarioId, proc.created_by)) return false;

        if (proc.visibility === 'super_public') return true;
        if (proc.visibility === 'public')        return SocialGraphService.isFriend(usuarioId, proc.created_by);
        return false; // private
    }

    static async assertCanManage(usuarioId: string, processamentoId: string): Promise<void> {
        const exists = await prisma.processamento.findUnique({ where: { id: processamentoId }, select: { id: true } });
        if (!exists) throw new NotFoundError('Processamento');
        if (!(await this.canManage(usuarioId, processamentoId))) {
            throw new ForbiddenError('Você não tem permissão para gerenciar este processamento');
        }
    }

    static async assertCanView(usuarioId: string, processamentoId: string): Promise<void> {
        const exists = await prisma.processamento.findUnique({ where: { id: processamentoId }, select: { id: true } });
        if (!exists) throw new NotFoundError('Processamento');
        if (!(await this.canView(usuarioId, processamentoId))) {
            throw new ForbiddenError('Você não tem acesso a este processamento');
        }
    }
}
