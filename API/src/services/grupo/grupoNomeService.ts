import { prisma } from '../../prismaClient';
import { ValidationError } from '../../middleware/errorHandler';
import { GrupoAuthService } from './grupoAuthService';

/**
 * Append-only history of grupo names. Latest non-deleted row by `created_at`
 * is the current name. Replacing the name appends a new row (no soft delete
 * needed for the "rename" case — the old row stays as history).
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
                created_by: userId,
            },
        });
        return { nome: trimmed };
    }
}
