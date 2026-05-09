import { prisma } from '../../prismaClient';
import { ValidationError } from '../../middleware/errorHandler';
import { GrupoAuthService } from './grupoAuthService';

/**
 * Append-only history of grupo names. Latest row by `timestamp` is the current
 * name.
 */
export class GrupoNomeService {
    static async update(grupoId: string, userId: string, nome: string) {
        await GrupoAuthService.assertCanManage(userId, grupoId);

        const trimmed = (nome ?? '').trim();
        if (trimmed.length < 2) {
            throw new ValidationError('Nome do grupo deve ter ao menos 2 caracteres');
        }
        if (trimmed.length > 255) {
            throw new ValidationError('Nome muito longo (máximo 255 caracteres)');
        }

        await prisma.grupoNome.create({
            data: {
                grupo_id: grupoId,
                nome: trimmed,
                modified_by: userId,
                modification_type: 'UPDATE',
            },
        });
        return { nome: trimmed };
    }
}
