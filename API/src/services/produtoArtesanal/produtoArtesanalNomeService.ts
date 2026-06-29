import { prisma } from '../../prismaClient';
import { ValidationError } from '../../middleware/errorHandler';
import { ResourceAuthService } from '../auth/resourceAuthService';

/**
 * Append-only name history for produtos artesanais. The latest row is the
 * current name. (No popular-name catalog side-effect — produtos have no species.)
 */
export class ProdutoArtesanalNomeService {
    static async update(produtoId: string, userId: string, nome: string) {
        await ResourceAuthService.assertCanManage(userId, 'produto_artesanal', produtoId);

        const trimmed = (nome ?? '').trim();
        if (trimmed.length < 2) throw new ValidationError('Nome deve ter ao menos 2 caracteres');
        if (trimmed.length > 255) throw new ValidationError('Nome muito longo (máximo 255 caracteres)');

        await prisma.produtoArtesanalNome.create({
            data: { produto_artesanal_id: produtoId, nome: trimmed, created_by: userId },
        });
        return { nome: trimmed };
    }
}
