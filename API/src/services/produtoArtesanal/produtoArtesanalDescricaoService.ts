import { prisma } from '../../prismaClient';
import { ValidationError } from '../../middleware/errorHandler';
import { ResourceAuthService } from '../auth/resourceAuthService';
import { CardHistoricoService } from '../historico/cardHistoricoService';

/**
 * Append-only description history for produtos artesanais. Latest row is the
 * current description. Empty string clears (returns null and skips the insert).
 */
export class ProdutoArtesanalDescricaoService {
    static async update(produtoId: string, userId: string, descricao: string) {
        await ResourceAuthService.assertCanManage(userId, 'produto_artesanal', produtoId);

        const trimmed = (descricao ?? '').trim();
        if (trimmed.length > 5000) throw new ValidationError('Descrição muito longa (máximo 5000 caracteres)');
        if (!trimmed) return { descricao: null };

        await prisma.produtoArtesanalDescricao.create({
            data: { produto_artesanal_id: produtoId, descricao: trimmed, created_by: userId },
        });
        await CardHistoricoService.registrar(userId, [{ tipo: 'produto_artesanal', id: produtoId }], 'producao', 'descricao_alterada', 'Descrição alterada');
        return { descricao: trimmed };
    }
}
